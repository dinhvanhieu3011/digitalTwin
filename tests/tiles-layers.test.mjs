// layers.mjs: năm lớp 3D Tiles từ dữ liệu engine (duong-nuoc, nha, cay-den, mat-phang, lo).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, Logger } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression, EXTMeshGPUInstancing, EXTMeshFeatures, EXTStructuralMetadata } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { buildEngineLayers, clipToRing, ENGINE_LAYERS } from '../server/tiles/layers.mjs';
import { engineSources, STATIC_LAYER, CHUNK_LAYER, FLAT, MISSING, LO_GREY, LO_FEATURES, NHA_FEATURES } from '../server/tiles/layer-sources.mjs';
import { planLayer, writeLayer, LEAF_SIZE } from '../server/tiles/layer-tiles.mjs';
import { MAX_LEAF_BYTES, writeGlb } from '../server/tiles/gltf-out.mjs';
import { composeChunk, chunkify, makeChunkMaterials } from '../src/scene/compose.js';
import { pointInRing, pointInPolygon } from '../src/geo.js';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { createStore } from '../server/store.mjs';
import { lotsWithModels } from '../src/saban/engine-model.js';
import * as THREE from 'three';

const FIX = fileURLToPath(new URL('./fixtures/saban/du-an/mau/', import.meta.url));
const REAL = fileURLToPath(new URL('../data/du-an/songkhoai/', import.meta.url));
async function canhMau() {
  const r = async f => JSON.parse(await fs.readFile(FIX + f, 'utf8'));
  const duAn = await r('du-an.json'), lo = await r('lo.json'), nen = await r('nen.json');
  return { duAn: { ...duAn, id: 'mau' }, lo: lo.lo ?? lo, nen, congTrinh: [], thuVien: [], khaoSat: null };
}
const TMP = [];
async function tmpDir() { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'tiles-layers-')); TMP.push(d); return d; }
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true }))));

let ioP = null;
function io() {
  ioP ??= MeshoptDecoder.ready.then(() => {
    const x = new NodeIO()
      .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression, EXTMeshGPUInstancing, EXTMeshFeatures, EXTStructuralMetadata])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    x.setLogger(new Logger(Logger.Verbosity.SILENT));
    return x;
  });
  return ioP;
}
const glbJson = buf => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
const tilesOf = ts => { const out = []; const w = t => { out.push(t); (t.children || []).forEach(w); }; w(ts.root); return out; };

/** Cấu trúc tileset hợp lệ + mọi content.uri trỏ file có thật + mọi .glb trong thư mục đều được trỏ tới; trả { ts, glbs }. */
async function checkLayer(info) {
  const ts = JSON.parse(await fs.readFile(path.join(info.dir, 'tileset.json'), 'utf8'));
  assert.equal(ts.asset.version, '1.1');
  assert.equal(ts.geometricError, ts.root.geometricError);
  assert.equal(ts.root.transform, undefined, 'transform do task 8 đặt');
  const tiles = tilesOf(ts);
  assert.equal(tiles.length, info.tiles);
  const uris = [];
  const walk = (t, parentErr) => {
    assert.equal(t.refine, 'ADD');
    assert.equal(t.boundingVolume.box.length, 12);
    if (parentErr !== undefined) assert.ok(t.geometricError < parentErr, 'geometricError giảm dần');
    if (!t.children) assert.equal(t.geometricError, 0, 'lá: error 0');
    if (t.content) uris.push(t.content.uri);
    (t.children || []).forEach(c => walk(c, t.geometricError));
  };
  walk(ts.root);
  const files = (await fs.readdir(info.dir)).filter(f => f.endsWith('.glb')).sort();
  assert.deepEqual([...uris].sort(), files, 'content.uri ↔ tệp .glb');
  assert.equal(files.length, info.files);
  let bytes = 0;
  const glbs = new Map();
  for (const f of files) {
    const buf = await fs.readFile(path.join(info.dir, f));
    assert.equal(buf.readUInt32LE(0), 0x46546c67, `${f} là GLB`);
    assert.ok(buf.length <= MAX_LEAF_BYTES, `${f} ≤ MAX_LEAF_BYTES`);
    bytes += buf.length;
    glbs.set(f, buf);
  }
  assert.equal(bytes, info.bytes);
  for (let k = 0; k < 3; k++) assert.ok(info.box.min[k] <= info.box.max[k]);
  return { ts, glbs };
}
/** Khoảng cách tới vành (0 nếu trong). */
function outsideRing(x, y, ring) {
  if (pointInRing(x, y, ring)) return 0;
  let d = Infinity;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return d;
}
/** Số đỉnh của các hình phẳng (theo nguồn) nằm ngoài vành quá 1e-6. */
function flatOutside(sources, ring) {
  const out = {};
  for (const s of Object.values(sources).flat()) {
    if (!FLAT.has(s.name)) continue;
    let n = 0;
    for (const m of s.build(s.units)) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) if (outsideRing(p.getX(i), -p.getZ(i), ring) > 1e-6) n++; }
    out[s.name] = n;
  }
  return out;
}
const matNames = buf => new Set((glbJson(buf).materials || []).map(m => m.name));

let mauP = null;
/** Một lần dựng chung cho các test đọc kết quả của fixture mẫu. */
function mau() {
  mauP ??= (async () => { const outDir = await tmpDir(); return { outDir, res: await buildEngineLayers(await canhMau(), { outDir, engineBuildings: true }) }; })();
  return mauP;
}

test('(h) compose: tên + thứ tự mục composeStatic và hình composeChunk mà layers dựa vào', async () => {
  const canh = await canhMau();
  const { st, M } = engineSources(canh);
  assert.deepEqual(st.items.map(i => i.name), ['Nền', 'Mảng xanh', 'Mặt nước', 'Đường', '_glow', '_traffic', 'Tường rào']);
  for (const i of st.items) assert.ok(i.name in STATIC_LAYER, i.name);
  assert.equal(STATIC_LAYER._glow, null);
  assert.equal(STATIC_LAYER._traffic, null);
  // composeChunk: nhà (khối + chi tiết near), cây (nửa near), nhóm đèn (cột near + quầng '_lampPool'), pin, xe (near)
  const c = { key: 'k', buildings: M.buildings, trees: st.trees.slice(0, 40), lamps: st.lamps.slice(0, 4), solar: [{ x: 0, y: 0, len: 4, depth: 2 }], parked: [{ x: 1, y: 1, yaw: 0 }] };
  const g = composeChunk(c, { mats: makeChunkMaterials(), chunkSeed: 1, treeLite: false, lampsOn: true }).group;
  const flat = [];
  for (const o of g.children) (o.name === 'Đèn đường' ? o.children : [o]).forEach(k => flat.push([k.name, !!k.userData.near]));
  const names = [...new Set(flat.map(([n, near]) => n + (near ? '*' : '')))];
  assert.deepEqual(names, ['Nhà', 'Chi tiết nhà*', 'Cây', 'Cây*', 'Cột đèn*', '_lampPool', 'Pin mặt trời', 'Xe đỗ*']);
  for (const [n] of flat) if (!n.startsWith('_')) assert.ok(n in CHUNK_LAYER, n);
  assert.equal(CHUNK_LAYER['Bồn nước'], 'nha');
});

test('(a)(g) cả 5 lớp: tileset.json hợp lệ, content.uri trỏ file có thật, mọi GLB ≤ MAX_LEAF_BYTES; lá ≤ 350 m', async () => {
  const { outDir, res } = await mau();
  assert.deepEqual(Object.keys(res.layers), ENGINE_LAYERS);
  assert.deepEqual((await fs.readdir(outDir)).sort(), [...ENGINE_LAYERS].sort());
  for (const lop of ENGINE_LAYERS) {
    const info = res.layers[lop];
    assert.equal(info.dir, path.join(outDir, lop));
    const { ts } = await checkLayer(info);
    for (const t of tilesOf(ts)) if (!t.children) assert.ok(t.content, `${lop}: lá có nội dung`);
  }
  // vật liệu đúng lớp
  const mats = async lop => { const s = new Set(); for (const f of (await fs.readdir(res.layers[lop].dir)).filter(f => f.endsWith('.glb'))) matNames(await fs.readFile(path.join(res.layers[lop].dir, f))).forEach(m => s.add(m)); return s; };
  assert.deepEqual([...await mats('duong-nuoc')].sort(), ['duong', 'nuoc', 'rao']);
  assert.deepEqual([...await mats('nha')].sort(), ['nha']);
  assert.deepEqual([...await mats('cay-den')].sort(), ['cay', 'den']);
  assert.deepEqual([...await mats('mat-phang')].sort(), ['mang-xanh', 'nen']);
  assert.deepEqual([...await mats('lo')].sort(), ['lo']);
  // network + areaRing + proj
  assert.ok(Array.isArray(res.network) && res.network.length > 0);
  assert.equal(JSON.parse(JSON.stringify(res.network)).length, res.network.length);
  assert.ok(res.areaRing.length >= 3 && typeof res.proj.toXY === 'function');
  // cây chia: lá đúng LEAF_SIZE một cạnh
  const canh = await canhMau();
  const { sources, areaRing } = engineSources(canh);
  const xs = areaRing.map(p => p[0]), ys = areaRing.map(p => p[1]);
  const plan = planLayer(sources['duong-nuoc'], { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] });
  const leaves = []; const w = n => (n.children.length ? n.children.forEach(w) : leaves.push(n)); w(plan.root);
  for (const n of leaves) assert.ok(Math.abs(n.box.max[0] - n.box.min[0] - LEAF_SIZE) < 1e-6);
});

test('(b) lớp nha: bảng thuộc tính ma_lo / nguon / chieu_cao, feature id 0..n−1 mỗi GLB; lớp lo: ma_lo / loai_dat / mat_do / tang_cao', async () => {
  const { res } = await mau();
  const canh = await canhMau();
  const x = await io();
  let rows = 0;
  for (const [lop, keys] of [['nha', ['chieu_cao', 'ma_lo', 'nguon']], ['lo', ['loai_dat', 'ma_lo', 'mat_do', 'tang_cao']]]) {
    const { glbs } = await checkLayer(res.layers[lop]);
    let seen = 0;
    for (const [f, buf] of glbs) {
      const j = glbJson(buf);
      const meta = j.extensions?.EXT_structural_metadata;
      if (!meta) continue;
      seen++;
      const cls = meta.schema.classes[lop];
      assert.deepEqual(Object.keys(cls.properties).sort(), keys, `${lop}/${f}`);
      const doc = await x.readBinary(new Uint8Array(buf));
      const table = doc.getRoot().getExtension('EXT_structural_metadata').listPropertyTables()[0];
      const n = table.getCount();
      const str = k => { const p = table.getProperty(k); const v = Buffer.from(p.getValues()); const o = new Uint32Array(p.getStringOffsets().slice().buffer, 0, n + 1); return [...Array(n)].map((_, i) => v.subarray(o[i], o[i + 1]).toString('utf8')); };
      const ids = new Set();
      for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
        const a = p.getAttribute('_FEATURE_ID_0');
        if (!a) continue;
        for (let i = 0; i < a.getCount(); i++) ids.add(a.getScalar(i));
      }
      assert.deepEqual([...ids].sort((a, b) => a - b), [...Array(n).keys()], `${lop}/${f}: id 0..n−1 đều được dùng`);
      const ma = str('ma_lo');
      if (lop === 'nha') {
        assert.ok(str('nguon').every(s => s === 'uoc-tinh'), 'fixture không khảo sát');
        assert.ok(ma.every(m => ['CN-01', 'CN-02', 'CXCD-001'].includes(m)), ma.join());
        const h = new Float32Array(table.getProperty('chieu_cao').getValues().slice().buffer, 0, n);
        assert.ok([...h].every(v => v > 2 && v < 60));
      } else {
        rows += n;
        const td = new Int32Array(table.getProperty('tang_cao').getValues().slice().buffer, 0, n);
        const md = new Float32Array(table.getProperty('mat_do').getValues().slice().buffer, 0, n);
        ma.forEach((m, i) => {
          const lot = canh.lo.find(l => l.ma === m);
          assert.equal(td[i], lot.chiTieu.tangCao);
          assert.equal(md[i], lot.chiTieu.matDo);
          assert.equal(str('loai_dat')[i], lot.chiTieu.loaiDat);
        });
      }
    }
    assert.ok(seen >= 1, `${lop}: có GLB mang bảng thuộc tính`);
  }
  assert.equal(rows, canh.lo.length, 'mỗi lô đúng một đối tượng');
});

test('lo: màu theo mauLoaiDat, loại đất lạ → xám; chỉ tiêu thiếu / khoảng → MISSING', async () => {
  const canh = await canhMau();
  canh.lo[0].chiTieu = { ...canh.lo[0].chiTieu, tangCao: '10-40', matDo: null, phanLop: 'KHONG_CO' };
  canh.lo[1].chiTieu = { ...canh.lo[1].chiTieu, tangCao: '7', matDo: '55' };
  const { sources } = engineSources(canh);
  const [src] = sources.lo;
  const [mesh] = src.build(src.units);
  const rows = mesh.userData.lots;
  const col = mesh.geometry.getAttribute('color'), fid = mesh.geometry.getAttribute('fIndex');
  const colorOf = k => { for (let i = 0; i < fid.count; i++) if (fid.getX(i) === k) return new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHexString(); };
  assert.equal(rows.length, canh.lo.length);
  assert.ok(rows.includes(canh.lo[0]));
  rows.forEach((lot, k) => {
    const want = lot === canh.lo[0] ? LO_GREY : canh.duAn.mauLoaiDat[lot.chiTieu.phanLop] ?? LO_GREY;
    assert.equal(colorOf(k), new THREE.Color(want).getHexString(), lot.ma);
  });
  assert.deepEqual(LO_FEATURES.row(canh.lo[0]), { ma_lo: 'CN-01', loai_dat: canh.lo[0].chiTieu.loaiDat, mat_do: MISSING, tang_cao: MISSING });
  assert.equal(LO_FEATURES.row(canh.lo[1]).tang_cao, 7);
  assert.equal(LO_FEATURES.row(canh.lo[1]).mat_do, 55);
  assert.equal(LO_FEATURES.row({ ma: 7, chiTieu: {} }).ma_lo, '7');
  assert.deepEqual(NHA_FEATURES.row({ source: 'survey', lot: 'CN-M-08', height: 25 }), { ma_lo: 'CN-M-08', nguon: 'survey', chieu_cao: 25 });
  assert.deepEqual(NHA_FEATURES.row({ source: 'plan', lot: null, height: 16.6 }), { ma_lo: '', nguon: 'uoc-tinh', chieu_cao: 16.6 });
});

test('(i)(j) nha/cay-den: mỗi nhà đúng một ô (khối chính); ô xa không có hình userData.near; chi tiết chỉ ở lá', async () => {
  const canh = await canhMau();
  const { sources, areaRing, M } = engineSources(canh);
  const xs = areaRing.map(p => p[0]), ys = areaRing.map(p => p[1]);
  const bounds = { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
  for (const lop of ['nha', 'cay-den']) {
    const { root, tiles } = planLayer(sources[lop], bounds);
    const count = new Map();
    let coarseTiles = 0, nearObjs = 0;
    for (const [n, t] of tiles) {
      if (t.coarse) {
        coarseTiles++;
        assert.ok(n.children.length > 0, 'ô xa không phải lá');
        for (const o of t.objects) o.traverse(k => assert.ok(!k.userData.near, `${lop}: ${k.name} near ở ô xa`));
      } else {
        assert.equal(n.children.length, 0, 'ô gần là lá');
        for (const o of t.objects) { assert.ok(o.userData.near, `${lop}: ${o.name} ở lá phải là near`); nearObjs++; }
      }
      for (const o of t.objects) if (o.name === 'Nhà') for (const b of o.userData.buildings) count.set(b, (count.get(b) || 0) + 1);
    }
    assert.ok(coarseTiles >= 1 && nearObjs >= 1, `${lop}: có cả ô xa và lá`);
    assert.equal(root.coarse, true);
    if (lop === 'nha') {
      const inRing = M.buildings.filter(b => pointInRing(b.c[0], b.c[1], areaRing));
      assert.ok(inRing.length >= 2);
      assert.equal(count.size, inRing.length);
      for (const b of inRing) assert.equal(count.get(b), 1, `nhà ${b.id}`);
    }
  }
});

/** Bản sao cây (tán + thân) → chuỗi "dáng|ma trận|màu" (làm tròn 1e-4), sắp xếp; `near` theo cờ của mesh. */
function treeInstances(objects) {
  const out = [], m = new THREE.Matrix4(), c = new THREE.Color(), r = v => Math.round(v * 1e4) / 1e4;
  for (const root of objects) root.traverse(o => {
    if (!o.isInstancedMesh || o.material?.name !== 'cay') return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      if (o.instanceColor) o.getColorAt(i, c);
      out.push([o.geometry.getAttribute('position').count, !!o.userData.near, m.elements.map(r).join(','), o.instanceColor ? c.toArray().map(r).join(',') : '-'].join('|'));
    }
  });
  return out.sort();
}

test('(D1) cây trong tile cùng biến thể với trang sửa: dáng, xoay, cỡ, màu, nửa gần/xa như chunkify + composeChunk của World', async () => {
  const canh = await canhMau();
  const { sources, areaRing, st, M } = engineSources(canh);
  // trang sửa (World.setModel → _prepareChunks → _buildChunk): chunkify mọi cây theo bán kính khu, composeChunk với key ô gốc
  let R = 50;
  for (const [x, y] of areaRing) R = Math.max(R, Math.hypot(x, y));
  const { chunks } = chunkify({ buildings: [], trees: st.trees, lamps: [], solar: [], parked: [] }, R);
  assert.ok(chunks.length >= 2, 'fixture có nhiều ô chunkify');
  const ctx = { mats: makeChunkMaterials(), chunkSeed: M.seed, treeLite: st.trees.length > 30000, lampsOn: true };
  const edit = [];
  for (const c of chunks) {
    const g = composeChunk({ ...c, trees: c.trees }, ctx).group;
    // chỉ cây trong areaRing (bộ dựng bỏ cây ngoài): lọc theo vị trí bản sao
    const m = new THREE.Matrix4();
    for (const o of g.children) if (o.name === 'Cây') {
      const keep = [];
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (pointInRing(m.elements[12], -m.elements[14], areaRing)) keep.push(i); }
      const q = new THREE.InstancedMesh(o.geometry, o.material, Math.max(1, keep.length));
      keep.forEach((i, j) => { o.getMatrixAt(i, m); q.setMatrixAt(j, m); if (o.instanceColor) { const cc = new THREE.Color(); o.getColorAt(i, cc); q.setColorAt(j, cc); } });
      q.count = keep.length; q.userData.near = !!o.userData.near;
      edit.push(q);
    }
  }
  const want = treeInstances(edit);
  assert.ok(want.length >= 20, `fixture có cây (${want.length} bản sao)`);
  const xs = areaRing.map(p => p[0]), ys = areaRing.map(p => p[1]);
  const { tiles } = planLayer(sources['cay-den'], { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] });
  const got = treeInstances([...tiles.values()].flatMap(t => t.objects));
  assert.equal(got.length, want.length, 'số bản sao cây');
  assert.deepEqual(got, want);
});

test('(c)(k) hình phẳng không có đỉnh ngoài areaRing; vật 3D giữ theo điểm neo; clipToRing được xuất từ layers.mjs', async () => {
  assert.equal(typeof clipToRing, 'function');
  const canh = await canhMau();
  const { sources, areaRing } = engineSources(canh);
  const all = Object.values(sources).flat();
  const flat = all.filter(s => FLAT.has(s.name));
  assert.deepEqual(flat.map(s => s.name).sort(), ['Mảng xanh', 'Mặt nước', 'Nền', 'Đường']);
  const outside = (x, y) => outsideRing(x, y, areaRing);
  for (const s of flat) {
    assert.equal(s.clipFailed, 0, s.name);
    for (const m of s.build(s.units)) {
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) assert.ok(outside(p.getX(i), -p.getZ(i)) <= 1e-6, `${s.name} đỉnh ${i}`);
    }
  }
  // vật 3D: mọi điểm neo trong areaRing
  for (const s of all.filter(x => !FLAT.has(x.name))) for (const u of s.units) assert.ok(s.name === 'Lô' || pointInRing(u.x, u.y, areaRing), s.name);
});

test('hình phẳng trong GLB giữ đúng các mức cao độ của nguồn (POSITION float32): mảng xanh/đường/nền không trùng, không đảo', async () => {
  const { res } = await mau();
  const { sources } = engineSources(await canhMau());
  const want = new Map();
  for (const s of Object.values(sources).flat()) if (FLAT.has(s.name)) {
    const ys = want.get(s.name) ?? new Set();
    for (const m of s.build(s.units)) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) ys.add(Math.fround(p.getY(i))); }
    want.set(s.name, ys);
  }
  assert.ok(want.get('Mảng xanh').size >= 2, 'fixture có ≥ 2 mức mảng xanh');
  const got = new Map();
  const x = await io();
  for (const lop of ['mat-phang', 'duong-nuoc']) {
    for (const f of (await fs.readdir(res.layers[lop].dir)).filter(f => f.endsWith('.glb'))) {
      const doc = await x.read(path.join(res.layers[lop].dir, f));
      for (const node of doc.getRoot().listNodes()) {
        const m = node.getMesh();
        if (!m || !FLAT.has(m.getName())) continue;
        const W = new THREE.Matrix4().fromArray(node.getWorldMatrix());
        const pos = m.listPrimitives()[0].getAttribute('POSITION'), v = [0, 0, 0];
        assert.equal(pos.getComponentType(), 5126, `${lop}/${f} ${m.getName()}: POSITION FLOAT`);
        const ys = got.get(m.getName()) ?? new Set();
        for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); ys.add(Math.fround(new THREE.Vector3(...v).applyMatrix4(W).y)); }
        got.set(m.getName(), ys);
      }
    }
  }
  for (const [name, ys] of want) assert.deepEqual([...got.get(name)].sort((a, b) => a - b), [...ys].sort((a, b) => a - b), `${name}: mức y`);
});

test('mảng xanh trong tile không còn tam giác chồng nhau (khác mức hoặc khác màu): ảnh không phụ thuộc thứ tự vẽ', async () => {
  const { res } = await mau();
  const x = await io();
  const tris = [];
  for (const f of (await fs.readdir(res.layers['mat-phang'].dir)).filter(f => f.endsWith('.glb'))) {
    const doc = await x.read(path.join(res.layers['mat-phang'].dir, f));
    for (const node of doc.getRoot().listNodes()) {
      const m = node.getMesh();
      if (m?.getName() !== 'Mảng xanh') continue;
      const W = new THREE.Matrix4().fromArray(node.getWorldMatrix());
      const pr = m.listPrimitives()[0], pos = pr.getAttribute('POSITION'), ix = pr.getIndices(), v = [0, 0, 0];
      const n = ix ? ix.getCount() : pos.getCount();
      for (let k = 0; k < n; k += 3) {
        const P = [0, 1, 2].map(j => { pos.getElement(ix ? ix.getScalar(k + j) : k + j, v); const q = new THREE.Vector3(...v).applyMatrix4(W); return [q.x, -q.z, q.y]; });
        tris.push(P);
      }
    }
  }
  assert.ok(tris.length >= 10);
  const { default: polygonClipping } = await import('polygon-clipping');
  const area = mp => mp.reduce((s, poly) => s + poly.reduce((s2, r, ri) => { let A = 0; for (let i = 0; i < r.length - 1; i++) A += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s2 + (ri ? -1 : 1) * Math.abs(A / 2); }, 0), 0);
  let overlap = 0, worst = 0;
  for (let i = 0; i < tris.length; i++) for (let j = i + 1; j < tris.length; j++) {
    const a = tris[i].map(p => [p[0], p[1]]), b = tris[j].map(p => [p[0], p[1]]);
    const A = area(polygonClipping.intersection([[...a, a[0]]], [[...b, b[0]]]));
    if (A > 0.01) { overlap++; worst = Math.max(worst, A); }
  }
  assert.equal(overlap, 0, `${overlap} cặp tam giác mảng xanh chồng nhau (lớn nhất ${worst.toFixed(1)} m²)`);
});

test('(d) canh không khaoSat → không có đường nội bộ, không lỗi; (e) không nước → duong-nuoc vẫn dựng, không mesh nước', async () => {
  const { res } = await mau();
  for (const f of (await fs.readdir(res.layers['mat-phang'].dir)).filter(f => f.endsWith('.glb'))) {
    const j = glbJson(await fs.readFile(path.join(res.layers['mat-phang'].dir, f)));
    assert.ok(!(j.meshes || []).some(m => m.name === 'Đường nội bộ'));
  }
  const canh = await canhMau();
  canh.khaoSat = [];
  assert.ok(!engineSources(canh).sources['mat-phang'].some(s => s.name === 'Đường nội bộ'), 'khaoSat rỗng');
  // fixture có nước (nen.nuoc) → biến thể bỏ nước
  assert.ok(engineSources(canh).sources['duong-nuoc'].some(s => s.name === 'Mặt nước'));
  const dry = await canhMau();
  delete dry.nen.nuoc;
  const outDir = await tmpDir();
  const r = await buildEngineLayers(dry, { outDir, engineBuildings: true });
  assert.ok(r.layers['duong-nuoc'], 'vẫn có duong-nuoc');
  const { glbs } = await checkLayer(r.layers['duong-nuoc']);
  for (const [f, buf] of glbs) {
    assert.ok(!matNames(buf).has('nuoc'), `${f}: không có vật liệu nước`);
    assert.ok(!(glbJson(buf).meshes || []).some(m => m.name === 'Mặt nước'));
  }
});

test('(o) stats: ba bộ đếm, bằng 0 trên fixture sạch', async () => {
  const { res } = await mau();
  assert.deepEqual(res.stats, { clipFailed: 0, triFailed: 0, droppedLots: 0 });
});

test('(n) lô suy biến (diện tích 0 / thẳng hàng) không làm sập dựng: lô khác vẫn ghi, stats.droppedLots đếm', async () => {
  const canh = await canhMau();
  const [x, y] = [106.8095, 20.9744];
  canh.lo.push(
    { id: 'lo-thang', ma: 'THANG', geom: { type: 'Polygon', coordinates: [[[x, y], [x + 0.0002, y + 0.0002], [x + 0.0004, y + 0.0004], [x, y]]] }, chiTieu: { phanLop: 'DAT_SX_Congnghiep_HT' } },
    { id: 'lo-diem', ma: 'DIEM', geom: { type: 'Polygon', coordinates: [[[x, y], [x, y], [x, y], [x, y]]] }, chiTieu: {} },
  );
  const outDir = await tmpDir();
  const r = await buildEngineLayers(canh, { outDir, engineBuildings: true });
  assert.equal(r.stats.droppedLots, 2);
  const { glbs } = await checkLayer(r.layers.lo);
  const x2 = await io();
  const ma = [];
  for (const buf of glbs.values()) {
    const t = (await x2.readBinary(new Uint8Array(buf))).getRoot().getExtension('EXT_structural_metadata').listPropertyTables()[0];
    const p = t.getProperty('ma_lo'), v = Buffer.from(p.getValues()), o = new Uint32Array(p.getStringOffsets().slice().buffer, 0, t.getCount() + 1);
    for (let i = 0; i < t.getCount(); i++) ma.push(v.subarray(o[i], o[i + 1]).toString('utf8'));
  }
  assert.deepEqual(ma.sort(), ['CN-01', 'CN-02', 'CXCD-001']);
  // chỉ còn lô suy biến → lớp lo không có đối tượng: không khoá, không thư mục, không ném lỗi
  canh.lo = canh.lo.slice(-2);
  const out2 = await tmpDir();
  const r2 = await buildEngineLayers(canh, { outDir: out2, engineBuildings: true });
  assert.equal(r2.stats.droppedLots, 2);
  assert.ok(!('lo' in r2.layers));
  assert.ok(!existsSync(path.join(out2, 'lo')));
});

test('ô có đơn vị nhưng nguồn không ra hình → không có ô, cây tỉa đúng; mọi ô rỗng → lớp null, không thư mục', async () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial(); mat.name = 'thu';
  // đơn vị ở (10,10) cho hình, đơn vị ở (1000,1000) không cho hình
  const src = { name: 'Thử', kind: 'whole', units: [{ x: 10, y: 10 }, { x: 1000, y: 1000 }], build: us => us.filter(u => u.x < 500).map(u => new THREE.Mesh(box, mat).translateX(u.x)) };
  const bounds = { min: [0, 0], max: [1200, 1200] };
  const plan = planLayer([src], bounds);
  assert.equal(plan.tiles.size, 1);
  const nodes = []; const w = n => { nodes.push(n); n.children.forEach(w); }; w(plan.root);
  for (const n of nodes) if (!n.children.length) assert.ok(plan.tiles.has(n), 'lá còn lại đều có nội dung');
  const dir = path.join(await tmpDir(), 'thu');
  const info = await writeLayer([src], { bounds, dir });
  assert.equal(info.files, 1);
  await checkLayer(info);
  const none = { ...src, build: () => [] };
  assert.equal(planLayer([none], bounds), null);
  const dir2 = path.join(await tmpDir(), 'rong');
  assert.equal(await writeLayer([none], { bounds, dir: dir2 }), null);
  assert.ok(!existsSync(dir2));
});

test('writeLayer: refine REPLACE, coarseSize, encode riêng (lớp cong-trinh); mặc định vẫn ADD', async () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial(); mat.name = 'thu';
  // nguồn chunk: mỗi đơn vị một phần xa (hộp) + một phần gần
  const mk = (u, near) => ({ object: new THREE.Mesh(box, mat).translateX(u.x).translateZ(-u.y), near });
  const src = { name: 'Thử', kind: 'chunk', units: [{ x: 10, y: 10 }, { x: 400, y: 10 }, { x: 10, y: 1000 }], build: us => us.flatMap(u => [mk(u, false), mk(u, true)]) };
  const bounds = { min: [0, 0], max: [1400, 1400] };
  const calls = [];
  const encode = async (t, n) => { calls.push({ id: n.id, coarse: t.coarse, n: t.objects.length }); return writeGlb(t.objects); };
  const dir = path.join(await tmpDir(), 'thay');
  const info = await writeLayer([src], { bounds, dir, refine: 'REPLACE', coarseSize: 2 * LEAF_SIZE, encode });
  const ts = JSON.parse(await fs.readFile(path.join(dir, 'tileset.json'), 'utf8'));
  const tiles = tilesOf(ts);
  assert.ok(tiles.every(t => t.refine === 'REPLACE'));
  assert.equal(tiles.length, info.tiles);
  // coarseSize 700: nút xa là các nút 700 m (cha của lá), không phải gốc 1400 m
  const coarse = calls.filter(c => c.coarse), leaves = calls.filter(c => !c.coarse);
  assert.deepEqual(coarse.map(c => c.n).sort(), [1, 2], 'hai nút 700 m: một có 2 đơn vị, một có 1');
  assert.equal(leaves.length, 3);
  assert.ok(leaves.every(c => c.n === 1));
  assert.ok(coarse.every(c => c.id.split('-').length === 2), 'nút xa ở độ sâu 1');
  assert.equal(info.files, calls.length);
  // mặc định: ADD, encodeTile
  const dir2 = path.join(await tmpDir(), 'them');
  await writeLayer([src], { bounds, dir: dir2 });
  assert.ok(tilesOf(JSON.parse(await fs.readFile(path.join(dir2, 'tileset.json'), 'utf8'))).every(t => t.refine === 'ADD'));
});

test('(f) không có lô → không có khoá lo, không có thư mục lo', async () => {
  const canh = await canhMau();
  canh.lo = [];
  const outDir = await tmpDir();
  const r = await buildEngineLayers(canh, { outDir, engineBuildings: true });
  assert.ok(!('lo' in r.layers));
  assert.ok(!existsSync(path.join(outDir, 'lo')));
  assert.deepEqual((await fs.readdir(outDir)).sort(), Object.keys(r.layers).sort());
  for (const info of Object.values(r.layers)) await checkLayer(info);
});

test('(l) tất định: hai lần dựng cùng canh → tileset.json và GLB giống từng byte', async () => {
  const { outDir: a } = await mau();
  const b = await tmpDir();
  await buildEngineLayers(await canhMau(), { outDir: b, engineBuildings: true });
  for (const lop of ENGINE_LAYERS) {
    const fa = (await fs.readdir(path.join(a, lop))).sort(), fb = (await fs.readdir(path.join(b, lop))).sort();
    assert.deepEqual(fa, fb);
    for (const f of fa) assert.ok((await fs.readFile(path.join(a, lop, f))).equals(await fs.readFile(path.join(b, lop, f))), `${lop}/${f}`);
  }
});

test('dữ liệu thật Sông Khoai (bỏ qua nếu không có data/du-an/songkhoai)', { skip: !existsSync(REAL) }, async () => {
  const canh = await createStore(fileURLToPath(new URL('../data', import.meta.url))).readCanh('songkhoai');
  const outDir = await tmpDir();
  const r = await buildEngineLayers(canh, { outDir, engineBuildings: true });
  assert.deepEqual(Object.keys(r.stats).sort(), ['clipFailed', 'droppedLots', 'triFailed']);
  assert.deepEqual(Object.keys(r.layers), ENGINE_LAYERS);
  for (const info of Object.values(r.layers)) await checkLayer(info);
  // đường, mảng xanh, nước thật tràn ra ngoài areaRing (trang sửa che bằng uMask) → sau cắt: không đỉnh nào ngoài
  const { st, sources, areaRing } = engineSources(canh);
  for (const name of ['Đường', 'Mảng xanh', 'Mặt nước']) {
    const p = st.items.find(i => i.name === name).object.geometry.getAttribute('position');
    let n = 0; for (let i = 0; i < p.count; i++) if (outsideRing(p.getX(i), -p.getZ(i), areaRing) > 1e-6) n++;
    assert.ok(n > 0, `${name} gốc có đỉnh ngoài areaRing`);
  }
  for (const [name, n] of Object.entries(flatOutside(sources, areaRing))) assert.equal(n, 0, `${name} sau cắt`);
  // đường nội bộ chỉ cho lô có nhà khảo sát mà CHƯA có mô hình (lô có mô hình: bộ dựng không vẽ nhà khảo sát — skipLots).
  // Từ 2026-12-15 mọi lô khảo sát đều có mô hình khoanh theo ảnh → không còn lô nào; khi đó không có nguồn này.
  const coMoHinh = lotsWithModels(canh);
  const loKhaoSat = new Set((canh.khaoSat ?? []).filter(f => f.properties?.nhom === 'nha').map(f => f.properties?.lo).filter(m => m && !coMoHinh.has(m)));
  if (!loKhaoSat.size) assert.equal(sources['mat-phang'].find(s => s.name === 'Đường nội bộ'), undefined, 'mọi lô khảo sát đã có mô hình → không đường nội bộ');
  if (loKhaoSat.size) {
    const noiBo = sources['mat-phang'].find(s => s.name === 'Đường nội bộ');
    assert.ok(noiBo, 'có lô khảo sát chưa có mô hình → có đường nội bộ');
    assert.equal(noiBo.build(noiBo.units.slice(0, 3))[0].material.name, 'duong-noi-bo');
    for (const s of Object.values(sources).flat()) if (FLAT.has(s.name)) assert.equal(s.clipFailed, 0, s.name);
  }
});

// ---- lớp giao thông thiết kế (spec 7.9): mesh 'Đường' tự sinh ← 'Đường thiết kế' (mặt đường + hè IFC) khi có mảnh
async function gtMau(canh) {
  const { proj } = engineSources(canh);
  const ll = (x, y) => proj.toLL(x, y);
  const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]].map(([a, b]) => [...ll(a, b), 2.1]);
  const f = (loai, x) => ({ type: 'Feature', properties: { loai, cao_do: 2.1, dien_tich_m2: 64 }, geometry: { type: 'Polygon', coordinates: [sq(x, 0, 8)] } });
  return { caoDoGoc: 2.1, fc: { type: 'FeatureCollection', features: [f('duong', 0), f('he', 10)] } };
}
const nameUnits = r => Object.fromEntries((r.sources['duong-nuoc'] || []).map(s => [s.name, s.units.length]));
/** canh mẫu + hai tim cắt nhau → roadnet có vỉa hè (net.paved) trong osm.greens. */
async function canhVeHe() {
  const canh = await canhMau();
  canh.nen.duong.features.push({ type: 'Feature', properties: { logioi: 20 }, geometry: { type: 'LineString', coordinates: [[106.8105, 20.973], [106.8105, 20.977]] } });
  return canh;
}

test('giaoThong: không truyền → nguồn duong-nuoc y như cũ, duongTai null; truyền → thay "Đường" bằng "Đường thiết kế", phần khác giữ', async () => {
  const canh = await canhMau();
  const base = engineSources(canh);
  const sub = engineSources(canh, { giaoThong: await gtMau(canh) });
  const a = nameUnits(base), b = nameUnits(sub);
  assert.ok('Đường' in a);
  assert.ok(!('Đường' in b));
  assert.ok(b['Đường thiết kế'] > 0);
  assert.ok(!('Đường hiện trạng' in b));
  for (const k of Object.keys(a)) if (k !== 'Đường') assert.equal(b[k], a[k], `nguồn "${k}" phải giữ nguyên`);
  assert.deepEqual(Object.keys(sub.sources).sort(), Object.keys(base.sources).sort());
  assert.deepEqual(JSON.stringify(sub.network), JSON.stringify(base.network));   // mạng xe không đổi
  assert.equal(base.duongTai, null);
  assert.equal(typeof sub.duongTai, 'function');
  assert.equal(sub.duongTai(4, 4), true);     // trong mảnh đường 0–8
  assert.equal(sub.duongTai(14, 4), false);   // mảnh hè
  assert.equal(sub.duongTai(500, 500), false);
  assert.equal(sub.stats.khoetLoi, 0);
  assert.ok(!('khoetLoi' in base.stats));
});

test('giaoThong: vỉa hè / dải bê tông của roadnet (osm.greens nguon "roadnet") không vào "Mảng xanh" khi có IFC', async () => {
  const canh = await canhVeHe();
  const base = engineSources(canh);
  const roadnet = base.M.osm.greens.filter(g => g.nguon === 'roadnet');
  assert.ok(roadnet.length > 0, 'fixture phải có vỉa hè roadnet');
  const sub = engineSources(canh, { giaoThong: await gtMau(canh) });
  const xanh = r => r.sources['mat-phang'].filter(s => s.name === 'Mảng xanh').reduce((n, s) => n + s.units.length, 0);
  assert.ok(xanh(sub) < xanh(base), `Mảng xanh còn ${xanh(sub)} đơn vị, trước ${xanh(base)}`);
  // osm của bộ dựng giữ nguyên (chỉ composeStatic nhận bản lọc)
  assert.equal(sub.M.osm.greens.filter(g => g.nguon === 'roadnet').length, roadnet.length);
  // mọi đơn vị còn lại không mang màu vỉa hè roadnet
  for (const s of sub.sources['mat-phang'].filter(s => s.name === 'Mảng xanh')) {
    const m = s.build(s.units)[0];
    const c = m.geometry.getAttribute('color');
    for (const hex of ['#cfccc4', '#b9b6ae']) {
      const t = new THREE.Color(hex);
      for (let i = 0; i < c.count; i++) assert.ok(Math.abs(c.getX(i) - t.r) + Math.abs(c.getY(i) - t.g) + Math.abs(c.getZ(i) - t.b) > 1e-3, `đỉnh ${i} màu ${hex}`);
    }
  }
});

test('giaoThong: khoét hào nước / dải cỏ giữa của roadnet khỏi mặt đường (duongTai false trong hào)', async () => {
  const canh = await canhMau();
  canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-3, 3] }] };
  const base = engineSources(canh);
  assert.ok(base.M.daiGiua.nuoc.length >= 1);
  const w = base.M.daiGiua.nuoc[0][0];
  const [cx, cy] = [w.reduce((s, p) => s + p[0], 0) / w.length, w.reduce((s, p) => s + p[1], 0) / w.length];
  const { proj } = base;
  // mảnh đường phủ kín quanh một điểm trong hào
  const r = 30;
  const ring = [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r], [cx - r, cy - r]].map(([a, b]) => [...proj.toLL(a, b), 2.1]);
  const gt = { caoDoGoc: 2.1, fc: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { loai: 'duong' }, geometry: { type: 'Polygon', coordinates: [ring] } }] } };
  const sub = engineSources(canh, { giaoThong: gt });
  assert.ok(base.M.daiGiua.nuoc.some(rs => pointInPolygon(cx, cy, rs)), 'tâm vành đầu nằm trong hào');
  assert.equal(sub.duongTai(cx, cy), false, 'tâm hào không còn mặt đường');
  assert.equal(sub.duongTai(cx + r - 0.5, cy + r - 0.5), true, 'góc mảnh xa hào còn mặt đường');
});

test('giaoThong + haoLien: tâm ngã giao trên hào — mặc định còn mặt đường (vượt hào), có haoLien thì bị khoét', async () => {
  const mk = async hien => {
    const canh = await canhMau();
    const pj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
    const ln = (pts, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: pts.map(([x, y]) => pj.toLL(x, y)) } });
    canh.nen.duong.features = [ln([[-200, 0], [200, 0]], { logioi: 103 }), ln([[0, 0], [0, 150]], { logioi: 20 }), ln([[0, -150], [0, 0]], { logioi: 20 })];
    canh.nen.longDuong = [1.5, 16.2, 17.2, 26, 27, 37.5].flatMap(y => [y, -y]).map(y => ln([[-210, y], [210, y]]));
    canh.nen.longDuong.push(ln([[-4, 37.5], [-4, 160]]), ln([[4, 37.5], [4, 160]]), ln([[-4, -160], [-4, -37.5]]), ln([[4, -160], [4, -37.5]]));
    canh.nen.nuoc = { type: 'FeatureCollection', features: [] };
    canh.lo = [];
    canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-26, 26] }], ...hien };
    return canh;
  };
  const r = 30;
  const poly = [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]];
  const c0 = await mk({});
  const b0 = engineSources(c0);
  assert.ok(b0.M.osm.junctions.some(x => !x.osm), 'có ngã giao roadnet');
  const gt = { caoDoGoc: 2.1, fc: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { loai: 'duong' }, geometry: { type: 'Polygon', coordinates: [poly.map(([a, b]) => [...b0.proj.toLL(a, b), 2.1])] } }] } };
  assert.equal(engineSources(c0, { giaoThong: gt }).duongTai(0, 0), true, 'mặc định: ngã giao còn mặt đường');
  const c1 = await mk({ haoLien: [[-40, -40, 40, 40]] });
  assert.equal(engineSources(c1, { giaoThong: gt }).duongTai(0, 0), false, 'haoLien: bị khoét');
});

test('giaoThong: lớp duong-nuoc dựng được, các lớp khác giống từng byte lần dựng không có giaoThong; kết quả có duongTai', async () => {
  const canh = await canhMau();
  const o1 = await tmpDir(), o2 = await tmpDir();
  const r1 = await buildEngineLayers(canh, { outDir: o1 });
  const r2 = await buildEngineLayers(canh, { outDir: o2, giaoThong: await gtMau(canh) });
  await checkLayer(r2.layers['duong-nuoc']);
  assert.equal(r1.duongTai, null);
  assert.equal(typeof r2.duongTai, 'function');
  assert.equal(r2.thongKeGiaoThong.manh, 2);
  const hash = async d => {
    const { createHash } = await import('node:crypto');
    const out = {};
    for (const f of (await fs.readdir(d, { recursive: true })).sort()) {
      const p = path.join(d, f);
      if ((await fs.stat(p)).isFile()) out[f] = createHash('sha256').update(await fs.readFile(p)).digest('hex');
    }
    return out;
  };
  for (const lop of Object.keys(r1.layers)) {
    if (lop === 'duong-nuoc' || lop === 'mat-phang') continue;   // mat-phang: vỉa hè roadnet bỏ khi có IFC (ca riêng ở trên)
    assert.deepEqual(await hash(path.join(o2, lop)), await hash(path.join(o1, lop)), `lớp ${lop} phải giống từng byte`);
  }
  assert.notDeepEqual(await hash(path.join(o2, 'duong-nuoc')), await hash(path.join(o1, 'duong-nuoc')));
});

// ---- đợt 1 task 4: cây, bụi, đèn theo IFC (cayDenIfc) và cao độ mặt lô (caoDoLo) ----
import { cayDenIfcSources } from '../server/tiles/layer-cay-den-ifc.mjs';
import { lotToLocal } from '../src/saban/lots.js';
import { LO_Y } from '../server/tiles/layer-sources.mjs';

/** canh mẫu có lô điện mặt trời (pin) và bãi đỗ xe để bộ dựng sinh pin + xe đỗ. */
async function canhPinXe() {
  const canh = await canhMau();
  canh.lo[1].chiTieu = { ...canh.lo[1].chiTieu, phanLop: 'X1', loaiDat: 'Đất điện mặt trời' };
  canh.lo[2].chiTieu = { ...canh.lo[2].chiTieu, phanLop: 'X2', loaiDat: 'Bãi đỗ xe' };
  return canh;
}
const hashDir = async d => {
  const { createHash } = await import('node:crypto');
  const out = {};
  for (const f of (await fs.readdir(d, { recursive: true })).sort()) {
    const p = path.join(d, f);
    if ((await fs.stat(p)).isFile()) out[f] = createHash('sha256').update(await fs.readFile(p)).digest('hex');
  }
  return out;
};
const ifcCay = (ma, x, y, extra = {}) => ({ ma, lop: 'IfcBuildingElementProxy', loai: 'cay', tenLoai: 'Cây xanh vỉa hè', trangThai: 'da-lam', vt: [x, y, 2.5], kt: [8, 8, 9], xoay: 0, ...extra });
const ifcDen = (ma, x, y) => ({ ma, lop: 'IfcLightFixture', loai: 'den', tenLoai: 'CotDen', trangThai: 'dang-lam', vt: [x, y, 2.5], kt: [2.2, 0.5, 13], xoay: 0.3 });

test('có cayDenIfc + cayUocTinh: false: không còn nguồn cây và cột đèn ước tính; xe đỗ, pin giữ như cũ', async () => {
  const canh = await canhPinXe();
  const base = engineSources(canh, { engineBuildings: true });
  const haTang = { 'cay-xanh': { doiTuong: [ifcCay('c1', 10, 10), ifcCay('c2', -20, 5)] }, 'chieu-sang': { doiTuong: [ifcDen('d1', 0, 0)] } };
  const sub = engineSources(canh, { engineBuildings: true, cayUocTinh: false, cayDenIfc: cayDenIfcSources(haTang, { caoDoGoc: 2.1 }) });
  const unitsOf = (r, name) => r.sources['cay-den'].filter(s => s.name === name).flatMap(s => s.units);
  // nguồn ước tính cũ
  assert.ok(unitsOf(base, 'Cây').length > 100, 'gốc có cây ước tính');
  assert.ok(base.sources['cay-den'].find(s => s.name === 'Đèn, pin, xe').units.some(u => u.type === 'lamps'));
  assert.equal(unitsOf(sub, 'Cây').length, 0, 'không còn cây ước tính');
  const xe = sub.sources['cay-den'].find(s => s.name === 'Đèn, pin, xe');
  const kinds = t => base.sources['cay-den'].find(s => s.name === 'Đèn, pin, xe').units.filter(u => u.type === t).length;
  assert.ok(kinds('solar') > 0 && kinds('parked') > 0, 'fixture có pin và xe đỗ');
  assert.deepEqual([...new Set(xe.units.map(u => u.type))].sort(), ['parked', 'solar']);
  for (const t of ['solar', 'parked']) {
    const want = base.sources['cay-den'].find(s => s.name === 'Đèn, pin, xe').units.filter(u => u.type === t).map(u => u.rec);
    assert.deepEqual(xe.units.filter(u => u.type === t).map(u => u.rec), want, t + ' giữ nguyên');
  }
  // thay vào đó: nguồn IFC
  const ifc = sub.sources['cay-den'].filter(s => s !== xe);
  assert.equal(ifc.reduce((n, s) => n + s.units.length, 0), 3);
  // các lớp khác không đổi
  for (const lop of ['duong-nuoc', 'nha', 'mat-phang', 'lo']) assert.deepEqual(sub.sources[lop].map(s => [s.name, s.units.length]), base.sources[lop].map(s => [s.name, s.units.length]));
});

test('có cayDenIfc rỗng (file có, chưa đối tượng nào đã làm) + cayUocTinh: false: vẫn bỏ cây và đèn ước tính', async () => {
  const canh = await canhPinXe();
  const r = engineSources(canh, { engineBuildings: true, cayUocTinh: false, cayDenIfc: [] });
  assert.equal(r.sources['cay-den'].length, 1);
  assert.ok(r.sources['cay-den'][0].units.every(u => u.type === 'solar' || u.type === 'parked'));
});

test('không có cayDenIfc / caoDoLo: mọi lớp giống hệt trước (so byte với kết quả không truyền tuỳ chọn)', async () => {
  const canh = await canhPinXe();
  const o1 = await tmpDir(), o2 = await tmpDir(), o3 = await tmpDir();
  await buildEngineLayers(canh, { outDir: o1, engineBuildings: true });
  await buildEngineLayers(canh, { outDir: o2, engineBuildings: true, cayDenIfc: null, caoDoLo: null });
  await buildEngineLayers(canh, { outDir: o3, engineBuildings: true, caoDoLo: new Map() });
  const h1 = await hashDir(o1);
  assert.ok(Object.keys(h1).length > 10);
  assert.deepEqual(await hashDir(o2), h1);
  assert.deepEqual(await hashDir(o3), h1, 'caoDoLo rỗng: lớp lo, mat-phang, nha… giống hệt');
});

test('caoDoLo: mặt lô có mã nằm ở yCanh + LO_Y, lô khác ở LO_Y', async () => {
  const canh = await canhMau();
  const caoDoLo = new Map([['CN-01', 0.5], ['CXCD-001', -0.04]]);
  const { sources } = engineSources(canh, { caoDoLo });
  const src = sources.lo[0];
  const yOf = ma => {
    const u = src.units.find(x => x.lot.ma === ma);
    const m = src.build([u])[0];
    const ys = new Set(Array.from({ length: m.geometry.getAttribute('position').count }, (_, i) => Math.round(m.geometry.getAttribute('position').getY(i) * 1e6) / 1e6));
    assert.equal(ys.size, 1, 'mặt lô phẳng');
    return [...ys][0];
  };
  assert.ok(Math.abs(yOf('CN-01') - (0.5 + LO_Y)) < 1e-6);
  assert.ok(Math.abs(yOf('CXCD-001') - (-0.04 + LO_Y)) < 1e-6);
  assert.equal(yOf('CN-02'), LO_Y);
  // bảng thuộc tính lô không đổi
  const m = src.build(src.units)[0];
  assert.equal(m.userData.lots.length, 3);
});

test('caoDoLo: mảng xanh và đường nội bộ trong lô có mã được nâng theo yCanh; ngoài lô giữ nguyên', async () => {
  const canh = await canhMau();
  const base = engineSources(canh);
  const sub = engineSources(canh, { caoDoLo: new Map([['CN-01', 0.5]]) });
  const lot = lotToLocal(canh.lo[0], sub.proj);
  const trongLo = (x, y) => lot.rings.some(p => pointInRing(x, y, p[0]));
  const a = base.sources['mat-phang'].find(s => s.name === 'Mảng xanh'), b = sub.sources['mat-phang'].find(s => s.name === 'Mảng xanh');
  assert.equal(a.units.length, b.units.length);
  const ga = a.build(a.units)[0].geometry.getAttribute('position'), gb = b.build(b.units)[0].geometry.getAttribute('position');
  let nang = 0, giu = 0;
  b.units.forEach((u, j) => {
    const d = [0, 1, 2].map(k => gb.getY(j * 3 + k) - ga.getY(j * 3 + k));
    const want = trongLo(u.x, u.y) ? 0.5 : 0;
    for (const v of d) assert.ok(Math.abs(v - want) < 1e-5, `tam giác ${j}: ${v} ≠ ${want}`);
    for (const k of [0, 2]) assert.equal(gb.getX(j * 3 + k), ga.getX(j * 3 + k));
    if (want) nang++; else giu++;
  });
  assert.ok(nang > 0 && giu > 0, `nâng ${nang}, giữ ${giu}`);
  // 'Nền' (đế khối đất) không đổi
  const na = base.sources['mat-phang'].find(s => s.name === 'Nền'), nb = sub.sources['mat-phang'].find(s => s.name === 'Nền');
  assert.deepEqual(Array.from(nb.build(nb.units)[0].geometry.getAttribute('position').array), Array.from(na.build(na.units)[0].geometry.getAttribute('position').array));
});

test('caoDoLo: nhà thuộc lô có mã được nâng theo yCanh (khối nhà và bồn nước), nhà lô khác giữ nguyên', async () => {
  const canh = await canhMau();
  const base = engineSources(canh, { engineBuildings: true });
  const sub = engineSources(canh, { engineBuildings: true, caoDoLo: new Map([['CN-01', 0.7]]) });
  const ub = base.sources.nha[0], us = sub.sources.nha[0];
  assert.equal(ub.units.length, us.units.length);
  const pa = ub.build(ub.units, 'k').map(p => p.object).find(o => o.name === 'Nhà'), pb = us.build(us.units, 'k').map(p => p.object).find(o => o.name === 'Nhà');
  const A = pa.geometry.getAttribute('position'), B = pb.geometry.getAttribute('position'), I = pa.geometry.getAttribute('bIndex');
  const recs = pa.userData.buildings;
  let nang = 0, giu = 0;
  for (let i = 0; i < A.count; i++) {
    const want = String(recs[I.getX(i)].lot) === 'CN-01' ? 0.7 : 0;
    assert.ok(Math.abs(B.getY(i) - A.getY(i) - want) < 1e-5);
    assert.equal(B.getX(i), A.getX(i));
    if (want) nang++; else giu++;
  }
  assert.ok(nang > 0 && giu > 0, `nâng ${nang}, giữ ${giu} đỉnh`);
});

// ---- task 10: cây ước tính thêm lại cạnh cây IFC (cayUocTinh, mặc định bật) ----
import { BAN_KINH_BU } from '../server/tiles/layer-cay-den-ifc.mjs';
test('cayUocTinh (mặc định): có cây IFC vẫn thêm cây ước tính (instancing), không cây nào cách cây IFC < 25 m; không cột đèn ước tính', async () => {
  const canh = await canhPinXe();
  const goc = engineSources(canh, { engineBuildings: false, cayUocTinh: false });
  const cayGoc = goc.sources['cay-den'].filter(s => s.name === 'Cây').flatMap(s => s.units);
  // cây IFC đặt đúng chỗ vài cây ước tính của bản không IFC (sát chúng) + một cây xa
  const ifc = cayGoc.slice(0, 5).map((u, i) => ifcCay('c' + i, u.x + 1, u.y));
  const sub = engineSources(canh, { engineBuildings: false, cayDenIfc: cayDenIfcSources({ 'cay-xanh': { doiTuong: ifc } }, { caoDoGoc: 2.1 }) });
  // cây ước tính gộp vào CÙNG nguồn với cây IFC (cùng khe instancing → lệnh vẽ không tăng theo nguồn)
  assert.equal(sub.sources['cay-den'].filter(s => s.name === 'Cây').length, 0, 'không có nguồn cây ước tính riêng');
  const nguon = sub.sources['cay-den'].find(s => s.units.some(u => u.uoc));
  assert.ok(nguon, 'có đơn vị cây ước tính');
  const us = nguon.units.filter(u => u.uoc);
  assert.equal(nguon.units.filter(u => !u.uoc).length, ifc.length, 'cây IFC giữ nguyên');
  // mọi cây của bản không IFC (đã qua treeOk) cách mọi cây IFC ≥ 25 m đều có mặt
  const co = new Set(us.map(u => u.x + ',' + u.y));
  const canCo = cayGoc.filter(g => ifc.every(o => Math.hypot(g.x - o.vt[0], g.y - o.vt[1]) >= BAN_KINH_BU));
  assert.ok(canCo.length > 100);
  for (const g of canCo) assert.ok(co.has(g.x + ',' + g.y), `cây (${g.x.toFixed(1)}, ${g.y.toFixed(1)}) của bản không IFC phải có`);
  for (const u of us) for (const o of ifc) assert.ok(Math.hypot(u.x - o.vt[0], u.y - o.vt[1]) >= BAN_KINH_BU, 'xa cây IFC ≥ 25 m');
  // cây ước tính vẫn là InstancedMesh (lệnh vẽ phẳng)
  const parts = nguon.build([...us.slice(0, 50), ...nguon.units.filter(u => !u.uoc)]);
  assert.ok(parts.length && parts.every(p => p.isInstancedMesh));
  const tan = parts.filter(p => p.name === 'Cây');
  assert.ok(tan.length <= 3, `tán: một InstancedMesh mỗi dáng (${tan.length})`);
  assert.equal(tan.reduce((n, p) => n + p.count, 0), 50 + ifc.length);
  // không cột đèn ước tính
  assert.ok(!sub.sources['cay-den'].some(s => s.units.some(u => u.type === 'lamps')));
  // tắt lại được
  const tat = engineSources(canh, { engineBuildings: false, cayUocTinh: false, cayDenIfc: cayDenIfcSources({ 'cay-xanh': { doiTuong: ifc } }, { caoDoGoc: 2.1 }) });
  assert.ok(!tat.sources['cay-den'].some(s => s.units.some(u => u.uoc)));
});

test('cây IFC giữa dải nước: không đơn vị nào của nguồn cay-den nằm trong M.osm.waterAreas', async () => {
  const canh = await canhMau();
  canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-3, 3] }] };
  const base = engineSources(canh);
  const w = base.M.daiGiua.nuoc[0][0];
  const [cx, cy] = [w.reduce((s, p) => s + p[0], 0) / w.length, w.reduce((s, p) => s + p[1], 0) / w.length];
  const trongNuoc = (x, y) => base.M.osm.waterAreas.some(a => !a.pool && pointInPolygon(x, y, a.rings));
  assert.ok(trongNuoc(cx, cy), 'tâm vành đầu nằm trong nước');
  const ifc = [ifcCay('trong-nuoc', cx, cy), ifcCay('ngoai-nuoc', cx + 400, cy + 400)];
  assert.ok(!trongNuoc(cx + 400, cy + 400));
  const sub = engineSources(canh, { engineBuildings: false, cayDenIfc: cayDenIfcSources({ 'cay-xanh': { doiTuong: ifc } }, { caoDoGoc: 2.1 }) });
  assert.equal(sub.cayDen.boNuoc, 1);
  assert.equal(sub.cayDen.boDuong, 0);
  const us = sub.sources['cay-den'].flatMap(s => s.units).filter(u => u.loai);
  for (const u of us) assert.ok(!trongNuoc(u.x, u.y), `(${u.x.toFixed(1)}, ${u.y.toFixed(1)}) trong nước`);
  assert.ok(us.some(u => !u.uoc && u.x === cx + 400), 'cây ngoài nước giữ');
});

test('cayDenIfc + giaoThong: cây IFC trên mặt đường thiết kế bị bỏ (boDuong), đèn giữ', async () => {
  const canh = await canhMau();
  const gt = await gtMau(canh);
  const probe = engineSources(canh, { giaoThong: gt });
  // tìm điểm trên đường
  const { areaRing } = probe;
  let p = null;
  const x0 = Math.min(...areaRing.map(a => a[0])), x1 = Math.max(...areaRing.map(a => a[0])), y0 = Math.min(...areaRing.map(a => a[1])), y1 = Math.max(...areaRing.map(a => a[1]));
  for (let x = x0; x < x1 && !p; x += 2) for (let y = y0; y < y1; y += 2) if (probe.duongTai(x, y)) { p = [x, y]; break; }
  assert.ok(p, 'có điểm trên mặt đường');
  const haTang = { 'cay-xanh': { doiTuong: [ifcCay('tren-duong', p[0], p[1])] }, 'chieu-sang': { doiTuong: [ifcDen('den-duong', p[0], p[1])] } };
  const r = engineSources(canh, { giaoThong: gt, cayUocTinh: false, cayDenIfc: cayDenIfcSources(haTang, { caoDoGoc: 2.1 }) });
  assert.equal(r.cayDen.boDuong, 1);
  const us = r.sources['cay-den'].flatMap(s => s.units).filter(u => u.loai);
  assert.deepEqual(us.map(u => u.loai), ['den']);
});

test('cayUocTinh: không cây ước tính nào trong lô đã có mô hình xưởng (mô hình có cây riêng); cây ven đường quy hoạch có mặt', async () => {
  const canh = await canhPinXe();
  // lô CN-01 có mô hình công trình
  canh.thuVien = [{ id: 'mh-1', loai: 'cong-trinh', file: 'x.glb' }];
  canh.congTrinh = [{ id: 'ct-1', moHinh: 'mh-1', lo: [canh.lo[0].id], trangThai: 'da-dat', lon: 0, lat: 0 }];
  const sub = engineSources(canh, { engineBuildings: false, cayDenIfc: cayDenIfcSources({ 'cay-xanh': { doiTuong: [ifcCay('c1', 0, 0)] } }, { caoDoGoc: 2.1 }) });
  const us = sub.sources['cay-den'].flatMap(s => s.units).filter(u => u.uoc);
  const lot = lotToLocal(canh.lo[0], sub.proj);
  assert.ok(us.length > 0);
  for (const u of us) assert.ok(!lot.rings.some(p => pointInRing(u.x, u.y, p[0])), 'không cây trong lô có mô hình');
});

test('cayUocTinh với cayDenIfc rỗng (chưa cây IFC nào đã làm): vẫn có cây ước tính, không cột đèn ước tính', async () => {
  const canh = await canhPinXe();
  const r = engineSources(canh, { engineBuildings: false, cayDenIfc: [] });
  const us = r.sources['cay-den'].flatMap(s => s.units);
  assert.ok(us.filter(u => u.uoc).length > 50);
  assert.ok(!us.some(u => u.type === 'lamps'));
});

test('cayUocTinh (fix 1): cây ước tính không phải "street" phải qua treeOk như trước task 10; không cây nào trong chân nhà khảo sát + 1 m', async () => {
  const canh = await canhPinXe();
  const goc = engineSources(canh, { engineBuildings: false, cayDenIfc: [] });
  const street = goc.sources['cay-den'].flatMap(s => s.units).filter(u => u.uoc && u.kieu === 'street');
  assert.ok(street.length > 20, 'có cây vỉa hè ước tính');
  // nhà khảo sát 14 × 14 m đặt đúng chỗ một cây vỉa hè
  const t = street[Math.floor(street.length / 2)], { proj } = goc;
  const vong = [[-7, -7], [7, -7], [7, 7], [-7, 7], [-7, -7]].map(([dx, dy]) => proj.toLL(t.x + dx, t.y + dy));
  canh.khaoSat = [{ type: 'Feature', properties: { loai: 'kho', nhom: 'nha' }, geometry: { type: 'Polygon', coordinates: [vong] } }];
  const r = engineSources(canh, { engineBuildings: false, cayDenIfc: [] });
  const us = r.sources['cay-den'].flatMap(s => s.units).filter(u => u.uoc);
  assert.ok(us.length > 20);
  for (const u of us) {
    assert.ok(typeof u.kieu === 'string', 'đơn vị mang loại cây của placeTrees');
    if (u.kieu !== 'street') assert.ok(r.M.treeOk(u.x, u.y), `cây ${u.kieu} (${u.x.toFixed(1)}, ${u.y.toFixed(1)}) phải qua treeOk`);
    const d = Math.hypot(Math.max(Math.abs(u.x - t.x) - 7, 0), Math.max(Math.abs(u.y - t.y) - 7, 0));
    assert.ok(d >= 1 - 1e-6, `cây (${u.x.toFixed(1)}, ${u.y.toFixed(1)}) trong chân nhà khảo sát + 1 m (cách ${d.toFixed(2)} m)`);
  }
});

// ---- kênh giữa hai đường một chiều (spec 7.9 điểm 4b): lô Songsuoi ≥ 50 % dưới mặt đường IFC ----
/** canh mẫu + hai lô Songsuoi 10×100 m (x 500–510 và 530–540, y 500–600): "K-AN" bị ẩn (nuocAn), "K-HIEN" đang hiện. */
async function canhKenh() {
  const canh = await canhMau();
  const { proj } = engineSources(canh);
  const lo = (ma, x) => ({
    id: 'lo-' + ma, ma, chiTieu: { phanLop: 'DAT_KHAC_Songsuoi_HT', loaiDat: 'Sông, kênh' },
    geom: { type: 'Polygon', coordinates: [[[x, 500], [x + 10, 500], [x + 10, 600], [x, 600], [x, 500]].map(([a, b]) => proj.toLL(a, b))] },
  });
  canh.lo.push(lo('K-AN', 500), lo('K-HIEN', 530));
  canh.duAn.hienTrang = { ...(canh.duAn.hienTrang || {}), nuocAn: ['lo:K-AN'] };
  return canh;
}
const gtPhu = (canh, x0, y0, x1, y1) => {
  const { proj } = engineSources(canh);
  const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([a, b]) => [...proj.toLL(a, b), 2.1]);
  return { caoDoGoc: 2.1, fc: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { loai: 'duong' }, geometry: { type: 'Polygon', coordinates: [ring] } }] } };
};

test('kênh giữa: lô Songsuoi dưới mặt đường bị khoét khỏi mặt đường, lô ẩn thêm nước, cây IFC trong kênh bị bỏ', async () => {
  const canh = await canhKenh();
  const phu = gtPhu(canh, 480, 480, 560, 620), xa = gtPhu(canh, -50, -50, -40, -40);
  const sub = engineSources(canh, { giaoThong: phu });
  const khong = engineSources(canh, { giaoThong: xa });
  assert.deepEqual(sub.kenhGiua.map(k => k.ma), ['K-AN', 'K-HIEN']);
  assert.equal(sub.thongKeGiaoThong.kenhGiua, 2);
  assert.deepEqual(khong.kenhGiua, []);
  assert.equal(khong.thongKeGiaoThong.kenhGiua, 0);
  assert.equal(sub.duongTai(505, 550), false, 'kênh ẩn: không còn mặt đường');
  assert.equal(sub.duongTai(535, 550), false, 'kênh hiện: không còn mặt đường');
  assert.equal(sub.duongTai(520, 550), true, 'dải đường giữa hai kênh còn');
  assert.equal(sub.duongTai(490, 550), true);
  // nước: lô ẩn được thêm (lô hiện đã có sẵn từ engine-model → không trùng)
  const nuoc = r => (r.sources['duong-nuoc'].find(s => s.name === 'Mặt nước')?.units.length ?? 0);
  assert.ok(nuoc(sub) > nuoc(khong), `Mặt nước ${nuoc(sub)} > ${nuoc(khong)}`);
  // không giaoThong: hành vi cũ
  const base = engineSources(canh);
  assert.deepEqual(base.kenhGiua, []);
  assert.equal(base.thongKeGiaoThong, null);
  // cây IFC ở tâm lô ẩn / hiện bị bỏ (trong nước), cây trên dải đường bị bỏ (boDuong), cây xa giữ
  const ifc = [ifcCay('an', 505, 550), ifcCay('hien', 535, 550), ifcCay('dai', 520, 550), ifcCay('xa', 700, 700)];
  const dich = o => engineSources(canh, { engineBuildings: false, giaoThong: phu, cayUocTinh: false, cayDenIfc: cayDenIfcSources({ 'cay-xanh': { doiTuong: ifc } }, { caoDoGoc: 2.1 }), ...o });
  const r = dich();
  assert.equal(r.cayDen.boNuoc, 2, 'cây trong kênh ẩn + kênh hiện');
  assert.equal(r.cayDen.boDuong, 1, 'cây ở dải đường giữa hai kênh vẫn là cây trên đường');
  const us = r.sources['cay-den'].flatMap(s => s.units).filter(u => u.loai);
  assert.deepEqual(us.map(u => u.x), [700]);
});

test('kênh giữa bo tròn (spec 7.9 điểm 4d): góc lô là mặt đường, tâm lô là nước; lô ẩn / hiện đều không có nước ở góc', async () => {
  const canh = await canhKenh();
  const { proj } = engineSources(canh);
  const tim = x => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x, 400], [x, 700]].map(([a, b]) => proj.toLL(a, b)) } });
  const feats = canh.nen.duong?.features ?? (Array.isArray(canh.nen.duong) ? canh.nen.duong : []);
  canh.nen = { ...canh.nen, duong: { type: 'FeatureCollection', features: [...feats, tim(505), tim(535)] } };
  const phu = gtPhu(canh, 480, 480, 560, 620);
  const r = engineSources(canh, { giaoThong: phu });
  assert.equal(r.thongKeGiaoThong.kenhBoCong, 2);
  assert.ok(r.kenhGiua.every(k => Array.isArray(k.vien) && k.vien.length === 1));
  const nuoc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length >= 3);
  const trongNuoc = (x, y) => nuoc.some(w => pointInPolygon(x, y, w.rings));
  for (const x0 of [500, 530]) {
    for (const [dx, dy] of [[0.5, 500.5], [9.5, 500.5], [0.5, 599.5], [9.5, 599.5]]) {
      assert.equal(r.duongTai(x0 + dx, dy), true, `góc lô (${x0 + dx}, ${dy}) là mặt đường`);
      assert.equal(trongNuoc(x0 + dx, dy), false, `góc lô (${x0 + dx}, ${dy}) không có nước`);
    }
    assert.equal(r.duongTai(x0 + 5, 550), false, 'tâm lô không còn mặt đường');
    assert.equal(trongNuoc(x0 + 5, 550), true, 'tâm lô có nước');
  }
});

test('kênh giữa vắt mép hào bo tròn: phần thò ra ngoài hào (hành lang ±12 m) là mặt đường lấp, không nước (spec 7.9 điểm 4d)', async () => {
  const canh = await canhMau();
  const { proj } = engineSources(canh);
  const ln = (pts, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: pts.map(([x, y]) => proj.toLL(x, y)) } });
  // trục chính tổng hợp như tests/engine-model.test.mjs: hào ±26, hộp vungBoNuoc ±40 → đầu hào bo tròn ở x ≈ 40
  canh.nen.duong = { type: 'FeatureCollection', features: [ln([[-200, 0], [200, 0]], { logioi: 103 }), ln([[0, 0], [0, 150]], { logioi: 20 }), ln([[0, -150], [0, 0]], { logioi: 20 })] };
  canh.nen.longDuong = { type: 'FeatureCollection', features: [1.5, 16.2, 17.2, 26, 27, 37.5].flatMap(y => [y, -y]).map(y => ln([[-210, y], [210, y]])) };
  canh.nen.nuoc = { type: 'FeatureCollection', features: [] };
  canh.lo = [];
  const lo = (ma, y0, y1) => ({
    id: 'lo-' + ma, ma, chiTieu: { phanLop: 'DAT_KHAC_Songsuoi_HT', loaiDat: 'Sông, kênh' },
    geom: { type: 'Polygon', coordinates: [[[20, y0], [52, y0], [52, y1], [20, y1], [20, y0]].map(([a, b]) => proj.toLL(a, b))] },
  });
  canh.lo.push(lo('K-AN', 20, 30), lo('K-HIEN', -30, -20)); // vắt mép hào (y = ±26), thò quá đầu hào
  canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-26, 26] }], vungBoNuoc: [[-40, -40, 40, 40]], nuocAn: ['lo:K-AN'] };
  const phu = gtPhu(canh, -10, -60, 110, 60);
  const r = engineSources(canh, { giaoThong: phu });
  assert.deepEqual(r.kenhGiua.map(k => k.ma).sort(), ['K-AN', 'K-HIEN']);
  const nuoc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length >= 3);
  const trongNuoc = (x, y) => nuoc.some(w => pointInPolygon(x, y, w.rings));
  for (const sg of [1, -1]) {
    for (const [x, y] of [[45, 28], [46, 22], [49, 25]]) {
      assert.equal(trongNuoc(x, sg * y), false, `đuôi (${x}, ${sg * y}) không có nước`);
      assert.equal(r.duongTai(x, sg * y), true, `đuôi (${x}, ${sg * y}) là mặt đường lấp`);
    }
  }
  assert.equal(trongNuoc(100, 0), true, 'thân hào vẫn là nước');
});

// ---- lô cây xanh chuyên dụng rộng dưới mặt đường cũng là hào giữa hai đường (spec 7.9 điểm 4b, chủ dự án 2026-12-14) ----
test('kênh giữa: lô cây xanh chuyên dụng rộng 25 m dưới mặt đường là hào bo tròn (loai cxcd); lô hẹp không; nước thắng mảng xanh', async () => {
  const canh = await canhKenh();
  const { proj } = engineSources(canh);
  const lo = (ma, x0, x1, y0, y1) => ({
    id: 'lo-' + ma, ma, chiTieu: { phanLop: 'DAT_Cayxanhchuyendung_HT', loaiDat: 'Cây xanh chuyên dụng' },
    geom: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([a, b]) => proj.toLL(a, b))] },
  });
  canh.lo.push(lo('CX-RONG', 600, 625, 500, 600), lo('CX-HEP', 640, 644, 500, 600));
  const tim = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[612.5, 400], [612.5, 700]].map(([a, b]) => proj.toLL(a, b)) } };
  const feats = canh.nen.duong?.features ?? (Array.isArray(canh.nen.duong) ? canh.nen.duong : []);
  canh.nen = { ...canh.nen, duong: { type: 'FeatureCollection', features: [...feats, tim] } };
  const phu = gtPhu(canh, 480, 480, 660, 620);
  const r = engineSources(canh, { giaoThong: phu });
  assert.deepEqual(r.kenhGiua.map(k => [k.ma, k.loai]), [['K-AN', 'kenh'], ['K-HIEN', 'kenh'], ['CX-RONG', 'cxcd']]);
  assert.equal(r.thongKeGiaoThong.kenhGiua, 3);
  assert.equal(r.thongKeGiaoThong.kenhGiuaCxcd, 1);
  const nuoc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length >= 3);
  const trongNuoc = (x, y) => nuoc.some(w => pointInPolygon(x, y, w.rings));
  assert.equal(trongNuoc(612.5, 550), true, 'tâm lô cxcd rộng có nước');
  assert.equal(r.duongTai(612.5, 550), false, 'tâm lô cxcd rộng không còn mặt đường');
  for (const [x, y] of [[600.5, 500.5], [624.5, 500.5], [600.5, 599.5], [624.5, 599.5]]) {
    assert.equal(r.duongTai(x, y), true, `góc lô (${x}, ${y}) là mặt đường`);
    assert.equal(trongNuoc(x, y), false, `góc lô (${x}, ${y}) không có nước`);
  }
  assert.equal(r.duongTai(642, 550), true, 'lô cxcd hẹp vẫn là mặt đường');
  assert.equal(trongNuoc(642, 550), false);
  // nước thắng: không mảng xanh (lô cxcd) trong viên thuốc
  const trongXanh = (x, y) => r.osm.greens.some(g => g.landuse && g.rings?.[0]?.length >= 3 && pointInPolygon(x, y, g.rings));
  assert.equal(trongXanh(612.5, 550), false, 'không mảng xanh trong hào');
  assert.equal(trongXanh(642, 550), true, 'lô hẹp vẫn có mảng xanh');
});

test('kênh giữa: lô cxcd chồng lô kênh → nước hợp lại, không hai lớp chồng nhau', async () => {
  const canh = await canhKenh();
  const { proj } = engineSources(canh);
  const lo = (ma, x0, x1, y0, y1) => ({
    id: 'lo-' + ma, ma, chiTieu: { phanLop: 'DAT_Cayxanhchuyendung_HT' },
    geom: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([a, b]) => proj.toLL(a, b))] },
  });
  canh.lo.push(lo('CX-TRUNG', 500, 525, 500, 600));   // phủ lô K-AN (500–510)
  const r = engineSources(canh, { giaoThong: gtPhu(canh, 480, 480, 560, 620) });
  const nuoc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length >= 3);
  const so = (x, y) => nuoc.filter(w => pointInPolygon(x, y, w.rings)).length;
  assert.equal(so(505, 550), 1, 'chỗ lô kênh ẩn chồng lô cxcd: đúng một lớp nước');
  assert.equal(so(517, 550), 1, 'phần cxcd ngoài lô kênh có nước');
});

// ---- nối viên thuốc liên tiếp (spec 7.9 điểm 4e): khe giữa hai lô kênh liên tiếp không có ngã giao → hào liền ----
test('kênh giữa: hai lô kênh liên tiếp cách 40 m trên cùng đường nhánh, không ngã giao → một hào liền (khe là nước, không mặt đường)', async () => {
  const canh = await canhMau();
  const { proj } = engineSources(canh);
  const ln = (pts) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(([x, y]) => proj.toLL(x, y)) } });
  const lo = (ma, y0, y1) => ({
    id: 'lo-' + ma, ma, chiTieu: { phanLop: 'DAT_KHAC_Songsuoi_HT', loaiDat: 'Sông, kênh' },
    geom: { type: 'Polygon', coordinates: [[[500, y0], [512, y0], [512, y1], [500, y1], [500, y0]].map(([a, b]) => proj.toLL(a, b))] },
  });
  canh.lo.push(lo('K-1', 500, 600), lo('K-2', 640, 740));
  canh.duAn.hienTrang = { ...(canh.duAn.hienTrang || {}), nuocAn: ['lo:K-1', 'lo:K-2'] };
  canh.nen = { ...canh.nen, duong: { type: 'FeatureCollection', features: [ln([[506, 400], [506, 900]])] } };
  const phu = gtPhu(canh, 480, 480, 540, 760);
  const r = engineSources(canh, { giaoThong: phu });
  assert.equal(r.thongKeGiaoThong.kenhNoi, 1);
  assert.deepEqual(r.kenhGiua.map(k => k.ma), ['K-1+K-2']);
  assert.equal(r.thongKeGiaoThong.kenhGiua, 2, 'kenhGiua đếm lô gốc');
  const nuoc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length >= 3);
  const trongNuoc = (x, y) => nuoc.some(w => pointInPolygon(x, y, w.rings));
  assert.equal(r.duongTai(506, 620), false, 'điểm giữa khe không còn mặt đường');
  assert.equal(trongNuoc(506, 620), true, 'điểm giữa khe là nước');
  assert.equal(trongNuoc(506, 550) && trongNuoc(506, 700), true);
  assert.equal(trongNuoc(501, 500.5), false, 'đầu ngoài cùng vẫn bo tròn');
  assert.equal(r.duongTai(501, 500.5), true);
});
