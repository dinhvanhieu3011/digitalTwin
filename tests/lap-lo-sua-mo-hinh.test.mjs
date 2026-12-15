// Sửa mô hình sai / thiếu (scripts/lap-lo/sua-mo-hinh.mjs) — hàm thuần.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAU_SAN_CO, LO_BO_MO_HINH, chonMauSanCo, zTuBbox, thayMoHinh, xoaChoDatLo, suaBangDacBiet } from '../scripts/lap-lo/sua-mo-hinh.mjs';

const mh = (id, ten, minY = -3.1) => ({ id, ten, loai: 'cong-trinh', file: `${id}.glb`, bbox: { x: 1, y: 1, z: 1, min: [0, minY, 0], max: [1, 1, 1] } });
const tv = [
  mh('mh-776ef9ca', 'Trạm xử lý nước thải số 2 — HT-01', -2.9093),
  mh('mh-6fb479b2', 'Trạm biến áp 110 kV số 2 — HT-06', -0.0004),
  mh('mh-e0ec0ba2', 'Trạm cấp nước sạch — HT-02'),
  mh('mh-dc085b5a', 'Nhà điều hành Amata — CC-01'),
];
const ct = [
  { id: 'ct-1', moHinh: 'mh-af45c6f8', ten: 'Trạm XLNT số 2 (hiện trạng) — HT-01', lon: 1, lat: 2, z: -2, xoay: 0, tiLe: 1, lo: ['lo-292'],
    thuocTinh: { nguon: 'khoanh-tu-anh', thayLo: true, lo: 'HT-01', quyTac: 'khoanh-tu-anh:HT-01', anh: 'Esri', ghiChu: 'x' }, ngaySua: 'cu' },
  { id: 'ct-2', moHinh: 'mh-5faa1371', ten: 'Nhà điều hành Amata — CC-02', lo: ['lo-285'], thuocTinh: { lo: 'CC-02', hienTrang: 'chua-gpmb' } },
  { id: 'ct-3', moHinh: 'mh-65af049f', ten: 'Nhà điều hành Amata — CC-03', lo: ['lo-284'], thuocTinh: { lo: 'CC-03', hienTrang: 'chua-gpmb' } },
  { id: 'ct-4', moHinh: 'mh-k', ten: 'Xưởng — CN-S-01', lo: ['lo-197'], thuocTinh: { lo: 'CN-S-01', quyTac: 'khoanh-tu-anh:CN-S-01' } },
];

test('MAU_SAN_CO: đúng 4 lô đặc biệt; LO_BO_MO_HINH = CC-02, CC-03', () => {
  assert.deepEqual(MAU_SAN_CO, { 'HT-01': 'mh-776ef9ca', 'HT-06': 'mh-6fb479b2', 'HT-02': 'mh-e0ec0ba2', 'CC-01': 'mh-dc085b5a' });
  assert.deepEqual(LO_BO_MO_HINH, ['CC-02', 'CC-03']);
});

test('chonMauSanCo: theo id, kiểm tên mẫu kết thúc bằng mã lô; thiếu / sai tên → ném', () => {
  assert.equal(chonMauSanCo('HT-01', tv).id, 'mh-776ef9ca');
  assert.equal(chonMauSanCo('CC-01', tv).id, 'mh-dc085b5a');
  assert.throws(() => chonMauSanCo('HT-07', tv), /không có mẫu sẵn/);
  assert.throws(() => chonMauSanCo('HT-01', tv.slice(1)), /thiếu trong thư viện/);
  const sai = [{ ...tv[0], ten: 'Trạm khác — HT-04' }];
  assert.throws(() => chonMauSanCo('HT-01', sai), /tên mẫu/);
});

test('zTuBbox: min(0, làm tròn cm của bbox.min[1]); không có −0', () => {
  assert.equal(zTuBbox(tv[0].bbox), -2.91);
  assert.ok(Object.is(zTuBbox(tv[1].bbox), 0));
  assert.equal(zTuBbox({ min: [0, 1.5, 0] }), 0);
  assert.equal(zTuBbox(undefined), 0);
});

test('thayMoHinh: đổi moHinh/z (+thuocTinh tuỳ chọn), giữ id/ten/lon/lat/lo; đầu vào không đổi; lô không có / nhiều chỗ → ném', () => {
  const tt = { nguon: 'demo-tu-dong', quyTac: 'lo-dac-biet:HT-01', thayLo: true, lo: 'HT-01' };
  const { ct: out, id } = thayMoHinh(ct, 'HT-01', { moHinh: 'mh-776ef9ca', z: -2.91, thuocTinh: tt, ngaySua: 'moi' });
  assert.equal(id, 'ct-1');
  const c = out.find(x => x.id === 'ct-1');
  assert.deepEqual({ ...c }, { ...ct[0], moHinh: 'mh-776ef9ca', z: -2.91, thuocTinh: tt, ngaySua: 'moi' });
  assert.equal(ct[0].moHinh, 'mh-af45c6f8', 'không sửa đầu vào');
  assert.equal(out.length, ct.length);
  // không truyền thuocTinh → giữ nguyên
  const k = thayMoHinh(ct, 'CN-S-01', { moHinh: 'mh-moi', z: 0, ngaySua: 'moi' }).ct.find(x => x.id === 'ct-4');
  assert.deepEqual(k.thuocTinh, ct[3].thuocTinh);
  assert.equal(k.ten, 'Xưởng — CN-S-01');
  assert.throws(() => thayMoHinh(ct, 'HT-99', { moHinh: 'x', z: 0 }), /không có chỗ đặt/);
  assert.throws(() => thayMoHinh([...ct, { ...ct[0], id: 'ct-9' }], 'HT-01', { moHinh: 'x', z: 0 }), /2 chỗ đặt/);
});

test('xoaChoDatLo: bỏ mọi chỗ đặt của lô, trả về mục đã xoá; lô không có chỗ → không đổi', () => {
  const { ct: out, daXoa } = xoaChoDatLo(ct, ['CC-02', 'CC-03']);
  assert.deepEqual(out.map(c => c.id), ['ct-1', 'ct-4']);
  assert.deepEqual(daXoa, [ct[1], ct[2]]);
  assert.equal(ct.length, 4);
  // chạy lại trên kết quả: không xoá gì
  assert.deepEqual(xoaChoDatLo(out, ['CC-02', 'CC-03']).daXoa, []);
});

test('suaBangDacBiet: đổi moHinh, bỏ hienTrang khi moHinh null; giữ ten/congNang/nguon và dòng khác; đầu vào không đổi', () => {
  const bang = { ghiChu: 'g', congTrinh: [
    { ma: 'CC-02', ten: 'Khu dịch vụ (chủ dự án đặt)', congNang: 'dich-vu', moHinh: 'mh-5faa1371', nguon: 'minh-hoa', hienTrang: 'chua-gpmb' },
    { ma: 'HT-01', ten: 'Trạm XLNT số 2 (hiện trạng)', congNang: 'xlnt', moHinh: 'mh-af45c6f8', nguon: 'hien-trang' },
    { ma: 'HT-04', ten: 'Trạm XLNT số 1', congNang: 'xlnt', moHinh: 'mh-25f48359', nguon: 'minh-hoa' },
  ], diem: [] };
  const { bang: b2, doi } = suaBangDacBiet(bang, { 'CC-02': null, 'HT-01': 'mh-776ef9ca', 'HT-99': 'mh-x' });
  assert.deepEqual(b2.congTrinh[0], { ma: 'CC-02', ten: 'Khu dịch vụ (chủ dự án đặt)', congNang: 'dich-vu', moHinh: null, nguon: 'minh-hoa' });
  assert.deepEqual(b2.congTrinh[1], { ...bang.congTrinh[1], moHinh: 'mh-776ef9ca' });
  assert.deepEqual(b2.congTrinh[2], bang.congTrinh[2]);
  assert.deepEqual(doi, ['CC-02', 'HT-01']);
  assert.equal(b2.ghiChu, 'g');
  assert.equal(bang.congTrinh[0].moHinh, 'mh-5faa1371');
  assert.equal(bang.congTrinh[0].hienTrang, 'chua-gpmb');
});
