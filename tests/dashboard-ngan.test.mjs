// ngan.js: phát hiện "chạm" (≤ 4 px) và sổ đăng ký ngăn kéo đang mở (đóng khi chạm cảnh / Esc).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laCham, dangKyNganMo, coNganMo, dongMoiNgan } from '../src/xem/dashboard/ngan.js';

test('laCham: dời ≤ 4 px là chạm; xa hơn là kéo; thiếu điểm xuống → không', () => {
  assert.equal(laCham([100, 100], [100, 100]), true);
  assert.equal(laCham([100, 100], [103, 102]), true); // 3,6 px
  assert.equal(laCham([100, 100], [104, 100]), true);
  assert.equal(laCham([100, 100], [104, 101]), false); // 4,1 px
  assert.equal(laCham([100, 100], [160, 130]), false);
  assert.equal(laCham(null, [100, 100]), false);
});

test('dongMoiNgan: không ngăn mở → false; có → gọi mọi hàm đóng, true; huỷ đăng ký → hết', () => {
  assert.equal(coNganMo(), false);
  assert.equal(dongMoiNgan(), false);
  const goi = [];
  const huy1 = dangKyNganMo(() => { goi.push('trai'); huy1(); });
  const huy2 = dangKyNganMo(() => { goi.push('phai'); });
  assert.equal(coNganMo(), true);
  assert.equal(dongMoiNgan(), true);
  assert.deepEqual(goi.sort(), ['phai', 'trai']);
  assert.equal(coNganMo(), true); // ngăn phải chưa huỷ (React huỷ khi render lại)
  huy2();
  assert.equal(coNganMo(), false);
  assert.equal(dongMoiNgan(), false);
});

test('dongMoiNgan({ cham: true }): chỉ đóng ngăn đóng-khi-chạm (trái); Esc (mặc định) đóng cả ngăn chỉ-Esc (phải)', async () => {
  const { dangKyNganMo, dongMoiNgan, coNganMo } = await import('../src/xem/dashboard/ngan.js');
  const goi = [];
  const huyT = dangKyNganMo(() => { goi.push('trai'); huyT(); });
  const huyP = dangKyNganMo(() => { goi.push('phai'); huyP(); }, { cham: false });
  assert.equal(dongMoiNgan({ cham: true }), true);
  assert.deepEqual(goi, ['trai']);
  assert.equal(dongMoiNgan({ cham: true }), false); // ngăn phải không đóng khi chạm cảnh → lần chạm được chọn
  assert.equal(coNganMo(), true);
  assert.equal(dongMoiNgan(), true); // Esc
  assert.deepEqual(goi, ['trai', 'phai']);
  assert.equal(coNganMo(), false);
});
