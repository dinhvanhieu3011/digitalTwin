import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CONG_THUC_MAC_DINH, docCongThuc, kiemCongThuc, lopKhop } from '../server/tiles/cong-thuc.mjs';

test('công thức mặc định hợp lệ và không sửa được', () => {
  assert.deepEqual(kiemCongThuc(CONG_THUC_MAC_DINH), JSON.parse(JSON.stringify(CONG_THUC_MAC_DINH)));
  assert.throws(() => { CONG_THUC_MAC_DINH.mucXa.doiOM = 1; }, TypeError);
});

test('lopKhop: mẫu có dấu * ở cuối, danh sách trừ thắng', () => {
  const m = { lop: ['ngam-*', 'lo'], tru: ['ngam-b'] };
  assert.equal(lopKhop('ngam-a', m), true);
  assert.equal(lopKhop('ngam-b', m), false);
  assert.equal(lopKhop('lo', m), true);
  assert.equal(lopKhop('lo-x', m), false);
  assert.equal(lopKhop('qh-ngam-a', m), false);
});

test('docCongThuc: thiếu tệp → mặc định; tệp sai → lỗi nêu đúng trường', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ct-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  assert.deepEqual(await docCongThuc(root, 'mau'), kiemCongThuc(CONG_THUC_MAC_DINH));
  const f = path.join(root, 'du-an', 'mau', 'cong-thuc.json');
  await fs.mkdir(path.dirname(f), { recursive: true });
  const ghi = sua => { const c = JSON.parse(JSON.stringify(CONG_THUC_MAC_DINH)); sua(c); return fs.writeFile(f, JSON.stringify(c)); };
  await ghi(c => { c.gop[0].tranKB = 256; });
  assert.equal((await docCongThuc(root, 'mau')).gop[0].tranKB, 256);
  for (const [sua, ten] of [
    [c => { c.gop[0].tranKB = 0; }, /gop\[0\]\.tranKB/], [c => { c.gop[0].canhToiDaM = '9'; }, /gop\[0\]\.canhToiDaM/],
    [c => { c.gop[0].lop = 'ngam-*'; }, /gop\[0\]\.lop/], [c => { c.mucXa.doiOM = -1; }, /mucXa\.doiOM/],
    [c => { c.goi = ['../x']; }, /goi\[0\]/], [c => { c.danXuat.ngap = 1; }, /danXuat\.ngap/],
    [c => { c.nganSach.ngamKB = null; }, /nganSach\.ngamKB/], [c => { c.phienBan = 2; }, /phienBan/],
  ]) { await ghi(sua); await assert.rejects(docCongThuc(root, 'mau'), ten); }
  await fs.writeFile(f, '{');
  await assert.rejects(docCongThuc(root, 'mau'), /cong-thuc\.json/);
});
