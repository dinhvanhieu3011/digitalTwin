import test from 'node:test';
import assert from 'node:assert/strict';
import { KHONG_KPI, thongKeTaiSan, cayDanhMuc, dsSapHan, dsMoiLap, ngayVN } from '../src/xem/dashboard/tai-san.js';

const HOM_NAY = '2026-12-15';
const M = (k, o) => ({ k, b: 'cap-nuoc', l: 'van', t: 'Van', kl: 'IfcValve', v: [1, 2, 3], s: 'da-lam', ...o });
// 12 mục giả: 8 điểm hạ tầng (tính vào tong), 2 cây, 2 tuyến (không có v, có d).
const DS = [
  M('ifc:a1', { n: '2026-11-30', h: '2027-01-14', tt: 'can-kiem-tra' }),
  M('ifc:a2', { n: '2026-12-01', h: '2027-01-15', tt: 'tot' }),
  M('ifc:a3', { l: 'ho-ga', t: 'Hố ga', s: 'chua-lam', tt: 'chua-lap' }),
  M('ifc:a4', { b: 'dien-trung-the', l: 'rmu', n: '2026-06-01', h: '2026-12-10', tt: 'qua-han' }),
  M('ifc:a5', { b: 'dien-trung-the', l: 'tba', s: 'dang-lam', n: '2026-12-10', h: '2026-12-15', tt: 'can-kiem-tra' }),
  M('ifc:l1', { b: 'chieu-sang', l: 'den', n: '2026-12-12', h: '2026-12-20', tt: 'tot' }),
  M('ifc:l2', { b: 'chieu-sang', l: 'den', n: '2025-01-01', h: '2026-12-01', tt: 'qua-han' }),
  M('ifc:c1', { b: 'cay-xanh', l: 'cay', n: '2026-03-01', h: '2026-12-20', tt: 'tot' }),
  M('ifc:c2', { b: 'cay-xanh', l: 'cay', n: '2026-02-01', h: '2027-01-05', tt: 'tot' }),
  M('ifc:t1', { l: 'ong', v: undefined, d: 1500, h: '2027-01-10', tt: 'tot' }),
  M('ifc:t2', { b: 'thoat-mua', l: 'cong', v: undefined, d: 2600 }),
  M('lo:A1', { b: 'cong-trinh', l: 'xlnt', ten: 'Trạm XLNT', n: '2026-12-14', h: '2026-12-31', tt: 'tot' }),
];

test('KHONG_KPI chỉ gồm cây', () => {
  assert.deepEqual([...KHONG_KPI], ['cay']);
});

test('thongKeTaiSan: từng số', () => {
  const t = thongKeTaiSan(DS, HOM_NAY);
  assert.equal(t.tong, 8);          // không cây, không tuyến; chua-lam vẫn tính
  assert.equal(t.daLap, 6);         // chua-lam (a3) và dang-lam (a5) không tính
  assert.equal(t.tyLeLap, 0.75);
  assert.equal(t.sapHan30, 5);      // a1 (14/01), a5, l1, t1, lo:A1
  assert.equal(t.quaHan, 2);
  assert.equal(t.cay, 2);
  assert.equal(t.catTiaThangNay, 1); // c1 (12/2026); c2 là 01/2027
  assert.equal(t.kmTuyen, 4.1);
});

test('thongKeTaiSan: sapHan30 gồm 2027-01-14, không gồm 2027-01-15', () => {
  const dung = thongKeTaiSan([M('x', { h: '2027-01-14' })], HOM_NAY).sapHan30;
  const sai = thongKeTaiSan([M('x', { h: '2027-01-15' })], HOM_NAY).sapHan30;
  assert.equal(dung, 1);
  assert.equal(sai, 0);
  assert.equal(thongKeTaiSan([M('x', { h: '2026-12-15' })], HOM_NAY).sapHan30, 1);
  assert.equal(thongKeTaiSan([M('x', { h: '2026-12-14' })], HOM_NAY).sapHan30, 0);
});

test('thongKeTaiSan: danh mục rỗng → toàn 0, tyLeLap 0', () => {
  assert.deepEqual(thongKeTaiSan([], HOM_NAY), { tong: 0, daLap: 0, tyLeLap: 0, sapHan30: 0, quaHan: 0, cay: 0, catTiaThangNay: 0, kmTuyen: 0 });
});

const TAT_CA = { boMon: null, trangThai: 'tat-ca' };
const tongSo = (nhom) => nhom.loai.reduce((a, l) => a + l.so, 0);

test('cayDanhMuc: thứ tự bộ môn cố định, loại giảm dần, tổng loại = bộ môn', () => {
  const c = cayDanhMuc(DS, TAT_CA);
  assert.deepEqual(c.map((n) => n.b), ['thoat-mua', 'cap-nuoc', 'dien-trung-the', 'chieu-sang', 'cay-xanh', 'cong-trinh']);
  assert.deepEqual(c.map((n) => n.so), [1, 4, 2, 2, 2, 1]);
  for (const n of c) assert.equal(tongSo(n), n.so, n.b);
  const nuoc = c.find((n) => n.b === 'cap-nuoc');
  assert.equal(nuoc.nhan, 'Cấp nước');
  assert.deepEqual(nuoc.loai.map((l) => [l.l, l.so]), [['van', 2], ['ho-ga', 1], ['ong', 1]]); // đồng số → theo mã loại
  assert.deepEqual(nuoc.loai[0].ma, ['ifc:a1', 'ifc:a2']);
  assert.equal(nuoc.loai[0].nhan, 'Van');
  assert.equal(c.find((n) => n.b === 'cong-trinh').loai[0].nhan, 'Xử lý nước thải');
});

test('cayDanhMuc: lọc trạng thái da-lam giảm số đúng, tổng loại vẫn khớp', () => {
  const c = cayDanhMuc(DS, { boMon: null, trangThai: 'da-lam' });
  const so = Object.fromEntries(c.map((n) => [n.b, n.so]));
  assert.equal(so['cap-nuoc'], 3);       // bỏ a3 (chua-lam)
  assert.equal(so['dien-trung-the'], 1); // bỏ a5 (dang-lam)
  for (const n of c) assert.equal(tongSo(n), n.so, n.b);
  const dl = cayDanhMuc(DS, { boMon: null, trangThai: 'dang-lam' });
  assert.deepEqual(dl.map((n) => [n.b, n.so]), [['dien-trung-the', 1]]); // nhánh rỗng bị bỏ
});

test('cayDanhMuc: lọc bộ môn theo Set; null / Set rỗng = tất cả', () => {
  const c = cayDanhMuc(DS, { boMon: new Set(['cay-xanh', 'cap-nuoc']), trangThai: 'tat-ca' });
  assert.deepEqual(c.map((n) => n.b), ['cap-nuoc', 'cay-xanh']);
  assert.equal(cayDanhMuc(DS, { boMon: new Set(), trangThai: 'tat-ca' }).length, 6);
});

test('dsSapHan: quá hạn đứng đầu, không cây, đúng thứ tự', () => {
  const r = dsSapHan(DS, HOM_NAY);
  assert.deepEqual(r.map((m) => m.k), ['ifc:l2', 'ifc:a4', 'ifc:a5', 'ifc:l1', 'lo:A1', 'ifc:t1', 'ifc:a1']);
  assert.ok(r.every((m) => m.l !== 'cay'));
  assert.deepEqual(dsSapHan(DS, HOM_NAY, 2).map((m) => m.k), ['ifc:l2', 'ifc:a4']);
});

test('dsMoiLap: n giảm dần, đồng ngày theo khoá, cắt n; không có cây, có ống luồn', () => {
  const r = dsMoiLap(DS);
  assert.deepEqual(r.map((m) => m.k), ['lo:A1', 'ifc:l1', 'ifc:a5', 'ifc:a2', 'ifc:a1', 'ifc:a4', 'ifc:l2']);
  assert.ok(r.every((m) => m.l !== 'cay'));
  assert.deepEqual(dsMoiLap([M('ifc:ol', { b: 'thong-tin', l: 'ong-luon', v: undefined, d: 50, n: '2026-05-01' })]).map((m) => m.k), ['ifc:ol']);
  assert.equal(dsMoiLap(DS, 3).length, 3);
  const dong = dsMoiLap([M('b', { n: '2026-01-01' }), M('a', { n: '2026-01-01' })]);
  assert.deepEqual(dong.map((m) => m.k), ['a', 'b']);
});

test('ngayVN: yyyy-mm-dd → dd/mm/yyyy; sai dạng → —', () => {
  assert.equal(ngayVN('2026-12-05'), '05/12/2026');
  assert.equal(ngayVN(undefined), '—');
  assert.equal(ngayVN('abc'), '—');
});

test('dsSapHan / dsMoiLap: n = Infinity trả đủ danh sách (để đếm tổng thật)', () => {
  assert.equal(dsSapHan(DS, HOM_NAY, Infinity).length, 7);
  assert.equal(dsMoiLap(DS, Infinity).length, 7);
  const nhieu = Array.from({ length: 80 }, (_, i) => M('k' + i, { n: '2026-01-01', h: '2026-12-20' }));
  assert.equal(dsSapHan(nhieu, HOM_NAY).length, 50);
  assert.equal(dsSapHan(nhieu, HOM_NAY, Infinity).length, 80);
  assert.equal(dsMoiLap(nhieu, Infinity).length, 80);
});
