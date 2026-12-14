// Hào nước: đầu mút luôn bo nửa tròn (src/saban/hao-bo-cong.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boCongHao, vienThuocKenh, noiKenhLienTiep, ghepTim } from '../src/saban/hao-bo-cong.js';
import { ringArea, pointInPolygon } from '../src/geo.js';

const rect = (x0, y0, x1, y1) => ({ rings: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] });
const TUYEN = [{ pts: [[0, 0], [200, 0]], lech: [-26, 26] }];
const inAny = (ps, x, y) => ps.some(p => pointInPolygon(x, y, p.rings));

test('boCongHao: chữ nhật thẳng → viên thuốc, góc bị bo, diện tích đúng', () => {
  const r = boCongHao([rect(20, -26, 180, 26)], TUYEN);
  assert.equal(r.boCong, 1);
  assert.equal(r.giuNguyen, 0);
  assert.equal(r.pieces.length, 1);
  for (const [x, y] of r.pieces[0].rings[0]) assert.ok(x >= 20 - 1e-6 && x <= 180 + 1e-6 && y >= -26 - 1e-6 && y <= 26 + 1e-6, `đỉnh ngoài hộp (${x}, ${y})`);
  assert.ok(!inAny(r.pieces, 21, 25), 'góc bị bo');
  assert.ok(!inAny(r.pieces, 179, -25), 'góc bị bo');
  for (const [x, y] of [[100, 0], [22, 0], [178, 0]]) assert.ok(inAny(r.pieces, x, y), `(${x}, ${y}) trong`);
  const want = 160 * 52 - (4 - Math.PI) * 26 * 26;
  assert.ok(Math.abs(ringArea(r.pieces[0].rings[0]) - want) / want < 0.01, `diện tích ${ringArea(r.pieces[0].rings[0])} vs ${want}`);
  assert.ok(ringArea(r.pieces[0].rings[0]) > 0, 'CCW');
  assert.equal(r.pieces[0].rings.length, 1);
});

test('boCongHao: mảnh cắt xiên → vẫn viên thuốc trong khoảng trạm của mảnh; bỏ lỗ', () => {
  const xien = { rings: [[[20, -26], [180, -26], [180, 26], [60, 26]], [[100, -5], [110, -5], [110, 5]]] };
  const r = boCongHao([xien], TUYEN);
  assert.equal(r.boCong, 1);
  assert.equal(r.pieces[0].rings.length, 1);
  for (const [x] of r.pieces[0].rings[0]) assert.ok(x >= 20 - 1e-6 && x <= 180 + 1e-6);
  assert.ok(inAny(r.pieces, 100, 0) && inAny(r.pieces, 22, 0) && inAny(r.pieces, 178, 0));
  assert.ok(!inAny(r.pieces, 21, 25), 'đầu trái bo tròn dù mảnh gốc cắt xiên');
});

test('boCongHao: mảnh ngắn (≤ 2r + 0,5) giữ nguyên', () => {
  const m = rect(100, -26, 140, 26);
  const r = boCongHao([m], TUYEN);
  assert.equal(r.giuNguyen, 1);
  assert.equal(r.boCong, 0);
  assert.equal(r.pieces[0], m);
});

test('boCongHao: mảnh xa mọi tuyến giữ nguyên; không tuyến → giữ nguyên', () => {
  const xa = rect(20, 100, 180, 152);
  const r = boCongHao([xa], TUYEN);
  assert.equal(r.giuNguyen, 1);
  assert.equal(r.pieces[0], xa);
  assert.equal(boCongHao([xa], []).giuNguyen, 1);
  assert.equal(boCongHao([], TUYEN).pieces.length, 0);
});

test('boCongHao: tuyến gấp khúc → một vành hợp lệ phủ tim giữa', () => {
  const tuyen = [{ pts: [[0, 0], [100, 0], [200, 100]], lech: [-10, 10] }];
  const mang = { rings: [[[-5, -10], [100, -10], [205, 90], [195, 110], [100, 10], [-5, 10]]] };
  const r = boCongHao([mang], tuyen);
  assert.equal(r.boCong, 1);
  assert.ok(ringArea(r.pieces[0].rings[0]) > 0);
  for (const [x, y] of [[15, 0], [50, 0], [100, 0], [130, 30], [170, 70], [190, 90]]) assert.ok(inAny(r.pieces, x, y), `(${x}, ${y}) trong`);
});

test('boCongHao: tất định, không ném với dữ liệu hỏng', () => {
  const a = boCongHao([rect(20, -26, 180, 26)], TUYEN), b = boCongHao([rect(20, -26, 180, 26)], TUYEN);
  assert.deepEqual(a, b);
  assert.doesNotThrow(() => boCongHao([{ rings: [] }, { rings: [[[NaN, NaN], [1, 1], [2, 2]]] }, null], [{ pts: [[0, 0]], lech: [1, 2] }, { pts: [[0, 0], [1, 0]], lech: [NaN, 1] }, null]));
});

test('boCongHao: tranh (hộp cấm) — đầu viên thuốc lùi cho khỏi hộp, vẫn tròn (không bị cắt vuông)', () => {
  const r = boCongHao([rect(20, -26, 180, 26)], TUYEN, { tranh: [[0, -100, 40, 100]] });
  assert.equal(r.boCong, 1);
  for (const [x] of r.pieces[0].rings[0]) assert.ok(x >= 40 - 1e-6, `đỉnh x=${x} nằm trong hộp cấm`);
  assert.ok(!inAny(r.pieces, 41, 25), 'đầu vẫn tròn');
  assert.ok(inAny(r.pieces, 66.5, 25), 'thân hào đủ rộng');
  // không tranh: đầu tràn vào hộp
  assert.ok(boCongHao([rect(20, -26, 180, 26)], TUYEN).pieces[0].rings[0].some(([x]) => x < 40 - 1e-6));
});

// ---- kênh giữa đường: vienThuocKenh ----
test('vienThuocKenh: lô chữ nhật 10×120 m, tim vượt hai đầu → viên thuốc trong lô, góc bo, diện tích đúng', () => {
  const lo = [[[[0, -5], [120, -5], [120, 5], [0, 5], [0, -5]]]];
  const v = vienThuocKenh(lo, [[[-50, 0], [200, 0]]]);
  assert.ok(v && v.length === 1);
  for (const [x, y] of v[0]) assert.ok(x >= -1e-6 && x <= 120 + 1e-6 && y >= -5 - 1e-6 && y <= 5 + 1e-6, `đỉnh ngoài lô (${x}, ${y})`);
  const ps = [{ rings: v }];
  assert.ok(!inAny(ps, 1, 4), 'góc bo');
  assert.ok(!inAny(ps, 119, -4), 'góc bo');
  for (const [x, y] of [[60, 0], [6, 0], [114, 0]]) assert.ok(inAny(ps, x, y), `(${x}, ${y}) trong`);
  const want = 110 * 10 + Math.PI * 25;
  assert.ok(Math.abs(Math.abs(ringArea(v[0])) - want) / want < 0.02, `diện tích ${ringArea(v[0])} vs ${want}`);
  assert.notDeepEqual(v[0][0], v[0][v[0].length - 1], 'vành không đóng');
});

test('vienThuocKenh: lô cong (cung R 300 m, rộng 10 m) với tim cùng tâm → hợp lệ; giữa cung trong', () => {
  const R = 300, a0 = 0, a1 = 0.4, n = 40;
  const ngoai = [], trong = [], tim = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; ngoai.push([(R + 5) * Math.cos(a), (R + 5) * Math.sin(a)]); trong.push([(R - 5) * Math.cos(a), (R - 5) * Math.sin(a)]); }
  for (let i = -5; i <= n + 5; i++) { const a = a0 + (a1 - a0) * i / n; tim.push([R * Math.cos(a), R * Math.sin(a)]); }
  const lo = [[[...ngoai, ...trong.reverse()]]];
  const v = vienThuocKenh(lo, [tim]);
  assert.ok(v && v.length >= 1);
  const am = (a1 + a0) / 2;
  assert.ok(inAny([{ rings: v }], R * Math.cos(am), R * Math.sin(am)), 'giữa cung trong');
  assert.ok(Math.abs(ringArea(v[0])) > 0);
  for (const [x, y] of v[0]) assert.ok(Number.isFinite(x) && Number.isFinite(y));
});

test('vienThuocKenh: không tim trong 60 m / lô ngắn hơn bề rộng / dữ liệu hỏng → null', () => {
  const lo = [[[[0, -5], [120, -5], [120, 5], [0, 5], [0, -5]]]];
  assert.equal(vienThuocKenh(lo, [[[-50, 100], [200, 100]]]), null);
  assert.equal(vienThuocKenh(lo, []), null);
  assert.equal(vienThuocKenh([], [[[0, 0], [10, 0]]]), null);
  assert.equal(vienThuocKenh(null, null), null);
});

// ---- viên thuốc dựng trên tim đã ghép (spec 7.9 điểm 4e): lô trải qua hai tim nối đuôi nhau ----
test('vienThuocKenh: lô 14×400 m trải qua hai tim nối đuôi — tim đã ghép → viên thuốc phủ cả hai nửa, đầu tròn', () => {
  const lo = [[[[-7, 0], [7, 0], [7, 400], [-7, 400], [-7, 0]]]];
  const tim = [[[0, -100], [0, 200]], [[0, 200], [0, 500]]];
  const v = vienThuocKenh(lo, ghepTim(tim, []));
  assert.ok(v && v.length === 1);
  const ps = [{ rings: v }];
  for (const [x, y] of [[0, 50], [0, 350], [0, 200], [6, 199], [6, 201]]) assert.ok(inAny(ps, x, y), `(${x}, ${y}) trong`);
  assert.ok(!inAny(ps, 6.5, 1), 'đầu nam tròn');
  assert.ok(!inAny(ps, 6.5, 399), 'đầu bắc tròn');
  const want = 386 * 14 + Math.PI * 49;
  assert.ok(Math.abs(Math.abs(ringArea(v[0])) - want) / want < 0.03, `diện tích ${ringArea(v[0])} vs ${want}`);
});

test('vienThuocKenh: tim thô chưa ghép → chỉ phủ phần theo tim gần trọng tâm (vì vậy caller phải ghepTim trước)', () => {
  const lo = [[[[-7, 0], [7, 0], [7, 400], [-7, 400], [-7, 0]]]];
  const tim = [[[0, -100], [0, 190]], [[0, 190], [0, 500]]]; // trọng tâm (0, 200) gần tim thứ hai hơn → chỉ phần y ≥ 190 − r
  const v = vienThuocKenh(lo, tim);
  assert.ok(v && v.length === 1);
  const ps = [{ rings: v }];
  assert.ok(inAny(ps, 0, 350), 'nửa bắc có');
  assert.ok(!inAny(ps, 0, 50), 'nửa nam bị bỏ khi không ghép');
});

// ---- nối viên thuốc liên tiếp trên cùng một đường nhánh: noiKenhLienTiep (spec 7.9 điểm 4e) ----
const TIM_K = [[[-50, 0], [400, 0]]];
/** Mục kenhGiua giả: viên thuốc rộng 2r dọc trục x, từ x0 tới x1, tâm lệch y = yc. */
function kenhVien(ma, x0, x1, yc = 0, r = 10, loai = 'kenh') {
  const rg = boCongHao([rect(x0, yc - r, x1, yc + r)], [{ pts: [[x0 - 30, yc], [x1 + 30, yc]], lech: [-r, r] }]);
  const vien = rg.pieces[0].rings[0];
  return { ma, loai, rings: [[[[x0, yc - r], [x1, yc - r], [x1, yc + r], [x0, yc + r]]]], vien: [vien] };
}
const vongTron = (cx, cy, r, n = 24) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)]);

test('noiKenhLienTiep: hai viên thuốc cùng tim cách 40 m, không ngã giao → một viên liên tục, đầu ngoài vẫn tròn', () => {
  const a = kenhVien('K-A', 0, 100), b = kenhVien('CXCD-B', 140, 300);
  const out = noiKenhLienTiep([a, b], TIM_K, []);
  assert.equal(out.length, 1);
  assert.equal(out[0].ma, 'K-A+CXCD-B');
  assert.equal(out[0].loai, 'noi');
  assert.equal(out[0].soKhe, 1);
  const ps = [{ rings: out[0].vien }];
  for (const [x, y] of [[120, 0], [100, 9], [140, 9], [50, 0], [250, 0]]) assert.ok(inAny(ps, x, y), `(${x}, ${y}) trong`);
  assert.ok(!inAny(ps, 1, 9), 'đầu trái tròn');
  assert.ok(!inAny(ps, 299, -9), 'đầu phải tròn');
  assert.ok(!inAny(ps, 120, 12), 'không phình ra ngoài bề rộng');
  assert.ok(ringArea(out[0].vien[0]) > 0, 'CCW');
  assert.ok(out[0].rings.some(p => pointInPolygon(120, 0, p)), 'rings gồm cả khe');
});

test('noiKenhLienTiep: bề rộng khác nhau → khe thu dần, không rộng hơn viên rộng', () => {
  const out = noiKenhLienTiep([kenhVien('A', 0, 100, 0, 10), kenhVien('B', 140, 300, 0, 6)], TIM_K, []);
  assert.equal(out.length, 1);
  const ps = [{ rings: out[0].vien }];
  assert.ok(inAny(ps, 120, 0));
  assert.ok(!inAny(ps, 120, 9), 'giữa khe hẹp hơn đầu rộng');
  assert.ok(!inAny(ps, 200, 8), 'viên hẹp giữ nguyên');
});

test('noiKenhLienTiep: có mặt ngã giao trong khe → không nối (xe qua được ở ngã giao)', () => {
  const a = kenhVien('K-A', 0, 100), b = kenhVien('K-B', 140, 300);
  for (const dang of [[{ ring: vongTron(120, 0, 20) }], [{ rings: [vongTron(120, 0, 20)] }], [vongTron(120, 0, 20)]]) {
    const out = noiKenhLienTiep([a, b], TIM_K, dang);
    assert.equal(out.length, 2);
    assert.deepEqual(out.map(k => k.ma), ['K-A', 'K-B']);
  }
  // ngã giao xa khe → vẫn nối
  assert.equal(noiKenhLienTiep([a, b], TIM_K, [{ ring: vongTron(120, 80, 20) }]).length, 1);
});

test('noiKenhLienTiep: khe ≥ 120 m / lệch ngang 10 m → không nối; đầu vào hỏng không ném', () => {
  assert.equal(noiKenhLienTiep([kenhVien('A', 0, 100), kenhVien('B', 250, 400)], TIM_K, []).length, 2);
  assert.equal(noiKenhLienTiep([kenhVien('A', 0, 100), kenhVien('B', 140, 300, 10)], [[[-50, 0], [400, 0]], [[-50, 10], [400, 10]]], []).length, 2);
  const x = { ma: 'X', loai: 'kenh', rings: [], vien: null };
  assert.deepEqual(noiKenhLienTiep([x, x], TIM_K, []), [x, x]);
  assert.deepEqual(noiKenhLienTiep(null, null, null), []);
});

test('noiKenhLienTiep: chuỗi ba viên → một viên; mục khác đường giữ nguyên thứ tự; tất định', () => {
  const k = [kenhVien('C', 200, 300), kenhVien('Z', 0, 100, 60), kenhVien('A', 0, 100), kenhVien('B', 130, 170)];
  const tim = [[[-50, 0], [400, 0]], [[-50, 60], [400, 60]]];
  const out = noiKenhLienTiep(k, tim, []);
  assert.deepEqual(out.map(o => o.ma), ['A+B+C', 'Z'], 'nối thay tại chỗ mục đầu (C, chỉ số 0)');
  assert.equal(out.find(o => o.loai === 'noi').soKhe, 2);
  assert.deepEqual(noiKenhLienTiep(k, tim, []), out);
});

// ---- ghép tim quy hoạch nối đuôi nhau (spec 7.9 điểm 4e) ----
const TIM_DUOI = [[[0, 0], [100, 0]], [[101, 0], [250, 0]]];

test('noiKenhLienTiep: hai tim nối đuôi (cách 1 m, không ngã giao) → hai viên thuốc nối thành một, điểm nối trong', () => {
  const a = kenhVien('A', 10, 90), b = kenhVien('B', 110, 240);
  const out = noiKenhLienTiep([a, b], TIM_DUOI, []);
  assert.equal(out.length, 1);
  assert.equal(out[0].soKhe, 1);
  const ps = [{ rings: out[0].vien }];
  for (const [x, y] of [[100, 0], [100, 9], [101, -9], [50, 0], [200, 0]]) assert.ok(inAny(ps, x, y), `(${x}, ${y}) trong`);
  assert.ok(!inAny(ps, 11, 9), 'đầu ngoài trái tròn');
  assert.ok(!inAny(ps, 239, -9), 'đầu ngoài phải tròn');
  // thứ tự / hướng tim không đổi kết quả
  const dao = [[[250, 0], [101, 0]], [[100, 0], [0, 0]]];
  assert.equal(noiKenhLienTiep([a, b], dao, []).length, 1);
});

test('noiKenhLienTiep: tim nối đuôi nhưng điểm nối nằm trong ngã giao → không nối', () => {
  const a = kenhVien('A', 10, 90), b = kenhVien('B', 110, 240);
  assert.equal(noiKenhLienTiep([a, b], TIM_DUOI, [{ ring: vongTron(100, 0, 15) }]).length, 2);
  assert.equal(noiKenhLienTiep([a, b], TIM_DUOI, [{ ring: vongTron(100, 16, 15) }]).length, 2, 'cách ≤ 2 m vẫn tính');
});

test('noiKenhLienTiep: hai tim gặp nhau góc 90° → không ghép tim, không nối', () => {
  const tim = [[[0, 0], [100, 0]], [[101, 0], [101, 150]]];
  const a = kenhVien('A', 10, 90), b = { ...kenhVien('B', 110, 240), vien: [[[101, 20], [111, 20], [111, 140], [101, 140]]], rings: [[[[101, 20], [111, 20], [111, 140], [101, 140]]]] };
  assert.equal(noiKenhLienTiep([a, b], tim, []).length, 2);
});

test('vienThuocKenh: lô thò quá đầu tim → đầu ngoài cùng vẫn nửa tròn, không vuông', () => {
  const lo = [[[[10, -10], [130, -10], [130, 10], [10, 10]]]];
  const v = vienThuocKenh(lo, [[[0, 0], [100, 0]]]);
  assert.ok(v, 'có viên thuốc');
  const ps = [{ rings: v }];
  assert.ok(!inAny(ps, 11, 9) && !inAny(ps, 11, -9), 'đầu trái tròn');
  let xmax = -Infinity; for (const [x] of v[0]) xmax = Math.max(xmax, x);
  assert.ok(!inAny(ps, xmax - 1, 9) && !inAny(ps, xmax - 1, -9), `đầu phải (xmax ${xmax}) tròn`);
});
