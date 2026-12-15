import test from 'node:test';
import assert from 'node:assert/strict';
import { layDuLieu, DS_DU_LIEU, thongTinLo } from '../src/xem/dashboard/du-lieu.js';
import * as logic from '../src/xem/dashboard/logic.js';
import { fmtSo, docPhanHe, PHAN_HE, duRong, diemSparkline, locLoTrong, bangMauLo, TRANG_THAI, MUC_DO } from '../src/xem/dashboard/logic.js';

test('fmtSo theo vi-VN', () => {
  assert.equal(fmtSo(18240), '18.240');
  assert.equal(fmtSo(78.14), '78,1');
  assert.equal(fmtSo(null), '—');
  assert.equal(fmtSo(NaN), '—');
  assert.equal(fmtSo(2.345, 2), '2,35');
});
test('PHAN_HE có 11 mục đúng thứ tự mẫu, 2 mục đầu và tai-san coMan', () => {
  assert.deepEqual(PHAN_HE.map((p) => p.ma), ['tong-quan', 'dat-dai', 'khach-hang', 'cap-dien', 'cap-nuoc', 'thoat-nuoc', 'xlnt', 'moi-truong', 'an-ninh', 'giao-thong', 'tai-san']);
  assert.deepEqual(PHAN_HE.map((p) => p.coMan), [true, true, false, false, false, false, false, false, false, false, true]);
  for (const p of PHAN_HE) assert.ok(typeof p.nhan === 'string' && p.nhan.length > 0, p.ma);
  assert.equal(PHAN_HE[0].nhan, 'Tổng quan');
  assert.equal(PHAN_HE[10].nhan, 'Tài sản & Bảo trì');
});
test('docPhanHe: dat-dai → dat-dai', () => {
  assert.equal(docPhanHe('?phan-he=dat-dai'), 'dat-dai');
  assert.equal(docPhanHe('?du-an=songkhoai&phan-he=dat-dai&nen=so-do'), 'dat-dai');
});
test('docPhanHe: tai-san → tai-san', () => { assert.equal(docPhanHe('?phan-he=tai-san'), 'tai-san'); });
test('docPhanHe: giá trị lạ, rỗng, hoặc màn chưa làm (cap-nuoc) → tong-quan', () => {
  for (const s of ['', '?', '?phan-he=', '?phan-he=khong-co', '?phan-he=cap-nuoc', '?phan-he=DAT-DAI', '?phan-he=__proto__', '?phan-he=dat-dai%00', undefined, null]) {
    assert.equal(docPhanHe(s), 'tong-quan', String(s));
  }
});
test('không còn export docCheDo', () => { assert.equal(logic.docCheDo, undefined); });
test('duRong ngưỡng 1600', () => { assert.equal(duRong(1599), false); assert.equal(duRong(1600), true); });
test('diemSparkline bỏ null, nằm trong khung', () => {
  const s = diemSparkline([5, null, 10, 0, 7], 64, 34);
  const pts = s.split(' ').map((p) => p.split(',').map(Number));
  assert.equal(pts.length, 4);
  for (const [x, y] of pts) { assert.ok(x >= 4 && x <= 60, `x=${x}`); assert.ok(y >= 4 && y <= 30, `y=${y}`); }
  assert.equal(diemSparkline([null, null], 64, 34), '');
  // 3 giá trị + null → 3 điểm; max ở trên (y nhỏ), min ở dưới
  const p3 = diemSparkline([1, null, 3, 2], 64, 34).split(' ').map((p) => p.split(',').map(Number));
  assert.equal(p3.length, 3);
  assert.ok(p3[1][1] < p3[0][1]);
});
test('locLoTrong theo diện tích và sẵn sàng', () => {
  const ds = [
    { ma: 'A', ha: 2, sanSang: { dien: true, nuoc: true, nuocThai: true, vienThong: true } },
    { ma: 'B', ha: 5, sanSang: { dien: true, nuoc: false, nuocThai: true, vienThong: true } },
    { ma: 'C', ha: 8, sanSang: { dien: false, nuoc: true, nuocThai: true, vienThong: true } },
  ];
  const ma = (r) => r.map((x) => x.ma);
  assert.deepEqual(ma(locLoTrong(ds, { haMin: 0, haMax: 100, sanSang: [] })), ['A', 'B', 'C']);
  assert.deepEqual(ma(locLoTrong(ds, { haMin: 3, haMax: 8, sanSang: [] })), ['B', 'C']);
  assert.deepEqual(ma(locLoTrong(ds, { haMin: 0, haMax: 100, sanSang: ['dien', 'nuoc'] })), ['A']);
  assert.deepEqual(ma(locLoTrong(ds, { haMin: 0, haMax: 4, sanSang: ['nuoc'] })), ['A']);
  assert.deepEqual(locLoTrong(ds, { haMin: 9, haMax: 10, sanSang: [] }), []);
});
test('bangMauLo map trạng thái → màu', () => {
  assert.equal(bangMauLo({ 'CN-A': { trangThai: 'trong' } })['CN-A'], '#7CC4A0');
  const b = bangMauLo({ x: { trangThai: 'da-thue' }, y: { trangThai: 'giu-cho' }, z: { trangThai: 'ha-tang' } });
  assert.deepEqual(b, { x: TRANG_THAI['da-thue'].mau, y: '#F2A93B', z: '#7D838B' });
  assert.equal(MUC_DO.khan, '#E5675A');
});
test('layDuLieu: đủ tên, tên lạ ném lỗi', () => {
  for (const t of DS_DU_LIEU) assert.ok(layDuLieu(t));
  assert.throws(() => layDuLieu('x'), /không có dữ liệu/);
});
test('dữ liệu viết tay đúng hình dạng', () => {
  assert.equal(layDuLieu('trang-thai-he-thong').length, 8);
  for (const p of layDuLieu('trang-thai-he-thong')) assert.equal(p.chuoi.length, 21);
  const dtg = layDuLieu('dong-thoi-gian');
  assert.equal(dtg.luuLuong.length, 96);
  assert.equal(dtg.luuLuong.filter((v) => v === null).length, 96 - Math.floor(dtg.gioHienTai * 4) - 1);
  assert.equal(layDuLieu('tong-quan-kpi').length, 5);
  const cb = layDuLieu('canh-bao');
  assert.equal(cb.length, 5);
  assert.ok(cb.find((c) => c.tieuDe.startsWith('Nghi rò rỉ tuyến DN300')).tinHieu.length > 0);
  assert.ok(!JSON.stringify(DS_DU_LIEU.map(layDuLieu)).includes('Phú An Tây'));
});
test('thongTinLo: lô không có minh họa → chỉ phần thật', () => {
  const r = thongTinLo('CX-07', { loai_dat: 'Đất cây xanh', mat_do: -1, tang_cao: -1 });
  assert.equal(r.minhHoa, null); assert.equal(r.that.loaiDat, 'Đất cây xanh'); assert.equal(r.that.matDo, null);
  assert.equal(r.that.tangCao, null);
});
test('thongTinLo: mã trùng tên thuộc tính của Object (constructor, __proto__) → không minh họa', () => {
  for (const ma of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) assert.equal(thongTinLo(ma, null).minhHoa, null, ma);
});
test('thongTinLo: lô có minh họa, không có hàng thật', () => {
  const r = thongTinLo('CN-XL-04', null);
  assert.equal(r.that, null); assert.equal(r.minhHoa.trangThai, 'trong'); assert.equal(r.ma, 'CN-XL-04');
});
