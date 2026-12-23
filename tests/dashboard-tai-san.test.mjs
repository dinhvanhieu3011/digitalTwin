import test from 'node:test';
import assert from 'node:assert/strict';
import { KHONG_KPI, THU_TU_BO_MON, thongKeTaiSan, cayDanhMuc, boMonHienTheoCheDo, boMonChonHieuLuc, demBoMon, nhanNutBoMon } from '../src/xem/dashboard/tai-san.js';

const M = (k, o) => ({ k, b: 'cap-nuoc', l: 'van', t: 'Van', kl: 'IfcValve', v: [1, 2, 3], s: 'da-lam', ...o });
// 12 mục giả: 8 điểm hạ tầng (tính vào tong), 2 cây, 2 tuyến (không có v, có d).
const DS = [
  M('ifc:a1', {}),
  M('ifc:a2', {}),
  M('ifc:a3', { l: 'ho-ga', t: 'Hố ga', s: 'chua-lam' }),
  M('ifc:a4', { b: 'dien-trung-the', l: 'rmu' }),
  M('ifc:a5', { b: 'dien-trung-the', l: 'tba', s: 'dang-lam' }),
  M('ifc:l1', { b: 'chieu-sang', l: 'den' }),
  M('ifc:l2', { b: 'chieu-sang', l: 'den' }),
  M('ifc:c1', { b: 'cay-xanh', l: 'cay' }),
  M('ifc:c2', { b: 'cay-xanh', l: 'cay' }),
  M('ifc:t1', { l: 'ong', v: undefined, d: 1500 }),
  M('ifc:t2', { b: 'thoat-mua', l: 'cong', v: undefined, d: 2600 }),
  M('lo:A1', { b: 'cong-trinh', l: 'xlnt', ten: 'Trạm XLNT' }),
];

test('KHONG_KPI chỉ gồm cây', () => {
  assert.deepEqual([...KHONG_KPI], ['cay']);
});

test('thongKeTaiSan: từng số', () => {
  const t = thongKeTaiSan(DS);
  assert.deepEqual(t, { tong: 8, daLap: 6, tyLeLap: 0.75, cay: 2, kmTuyen: 4.1 }); // tong: không cây, không tuyến; chua-lam (a3), dang-lam (a5) chưa tính là đã làm
});

test('thongKeTaiSan: danh mục rỗng → toàn 0, tyLeLap 0', () => {
  assert.deepEqual(thongKeTaiSan([]), { tong: 0, daLap: 0, tyLeLap: 0, cay: 0, kmTuyen: 0 });
});

const TAT_CA = { boMon: null, trangThai: 'tat-ca' };
const tongSo = (nhom) => nhom.loai.reduce((a, l) => a + l.so, 0);

test('cayDanhMuc: thứ tự bộ môn cố định, loại giảm dần, tổng loại = bộ môn', () => {
  const c = cayDanhMuc(DS, TAT_CA);
  assert.deepEqual(c.map((n) => n.b), ['thoat-mua', 'cap-nuoc', 'dien-trung-the', 'chieu-sang', 'cay-xanh', 'cong-trinh']);
  assert.deepEqual(c.map((n) => n.so), [1, 4, 2, 2, 2, 1]);
  for (const n of c) assert.equal(tongSo(n), n.so, n.b);
  const nuoc = c.find((n) => n.b === 'cap-nuoc');
  assert.equal(nuoc.nhan, 'Cấp nước');
  assert.deepEqual(nuoc.loai.map((l) => [l.l, l.so]), [['van', 2], ['ho-ga', 1], ['ong', 1]]); // đồng số → theo mã loại
  assert.deepEqual(nuoc.loai[0].ma, ['ifc:a1', 'ifc:a2']);
  assert.equal(nuoc.loai[0].nhan, 'Van');
  assert.equal(c.find((n) => n.b === 'cong-trinh').loai[0].nhan, 'Xử lý nước thải');
});

test('cayDanhMuc: lọc trạng thái da-lam giảm số đúng, tổng loại vẫn khớp', () => {
  const c = cayDanhMuc(DS, { boMon: null, trangThai: 'da-lam' });
  const so = Object.fromEntries(c.map((n) => [n.b, n.so]));
  assert.equal(so['cap-nuoc'], 3);       // bỏ a3 (chua-lam)
  assert.equal(so['dien-trung-the'], 1); // bỏ a5 (dang-lam)
  for (const n of c) assert.equal(tongSo(n), n.so, n.b);
  const dl = cayDanhMuc(DS, { boMon: null, trangThai: 'dang-lam' });
  assert.deepEqual(dl.map((n) => [n.b, n.so]), [['dien-trung-the', 1]]); // nhánh rỗng bị bỏ
});

test('cayDanhMuc: lọc bộ môn theo Set; null / Set rỗng = tất cả', () => {
  const c = cayDanhMuc(DS, { boMon: new Set(['cay-xanh', 'cap-nuoc']), trangThai: 'tat-ca' });
  assert.deepEqual(c.map((n) => n.b), ['cap-nuoc', 'cay-xanh']);
  assert.equal(cayDanhMuc(DS, { boMon: new Set(), trangThai: 'tat-ca' }).length, 6);
});

test('boMonHienTheoCheDo: Ngầm chỉ giữ 7 bộ môn hạ tầng + chiếu sáng; chế độ khác đủ 11 nhóm', () => {
  assert.deepEqual(boMonHienTheoCheDo('ngam'), ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the', 'dien-ha-the', 'thong-tin', 'chieu-sang']);
  for (const cd of ['3d', '2d', 'mat-cat', undefined, null, 'xyz']) assert.deepEqual(boMonHienTheoCheDo(cd), [...THU_TU_BO_MON], String(cd));
  assert.equal(THU_TU_BO_MON.length, 11);
});

test('cayDanhMuc: ở Ngầm bỏ cây xanh / kênh hồ / công trình; chế độ khác giữ', () => {
  const ngam = cayDanhMuc(DS, { boMon: null, trangThai: 'tat-ca', cheDoNhin: 'ngam' });
  assert.deepEqual(ngam.map((n) => n.b), ['thoat-mua', 'cap-nuoc', 'dien-trung-the', 'chieu-sang']);
  assert.equal(cayDanhMuc(DS, { boMon: null, trangThai: 'tat-ca', cheDoNhin: '3d' }).length, 6);
  assert.equal(cayDanhMuc(DS, { boMon: null, trangThai: 'tat-ca' }).length, 6); // không truyền chế độ = như 3D
});

test('boMonChonHieuLuc: bỏ bộ môn bị ẩn ở Ngầm; Set rỗng sau khi bỏ = tất cả (không mất lựa chọn gốc)', () => {
  const goc = new Set(['cay-xanh', 'cap-nuoc']);
  assert.deepEqual([...boMonChonHieuLuc(goc, 'ngam')], ['cap-nuoc']);
  assert.deepEqual([...boMonChonHieuLuc(goc, '3d')], ['cay-xanh', 'cap-nuoc']);
  assert.equal(boMonChonHieuLuc(new Set(['cay-xanh']), 'ngam').size, 0); // chỉ chọn nhóm bị ẩn → như chưa chọn
  assert.equal(goc.size, 2); // không sửa Set gốc
  assert.equal(boMonChonHieuLuc(null, 'ngam').size, 0);
  // cayDanhMuc: chọn 'cay-xanh' ở Ngầm → bỏ qua lựa chọn → đủ 4 nhóm hạ tầng
  const c = cayDanhMuc(DS, { boMon: new Set(['cay-xanh']), trangThai: 'tat-ca', cheDoNhin: 'ngam' });
  assert.deepEqual(c.map((n) => n.b), ['thoat-mua', 'cap-nuoc', 'dien-trung-the', 'chieu-sang']);
});

test('demBoMon: số mục theo bộ môn (mọi trạng thái), chỉ các nhóm đang hiện', () => {
  const d = demBoMon(DS, '3d');
  assert.deepEqual(Object.keys(d), [...THU_TU_BO_MON]);
  assert.equal(d['cap-nuoc'], 4);
  assert.equal(d['cay-xanh'], 2);
  assert.equal(d['mat-nuoc'], 0);
  assert.deepEqual(Object.keys(demBoMon(DS, 'ngam')), boMonHienTheoCheDo('ngam'));
  assert.deepEqual(demBoMon(null, '3d')['cap-nuoc'], 0);
});

test('nhanNutBoMon: Tất cả bộ môn / tên / "n bộ môn"', () => {
  assert.equal(nhanNutBoMon(new Set()), 'Tất cả bộ môn');
  assert.equal(nhanNutBoMon(null), 'Tất cả bộ môn');
  assert.equal(nhanNutBoMon(new Set(['cap-nuoc'])), 'Cấp nước');
  assert.equal(nhanNutBoMon(new Set(['cap-nuoc', 'cay-xanh'])), '2 bộ môn');
});
