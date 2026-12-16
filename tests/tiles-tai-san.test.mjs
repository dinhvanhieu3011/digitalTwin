// tai-san.mjs: danh mục tài sản rút gọn + chi tiết theo bộ môn (hồ sơ minh hoạ), nén GLB BIM vào bản dựng.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { lapDanhMuc, diemGiuaTuyen, nenBim, dungTaiSan, ngayVietNam, loiVuotTong, NGUON_BO_MON, TOI_DA_TONG_BIM } from '../server/tiles/tai-san.mjs';
import { docChuKy } from '../server/tiles/ho-so.mjs';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { lotToLocal } from '../src/saban/lots.js';
import { makeTinyNodes, toGlb, addBox, splitGlb } from './helpers/make-glb.mjs';

const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true, maxRetries: 5 }))));
const tmpDir = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'tiles-tai-san-')); TMP.push(d); return d; };
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const exists = p => fs.stat(p).then(() => true, () => false);

let ioP = null;
const io = () => (ioP ??= MeshoptDecoder.ready.then(() => {
  const x = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  x.setLogger(new Logger(Logger.Verbosity.SILENT));
  return x;
}));

const GOC = { lon: 106.81, lat: 20.975 };
const PROJ = makeEllipsoidProjection(GOC.lat, GOC.lon);
const HOM_NAY = '2026-12-15';
const thongSo = { pset: { P: { Reference: 'x' } }, chatLieu: ['Thép'], hangSX: 'Herz Valves UK Ltd', namSX: 2015 };

const den = { ma: 'DEN0000000000000000001', lop: 'IfcLightFixture', loai: 'den', tenLoai: 'CotDen', khoaLoai: 'chieu-sang/CotDen', thongSo, trangThai: 'da-lam',
  dn: null, vatLieu: null, vt: [10.123, 20.456, 1.7891], kt: [2.2, 0.5, 13.3], xoay: 0.5, zMat: 2.3 };
const tuDien = { ...den, ma: 'TD00000000000000000001', loai: 'tu-dien', tenLoai: 'TuDien', khoaLoai: 'chieu-sang/TuDien', vt: [30, 40, 1] };
const van = { ma: 'VAN0000000000000000001', lop: 'IfcValve', loai: 'van', tenLoai: 'Van cổng D250', khoaLoai: 'cap-nuoc/Van cổng D250', thongSo, trangThai: 'dang-lam',
  dn: 250, vatLieu: 'Gang', vt: [5, 6, 0.9], kt: [0.4, 0.6, 0.8], xoay: 0, zMat: 2.1 };
const co = { ma: 'CO00000000000000000001', lop: 'IfcPipeFitting', loai: 'co', tenLoai: 'Tee', khoaLoai: 'cap-nuoc/Tee', thongSo, trangThai: 'da-lam',
  truc: [[0, 0, 1], [0.3, 0, 1]], banKinh: 0.1, dai: 0.3, caoDoDay: 0.9 };
const ong1 = { ma: 'X#1', lop: 'IfcPipeSegment', loai: 'ong', tenLoai: 'HDPE_DN225', khoaLoai: 'cap-nuoc/HDPE_DN225', thongSo, trangThai: 'da-lam', dn: 225, vatLieu: 'HDPE',
  truc: [[0, 0, 1.2], [12, 0, 1.2]], banKinh: 0.1125, dai: 12, caoDoDay: 1.0925 };
const ong2 = { ...ong1, ma: 'X#2', truc: [[12, 0, 1.2], [20.5, 0, 1.1]], dai: 8.5, caoDoDay: 0.9875 };
const hoGa = { ma: 'HG00000000000000000001', lop: 'IfcBuildingElementProxy', loai: 'ho-ga', tenLoai: 'HoGaTham_TNM_D1000', khoaLoai: 'thoat-mua/HoGaTham_TNM_D1000', thongSo,
  trangThai: 'chua-lam', dn: 1000, vatLieu: 'BTCT', vt: [-3, -4, -0.5], kt: [1.5, 1.5, 2.5], xoay: 0, zMat: 2.4 };
const cay = { ma: 'CAY0000000000000000001', lop: 'IfcBuildingElementProxy', loai: 'cay', tenLoai: 'Cây xanh vỉa hè', khoaLoai: 'cay-xanh/Cây xanh vỉa hè', thongSo,
  trangThai: 'chua-lam', vt: [50, 60, 2.4], kt: [9, 9, 10], xoay: 0, zMat: 2.4 };
const bui = { ...cay, ma: 'BUI0000000000000000001', loai: 'bui', tenLoai: 'Bụi' };
const kenh = { ma: 'KENH000000000000000001', lop: 'IfcBuildingElementProxy', loai: 'kenh', ten: 'Kênh 1', tenLoai: 'Kênh 1', khoaLoai: 'mat-nuoc/Kênh 1', thongSo,
  trangThai: 'da-lam', vt: [100, 0, 0], kt: [20, 100, 2.1], xoay: 0, vanh: [[90, -50], [110.004, -50], [110, 50], [90, 50], [90, -50]], dienTich: 2000.5, chuVi: 240, caoDo: 2.1 };
const kenhHaiPhan = { ...kenh, ma: 'KENH000000000000000008', ten: 'Kênh 8', tenLoai: 'Kênh 8', khoaLoai: 'mat-nuoc/Kênh 8', vt: [80, 15, 0], kt: [160, 40, 2.1],
  vanh: [[0, -5], [100, -5], [100, 5], [0, 5], [0, -5]], vanhPhu: [[[140, 25], [160.004, 25], [160, 35], [140, 35], [140, 25]]], dienTich: 1200, chuVi: 280 };

const haTang = () => ({
  'thoat-mua': { doiTuong: [hoGa], boQua: 0 },
  'cap-nuoc': { doiTuong: [van, co, ong2, ong1], boQua: 0 },
  'chieu-sang': { doiTuong: [tuDien, den], boQua: 0 },
  'cay-xanh': { doiTuong: [cay, bui], boQua: 0 },
  'mat-nuoc': { doiTuong: [kenh], boQua: 0 },
});
const LO = { id: 'lo-1', ma: 'HT-08', geom: { type: 'Polygon', coordinates: [[[106.809, 20.974], [106.81, 20.974], [106.81, 20.9748], [106.809, 20.9748], [106.809, 20.974]]] } };
const canh = () => ({
  lo: [LO],
  thuVien: [{ id: 'mh-1', file: 'a'.repeat(64) + '.glb' }],
  congTrinh: [{ id: 'ct-1', moHinh: 'mh-1', thuocTinh: { lo: 'HT-08' } }, { id: 'ct-2', moHinh: 'mh-1', thuocTinh: { lo: 'CN-01' } }],
});
const bang = () => ({ congTrinh: [
  { ma: 'HT-08', ten: 'Trạm biến áp', congNang: 'dien', moHinh: 'mh-1', nguon: 'minh-hoa' },
  { ma: 'HT-09', ten: 'Không mô hình', congNang: 'khac', moHinh: null, nguon: 'minh-hoa' },
  { ma: 'HT-10', ten: 'Mẫu không có', congNang: 'khac', moHinh: 'mh-x', nguon: 'minh-hoa' },
], diem: [] });
const bimMap = () => new Map([['chieu-sang/CotDen', 'chieu-sang--cotden-1.glb'], ['mat-nuoc/Kênh 1', 'mat-nuoc--kenh-1.glb']]);
const lap = (o = {}) => lapDanhMuc({ haTang: haTang(), bimDm: bimMap(), bang: bang(), canh: canh(), proj: PROJ, homNay: HOM_NAY, chuKy: docChuKy(null), ...o });
const theoK = (dm, k) => dm.taiSan.find(m => m.k === k);

test('NGUON_BO_MON: bộ môn → tệp IFC, kể cả mặt nước', () => {
  assert.equal(NGUON_BO_MON['cap-nuoc'], '04_CapNuoc.ifc');
  assert.equal(NGUON_BO_MON['cay-xanh'], '02_CayXanh.ifc');
  assert.equal(NGUON_BO_MON['mat-nuoc'], '04_HoDieuHoa_Kenh.ifc');
  assert.equal(Object.keys(NGUON_BO_MON).length, 10);
});

test('lapDanhMuc: điểm, tuyến gộp đoạn #n, bỏ co / bụi; điểm có v 3 số (0,01 m), tuyến không v', () => {
  const { danhMuc } = lap();
  assert.equal(danhMuc.phienBan, 1);
  assert.equal(danhMuc.homNay, HOM_NAY);
  assert.deepEqual(danhMuc.nguon, NGUON_BO_MON);
  const ks = danhMuc.taiSan.map(m => m.k);
  for (const o of [den, tuDien, van, hoGa, cay, kenh]) assert.ok(ks.includes('ifc:' + o.ma), o.ma);
  assert.ok(ks.includes('ifc:X'));
  assert.ok(!ks.some(k => k.includes('#')));
  assert.ok(!ks.includes('ifc:' + co.ma), 'không có co');
  assert.ok(!ks.includes('ifc:' + bui.ma), 'không có bụi');
  const x = theoK(danhMuc, 'ifc:X');
  assert.equal(x.d, 20.5);
  assert.equal(x.v, undefined);
  assert.deepEqual(x.g, [10.25, 0], 'tuyến: điểm giữa theo chiều dài (bay tới từ danh sách bảo trì)');
  assert.equal(x.b, 'cap-nuoc');
  assert.equal(x.l, 'ong');
  assert.equal(x.kl, 'cap-nuoc/HDPE_DN225');
  for (const m of danhMuc.taiSan) {
    if (m.l === 'ong' || m.l === 'ong-luon' || m.l === 'cong') continue;
    assert.ok(Array.isArray(m.v) && m.v.length === 3 && m.v.every(Number.isFinite), m.k);
  }
  const d = theoK(danhMuc, 'ifc:' + den.ma);
  assert.deepEqual(d.v, [10.12, 20.46, 1.79]);
  assert.equal(d.b, 'chieu-sang');
  assert.equal(d.l, 'den');
  assert.equal(d.t, 'CotDen');
  assert.equal(d.s, 'da-lam');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(d.n) && /^\d{4}-\d{2}-\d{2}$/.test(d.h), JSON.stringify(d));
  assert.ok(['tot', 'can-kiem-tra', 'qua-han'].includes(d.tt));
  // chưa lắp: không ngày lập / hạn (khoá vắng), tình trạng 'chua-lap'
  const hg = theoK(danhMuc, 'ifc:' + hoGa.ma);
  assert.equal(hg.tt, 'chua-lap');
  assert.ok(!('n' in hg) && !('h' in hg));
});

test('diemGiuaTuyen: điểm giữa theo chiều dài qua nhiều đoạn / nhiều đỉnh; không có trục → null', () => {
  assert.deepEqual(diemGiuaTuyen([{ truc: [[0, 0, 1], [10, 0, 1]] }]), [5, 0]);
  assert.deepEqual(diemGiuaTuyen([{ truc: [[0, 0], [2, 0]] }, { truc: [[2, 0], [2, 6]] }]), [2, 2]);
  assert.deepEqual(diemGiuaTuyen([{ truc: [[0, 0], [0, 4], [3, 4]] }]), [0, 3.5]);
  assert.equal(diemGiuaTuyen([{ truc: null }, {}]), null);
  assert.deepEqual(diemGiuaTuyen([{ truc: [[1, 1], [1, 1]] }]), [1, 1]);
});

test('lapDanhMuc: thứ tự theo bộ môn (FILE_HA_TANG) rồi theo k, công trình cuối', () => {
  const { danhMuc } = lap();
  const bs = [...new Set(danhMuc.taiSan.map(m => m.b))];
  assert.deepEqual(bs, ['thoat-mua', 'cap-nuoc', 'chieu-sang', 'cay-xanh', 'mat-nuoc', 'cong-trinh']);
  const cn = danhMuc.taiSan.filter(m => m.b === 'cap-nuoc').map(m => m.k);
  assert.deepEqual(cn, [...cn].sort());
  const cs = danhMuc.taiSan.filter(m => m.b === 'chieu-sang').map(m => m.k);
  assert.deepEqual(cs, ['ifc:' + den.ma, 'ifc:' + tuDien.ma]);
});

test('lapDanhMuc: kênh có vanh, ten; chiTiet mat-nuoc có dienTich, nguon IFC', () => {
  const { danhMuc, chiTiet } = lap();
  const k = theoK(danhMuc, 'ifc:' + kenh.ma);
  assert.equal(k.b, 'mat-nuoc');
  assert.equal(k.ten, 'Kênh 1');
  assert.deepEqual(k.vanh[1], [110, -50]);
  assert.equal(k.vanh.length, 5);
  const ct = chiTiet['mat-nuoc']['ifc:' + kenh.ma];
  assert.equal(ct.dienTich, 2000.5);
  assert.equal(ct.chuVi, 240);
  assert.equal(ct.caoDo, 2.1);
  assert.equal(ct.nguon, '04_HoDieuHoa_Kenh.ifc');
  assert.equal(ct.hoSo.viec[0].viec, 'Vớt rác');
});

test('lapDanhMuc: kênh nhiều phần — vanh phần lớn + vanhPhu (0,01 m); một phần không có vanhPhu; số đo cả phần tử', () => {
  const ht = haTang();
  ht['mat-nuoc'].doiTuong.push(kenhHaiPhan);
  const { danhMuc, chiTiet } = lap({ haTang: ht });
  const k = theoK(danhMuc, 'ifc:' + kenhHaiPhan.ma);
  assert.equal(k.vanh.length, 5);
  assert.deepEqual(k.vanhPhu, [[[140, 25], [160, 25], [160, 35], [140, 35], [140, 25]]]);
  assert.equal(theoK(danhMuc, 'ifc:' + kenh.ma).vanhPhu, undefined);
  const ct = chiTiet['mat-nuoc']['ifc:' + kenhHaiPhan.ma];
  assert.equal(ct.dienTich, 1200);
  assert.equal(ct.chuVi, 280);
  assert.deepEqual(ct.kt, [160, 40, 2.1]);
});

test('lapDanhMuc: chiTiet theo bộ môn — thông số, hồ sơ đầy đủ, trường vắng không ghi; tuyến caoDoDay = min', () => {
  const { chiTiet } = lap();
  const v = chiTiet['cap-nuoc']['ifc:' + van.ma];
  assert.deepEqual(v.thongSo, thongSo);
  assert.deepEqual(v.kt, [0.4, 0.6, 0.8]);
  assert.equal(v.dn, 250);
  assert.equal(v.vatLieu, 'Gang');
  assert.equal(v.zMat, 2.1);
  assert.equal(v.nguon, '04_CapNuoc.ifc');
  assert.equal(v.lop, 'IfcValve');
  assert.ok(Array.isArray(v.hoSo.lichSu) && v.hoSo.viec.length > 0);
  const d = chiTiet['chieu-sang']['ifc:' + den.ma];
  assert.ok(!('dn' in d) && !('vatLieu' in d), 'null → không ghi');
  assert.ok(d.hoSo.den);
  const x = chiTiet['cap-nuoc']['ifc:X'];
  assert.equal(x.caoDoDay, 0.9875);
  assert.ok(!('kt' in x) && !('xoay' in x));
  assert.equal(x.hoSo.viec[0].viec, 'Kiểm tra');
  assert.ok(!chiTiet['cap-nuoc']['ifc:' + co.ma]);
});

test('lapDanhMuc: chiTiet tuyến có truc (mỗi đoạn #n một mảng đỉnh, 0,01 m) + banKinh lớn nhất; danh mục không có truc / banKinh', () => {
  const { danhMuc, chiTiet } = lap();
  const x = chiTiet['cap-nuoc']['ifc:X'];
  // đoạn theo thứ tự #n tăng dần (đầu vào ong2 trước ong1)
  assert.deepEqual(x.truc, [[[0, 0, 1.2], [12, 0, 1.2]], [[12, 0, 1.2], [20.5, 0, 1.1]]]);
  assert.equal(x.banKinh, 0.11);
  const m = theoK(danhMuc, 'ifc:X');
  assert.ok(!('truc' in m) && !('banKinh' in m), 'danh mục gọn');
  for (const mm of danhMuc.taiSan) assert.ok(!('truc' in mm), mm.k);
  // làm tròn 0,01 m; đoạn trục hỏng bị bỏ; banKinh = lớn nhất
  const ht = haTang();
  ht['thoat-mua'].doiTuong.push(
    { ...ong1, ma: 'C#1', loai: 'cong', khoaLoai: 'thoat-mua/C', truc: [[1.234, 2.345, -0.4567], [5.001, 2.349, -0.4]], banKinh: 1.626 },
    { ...ong1, ma: 'C#2', loai: 'cong', khoaLoai: 'thoat-mua/C', truc: [[5, 2, -0.4], [9, 2, -0.5]], banKinh: 1.7853 },
    { ...ong1, ma: 'C#3', loai: 'cong', khoaLoai: 'thoat-mua/C', truc: null, banKinh: 9 },
  );
  const c = lap({ haTang: ht }).chiTiet['thoat-mua']['ifc:C'];
  assert.deepEqual(c.truc, [[[1.23, 2.35, -0.46], [5, 2.35, -0.4]], [[5, 2, -0.4], [9, 2, -0.5]]]);
  assert.equal(c.banKinh, 1.79);
  // điểm không có truc
  assert.ok(!('truc' in chiTiet['cap-nuoc']['ifc:' + van.ma]) && !('banKinh' in chiTiet['cap-nuoc']['ifc:' + van.ma]));
});

test('lapDanhMuc: chiTiet tuyến có zMat của đoạn gần điểm giữa g nhất; không đoạn nào có zMat → vắng', () => {
  const ht = haTang();
  // X#1 (0..12) trung điểm 6, X#2 (12..20,5) trung điểm 16,25; g = 10,25 → gần X#1 hơn
  ht['cap-nuoc'].doiTuong = [van, { ...ong1, zMat: 2.6 }, { ...ong2, zMat: 3.4 }];
  assert.equal(lap({ haTang: ht }).chiTiet['cap-nuoc']['ifc:X'].zMat, 2.6);
  // g nằm trên đoạn X#2 → zMat của X#2
  ht['cap-nuoc'].doiTuong = [van, { ...ong1, truc: [[0, 0, 1], [2, 0, 1]], dai: 2, zMat: 2.6 }, { ...ong2, zMat: 3.4 }];
  assert.equal(lap({ haTang: ht }).chiTiet['cap-nuoc']['ifc:X'].zMat, 3.4);
  // một đoạn thiếu zMat → lấy đoạn còn lại
  ht['cap-nuoc'].doiTuong = [van, ong1, { ...ong2, zMat: 3.4 }];
  assert.equal(lap({ haTang: ht }).chiTiet['cap-nuoc']['ifc:X'].zMat, 3.4);
  assert.ok(!('zMat' in lap().chiTiet['cap-nuoc']['ifc:X']));
});

test('lapDanhMuc: cống có GLB phần tử — mục có bim "phan-tu/<tệp>", chiTiet có bimGoc; loại điểm / cống không có → không', () => {
  const ht = haTang();
  const cong = { ...ong1, ma: 'CN#1', loai: 'cong', tenLoai: 'CongNgang_So11', khoaLoai: 'thoat-mua/CongNgang_So11', dn: 3252 };
  ht['thoat-mua'].doiTuong.push(cong, { ...cong, ma: 'CN#2' }, { ...cong, ma: 'CK', tenLoai: 'Cong:D1000' });
  const ptDm = new Map([['ifc:CN', { tep: 'thoat-mua--congngang-so11-1.glb', goc: [1.234, 2.345, -1.56] }]]);
  const { danhMuc, chiTiet } = lap({ haTang: ht, phanTuDm: ptDm });
  assert.equal(theoK(danhMuc, 'ifc:CN').bim, 'phan-tu/thoat-mua--congngang-so11-1.glb');
  assert.deepEqual(chiTiet['thoat-mua']['ifc:CN'].bimGoc, [1.234, 2.345, -1.56]);
  assert.ok(!('bim' in theoK(danhMuc, 'ifc:CK')) && !('bimGoc' in chiTiet['thoat-mua']['ifc:CK']));
  assert.ok(!('bimGoc' in chiTiet['thoat-mua']['ifc:' + hoGa.ma]));
});

test('lapDanhMuc: lô từ bảng công trình đặc biệt — bim /mo-hinh/, cd chỗ đặt, v = tâm lô, chỉ dòng có mẫu trong thư viện', () => {
  const { danhMuc, chiTiet } = lap();
  const lo = theoK(danhMuc, 'lo:HT-08');
  assert.ok(lo);
  assert.equal(lo.b, 'cong-trinh');
  assert.equal(lo.l, 'dien');
  assert.equal(lo.t, 'Trạm biến áp');
  assert.equal(lo.ten, 'Trạm biến áp');
  assert.equal(lo.bim, '/mo-hinh/' + 'a'.repeat(64) + '.glb');
  assert.deepEqual(lo.cd, ['ct-1']);
  assert.equal(lo.s, 'dang-lam');
  const [cx, cy] = lotToLocal(LO, PROJ).center;
  assert.deepEqual(lo.v, [Math.round(cx * 100) / 100, Math.round(cy * 100) / 100, 0]);
  assert.ok(!theoK(danhMuc, 'lo:HT-09'), 'không moHinh');
  assert.ok(!theoK(danhMuc, 'lo:HT-10'), 'mẫu không có trong thư viện');
  assert.ok(chiTiet['cong-trinh']['lo:HT-08'].hoSo);
  assert.equal(chiTiet['cong-trinh']['lo:HT-08'].hoSo.viec[0].viec, 'Kiểm tra định kỳ', 'công năng điện → nhóm dien');
  // trạng thái: hien-trang → da-lam, chua-gpmb → chua-lam
  const b2 = { congTrinh: [{ ma: 'HT-08', ten: 'a', congNang: 'dien', moHinh: 'mh-1', nguon: 'hien-trang' }], diem: [] };
  assert.equal(theoK(lap({ bang: b2 }).danhMuc, 'lo:HT-08').s, 'da-lam');
  const b3 = { congTrinh: [{ ma: 'HT-08', ten: 'a', congNang: 'dien', moHinh: 'mh-1', nguon: 'minh-hoa', hienTrang: 'chua-gpmb' }], diem: [] };
  assert.equal(theoK(lap({ bang: b3 }).danhMuc, 'lo:HT-08').s, 'chua-lam');
});

test('lapDanhMuc: bim = tệp đã ghi của khoá loại; khoá loại không có → không trỏ tệp (vắng)', () => {
  const { danhMuc } = lap();
  assert.equal(theoK(danhMuc, 'ifc:' + den.ma).bim, 'chieu-sang--cotden-1.glb');
  assert.equal(theoK(danhMuc, 'ifc:' + kenh.ma).bim, 'mat-nuoc--kenh-1.glb');
  assert.equal(theoK(danhMuc, 'ifc:' + tuDien.ma).bim ?? null, null);
  assert.equal(theoK(danhMuc, 'ifc:' + van.ma).bim ?? null, null);
  assert.ok(!('bim' in theoK(danhMuc, 'ifc:' + tuDien.ma)));
  // không có bản đồ BIM (dự án chưa xuất bim/) → mọi mục IFC không có bim
  const { danhMuc: d2 } = lap({ bimDm: null });
  assert.ok(d2.taiSan.filter(m => m.k.startsWith('ifc:')).every(m => m.bim == null));
});

test('lapDanhMuc: chạy hai lần cùng homNay → JSON giống hệt', () => {
  const a = lap(), b = lap();
  assert.equal(JSON.stringify(a.danhMuc), JSON.stringify(b.danhMuc));
  assert.equal(JSON.stringify(a.chiTiet), JSON.stringify(b.chiTiet));
});

// ---- nenBim ----
function docVatLieu() {
  const doc = makeTinyNodes();
  const mat = doc.createMaterial('Thep').setBaseColorFactor([0.5, 0.5, 0.5, 0.8]);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setMaterial(mat);
  return doc;
}
/** Lưới sóng n×n (mặt cong: giản lược còn giữ được hình) — đủ lớn để thử nấc giản lược. */
function docLuoi(n = 160) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const P = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i / n * 10, Math.sin(i / 7) * Math.cos(j / 5), j / n * 10);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf));
  doc.createScene('s').addChild(doc.createNode('Luoi').setMesh(doc.createMesh('luoi').addPrimitive(prim)));
  return doc;
}
/** Hộp không hàn (mỗi tam giác 3 đỉnh riêng, pháp tuyến phẳng) như GLB thô của Task 3. */
function docHopKhongHan() {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const mesh = addBox(doc, buf, [1, 2, 3], 'hop');
  const prim = mesh.listPrimitives()[0];
  const pos = prim.getAttribute('POSITION'), idx = prim.getIndices();
  const P = [], N = [];
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < idx.getCount(); i += 3) {
    pos.getElement(idx.getScalar(i), a); pos.getElement(idx.getScalar(i + 1), b); pos.getElement(idx.getScalar(i + 2), c);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.hypot(...n);
    P.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) N.push(n[0] / L, n[1] / L, n[2] / L);
  }
  prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(P.length / 3).map((_, i) => i)).setBuffer(buf));
  doc.createScene('s').addChild(doc.createNode('Hop').setMesh(mesh));
  return doc;
}

async function srcBim(docs) {
  const src = await tmpDir();
  const loai = {};
  for (const [khoa, tep, doc] of docs) {
    await fs.writeFile(path.join(src, tep), await toGlb(doc));
    loai[khoa] = { tep, nguon: 'x.ifc', ma: 'm', soPhanTu: 1, tamGiac: 12, kt: [1, 1, 1], boPhan: [] };
  }
  return { src, bimDm: { ngayXuat: HOM_NAY, loai, loi: [] } };
}

test('nenBim: GLB ra là glTF nhị phân nén meshopt, giữ tên node, màu sRGB → tuyến tính, hai mặt', async () => {
  const { src, bimDm } = await srcBim([['cap-nuoc/Van', 'cap-nuoc--van-1.glb', docVatLieu()]]);
  const out = await tmpDir();
  const r = await nenBim({ srcDir: src, outDir: out, bimDm });
  assert.deepEqual([...r.tep], [['cap-nuoc/Van', 'cap-nuoc--van-1.glb']]);
  assert.deepEqual(r.loi, []);
  const buf = await fs.readFile(path.join(out, 'cap-nuoc--van-1.glb'));
  assert.equal(r.bytes, buf.length);
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'glTF');
  const { json } = splitGlb(buf);
  assert.ok(json.extensionsUsed.includes('EXT_meshopt_compression'));
  assert.deepEqual(json.nodes.map(n => n.name).sort(), ['Cay', 'Diem', 'Khu', 'Mai', 'Tuong']);
  const doc = await (await io()).readBinary(buf);
  const mats = doc.getRoot().listMaterials();
  assert.ok(mats.length >= 1);
  for (const m of mats) {
    const [cr, cg, cb, ca] = m.getBaseColorFactor();
    for (const c of [cr, cg, cb]) assert.ok(Math.abs(c - 0.2140) < 1e-3, `tuyến tính: ${c}`);
    assert.equal(ca, 0.8, 'alpha giữ nguyên');
    assert.equal(m.getDoubleSided(), true);
  }
});

test('nenBim: đỉnh trùng (pháp tuyến phẳng) được hàn — bỏ NORMAL, hộp 36 đỉnh → 8', async () => {
  const { src, bimDm } = await srcBim([['thoat-mua/Hop', 'thoat-mua--hop-1.glb', docHopKhongHan()]]);
  const out = await tmpDir();
  const r = await nenBim({ srcDir: src, outDir: out, bimDm });
  assert.equal(r.tep.size, 1);
  const doc = await (await io()).read(path.join(out, 'thoat-mua--hop-1.glb'));
  const prims = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives());
  assert.equal(prims.length, 1);
  assert.equal(prims[0].getAttribute('NORMAL'), null);
  assert.equal(prims[0].getAttribute('POSITION').getCount(), 8);
  assert.equal(prims[0].getIndices().getCount(), 36);
  // primitive không vật liệu → vật liệu mặc định hai mặt
  assert.equal(prims[0].getMaterial()?.getDoubleSided(), true);
});

test('nenBim: quá toiDaTep → giản lược theo nấc cho tới khi vừa; vẫn quá → bỏ tệp, ghi loi', async () => {
  const { src, bimDm } = await srcBim([['cap-nuoc/Luoi', 'cap-nuoc--luoi-1.glb', docLuoi()], ['cap-nuoc/Van', 'cap-nuoc--van-1.glb', docVatLieu()]]);
  const o1 = await tmpDir();
  const r1 = await nenBim({ srcDir: src, outDir: o1, bimDm });
  const s1 = (await fs.stat(path.join(o1, 'cap-nuoc--luoi-1.glb'))).size;
  const sv = (await fs.stat(path.join(o1, 'cap-nuoc--van-1.glb'))).size;
  assert.equal(r1.bytes, s1 + sv);
  // trần nhỏ hơn bản đầy đủ của lưới nhưng lớn hơn hộp nhỏ: lưới được giản lược (nhỏ hơn trần), hộp giữ nguyên
  const o2 = await tmpDir();
  const tran = Math.floor(s1 * 0.8);
  assert.ok(tran > sv);
  const r2 = await nenBim({ srcDir: src, outDir: o2, bimDm, toiDaTep: tran });
  assert.deepEqual(r2.loi, []);
  const s2 = (await fs.stat(path.join(o2, 'cap-nuoc--luoi-1.glb'))).size;
  assert.ok(s2 <= tran && s2 < s1, `${s2} ≤ ${tran}`);
  // trần 10 byte: mọi tệp bị bỏ
  const o3 = await tmpDir();
  const r3 = await nenBim({ srcDir: src, outDir: o3, bimDm, toiDaTep: 10 });
  assert.equal(r3.tep.size, 0);
  assert.equal(r3.bytes, 0);
  assert.deepEqual(r3.loi.map(l => l.khoa).sort(), ['cap-nuoc/Luoi', 'cap-nuoc/Van']);
  assert.ok(r3.loi.every(l => typeof l.loi === 'string' && l.loi.length > 0));
  assert.deepEqual(await fs.readdir(o3), []);
});

test('nenBim: phanTu (GLB phần tử cống) → <outDir>/phan-tu/<tệp>, Map phanTu k → { tep, goc }; tổng tính chung', async () => {
  const { src, bimDm } = await srcBim([['cap-nuoc/Van', 'cap-nuoc--van-1.glb', docVatLieu()]]);
  await fs.mkdir(path.join(src, 'phan-tu'));
  await fs.writeFile(path.join(src, 'phan-tu', 'thoat-mua--cong-1.glb'), await toGlb(docHopKhongHan()));
  bimDm.phanTu = {
    'ifc:CN': { tep: 'thoat-mua--cong-1.glb', goc: [1, 2, -1.5], kt: [1, 3, 2], boMon: 'thoat-mua' },
    'ifc:THIEU': { tep: 'thoat-mua--thieu-1.glb', goc: [0, 0, 0], boMon: 'thoat-mua' },
    'ifc:LA': { tep: '../x.glb', goc: [0, 0, 0], boMon: 'thoat-mua' },
    'ifc:KHONG_GOC': { tep: 'thoat-mua--cong-1.glb', boMon: 'thoat-mua' },
  };
  const out = await tmpDir();
  const r = await nenBim({ srcDir: src, outDir: out, bimDm });
  assert.deepEqual([...r.phanTu], [['ifc:CN', { tep: 'thoat-mua--cong-1.glb', goc: [1, 2, -1.5] }]]);
  assert.deepEqual(r.loi.map(l => l.khoa).sort(), ['ifc:KHONG_GOC', 'ifc:LA', 'ifc:THIEU']);
  const b = await fs.readFile(path.join(out, 'phan-tu', 'thoat-mua--cong-1.glb'));
  assert.ok(splitGlb(b).json.extensionsUsed.includes('EXT_meshopt_compression'));
  const sv = (await fs.stat(path.join(out, 'cap-nuoc--van-1.glb'))).size;
  assert.equal(r.bytes, sv + b.length);
});

test('nenBim: tổng quá toiDaTong → ném lỗi nêu 60 MB; tệp nguồn thiếu / tên tệp lạ → loi', async () => {
  const { src, bimDm } = await srcBim([['cap-nuoc/Van', 'cap-nuoc--van-1.glb', docVatLieu()]]);
  // thông điệp nêu trần thật; trần mặc định → 'vượt 60 MB'
  await assert.rejects(nenBim({ srcDir: src, outDir: await tmpDir(), bimDm, toiDaTong: 2 ** 19 / 1024 }), /^Error: bim: tổng [\d.]+ MB vượt 0\.000488 MB$/);
  assert.equal(TOI_DA_TONG_BIM, 60 * 2 ** 20);
  assert.equal(loiVuotTong(61.24 * 2 ** 20, TOI_DA_TONG_BIM).message, 'bim: tổng 61.2 MB vượt 60 MB');
  bimDm.loai['cap-nuoc/Thieu'] = { tep: 'cap-nuoc--thieu-1.glb' };
  bimDm.loai['cap-nuoc/La'] = { tep: '../ngoai.glb' };
  const r = await nenBim({ srcDir: src, outDir: await tmpDir(), bimDm });
  assert.deepEqual([...r.tep.keys()], ['cap-nuoc/Van']);
  assert.deepEqual(r.loi.map(l => l.khoa).sort(), ['cap-nuoc/La', 'cap-nuoc/Thieu']);
});

// ---- dungTaiSan ----
async function duAnBim({ bim = true, chuKy = null } = {}) {
  const root = await tmpDir();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.mkdir(dir, { recursive: true });
  if (bim) {
    const { src, bimDm } = await srcBim([['chieu-sang/CotDen', 'chieu-sang--cotden-1.glb', docVatLieu()]]);
    await fs.cp(src, path.join(dir, 'bim'), { recursive: true });
    await fs.writeFile(path.join(dir, 'bim', 'danh-muc.json'), JSON.stringify(bimDm));
  }
  if (chuKy != null) await fs.writeFile(path.join(dir, 'chu-ky-bao-tri.json'), chuKy);
  return root;
}
const NGAY_DUNG = '2026-12-15T08:30:00.000Z';
const dung = (root, outDir, o = {}) => dungTaiSan({ dataRoot: root, duAn: 'mau', outDir, haTang: haTang(), bang: bang(), canh: canh(), proj: PROJ, ngayDung: NGAY_DUNG, log: () => {}, ...o });

test('dungTaiSan: ghi tai-san/danh-muc.json, chi-tiet-<bộ môn>.json, bim/*.glb; meta.taiSan đếm điểm / tuyến / km / lô', async () => {
  const root = await duAnBim();
  const out = await tmpDir();
  const logs = [];
  const m = await dung(root, out, { log: x => logs.push(x) });
  assert.equal(m.homNay, '2026-12-15');
  assert.equal(m.diem, 6, 'đèn, tủ điện, van, hố ga, cây, kênh');
  assert.equal(m.tuyen, 1);
  assert.equal(m.kmTuyen, 0);
  assert.equal(m.lo, 1);
  assert.equal(m.bim.tep, 1);
  assert.ok(m.bim.bytes > 0);
  assert.deepEqual(m.bim.loi, []);
  const dm = await readJson(path.join(out, 'tai-san', 'danh-muc.json'));
  assert.equal(dm.homNay, '2026-12-15');
  assert.equal(theoK(dm, 'ifc:' + den.ma).bim, 'chieu-sang--cotden-1.glb');
  assert.equal(theoK(dm, 'ifc:' + tuDien.ma).bim ?? null, null);
  assert.deepEqual((await fs.readdir(path.join(out, 'tai-san'))).sort(),
    ['chi-tiet-cap-nuoc.json', 'chi-tiet-cay-xanh.json', 'chi-tiet-chieu-sang.json', 'chi-tiet-cong-trinh.json', 'chi-tiet-mat-nuoc.json', 'chi-tiet-thoat-mua.json', 'danh-muc.json']);
  assert.ok((await readJson(path.join(out, 'tai-san', 'chi-tiet-cap-nuoc.json')))['ifc:' + van.ma].thongSo);
  assert.deepEqual(await fs.readdir(path.join(out, 'bim')), ['chieu-sang--cotden-1.glb']);
  assert.ok(logs.some(l => l.startsWith('tài sản: 6 điểm, 1 tuyến, 1 công trình; BIM 1 tệp,')), logs.join('\n'));
});

test('dungTaiSan: homNay = ngày dựng theo giờ Việt Nam (18:30Z hôm trước = 01:30 ICT hôm nay)', async () => {
  assert.equal(ngayVietNam('2026-12-14T18:30:00.000Z'), '2026-12-15');
  assert.equal(ngayVietNam('2026-12-14T16:59:59.999Z'), '2026-12-14');
  assert.equal(ngayVietNam('2026-12-14T17:00:00.000Z'), '2026-12-15');
  const out = await tmpDir();
  const m = await dung(await duAnBim({ bim: false }), out, { ngayDung: '2026-12-14T18:30:00.000Z' });
  assert.equal(m.homNay, '2026-12-15');
  assert.equal((await readJson(path.join(out, 'tai-san', 'danh-muc.json'))).homNay, '2026-12-15');
});

test('dungTaiSan: không haTang → null, không ghi gì; không bim/ → không thư mục bim, mục IFC không có bim', async () => {
  const out = await tmpDir();
  assert.equal(await dung(await duAnBim(), out, { haTang: null }), null);
  assert.deepEqual(await fs.readdir(out), []);
  const out2 = await tmpDir();
  const m = await dung(await duAnBim({ bim: false }), out2);
  assert.equal(await exists(path.join(out2, 'bim')), false);
  assert.deepEqual(m.bim, { tep: 0, bytes: 0, loi: [] });
  const dm = await readJson(path.join(out2, 'tai-san', 'danh-muc.json'));
  assert.ok(dm.taiSan.filter(x => x.k.startsWith('ifc:')).every(x => x.bim == null));
});

test('dungTaiSan: chu-ky-bao-tri.json ghi đè chu kỳ; hỏng → lỗi nêu tên tệp; bim/danh-muc.json hỏng → lỗi nêu tên tệp', async () => {
  const out = await tmpDir();
  await dung(await duAnBim({ chuKy: JSON.stringify({ den: [{ viec: 'Lau đèn', thang: 3 }] }) }), out);
  const ct = await readJson(path.join(out, 'tai-san', 'chi-tiet-chieu-sang.json'));
  assert.deepEqual(ct['ifc:' + den.ma].hoSo.viec, [{ viec: 'Lau đèn', thang: 3 }]);
  await assert.rejects(dung(await duAnBim({ chuKy: '{hỏng' }), await tmpDir()), /chu-ky-bao-tri\.json/);
  const root = await duAnBim();
  await fs.writeFile(path.join(root, 'du-an', 'mau', 'bim', 'danh-muc.json'), '{hỏng');
  await assert.rejects(dung(root, await tmpDir()), /bim\/danh-muc\.json/);
});
