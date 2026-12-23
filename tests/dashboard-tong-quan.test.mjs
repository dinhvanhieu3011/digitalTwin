import test from 'node:test';
import assert from 'node:assert/strict';
import { layDuLieu } from '../src/xem/dashboard/du-lieu.js';
import { NGUON_SO_LIEU, dsHaTang, kpiTongQuan } from '../src/xem/dashboard/tong-quan.js';

test('chỉ số Tổng quan: mỗi số nêu nguồn, khớp dữ liệu', () => {
  const k = kpiTongQuan(), so = (nhan) => k.find((x) => x.nhan === nhan);
  assert.equal(k.length, 6);
  assert.equal(so('Tuyến ống và cáp').giaTri, layDuLieu('ha-tang').km);
  assert.deepEqual([so('Công suất xử lý nước thải').giaTri, so('Công suất xử lý nước thải').phu], [16000, 'theo amatavn.com']);
  for (const x of k) assert.ok(Number.isFinite(x.giaTri) && x.phu, x.nhan);
});

test('dsHaTang: 8 mạng, chữ và phần đã làm hợp lệ', () => {
  const ds = dsHaTang();
  assert.equal(ds.length, 8);
  for (const h of ds) { assert.match(h.dong, /^[\d.,]+ km · [\d.]+ thiết bị$/, h.ma); assert.ok(h.ten && h.icon && h.daLam >= 0 && h.daLam <= 1, h.ma); }
});

test('nguồn số liệu: phần chưa có thì không ghi nguồn, hai phần kia mục nào cũng có', () => {
  assert.deepEqual(NGUON_SO_LIEU.map((n) => n.ma), ['co', 'suy-ra', 'chua-co']);
  for (const n of NGUON_SO_LIEU) for (const [ten, nguon] of n.muc) assert.equal(!!nguon, n.ma !== 'chua-co', ten);
});
