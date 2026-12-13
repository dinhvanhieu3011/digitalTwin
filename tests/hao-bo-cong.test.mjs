// Hào nước: đầu mút luôn bo nửa tròn (src/saban/hao-bo-cong.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boCongHao, vienThuocKenh } from '../src/saban/hao-bo-cong.js';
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
