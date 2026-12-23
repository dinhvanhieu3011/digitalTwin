// Số liệu tĩnh của Dashboard phải là số đếm được từ bản dựng, không phải số điền tay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { soHaTang, soQuyHoach } from '../scripts/saban/dashboard-du-lieu.mjs';
import { DS_DU_LIEU, layDuLieu } from '../src/xem/dashboard/du-lieu.js';

test('soQuyHoach: loại, diện tích ha, lô có công trình lấy từ mã trong tên; mã lạ bỏ', () => {
  const q = soQuyHoach({
    lo: [{ khoa: 'CN-S-10', loai: 'Đất B', dienTichM2: 9912 }, { khoa: 'CN-S-9', loai: 'Đất A', dienTichM2: 20000 }],
    congTrinh: [{ ten: 'Xưởng mái xanh (hiện trạng) — CN-S-9' }, { ten: 'Nhà — KHONG-CO' }, { ten: 'không mã' }],
  });
  assert.deepEqual(q, { loai: ['Đất A', 'Đất B'], lo: { 'CN-S-9': [0, 2], 'CN-S-10': [1, 0.99] }, coCongTrinh: ['CN-S-9'] });
});

test('soHaTang: km, thiết bị, phần chiều dài đã làm; mạng trống không chia cho 0', () => {
  const h = soHaTang([
    { b: 'cap-nuoc', l: 'ong', d: 1500, s: 'da-lam' }, { b: 'cap-nuoc', l: 'ong', d: 500, s: 'chua-lam' }, { b: 'cap-nuoc', l: 'van', v: [0, 0, 0], s: 'da-lam' },
    { b: 'chieu-sang', l: 'den', v: [0, 0, 0] }, { b: 'cay-xanh', l: 'cay', v: [0, 0, 0] },
  ]);
  assert.deepEqual(h.mang.find((m) => m.ma === 'cap-nuoc'), { ma: 'cap-nuoc', km: 2, thietBi: 1, daLam: 0.75 });
  assert.deepEqual(h.mang.find((m) => m.ma === 'thong-tin'), { ma: 'thong-tin', km: 0, thietBi: 0, daLam: 0 });
  assert.deepEqual([h.km, h.cay, h.den], [2, 1, 1]);
});

const ban = layDuLieu('quy-hoach').ban, dir = `data/tiles/songkhoai/${ban}`;
test('tệp trong mã khớp bản dựng đã đếm', { skip: !fs.existsSync(dir) }, () => {
  const doc = (f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')), tt = (ma) => doc(`doi-tuong/${ma}.geojson`).features.map((f) => f.properties);
  assert.deepEqual(layDuLieu('quy-hoach'), { ban, ...soQuyHoach({ lo: tt('lo'), congTrinh: tt('cong-trinh') }) });
  assert.deepEqual(layDuLieu('ha-tang'), { ban, ...soHaTang(doc('tai-san/danh-muc.json').taiSan) });
});

test('không còn tệp số bịa: chỉ có quy hoạch, hạ tầng, nước thải (có ghi nguồn), tên dự án', () => {
  assert.deepEqual([...DS_DU_LIEU].sort(), ['du-an', 'ha-tang', 'nuoc-thai', 'quy-hoach']);
  assert.deepEqual(fs.readdirSync('src/xem/dashboard/du-lieu').sort(), DS_DU_LIEU.map((t) => `${t}.json`).sort());
  assert.match(layDuLieu('nuoc-thai').nguon.url, /^https:/);
  assert.throws(() => layDuLieu('x'), /không có dữ liệu/);
});
