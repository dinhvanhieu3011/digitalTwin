import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { congBo, danhSach, don, ghimBan, quayLai, soBanMoi } from '../server/tiles/phien-ban.mjs';

async function kho(t, ban, conTro) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-')), dir = path.join(root, 'tiles', 'mau');
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [ten, meta = {}, baoCao] of ban) {
    await fs.mkdir(path.join(dir, ten), { recursive: true });
    await fs.writeFile(path.join(dir, ten, 'meta.json'), JSON.stringify({ rev: Number(ten.replace(/\D/g, '')), ngayDung: '2026-12-01T00:00:00.000Z', ...meta }));
    if (baoCao) await fs.writeFile(path.join(dir, ten, 'bao-cao.json'), JSON.stringify(baoCao));
  }
  if (conTro) await fs.writeFile(path.join(dir, 'hien-hanh.json'), JSON.stringify({ rev: conTro }));
  return { root, dir, tro: async () => JSON.parse(await fs.readFile(path.join(dir, 'hien-hanh.json'), 'utf8')), ten: async () => (await fs.readdir(dir, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name).sort() };
}
const TU = { dang: 2, tho: 'v53', toiUuLuc: '2026-12-22T00:00:00.000Z' };

test('số bản mới lớn hơn mọi bản trên đĩa và con trỏ', async t => {
  const k = await kho(t, [['v53'], ['nhap-55', TU], ['tho-56']], 60);
  assert.equal(await soBanMoi(k.dir), 61);
  assert.equal(await soBanMoi(path.join(k.root, 'khong-co')), 1);
});

test('công bố: nháp thành v<N>, đổi con trỏ, ghi sổ; dừng giữa chừng thì gọi lại làm tiếp', async t => {
  const k = await kho(t, [['v53'], ['nhap-54', TU, { chan: [], hong: [], vuot: [] }]], 53);
  await congBo(k.root, 'mau', 54, { nguoi: 'an' });
  assert.deepEqual(await k.ten(), ['v53', 'v54']);
  assert.deepEqual([(await k.tro()).rev, (await k.tro()).nguoi], [54, 'an']);
  const d = await danhSach(k.root, 'mau');
  assert.deepEqual(d.ban.map(b => [b.thuMuc, b.loai, b.dangDung]), [['v54', 'cong-bo', true], ['v53', 'tho', false]]);
  // đã đổi tên nhưng chưa kịp đổi con trỏ
  const n = await kho(t, [['v53'], ['v54', TU]], 53);
  await congBo(n.root, 'mau', 54);
  assert.equal((await n.tro()).rev, 54);
  await assert.rejects(congBo(k.root, 'mau', 99), /không có bản nháp 99/);
  const trung = await kho(t, [['v54'], ['nhap-54', TU]], 54);
  await assert.rejects(congBo(trung.root, 'mau', 54), /đã có v54, không ghi đè/);
  assert.deepEqual(await trung.ten(), ['nhap-54', 'v54']);
});

test('công bố: lỗi chặn thì từ chối; mất tính năng hoặc vượt ngân sách thì phải có lý do', async t => {
  const k = await kho(t, [['nhap-2', TU, { chan: ['kiểm tile: 1 lỗi'] }], ['nhap-3', TU, { hong: [{ ten: 'Ngập 3D', loi: 'thiếu' }], vuot: [{ ten: 'màn đầu', giaTri: 3000, tran: 2500, donVi: 'KB' }] }]]);
  await assert.rejects(congBo(k.root, 'mau', 2, { lyDo: 'cứ làm' }), /kiểm tile/);
  await assert.rejects(congBo(k.root, 'mau', 3), /mất Ngập 3D.*màn đầu 3000 KB, trần 2500/);
  assert.deepEqual(await k.ten(), ['nhap-2', 'nhap-3']);
  await congBo(k.root, 'mau', 3, { lyDo: 'chấp nhận' });
  assert.equal((await k.tro()).rev, 3);
});

test('quay lại: chỉ đổi con trỏ; bản không còn trên đĩa thì từ chối và giữ con trỏ cũ', async t => {
  const k = await kho(t, [['v53'], ['v54', TU]], 54);
  await quayLai(k.root, 'mau', 53);
  assert.equal((await k.tro()).rev, 53);
  await assert.rejects(quayLai(k.root, 'mau', 50), /không có bản v50/);
  assert.equal((await k.tro()).rev, 53);
});

test('dọn: không bao giờ xoá bản đang dùng, bản ghim, ô thô còn được dùng', async t => {
  const homNay = Date.parse('2026-12-30T00:00:00Z');
  const k = await kho(t, [['v53'], ['v54', TU], ...[55, 56, 57, 58, 59, 60].map(n => [`v${n}`, { ...TU, tho: 'tho-52' }]), ['tho-52'], ['tho-51'], ['nhap-61', TU], ['nhap-62', { ...TU, toiUuLuc: '2026-12-01T00:00:00.000Z' }]], 54);
  await ghimBan(k.root, 'mau', 55, true);
  assert.deepEqual((await don(k.root, 'mau', { giu: 2, homNay })).sort(), ['nhap-62', 'tho-51', 'v56', 'v57', 'v58']);
  assert.deepEqual(await k.ten(), ['nhap-61', 'tho-52', 'v53', 'v54', 'v55', 'v59', 'v60']);
  await ghimBan(k.root, 'mau', 55, false);
  assert.deepEqual(await don(k.root, 'mau', { giu: 2, homNay }), ['v55']);
  const chiTho = await kho(t, [['v52'], ['v53']], 53);
  assert.deepEqual(await don(chiTho.root, 'mau', { homNay }), ['v52']);
});
