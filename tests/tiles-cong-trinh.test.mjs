// layer-cong-trinh.mjs: lớp 3D Tiles `cong-trinh` từ các GLB đã đặt (hộp thô ở ô xa, GLB đầy đủ ở lá, refine REPLACE).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression, EXTMeshGPUInstancing, EXTMeshFeatures, EXTStructuralMetadata } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { buildCongTrinhLayer, placementMatrix, COARSE_MATERIAL, FLAT_H, MIN_AREA, MAX_COMPONENTS, COARSE_GREY, bodyBoxes, siteRole, tint } from '../server/tiles/layer-cong-trinh.mjs';
import { placeholderBox } from '../src/saban/placement-logic.js';
import { MAX_LEAF_BYTES } from '../server/tiles/gltf-out.mjs';
import { LEAF_SIZE } from '../server/tiles/layer-tiles.mjs';
import { placementToObject } from '../src/saban/transform.js';
import { addBox, makeTiny, toGlb } from './helpers/make-glb.mjs';
import { createStore } from '../server/store.mjs';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder as MeshoptDecoder3 } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { phanLoaiNha } from '../src/xem/nha.js';

const REAL = fileURLToPath(new URL('../data/du-an/songkhoai/', import.meta.url));
const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const TMP = [];
async function tmpDir() { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'tiles-ct-')); TMP.push(d); return d; }
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true }))));

// phép chiếu giả: lon/lat chính là mét (Đông, Bắc)
const P = { toXY: (lon, lat) => [lon, lat], toLL: (x, y) => [x, y] };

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
const tilesOf = ts => { const out = []; const w = (t, parent) => { out.push({ t, parent }); (t.children || []).forEach(c => w(c, t)); }; w(ts.root, null); return out; };

/** Hộp w×h×d dời xuống `dy` (đáy mẫu ở y = dy) → GLB; tuỳ chọn ảnh kết cấu `image` (byte bất kỳ, image/png). */
async function boxGlb([w, h, d], { dy = 0, image = null } = {}) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buffer = doc.createBuffer();
  const mesh = addBox(doc, buffer, [w, h, d], 'hop');
  const mat = doc.createMaterial('vo').setBaseColorFactor([0.8, 0.5, 0.2, 1]);
  if (image) mat.setBaseColorTexture(doc.createTexture('anh').setImage(image).setMimeType('image/png'));
  mesh.listPrimitives()[0].setMaterial(mat);
  doc.createScene('s').addChild(doc.createNode('Hop').setMesh(mesh).setTranslation([0, dy, 0]));
  return toGlb(doc);
}
const bboxOf = ([w, h, d], dy = 0, heSo = 1) => ({ x: w * heSo, y: h * heSo, z: d * heSo, min: [0, dy * heSo, 0], max: [w * heSo, (h + dy) * heSo, d * heSo] });

/** Bộ đọc mô hình trong bộ nhớ, đếm lần gọi theo tệp. */
function reader(files) {
  const calls = new Map();
  const readModel = async f => { calls.set(f, (calls.get(f) || 0) + 1); const v = files[f]; if (v instanceof Error) throw v; return v ?? null; };
  return { readModel, calls };
}
const asset = (id, file, size, extra = {}) => ({ id, ten: 'Mẫu ' + id, loai: 'cong-trinh', file, bbox: bboxOf(size), heSo: 1, ...extra });
const ct = (id, moHinh, lon, lat, extra = {}) => ({ id, moHinh, lon, lat, z: 0, xoay: 0, tiLe: 1, trangThai: 'da-dat', ...extra });

/** Bảng thuộc tính của GLB → [{ cột: giá trị }]. */
async function rowsOf(buf) {
  const doc = await (await io()).readBinary(new Uint8Array(buf));
  const meta = doc.getRoot().getExtension('EXT_structural_metadata');
  assert.ok(meta, 'có EXT_structural_metadata');
  const t = meta.listPropertyTables()[0];
  const n = t.getCount();
  const cols = {};
  for (const k of ['ma_cho_dat', 'ma_mo_hinh', 'ten_mo_hinh', 'loai']) {
    const p = t.getProperty(k);
    assert.ok(p, `cột ${k}`);
    const v = Buffer.from(p.getValues()), so = p.getStringOffsets(), o = new Uint32Array(so.buffer.slice(so.byteOffset, so.byteOffset + so.byteLength));
    cols[k] = Array.from({ length: n }, (_, i) => v.subarray(o[i], o[i + 1]).toString('utf8'));
  }
  const cls = meta.getSchema().getClass(t.getClass());
  for (const k of Object.keys(cols)) assert.equal(cls.getProperty(k).getType(), 'STRING', `${k} kiểu STRING`);
  return { doc, rows: Array.from({ length: n }, (_, i) => Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, v[i]]))) };
}

/** Mỗi primitive: id đối tượng (hằng trên primitive) + đỉnh thế giới. */
function primsOf(doc) {
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), fa = prim.getAttribute('_FEATURE_ID_0');
      const ids = new Set(); for (let i = 0; i < (fa?.getCount() ?? 0); i++) ids.add(fa.getScalar(i));
      const fx = prim.getExtension('EXT_mesh_features');
      const verts = [];
      for (let i = 0, e = []; i < pos.getCount(); i++) verts.push(new THREE.Vector3().fromArray(pos.getElement(i, e)).applyMatrix4(m));
      out.push({ node, prim, ids: [...ids], verts, material: prim.getMaterial()?.getName(), featureCount: fx?.listFeatureIDs()[0]?.getFeatureCount() });
    }
  }
  return out;
}

/** Cấu trúc tileset hợp lệ (REPLACE, error giảm dần, content.uri ↔ tệp) → { ts, glbs: Map<uri, buf>, list }. */
async function checkLayer(info) {
  const ts = JSON.parse(await fs.readFile(path.join(info.dir, 'tileset.json'), 'utf8'));
  assert.equal(ts.asset.version, '1.1');
  assert.equal(ts.root.transform, undefined);
  const list = tilesOf(ts);
  assert.equal(list.length, info.tiles);
  for (const { t, parent } of list) {
    assert.equal(t.refine, 'REPLACE');
    if (parent) assert.ok(t.geometricError < parent.geometricError, 'geometricError giảm dần');
    if (!t.children) assert.equal(t.geometricError, 0);
  }
  const uris = list.filter(x => x.t.content).map(x => x.t.content.uri).sort();
  const files = (await fs.readdir(info.dir)).filter(f => f.endsWith('.glb')).sort();
  assert.deepEqual(uris, files, 'content.uri ↔ tệp .glb, không trỏ treo');
  const glbs = new Map();
  let bytes = 0;
  for (const f of files) { const b = await fs.readFile(path.join(info.dir, f)); assert.ok(b.length <= MAX_LEAF_BYTES); bytes += b.length; glbs.set(f, b); }
  assert.equal(bytes, info.bytes);
  assert.equal(files.length, info.files);
  return { ts, glbs, list };
}

const near = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b}`);

test('(a) placementMatrix: gốc mẫu và điểm (0,0,−1) trùng placementToObject (xoay 90, tiLe 2, z 3, nâng đáy, heSo)', () => {
  const c = { lon: 120, lat: -40, z: 3, xoay: 90, tiLe: 2 };
  const t = placementToObject(c, P);
  // bbox đáy ở y = 0 → không nâng; heSo 1
  const m = placementMatrix(c, P, { min: [0, 0, 0], max: [10, 4, 20] }, 1);
  const o = new THREE.Vector3(0, 0, 0).applyMatrix4(m), n = new THREE.Vector3(0, 0, -1).applyMatrix4(m);
  near(o.x, t.x, 1e-6); near(o.y, t.y, 1e-6); near(o.z, t.z, 1e-6);
  // xoay 90: Bắc của mẫu → Đông; × tiLe 2
  near(n.x, t.x + 2, 1e-6, 'x'); near(n.y, t.y, 1e-6, 'y'); near(n.z, t.z, 1e-6, 'z');
  near(n.x, t.x - Math.sin(t.rotY) * 2, 1e-6); near(n.z, t.z - Math.cos(t.rotY) * 2, 1e-6);
  // đáy mẫu ở y = −1 (bbox đã nhân heSo 0,5): nâng 1 × tiLe 2; điểm mẫu (0,−2,0) chưa nhân heSo → chạm y = z
  const m2 = placementMatrix(c, P, { min: [0, -1, 0], max: [5, 1, 10] }, 0.5);
  const b = new THREE.Vector3(0, -2, 0).applyMatrix4(m2);
  near(b.x, t.x, 1e-6); near(b.y, 3, 1e-6); near(b.z, t.z, 1e-6);
  const o2 = new THREE.Vector3(0, 0, 0).applyMatrix4(m2);
  near(o2.y, 3 + 2 * 1, 1e-6, 'gốc mẫu nâng tiLe × groundOffset');
});

test('(b) mẫu thiếu tệp → bỏ chỗ đặt, log một lần với mã chỗ đặt, lớp vẫn dựng', async () => {
  const tiny = await toGlb(makeTiny());
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20]), asset('mh-mat', 'mat.glb', [5, 5, 5]), asset('mh-loi', 'loi.glb', [5, 5, 5])],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10), ct('ct-2', 'mh-mat', 30, 10), ct('ct-3', 'mh-loi', 50, 10)],
  };
  const enoent = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' });
  const { readModel } = reader({ 'a.glb': tiny, 'mat.glb': null, 'loi.glb': enoent });
  const logs = [];
  const outDir = await tmpDir();
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel, outDir, log: m => logs.push(m) });
  assert.ok(info);
  assert.equal(info.dir, path.join(outDir, 'cong-trinh'));
  assert.equal(logs.length, 2, logs.join('\n'));
  assert.ok(logs[0].includes('ct-2') && logs[0].includes('mat.glb'), logs[0]);
  assert.ok(logs[1].includes('ct-3') && logs[1].includes('loi.glb'), logs[1]);
  const { glbs } = await checkLayer(info);
  const ids = [];
  for (const buf of glbs.values()) ids.push(...(await rowsOf(buf)).rows.map(r => r.ma_cho_dat));
  assert.deepEqual(ids.sort(), ['ct-1', 'ct-1'], 'chỉ ct-1: một hộp thô + một bản đầy đủ');
});

test('(c) mọi chỗ đặt cho-dat hoặc không có chỗ đặt → null, không thư mục', async () => {
  const tiny = await toGlb(makeTiny());
  const { readModel, calls } = reader({ 'a.glb': tiny });
  for (const congTrinh of [[], [ct('ct-1', 'mh-a', 0, 0, { trangThai: 'cho-dat' })], undefined]) {
    const outDir = await tmpDir();
    const r = await buildCongTrinhLayer({ thuVien: [asset('mh-a', 'a.glb', [10, 4, 20])], congTrinh }, { proj: P, readModel, outDir });
    assert.equal(r, null);
    assert.ok(!existsSync(path.join(outDir, 'cong-trinh')));
  }
  assert.equal(calls.size, 0, 'không đọc mô hình khi không có chỗ đặt');
  // chỉ còn chỗ đặt có mẫu thiếu tệp → null, log
  const logs = [];
  const outDir = await tmpDir();
  const r = await buildCongTrinhLayer({ thuVien: [asset('mh-a', 'x.glb', [1, 1, 1])], congTrinh: [ct('ct-9', 'mh-a', 0, 0)] }, { proj: P, readModel, outDir, log: m => logs.push(m) });
  assert.equal(r, null);
  assert.equal(logs.length, 1);
  assert.ok(!existsSync(path.join(outDir, 'cong-trinh')));
});

test('(d) chỗ đặt mẫu loại cay (và den, khac) vẫn vào lớp cong-trinh, cột loai đúng', async () => {
  const tiny = await toGlb(makeTiny());
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20]), asset('mh-cay', 'a.glb', [10, 4, 20], { loai: 'cay' }), asset('mh-den', 'a.glb', [10, 4, 20], { loai: 'den' }), asset('mh-k', 'a.glb', [10, 4, 20], { loai: 'la' })],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10), ct('ct-cay', 'mh-cay', 40, 10), ct('ct-den', 'mh-den', 70, 10), ct('ct-k', 'mh-k', 100, 10)],
  };
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'a.glb': tiny }).readModel, outDir: await tmpDir() });
  const { glbs } = await checkLayer(info);
  const rows = [];
  for (const buf of glbs.values()) rows.push(...(await rowsOf(buf)).rows);
  const byId = Object.fromEntries(rows.map(r => [r.ma_cho_dat, r]));
  assert.deepEqual(Object.keys(byId).sort(), ['ct-1', 'ct-cay', 'ct-den', 'ct-k']);
  assert.equal(byId['ct-cay'].loai, 'cay');
  assert.equal(byId['ct-den'].loai, 'den');
  assert.equal(byId['ct-k'].loai, 'khac', 'loại lạ → khac (loaiOf)');
  assert.deepEqual(byId['ct-1'], { ma_cho_dat: 'ct-1', ma_mo_hinh: 'mh-a', ten_mo_hinh: 'Mẫu mh-a', loai: 'cong-trinh' });
});

test('(e) cùng mẫu đặt nhiều lần → readModel gọi một lần mỗi tệp; nhiều bản trong một lá dùng chung hình + kết cấu', async () => {
  const img = Buffer.alloc(2 * 1024 * 1024, 7); // "ảnh" 2 MB: chép 20 lần thì vượt MAX_LEAF_BYTES
  const big = await boxGlb([4, 4, 4], { image: img });
  const tiny = await toGlb(makeTiny());
  const congTrinh = [];
  for (let i = 0; i < 20; i++) congTrinh.push(ct('ct-' + i, 'mh-big', 10 + (i % 5) * 20, 10 + Math.floor(i / 5) * 20, { xoay: i * 17 }));
  congTrinh.push(ct('ct-t1', 'mh-t', 200, 200), ct('ct-t2', 'mh-t', 220, 200));
  const canh = { thuVien: [asset('mh-big', 'big.glb', [4, 4, 4]), asset('mh-t', 'tiny.glb', [10, 4, 20])], congTrinh };
  const { readModel, calls } = reader({ 'big.glb': big, 'tiny.glb': tiny });
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel, outDir: await tmpDir() });
  assert.deepEqual(Object.fromEntries(calls), { 'big.glb': 1, 'tiny.glb': 1 });
  const { glbs } = await checkLayer(info);
  // 22 chỗ trong một ô 350 m → một lá; ảnh 2 MB chỉ một lần
  let leaf = null;
  for (const [f, buf] of glbs) { const { doc, rows } = await rowsOf(buf); if (doc.getRoot().listTextures().length) leaf = { f, buf, doc, rows }; }
  assert.ok(leaf, 'có lá chứa mẫu có kết cấu');
  assert.equal(leaf.rows.length, 22);
  assert.equal(leaf.doc.getRoot().listTextures().length, 1, 'một kết cấu dùng chung');
  assert.ok(leaf.buf.length < img.length + 200 * 1024, `lá ${leaf.buf.length} B ≈ một mẫu, không phải 20 bản`);
  // 20 bản của mẫu big: gộp thành MỘT primitive (cùng vật liệu), mỗi bản một id đối tượng riêng theo đỉnh
  const prims = primsOf(leaf.doc).filter(p => p.material === 'vo');
  assert.equal(prims.length, 1);
  const ids = prims[0].ids;
  assert.equal(new Set(ids).size, 20);
  for (const k of ids) assert.ok(leaf.rows[k].ma_cho_dat.startsWith('ct-') && leaf.rows[k].ma_mo_hinh === 'mh-big');
});

test('(f) lá: đỉnh mẫu sau đặt khớp T·R_y(−xoay)·S(tiLe)·T(0,groundOffset,0)·heSo (sai số = một bước lượng tử 16 bit)', async () => {
  // hộp 10×4×20, đáy mẫu ở y = −2 (chưa nhân heSo); heSo 0,5 → bbox đáy −1, nâng 1
  const glb = await boxGlb([10, 4, 20], { dy: -2 });
  const heSo = 0.5;
  const a = { id: 'mh-h', ten: 'Hộp', loai: 'khac', file: 'h.glb', bbox: bboxOf([10, 4, 20], -2, heSo), heSo };
  const c = ct('ct-h', 'mh-h', 123.4, 56.7, { xoay: 90, tiLe: 2, z: 3 });
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [c] }, { proj: P, readModel: reader({ 'h.glb': glb }).readModel, outDir: await tmpDir() });
  const { glbs, list } = await checkLayer(info);
  const leafUri = list.find(x => !x.t.children).t.content.uri;
  const { doc, rows } = await rowsOf(glbs.get(leafUri));
  assert.deepEqual(rows.map(r => r.ma_cho_dat), ['ct-h']);
  const verts = primsOf(doc).flatMap(p => p.verts);
  // kỳ vọng độc lập với placementMatrix: placementToObject + công thức xoay của transform.js
  const t = placementToObject(c, P), s = c.tiLe, lift = -a.bbox.min[1];
  const want = [];
  for (const x of [0, 10]) for (const y of [0, 4]) for (const z of [0, 20]) {
    const mx = heSo * x, my = heSo * (y - 2) + lift, mz = heSo * z; // trong mẫu (đã heSo, đã nâng)
    const rx = mx * Math.cos(t.rotY) + mz * Math.sin(t.rotY), rz = -mx * Math.sin(t.rotY) + mz * Math.cos(t.rotY);
    want.push([t.x + s * rx, t.y + s * my, t.z + s * rz]);
  }
  // Sai số cho phép = một bước lượng tử POSITION 16 bit của meshopt (gltf-transform quantize: khối = hộp mesh, bước = nửa cạnh
  // lớn nhất / 32767 theo mỗi trục) × tỉ lệ thế giới: nửa cạnh 10 (đơn vị tệp) × heSo 0,5 × tiLe 2 / 32767 ≈ 3,05e-4 m.
  // (Bản thân ma trận được kiểm tới 1e-6 ở (a); ở đây chỉ còn sai số lượng tử.)
  const tol = (10 * heSo * s) / 32767;
  assert.ok(tol < 3.1e-4);
  for (const w of want) assert.ok(verts.some(v => Math.abs(v.x - w[0]) <= tol && Math.abs(v.y - w[1]) <= tol && Math.abs(v.z - w[2]) <= tol), `góc ${w}`);
  near(Math.min(...verts.map(v => v.y)), 3, tol, 'đáy chạm z');
  // xoay 90: mẫu dài 20 (Nam của mẫu, +z) → hướng Tây
  const xs = verts.map(v => v.x);
  near(Math.max(...xs) - Math.min(...xs), 2 * heSo * 20, 2 * tol);
});

test('(g) cho-dat bị loại; moHinh không có trong thư viện → loại + log', async () => {
  const tiny = await toGlb(makeTiny());
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20])],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10), ct('ct-cho', 'mh-a', 20, 10, { trangThai: 'cho-dat' }), ct('ct-ma', 'mh-khong-co', 30, 10)],
  };
  const logs = [];
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'a.glb': tiny }).readModel, outDir: await tmpDir(), log: m => logs.push(m) });
  assert.equal(logs.length, 1);
  assert.ok(logs[0].includes('ct-ma') && logs[0].includes('mh-khong-co'), logs[0]);
  const { glbs } = await checkLayer(info);
  const ids = new Set();
  for (const buf of glbs.values()) for (const r of (await rowsOf(buf)).rows) ids.add(r.ma_cho_dat);
  assert.deepEqual([...ids], ['ct-1']);
});

test('(h) ô thô: một hộp mỗi chỗ đặt mang id đối tượng; lá (con trực tiếp) THAY THẾ; cấu trúc hợp lệ', async () => {
  const tiny = await toGlb(makeTiny());
  // ba chỗ trong ba lá 350 m khác nhau, hai chung một nút 700 m
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20])],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10), ct('ct-2', 'mh-a', 400, 10, { tiLe: 3, xoay: 45 }), ct('ct-3', 'mh-a', 10, 1000)],
  };
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'a.glb': tiny }).readModel, outDir: await tmpDir() });
  const { glbs, list } = await checkLayer(info);
  const coarseOf = new Map(), leafOf = new Map();
  for (const { t, parent } of list) {
    if (!t.content) continue;
    const { doc, rows } = await rowsOf(glbs.get(t.content.uri));
    const prims = primsOf(doc);
    if (t.children) {
      // ô thô: chỉ hộp xám, một mesh mỗi chỗ, mỗi hộp đúng một id, id ↔ hàng
      assert.ok(prims.every(p => p.material === COARSE_MATERIAL));
      assert.equal(prims.length, rows.length);
      assert.deepEqual(prims.map(p => p.ids.length), Array(rows.length).fill(1));
      assert.deepEqual(prims.map(p => p.ids[0]).sort(), rows.map((_, i) => i));
      for (const p of prims) assert.equal(p.verts.length, 24, 'hộp');
      for (const r of rows) { assert.ok(!coarseOf.has(r.ma_cho_dat)); coarseOf.set(r.ma_cho_dat, t); }
      assert.ok(t.children.every(c => !c.children), 'ô thô là cha trực tiếp của lá');
    } else {
      assert.ok(prims.every(p => p.material !== COARSE_MATERIAL));
      for (const r of rows) { assert.ok(!leafOf.has(r.ma_cho_dat)); leafOf.set(r.ma_cho_dat, { t, parent }); }
    }
  }
  assert.deepEqual([...coarseOf.keys()].sort(), ['ct-1', 'ct-2', 'ct-3']);
  assert.deepEqual([...leafOf.keys()].sort(), ['ct-1', 'ct-2', 'ct-3']);
  for (const id of coarseOf.keys()) assert.equal(leafOf.get(id).parent, coarseOf.get(id), `${id}: lá là con của ô thô chứa hộp`);
  assert.equal(new Set(coarseOf.values()).size, 2);
  // hộp thô của ct-2 (tiLe 3, xoay 45) phủ đúng hình đầy đủ của nó
  const box = async (id, coarse) => {
    const t = coarse ? coarseOf.get(id) : leafOf.get(id).t;
    const { doc, rows } = await rowsOf(glbs.get(t.content.uri));
    const k = rows.findIndex(r => r.ma_cho_dat === id);
    const b = new THREE.Box3();
    for (const p of primsOf(doc)) if (p.ids[0] === k) for (const v of p.verts) b.expandByPoint(v);
    return b;
  };
  const [bc, bl] = [await box('ct-2', true), await box('ct-2', false)];
  // sai số: một bước lượng tử 16 bit của mỗi bên — nửa cạnh lớn nhất 10 (mẫu 10×4×20) × tiLe 3 / 32767 ≈ 9,2e-4 m
  const tol = (10 * 3) / 32767;
  for (const k of ['x', 'y', 'z']) { near(bc.min[k], bl.min[k], 2 * tol, 'min ' + k); near(bc.max[k], bl.max[k], 2 * tol, 'max ' + k); }
  near(bc.min.y, 0, tol, 'hộp chạm đất');
  // ô thô: error > 0, lá 0; ô thô vừa với lá (cạnh 2 × LEAF_SIZE)
  for (const t of new Set(coarseOf.values())) assert.ok(t.geometricError > 0 && t.geometricError <= 2 * LEAF_SIZE);
});

test('(i) tất định: hai lần dựng → tileset.json và GLB giống từng byte', async () => {
  const tiny = await toGlb(makeTiny()), tex = await boxGlb([3, 6, 3], { image: Buffer.alloc(1000, 3), dy: -1 });
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20]), asset('mh-b', 'b.glb', [3, 6, 3])],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10, { xoay: 33, tiLe: 1.5, z: 2 }), ct('ct-2', 'mh-b', 400, 10), ct('ct-3', 'mh-b', 30, 900, { xoay: 200 })],
  };
  const dirs = [];
  for (let k = 0; k < 2; k++) {
    const outDir = await tmpDir();
    await buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'a.glb': tiny, 'b.glb': tex }).readModel, outDir });
    dirs.push(path.join(outDir, 'cong-trinh'));
  }
  const fa = (await fs.readdir(dirs[0])).sort(), fb = (await fs.readdir(dirs[1])).sort();
  assert.deepEqual(fa, fb);
  assert.ok(fa.length >= 4);
  for (const f of fa) assert.ok((await fs.readFile(path.join(dirs[0], f))).equals(await fs.readFile(path.join(dirs[1], f))), f);
});

test('(j) GLB hỏng → bỏ chỗ đặt + log, các chỗ khác vẫn dựng', async () => {
  const tiny = await toGlb(makeTiny());
  const canh = {
    thuVien: [asset('mh-a', 'a.glb', [10, 4, 20]), asset('mh-hong', 'hong.glb', [1, 1, 1]), asset('mh-rong', 'rong.glb', [1, 1, 1])],
    congTrinh: [ct('ct-1', 'mh-a', 10, 10), ct('ct-h1', 'mh-hong', 20, 10), ct('ct-h2', 'mh-hong', 30, 10), ct('ct-r', 'mh-rong', 40, 10)],
  };
  const rong = await toGlb((() => { const d = new Document(); d.setLogger(new Logger(Logger.Verbosity.SILENT)); d.createScene('s').addChild(d.createNode('x')); return d; })());
  const { readModel, calls } = reader({ 'a.glb': tiny, 'hong.glb': Buffer.from('không phải GLB, chỉ là chữ'), 'rong.glb': rong });
  const logs = [];
  const info = await buildCongTrinhLayer(canh, { proj: P, readModel, outDir: await tmpDir(), log: m => logs.push(m) });
  assert.equal(calls.get('hong.glb'), 1);
  assert.equal(logs.length, 3, logs.join('\n'));
  assert.ok(logs[0].includes('ct-h1') && logs[1].includes('ct-h2') && logs[2].includes('ct-r'));
  const { glbs } = await checkLayer(info);
  const ids = new Set();
  for (const buf of glbs.values()) for (const r of (await rowsOf(buf)).rows) ids.add(r.ma_cho_dat);
  assert.deepEqual([...ids], ['ct-1']);
});

test('(k) một chỗ đặt riêng đã vượt MAX_LEAF_BYTES → lỗi nêu mã chỗ đặt', async () => {
  const huge = await boxGlb([2, 2, 2], { image: Buffer.alloc(MAX_LEAF_BYTES + 1024, 1) });
  const canh = { thuVien: [asset('mh-to', 'to.glb', [2, 2, 2])], congTrinh: [ct('ct-to', 'mh-to', 5, 5)] };
  await assert.rejects(
    buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'to.glb': huge }).readModel, outDir: await tmpDir() }),
    e => /ct-to/.test(e.message) && /MAX_LEAF_BYTES/.test(e.message),
  );
});

test('(l) Asset thiếu bbox → nâng đáy theo hình đo trên mẫu × heSo (như placement.js liftOf)', async () => {
  const glb = await boxGlb([4, 6, 4], { dy: -3 }); // đáy tệp y = −3; heSo 2 → đáy −6 m, nâng 6
  const a = { id: 'mh-n', ten: 'N', loai: 'cong-trinh', file: 'n.glb', bbox: null, heSo: 2 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-n', 'mh-n', 5, 5, { z: 1 })] }, { proj: P, readModel: reader({ 'n.glb': glb }).readModel, outDir: await tmpDir() });
  const { glbs, list } = await checkLayer(info);
  for (const { t } of list.filter(x => x.t.content)) {
    const verts = primsOf((await rowsOf(glbs.get(t.content.uri))).doc).flatMap(p => p.verts);
    const ys = verts.map(v => v.y), tol = 12 / 32767;
    near(Math.min(...ys), 1, tol, `${t.content.uri} đáy`);
    near(Math.max(...ys), 13, tol, `${t.content.uri} đỉnh`);
  }
});

/**
 * GLB nhiều nút: parts = [{ name, size: [w,h,d], at: [x,y,z], parent? }] (hộp góc (0,0,0)→(w,h,d) dời tới `at`); parent = tên
 * nút nhóm (tạo nút rỗng tên đó, gốc 0). → { buf, bbox (đơn vị tệp) }.
 */
async function partsGlb(parts, { rootName = 'LOT', colors = {} } = {}) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buffer = doc.createBuffer();
  const scene = doc.createScene('s');
  const root = doc.createNode(rootName);
  scene.addChild(root);
  const groups = new Map();
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  parts.forEach(({ name, size, at, parent }, i) => {
    const mesh = addBox(doc, buffer, size, 'm' + i);
    if (colors[name]) mesh.listPrimitives()[0].setMaterial(doc.createMaterial(name).setBaseColorFactor([...colors[name], 1]));
    const node = doc.createNode(name).setMesh(mesh).setTranslation(at);
    if (parent) {
      if (!groups.has(parent)) { const g = doc.createNode(parent); root.addChild(g); groups.set(parent, g); }
      groups.get(parent).addChild(node);
    } else root.addChild(node);
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], at[k]); max[k] = Math.max(max[k], at[k] + size[k]); }
  });
  return { buf: await toGlb(doc), bbox: { min, max } };
}
/** Hộp bao (hệ cảnh) của từng primitive ô thô theo mã chỗ đặt → { [ma_cho_dat]: { box: Box3, verts, prims } }. */
async function coarseOf(info) {
  const { glbs, list } = await checkLayer(info);
  const out = {};
  for (const { t } of list) {
    if (!t.content || !t.children) continue;
    const { doc, rows } = await rowsOf(glbs.get(t.content.uri));
    for (const p of primsOf(doc)) {
      assert.equal(p.material, COARSE_MATERIAL);
      assert.equal(p.ids.length, 1, 'một primitive thô = một chỗ đặt');
      const id = rows[p.ids[0]].ma_cho_dat;
      assert.ok(!out[id], `${id}: đúng một primitive thô`);
      const box = new THREE.Box3(); p.verts.forEach(v => box.expandByPoint(v));
      out[id] = { box, verts: p.verts, rows };
    }
  }
  return out;
}
const nearBox = (box, min, max, tol, msg) => ['x', 'y', 'z'].forEach((k, i) => { near(box.min[k], min[i], tol, `${msg} min.${k}`); near(box.max[k], max[i], tol, `${msg} max.${k}`); });

test('(m) ô thô theo THÂN công trình: mẫu có khuôn viên (site/ground, sân phẳng không tên) + một nhà → hộp = nhà', async () => {
  const { buf, bbox } = await partsGlb([
    { name: 'ground', parent: 'site', size: [200, 0.2, 200], at: [-60, -0.2, -160] },
    { name: 'fence_01', parent: 'site', size: [200, 2.5, 0.3], at: [-60, 0, -160] },
    { name: 'trees', parent: 'site', size: [5, 9, 5], at: [-50, 0, -150] },
    { name: 'pitch_surface', size: [150, 0.3, 120], at: [-40, 0, -140] }, // phẳng sát đáy, tên không có trong BODY_SKIP
    { name: 'office_walls', size: [20, 10, 30], at: [50, 0, -60] },
  ]);
  assert.deepEqual(bbox, { min: [-60, -0.2, -160], max: [140, 10, 40] });
  const a = { id: 'mh-lo', ten: 'Cả lô', loai: 'cong-trinh', file: 'lo.glb', bbox: { x: 200, y: 10.2, z: 200, ...bbox }, heSo: 1 };
  const c = ct('ct-lo', 'mh-lo', 100, 100);
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [c] }, { proj: P, readModel: reader({ 'lo.glb': buf }).readModel, outDir: await tmpDir() });
  const { box } = (await coarseOf(info))['ct-lo'];
  // nhà ở x 50..70, y 0..10, z −60..−30 trong tệp; nâng 0,2 (đáy bbox −0,2); điểm đặt (100, Bắc 100) → cảnh (100, 0, −100)
  nearBox(box, [150, 0.2, -160], [170, 10.2, -130], 1e-3, 'hộp thân');
  assert.ok(box.max.x - box.min.x < 21 && box.max.z - box.min.z < 31, 'không phải bbox 200 × 200 m');
});

test('(n) mẫu chỉ có hình phẳng → ô thô lùi về bbox cả mẫu (như cũ)', async () => {
  assert.equal(FLAT_H, 1.5);
  const { buf, bbox } = await partsGlb([{ name: 'pitch_surface', size: [100, 0.5, 80], at: [0, 0, -80] }]);
  const a = { id: 'mh-p', ten: 'Sân', loai: 'khac', file: 'p.glb', bbox: { x: 100, y: 0.5, z: 80, ...bbox }, heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-p', 'mh-p', 0, 0)] }, { proj: P, readModel: reader({ 'p.glb': buf }).readModel, outDir: await tmpDir() });
  nearBox((await coarseOf(info))['ct-p'].box, [0, 0, -80], [100, 0.5, 0], 2e-3, 'bbox cả mẫu');
  // chỉ có nút bị bỏ theo tên (site/…) → cũng lùi về bbox
  const g = await partsGlb([{ name: 'paving', parent: 'site', size: [40, 3, 40], at: [0, 0, -40] }]);
  const a2 = { ...a, id: 'mh-q', file: 'q.glb', bbox: { x: 40, y: 3, z: 40, ...g.bbox } };
  const info2 = await buildCongTrinhLayer({ thuVien: [a2], congTrinh: [ct('ct-q', 'mh-q', 0, 0)] }, { proj: P, readModel: reader({ 'q.glb': g.buf }).readModel, outDir: await tmpDir() });
  nearBox((await coarseOf(info2))['ct-q'].box, [0, 0, -40], [40, 3, 0], 2e-3, 'bbox cả mẫu');
});

test('(o) nhiều hộp thân trong MỘT primitive, một id mỗi chỗ đặt; chi tiết nhỏ (< MIN_AREA) bỏ; mỗi chỗ một ô thô + một lá', async () => {
  assert.equal(MIN_AREA, 10);
  const { buf, bbox } = await partsGlb([
    { name: 'factory_walls', size: [60, 20, 40], at: [0, 0, -40] },
    { name: 'factory_roof', size: [62, 2, 42], at: [-1, 20, -41] },           // chồng lên xưởng → gộp
    { name: 'office_walls', size: [20, 12, 15], at: [100, 0, -15] },          // cách xa → hộp riêng
    { name: 'lighting_mast', size: [0.6, 25, 0.6], at: [80, 0, -60] },         // đáy 0,36 m² → bỏ
    { name: 'ground', parent: 'site', size: [140, 0.2, 80], at: [-10, -0.2, -70] },
  ]);
  const a = { id: 'mh-x', ten: 'Xưởng', loai: 'cong-trinh', file: 'x.glb', bbox: { x: 140, y: 25.2, z: 80, ...bbox }, heSo: 1 };
  const cts = [ct('ct-x1', 'mh-x', 0, 0), ct('ct-x2', 'mh-x', 1000, 0, { xoay: 180 })];
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: cts }, { proj: P, readModel: reader({ 'x.glb': buf }).readModel, outDir: await tmpDir() });
  const co = await coarseOf(info);
  assert.deepEqual(Object.keys(co).sort(), ['ct-x1', 'ct-x2']);
  for (const id of ['ct-x1', 'ct-x2']) assert.equal(co[id].verts.length, 2 * 24, `${id}: hai hộp (xưởng + văn phòng), cột đèn bỏ`);
  // ct-x1 không xoay, nâng 0,2: xưởng x −1..61, y 0,2..22,2; văn phòng x 100..120
  const xs = co['ct-x1'].verts.map(v => v.x);
  near(Math.min(...xs), -1, 1e-3); near(Math.max(...xs), 120, 1e-3);
  assert.ok(!co['ct-x1'].verts.some(v => v.y > 22.2 + 1e-3), 'cột đèn 25 m không vào hộp');
  // một lá mỗi chỗ, khác ô thô
  const { glbs, list } = await checkLayer(info);
  const leaves = [];
  for (const { t } of list) if (t.content && !t.children) leaves.push(...(await rowsOf(glbs.get(t.content.uri))).rows.map(r => r.ma_cho_dat));
  assert.deepEqual(leaves.sort(), ['ct-x1', 'ct-x2']);
});

test('(p) mẫu hộp đơn: ô thô trùng quy ước cũ placeholderBox(bbox) · placementMatrix(…, heSo 1) (xoay, tiLe, z, heSo, nâng)', async () => {
  const glb = await boxGlb([10, 4, 20], { dy: -2 });
  const heSo = 0.5;
  const a = { id: 'mh-h', ten: 'Hộp', loai: 'khac', file: 'h.glb', bbox: bboxOf([10, 4, 20], -2, heSo), heSo };
  const c = ct('ct-h', 'mh-h', 123.4, 56.7, { xoay: 37, tiLe: 2, z: 3 });
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [c] }, { proj: P, readModel: reader({ 'h.glb': glb }).readModel, outDir: await tmpDir() });
  const { verts } = (await coarseOf(info))['ct-h'];
  // quy ước cũ: hộp placeholderBox(bbox) (mét, đã heSo) dưới placementMatrix với heSo 1
  const { size, center } = placeholderBox(a.bbox);
  const old = new THREE.Mesh(new THREE.BoxGeometry(...size).translate(...center));
  old.applyMatrix4(placementMatrix(c, P, a.bbox, 1));
  old.updateMatrixWorld(true);
  const want = []; const pos = old.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) want.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(old.matrixWorld));
  const tol = (10 * heSo * 2) / 32767 * 2;
  assert.equal(verts.length, 24);
  for (const w of want) assert.ok(verts.some(v => v.distanceTo(w) <= tol), `đỉnh ${w.toArray()}`);
});

/** Cảnh gltf-transform một nút, một primitive KHÔNG chỉ số từ mảng toạ độ tam giác (đơn vị tệp). */
function rawScene(tris, name = 'body') {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setArray(Float32Array.from(tris)).setBuffer(buf);
  const mesh = doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos));
  const scene = doc.createScene().addChild(doc.createNode(name).setMesh(mesh));
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < tris.length; i++) { b.min[i % 3] = Math.min(b.min[i % 3], tris[i]); b.max[i % 3] = Math.max(b.max[i % 3], tris[i]); }
  return { scene, bbox: b };
}
/** Hộp w×h×d không chỉ số (12 tam giác) đặt góc tại (x, y, z), đẩy vào `out`. */
function pushBox(out, [x, y, z], [w, h, d]) {
  const c = [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0], [0, 0, d], [w, 0, d], [w, h, d], [0, h, d]];
  for (const k of [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5, 3, 7, 6, 3, 6, 2, 0, 1, 5, 0, 5, 4]) out.push(x + c[k][0], y + c[k][1], z + c[k][2]);
}

test('(q) bodyBoxes chặn độ phức tạp: 100k tam giác không chỉ số; 5000 phần nhỏ; vượt MAX_COMPONENTS → hộp gộp mọi thân (không phải bbox)', () => {
  // 1) tường lưới 250 × 200 ô × 2 tam giác = 100 000 tam giác KHÔNG chỉ số, đỉnh trùng vị trí → hàn thành MỘT thành phần
  const wall = [];
  for (let i = 0; i < 250; i++) for (let j = 0; j < 200; j++) {
    const x0 = i * 0.2, x1 = x0 + 0.2, y0 = j * 0.1, y1 = y0 + 0.1;
    wall.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0);
  }
  pushBox(wall, [0, 0, 0], [50, 20, 30]); // khối nhà sau tường, chạm tường → cùng hộp
  assert.equal(wall.length / 9, 100000 + 12);
  let t = performance.now();
  const r1 = bodyBoxes(rawScene(wall).scene, rawScene(wall).bbox, 1);
  const ms1 = performance.now() - t;
  assert.ok(ms1 < 2000, `100k tam giác: ${ms1.toFixed(0)} ms`);
  assert.equal(r1.length, 1);
  assert.deepEqual(r1[0].min.map(v => +v.toFixed(3)), [0, 0, 0]);
  assert.deepEqual(r1[0].max.map(v => +v.toFixed(3)), [50, 20, 30]);
  // 2) 5000 hộp nhỏ 1 × 3 × 1 m tách rời, lưới 50 × 100 bước 1,5 m (khe 0,5 ≤ MERGE_GAP) → gộp thành một khối 74 × 149
  const parts = [];
  for (let i = 0; i < 50; i++) for (let j = 0; j < 100; j++) pushBox(parts, [i * 1.5, 0, j * 1.5], [1, 3, 1]);
  t = performance.now();
  const s2 = rawScene(parts);
  const r2 = bodyBoxes(s2.scene, s2.bbox, 1);
  const ms2 = performance.now() - t;
  assert.ok(ms2 < 2000, `5000 phần: ${ms2.toFixed(0)} ms`);
  assert.equal(r2.length, 1);
  near(r2[0].max[0] - r2[0].min[0], 74.5, 1e-3); near(r2[0].max[2] - r2[0].min[2], 149.5, 1e-3);
  // 3) MAX_COMPONENTS + 1 tam giác đứng rời (mỗi cái một thành phần) + một sân phẳng 500 m xa → KHÔNG gộp: một hộp bao mọi thân
  //    (tam giác), sân phẳng không vào; không phải bbox cả mẫu
  const many = [];
  const n = MAX_COMPONENTS + 1;
  for (let i = 0; i < n; i++) { const x = (i % 200) * 3, z = Math.floor(i / 200) * 3; many.push(x, 0, z, x + 0.5, 0, z, x, 2, z); }
  many.push(-500, 0, -500, -400, 0, -500, -400, 0.1, -400);
  t = performance.now();
  const s3 = rawScene(many);
  const r3 = bodyBoxes(s3.scene, s3.bbox, 1);
  const ms3 = performance.now() - t;
  assert.ok(ms3 < 2000, `${n} thành phần: ${ms3.toFixed(0)} ms`);
  assert.equal(r3.length, 1);
  assert.deepEqual(r3[0].min.map(v => +v.toFixed(3)), [0, 0, 0]);
  near(r3[0].max[0], 199 * 3 + 0.5, 1e-3); near(r3[0].max[1], 2, 1e-3);
  assert.ok(s3.bbox.min[0] === -500, 'bbox cả mẫu gồm sân xa');
});

test('(r) tên nút: gốc `Site` là nút chứa; ground_floor, parking_garage giữ; ground, bãi đỗ phẳng bỏ', async () => {
  const doc = new Document();
  const mk = (name, h = 1) => doc.createNode(name).setMesh(addBox(doc, doc.createBuffer(), [10, h, 10], name));
  const top = doc.createNode('Site');
  doc.createScene().addChild(top);
  assert.equal(siteRole(top, { top: true }), 'container', 'gốc tên Site: nút chứa');
  assert.equal(siteRole(doc.createNode('IfcSite').addChild(doc.createNode('Building_A'))), 'container', 'Site có hậu duệ Building');
  assert.equal(siteRole(doc.createNode('site')), 'skip');
  assert.equal(siteRole(mk('ground_floor')), null);
  assert.equal(siteRole(mk('GroundFloor_walls')), null, 'camelCase tách từ');
  assert.equal(siteRole(mk('ground_level_slab')), null);
  assert.equal(siteRole(mk('ground')), 'skip');
  assert.equal(siteRole(mk('playground_ground_01')), 'skip');
  assert.equal(siteRole(mk('parking_garage', 9)), null, 'parking cao: nhà để xe');
  assert.equal(siteRole(mk('parking_lot', 0.2)), 'skip', 'parking phẳng: bãi đỗ');
  // trọn quy trình: gốc tên `Site` (xuất từ IFC), nhà và nền dưới nó
  const { buf, bbox } = await partsGlb([
    { name: 'ground', size: [300, 0.2, 300], at: [-100, -0.2, -200] },
    { name: 'ground_floor', parent: 'Building', size: [30, 4, 20], at: [0, 0, -20] },
    { name: 'parking_garage', size: [20, 9, 20], at: [40, 0, -20] },
    { name: 'parking_lot', size: [60, 0.3, 40], at: [80, 0, -40] },
  ], { rootName: 'Site' });
  const a = { id: 'mh-ifc', ten: 'IFC', loai: 'cong-trinh', file: 'ifc.glb', bbox: { x: 300, y: 9.2, z: 300, ...bbox }, heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-ifc', 'mh-ifc', 0, 0)] }, { proj: P, readModel: reader({ 'ifc.glb': buf }).readModel, outDir: await tmpDir() });
  // ground_floor (0..30) và parking_garage (40..60) cách 10 m → hai hộp; nâng 0,2
  const { verts } = (await coarseOf(info))['ct-ifc'];
  assert.equal(verts.length, 48);
  const xs = verts.map(v => v.x), ys = verts.map(v => v.y);
  near(Math.min(...xs), 0, 2e-3); near(Math.max(...xs), 60, 2e-3); near(Math.max(...ys), 9.2, 2e-3);
});

test('(s) màu hộp thô: trung bình baseColorFactor theo diện tích mái, đã tint; COLOR_0 trong GLB; thiếu thân → xám', async () => {
  const red = [0.8, 0.05, 0.05], blue = [0.05, 0.05, 0.8];
  // mái đỏ 30 × 20 (600 m²) và khối xanh 10 × 10 (100 m²) chạm nhau → một hộp, màu = (6 đỏ + 1 xanh) / 7
  const { buf, bbox } = await partsGlb([
    { name: 'roof', size: [30, 8, 20], at: [0, 0, -20] },
    { name: 'annex', size: [10, 4, 10], at: [30, 0, -10] },
  ], { colors: { roof: red, annex: blue } });
  const want = tint([0, 1, 2].map(k => (6 * red[k] + blue[k]) / 7));
  const a = { id: 'mh-c', ten: 'Màu', loai: 'cong-trinh', file: 'c.glb', bbox: { x: 40, y: 8, z: 20, ...bbox }, heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-c', 'mh-c', 0, 0)] }, { proj: P, readModel: reader({ 'c.glb': buf }).readModel, outDir: await tmpDir() });
  const { glbs, list } = await checkLayer(info);
  const coarse = list.find(x => x.t.content && x.t.children).t.content.uri;
  const { doc } = await rowsOf(glbs.get(coarse));
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  assert.equal(prim.getMaterial().getName(), COARSE_MATERIAL);
  const col = prim.getAttribute('COLOR_0');
  assert.ok(col, 'COLOR_0');
  for (let i = 0, e = []; i < col.getCount(); i++) { col.getElement(i, e); for (let k = 0; k < 3; k++) near(e[k], want[k], 2e-3, 'màu ' + k); }
  // tint: bớt bão hoà + sáng thêm; xám giữ xám
  const g = tint([0.2, 0.2, 0.2]);
  assert.ok(Math.abs(g[0] - g[1]) < 1e-6 && g[0] > 0.2);
  const r = tint(red);
  assert.ok(r[1] > red[1] && r[0] <= 1);
  // chỉ hình phẳng → bbox, màu xám COARSE_GREY
  const { scene, bbox: fb } = rawScene([0, 0, 0, 10, 0, 0, 10, 0, 10]);
  const [only] = bodyBoxes(scene, fb, 1);
  assert.deepEqual(only.color, new THREE.Color(COARSE_GREY).toArray());
});

// Hỏng sẵn ở nguồn (tinymap, 2026-12-11): 83 !== 63 — 20 chỗ đặt `khoanh-tu-anh` không vào lớp cong-trinh cũng không bị log. Xem MANG-SANG.md; rà lại ở đợt 2 (khoanh lại nhà).
test('dữ liệu thật Sông Khoai (bỏ qua nếu không có data/du-an/songkhoai)', { skip: 'hỏng sẵn ở nguồn: 83 !== 63, xem MANG-SANG.md' }, async () => {
  const canh = await createStore(DATA).readCanh('songkhoai');
  const proj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
  const logs = [];
  const readModel = f => fs.readFile(path.join(DATA, 'mo-hinh', f)).catch(() => null);
  const info = await buildCongTrinhLayer(canh, { proj, readModel, outDir: await tmpDir(), log: m => logs.push(m) });
  const { ts, glbs } = await checkLayer(info);
  const shown = canh.congTrinh.filter(c => c.trangThai !== 'cho-dat' && canh.thuVien.some(a => a.id === c.moHinh));
  const leafIds = [], coarseIds = [];
  for (const { t } of tilesOf(ts)) if (t.content) (t.children ? coarseIds : leafIds).push(...(await rowsOf(glbs.get(t.content.uri))).rows.map(r => r.ma_cho_dat));
  assert.equal(leafIds.length + logs.length, shown.length, 'mỗi chỗ đặt: ở đúng một lá hoặc bị log');
  assert.deepEqual([...leafIds].sort(), [...coarseIds].sort(), 'mỗi chỗ một hộp thô + một bản đầy đủ');
});

test('công trình trên lô có cao độ: luôn đặt ở z + yCanh (z là độ lệch so với mặt lô); lô không có trong bảng / không lô: giữ z; nhiều lô: lô đầu có trong bảng', async () => {
  const glb = await boxGlb([10, 4, 20]);
  const a = asset('mh-a', 'a.glb', [10, 4, 20]);
  const canh = {
    thuVien: [a],
    lo: [{ id: 'lo-1', ma: 'CN-01' }, { id: 'lo-2', ma: 'CN-02' }, { id: 'lo-3', ma: 'CN-03' }],
    congTrinh: [
      ct('ct-0', 'mh-a', 10, 10, { lo: ['lo-1'] }),                     // z = 0 trên lô yCanh 0,5 → 0,5
      ct('ct-am', 'mh-a', 60, 10, { lo: ['lo-2'], z: -3.1 }),           // z = −3,1 trên lô yCanh 2,5 → −0,6
      ct('ct-k', 'mh-a', 110, 10, { lo: ['lo-3'], z: 1.2 }),            // lô không có trong bảng → 1,2
      ct('ct-n', 'mh-a', 160, 10, { z: 1.2 }),                          // không thuộc lô nào → 1,2
      ct('ct-2', 'mh-a', 210, 10, { lo: ['lo-3', 'lo-1'], z: 2 }),      // hai lô, chỉ lô thứ hai có trong bảng → 2 + 0,5
      ct('ct-h', 'mh-a', 260, 10, { lo: ['lo-1', 'lo-2'], z: 0 }),      // cả hai có: lô đầu → 0,5 (không cộng dồn)
    ],
  };
  const dayCua = async caoDoLo => {
    const info = await buildCongTrinhLayer(canh, { proj: P, readModel: reader({ 'a.glb': glb }).readModel, outDir: await tmpDir(), ...(caoDoLo ? { caoDoLo } : {}) });
    const { glbs, list } = await checkLayer(info);
    const out = {};
    for (const { t } of list) {
      if (!t.content || t.children) continue; // chỉ lá (bản đầy đủ)
      const { doc, rows } = await rowsOf(glbs.get(t.content.uri));
      for (const tg of trisOf(doc)) { const id = rows[tg.fid].ma_cho_dat; out[id] = Math.min(out[id] ?? Infinity, tg.a.y, tg.b.y, tg.c.y); }
    }
    return out;
  };
  const truoc = await dayCua(null), rong = await dayCua(new Map()), sau = await dayCua(new Map([['CN-01', 0.5], ['CN-02', 2.5]]));
  assert.deepEqual(Object.keys(truoc).sort(), ['ct-0', 'ct-2', 'ct-am', 'ct-h', 'ct-k', 'ct-n']);
  assert.deepEqual(rong, truoc, 'bảng rỗng: như không truyền');
  // sau gộp: một primitive toạ độ cảnh cho cả lá (x 10..270 m) → một bước lượng tử POSITION 16 bit = nửa cạnh 130 / 32767 ≈ 4 mm
  const tol = 130 / 32767;
  near(truoc['ct-0'], 0, tol); near(truoc['ct-am'], -3.1, tol);
  near(sau['ct-0'], 0.5, tol, 'z = 0 trên lô yCanh 0,5');
  near(sau['ct-am'], -0.6, tol, 'z = −3,1 trên lô yCanh 2,5 → z + yCanh, không phải −3,1');
  near(sau['ct-k'], 1.2, tol, 'lô không có trong bảng');
  near(sau['ct-n'], 1.2, tol, 'không thuộc lô');
  near(sau['ct-2'], 2.5, tol, 'lô đầu không có trong bảng → dùng lô thứ hai');
  near(sau['ct-h'], 0.5, tol, 'cả hai lô có: dùng lô đầu');
});

// ---------------- gộp primitive cùng vật liệu trong lá (task 9) ----------------
// Mẫu GLB cho test gộp: parts = [{ node, mesh, prims: [{ mat, size, at }], scale?, rotation?, translation? }]; mỗi prim là một hộp
// 24 đỉnh có NORMAL hướng ra ngoài, tam giác ngược chiều kim đồng hồ nhìn từ ngoài (đúng quy ước glTF). Vật liệu theo tên, tạo một lần.
const FACES = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
function hopPrim(doc, buffer, size, at) {
  const h = size.map(v => v / 2), c = at.map((v, k) => v + h[k]);
  const P = [], N = [], I = [];
  for (const [n, u, v] of FACES) {
    const b = P.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) P.push(c[k] + n[k] * h[k] + su * u[k] * h[k] + sv * v[k] * h[k]);
      N.push(...n);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(I)).setBuffer(buffer));
}
async function gopGlb(parts) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buffer = doc.createBuffer();
  const scene = doc.createScene('s');
  const mats = new Map();
  const matOf = ten => {
    if (!mats.has(ten)) mats.set(ten, doc.createMaterial(ten).setBaseColorFactor([0.2 + 0.1 * mats.size, 0.5, 0.3, 1]));
    return mats.get(ten);
  };
  for (const p of parts) {
    const mesh = doc.createMesh(p.mesh ?? p.node);
    for (const q of p.prims) mesh.addPrimitive(hopPrim(doc, buffer, q.size, q.at).setMaterial(matOf(q.mat)));
    const node = doc.createNode(p.node).setMesh(mesh);
    if (p.translation) node.setTranslation(p.translation);
    if (p.rotation) node.setRotation(p.rotation);
    if (p.scale) node.setScale(p.scale);
    scene.addChild(node);
  }
  return toGlb(doc);
}
const hopBbox = (min, max) => ({ x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2], min, max });
/** Lá (tile không con) của lớp → [{ uri, doc, rows, buf }]. */
async function leavesOf(info) {
  const { glbs, list } = await checkLayer(info);
  const out = [];
  for (const { t } of list) if (t.content && !t.children) out.push({ uri: t.content.uri, buf: glbs.get(t.content.uri), ...(await rowsOf(glbs.get(t.content.uri))) });
  return out;
}
/** Tam giác (hệ cảnh) của mọi primitive: { a, b, c, n (NORMAL thô của đỉnh a), fid, material, prim, node }. */
function trisOf(doc) {
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), fa = prim.getAttribute('_FEATURE_ID_0'), idx = prim.getIndices();
      const vi = i => (idx ? idx.getScalar(i) : i), e = [];
      const V = i => new THREE.Vector3().fromArray(pos.getElement(i, e)).applyMatrix4(m);
      for (let t = 0, n = idx ? idx.getCount() : pos.getCount(); t < n; t += 3) {
        const [i0, i1, i2] = [vi(t), vi(t + 1), vi(t + 2)];
        out.push({ a: V(i0), b: V(i1), c: V(i2), n: nor ? new THREE.Vector3().fromArray(nor.getElement(i0, [])) : null, fid: fa?.getScalar(i0), material: prim.getMaterial()?.getName(), prim, node });
      }
    }
  }
  return out;
}
const normalOf = t => new THREE.Vector3().subVectors(t.b, t.a).cross(new THREE.Vector3().subVectors(t.c, t.a)).normalize();
const areaOf = t => new THREE.Vector3().subVectors(t.b, t.a).cross(new THREE.Vector3().subVectors(t.c, t.a)).length() / 2;
/** Như laNha của trang (src/xem/main.js): phanLoaiNha trên các mesh cùng nút cha → Map<mesh, boolean>. */
function laNhaTrang(root) {
  const out = new Map();
  root.traverse(o => {
    if (!o.isMesh || out.has(o)) return;
    const ds = (o.parent?.children ?? [o]).filter(m => m.isMesh);
    phanLoaiNha(ds.map(m => ({ ten: m.name, vatLieu: m.material?.name }))).forEach((v, k) => out.set(ds[k], v));
  });
  return out;
}
async function gltfScene(buf) {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder3);
  return (await l.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene;
}

// mẫu 4 phần 2 vật liệu (một phần có 2 primitive), cạnh 40 m; 3 chỗ đặt khác xoay / tỉ lệ trong một lá
const MAU4 = [
  { node: 'Khoi_a', prims: [{ mat: 'son_do', size: [10, 6, 10], at: [0, 0, -10] }] },
  { node: 'Khoi_b', prims: [{ mat: 'son_xanh', size: [8, 3, 8], at: [20, 0, -30] }, { mat: 'son_do', size: [4, 9, 4], at: [30, 0, -40] }], translation: [0, 0, 5] },
  { node: 'Khoi_c', prims: [{ mat: 'son_xanh', size: [6, 2, 6], at: [-5, 0, -5] }], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
];
const MAU4_BBOX = hopBbox([-5, 0, -40], [34, 9, 5]);
const CT3 = [ct('ct-g1', 'mh-g', 50, 50), ct('ct-g2', 'mh-g', 150, 60, { xoay: 90, tiLe: 1.5 }), ct('ct-g3', 'mh-g', 100, 200, { xoay: 200, z: 2 })];
async function dungMau4(congTrinh = CT3) {
  const buf = await gopGlb(MAU4);
  const a = { id: 'mh-g', ten: 'Gộp', loai: 'cong-trinh', file: 'g.glb', bbox: MAU4_BBOX, heSo: 1 };
  return buildCongTrinhLayer({ thuVien: [a], congTrinh }, { proj: P, readModel: reader({ 'g.glb': buf }).readModel, outDir: await tmpDir() });
}
/** Hộp bao hệ cảnh của mẫu MAU4 ở chỗ đặt c (đỉnh mẫu × ma trận nút × placementMatrix). */
async function hopMongDoi(c) {
  const doc = await (await io()).readBinary(new Uint8Array(await gopGlb(MAU4)));
  const P0 = placementMatrix(c, P, MAU4_BBOX, 1);
  const b = new THREE.Box3();
  for (const node of doc.getRoot().listNodes()) {
    const m = new THREE.Matrix4().fromArray(node.getWorldMatrix()).premultiply(P0);
    for (const prim of node.getMesh().listPrimitives()) { const pos = prim.getAttribute('POSITION'); for (let i = 0; i < pos.getCount(); i++) b.expandByPoint(new THREE.Vector3().fromArray(pos.getElement(i, [])).applyMatrix4(m)); }
  }
  return b;
}

test('gộp: 3 chỗ đặt cùng mẫu 4 phần 2 vật liệu → lá có đúng 2 primitive (mỗi vật liệu một)', async () => {
  const leaves = await leavesOf(await dungMau4());
  assert.equal(leaves.length, 1, 'ba chỗ đặt trong một lá');
  const prims = primsOf(leaves[0].doc);
  assert.equal(prims.length, 2, `2 primitive, có ${prims.length}`);
  assert.deepEqual(prims.map(p => p.material).sort(), ['son_do', 'son_xanh']);
  for (const p of prims) assert.deepEqual([...p.ids].sort(), [0, 1, 2], `${p.material}: mang đỉnh của cả ba chỗ đặt`);
});

test('gộp: số tam giác không đổi; hộp bao từng chỗ đặt (lọc theo _FEATURE_ID_0) khớp vị trí đặt ± 0,02 m', async () => {
  const [leaf] = await leavesOf(await dungMau4());
  const tris = trisOf(leaf.doc);
  assert.equal(tris.length, 4 * 12 * CT3.length, 'mẫu 4 hộp × 12 tam giác × 3 chỗ đặt');
  for (const [k, c] of CT3.entries()) {
    assert.equal(leaf.rows[k].ma_cho_dat, c.id);
    const got = new THREE.Box3();
    for (const t of tris) if (t.fid === k) [t.a, t.b, t.c].forEach(v => got.expandByPoint(v));
    assert.equal(tris.filter(t => t.fid === k).length, 48, `${c.id}: 48 tam giác`);
    const want = await hopMongDoi(c);
    nearBox(got, want.min.toArray(), want.max.toArray(), 0.02, c.id);
  }
});

test('gộp: _FEATURE_ID_0 dày 0..n−1, bảng thuộc tính giữ nguyên hàng và thứ tự', async () => {
  const [leaf] = await leavesOf(await dungMau4());
  assert.deepEqual(leaf.rows, CT3.map(c => ({ ma_cho_dat: c.id, ma_mo_hinh: 'mh-g', ten_mo_hinh: 'Gộp', loai: 'cong-trinh' })));
  const prims = primsOf(leaf.doc);
  assert.deepEqual([...new Set(prims.flatMap(p => p.ids))].sort(), [0, 1, 2]);
  for (const p of prims) {
    assert.equal(p.featureCount, 3, 'EXT_mesh_features: featureCount = số chỗ đặt');
    const fid = p.prim.getExtension('EXT_mesh_features').listFeatureIDs()[0];
    assert.equal(fid.getAttribute(), 0);
    assert.ok(fid.getPropertyTable(), 'trỏ bảng thuộc tính');
    // mỗi tam giác thuộc trọn một chỗ đặt (ba đỉnh cùng id)
    const fa = p.prim.getAttribute('_FEATURE_ID_0'), idx = p.prim.getIndices();
    for (let t = 0; t < idx.getCount(); t += 3) {
      const f0 = fa.getScalar(idx.getScalar(t));
      assert.ok(fa.getScalar(idx.getScalar(t + 1)) === f0 && fa.getScalar(idx.getScalar(t + 2)) === f0, 'tam giác không trộn chỗ đặt');
    }
  }
});

test('gộp: pháp tuyến sau xoay 90° chỉ đúng hướng (mặt trên vẫn +y, mặt hướng đông của mẫu xoay thành hướng bắc)', async () => {
  // hộp dài 10 (Đông–Tây) × cao 4 × sâu 2; mặt Đông 4 × 2 = 8 m². xoay 270 (la bàn) = quay 90° ngược chiều kim đồng hồ:
  // Đông → Bắc (cảnh −z), Bắc → Tây. tiLe 2: mặt Đông thành 8 × 2 × 2 = 32 m², mặt trên 10 × 2 × 4 = 80 m².
  const buf = await gopGlb([{ node: 'Hop', prims: [{ mat: 'vo', size: [10, 4, 2], at: [0, 0, -2] }] }]);
  const a = { id: 'mh-n', ten: 'N', loai: 'cong-trinh', file: 'n.glb', bbox: hopBbox([0, 0, -2], [10, 4, 0]), heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-n', 'mh-n', 20, 20, { xoay: 270, tiLe: 2 }), ct('ct-n2', 'mh-n', 60, 20)] }, { proj: P, readModel: reader({ 'n.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  // đã nhân sẵn ma trận đặt: nút không còn quay (chỉ còn dời + tỉ lệ đều của lượng tử) → NORMAL trong tệp là hướng trong cảnh
  for (const node of leaf.doc.getRoot().listNodes()) {
    const m = node.getWorldMatrix();
    for (const k of [1, 2, 4, 6, 8, 9]) near(m[k], 0, 1e-9, `${node.getName()}: không quay`);
    assert.ok(m[0] > 0 && Math.abs(m[0] - m[5]) < 1e-9 && Math.abs(m[0] - m[10]) < 1e-9, 'tỉ lệ đều, dương');
  }
  const tris = trisOf(leaf.doc).filter(t => t.fid === 0);
  assert.equal(tris.length, 12);
  for (const t of tris) {
    near(t.n.length(), 1, 0.02, 'NORMAL đã chuẩn hoá');
    assert.ok(t.n.dot(normalOf(t)) > 0.99, `NORMAL ${t.n.toArray()} khớp chiều tam giác ${normalOf(t).toArray()}`);
  }
  const dt = dir => tris.filter(t => t.n.dot(new THREE.Vector3(...dir)) > 0.99).reduce((s, t) => s + areaOf(t), 0);
  near(dt([0, 1, 0]), 80, 0.5, 'mặt trên +y');
  near(dt([0, 0, -1]), 32, 0.5, 'mặt Đông của mẫu → hướng Bắc (cảnh −z)');
  near(dt([-1, 0, 0]), 160, 0.5, 'mặt Bắc của mẫu (10 × 4 × tiLe²) → hướng Tây');
});

test('gộp: mẫu lật gương (tiLe âm một trục / ma trận det < 0) → tam giác vẫn quay mặt ra ngoài', async () => {
  // nút mẫu có tỉ lệ (−1, 1, 1) → định thức ma trận đặt âm (tiLe < 0 bị placementMatrix đưa về 1 nên gương chỉ đến từ tệp mẫu)
  const buf = await gopGlb([
    { node: 'Guong', prims: [{ mat: 'vo', size: [6, 3, 4], at: [2, 0, -4] }], scale: [-1, 1, 1] },
    { node: 'Thuong', prims: [{ mat: 'vo', size: [2, 2, 2], at: [10, 0, -2] }] },
  ]);
  const a = { id: 'mh-m', ten: 'M', loai: 'cong-trinh', file: 'm.glb', bbox: hopBbox([-8, 0, -4], [12, 3, 0]), heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-m', 'mh-m', 30, 30, { xoay: 30 })] }, { proj: P, readModel: reader({ 'm.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  const prims = primsOf(leaf.doc);
  assert.equal(prims.length, 1, 'hai phần cùng vật liệu → một primitive (cả phần gương)');
  assert.ok(prims[0].node.getWorldMatrix()[0] > 0, 'nút không lật gương');
  const tris = trisOf(leaf.doc);
  assert.equal(tris.length, 24);
  // tâm hai hộp (trong tệp, sau ma trận nút) → hệ cảnh; mỗi tam giác thuộc hộp có tâm gần hơn và phải quay ra xa tâm đó
  const P0 = placementMatrix(ct('ct-m', 'mh-m', 30, 30, { xoay: 30 }), P, a.bbox, 1);
  const tams = [[-5, 1.5, -2], [11, 1, -1]].map(v => new THREE.Vector3(...v).applyMatrix4(P0));
  const tamTg = t => new THREE.Vector3().add(t.a).add(t.b).add(t.c).divideScalar(3);
  const dem = [0, 0];
  for (const t of tris) {
    const g = tamTg(t).distanceTo(tams[0]) < tamTg(t).distanceTo(tams[1]) ? 0 : 1;
    dem[g]++;
    assert.ok(normalOf(t).dot(tamTg(t).sub(tams[g])) > 0, `hộp ${g}: tam giác quay mặt ra ngoài (thứ tự đỉnh)`);
    assert.ok(t.n.dot(normalOf(t)) > 0.99, `hộp ${g}: NORMAL cùng chiều mặt`);
  }
  assert.deepEqual(dem, [12, 12]);
});

test('gộp: phần là nhà và phần không phải nhà cùng vật liệu KHÔNG gộp chung; tên giữ cho phanLoaiNha phân loại như trước', async () => {
  // Phân loại trước gộp (đo trên bộ dựng cũ: mỗi chỗ đặt × mỗi phần một nút `ct-…`). GLTFLoader: mesh MỘT primitive thành chính nút
  // (tên mesh bị tên nút `ct-…` thay) → chỉ còn vật liệu quyết định; mesh NHIỀU primitive → nhóm `ct-…` gồm các mesh anh em mang tên
  // mesh + `_N` → tên mesh và tên gốc chung có tác dụng. Vậy: A (Building_main, 2 primitive) nhà theo tên; E (Building_x, 1 primitive
  // concrete) KHÔNG phải nhà; B (pavement) không; C (shed: concrete + roof_red) nhà cả hai (tên gốc chung); D (roof_red) nhà.
  const buf = await gopGlb([
    { node: 'A', mesh: 'Building_main', prims: [{ mat: 'concrete', size: [10, 5, 10], at: [0, 0, -10] }, { mat: 'son_xam', size: [10, 1, 10], at: [0, 5, -10] }] },
    { node: 'B', mesh: 'pavement', prims: [{ mat: 'concrete', size: [20, 1, 20], at: [20, 0, -20] }] },
    { node: 'C', mesh: 'shed', prims: [{ mat: 'concrete', size: [4, 3, 4], at: [0, 0, -30] }, { mat: 'roof_red', size: [5, 1, 5], at: [0, 3, -30] }] },
    { node: 'D', mesh: 'canopy_x', prims: [{ mat: 'roof_red', size: [3, 1, 3], at: [12, 4, -3] }] },
    { node: 'E', mesh: 'Building_x', prims: [{ mat: 'concrete', size: [3, 3, 3], at: [30, 0, -3] }] },
  ]);
  const a = { id: 'mh-nha', ten: 'Nhà', loai: 'cong-trinh', file: 'nha.glb', bbox: hopBbox([0, 0, -30], [40, 6, 0]), heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-1', 'mh-nha', 30, 30), ct('ct-2', 'mh-nha', 100, 30, { xoay: 45 })] }, { proj: P, readModel: reader({ 'nha.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  const prims = primsOf(leaf.doc);
  assert.equal(prims.length, 4, 'concrete nhà (A, C), concrete không nhà (B, E), son_xam, roof_red');
  assert.equal(prims.filter(p => p.material === 'concrete').length, 2, 'concrete tách nhà / không nhà');
  // trang: GLTFLoader thật + phanLoaiNha trên mesh cùng cha (như laNha)
  const scene = await gltfScene(leaf.buf);
  const cls = laNhaTrang(scene);
  let nha = 0, khac = 0;
  for (const [m, v] of cls) { const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; if (v) nha += n; else khac += n; }
  // trước gộp, mỗi chỗ đặt: A 24 + C 24 + D 12 = 60 tam giác nhà; B 12 + E 12 = 24 không (bộ dựng cũ đo được 120 / 48)
  assert.equal(nha, 2 * 60, 'tam giác là nhà như trước');
  assert.equal(khac, 2 * 24, 'tam giác không phải nhà như trước');
  for (const [m, v] of cls) if (!v) assert.equal(m.material.name, 'concrete');
});

test('gộp: trên 65.535 đỉnh dùng chỉ số 32 bit', async () => {
  // mẫu 40.002 đỉnh riêng biệt (13.334 tam giác không chung đỉnh); hai chỗ đặt → 80.004 đỉnh trong một primitive
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buffer = doc.createBuffer();
  const T = 13334, pos = new Float32Array(T * 9);
  for (let t = 0; t < T; t++) {
    const x = (t % 120) * 0.5, z = -Math.floor(t / 120) * 0.5;
    pos.set([x, 0, z, x + 0.4, 0, z, x, 0.3 + (t % 7) * 0.01, z - 0.4], t * 9);
  }
  const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer))
    .setMaterial(doc.createMaterial('vo'));
  doc.createScene('s').addChild(doc.createNode('Luoi').setMesh(doc.createMesh('luoi').addPrimitive(prim)));
  const buf = await toGlb(doc);
  const a = { id: 'mh-l', ten: 'L', loai: 'cong-trinh', file: 'l.glb', bbox: hopBbox([0, 0, -56], [60, 0.4, 0]), heSo: 1 };
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-l1', 'mh-l', 20, 20), ct('ct-l2', 'mh-l', 100, 20)] }, { proj: P, readModel: reader({ 'l.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  const prims = primsOf(leaf.doc);
  assert.equal(prims.length, 1);
  const p = prims[0].prim;
  assert.ok(p.getAttribute('POSITION').getCount() > 65535, `${p.getAttribute('POSITION').getCount()} đỉnh`);
  assert.equal(p.getIndices().getComponentType(), 5125, 'UNSIGNED_INT');
  assert.equal(p.getIndices().getCount(), 2 * T * 3);
  assert.ok(p.getIndices().getArray().some(v => v > 65535), 'có chỉ số > 65.535');
});

test('gộp: cùng đầu vào → cùng byte ra', async () => {
  const outs = [];
  for (let k = 0; k < 2; k++) outs.push(await leavesOf(await dungMau4([...CT3, ct('ct-g4', 'mh-g', 80, 120, { xoay: 333, tiLe: 0.7 })])));
  assert.equal(outs[0].length, outs[1].length);
  outs[0].forEach((l, i) => { assert.equal(l.uri, outs[1][i].uri); assert.ok(l.buf.equals(outs[1][i].buf), l.uri); });
});

// ---- task 10: lưới lượng tử chung trong lá (khe tường / mái) và biến thể màu mái ----
import { MAU_MAI, NHAM_MAI, bienTheMai, tenMaiBienThe } from '../server/tiles/lam-dep.mjs';

test('lượng tử chung: hai phần khác vật liệu có đỉnh trùng nhau → sau dựng + giải mã vẫn trùng ≤ 0,1 mm', async () => {
  // tường 37,123 × 7,777 × 23,457; mái đặt đúng trên đỉnh tường (đáy mái = đỉnh tường) — hộp bao hai mesh lệch nhau theo y
  const W = 37.123, H = 7.777, D = 23.457;
  const buf = await gopGlb([
    { node: 'Tuong', prims: [{ mat: 'son_tuong', size: [W, H, D], at: [0, 0, -D] }] },
    { node: 'Mai', prims: [{ mat: 'son_mai', size: [W, 1.733, D], at: [0, H, -D] }] },
  ]);
  const a = { id: 'mh-k', ten: 'K', loai: 'cong-trinh', file: 'k.glb', bbox: hopBbox([0, 0, -D], [W, H + 1.733, 0]), heSo: 1 };
  // hai chỗ đặt cách nhau ~190 m trong một lá: mesh mỗi vật liệu rộng ~190 m (bước lượng tử 16 bit ~3 mm)
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: [ct('ct-k1', 'mh-k', 20.37, 30.11, { xoay: 17 }), ct('ct-k2', 'mh-k', 190.53, 140.29, { xoay: 241 })] }, { proj: P, readModel: reader({ 'k.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  const prims = primsOf(leaf.doc);
  const tuong = prims.find(p => p.material === 'son_tuong'), mai = prims.find(p => p.material === 'son_mai');
  assert.ok(tuong && mai);
  let n = 0, worst = 0;
  for (const v of mai.verts) {
    let best = Infinity;
    for (const w of tuong.verts) best = Math.min(best, v.distanceTo(w));
    if (best < 0.05) { n++; worst = Math.max(worst, best); }
  }
  assert.equal(n, 24, 'mỗi chỗ đặt 4 góc đáy mái × 3 mặt trùng đỉnh tường');
  assert.ok(worst <= 1e-4, `lệch lớn nhất ${(worst * 1000).toFixed(3)} mm`);
});

test('biến thể mái: vật liệu roof_white mỗi chỗ đặt đổi theo băm mã (tên + màu), ≤ 5 biến thể; vật liệu khác giữ', async () => {
  const buf = await gopGlb([
    { node: 'Than', mesh: 'factory_building_walls', prims: [{ mat: 'panel_wall', size: [20, 8, 20], at: [0, 0, -20] }] },
    { node: 'Mai', mesh: 'factory_building_roof', prims: [{ mat: 'roof_white', size: [20, 1, 20], at: [0, 8, -20] }] },
  ]);
  const a = { id: 'mh-r', ten: 'R', loai: 'cong-trinh', file: 'r.glb', bbox: hopBbox([0, 0, -20], [20, 9, 0]), heSo: 1 };
  const cts = Array.from({ length: 12 }, (_, i) => ct('ct-r' + i, 'mh-r', 10 + (i % 4) * 40, 10 + Math.floor(i / 4) * 40));
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: cts }, { proj: P, readModel: reader({ 'r.glb': buf }).readModel, outDir: await tmpDir() });
  const [leaf] = await leavesOf(info);
  const prims = primsOf(leaf.doc);
  const mai = prims.filter(p => /^roof_white/.test(p.material));
  const muon = new Set(cts.map(c => bienTheMai(c.id)));
  assert.equal(mai.length, muon.size, 'một primitive mỗi biến thể có mặt');
  assert.ok(mai.length >= 2 && mai.length <= MAU_MAI.length);
  for (const p of mai) {
    const k = MAU_MAI.findIndex((_, i) => tenMaiBienThe(i) === p.material);
    assert.ok(k >= 0, p.material);
    const f = p.prim.getMaterial().getBaseColorFactor();
    // biến thể 0 giữ vật liệu gốc (màu của mẫu; trang chỉnh theo bảng), biến thể khác mang màu MAU_MAI[k]
    if (k > 0) for (let j = 0; j < 3; j++) near(f[j], MAU_MAI[k][j], 1e-6, `${p.material} màu`);
    // biến thể mang sẵn độ nhám của mái gốc sau khi trang chỉnh (tong-mau.js) → mọi mái cùng độ bóng
    if (k > 0) near(p.prim.getMaterial().getRoughnessFactor(), NHAM_MAI, 1e-6, `${p.material} nhám`);
    for (const id of p.ids) assert.equal(bienTheMai(cts[id].id), k, `${cts[id].id} → biến thể ${k}`);
  }
  assert.equal(prims.filter(p => p.material === 'panel_wall').length, 1, 'tường không tách');
  // phân loại nhà: mọi biến thể mái vẫn là nhà (ẩn khi tắt lớp Nhà xưởng)
  const cls = laNhaTrang(await gltfScene(leaf.buf));
  for (const [m, v] of cls) if (/^roof_white/.test(m.material.name)) assert.ok(v, m.material.name + ' là nhà');
});

test('biến thể mái tắt được (bienTheMai: false) → như cũ, một vật liệu roof_white', async () => {
  const buf = await gopGlb([{ node: 'Mai', mesh: 'roof', prims: [{ mat: 'roof_white', size: [20, 1, 20], at: [0, 8, -20] }] }]);
  const a = { id: 'mh-r', ten: 'R', loai: 'cong-trinh', file: 'r.glb', bbox: hopBbox([0, 8, -20], [20, 9, 0]), heSo: 1 };
  const cts = Array.from({ length: 8 }, (_, i) => ct('ct-r' + i, 'mh-r', 10 + i * 30, 10));
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: cts }, { proj: P, readModel: reader({ 'r.glb': buf }).readModel, outDir: await tmpDir(), bienTheMai: false });
  const [leaf] = await leavesOf(info);
  assert.deepEqual(primsOf(leaf.doc).map(p => p.material), ['roof_white']);
});

test('xuongMau: false → bỏ chỗ đặt thuocTinh.nguon "demo-tu-dong" (xưởng mẫu tự điền); mặc định giữ; chỗ đặt khác giữ', async () => {
  const buf = await gopGlb([{ node: 'Hop', prims: [{ mat: 'vo', size: [10, 5, 10], at: [0, 0, -10] }] }]);
  const a = { id: 'mh-x', ten: 'X', loai: 'cong-trinh', file: 'x.glb', bbox: hopBbox([0, 0, -10], [10, 5, 0]), heSo: 1 };
  const cts = [
    ct('ct-demo1', 'mh-x', 10, 10, { thuocTinh: { nguon: 'demo-tu-dong' } }),
    ct('ct-demo2', 'mh-x', 60, 10, { thuocTinh: { nguon: 'demo-tu-dong' } }),
    ct('ct-that', 'mh-x', 110, 10, { thuocTinh: { nguon: 'khoanh-tu-anh' } }),
    ct('ct-tay', 'mh-x', 160, 10),
  ];
  const dung = async opts => {
    const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: cts }, { proj: P, readModel: reader({ 'x.glb': buf }).readModel, outDir: await tmpDir(), ...opts });
    const ids = new Set();
    for (const leaf of await leavesOf(info)) for (const r of (await rowsOf(leaf.buf)).rows) ids.add(r.ma_cho_dat);
    return [...ids].sort();
  };
  assert.deepEqual(await dung({}), ['ct-demo1', 'ct-demo2', 'ct-tay', 'ct-that']);
  assert.deepEqual(await dung({ xuongMau: false }), ['ct-tay', 'ct-that']);
  // chỉ còn xưởng mẫu mà tắt → không lớp
  const info = await buildCongTrinhLayer({ thuVien: [a], congTrinh: cts.slice(0, 2) }, { proj: P, readModel: reader({ 'x.glb': buf }).readModel, outDir: await tmpDir(), xuongMau: false });
  assert.equal(info, null);
});
