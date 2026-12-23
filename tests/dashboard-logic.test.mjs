import test from 'node:test';
import assert from 'node:assert/strict';
import * as logic from '../src/xem/dashboard/logic.js';
import { fmtSo, docPhanHe, PHAN_HE } from '../src/xem/dashboard/logic.js';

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
