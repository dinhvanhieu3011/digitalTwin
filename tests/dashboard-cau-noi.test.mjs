import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taoCauNoi } from '../src/xem/dashboard/cau-noi.js';

test('set báo người nghe, bỏ đăng ký thì thôi', () => {
  const cn = taoCauNoi();
  let n = 0;
  const huy = cn.subscribe(() => { n++; });
  cn.set({ phanHe: 'dat-dai' });
  assert.equal(n, 1);
  assert.equal(cn.get().phanHe, 'dat-dai');
  huy();
  cn.set({ phanHe: 'tong-quan' });
  assert.equal(n, 1);
});

test('set không đổi gì → không báo', () => {
  const cn = taoCauNoi();
  let n = 0;
  cn.subscribe(() => { n++; });
  cn.set({ phanHe: cn.get().phanHe });
  cn.set({});
  assert.equal(n, 0);
});

test('get trả cùng tham chiếu khi không đổi, đối tượng mới khi đổi', () => {
  const cn = taoCauNoi();
  const a = cn.get();
  cn.set({ phanHe: a.phanHe });
  assert.equal(cn.get(), a);
  cn.set({ phanHe: 'dat-dai' });
  assert.notEqual(cn.get(), a);
});

test('trạng thái mặc định và init', () => {
  const t = taoCauNoi().get();
  assert.ok(!('cheDo' in t), 'không còn cheDo');
  assert.equal(t.phanHe, 'tong-quan');
  assert.equal(t.nen, 've-tinh');
  assert.equal(t.gio, 12);
  assert.equal(t.soDoDuoc, true);
  assert.equal(t.loChon, null);
  assert.equal(t.lopLo, true);
  assert.deepEqual(t.lopBat, { lo: true, nha: true, nhan: true });
  assert.equal(t.thongBao, null);
  assert.equal(taoCauNoi({ phanHe: 'dat-dai' }).get().phanHe, 'dat-dai');
});

test('khung: mặc định có mã khung hợp lệ (Node không có cửa sổ → k2520), không còn rong; init + set đổi khung', () => {
  const cn = taoCauNoi();
  assert.ok(!('rong' in cn.get()), 'không còn rong');
  assert.equal(cn.get().khung, 'k2520');
  assert.equal(taoCauNoi({ khung: 'k820' }).get().khung, 'k820');
  let n = 0;
  cn.subscribe(() => { n++; });
  cn.set({ khung: 'k1440' });
  cn.set({ khung: 'k1440' });
  assert.equal(n, 1);
  assert.equal(cn.get().khung, 'k1440');
});

test('đổi khung giữ nguyên lựa chọn, khung BIM, chế độ nhìn', () => {
  const dt = { cls: 'tai-san', lop: 'tat-ca', khoa: 'k' };
  const cn = taoCauNoi({ doiTuongChon: dt, bimMo: { k: 'a' }, cheDoNhin: 'ngam', lopBat: { lo: false, nha: true, nhan: true } });
  cn.set({ khung: 'k820' });
  cn.set({ khung: 'k1180' });
  const t = cn.get();
  assert.equal(t.doiTuongChon, dt);
  assert.deepEqual(t.bimMo, { k: 'a' });
  assert.equal(t.cheDoNhin, 'ngam');
  assert.equal(t.lopBat.lo, false);
});

test('lệnh chưa đăng ký: không ném, bayToiLo → false', async () => {
  const cn = taoCauNoi();
  assert.equal(await cn.lenh.bayToiLo('CN-A'), false);
  cn.lenh.chonLo('CN-A');
  cn.lenh.toMauLo(null);
  cn.lenh.batLop('nha', false);
  cn.lenh.datNen('so-do');
  cn.lenh.datGio(18);
  cn.lenh.veToanCanh();
  assert.equal(cn.lenh.doiCheDo, undefined, 'không còn doiCheDo');
});

test('trạng thái mặc định: cheDoNhin 3d, 7 lớp ngầm bật, quyHoach true, doiTuongChon null', () => {
  const t = taoCauNoi().get();
  assert.equal(t.cheDoNhin, '3d');
  assert.deepEqual(t.lopNgam, {
    'thoat-mua': true, 'cap-nuoc': true, 'tai-su-dung': true, 'thoat-thai': true, 'dien-trung-the': true, 'dien-ha-the': true, 'thong-tin': true,
  });
  assert.equal(t.quyHoach, true);
  assert.equal(t.doiTuongChon, null);
  assert.equal(t.haTang, null);
  assert.equal(t.matCat, null);
  // mỗi cầu nối một bảng lớp riêng
  assert.notEqual(taoCauNoi().get().lopNgam, t.lopNgam);
});

test('lệnh mới chưa đăng ký: không ném', () => {
  const cn = taoCauNoi();
  for (const ten of ['datCheDoNhin', 'batLopNgam', 'batQuyHoach', 'chonDoiTuong']) assert.equal(typeof cn.lenh[ten], 'function', ten);
  cn.lenh.datCheDoNhin('ngam');
  cn.lenh.batLopNgam('cap-nuoc', false);
  cn.lenh.batQuyHoach(true);
  cn.lenh.chonDoiTuong(null);
  assert.equal(cn.get().cheDoNhin, '3d', 'no-op: không đổi trạng thái');
});

test('tài sản: mặc định taiSan null, bimMo null', () => {
  const t = taoCauNoi().get();
  assert.equal(t.taiSan, null);
  assert.equal(t.bimMo, null);
});

test('bảy lệnh tài sản chưa đăng ký: mặc định không ném', async () => {
  const cn = taoCauNoi();
  for (const ten of ['chiTietTaiSan', 'danhMucTaiSan', 'bayToiTaiSan', 'chonTaiSan', 'xemDuoiDat', 'moBim', 'dongBim']) assert.equal(typeof cn.lenh[ten], 'function', ten);
  assert.equal(await cn.lenh.xemDuoiDat('ifc:X'), false);
  assert.equal(await cn.lenh.chiTietTaiSan('ifc:X'), null);
  assert.equal(cn.lenh.danhMucTaiSan(), null);
  assert.equal(await cn.lenh.bayToiTaiSan('ifc:X'), false);
  cn.lenh.chonTaiSan('ifc:X');
  cn.lenh.moBim('ifc:X');
  cn.lenh.dongBim();
  assert.equal(cn.get().bimMo, null, 'no-op: không đổi trạng thái');
});

test('dangKyLenh thay hàm thật', async () => {
  const cn = taoCauNoi();
  const goi = [];
  cn.dangKyLenh({ bayToiLo: async (ma) => { goi.push(ma); return true; }, batLop: (t, b) => goi.push([t, b]) });
  assert.equal(await cn.lenh.bayToiLo('CN-A'), true);
  cn.lenh.batLop('nha', false);
  assert.deepEqual(goi, ['CN-A', ['nha', false]]);
  // lệnh không đăng ký vẫn là no-op
  cn.lenh.chonLo('X');
});
