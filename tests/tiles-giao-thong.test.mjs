// layer-giao-thong.mjs: đọc ifc/giao-thong-thiet-ke.json → mảnh mặt đường + hè (khoét hào / dải cỏ) → mesh 'Đường thiết kế' + duongTai.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { docGiaoThong, manhThietKe, giaoThongMesh, duongTai, thongKeManh, LO_Y_ROAD } from '../server/tiles/layer-giao-thong.mjs';
import { createStore } from '../server/store.mjs';
import { inputRels } from '../server/tiles/io.mjs';
import { makeProjection } from '../src/geo.js';

const TMP = [];
async function tmpDir() { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'giao-thong-')); TMP.push(d); return d; }
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true }))));

const proj = makeProjection(21, 106);
const ll = (x, y) => proj.toLL(x, y);
const ring = pts => [...pts, pts[0]].map(([x, y, z]) => { const [lo, la] = ll(x, y); return z == null ? [lo, la] : [lo, la, z]; });
const feat = (rings, props = {}) => ({ type: 'Feature', properties: { loai: 'duong', cao_do: null, dien_tich_m2: 0, ...props }, geometry: { type: 'Polygon', coordinates: rings } });
const fc = (...features) => ({ type: 'FeatureCollection', features });
const BIG = [[-1000, -1000], [1000, -1000], [1000, 1000], [-1000, 1000]];
const sq = (x, y, s, z) => [[x, y, z], [x + s, y, z], [x + s, y + s, z], [x, y + s, z]];
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];   // đa giác khoét: [vành ngoài]
const ys = m => { const p = m.geometry.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => p.getY(i)); };
const areaOf = m => {
  const p = m.geometry.getAttribute('position'); let a = 0;
  for (let i = 0; i < p.count; i += 3) a += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i + 0))) / 2;
  return a;
};
const mesh = (f, g0, ringArea = BIG, opt) => giaoThongMesh(manhThietKe(f, proj, g0, opt).manh, ringArea);

test('docGiaoThong: không có file → null; JSON hỏng / thiếu features → lỗi nêu tên tệp', async () => {
  const d = await tmpDir();
  assert.equal(await docGiaoThong(d, 'x'), null);
  await fs.mkdir(path.join(d, 'du-an/x/ifc'), { recursive: true });
  const f = path.join(d, 'du-an/x/ifc/giao-thong-thiet-ke.json');
  await fs.writeFile(f, '{hỏng');
  await assert.rejects(docGiaoThong(d, 'x'), /giao-thong-thiet-ke\.json/);
  await fs.writeFile(f, JSON.stringify({ type: 'FeatureCollection' }));
  await assert.rejects(docGiaoThong(d, 'x'), /giao-thong-thiet-ke\.json/);
  await fs.writeFile(f, JSON.stringify(fc(feat([ring(sq(0, 0, 10, 2.1))]))));
  assert.equal((await docGiaoThong(d, 'x')).features.length, 1);
  // tệp hiện trạng cũ không còn được đọc
  await fs.rm(f);
  await fs.writeFile(path.join(d, 'du-an/x/ifc/giao-thong-hien-trang.json'), JSON.stringify(fc(feat([ring(sq(0, 0, 10, 2.1))]))));
  assert.equal(await docGiaoThong(d, 'x'), null);
});

test('cao độ: y = z − caoDoGoc + LO_Y_ROAD, hè cao hơn đường 2 mm; thiếu z → mặt đất; caoDoGoc thiếu → không NaN', () => {
  const m = mesh(fc(feat([ring(sq(0, 0, 10, 4.1))])), 2.1);
  assert.equal(m.name, 'Đường thiết kế');
  assert.equal(m.material.name, 'duong-ht');
  assert.equal(m.geometry.getAttribute('position').count, 6);
  for (const y of ys(m)) assert.ok(Math.abs(y - (2.0 + LO_Y_ROAD)) < 1e-4, `y ${y}`);
  const h = mesh(fc(feat([ring(sq(0, 0, 10, 4.1))], { loai: 'he' })), 2.1);
  for (const y of ys(h)) assert.ok(Math.abs(y - (2.0 + LO_Y_ROAD + 0.002)) < 1e-4, `y hè ${y}`);
  const m2 = mesh(fc(feat([ring(sq(0, 0, 10, undefined)).map(c => c.slice(0, 2))])), 2.1);
  for (const y of ys(m2)) assert.ok(Math.abs(y - LO_Y_ROAD) < 1e-4);
  const m3 = mesh(fc(feat([ring(sq(0, 0, 10, 2.1))])), undefined);
  for (const y of ys(m3)) assert.ok(Number.isFinite(y) && Math.abs(y - (2.1 + LO_Y_ROAD)) < 1e-4);
  // manh.y của từng mảnh: hè − đường = 0,002 (cùng z)
  const { manh } = manhThietKe(fc(feat([ring(sq(0, 0, 10, 4.1))]), feat([ring(sq(20, 0, 10, 4.1))], { loai: 'he' })), proj, 2.1);
  assert.deepEqual(manh.map(x => x.loai), ['duong', 'he']);
  assert.ok(Math.abs(manh[1].y - manh[0].y - 0.002) < 1e-9);
});

test('màu theo loai: đường #7d7f82, hè #cfccc4', () => {
  const col = m => { const c = m.geometry.getAttribute('color'); return [c.getX(0), c.getY(0), c.getZ(0)].map(v => Math.round(v * 255)); };
  const a = col(mesh(fc(feat([ring(sq(0, 0, 10, 2))])), 0)), b = col(mesh(fc(feat([ring(sq(0, 0, 10, 2))], { loai: 'he' })), 0));
  assert.notDeepEqual(a, b);
  assert.ok(b[0] > a[0] + 40, 'hè sáng hơn đường');
});

test('polygon có lỗ: diện tích = ngoài − lỗ', () => {
  const m = mesh(fc(feat([ring(sq(0, 0, 10, 2)), ring(sq(4, 4, 2, 2))])), 0);
  assert.ok(Math.abs(areaOf(m) - 96) < 0.05, `diện tích ${areaOf(m)}`);
});

test('mảnh vắt qua areaRing bị cắt: không đỉnh nào ngoài', () => {
  const area = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const m = mesh(fc(feat([ring(sq(10, 5, 30, 2))])), 0, area);
  const p = m.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) assert.ok(p.getX(i) <= 20 && -p.getZ(i) <= 20 && p.getX(i) >= 0 && -p.getZ(i) >= 0, `đỉnh ${i}: ${p.getX(i)}, ${-p.getZ(i)}`);
  assert.ok(Math.abs(areaOf(m) - 150) < 0.5, `diện tích ${areaOf(m)}`);
});

test('rỗng / mảnh hỏng: bỏ mảnh hỏng, không ném; không còn mảnh → null', () => {
  assert.equal(giaoThongMesh(manhThietKe(fc(), proj, 0).manh, BIG), null);
  assert.equal(giaoThongMesh([], BIG), null);
  const hong = { type: 'Feature', properties: { loai: 'duong' }, geometry: { type: 'Polygon', coordinates: [[[106, 21], [106, 21]]] } };
  const m = mesh(fc(hong, feat([ring(sq(0, 0, 10, 2))])), 0);
  assert.ok(areaOf(m) > 99);
});

test('khoét: mảnh 20×20, khoét x 5–15 → còn 200 m²; duongTai trong dải khoét false, ngoài true', () => {
  const r = manhThietKe(fc(feat([ring(sq(0, 0, 20, 2))])), proj, 0, { khoet: [[rect(5, -5, 15, 25)]] });
  const m = giaoThongMesh(r.manh, BIG);
  assert.ok(Math.abs(areaOf(m) - 200) < 0.5, `diện tích ${areaOf(m)}`);
  assert.ok(Math.abs(r.stats.dienTichKhoet - 200) < 0.5, `khoét ${r.stats.dienTichKhoet}`);
  assert.equal(r.stats.khoetLoi, 0);
  const tai = duongTai(r.manh);
  assert.equal(tai(10, 10), false);
  assert.equal(tai(2, 10), true);
  assert.equal(tai(18, 10), true);
  assert.equal(tai(50, 50), false);
});

test('khoét có chừa (ngã giao): hai đa giác chừa dải y 8–12 → duongTai(10,10) true, diện tích 240', () => {
  const r = manhThietKe(fc(feat([ring(sq(0, 0, 20, 2))])), proj, 0, { khoet: [[rect(5, -5, 15, 8)], [rect(5, 12, 15, 25)]] });
  assert.ok(Math.abs(areaOf(giaoThongMesh(r.manh, BIG)) - 240) < 0.5);
  const tai = duongTai(r.manh);
  assert.equal(tai(10, 10), true);
  assert.equal(tai(10, 4), false);
  assert.equal(tai(10, 16), false);
});

test('khoét toàn mảnh → mảnh bị bỏ; khoét có lỗ (đảo) → đảo vẫn còn mặt đường', () => {
  const r = manhThietKe(fc(feat([ring(sq(0, 0, 20, 2))])), proj, 0, { khoet: [[rect(-5, -5, 25, 25)]] });
  assert.equal(r.manh.length, 0);
  assert.equal(giaoThongMesh(r.manh, BIG), null);
  const d = manhThietKe(fc(feat([ring(sq(0, 0, 20, 2))])), proj, 0, { khoet: [[rect(-5, -5, 25, 25), rect(8, 8, 12, 12)]] });
  assert.ok(Math.abs(areaOf(giaoThongMesh(d.manh, BIG)) - 16) < 0.5);
  assert.equal(duongTai(d.manh)(10, 10), true);
});

test('khoetLoi: đa giác khoét hỏng không ném, mảnh giữ nguyên; safeOp trả nguyên đầu vào → đếm lỗi', () => {
  const f = fc(feat([ring(sq(0, 0, 20, 2))]));
  const r = manhThietKe(f, proj, 0, { khoet: [[[[5, 5], [15, 15]]], [[[NaN, 1], [2, NaN], [3, 3]]]] });
  assert.equal(r.manh.length, 1);
  assert.ok(Number.isFinite(r.stats.khoetLoi) && r.stats.khoetLoi >= 0);
  assert.ok(Math.abs(areaOf(giaoThongMesh(r.manh, BIG)) - 400) < 0.5);
  // stub safeOp hỏng (trả nguyên đầu vào) trong khi bbox giao nhau và đa giác có diện tích
  const loi = manhThietKe(f, proj, 0, { khoet: [[rect(5, 5, 15, 15)]], op: (_op, a) => a });
  assert.equal(loi.stats.khoetLoi, 1);
  assert.equal(loi.manh.length, 1);
  // bbox không giao → không gọi safeOp
  let goi = 0;
  const xa = manhThietKe(f, proj, 0, { khoet: [[rect(100, 100, 110, 110)]], op: (_op, a) => { goi++; return a; } });
  assert.equal(goi, 0);
  assert.equal(xa.stats.khoetLoi, 0);
});

test('hè không bị duongTai nhận; hè không bị khoét theo cách khác đường (cùng khoét)', () => {
  const r = manhThietKe(fc(feat([ring(sq(0, 0, 10, 2))], { loai: 'he' })), proj, 0);
  assert.equal(r.manh[0].loai, 'he');
  assert.equal(duongTai(r.manh)(5, 5), false);
  const c = manhThietKe(fc(feat([ring(sq(0, 0, 10, 2))], { loai: 'he' }), feat([ring(sq(20, 0, 10, 2))])), proj, 0);
  assert.equal(duongTai(c.manh)(25, 5), true);
  assert.equal(duongTai(c.manh)(5, 5), false);
});

test('duongTai: lỗ của mảnh không tính; thống kê diện tích theo loại', () => {
  const r = manhThietKe(fc(feat([ring(sq(0, 0, 10, 2)), ring(sq(4, 4, 2, 2))]), feat([ring(sq(20, 0, 10, 2))], { loai: 'he' })), proj, 0);
  const tai = duongTai(r.manh);
  assert.equal(tai(5, 5), false);
  assert.equal(tai(1, 1), true);
  const tk = thongKeManh(r.manh);
  assert.equal(tk.manh, 2);
  assert.ok(Math.abs(tk.dienTich.duong - 96) < 0.05 && Math.abs(tk.dienTich.he - 100) < 0.05, JSON.stringify(tk));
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

test('inputRels có file thiết kế, không còn file hiện trạng', () => {
  const r = inputRels('songkhoai');
  assert.ok(r.includes('du-an/songkhoai/ifc/giao-thong-thiet-ke.json'));
  assert.ok(!r.includes('du-an/songkhoai/ifc/giao-thong-hien-trang.json'));
});

// ---- kênh giữa hai đường một chiều (spec 7.9 điểm 4b): lô Songsuoi nằm ≥ 50 % dưới mặt đường IFC chưa khoét ----
import { kenhGiuaDuong, TI_LE_KENH_GIUA, RONG_HAO_CXCD } from '../server/tiles/layer-giao-thong.mjs';

const loKenh = (ma, x0, y0, x1, y1, phanLop = 'DAT_KHAC_Songsuoi_HT') => ({
  id: 'lo-' + ma, ma, chiTieu: { phanLop },
  geom: { type: 'Polygon', coordinates: [ring(rect(x0, y0, x1, y1))] },
});
const duongTho = () => duongTai(manhThietKe(fc(feat([ring(sq(0, 0, 200, 2))])), proj, 2).manh);   // mảnh đường x 0–200, y 0–200

test('kenhGiuaDuong: lô kênh 10×100 m trọn trong mảnh đường → có; rings là các phần [vành ngoài, lỗ…]', () => {
  assert.equal(TI_LE_KENH_GIUA, 0.5);
  const r = kenhGiuaDuong([loKenh('K-1', 50, 20, 60, 120)], proj, duongTho());
  assert.deepEqual(r.map(k => k.ma), ['K-1']);
  assert.equal(r[0].rings.length, 1);
  assert.ok(r[0].rings[0][0].length >= 4);
});

test('kenhGiuaDuong: lô kênh nửa trong nửa ngoài (40 %) → không; 60 % → có; tiLe tuỳ chỉnh', () => {
  // x 0–200: lô x 190–215 có 10/25 = 40 % trong
  assert.deepEqual(kenhGiuaDuong([loKenh('K-2', 190, 20, 215, 120)], proj, duongTho()), []);
  assert.equal(kenhGiuaDuong([loKenh('K-3', 185, 20, 210, 120)], proj, duongTho()).length, 1);   // 60 %
  assert.equal(kenhGiuaDuong([loKenh('K-2', 190, 20, 215, 120)], proj, duongTho(), { tiLe: 0.3 }).length, 1);
});

test('kenhGiuaDuong: lô không phải Songsuoi (hồ, đất khác) dưới đường → không; lô thiếu phanLop / geom không ném', () => {
  const r = kenhGiuaDuong([
    loKenh('H-1', 50, 20, 60, 120, 'DAT_KHAC_Honuoc_HT'), loKenh('CN-1', 50, 20, 60, 120, 'DAT_SX_Congnghiep_HT'),
    { id: 'x', ma: 'X', chiTieu: {}, geom: null }, { id: 'y', ma: 'Y' },
  ], proj, duongTho());
  assert.deepEqual(r, []);
});

test('kenhGiuaDuong: tất định, lô hẹp (< bước lấy mẫu) vẫn đo được qua điểm trong lô', () => {
  const a = kenhGiuaDuong([loKenh('K-4', 50, 20, 51, 120)], proj, duongTho());
  assert.equal(a.length, 1);
  assert.deepEqual(kenhGiuaDuong([loKenh('K-4', 50, 20, 51, 120)], proj, duongTho()), a);
});

test('kenhGiuaDuong: lô cây xanh chuyên dụng rộng ≥ 20 m dưới đường → nhận (loai cxcd); hẹp / chỉ 30 % dưới đường → không (spec 7.9 điểm 4b)', () => {
  const CX = 'DAT_Cayxanhchuyendung_HT';
  assert.equal(RONG_HAO_CXCD, 20);
  const r = kenhGiuaDuong([
    loKenh('CX-RONG', 50, 0, 75, 200, CX), loKenh('CX-HEP', 100, 0, 104, 200, CX), loKenh('CX-30', 192.5, 0, 217.5, 200, CX),
    loKenh('K-1', 120, 20, 130, 120),
  ], proj, duongTho());
  assert.deepEqual(r.map(k => [k.ma, k.loai]), [['CX-RONG', 'cxcd'], ['K-1', 'kenh']]);
  assert.ok(r[0].rings[0][0].length >= 4);
});

test('kenhGiuaDuong: bề rộng lô cxcd ước tính 4A/P (10×150 → 18,75 → không; 11×150 → 20,5 → có)', () => {
  const CX = 'DAT_Cayxanhchuyendung_HT';
  assert.equal(kenhGiuaDuong([loKenh('CX-19', 50, 0, 60, 150, CX)], proj, duongTho()).length, 0);
  assert.equal(kenhGiuaDuong([loKenh('CX-21', 50, 0, 61, 150, CX)], proj, duongTho()).length, 1);
});

test('kenhGiuaDuong: bề rộng lô cxcd đo theo vành ngoài — lô có lỗ (kênh lọt trong) vẫn rộng', () => {
  const CX = 'DAT_Cayxanhchuyendung_HT';
  const lo = loKenh('CX-LO', 50, 0, 75, 200, CX);
  lo.geom.coordinates.push(ring(rect(55, 20, 70, 180)).reverse());   // lỗ 15×160
  assert.deepEqual(kenhGiuaDuong([lo], proj, duongTho()).map(k => k.ma), ['CX-LO']);
});
