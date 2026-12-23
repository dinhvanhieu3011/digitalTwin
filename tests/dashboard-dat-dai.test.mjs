import test from 'node:test';
import assert from 'node:assert/strict';
import { LOC_MAC_DINH, NHOM_DAT, bangMauLo, dongThongTinLo, dsChuaXay, kpiDatDai, locLo, locReducer, loTheoMa, quyDat } from '../src/xem/dashboard/dat-dai.js';

const HANG = { loai_dat: 'Đất sản xuất công nghiệp, kho bãi', mat_do: 70, tang_cao: -1 };
const HT = { 'CN-XL-01': 'chua-gpmb', 'CN-S-09': 'da-san-lap', 'CN-L-03': 'da-san-lap', 'KHONG-CO': 'da-san-lap', 'CN-S-10': 'gia-tri-la' };

test('quỹ đất: mọi lô thuộc đúng một nhóm, tổng các nhóm bằng tổng chung', () => {
  const q = quyDat();
  assert.equal(q.soLo, 293);
  assert.equal(q.nhom.reduce((s, n) => s + n.soLo, 0), q.soLo);
  assert.ok(Math.abs(q.tongHa - 619.2) < 0.1, String(q.tongHa));
  assert.deepEqual(q.nhom.map((n) => [n.ma, n.soLo]), [['cong-nghiep', 88], ['cay-xanh', 142], ['mat-nuoc', 48], ['ha-tang', 12], ['dich-vu', 3]]);
});

test('màu bản đồ theo loại đất; mặt nước không phủ màu', () => {
  const m = bangMauLo(), mau = (ma) => NHOM_DAT.find((n) => n.ma === ma).mau;
  assert.equal(m['CN-XL-01'], mau('cong-nghiep'));
  assert.equal(m['HT-04'], mau('ha-tang'));
  assert.equal(Object.keys(m).length, 293 - 48);
  assert.ok(Object.keys(m).every((ma) => loTheoMa(ma).nhom !== 'mat-nuoc'));
});

test('lô chưa xây: đã san lấp trước, rộng trước; mã lạ và giá trị lạ bỏ; chưa có dữ liệu → rỗng và không có chỉ số', () => {
  assert.deepEqual(dsChuaXay(HT).map((l) => l.ma), ['CN-L-03', 'CN-S-09', 'CN-XL-01']);
  assert.deepEqual(dsChuaXay(null), []);
  assert.equal(kpiDatDai(HT).at(-1).giaTri, 3);
  assert.ok(!kpiDatDai(null).some((k) => k.nhan === 'Lô chưa xây'));
  for (const k of kpiDatDai(HT)) assert.ok(Number.isFinite(k.giaTri), k.nhan);
});

test('bộ lọc: ô số nhận dấu phẩy, bỏ số viết sai; mặt bằng bật tắt được', () => {
  let s = locReducer(LOC_MAC_DINH, { loai: 'ha-min', gia: '2,5' });
  assert.equal(s.haMin, 2.5);
  for (const xau of ['', 'abc', '-3', '0x10', '1e2', '5 ha', '2,5,1', '.5', '5.', 'Infinity']) assert.equal(locReducer(s, { loai: 'ha-min', gia: xau }).haMin, null, xau);
  assert.equal(locReducer(s, { loai: 'ha-max', gia: ' 8 ' }).haMax, 8);
  s = locReducer(LOC_MAC_DINH, { loai: 'mat-bang', khoa: 'da-san-lap', bat: true });
  assert.deepEqual(s.matBang, ['da-san-lap']);
  assert.equal(locReducer(s, { loai: 'mat-bang', khoa: 'da-san-lap', bat: true }), s); // trùng → không nhân đôi
  assert.equal(locReducer(s, { loai: 'mat-bang', khoa: 'khong-co', bat: true }), s);
  assert.deepEqual(locReducer(s, { loai: 'mat-bang', khoa: 'da-san-lap', bat: false }).matBang, []);
  assert.deepEqual(locReducer(s, { loai: 'dat-lai' }), LOC_MAC_DINH);
  assert.equal(locReducer(s, { loai: 'lung-tung' }), s);
});

test('locLo: diện tích đóng hai đầu, không chọn mặt bằng nào = mọi mặt bằng', () => {
  const ds = dsChuaXay(HT), ma = (l) => locLo(ds, { ...LOC_MAC_DINH, ...l }).map((x) => x.ma);
  assert.equal(ma({}).length, 3);
  assert.deepEqual(ma({ matBang: ['chua-gpmb'] }), ['CN-XL-01']);
  assert.deepEqual(ma({ haMin: 1.98, haMax: 5.58 }), ['CN-L-03', 'CN-S-09']);
  assert.deepEqual(ma({ haMin: 9, haMax: 1 }), []);
});

test('thẻ lô: chỉ tiêu quy hoạch, hiện trạng nói rõ chưa xây / đã có / chưa có dữ liệu', () => {
  const ht = (ma, t) => dongThongTinLo(ma, HANG, t).nhom.find((g) => g.ten === 'Hiện trạng');
  const r = dongThongTinLo('CN-XL-01', HANG, 'chua-gpmb');
  assert.deepEqual([r.tieuDe, r.phu, r.ghiChu], ['Lô CN-XL-01', '10,11 ha', null]);
  assert.deepEqual(r.nhom[0].dong, [{ nhan: 'Loại đất', gia: HANG.loai_dat }, { nhan: 'Mật độ XD', gia: '70 %' }, { nhan: 'Tầng cao', gia: '—' }]);
  assert.deepEqual(r.nhom[1], { ten: 'Hiện trạng', nguon: 'ảnh vệ tinh', dong: [{ nhan: 'Công trình', gia: 'Chưa xây' }, { nhan: 'Mặt bằng', gia: 'Chưa giải phóng mặt bằng' }] });
  assert.deepEqual(ht('CN-XL-06').dong, [{ nhan: 'Công trình', gia: 'Đã có' }]);
  assert.deepEqual([ht('CN-XL-08').dong[0].gia, ht('CN-XL-08').nguon], ['Chưa có dữ liệu', null]);
  assert.equal(ht('CX-08'), undefined); // cây xanh, mặt nước: không nói chuyện công trình
});

test('thẻ lô: chưa nạp hàng 3D, lô lạ, giá trị thiếu → không undefined / NaN', () => {
  assert.equal(dongThongTinLo('CN-XL-01', null).ghiChu, 'Chưa nạp dữ liệu quy hoạch của lô này');
  assert.deepEqual(dongThongTinLo('KHONG-CO', null), { tieuDe: 'Lô KHONG-CO', phu: null, nhom: [], ghiChu: 'Chưa nạp dữ liệu quy hoạch của lô này' });
  for (const hang of [null, {}, { loai_dat: '', mat_do: -1, tang_cao: NaN }]) assert.doesNotMatch(JSON.stringify(dongThongTinLo('CN-XL-01', hang)), /undefined|NaN/);
});
