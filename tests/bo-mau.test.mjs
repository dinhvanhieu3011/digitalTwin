// Bỏ đồ mẫu: nhận đúng thứ là mẫu, tỉa cây ô không để nhánh rỗng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laMau, tiaCay } from '../server/tiles/bo-mau.mjs';

test('laMau: xưởng mẫu, và chỗ đặt mà danh mục ghi chưa có thật; công trình theo hiện trạng thì giữ', () => {
  const mau = new Set(['ct-bong']), h = (ten, ma = 'ct-x') => laMau({ ten_mo_hinh: ten, ma_cho_dat: ma }, mau);
  assert.equal(h('Xưởng mẫu XL — CN-XL-08'), true);
  assert.equal(h('Sân bóng đá 7 người — CX-08', 'ct-bong'), true);
  assert.equal(h('Xưởng lớn mái kem 7 nhịp (hiện trạng) — CN-XL-09'), false);
  assert.equal(h('Trạm cấp nước sạch — HT-02'), false);
});

test('tiaCay: bỏ ô đã hết đối tượng, nhánh rỗng cũng bỏ, ô cha còn con thì giữ', () => {
  const o = (uri, children) => ({ ...(uri ? { content: { uri } } : {}), ...(children ? { children } : {}) });
  const goc = o('cha', [o('a'), o('b', [o('c')]), o(null, [o('d')])]);
  assert.equal(tiaCay(goc, new Set(['cha', 'a', 'd'])), true);
  assert.deepEqual(goc, { children: [{ content: { uri: 'b' }, children: [{ content: { uri: 'c' } }] }] });
  assert.equal(tiaCay(o(null, [o('a')]), new Set(['a'])), false);
});
