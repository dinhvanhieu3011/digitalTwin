// ha-tang-doc.mjs: đọc + kiểm file trung gian hạ tầng ngầm.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { docHaTang, BO_MON_LOP, MAU_BO_MON } from '../server/tiles/ha-tang-doc.mjs';

const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true, maxRetries: 5 }))));
async function root(files = null) {
  const r = await fs.mkdtemp(path.join(os.tmpdir(), 'ha-tang-doc-'));
  TMP.push(r);
  await fs.mkdir(path.join(r, 'du-an', 'mau'), { recursive: true });
  if (files) {
    const d = path.join(r, 'du-an', 'mau', 'ifc', 'ha-tang');
    await fs.mkdir(d, { recursive: true });
    for (const [f, v] of Object.entries(files)) await fs.writeFile(path.join(d, f), typeof v === 'string' ? v : JSON.stringify(v));
  }
  return r;
}
const ong = (ma, extra = {}) => ({ ma, loai: 'ong', truc: [[0, 0, 1], [10, 0, 1]], banKinh: 0.1, ...extra });

test('không có thư mục ha-tang → null', async () => {
  assert.equal(await docHaTang(await root(), 'mau'), null);
});

test('file hỏng JSON → lỗi nêu tên file', async () => {
  const r = await root({ 'cap-nuoc.json': '{hỏng' });
  await assert.rejects(docHaTang(r, 'mau'), /cap-nuoc\.json/);
  const r2 = await root({ 'cap-nuoc.json': { boMon: 'cap-nuoc' } });
  await assert.rejects(docHaTang(r2, 'mau'), /cap-nuoc\.json.*doiTuong/);
});

test('đối tượng hỏng bị bỏ, đếm vào boQua', async () => {
  const r = await root({ 'cap-nuoc.json': { doiTuong: [
    ong('tot'),
    { loai: 'ong', truc: [[0, 0, 0], [1, 0, 0]] },                                  // thiếu ma
    ong('mot-diem', { truc: [[0, 0, 0]] }),                                         // truc 1 điểm
    { ma: 'nan', loai: 'van', vt: [0, NaN, 0], kt: [1, 1, 1] },                     // vt có NaN
    { ma: 'am', loai: 'van', vt: [0, 0, 0], kt: [1, -1, 1] },                       // kt âm
    { ma: 'thieu-loai', truc: [[0, 0, 0], [1, 0, 0]] },                             // thiếu loai
    { ma: 'van', loai: 'van', vt: [1, 2, 3], kt: [0.2, 0.2, 0.5], xoay: 0.3 },
  ] } });
  const d = await docHaTang(r, 'mau');
  assert.deepEqual(d['cap-nuoc'].doiTuong.map(o => o.ma), ['tot', 'van']);
  assert.equal(d['cap-nuoc'].boQua, 5);
});

test('BO_MON_LOP: dien-ha-the gộp chieu-sang; đủ 7 lớp có màu', () => {
  assert.deepEqual(BO_MON_LOP['dien-ha-the'], ['dien-ha-the', 'chieu-sang']);
  assert.deepEqual(Object.keys(BO_MON_LOP), Object.keys(MAU_BO_MON));
  assert.equal(Object.keys(BO_MON_LOP).length, 7);
  assert.equal(MAU_BO_MON['cap-nuoc'], '#3B82F6');
});

test('file thiếu thì bỏ qua; có file chieu-sang và dien-ha-the đều đọc', async () => {
  const r = await root({ 'dien-ha-the.json': { doiTuong: [ong('a')] }, 'chieu-sang.json': { doiTuong: [ong('b')] } });
  assert.deepEqual(Object.keys(await docHaTang(r, 'mau')).sort(), ['chieu-sang', 'dien-ha-the']);
});
