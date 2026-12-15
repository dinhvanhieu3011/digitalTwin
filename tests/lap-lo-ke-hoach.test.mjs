// Kế hoạch lấp lô xây dựng trống (scripts/lap-lo/ke-hoach.mjs) — hàm thuần.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { keHoachLapLo, ganVaoDuLieu, HIEN_TRANG } from '../scripts/lap-lo/ke-hoach.mjs';

const XD = ['DAT_SX_Congnghiep_HT', 'DAT_Dichvu_HT', 'DAT_HTKT_Hatangkhac_HT'];
const mk = (ma, phanLop) => ({ id: 'lo-' + ma.toLowerCase(), ma, chiTieu: { phanLop } });
// 20 lô xây dựng: 3 đã có chỗ đặt, 17 trống (đúng bảng) + 2 lô khác loại đất (bỏ qua)
const TRONG = ['CN-L-03', 'CN-L-04', 'CN-M-03', 'CN-M-07', 'CN-S-09', 'CN-S-10', 'CN-S-11', 'CN-S-12', 'CN-XL-01', 'CN-XL-02', 'CN-XL-03', 'CN-XL-04', 'CN-L-01'];
const lo = [
  ...TRONG.map(m => mk(m, XD[0])),
  mk('HT-03', XD[2]), mk('HT-05', XD[2]), mk('CC-02', XD[1]), mk('CC-03', XD[1]),
  mk('CN-S-01', XD[0]), mk('CN-M-01', XD[0]), mk('HT-01', XD[2]),
  mk('CX-01', 'DAT_Cayxanhchuyendung_HT'), mk('CX-08', 'DAT_HTXH_CayxanhCC_HT'),
];
const ct = [
  { id: 'ct-aaaaaaaa', moHinh: 'mh-1', ten: 'x', lo: ['lo-cn-s-01'], thuocTinh: { lo: 'CN-S-01' } },
  { id: 'ct-bbbbbbbb', moHinh: 'mh-1', ten: 'y', lo: [], thuocTinh: { lo: 'CN-M-01' } },
  { id: 'ct-cccccccc', moHinh: 'mh-1', ten: 'z', lo: ['lo-ht-01'] }, // chỉ khớp theo id lô
];
const tv = ['Xưởng mẫu S (100×150 m)', 'Xưởng mẫu M (150×200 m)', 'Xưởng mẫu L (200×300 m)', 'Xưởng mẫu XL (300×400 m)', 'Trạm bơm nước thô', 'Trạm cấp nước sạch', 'Nhà điều hành Amata']
  .map((ten, i) => ({ id: 'mh-t' + i, ten, loai: 'cong-trinh', file: `t${i}.glb`, anh: `anh${i}.png` }));
const canh = { duAn: { loXayDung: XD }, lo, congTrinh: ct };

test('kế hoạch: đúng 17 lô trống, thứ tự theo mã', () => {
  const kh = keHoachLapLo(canh, tv);
  assert.equal(kh.length, 17);
  const ma = kh.map(k => k.ma);
  assert.deepEqual(ma, [...ma].sort());
  assert.ok(!ma.includes('CN-S-01') && !ma.includes('CN-M-01') && !ma.includes('HT-01'));
  assert.ok(!ma.includes('CX-01') && !ma.includes('CX-08'));
  assert.equal(kh.find(k => k.ma === 'CN-S-09').loId, 'lo-cn-s-09');
});

test('tries: CN theo hạng giảm dần, HT/CC theo bảng', () => {
  const kh = Object.fromEntries(keHoachLapLo(canh, tv).map(k => [k.ma, k]));
  assert.deepEqual(kh['CN-XL-01'].tries, ['Xưởng mẫu XL', 'Xưởng mẫu L', 'Xưởng mẫu M', 'Xưởng mẫu S']);
  assert.deepEqual(kh['CN-L-01'].tries, ['Xưởng mẫu L', 'Xưởng mẫu M', 'Xưởng mẫu S']);
  assert.deepEqual(kh['CN-M-03'].tries, ['Xưởng mẫu M', 'Xưởng mẫu S']);
  assert.deepEqual(kh['CN-S-09'].tries, ['Xưởng mẫu S']);
  assert.deepEqual(kh['HT-03'].tries, ['Trạm bơm nước thô']);
  assert.deepEqual(kh['HT-05'].tries, ['Trạm cấp nước sạch']);
  // CC-02/03: chủ dự án báo "Nhà điều hành Amata" sai (2026-12-15) — để trống, chờ chọn mẫu khu dịch vụ
  for (const m of ['CC-02', 'CC-03']) { assert.deepEqual(kh[m].tries, [], m); assert.match(kh[m].lyDo, /chờ chủ dự án/, m); }
  assert.match(kh['CN-L-03'].quyTac, /^khop-lo:/);
  assert.equal(kh['HT-03'].quyTac, 'lo-dac-biet:HT-03');
});

test('hienTrang theo danh sách', () => {
  const kh = Object.fromEntries(keHoachLapLo(canh, tv).map(k => [k.ma, k]));
  for (const m of ['CN-L-03', 'CN-L-04', 'CN-M-03', 'CN-M-07', 'CN-S-09', 'CN-S-10', 'CN-S-11', 'CN-S-12']) assert.equal(kh[m].hienTrang, 'da-san-lap', m);
  for (const m of ['CN-XL-01', 'CN-XL-02', 'CN-XL-03', 'CN-XL-04', 'CN-L-01', 'HT-03', 'HT-05', 'CC-02', 'CC-03']) assert.equal(kh[m].hienTrang, 'chua-gpmb', m);
  assert.equal(Object.keys(HIEN_TRANG).length, 17);
  const kh2 = keHoachLapLo(canh, tv, { hienTrang: { 'CN-S-09': 'chua-gpmb' } });
  assert.equal(kh2.find(k => k.ma === 'CN-S-09').hienTrang, 'chua-gpmb');
});

test('mẫu thiếu trong thư viện bị bỏ khỏi tries', () => {
  const kh = keHoachLapLo(canh, tv.filter(a => !a.ten.startsWith('Xưởng mẫu XL')));
  assert.deepEqual(kh.find(k => k.ma === 'CN-XL-01').tries, ['Xưởng mẫu L', 'Xưởng mẫu M', 'Xưởng mẫu S']);
});

test('lô không có mẫu nào trong thư viện: trả về kèm lyDo, không bỏ im lặng', () => {
  const kh = keHoachLapLo(canh, tv.filter(a => a.ten !== 'Trạm bơm nước thô'));
  assert.equal(kh.length, 17);
  const ht03 = kh.find(k => k.ma === 'HT-03');
  assert.deepEqual(ht03.tries, []);
  assert.match(ht03.lyDo, /^thiếu mẫu/);
  assert.match(ht03.lyDo, /Trạm bơm nước thô/);
  assert.equal(ht03.hienTrang, 'chua-gpmb');
  assert.ok(!('quyTac' in ht03));
  assert.ok(kh.filter(k => !['HT-03', 'CC-02', 'CC-03'].includes(k.ma)).every(k => !k.lyDo && k.tries.length));
});

const ketQuaOf = k => ({
  ma: k.ma, loId: k.loId, quyTac: k.quyTac, hienTrang: k.hienTrang, mauGoc: 'Xưởng mẫu S (100×150 m)', anh: 'anh0.png',
  sha: createHash('sha256').update(k.ma).digest('hex'), bytes: 1000, bbox: { x: 2, y: 3, z: 4, min: [-1, -3, -2], max: [1, 0, 2] },
  nodes: 5, tris: 6, lon: 106.8, lat: 20.98, z: -3, xoayMau: 12.3, tiLeMau: 1, cayMoi: 4, day: '0,0;1,0;1,1', ngayNhap: '2026-12-14T00:00:00.000Z',
});

test('ganVaoDuLieu: giữ mục cũ, thêm đúng n, rev + 1, chạy lại → kế hoạch rỗng', () => {
  const congTrinh = { rev: 5, ct: structuredClone(ct) };
  const thuVien = { rev: 9, mh: structuredClone(tv) };
  const kh = keHoachLapLo(canh, tv);
  const kq = kh.map(ketQuaOf);
  const { congTrinh: c2, thuVien: t2 } = ganVaoDuLieu({ congTrinh, thuVien }, kq);
  assert.deepEqual(c2.ct.slice(0, ct.length), ct);
  assert.deepEqual(t2.mh.slice(0, tv.length), tv);
  assert.equal(c2.ct.length, ct.length + 17);
  assert.equal(t2.mh.length, tv.length + 17);
  assert.equal(c2.rev, 6);
  assert.equal(t2.rev, 10);
  // đầu vào không bị sửa
  assert.equal(congTrinh.ct.length, ct.length);
  const p = c2.ct.find(c => c.thuocTinh?.lo === 'CN-S-09');
  const m = t2.mh.find(a => a.id === p.moHinh);
  assert.match(p.id, /^ct-[0-9a-f]{8}$/);
  assert.match(m.id, /^mh-[0-9a-f]{8}$/);
  assert.equal(m.ten, 'Xưởng mẫu S — CN-S-09');
  assert.equal(p.ten, m.ten);
  assert.equal(m.file, `${kq.find(k => k.ma === 'CN-S-09').sha}.glb`);
  assert.equal(m.anh, 'anh0.png');
  assert.equal(m.loai, 'cong-trinh');
  assert.deepEqual(m.dungLuong, { goc: 1000, toiUu: 1000 });
  assert.deepEqual([p.trangThai, p.xoay, p.tiLe, p.lo], ['da-dat', 0, 1, ['lo-cn-s-09']]);
  assert.deepEqual(p.thuocTinh, { nguon: 'demo-tu-dong', quyTac: 'khop-lo:S', thayLo: true, lo: 'CN-S-09', mau_goc: 'Xưởng mẫu S (100×150 m)', xoay_mau: 12.3, tiLe_mau: 1, cay_moi: 4, day: '0,0;1,0;1,1', hienTrang: 'da-san-lap' });
  // chạy lại với dữ liệu đã gắn → kế hoạch rỗng; gắn lần nữa → không đổi
  const canh2 = { ...canh, congTrinh: c2.ct };
  assert.deepEqual(keHoachLapLo(canh2, t2.mh), []);
  const again = ganVaoDuLieu({ congTrinh: c2, thuVien: t2 }, kq);
  assert.deepEqual(again.congTrinh, c2);
  assert.deepEqual(again.thuVien, t2);
  // tất định
  assert.deepEqual(ganVaoDuLieu({ congTrinh, thuVien }, kq).congTrinh, c2);
});
