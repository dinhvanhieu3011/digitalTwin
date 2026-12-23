// Sao lưu kho: bản nén giải ra là chạy lại được; giữ đúng số bản; không chép khi có việc đang ghi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { congBo, docHienHanh, moDuAn, sua, tinhTrang, xuLy } from '../server/kho/lop.mjs';
import { saoLuu } from '../server/kho/sao-luu.mjs';
import { acquireLock } from '../server/tiles/publish.mjs';
import { duAnMau, khuNha, LOP_NHA } from './helpers/kho-mau.mjs';

test('sao lưu rồi khôi phục ở máy khác: dữ liệu, bản nháp, phiên bản còn nguyên; tệp tạm và lớp đã xoá không kèm theo', async t => {
  const { data, da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(6)]] }), ra = path.join(data, 'sao-luu');
  await xuLy(da, 'nha'); await congBo(da, []); await sua(da, 'nha', [{ khoa: 'nha-1-1', thuocTinh: { cao: 12 } }]);
  await fs.mkdir(path.join(da.dir, 'da-xoa', 'cu-1'), { recursive: true }); await fs.writeFile(path.join(da.dir, 'da-xoa', 'cu-1', 'x'), 'x'); await fs.writeFile(path.join(da.dir, 'lop', 'nha', 'kho.moi.db'), 'dở');
  await fs.mkdir(path.join(data, 'quan-tri', 'tai-len'), { recursive: true }); await fs.writeFile(path.join(data, 'quan-tri', 'tai-khoan.json'), '{}'); await fs.writeFile(path.join(data, 'quan-tri', 'tai-len', 'a.bin'), 'to');
  const kq = await saoLuu(data, ra, { luc: new Date('2026-12-24T19:00:05Z') });
  assert.deepEqual(kq.map(k => path.basename(k.tep)), ['thu-20261224-190005.tgz', 'quan-tri-20261224-190005.tgz']);
  const moi = path.join(data, 'may-khac'); await fs.mkdir(path.join(moi, 'kho'), { recursive: true });
  for (const [k, d] of [[kq[0], 'kho'], [kq[1], '.']]) execFileSync('tar', ['-xz'], { cwd: path.join(moi, d), input: await fs.readFile(k.tep) });
  const b = await moDuAn(moi, 'thu'), s = (await tinhTrang(b)).lop[0];
  assert.deepEqual([s.dangDung, s.moi, s.canXuLy, s.soDoiTuong, (await docHienHanh(b)).so], [1, 2, false, 36, 1]);
  await sua(b, 'nha', [{ khoa: 'nha-2-2', thuocTinh: { cao: 9 } }]); assert.equal((await congBo(b, [])).so, 2, 'khôi phục xong sửa tiếp, công bố tiếp được');
  assert.deepEqual([await fs.readdir(path.join(moi, 'kho', 'thu')).then(d => d.includes('da-xoa') || d.includes('.khoa')), await fs.access(path.join(moi, 'kho', 'thu', 'lop', 'nha', 'kho.moi.db')).then(() => true, () => false), await fs.access(path.join(moi, 'tai-khoan.json')).then(() => true, () => false)], [false, false, true]);
});

test('giữ đúng số bản, không đụng tệp lạ; dự án đang có việc ghi thì chờ, quá lâu thì báo', async t => {
  const { data, da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(3)]] }), ra = path.join(data, 'sao-luu');
  await fs.mkdir(ra); await fs.writeFile(path.join(ra, 'thu-ghi-chu.txt'), 'của người dùng');
  for (let i = 1; i <= 4; i++) await saoLuu(data, ra, { giu: 2, luc: new Date(Date.UTC(2026, 11, i)) });
  assert.deepEqual((await fs.readdir(ra)).sort(), ['thu-20261203-000000.tgz', 'thu-20261204-000000.tgz', 'thu-ghi-chu.txt']);
  const khoa = await acquireLock(da.dir);
  await assert.rejects(saoLuu(data, ra, { choMs: 0 }), /bận quá lâu/);
  await khoa.release();
  assert.equal((await fs.readdir(ra)).some(f => f.endsWith('.dang-ghi')), false);
});
