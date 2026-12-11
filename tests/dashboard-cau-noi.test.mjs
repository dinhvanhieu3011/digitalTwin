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
  assert.deepEqual(t.lopBat, { lo: true, nha: true, xe: true });
  assert.equal(t.thongBao, null);
  assert.equal(taoCauNoi({ phanHe: 'dat-dai', rong: true }).get().phanHe, 'dat-dai');
});

test('lệnh chưa đăng ký: không ném, bayToiLo → false', async () => {
  const cn = taoCauNoi();
  assert.equal(await cn.lenh.bayToiLo('CN-A'), false);
  cn.lenh.chonLo('CN-A');
  cn.lenh.toMauLo(null);
  cn.lenh.batLop('xe', false);
  cn.lenh.datNen('so-do');
  cn.lenh.datGio(18);
  cn.lenh.veToanCanh();
  assert.equal(cn.lenh.doiCheDo, undefined, 'không còn doiCheDo');
});

test('dangKyLenh thay hàm thật', async () => {
  const cn = taoCauNoi();
  const goi = [];
  cn.dangKyLenh({ bayToiLo: async (ma) => { goi.push(ma); return true; }, batLop: (t, b) => goi.push([t, b]) });
  assert.equal(await cn.lenh.bayToiLo('CN-A'), true);
  cn.lenh.batLop('xe', false);
  assert.deepEqual(goi, ['CN-A', ['xe', false]]);
  // lệnh không đăng ký vẫn là no-op
  cn.lenh.chonLo('X');
});
