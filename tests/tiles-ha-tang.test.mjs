// layer-ha-tang.mjs: hình trụ / hộp, phân lớp, bảng thuộc tính đọc lại từ GLB; publish.mjs nối lớp ngầm + chép đồ thị mạng.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { NodeIO, Logger, Document } from '@gltf-transform/core';
import { addBox, toGlb } from './helpers/make-glb.mjs';
import { KHRMeshQuantization, EXTMeshoptCompression, EXTMeshGPUInstancing, EXTMeshFeatures, EXTStructuralMetadata } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { hinhTru, hinhKhoi, buildHaTangLayers, LOAI_NOI, LOAI_BO, HA_TANG_FEATURES, DOAN_TOI_DA } from '../server/tiles/layer-ha-tang.mjs';
import { LEAF_SIZE } from '../server/tiles/layer-tiles.mjs';
import { MAX_LEAF_BYTES } from '../server/tiles/gltf-out.mjs';
import { buildProject, TAT_CA_LAYERS } from '../server/tiles/publish.mjs';
import { inputRels } from '../server/tiles/io.mjs';

const FIX = fileURLToPath(new URL('./fixtures/saban/du-an/mau/', import.meta.url));
const WORKER = fileURLToPath(new URL('../server/tiles/worker.mjs', import.meta.url));
const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true, maxRetries: 5 }))));
const tmpDir = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'tiles-ha-tang-')); TMP.push(d); return d; };
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const exists = p => fs.stat(p).then(() => true, () => false);

let ioP = null;
const io = () => (ioP ??= MeshoptDecoder.ready.then(() => {
  const x = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression, EXTMeshGPUInstancing, EXTMeshFeatures, EXTStructuralMetadata])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  x.setLogger(new Logger(Logger.Verbosity.SILENT));
  return x;
}));

const ong = (ma, extra = {}) => ({ ma, lop: 'IfcPipeSegment', loai: 'ong', tenLoai: 'HDPE_DN225', dn: 225, vatLieu: 'HDPE', trangThai: 'da-lam',
  truc: [[10, 20, 1.1], [22, 20, 1.1]], banKinh: 0.1125, dai: 12, caoDoDay: 0.9875, ...extra });
const van = (ma, extra = {}) => ({ ma, lop: 'IfcValve', loai: 'van', tenLoai: 'Van cổng D250', dn: 250, vatLieu: null, trangThai: 'da-lam', vt: [30, 40, 1], kt: [0.4, 0.6, 0.5], xoay: 0, ...extra });
const doc = (...os) => ({ doiTuong: os, boQua: 0 });

const tris = f => { const o = []; for (let i = 0; i < f.length; i += 9) o.push([[f[i], f[i + 1], f[i + 2]], [f[i + 3], f[i + 4], f[i + 5]], [f[i + 6], f[i + 7], f[i + 8]]]); return o; };
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const area = ([p, q, r]) => Math.hypot(...cross(sub(q, p), sub(r, p))) / 2;
/** Khoảng cách từ điểm tới đường thẳng a–b. */
const distAxis = (p, a, b) => { const d = sub(b, a), L = Math.hypot(...d), w = sub(p, a); return Math.hypot(...cross(w, d)) / L; };

test('hinhTru: 8 cạnh → 32 tam giác, mọi đỉnh cách trục đúng r, hữu hạn', () => {
  const a = [0, 0, 0], b = [3, 1, -2], r = 0.2;
  const f = hinhTru(a, b, r);
  assert.equal(f.length / 9, 32);
  assert.ok(f.every(Number.isFinite));
  const axisLen = Math.hypot(...sub(b, a));
  for (const t of tris(f)) for (const p of t) {
    const d = distAxis(p, a, b);
    const s = dot(sub(p, a), sub(b, a)) / axisLen; // toạ độ dọc trục
    // đỉnh vòng cách trục r; tâm nắp nằm trên trục
    assert.ok(Math.abs(d - r) < 1e-5 || d < 1e-5, `d=${d}`);
    assert.ok(s > -1e-5 && s < axisLen + 1e-5);
  }
});

test('hinhTru: mặt ngoài quay ra ngoài (pháp tuyến cùng chiều từ trục tới tâm tam giác)', () => {
  const a = [0, 0, 0], b = [0, 0, 5];
  for (const t of tris(hinhTru(a, b, 1))) {
    const n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
    const c = t[0].map((_, i) => (t[0][i] + t[1][i] + t[2][i]) / 3);
    const ra = [c[0], c[1], 0];
    if (Math.hypot(...ra) > 0.2 && c[2] > 0.01 && c[2] < 4.99) assert.ok(dot(n, ra) > 0, 'mặt bên');
  }
});

test('hinhTru: ống thẳng đứng và ống dài 5 cm không suy biến', () => {
  for (const [a, b] of [[[1, 0, 1], [1, 4, 1]], [[1, 4, 1], [1, 0, 1]], [[0, 0, 0], [0.05, 0, 0]], [[0, 0, 0], [0, 0.05, 0]]]) {
    const f = hinhTru(a, b, 0.05);
    assert.ok(f.every(Number.isFinite));
    for (const t of tris(f)) assert.ok(area(t) > 0, JSON.stringify(t));
  }
});

test('hinhTru: a trùng b → trụ đứng cao 2r', () => {
  const f = hinhTru([5, 2, -3], [5, 2, -3], 0.3);
  const ys = [], xs = [], zs = [];
  for (const t of tris(f)) for (const p of t) { xs.push(p[0]); ys.push(p[1]); zs.push(p[2]); }
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 0.6) < 1e-5);
  assert.ok(Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - 2) < 1e-5);
  assert.ok(Math.max(...xs.map(x => Math.abs(x - 5))) <= 0.3 + 1e-5);
  for (const t of tris(f)) assert.ok(area(t) > 0);
});

test('hinhTru: r nhỏ hơn 0,03 được nâng lên 0,03', () => {
  const f = hinhTru([0, 0, 0], [5, 0, 0], 0.01);
  let m = 0;
  for (const t of tris(f)) for (const p of t) m = Math.max(m, Math.hypot(p[1], p[2]));
  assert.ok(Math.abs(m - 0.03) < 1e-6, String(m));
});

test('hinhKhoi: xoay 90° đổi chỗ hai cạnh ngang; đáy ở z − caoDoGoc', () => {
  const o = { vt: [100, 50, 2], kt: [4, 2, 1], xoay: 0 };
  const ext = f => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const t of tris(f)) for (const p of t) p.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }); return { lo, hi }; };
  const e0 = ext(hinhKhoi(o, 2.1));
  assert.ok(e0.lo.every((v, i) => Math.abs((e0.hi[i] - v) - [4, 1, 2][i]) < 1e-5), 'kích thước cảnh (x, y, z) = (Đông, cao, Bắc)');
  assert.ok(Math.abs(e0.lo[1] - (2 - 2.1)) < 1e-5, 'đáy y = z − caoDoGoc');
  assert.ok(Math.abs((e0.lo[2] + e0.hi[2]) / 2 + 50) < 1e-5, 'z cảnh = −Bắc');
  const e1 = ext(hinhKhoi({ ...o, xoay: Math.PI / 2 }, 2.1));
  assert.ok(Math.abs((e1.hi[0] - e1.lo[0]) - 2) < 1e-5 && Math.abs((e1.hi[2] - e1.lo[2]) - 4) < 1e-5);
  assert.equal(hinhKhoi(o, 2.1).length / 9, 12);
  for (const t of tris(hinhKhoi(o, 2.1))) assert.ok(area(t) > 0);
});

test('hinhKhoi: mặt quay ra ngoài', () => {
  const f = hinhKhoi({ vt: [0, 0, 0], kt: [2, 2, 2], xoay: 0.7 }, 0);
  const tam = [0, 1, 0]; // tâm hộp trong hệ cảnh: y = 1
  for (const t of tris(f)) {
    const n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
    const c = [0, 1, 2].map(i => (t[0][i] + t[1][i] + t[2][i]) / 3);
    assert.ok(dot(n, sub(c, tam)) > 0);
  }
});

async function build(haTang, extra = {}) {
  const outDir = await tmpDir();
  const r = await buildHaTangLayers(haTang, { outDir, caoDoGoc: 2.1, ...extra });
  return { ...r, outDir };
}

/** Đọc mọi GLB của một lớp → { rows: [{cột: giá trị}] mỗi GLB, meshes, tamGiac, tọa độ }. */
async function docLop(dir) {
  const x = await io();
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.glb')).sort();
  const out = [];
  for (const f of files) {
    const doc = await x.readBinary(new Uint8Array(await fs.readFile(path.join(dir, f))));
    const t = doc.getRoot().getExtension('EXT_structural_metadata').listPropertyTables()[0];
    const n = t.getCount();
    const str = k => { const p = t.getProperty(k); const v = Buffer.from(p.getValues()); const o = new Uint32Array(p.getStringOffsets().slice().buffer, 0, n + 1); return [...Array(n)].map((_, i) => v.subarray(o[i], o[i + 1]).toString('utf8')); };
    const num = (k, T) => { const p = t.getProperty(k); return p ? [...new T(p.getValues().slice().buffer, 0, n)] : null; };
    const cols = {};
    for (const k of ['ma', 'bo_mon', 'loai', 'ten_loai', 'vat_lieu', 'trang_thai']) { try { cols[k] = t.getProperty(k) ? str(k) : Array(n).fill(''); } catch { cols[k] = Array(n).fill(''); } }
    cols.dn = num('dn', Int32Array); cols.cao_do_day = num('cao_do_day', Float32Array); cols.chieu_dai = num('chieu_dai', Float32Array);
    const rows = [...Array(n).keys()].map(i => Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, v[i]])));
    const ids = new Set(); let tg = 0; const mats = new Set(); const ys = [];
    // POSITION lượng tử 16 bit: toạ độ cảnh = ma trận của node (bước lượng tử + dời) × giá trị đã chuẩn hoá
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh(); if (!mesh) continue;
      const M = node.getMatrix();
      for (const p of mesh.listPrimitives()) {
        const a = p.getAttribute('_FEATURE_ID_0');
        for (let i = 0; i < a.getCount(); i++) ids.add(a.getScalar(i));
        tg += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; // bộ ghi hàn đỉnh → đếm theo chỉ số
        mats.add(p.getMaterial().getName());
        const pos = p.getAttribute('POSITION');
        for (let i = 0; i < pos.getCount(); i++) {
          const [x, y, z] = pos.getElement(i, [0, 0, 0]);
          ys.push([0, 1, 2].map(r => M[r] * x + M[4 + r] * y + M[8 + r] * z + M[12 + r]));
        }
      }
    }
    out.push({ f, rows, ids: [...ids].sort((a, b) => a - b), tg, mats: [...mats], pos: ys, n });
  }
  return out;
}

test('buildHaTangLayers: chia ngam-/qh- theo trangThai', async () => {
  const { layers } = await build({ 'cap-nuoc': doc(ong('a'), ong('b', { trangThai: 'dang-lam' }), ong('c', { trangThai: 'chua-lam' })) });
  assert.deepEqual(Object.keys(layers).sort(), ['ngam-cap-nuoc', 'qh-cap-nuoc']);
  assert.equal((await docLop(layers['ngam-cap-nuoc'].dir)).flatMap(g => g.rows).map(r => r.ma).join(), 'a');
  assert.deepEqual((await docLop(layers['qh-cap-nuoc'].dir)).flatMap(g => g.rows).map(r => r.ma).sort(), ['b', 'c']);
});

test('vật liệu: ngam cho ngam-*/thiet-bi, ngam-qh cho qh-*', async () => {
  const { layers } = await build({ 'cap-nuoc': doc(ong('a'), ong('b', { trangThai: 'chua-lam' }), { ...van('t', { loai: 'tru-cuu-hoa' }) }) });
  assert.deepEqual((await docLop(layers['ngam-cap-nuoc'].dir))[0].mats, ['ngam']);
  assert.deepEqual((await docLop(layers['thiet-bi'].dir))[0].mats, ['ngam']);
  assert.deepEqual((await docLop(layers['qh-cap-nuoc'].dir))[0].mats, ['ngam-qh']);
});

test('thiết bị nổi vào thiet-bi / qh-thiet-bi, không vào lớp ngầm', async () => {
  const loai = [...LOAI_NOI];
  const os = loai.map((l, i) => van(`n${i}`, { loai: l, vt: [i * 3, 0, 1] }));
  const { layers } = await build({ 'dien-trung-the': doc(...os, van('q', { loai: 'rmu', trangThai: 'chua-lam' }), van('v', { loai: 'van' }), van('h', { loai: 'ho-ga' })) });
  assert.deepEqual(Object.keys(layers).sort(), ['ngam-dien-trung-the', 'qh-thiet-bi', 'thiet-bi']);
  const nguoi = (await docLop(layers['ngam-dien-trung-the'].dir)).flatMap(g => g.rows).map(r => r.loai).sort();
  assert.deepEqual(nguoi, ['ho-ga', 'van']);
  assert.deepEqual((await docLop(layers['thiet-bi'].dir)).flatMap(g => g.rows).map(r => r.loai).sort(), loai.sort());
  assert.equal((await docLop(layers['qh-thiet-bi'].dir)).flatMap(g => g.rows).length, 1);
});

test('den, cay, bui không vào lớp nào', async () => {
  const os = [...LOAI_BO].map((l, i) => van(`x${i}`, { loai: l }));
  const { layers, stats } = await build({ 'dien-ha-the': doc(...os) });
  assert.deepEqual(layers, {});
  assert.equal(stats.tamGiac, 0);
});

test('y cảnh = z − caoDoGoc; z cảnh = −y Bắc', async () => {
  const { layers } = await build({ 'cap-nuoc': doc(ong('a', { truc: [[10, 20, 1.1], [14, 20, 1.1]], banKinh: 0.1 })) });
  const [g] = await docLop(layers['ngam-cap-nuoc'].dir);
  const ys = g.pos.map(p => p[1]), zs = g.pos.map(p => p[2]), xs = g.pos.map(p => p[0]);
  assert.ok(Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - (1.1 - 2.1)) < 1e-2, String(ys));
  assert.ok(Math.abs((Math.max(...zs) + Math.min(...zs)) / 2 + 20) < 1e-2);
  assert.ok(Math.abs(Math.min(...xs) - 10) < 1e-2 && Math.abs(Math.max(...xs) - 14) < 1e-2);
  const b = layers['ngam-cap-nuoc'].box;
  assert.ok(b.max[1] < 0 && b.min[1] < -1.0, JSON.stringify(b));
});

test('bảng thuộc tính: một hàng mỗi mã gốc, đủ 9 cột, thiếu → giá trị thiếu quy ước', async () => {
  const { layers } = await build({ 'cap-nuoc': doc(
    ong('G1#1', { truc: [[0, 0, 1], [5, 0, 1]], dai: 5, caoDoDay: 0.9 }), ong('G1#2', { truc: [[5, 0, 1], [5, 8, 1]], dai: 8, caoDoDay: 0.8 }),
    van('V1'),
  ) });
  const gs = await docLop(layers['ngam-cap-nuoc'].dir);
  const rows = gs.flatMap(g => g.rows);
  assert.equal(rows.length, 2, 'ma#1 và ma#2 cùng hàng');
  const g1 = rows.find(r => r.ma === 'G1');
  assert.ok(g1);
  assert.equal(g1.bo_mon, 'cap-nuoc'); assert.equal(g1.loai, 'ong'); assert.equal(g1.ten_loai, 'HDPE_DN225'); assert.equal(g1.dn, 225);
  assert.equal(g1.vat_lieu, 'HDPE'); assert.equal(g1.trang_thai, 'da-lam');
  assert.ok(Math.abs(g1.chieu_dai - 13) < 1e-4);
  assert.ok(Math.abs(g1.cao_do_day - 0.8) < 1e-5);
  const v = rows.find(r => r.ma === 'V1');
  assert.equal(v.chieu_dai, -1); assert.equal(v.cao_do_day, -9999); assert.equal(v.vat_lieu, '');
  // mỗi GLB: mã đối tượng dùng đủ 0..n−1
  for (const g of gs) assert.deepEqual(g.ids, [...Array(g.n).keys()]);
  assert.deepEqual(Object.keys(HA_TANG_FEATURES.types).sort(), ['bo_mon', 'cao_do_day', 'chieu_dai', 'dn', 'loai', 'ma', 'ten_loai', 'trang_thai', 'vat_lieu']);
});

test('dn null → −1; caoDoDay null → −9999; vatLieu null → ""', async () => {
  const { layers } = await build({ 'thoat-mua': doc(ong('x', { dn: null, vatLieu: null, caoDoDay: null, dai: undefined })) });
  const [r] = (await docLop(layers['ngam-thoat-mua'].dir)).flatMap(g => g.rows);
  assert.equal(r.dn, -1); assert.equal(r.cao_do_day, -9999); assert.equal(r.vat_lieu, ''); assert.equal(r.chieu_dai, -1);
});

test('lớp không có đối tượng: không có thư mục, không có khoá', async () => {
  const { layers, outDir } = await build({ 'cap-nuoc': doc(ong('a')) });
  assert.deepEqual(Object.keys(layers), ['ngam-cap-nuoc']);
  assert.deepEqual(await fs.readdir(outDir), ['ngam-cap-nuoc']);
  const r = await build({});
  assert.deepEqual(r.layers, {});
  assert.deepEqual(await fs.readdir(r.outDir), []);
});

test('cắt trục dài > 50 m thành đoạn ≤ 50 m cùng một hàng; mọi đoạn nhỏ hơn 50 m', async () => {
  const { layers, stats } = await build({ 'thoat-mua': doc(ong('C', { loai: 'cong', truc: [[0, 0, 0], [622, 0, 0]], dai: 622, banKinh: 0.5 })) });
  const gs = await docLop(layers['ngam-thoat-mua'].dir);
  assert.equal(gs.flatMap(g => g.rows).filter(r => r.ma === 'C').length, gs.length, 'mỗi GLB một hàng C');
  assert.equal(stats.tamGiac, Math.ceil(622 / DOAN_TOI_DA) * 32);
  assert.equal(stats.doiTuong, 1);
  assert.ok(gs.length > 1, 'nằm nhiều ô');
  // neo theo trung điểm đoạn → lá 350 m chỉ chứa đoạn có trung điểm trong lá: trải ≤ 350 + 50 m (không phình theo cả 622 m)
  for (const g of gs) { const xs = g.pos.map(p => p[0]); assert.ok(Math.max(...xs) - Math.min(...xs) <= LEAF_SIZE + DOAN_TOI_DA + 1e-2, `${g.f}`); }
  assert.ok(gs.flatMap(g => g.rows).every(r => Math.abs(r.chieu_dai - 622) < 1e-3), 'mọi hàng cùng chiều dài gốc');
});

test('tram-bom có cạnh ngang > 20 m bị bỏ và đếm vào boQua; tram-bom nhỏ giữ như thiết bị nổi', async () => {
  const { layers, stats } = await build({ 'cap-nuoc': { boQua: 2, doiTuong: [
    van('lon', { loai: 'tram-bom', kt: [101, 54, 35], vt: [0, 0, 0] }),
    van('lon2', { loai: 'tram-bom', kt: [10, 21, 5], vt: [200, 0, 0] }),
    van('nho', { loai: 'tram-bom', kt: [2, 2, 3], vt: [300, 0, 0] }),
  ] } });
  assert.equal(stats.boQua, 4, '2 hỏng từ docHaTang + 2 khối nhà');
  assert.deepEqual(Object.keys(layers), ['thiet-bi']);
  assert.deepEqual((await docLop(layers['thiet-bi'].dir)).flatMap(g => g.rows).map(r => r.ma), ['nho']);
});

test('lá tile ≤ 8 MB với 20.000 ống giả', async () => {
  const os = [];
  for (let i = 0; i < 20000; i++) os.push(ong(`o${i}`, { truc: [[(i % 200) * 5, Math.floor(i / 200) * 5, 1], [(i % 200) * 5 + 3, Math.floor(i / 200) * 5 + 2, 1.2]] }));
  const { layers } = await build({ 'thong-tin': doc(...os) });
  const info = layers['ngam-thong-tin'];
  assert.equal(info.tiles > 1, true);
  for (const f of (await fs.readdir(info.dir)).filter(f => f.endsWith('.glb'))) assert.ok((await fs.stat(path.join(info.dir, f))).size <= MAX_LEAF_BYTES, f);
});

test('cùng đầu vào → cùng byte ra', async () => {
  const mk = () => ({ 'cap-nuoc': doc(ong('a'), ong('b#1', { trangThai: 'chua-lam' }), ong('b#2', { trangThai: 'chua-lam' }), van('v')) });
  const a = await build(mk()), b = await build(mk());
  for (const lop of Object.keys(a.layers)) {
    for (const f of await fs.readdir(a.layers[lop].dir)) {
      assert.ok((await fs.readFile(path.join(a.layers[lop].dir, f))).equals(await fs.readFile(path.join(b.layers[lop].dir, f))), `${lop}/${f}`);
    }
  }
});

// ---- cống hộp theo hình IFC thật (hinhCong: napHinhCong) ----
/** Hình giả của cống hộp: hộp 4 × 3 × 20 (12 tam giác, toạ độ cảnh) tâm đáy (Đông x, Bắc y), đáy y cảnh −3. */
function hinhGia(x, y) {
  const t = hinhKhoi({ vt: [x, y, -0.9], kt: [4, 20, 3], xoay: 0 }, 2.1);
  return { tamGiac: t, x, y, soTamGiac: t.length / 9, goc: 12 };
}
const congHop = (ma, extra = {}) => ong(ma, { loai: 'cong', tenLoai: 'CongNgang_So11', dn: 3252, vatLieu: 'BTCT', banKinh: 1.6, ...extra });

test('cống hộp có hình IFC (hinhCong): mọi đoạn #n bỏ trụ, một hình GLB cùng fIndex / hàng của mã gốc; stats.hinhIfc', async () => {
  const ht = { 'thoat-mua': doc(
    congHop('CH#1', { truc: [[100, 50, 0.1], [106, 58, 0.2]], dai: 10 }), congHop('CH#2', { truc: [[98, 45, 0.1], [104, 44, 0.2]], dai: 6 }),
    ong('O1', { loai: 'cong', tenLoai: 'Cong:D1000', dn: 1000 }),
  ) };
  const { layers, stats } = await build(ht, { hinhCong: new Map([['CH', hinhGia(101, 50)]]) });
  const gs = await docLop(layers['ngam-thoat-mua'].dir);
  assert.equal(gs.length, 1);
  const g = gs[0];
  const rows = g.rows;
  assert.deepEqual(rows.map(r => r.ma).sort(), ['CH', 'O1']);
  const ch = rows.find(r => r.ma === 'CH');
  assert.equal(ch.loai, 'cong'); assert.equal(ch.ten_loai, 'CongNgang_So11'); assert.equal(ch.dn, 3252);
  assert.ok(Math.abs(ch.chieu_dai - 16) < 1e-4, 'chiều dài cộng dồn mọi đoạn như cũ');
  // 12 tam giác hình IFC + 32 tam giác trụ của O1 (không còn 2 × 32 trụ của CH)
  assert.equal(g.tg, 12 + 32);
  assert.equal(stats.theoLop['ngam-thoat-mua'], 12 + 32);
  assert.equal(stats.hinhIfc, 1);
  // hình đặt đúng chỗ: đỉnh nằm trong hộp của hinhGia (Đông 99–103, Bắc 40–60, y −3 … 0)
  const xs = g.pos.map(p => p[0]), ys = g.pos.map(p => p[1]);
  assert.ok(Math.min(...ys) < -2.9 && Math.min(...ys) > -3.1, String(Math.min(...ys)));
  assert.ok(Math.min(...xs) < 99.1, 'có đỉnh của hình IFC');
});

test('cống hộp không có hình (thiếu trong hinhCong / không truyền) → trụ như cũ; Cong:D… luôn là trụ', async () => {
  const ht = () => ({ 'thoat-mua': doc(congHop('CH#1'), congHop('CH#2', { truc: [[30, 20, 1], [40, 20, 1]] }), ong('D1', { loai: 'cong', tenLoai: 'Cong:D1000', dn: 1000 })) });
  const a = await build(ht());
  assert.equal(a.stats.theoLop['ngam-thoat-mua'], 3 * 32);
  assert.equal(a.stats.hinhIfc, 0);
  const b = await build(ht(), { hinhCong: new Map([['KHAC', hinhGia(0, 0)], ['D1', hinhGia(16, 20)]]) });
  assert.equal(b.stats.theoLop['ngam-thoat-mua'], 3 * 32, 'Cong:D1000 có cỡ DN → trụ dù có hình');
  assert.equal(b.stats.hinhIfc, 0);
});

test('cống hộp hình IFC ở lớp qh-: vật liệu ngam-qh, neo theo tâm hình', async () => {
  const { layers } = await build({ 'thoat-mua': doc(congHop('Q#1', { trangThai: 'chua-lam' })) }, { hinhCong: new Map([['Q', hinhGia(500, 300)]]) });
  const [g] = await docLop(layers['qh-thoat-mua'].dir);
  assert.deepEqual(g.mats, ['ngam-qh']);
  assert.equal(g.tg, 12);
  const b = layers['qh-thoat-mua'].box;
  assert.ok(b.min[0] > 497 && b.max[0] < 503, JSON.stringify(b));
});

// ---- publish.mjs ----
const ok = async () => ({ errors: [], warnings: [] });
async function project({ haTang = null, mang = null } = {}) {
  const root = await tmpDir();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.cp(FIX, dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'lo.json'), JSON.stringify({ rev: 1, lo: [] }));
  if (haTang) {
    const d = path.join(dir, 'ifc', 'ha-tang');
    await fs.mkdir(d, { recursive: true });
    for (const [f, v] of Object.entries(haTang)) await fs.writeFile(path.join(d, f + '.json'), JSON.stringify(v));
    for (const [f, v] of Object.entries(mang ?? {})) await fs.writeFile(path.join(d, 'mang-' + f + '.json'), JSON.stringify(v));
  }
  return root;
}

test('không có ha-tang: buildProject cho kết quả như trước (không lớp ngam-*)', async () => {
  const root = await project();
  const r = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  const meta = await readJson(path.join(r.dir, 'meta.json'));
  assert.ok(!Object.keys(meta.layers).some(l => /^(ngam|qh)-|^thiet-bi$/.test(l)));
  assert.equal(meta.haTang, undefined);
  assert.equal(await exists(path.join(r.dir, 'mang')), false);
  assert.ok(!meta.tatCa.includes('thiet-bi'));
});

test('có ha-tang: meta.haTang liệt kê lớp, mang/<bo-mon>.json được chép, tat-ca có thiet-bi', async () => {
  const root = await project({
    haTang: { 'cap-nuoc': { doiTuong: [ong('a'), ong('b', { trangThai: 'chua-lam' }), van('t', { loai: 'tru-cuu-hoa' }), van('t2', { loai: 'tru-cuu-hoa', trangThai: 'dang-lam' })] }, 'chieu-sang': { doiTuong: [ong('c', { loai: 'ong-luon' }), van('d', { loai: 'den' })] } },
    mang: { 'cap-nuoc': { boMon: 'cap-nuoc', nut: [], canh: [] }, 'dien-trung-the': { boMon: 'dien-trung-the', nut: [], canh: [] } },
  });
  const r = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  const meta = await readJson(path.join(r.dir, 'meta.json'));
  assert.deepEqual(meta.haTang.boMon, ['cap-nuoc', 'dien-ha-the']);
  assert.deepEqual(meta.haTang.quyHoach, ['cap-nuoc']);
  assert.deepEqual(meta.haTang.mang, ['cap-nuoc', 'dien-trung-the']);
  assert.ok(meta.haTang.stats.tamGiac > 0 && meta.haTang.stats.doiTuong >= 5);
  for (const l of ['ngam-cap-nuoc', 'qh-cap-nuoc', 'thiet-bi', 'qh-thiet-bi', 'ngam-dien-ha-the']) assert.ok(meta.layers[l], l);
  assert.deepEqual((await fs.readdir(path.join(r.dir, 'mang'))).sort(), ['cap-nuoc.json', 'dien-trung-the.json']);
  assert.equal((await readJson(path.join(r.dir, 'mang', 'cap-nuoc.json'))).boMon, 'cap-nuoc');
  assert.ok(meta.tatCa.includes('thiet-bi'));
  assert.ok(!meta.tatCa.some(l => /^(ngam|qh)-/.test(l)));
  const tc = await readJson(path.join(r.dir, 'tat-ca', 'tileset.json'));
  assert.ok(tc.root.children.some(c => c.content.uri === '../thiet-bi/tileset.json'));
  assert.ok(TAT_CA_LAYERS.includes('thiet-bi'));
  // mỗi lớp ngầm có transform ECEF ở gốc
  assert.equal((await readJson(path.join(r.dir, 'ngam-cap-nuoc', 'tileset.json'))).root.transform.length, 16);
  assert.ok(Object.keys(meta.dauVao).some(k => k.endsWith('ifc/ha-tang/cap-nuoc.json')));
  assert.ok(Object.keys(meta.dauVao).some(k => k.endsWith('ifc/ha-tang/mang-cap-nuoc.json')));
});

test('publish: bim/danh-muc.json phanTu + GLB thô → cống hộp ở lớp ngầm là hình IFC (meta.haTang.stats.hinhIfc), GLB phần tử nén vẫn ở bim/phan-tu', async () => {
  const root = await project({ haTang: { 'thoat-mua': { doiTuong: [congHop('CH#1', { truc: [[10, 20, 0.1], [22, 20, 0.1]] }), congHop('CH#2', { truc: [[10, 24, 0.1], [22, 24, 0.1]] }), congHop('KO#1', { truc: [[40, 20, 0.1], [50, 20, 0.1]] })] } } });
  const bim = path.join(root, 'du-an', 'mau', 'bim');
  await fs.mkdir(path.join(bim, 'phan-tu'), { recursive: true });
  const d = new Document(); d.setLogger(new Logger(Logger.Verbosity.SILENT));
  d.createScene('s').addChild(d.createNode('Phần 1').setMesh(addBox(d, d.createBuffer(), [12, 3.3, 8])).setTranslation([-6, 0, -4]));
  await fs.writeFile(path.join(bim, 'phan-tu', 'thoat-mua--ch-1.glb'), await toGlb(d));
  // KO: tệp thiếu → giữ trụ
  await fs.writeFile(path.join(bim, 'danh-muc.json'), JSON.stringify({ loai: {}, loi: [], phanTu: {
    'ifc:CH': { tep: 'thoat-mua--ch-1.glb', goc: [16, 22, -1.6], kt: [12, 3.3, 8] }, 'ifc:KO': { tep: 'thoat-mua--ko-1.glb', goc: [45, 20, -1.6] },
  } }));
  const r = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  const meta = await readJson(path.join(r.dir, 'meta.json'));
  assert.equal(meta.haTang.stats.hinhIfc, 1);
  assert.equal(meta.haTang.stats.theoLop['ngam-thoat-mua'], 12 + 32, 'hộp IFC 12 tam giác + trụ của KO');
  assert.ok(await exists(path.join(r.dir, 'bim', 'phan-tu', 'thoat-mua--ch-1.glb')), 'khung BIM / dấu chọn vẫn có GLB đầy đủ');
  const rows = (await docLop(path.join(r.dir, 'ngam-thoat-mua'))).flatMap(g => g.rows).map(x => x.ma).sort();
  assert.deepEqual(rows, ['CH', 'KO']);
});

test('ha-tang hỏng → lần dựng thất bại, nêu tên file, không công bố', async () => {
  const root = await project({ haTang: { 'cap-nuoc': { sai: true } } });
  const r = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.match(r.loi, /cap-nuoc\.json/);
  assert.equal(await exists(path.join(root, 'tiles', 'mau', 'hien-hanh.json')), false);
});

test('inputRels: thêm 10 file bộ môn (kể cả mặt nước), 5 file mạng, cao-do-lo.json', () => {
  const r = inputRels('mau');
  assert.equal(r.length, 7 + 10 + 5 + 1 + 1 + 2); // + bim/danh-muc.json, chu-ky-bao-tri.json (hồ sơ tài sản)
  for (const f of ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'chieu-sang', 'thong-tin', 'cay-xanh', 'mat-nuoc']) assert.ok(r.includes(`du-an/mau/ifc/ha-tang/${f}.json`), f);
  for (const f of ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the']) assert.ok(r.includes(`du-an/mau/ifc/ha-tang/mang-${f}.json`), f);
  assert.ok(r.includes('du-an/mau/ifc/cao-do-lo.json'));
  assert.ok(r.includes('du-an/mau/cong-trinh-dac-biet.json'));
});

// ---- worker --giu ----
test('worker --giu: giữ n bản; giá trị không hợp lệ → in cách dùng, thoát 1', async () => {
  const root = await project();
  const env = { ...process.env, SABAN_DATA: '' };
  const run = (...them) => spawnSync(process.execPath, [WORKER, '--du-an', 'mau', '--data', root, ...them], { encoding: 'utf8', env });
  for (const bad of ['0', '-1', '1.5', 'abc', ''])  {
    const r = run('--giu', bad);
    assert.equal(r.status, 1, bad);
    assert.match(r.stdout, /dùng: node server\/tiles\/worker.mjs --du-an <id> \[--data <dir>\] \[--giu <n>\]/);
  }
  assert.equal(await exists(path.join(root, 'tiles', 'mau', 'hien-hanh.json')), false, 'không dựng khi tham số sai');
  for (let i = 0; i < 3; i++) assert.equal(run().status, 0);
  const vs = async () => (await fs.readdir(path.join(root, 'tiles', 'mau'))).filter(n => /^v\d+$/.test(n)).sort();
  assert.deepEqual(await vs(), ['v1', 'v2', 'v3']);
  const r4 = run('--giu', '1');
  assert.equal(r4.status, 0, r4.stderr + r4.stdout);
  assert.deepEqual(await vs(), ['v4']);
  const r5 = run('--giu', '20'), r6 = run('--giu', '20');
  assert.equal(r5.status + r6.status, 0);
  assert.deepEqual(await vs(), ['v4', 'v5', 'v6']);
}, { timeout: 180000 });

// ---- worker: cờ tắt phần làm đẹp (task 10) ----
import { tuyChonDung } from '../server/tiles/worker.mjs';
test('worker tuyChonDung: --khong-xuong-mau, --khong-cay-uoc-tinh, --khong-bien-the-mai → tuỳ chọn bộ dựng; mặc định bật hết; --giu như cũ', () => {
  assert.deepEqual(tuyChonDung(['--du-an', 'mau']), { duAn: 'mau', data: undefined, keep: undefined, xuongMau: true, cayUocTinh: true, bienTheMai: true });
  assert.deepEqual(tuyChonDung(['--du-an', 'mau', '--giu', '30', '--khong-xuong-mau', '--khong-cay-uoc-tinh', '--khong-bien-the-mai']),
    { duAn: 'mau', data: undefined, keep: 30, xuongMau: false, cayUocTinh: false, bienTheMai: false });
  assert.equal(tuyChonDung(['--du-an', 'mau', '--khong-cay-uoc-tinh']).cayUocTinh, false);
  assert.equal(tuyChonDung(['--du-an', 'mau', '--khong-cay-uoc-tinh']).xuongMau, true);
  for (const bad of [['--du-an', 'mau', '--giu', '0'], ['--du-an', 'SAI!'], ['--du-an', 'mau', '--la']]) assert.ok(tuyChonDung(bad).loi, bad.join(' '));
  assert.match(tuyChonDung([]).loi, /--khong-xuong-mau/);
});

test('meta.caoDoGoc = du-an.json ifc.caoDoGoc (trang xem đọc cho trắc dọc); du-an.json không có ifc → không có trường', async () => {
  const root = await project({ mang: {} });
  const p = path.join(root, 'du-an', 'mau', 'du-an.json');
  const r0 = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal((await readJson(path.join(r0.dir, 'meta.json'))).caoDoGoc, undefined);
  await fs.writeFile(p, JSON.stringify({ ...(await readJson(p)), ifc: { caoDoGoc: 2.35 } }));
  const r = await buildProject({ engineBuildings: true, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  assert.equal((await readJson(path.join(r.dir, 'meta.json'))).caoDoGoc, 2.35);
});
