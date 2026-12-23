// Cách viết số, dung lượng, trạng thái và nhật ký trên trang quản lý.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dungLuong, giaTriHien, ngayGio, tenBan, tenSua, tomTatHinh, trangThaiLop } from '../src/quan-tri/dinh-dang.js';

test('dung lượng, giờ, tóm tắt hình', () => {
  assert.deepEqual([null, 0, 300, 5300, 1468006, 61203283968].map(dungLuong), ['—', '0 KB', '1 KB', '5 KB', '1,4 MB', '57 GB']);
  const d = new Date(2026, 11, 23, 9, 5);
  assert.deepEqual([ngayGio(d.toISOString(), d), ngayGio(d.toISOString(), new Date(2026, 11, 25)), ngayGio(null)], ['hôm nay 09:05', '23/12/2026 09:05', '—']);
  assert.deepEqual([tomTatHinh({ diem: 16, duong: 0, vung: 0 }), tomTatHinh({ diem: 1200, duong: 3, vung: 1 }), tomTatHinh({ diem: 0 })], ['16 điểm', '1.200 điểm, 3 đường và 1 vùng', 'không có hình nào']);
});

test('trạng thái lớp: việc đang chạy đứng trước, rồi tới cần xử lý, bản nháp, đang dùng', () => {
  const t = o => trangThaiLop({ canXuLy: false, nhap: false, dangDung: 3, ...o })[0];
  assert.deepEqual([t({}), t({ nhap: true }), t({ nhap: true, dangDung: null }), t({ canXuLy: true, nhap: true })], ['Đang dùng', 'Có bản nháp, chưa công bố', 'Bản nháp, chưa công bố', 'Cần xử lý lại']);
  assert.deepEqual([trangThaiLop({ canXuLy: true }, { trangThai: 'chay' })[0], trangThaiLop({}, { trangThai: 'cho' })[0]], ['Đang xử lý', 'Đang chờ xử lý']);
});

test('nhật ký sửa đọc được: tên cột, giá trị có nhãn, độ dời', () => {
  const cot = [{ ten: 'dn', nhan: 'Đường kính (mm)', kieu: 'so' }, { ten: 'trangThai', nhan: 'Thi công', kieu: 'chu', nhanChon: { 'da-lam': 'Đã làm' } }];
  assert.equal(tenSua({ doi: [['dn', 200, 315], ['trangThai', null, 'da-lam'], ['dich', null, [1, 0, -0.5]]] }, cot), 'Đường kính (mm): 200 → 315; Thi công: — → Đã làm; dời tới (1, 0, -0,5) m');
  assert.deepEqual([tenSua({ xoa: true, doi: [] }, cot), tenBan({ viec: 'sua', sua: 1 }), tenBan({ viec: 'xu-ly', sua: 0 }), giaTriHien({ kieu: 'so' }, 79695.25)], ['Xoá', 'Sửa 1 đối tượng', 'Xử lý cả lớp', '79.695,25']);
});
