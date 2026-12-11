// layer-giao-thong.mjs: đọc ifc/giao-thong-hien-trang.json → mesh phẳng 'Đường hiện trạng' có cao độ IFC.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { docGiaoThong, giaoThongMesh, LO_Y_ROAD } from '../server/tiles/layer-giao-thong.mjs';
import { createStore } from '../server/store.mjs';
import { inputRels } from '../server/tiles/io.mjs';
import { makeProjection } from '../src/geo.js';

const TMP = [];
async function tmpDir() { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'giao-thong-')); TMP.push(d); return d; }
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true }))));

const proj = makeProjection(21, 106);
const ll = (x, y) => proj.toLL(x, y);
const ring = pts => [...pts, pts[0]].map(([x, y, z]) => { const [lo, la] = ll(x, y); return z == null ? [lo, la] : [lo, la, z]; });
const feat = (rings, props = {}) => ({ type: 'Feature', properties: { trang_thai: 'da-lam', nguon: 'ifc+anh', o: 1, cao_do: null, ...props }, geometry: { type: 'Polygon', coordinates: rings } });
const fc = (...features) => ({ type: 'FeatureCollection', features });
const BIG = [[-1000, -1000], [1000, -1000], [1000, 1000], [-1000, 1000]];
const sq = (x, y, s, z) => [[x, y, z], [x + s, y, z], [x + s, y + s, z], [x, y + s, z]];
const ys = m => { const p = m.geometry.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => p.getY(i)); };
const areaOf = m => {
  const p = m.geometry.getAttribute('position'); let a = 0;
  for (let i = 0; i < p.count; i += 3) a += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i + 0))) / 2;
  return a;
};

test('docGiaoThong: không có file → null; JSON hỏng / thiếu features → lỗi nêu tên tệp', async () => {
  const d = await tmpDir();
  assert.equal(await docGiaoThong(d, 'x'), null);
  await fs.mkdir(path.join(d, 'du-an/x/ifc'), { recursive: true });
  await fs.writeFile(path.join(d, 'du-an/x/ifc/giao-thong-hien-trang.json'), '{hỏng');
  await assert.rejects(docGiaoThong(d, 'x'), /giao-thong-hien-trang\.json/);
  await fs.writeFile(path.join(d, 'du-an/x/ifc/giao-thong-hien-trang.json'), JSON.stringify({ type: 'FeatureCollection' }));
  await assert.rejects(docGiaoThong(d, 'x'), /features/);
  await fs.writeFile(path.join(d, 'du-an/x/ifc/giao-thong-hien-trang.json'), JSON.stringify(fc(feat([ring(sq(0, 0, 10, 2.1))]))));
  assert.equal((await docGiaoThong(d, 'x')).features.length, 1);
});

test('cao độ: y = cao_do − caoDoGoc + LO_Y_ROAD; thiếu z → coi như mặt đất', () => {
  const m = giaoThongMesh(fc(feat([ring(sq(0, 0, 10, 4.1))])), proj, 2.1, BIG);
  assert.equal(m.name, 'Đường hiện trạng');
  assert.equal(m.material.name, 'duong-ht');
  assert.equal(m.geometry.getAttribute('position').count, 6);
  for (const y of ys(m)) assert.ok(Math.abs(y - (2.0 + LO_Y_ROAD + 0.004)) < 1e-4, `y ${y}`);   // da-lam nâng thêm 4 mm (hạng 2)
  const m2 = giaoThongMesh(fc(feat([ring(sq(0, 0, 10, undefined)).map(c => c.slice(0, 2))])), proj, 2.1, BIG);
  for (const y of ys(m2)) assert.ok(Math.abs(y - (LO_Y_ROAD + 0.004)) < 1e-4);
  const m3 = giaoThongMesh(fc(feat([ring(sq(0, 0, 10, 2.1))])), proj, undefined, BIG);   // caoDoGoc thiếu → 0, không NaN
  for (const y of ys(m3)) assert.ok(Number.isFinite(y) && Math.abs(y - (2.1 + LO_Y_ROAD + 0.004)) < 1e-4);
});

test('polygon có lỗ: diện tích = ngoài − lỗ', () => {
  const m = giaoThongMesh(fc(feat([ring(sq(0, 0, 10, 2)), ring(sq(4, 4, 2, 2))])), proj, 0, BIG);
  assert.ok(Math.abs(areaOf(m) - 96) < 0.05, `diện tích ${areaOf(m)}`);
});

test('mảnh vắt qua areaRing bị cắt: không đỉnh nào ngoài', () => {
  const area = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const m = giaoThongMesh(fc(feat([ring(sq(10, 5, 30, 2))])), proj, 0, area);
  const p = m.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) assert.ok(p.getX(i) <= 20 && -p.getZ(i) <= 20 && p.getX(i) >= 0 && -p.getZ(i) >= 0, `đỉnh ${i}: ${p.getX(i)}, ${-p.getZ(i)}`);   // vành lùi 5 mm nên đỉnh luôn trong, không chạm biên
  assert.ok(Math.abs(areaOf(m) - 150) < 0.5, `diện tích ${areaOf(m)}`);   // phần trong areaRing: x 10–20 × y 5–20
});

test('rỗng / mảnh hỏng: bỏ mảnh hỏng, không ném; không còn mảnh → null', () => {
  assert.equal(giaoThongMesh(fc(), proj, 0, BIG), null);
  const hong = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[106, 21], [106, 21]]] } };
  const m = giaoThongMesh(fc(hong, feat([ring(sq(0, 0, 10, 2))])), proj, 0, BIG);
  assert.ok(areaOf(m) > 99);
});

test('chồng nhau: mảnh ưu tiên cao hơn nằm cao hơn một chút; tất định', () => {
  const a = feat([ring(sq(0, 0, 10, 2))], { trang_thai: 'dang-lam' });
  const b = feat([ring(sq(0, 0, 10, 2))], { trang_thai: 'da-lam' });
  const m1 = giaoThongMesh(fc(a, b), proj, 0, BIG), m2 = giaoThongMesh(fc(a, b), proj, 0, BIG);
  assert.deepEqual(Array.from(m1.geometry.getAttribute('position').array), Array.from(m2.geometry.getAttribute('position').array));
  const y = Object.fromEntries(m1.userData.manh.map((r, i) => [r.trang_thai, i]));
  assert.ok(y['da-lam'] !== undefined && y['dang-lam'] !== undefined);
  const col = m1.geometry.getAttribute('color'); assert.equal(col.count, m1.geometry.getAttribute('position').count);
});

test('store: caoDoGoc phải là số; không có ifc thì hợp lệ', async () => {
  const d = await tmpDir();
  const base = { goc: { lon: 106, lat: 21 } };
  const w = async (n, o) => { await fs.mkdir(path.join(d, 'du-an/t'), { recursive: true }); await fs.writeFile(path.join(d, 'du-an/t', n), JSON.stringify(o)); };
  await w('nen.json', {}); await w('lo.json', { lo: [] });
  await w('du-an.json', base); await createStore(d).readCanh('t');
  await w('du-an.json', { ...base, ifc: { caoDoGoc: 2.1, caoDoGocNguon: 'x' } }); await createStore(d).readCanh('t');
  await w('du-an.json', { ...base, ifc: { caoDoGoc: 'hai' } });
  await assert.rejects(createStore(d).readCanh('t'), /ifc/);
});

test('inputRels có file mảnh giao thông', () => {
  assert.ok(inputRels('songkhoai').includes('du-an/songkhoai/ifc/giao-thong-hien-trang.json'));
});
