// hinh-cong-ifc.mjs: GLB phần tử cống thô → hàn + giản lược → đặt vào cảnh (gốc = tâm đáy hộp bao `goc`, trục glTF (x, y lên, z) →
// cục bộ (x, −z, y) + goc → cảnh (x Đông, y = cao độ − caoDoGoc, z = −Bắc)).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Document, Logger } from '@gltf-transform/core';
import { addBox, toGlb } from './helpers/make-glb.mjs';
import { docHinhGlb, hanDinh, toiGianHinh, datHinhCong, napHinhCong, TAM_GIAC_MUC_TIEU } from '../server/tiles/hinh-cong-ifc.mjs';

const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true, maxRetries: 5 }))));
const tmpDir = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'hinh-cong-')); TMP.push(d); return d; };

/** Hộp bao [min, max] của mảng toạ độ (3 số một đỉnh). */
const hop = f => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], f[i + k]); hi[k] = Math.max(hi[k], f[i + k]); }
  return { lo, hi };
};
const gan = (a, b, e = 0.05) => a.every((v, i) => Math.abs(v - b[i]) <= e);

/** GLB hộp w×h×d (glTF), tâm đáy tại gốc nhờ dời node (−w/2, 0, −d/2) + dời thêm `lech`. */
function docHop([w, h, d], lech = [0, 0, 0]) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const node = doc.createNode('Phần 1').setMesh(addBox(doc, buf, [w, h, d])).setTranslation([-w / 2 + lech[0], lech[1], -d / 2 + lech[2]]);
  doc.createScene('s').addChild(doc.createNode('thoat-mua/CongNgang_So1').addChild(node));
  return doc;
}

/**
 * GLB "cống hộp" chia lưới dày: hộp w×h×d mỗi mặt lưới n×n ô (6·2·n² tam giác, đỉnh KHÔNG hàn — ba đỉnh riêng mỗi tam giác như GLB
 * thô của xuat_bim.py), tâm đáy tại gốc.
 */
function docHopLuoi([w, h, d], n) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const P = [];
  // mặt: gốc o, hai cạnh u, v (u × v hướng ra ngoài)
  const mat = [
    [[0, 0, 0], [0, 0, d], [w, 0, 0]], [[0, h, 0], [w, 0, 0], [0, 0, d]],
    [[0, 0, 0], [w, 0, 0], [0, h, 0]], [[0, 0, d], [0, h, 0], [w, 0, 0]],
    [[0, 0, 0], [0, h, 0], [0, 0, d]], [[w, 0, 0], [0, 0, d], [0, h, 0]],
  ];
  for (const [o, u, v] of mat) {
    const p = (i, j) => [0, 1, 2].map(k => o[k] + u[k] * i / n + v[k] * j / n - (k === 0 ? w / 2 : k === 2 ? d / 2 : 0));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P.push(...p(i, j), ...p(i + 1, j), ...p(i + 1, j + 1), ...p(i, j), ...p(i + 1, j + 1), ...p(i, j + 1));
  }
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos);
  doc.createScene('s').addChild(doc.createNode('Phần 1').setMesh(doc.createMesh('luoi').addPrimitive(prim)));
  return doc;
}

test('docHinhGlb: nhân ma trận node (cả node cha), gộp primitive, tam giác đủ', async () => {
  const h = await docHinhGlb(await toGlb(docHop([4, 2, 6], [1, 0, 0])));
  assert.equal(h.idx.length / 3, 12);
  const b = hop(h.pos);
  assert.ok(gan(b.lo, [-1, 0, -3], 1e-6) && gan(b.hi, [3, 2, 3], 1e-6), JSON.stringify(b));
});

test('hanDinh: GLB thô ba đỉnh mỗi tam giác → đỉnh dùng chung, không mất tam giác', async () => {
  const h = await docHinhGlb(await toGlb(docHopLuoi([4, 2, 6], 2)));
  assert.equal(h.pos.length / 3, 6 * 2 * 4 * 3);
  const w = hanDinh(h);
  assert.equal(w.idx.length, h.idx.length);
  assert.equal(w.pos.length / 3, 26, '6 mặt lưới 2×2 = 26 đỉnh khác nhau');
});

test('toiGianHinh: lưới dày 4 800 tam giác → ≤ mục tiêu, hộp bao giữ nguyên', async () => {
  const h = await docHinhGlb(await toGlb(docHopLuoi([4, 3.3, 20], 20)));
  assert.equal(h.idx.length / 3, 4800);
  const g = toiGianHinh(h);
  const n = g.idx.length / 3;
  assert.ok(n <= TAM_GIAC_MUC_TIEU && n >= 12, `${n} tam giác`);
  const b0 = hop(h.pos), dung = new Float32Array([...g.idx].flatMap(i => [g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]])), b1 = hop(dung);
  assert.ok(gan(b0.lo, b1.lo, 0.01) && gan(b0.hi, b1.hi, 0.01), JSON.stringify([b0, b1]));
  // ít tam giác sẵn → giữ nguyên số tam giác
  const nho = await docHinhGlb(await toGlb(docHop([4, 2, 6])));
  assert.equal(toiGianHinh(nho).idx.length / 3, 12);
});

test('datHinhCong: tâm đáy = goc; glTF y lên → y cảnh = cao độ − caoDoGoc; glTF +z = Nam (z cảnh = −Bắc)', async () => {
  const goc = [100, 50, -1.5], caoDoGoc = 2.1;
  const t = datHinhCong(await docHinhGlb(await toGlb(docHop([4, 2, 6]))), goc, caoDoGoc);
  assert.equal(t.length / 9, 12);
  const b = hop(t);
  assert.ok(gan(b.lo, [98, -3.6, -53]) && gan(b.hi, [102, -1.6, -47]), JSON.stringify(b));
  assert.ok(Math.abs((b.lo[0] + b.hi[0]) / 2 - goc[0]) <= 0.05 && Math.abs(-(b.lo[2] + b.hi[2]) / 2 - goc[1]) <= 0.05 && Math.abs(b.lo[1] - (goc[2] - caoDoGoc)) <= 0.05, 'tâm đáy = goc');
  // dời glTF +z 1 m → Bắc giảm 1 m (z cảnh tăng 1 m); dời +x 1 m → Đông tăng 1 m
  const b2 = hop(datHinhCong(await docHinhGlb(await toGlb(docHop([4, 2, 6], [1, 0, 1]))), goc, caoDoGoc));
  assert.ok(gan(b2.lo, [99, -3.6, -52]) && gan(b2.hi, [103, -1.6, -46]), JSON.stringify(b2));
});

test('napHinhCong: Map theo GlobalId, neo = tâm hộp bao 2D (Đông, Bắc), tệp thiếu / goc hỏng → loi, bỏ qua', async () => {
  const bimDir = await tmpDir();
  await fs.mkdir(path.join(bimDir, 'phan-tu'));
  await fs.writeFile(path.join(bimDir, 'phan-tu', 'thoat-mua--cong-1.glb'), await toGlb(docHopLuoi([4, 3.3, 20], 20)));
  const { hinh, loi } = await napHinhCong({ bimDir, caoDoGoc: 2.1, phanTu: {
    'ifc:CN': { tep: 'thoat-mua--cong-1.glb', goc: [100, 50, -1.5] },
    'ifc:THIEU': { tep: 'thoat-mua--khong-co.glb', goc: [0, 0, 0] },
    'ifc:SAI': { tep: 'thoat-mua--cong-1.glb', goc: [0, 0] },
    'ifc:LA': { tep: '../x.glb', goc: [0, 0, 0] },
  } });
  assert.deepEqual([...hinh.keys()], ['CN']);
  assert.deepEqual(loi.map(l => l.khoa).sort(), ['ifc:LA', 'ifc:SAI', 'ifc:THIEU']);
  const c = hinh.get('CN');
  assert.ok(c.soTamGiac <= TAM_GIAC_MUC_TIEU && c.soTamGiac === c.tamGiac.length / 9 && c.goc === 4800);
  assert.ok(Math.abs(c.x - 100) < 0.05 && Math.abs(c.y - 50) < 0.05, `${c.x}, ${c.y}`);
  assert.deepEqual((await napHinhCong({ bimDir, phanTu: null })).hinh.size, 0);
});
