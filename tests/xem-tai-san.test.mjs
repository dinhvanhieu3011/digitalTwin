import test from 'node:test';
import assert from 'node:assert/strict';
import { taoKhoTaiSan, khoaCua, bimCua, noiDungThe, NHAN_BO_MON_TS, cacVanh } from '../src/xem/tai-san.js';
import { hangDoiTuong } from '../src/xem/che-do-nhin.js';

const DEN = (k, x, y, l = 'den') => ({ k, b: 'chieu-sang', l, t: 'Cột đèn 8 m', v: [x, y, 1.5], s: 'da-lam', n: '2024-03-05', h: '2025-03-05', tt: 'tot' });
const VAN = { k: 'ifc:VAN00001ABCDEFG', b: 'cap-nuoc', l: 'van', t: 'Van cổng DN100', kl: 'x', v: [10, 20, 0.5], s: 'da-lam', n: '2020-01-02', h: '2026-02-03', tt: 'can-kiem-tra' };
const ONG = { k: 'ifc:ONG00001', b: 'cap-nuoc', l: 'ong', t: 'Ống HDPE', d: 35.25, s: 'dang-lam' };
const HO_NHO = { k: 'ifc:HONHO', b: 'mat-nuoc', l: 'ho', ten: 'Hồ nhỏ', vanh: [[0, 0], [10, 0], [10, 10], [0, 10]] };
const HO_LON = { k: 'ifc:HOLON', b: 'mat-nuoc', l: 'ho', ten: 'Hồ lớn', vanh: [[-50, -50], [50, -50], [50, 50], [-50, 50]] };
const LO = { k: 'lo:CT-01', b: 'cong-trinh', l: 'xlnt', t: 'Trạm XLNT', ten: 'Trạm xử lý nước thải', cd: ['ct-1', 'ct-2'], bim: '/mo-hinh/xlnt.glb' };

const DANH_MUC = { phienBan: 1, homNay: '2026-12-15', nguon: { 'cap-nuoc': 'cap-nuoc.ifc' }, taiSan: [DEN('ifc:D1', 100, 100), DEN('ifc:D2', 102, 100), DEN('ifc:D3', 104.5, 100), DEN('ifc:C1', 200, 200, 'cay'), VAN, ONG, HO_NHO, HO_LON, LO] };

const CHI_TIET_CAP_NUOC = {
  'ifc:VAN00001ABCDEFG': {
    thongSo: { pset: {}, chatLieu: ['Gang', 'Thép'], hangSX: 'Herz Valves UK Ltd', namSX: 2015 },
    hoSo: { ngayLap: '2020-01-02', donViLap: 'Công ty ABC', viec: [{ viec: 'Kiểm tra van', thang: 12 }, { viec: 'Bôi trơn', thang: 6 }], lanGanNhat: '2025-02-03', hanKeTiep: '2026-02-03', tinhTrang: 'can-kiem-tra', lichSu: [{ ngay: '2025-02-03', viec: 'Kiểm tra van' }, { ngay: '2024-02-01', viec: 'Bôi trơn' }] },
    kt: [0.4, 0.4, 0.8], zMat: 2.5, dn: 100, lop: 'IfcValve',
  },
};

const kho = (layChiTiet = async () => CHI_TIET_CAP_NUOC) => taoKhoTaiSan(DANH_MUC, { layChiTiet });

test('theoKhoa, theoChoDat, nguonTep, homNay', () => {
  const k = kho();
  assert.equal(k.homNay, '2026-12-15');
  assert.equal(k.theoKhoa('ifc:D1').k, 'ifc:D1');
  assert.equal(k.theoKhoa('khong-co'), null);
  assert.equal(k.theoChoDat('ct-1').k, 'lo:CT-01');
  assert.equal(k.theoChoDat('ct-2').k, 'lo:CT-01');
  assert.equal(k.theoChoDat('ct-9'), null);
  assert.equal(k.nguonTep('cap-nuoc'), 'cap-nuoc.ifc');
  assert.equal(k.nguonTep('xxx'), null);
});

test('timGan: trúng 2 m, trượt 4 m, chọn gần hơn, lọc loại', () => {
  const k = kho();
  assert.equal(k.timGan(100, 102, ['den']).k, 'ifc:D1'); // D1 cách 2 m, D2 cách √8
  assert.equal(k.timGan(100, 104, ['den']), null); // D1 cách 4 m, D2 cách √20 > 3
  assert.equal(k.timGan(101.2, 100, ['den']).k, 'ifc:D2'); // gần D2 hơn D1
  assert.equal(k.timGan(200, 200, ['den']), null); // cây không nằm trong loais
  assert.equal(k.timGan(200, 201, ['den', 'cay']).k, 'ifc:C1');
  assert.equal(k.timGan(100, 104, ['den'], 5).k, 'ifc:D1');
});

test('timGan: hoà → k nhỏ hơn; ô lưới liền kề; bán kính quá lớn bị kẹp', () => {
  const k = taoKhoTaiSan({ homNay: 'x', nguon: {}, taiSan: [DEN('ifc:B', 9, 0), DEN('ifc:A', 11, 0)] }, { layChiTiet: async () => ({}) });
  assert.equal(k.timGan(10, 0, ['den']).k, 'ifc:A'); // hai ô lưới khác nhau, cách đều
  assert.equal(k.timGan(10, 0, ['den'], 500).k, 'ifc:A');
});

test('timMatNuoc: trong / ngoài vành, chồng → nhỏ hơn', () => {
  const k = kho();
  assert.equal(k.timMatNuoc(5, 5).k, 'ifc:HONHO');
  assert.equal(k.timMatNuoc(30, 30).k, 'ifc:HOLON');
  assert.equal(k.timMatNuoc(500, 500), null);
});

test('timMatNuoc: kênh nhiều phần — bấm vào phần phụ (vanhPhu) vẫn chọn kênh; so diện tích theo tổng các phần', () => {
  // KENH8: phần lớn 0..100 × 200..210 (1000 m²) + phần phụ 300..310 × 300..310 (100 m²); HO_PHU nằm trong phần phụ, 6×6 = 36 m²
  const KENH8 = { k: 'ifc:KENH8', b: 'mat-nuoc', l: 'kenh', ten: 'Kênh 8', vanh: [[0, 200], [100, 200], [100, 210], [0, 210]],
    vanhPhu: [[[300, 300], [310, 300], [310, 310], [300, 310]], [[1, 1]]] };
  const HO_PHU = { k: 'ifc:HOPHU', b: 'mat-nuoc', l: 'ho', ten: 'Hồ trong', vanh: [[302, 302], [308, 302], [308, 308], [302, 308]] };
  const k = taoKhoTaiSan({ taiSan: [KENH8, HO_PHU] }, { layChiTiet: async () => ({}) });
  assert.equal(k.timMatNuoc(50, 205).k, 'ifc:KENH8');
  assert.equal(k.timMatNuoc(301, 309).k, 'ifc:KENH8');
  assert.equal(k.timMatNuoc(305, 305).k, 'ifc:HOPHU');
  assert.equal(k.timMatNuoc(200, 250), null);
  assert.equal(cacVanh(KENH8).length, 2); // vành < 3 đỉnh bị bỏ
  assert.deepEqual(cacVanh(HO_NHO), [HO_NHO.vanh]);
  assert.deepEqual(cacVanh({ vanh: null }), []);
});

test('chiTiet: nạp một lần mỗi bộ môn; lỗi → null rồi thử lại', async () => {
  let goi = 0;
  const k = kho(async b => { goi++; assert.equal(b, 'cap-nuoc'); return CHI_TIET_CAP_NUOC; });
  const [a, b] = await Promise.all([k.chiTiet(VAN.k), k.chiTiet(ONG.k)]);
  assert.equal(a.hoSo.ngayLap, '2020-01-02');
  assert.equal(b, null); // khoá không có trong tệp
  await k.chiTiet(VAN.k);
  assert.equal(goi, 1);
  assert.equal(await k.chiTiet('khong-co'), null);

  let lan = 0;
  const k2 = kho(async () => { if (++lan === 1) throw new Error('mạng'); return CHI_TIET_CAP_NUOC; });
  assert.equal(await k2.chiTiet(VAN.k), null);
  assert.equal((await k2.chiTiet(VAN.k)).kt[0], 0.4);
  assert.equal(lan, 2);
});

test('khoaCua', () => {
  assert.equal(khoaCua({ cls: 'ha_tang', row: { ma: 'A#2' } }), 'ifc:A');
  assert.equal(khoaCua({ cls: 'ha_tang', row: { ma: 'A' } }), 'ifc:A');
  assert.equal(khoaCua({ khoa: 'ifc:Z', cls: 'x' }), 'ifc:Z');
  assert.equal(khoaCua({ cls: 'lo' }), null);
  assert.equal(khoaCua(null), null);
});

test('bimCua: glb, lô, ống, cây, không', () => {
  assert.deepEqual(bimCua({ ...VAN, bim: 'van.glb' }, '/b'), { kieu: 'glb', url: '/b/bim/van.glb' });
  assert.deepEqual(bimCua(LO, '/b'), { kieu: 'glb', url: '/mo-hinh/xlnt.glb' });
  // mặt nước: GLB là chính phần tử → không co giãn theo kt
  assert.deepEqual(bimCua({ ...HO_NHO, bim: 'mat-nuoc--ho-nho.glb' }, '/b'), { kieu: 'glb', url: '/b/bim/mat-nuoc--ho-nho.glb', coGian: false });
  assert.deepEqual(bimCua({ ...ONG, bim: '' }, '/b', { dn: 100 }), { kieu: 'ong', dn: 100, dai: 35.25 });
  assert.deepEqual(bimCua({ k: 'ifc:c', b: 'cay-xanh', l: 'cay', bim: null }, '/b'), { kieu: 'cay' });
  assert.deepEqual(bimCua(VAN, '/b'), { kieu: 'khong', lyDo: 'Chưa có mô hình BIM cho loại này' });
  assert.deepEqual(bimCua(null, '/b'), { kieu: 'khong', lyDo: 'Bản dựng chưa có hồ sơ tài sản' });
});

const chuoi = o => JSON.stringify(o);
const dongCua = (nhom, ten) => Object.fromEntries(nhom.dong.filter(([n]) => n === ten));

test('noiDungThe: van', async () => {
  const k = kho();
  const the = noiDungThe({ muc: VAN, chiTiet: await k.chiTiet(VAN.k), row: null, lonLat: [106.123456789, 10.5], nguonTep: 'cap-nuoc.ifc' });
  assert.equal(the.tieuDe, 'Van · Van cổng DN100');
  assert.equal(the.phu, 'VAN00001');
  assert.equal(the.nhom.length, 3);
  const [ts, vt, bt] = the.nhom;
  assert.equal(ts.ten, 'Thông số (IFC)');
  assert.equal(ts.nguon, 'IFC · cap-nuoc.ifc');
  assert.equal(dongCua(ts, 'Hãng sản xuất')['Hãng sản xuất'], 'Herz Valves UK Ltd');
  assert.equal(dongCua(ts, 'Năm sản xuất')['Năm sản xuất'], '2015');
  assert.equal(dongCua(ts, 'Chất liệu')['Chất liệu'], 'Gang, Thép');
  assert.equal(dongCua(ts, 'Đường kính')['Đường kính'], 'DN 100');
  assert.equal(dongCua(ts, 'Kích thước')['Kích thước'], '0,40 × 0,40 × 0,80 m');
  assert.equal(dongCua(ts, 'Lớp IFC')['Lớp IFC'], 'IfcValve');
  assert.equal(dongCua(ts, 'Mã IFC')['Mã IFC'], 'VAN00001ABCDEFG');
  assert.equal(dongCua(ts, 'Trạng thái thi công')['Trạng thái thi công'], 'Đã thi công');
  assert.equal(dongCua(ts, 'Bộ môn')['Bộ môn'], 'Cấp nước');
  assert.equal(vt.ten, 'Vị trí & cao độ');
  assert.equal(dongCua(vt, 'Toạ độ cục bộ')['Toạ độ cục bộ'], '10,00; 20,00 m');
  assert.equal(dongCua(vt, 'Kinh độ')['Kinh độ'], '106,123457');
  assert.equal(dongCua(vt, 'Vĩ độ')['Vĩ độ'], '10,500000');
  assert.equal(dongCua(vt, 'Cao độ mặt đất')['Cao độ mặt đất'], '+2,50 m');
  assert.equal(bt.minhHoa, true);
  assert.equal(bt.nguon, 'minh hoạ');
  assert.equal(dongCua(bt, 'Ngày lắp')['Ngày lắp'], '02/01/2020');
  assert.equal(dongCua(bt, 'Tình trạng')['Tình trạng'], 'Cần kiểm tra');
  assert.equal(dongCua(bt, 'Hạn kế tiếp')['Hạn kế tiếp'], '03/02/2026');
  assert.deepEqual(bt.dong.filter(([n]) => n === 'Chu kỳ').map(d => d[1]), ['Kiểm tra van · 12 tháng', 'Bôi trơn · 6 tháng']);
  assert.deepEqual(bt.dong.slice(-2), [['03/02/2025', 'Kiểm tra van'], ['01/02/2024', 'Bôi trơn']]);
  const s = chuoi(the);
  for (const xau of ['-1', '-9999', 'NaN', 'undefined', 'null']) assert.ok(!s.includes(xau), xau);
});

test('noiDungThe: ống — chiều dài, cao độ đáy, chiều sâu; thiếu → bỏ dòng', () => {
  const the = noiDungThe({
    muc: ONG,
    chiTiet: { dn: 200, caoDoDay: -1.25, zMat: 0.5, hoSo: { ngayLap: null, tinhTrang: 'chua-lap', viec: [], lichSu: [] } },
    row: null, lonLat: null, nguonTep: 'cap-nuoc.ifc',
  });
  const [ts, vt, bt] = the.nhom;
  assert.equal(dongCua(ts, 'Chiều dài')['Chiều dài'], '35,3 m');
  assert.equal(dongCua(vt, 'Cao độ đáy')['Cao độ đáy'], '−1,25 m');
  assert.equal(dongCua(vt, 'Chiều sâu')['Chiều sâu'], '1,75 m');
  assert.equal(dongCua(vt, 'Kinh độ')['Kinh độ'], undefined);
  assert.equal(dongCua(bt, 'Ngày lắp')['Ngày lắp'], 'Chưa lắp');
  assert.equal(dongCua(bt, 'Tình trạng')['Tình trạng'], 'Chưa lắp');
  const s = chuoi(the);
  for (const xau of ['-1', '-9999', 'NaN', 'undefined']) assert.ok(!s.replace('−1,25', '').includes(xau), xau);
});

test('noiDungThe: đèn — công suất, giờ chạy 0, lần thay bóng (ngày), lịch sử 2 dòng', () => {
  const the = noiDungThe({
    muc: DEN('ifc:DENXXXXXXXX', 1, 2), row: null, lonLat: [106, 10], nguonTep: 'cs.ifc',
    chiTiet: { hoSo: { ngayLap: '2024-03-05', viec: [], tinhTrang: 'tot', lichSu: [{ ngay: '2024-09-01', viec: 'Vệ sinh' }, { ngay: '2024-03-05', viec: 'Lắp' }], den: { congSuat: 'LED 150 W', gioChay: 0, lanThayBong: '2025-06-07' } } },
  });
  const bt = the.nhom[2];
  assert.equal(dongCua(bt, 'Công suất')['Công suất'], 'LED 150 W');
  assert.equal(dongCua(bt, 'Giờ chạy')['Giờ chạy'], '0 giờ');
  assert.equal(dongCua(bt, 'Lần thay bóng')['Lần thay bóng'], '07/06/2025');
  // chưa thay bóng (null) → không có dòng
  const chua = noiDungThe({ muc: DEN('ifc:DENY', 1, 2), chiTiet: { hoSo: { den: { congSuat: 'LED 150 W', gioChay: 10, lanThayBong: null } } } });
  assert.equal(chua.nhom.at(-1).dong.some(d => d[0] === 'Lần thay bóng'), false);
  assert.equal(bt.dong.at(-1)[1], 'Lắp');
});

test('noiDungThe: mặt nước và lô', () => {
  const m = noiDungThe({ muc: HO_NHO, chiTiet: { dienTich: 12345.6, chuVi: 400.04, caoDo: 1.5 }, row: null, lonLat: [106, 10], nguonTep: 'mn.ifc' });
  assert.equal(m.tieuDe, 'Hồ điều hoà · Hồ nhỏ');
  const ts = m.nhom[0];
  assert.equal(dongCua(ts, 'Diện tích')['Diện tích'], '12.346 m²');
  assert.equal(dongCua(ts, 'Chu vi')['Chu vi'], '400 m');
  assert.equal(dongCua(ts, 'Cao độ mặt nước')['Cao độ mặt nước'], '+1,50 m');

  const lo = noiDungThe({ muc: LO, chiTiet: null, row: null, lonLat: [106.5, 10.5], nguonTep: null, xy: [3, 4] });
  assert.equal(lo.tieuDe, 'Trạm xử lý nước thải');
  assert.equal(lo.phu, 'CT-01');
  assert.equal(lo.nhom[0].nguon, 'Bảng công trình hạ tầng');
  assert.equal(dongCua(lo.nhom[0], 'Loại')['Loại'], 'Công trình hạ tầng · Xử lý nước thải');
  const vt = lo.nhom.find(n => n.ten === 'Vị trí & cao độ');
  assert.deepEqual(vt.dong.map(d => d[0]), ['Toạ độ cục bộ', 'Kinh độ', 'Vĩ độ']);
  // số âm: dấu trừ '−' như cao độ (không '-')
  const am = noiDungThe({ muc: LO, chiTiet: null, row: null, lonLat: null, nguonTep: null, xy: [-1260.721, -0.004] });
  assert.equal(dongCua(am.nhom.find(n => n.ten === 'Vị trí & cao độ'), 'Toạ độ cục bộ')['Toạ độ cục bộ'], '−1.260,72; 0,00 m');
  assert.ok(!lo.nhom.some(n => n.minhHoa));
});

test('noiDungThe: muc null → như hangDoiTuong', () => {
  const row = { loai: 'van', ten_loai: 'V1', bo_mon: 'cap-nuoc', dn: 100, vat_lieu: 'Gang', cao_do_day: -1.5, trang_thai: 'da-lam', ma: 'A#1' };
  const the = noiDungThe({ muc: null, chiTiet: null, row, lonLat: null, nguonTep: null });
  const h = hangDoiTuong(row);
  assert.equal(the.tieuDe, h.tieuDe);
  assert.equal(the.nhom.length, 1);
  assert.equal(the.nhom[0].nguon, null);
  assert.deepEqual(the.nhom[0].dong, h.dong);
});

test('NHAN_BO_MON_TS', () => {
  assert.equal(NHAN_BO_MON_TS['chieu-sang'], 'Chiếu sáng');
  assert.equal(NHAN_BO_MON_TS['mat-nuoc'], 'Kênh, hồ');
  assert.equal(NHAN_BO_MON_TS['cong-trinh'], 'Công trình hạ tầng');
  assert.equal(NHAN_BO_MON_TS['thoat-mua'], 'Thoát nước mưa');
});

test('diemBay: mặt nước nhiều phần → điểm nằm trong vành lớn nhất; điểm → v; tuyến → g; không có → null', async () => {
  const { diemBay } = await import('../src/xem/tai-san.js');
  const { pointInRing } = await import('../src/geo.js');
  // vành lớn chữ L (tâm hộp bao rơi ra ngoài), phần phụ nhỏ ở xa; v = tâm hộp bao chung, ngoài mọi vành
  const lon = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 100], [0, 100]];
  const phu = [[1000, 1000], [1010, 1000], [1010, 1010], [1000, 1010]];
  const kenh = { k: 'ifc:K', b: 'mat-nuoc', v: [505, 505, 1.2], vanh: lon, vanhPhu: [phu] };
  const p = diemBay(kenh);
  assert.ok(pointInRing(p[0], p[1], lon), `điểm ${p} phải nằm trong vành lớn`);
  // vanh nhỏ hơn vanhPhu → chọn vành có diện tích lớn nhất
  const p2 = diemBay({ b: 'mat-nuoc', vanh: phu, vanhPhu: [lon] });
  assert.ok(pointInRing(p2[0], p2[1], lon));
  assert.deepEqual(diemBay({ k: 'ifc:D', v: [1, 2, 3] }), [1, 2]);
  assert.deepEqual(diemBay({ k: 'ifc:O', g: [4, 5, 6] }), [4, 5]);
  assert.equal(diemBay({ k: 'ifc:X' }), null);
  assert.equal(diemBay(null), null);
});

// ---- nhìn xuyên đối tượng ngầm ----
const CONG = { k: 'ifc:CONG', b: 'thoat-mua', l: 'cong', t: 'CongNgang_So11', d: 54.98, g: [5, 0] };
const CT_CONG = { caoDoDay: -1.84, banKinh: 1.79, truc: [[[0, 0, 0.1], [10, 0, -0.1]]] };
const HG_NGAM = { k: 'ifc:HG1', b: 'thoat-mua', l: 'ho-ga', v: [1, 2, -0.5], s: 'da-lam' };
const CT_HG_NGAM = { kt: [1.5, 1.5, 2], xoay: 0.2, zMat: 2.4 }; // đỉnh 1,5 < 2,4 − 0,3
const CT_HG_NOI = { kt: [1.5, 1.5, 2.8], xoay: 0, zMat: 2.4 };  // đỉnh 2,3 ≥ 2,1

test('laNgam: tuyến luôn ngầm; điểm ngầm khi đỉnh hộp thấp hơn zMat − 0,3; thiếu số liệu / mặt nước / lô / đèn → nổi', async () => {
  const { laNgam } = await import('../src/xem/tai-san.js');
  assert.equal(laNgam(CONG, null), true);
  assert.equal(laNgam({ ...CONG, l: 'ong-luon' }, CT_CONG), true);
  assert.equal(laNgam(ONG, null), true);
  assert.equal(laNgam(HG_NGAM, CT_HG_NGAM), true);
  assert.equal(laNgam(HG_NGAM, CT_HG_NOI), false);
  assert.equal(laNgam(HG_NGAM, { ...CT_HG_NGAM, kt: [1.5, 1.5, 2.6] }), false, 'đỉnh 2,1 = zMat − 0,3 → không ngầm');
  assert.equal(laNgam(HG_NGAM, null), false, 'chưa có chi tiết → chưa biết, coi như nổi');
  assert.equal(laNgam(HG_NGAM, { kt: [1, 1, 1] }), false, 'không zMat');
  assert.equal(laNgam(DEN('ifc:D1', 0, 0), { kt: [0.5, 0.5, 9], zMat: 2.3 }), false);
  assert.equal(laNgam(HO_LON, { caoDo: 1 }), false);
  assert.equal(laNgam(LO, {}), false);
  assert.equal(laNgam(null, null), false);
});

test('doSau: điểm = zMat − đỉnh hộp; tuyến = mặt đất (zMat | caoDoGoc) − (cao độ đáy + 2 × bán kính); nổi / thiếu → null; không âm', async () => {
  const { doSau } = await import('../src/xem/tai-san.js');
  assert.ok(Math.abs(doSau(HG_NGAM, CT_HG_NGAM) - 0.9) < 1e-9);
  assert.equal(doSau(HG_NGAM, CT_HG_NOI), null);
  assert.ok(Math.abs(doSau(CONG, CT_CONG, 2.1) - (2.1 - (-1.84 + 3.58))) < 1e-9);
  assert.equal(doSau(CONG, CT_CONG), null, 'tuyến không zMat, không caoDoGoc → null');
  assert.ok(Math.abs(doSau(CONG, { ...CT_CONG, zMat: 2.5 }, 2.1) - (2.5 - 1.74)) < 1e-9, 'zMat ưu tiên hơn caoDoGoc');
  // không có caoDoDay → đáy = trục thấp nhất − bán kính
  assert.ok(Math.abs(doSau(CONG, { banKinh: 0.5, truc: [[[0, 0, 1], [1, 0, 0.6]]] }, 2.1) - (2.1 - 1.1)) < 1e-9);
  // ống nông hơn mặt đất (đỉnh cao hơn) → 0
  assert.equal(doSau(CONG, { caoDoDay: 2, banKinh: 0.2 }, 2.1), 0);
  assert.equal(doSau(CONG, {}, 2.1), null);
  assert.equal(doSau(CONG, null, 2.1), null);
});

test('cocNgam: cọc đứng của đối tượng ngầm — điểm: tại v, từ zMat xuống đỉnh hộp; tuyến: tại điểm trục gần g nhất, xuống đỉnh ống (dài = doSau)', async () => {
  const { cocNgam } = await import('../src/xem/tai-san.js');
  assert.deepEqual(cocNgam(HG_NGAM, CT_HG_NGAM, 2.1), { x: 1, y: 2, zMat: 2.4, zDinh: 1.5 });
  assert.equal(cocNgam(HG_NGAM, CT_HG_NOI, 2.1), null);
  const c = cocNgam(CONG, CT_CONG, 2.1);
  assert.equal(c.x, 5); assert.equal(c.y, 0); assert.equal(c.zMat, 2.1);
  assert.ok(Math.abs(c.zDinh - (-1.84 + 3.58)) < 1e-9, `đỉnh ống = cao độ đáy + 2 × bán kính: ${c.zDinh}`);
  // g lệch trục → chiếu lên đoạn gần nhất
  const c2 = cocNgam({ ...CONG, g: [20, 3] }, CT_CONG, 2.1);
  assert.equal(c2.x, 10); assert.equal(c2.y, 0);
  // không có caoDoDay → đỉnh = trục thấp nhất + bán kính
  const c3 = cocNgam({ ...CONG, g: [20, 3] }, { banKinh: 1.79, truc: CT_CONG.truc }, 2.1);
  assert.ok(Math.abs(c3.zDinh - (-0.1 + 1.79)) < 1e-9, `${c3.zDinh}`);
  // đỉnh cao hơn mặt đất → cọc dài 0 (zDinh = zMat)
  assert.equal(cocNgam(CONG, { ...CT_CONG, caoDoDay: 3 }, 2.1).zDinh, 2.1);
  assert.equal(cocNgam(CONG, CT_CONG), null, 'tuyến thiếu mặt đất');
  assert.equal(cocNgam(CONG, { banKinh: 1 }, 2.1), null, 'tuyến thiếu trục');
});

test('nhanSau: "sâu X,X m" (một số lẻ); null → null', async () => {
  const { nhanSau } = await import('../src/xem/tai-san.js');
  assert.equal(nhanSau(0.36), 'sâu 0,4 m');
  assert.equal(nhanSau(2), 'sâu 2,0 m');
  assert.equal(nhanSau(null), null);
});

test('lopNgamCua: bộ môn danh mục → mã lớp ngầm (chiếu sáng → điện hạ thế); không có lớp → null', async () => {
  const { lopNgamCua } = await import('../src/xem/tai-san.js');
  assert.equal(lopNgamCua('chieu-sang'), 'dien-ha-the');
  assert.equal(lopNgamCua('thoat-mua'), 'thoat-mua');
  assert.equal(lopNgamCua('thong-tin'), 'thong-tin');
  assert.equal(lopNgamCua('cay-xanh'), null);
  assert.equal(lopNgamCua('mat-nuoc'), null);
  assert.equal(lopNgamCua(undefined), null);
});

test('phaiBoChon: tài sản (cls tai-san, lop tat-ca) không bị bỏ chọn khi đổi chế độ / lớp ngầm', async () => {
  const { phaiBoChon } = await import('../src/xem/che-do-nhin.js');
  assert.equal(phaiBoChon({ cls: 'tai-san', lop: 'tat-ca', khoa: 'ifc:CONG' }, []), false);
  assert.equal(phaiBoChon({ cls: 'tai-san', lop: 'tat-ca', khoa: 'ifc:CONG' }, ['ngam-thoat-mua']), false);
});

// ---- đợt 2: mặt đất thật của tuyến, cống theo GLB phần tử, kết nối hai đầu ----
test('doSau / cocNgam tuyến: dùng chiTiet.zMat (mặt đất thật), thiếu mới lùi về caoDoGoc', async () => {
  const { doSau, cocNgam } = await import('../src/xem/tai-san.js');
  const ct = { ...CT_CONG, zMat: 4.2 };
  assert.ok(Math.abs(doSau(CONG, ct, 2.1) - (4.2 - 1.74)) < 1e-9);
  const c = cocNgam(CONG, ct, 2.1);
  assert.equal(c.zMat, 4.2);
  assert.ok(Math.abs(c.zMat - c.zDinh - (4.2 - 1.74)) < 1e-9);
  assert.equal(cocNgam(CONG, CT_CONG, 2.1).zMat, 2.1);
});

test('noiDungThe: tuyến — "Cao độ mặt đất" và "Chiều sâu" = mặt đất − đỉnh ống (đáy + 2 × bán kính)', () => {
  const the = noiDungThe({ muc: CONG, chiTiet: { caoDoDay: -1.84, banKinh: 1.79, zMat: 4.2, truc: CT_CONG.truc, hoSo: {} } });
  const vt = the.nhom.find(n => n.ten === 'Vị trí & cao độ');
  assert.equal(dongCua(vt, 'Cao độ mặt đất')['Cao độ mặt đất'], '+4,20 m');
  assert.equal(dongCua(vt, 'Chiều sâu')['Chiều sâu'], '2,46 m');
  assert.equal(dongCua(vt, 'Cao độ đáy')['Cao độ đáy'], '−1,84 m');
});

test('bimCua: cống có GLB phần tử (bim "phan-tu/…") → glb không co giãn', () => {
  assert.deepEqual(bimCua({ ...CONG, bim: 'phan-tu/thoat-mua--cong-1.glb' }, '/b', { dn: 3252 }),
    { kieu: 'glb', url: '/b/bim/phan-tu/thoat-mua--cong-1.glb', coGian: false });
});

test('dauTuyen: đầu mút các đoạn không trùng (≤ 0,3 m) đầu mút đoạn khác của cùng tuyến', async () => {
  const { dauTuyen } = await import('../src/xem/tai-san.js');
  assert.deepEqual(dauTuyen({ truc: [[[0, 0, 1], [10, 0, 1]]] }), [[0, 0, 1], [10, 0, 1]]);
  // ba đoạn nối nhau (khe 0,2 m) → chỉ hai đầu ngoài
  assert.deepEqual(dauTuyen({ truc: [[[0, 0, 1], [10, 0, 1]], [[10.2, 0, 1], [20, 0, 1]], [[20, 0.1, 1], [20, 9, 1]]] }), [[0, 0, 1], [20, 9, 1]]);
  // khe 0,5 m → đầu mút riêng
  assert.equal(dauTuyen({ truc: [[[0, 0, 1], [10, 0, 1]], [[10.5, 0, 1], [20, 0, 1]]] }).length, 4);
  // trục nhiều đỉnh: chỉ đỉnh đầu và cuối là đầu mút
  assert.deepEqual(dauTuyen({ truc: [[[0, 0, 1], [5, 5, 1], [10, 0, 1]]] }), [[0, 0, 1], [10, 0, 1]]);
  assert.deepEqual(dauTuyen(null), []);
  assert.deepEqual(dauTuyen({ truc: [[[0, 0]]] }), []);
});

test('ketNoi: hố ga / cửa xả / trạm bơm / van / trụ cứu hoả cùng bộ môn ở đầu mút — bán kính max(kt[0], kt[1]) / 2 + 1 m; kênh / hồ chứa đầu mút', async () => {
  const { ketNoi } = await import('../src/xem/tai-san.js');
  const P = (k, l, x, y, b = 'thoat-mua') => ({ k, b, l, v: [x, y, -1] });
  const ds = [
    P('ifc:HG_A', 'ho-ga', -1.5, 0), P('ifc:HG_B', 'ho-ga', 21.5, 0),  // hai đầu tuyến T (0..20)
    P('ifc:HG_XA', 'ho-ga', 42.5, 0),                                   // cách đầu 40 m 2,5 m > 1,5/2 + 1
    P('ifc:CX', 'cua-xa', 61.9, 0),                                     // kt 3 → bán kính 2,5: cách 1,9 m → có
    P('ifc:VAN_CN', 'van', 80, 0.5, 'cap-nuoc'),                        // khác bộ môn → không
    P('ifc:DEN', 'den', 100, 0),                                        // loại khác → không
    P('ifc:HG_TT', 'ho-ga', 120.8, 0),                                  // không có kt → bán kính 3 m (timGan)
    { k: 'ifc:KENH', b: 'mat-nuoc', l: 'kenh', ten: 'Kênh 2', vanh: [[150, -10], [170, -10], [170, 10], [150, 10]] },
  ];
  const ct = { 'ifc:HG_A': { kt: [1.5, 1.5, 2] }, 'ifc:HG_B': { kt: [1.5, 1.5, 2] }, 'ifc:HG_XA': { kt: [1.5, 1.5, 2] }, 'ifc:CX': { kt: [3, 2, 2] } };
  const kho = taoKhoTaiSan({ taiSan: ds }, { layChiTiet: async () => ct });
  await kho.chiTiet('ifc:HG_A'); // nạp chi tiết bộ môn (như khi chọn tuyến)
  const T = { k: 'ifc:T', b: 'thoat-mua', l: 'cong' };
  const ks = (truc) => ketNoi(kho, T, { truc }).map(m => m.k);
  assert.deepEqual(ks([[[0, 0, 0], [20, 0, 0]]]), ['ifc:HG_A', 'ifc:HG_B'], 'hai đầu hai hố ga');
  assert.deepEqual(ks([[[20, 0, 0], [40, 0, 0]]]), ['ifc:HG_B'], 'một đầu trống (HG_XA ngoài bán kính)');
  assert.deepEqual(ks([[[0, 0, 0], [10, 0, 0]], [[10.1, 0, 0], [20, 0, 0]]]), ['ifc:HG_A', 'ifc:HG_B'], 'nhiều đoạn nối nhau: chỉ hai đầu ngoài');
  assert.deepEqual(ks([[[60, 0, 0], [70, 0, 0]]]), ['ifc:CX'], 'cửa xả bán kính theo kt lớn');
  assert.deepEqual(ks([[[41.76, 0, 0], [41, 9, 0]]]), ['ifc:HG_XA'], 'biên: cách 0,74 ≤ 1,75');
  assert.deepEqual(ks([[[40.7, 0, 0], [40, 9, 0]]]), [], 'biên: cách 1,8 > 1,75');
  assert.deepEqual(ks([[[80, 0, 0], [90, 0, 0]], [[100, 0, 0], [110, 0, 0]]]), [], 'khác bộ môn, khác loại');
  assert.deepEqual(ks([[[118, 0, 0], [130, 0, 0]]]), ['ifc:HG_TT'], 'không kt → 3 m');
  assert.deepEqual(ks([[[0, 0.2, 0], [0, 9, 0]], [[0, -0.2, 0], [0, -9, 0]]]), ['ifc:HG_A'], 'không trùng');
  assert.deepEqual(ks([[[140, 0, 0], [160, 0, 0]]]), ['ifc:KENH'], 'đầu mút nằm trong kênh');
  assert.deepEqual(ketNoi(kho, T, null), []);
  assert.deepEqual(ketNoi(null, T, { truc: [[[0, 0, 0], [20, 0, 0]]] }), []);
});

test('noiDungThe: nhóm "Kết nối" (nguồn suy từ hình học IFC) — tên loại · mã ngắn; khoá của từng dòng', () => {
  const ketNoiDs = [{ k: 'ifc:05Vnpsk9P3Mut6U7viGtht', b: 'thoat-mua', l: 'ho-ga', t: 'HoGaThu_TNM_D400' }, { k: 'ifc:KENH2XXXXXX', b: 'mat-nuoc', l: 'kenh', ten: 'Kênh 2' }];
  const the = noiDungThe({ muc: CONG, chiTiet: { hoSo: {} }, ketNoi: ketNoiDs });
  const kn = the.nhom.find(n => n.ten === 'Kết nối');
  assert.equal(kn.nguon, 'suy từ hình học IFC');
  assert.deepEqual(kn.dong, [['Hố ga', 'HoGaThu_TNM_D400 · 05Vnpsk9'], ['Kênh', 'Kênh 2 · KENH2XXX']]);
  assert.deepEqual(kn.khoa, ['ifc:05Vnpsk9P3Mut6U7viGtht', 'ifc:KENH2XXXXXX']);
  assert.ok(!noiDungThe({ muc: CONG, chiTiet: {} }).nhom.some(n => n.ten === 'Kết nối'));
});
