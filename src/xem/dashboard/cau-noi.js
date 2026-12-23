// Cầu nối 3D ↔ React của Dashboard: kho trạng thái nhỏ + bảng lệnh. Thuần JS (không React) để test được trong Node.
// main.js gắn hàm thật bằng dangKyLenh; React đọc trạng thái qua subscribe/get (hook useCauNoi nằm trong App.jsx).
import { chonKhung } from './khung.js';

// Khung thiết kế (khung.js) theo cửa sổ; Node không có cửa sổ → k2520.
const khungMacDinh = () => (typeof window === 'undefined' ? 'k2520' : chonKhung(window.innerWidth, window.innerHeight));

const MAC_DINH = () => ({
  phanHe: 'tong-quan',
  khung: khungMacDinh(), // 'k2520' | 'k1920' | 'k1440' | 'k1180' | 'k820'; main.js cập nhật khi resize / orientationchange
  loChon: null, // { ma, hang } — hang: hàng thuộc tính của tile lô
  hienTrangLo: null, // { <mã lô>: 'da-san-lap' | 'chua-gpmb' } từ <bản>/hien-trang-lo.json; null khi bản dựng cũ không có
  lopLo: true,  // false khi khoá xem không có quyền lớp lô
  lopBat: { lo: true, nha: true, nhan: true }, // thêm mã của từng lớp thêm
  lopThem: [],  // lớp đưa lên từ trang quản lý: [{ ma, ten, mau }]
  ten: '',
  phu: '',
  thongBao: null,
  nen: 've-tinh',   // 've-tinh' | 'so-do'
  gio: 12,          // giờ trong ngày 0…24
  soDoDuoc: true,   // false khi bản dựng không có lớp mat-phang (nền Sơ đồ)
  trinhDien: false,
  bayDocKenh: false,
  cheDoNhin: '3d',  // '3d' | '2d' | 'ngam' | 'mat-cat' (che-do-nhin.js)
  lopNgam: { 'thoat-mua': true, 'cap-nuoc': true, 'tai-su-dung': true, 'thoat-thai': true, 'dien-trung-the': true, 'dien-ha-the': true, 'thong-tin': true },
  quyHoach: true,   // nạp lớp qh-* (đang làm + chưa làm)
  // { cls: 'ha_tang' | 'tai-san', row?, lop, khoa } — đối tượng đang chọn (lop: lớp tile chứa nó; 'tai-san' luôn lop 'tat-ca'; khoa:
  // khoá hồ sơ tài sản, tai-san.js khoaCua); null khi chọn lô / nhà
  doiTuongChon: null,
  haTang: null,     // meta.json.haTang khi bản dựng có lớp hạ tầng
  matCat: null,     // mặt cắt (task sau)
  taiSan: null,     // { homNay, soMuc } khi bản dựng có tai-san/danh-muc.json; null = bản dựng cũ
  bimMo: null,      // { k } — khung BIM 360° đang mở cho tài sản k
});

export function taoCauNoi(init = {}) {
  let tt = { ...MAC_DINH(), ...init };
  const nguoiNghe = new Set();
  const lenhThat = {};
  const goi = (ten, macDinh) => (...args) => (typeof lenhThat[ten] === 'function' ? lenhThat[ten](...args) : macDinh);
  const lenh = {
    chonLo: goi('chonLo'),
    bayToiLo: goi('bayToiLo', Promise.resolve(false)),
    toMauLo: goi('toMauLo'),
    batLop: goi('batLop'),
    datNen: goi('datNen'),
    datGio: goi('datGio'),
    veToanCanh: goi('veToanCanh'),
    trinhDien: goi('trinhDien'),
    bayDocKenh: goi('bayDocKenh'),
    datCheDoNhin: goi('datCheDoNhin'),
    batLopNgam: goi('batLopNgam'),
    batQuyHoach: goi('batQuyHoach'),
    chonDoiTuong: goi('chonDoiTuong'),
    chiTietTaiSan: goi('chiTietTaiSan', Promise.resolve(null)),
    xemLopThem: goi('xemLopThem', Promise.resolve(null)),
    danhMucTaiSan: goi('danhMucTaiSan', null),
    bayToiTaiSan: goi('bayToiTaiSan', Promise.resolve(false)),
    chonTaiSan: goi('chonTaiSan'),
    xemDuoiDat: goi('xemDuoiDat', Promise.resolve(false)),
    moBim: goi('moBim'),
    dongBim: goi('dongBim'),
    toiCaoDo: goi('toiCaoDo'),
    moNgap: goi('moNgap'),
    dongNgap: goi('dongNgap'),
    ganNgap: goi('ganNgap'),
  };
  return {
    get: () => tt,
    set(patch) {
      let doi = false;
      for (const k of Object.keys(patch ?? {})) if (!Object.is(tt[k], patch[k])) { doi = true; break; }
      if (!doi) return;
      tt = { ...tt, ...patch };
      for (const fn of [...nguoiNghe]) fn();
    },
    subscribe(fn) {
      nguoiNghe.add(fn);
      return () => { nguoiNghe.delete(fn); };
    },
    lenh,
    dangKyLenh(partial) { Object.assign(lenhThat, partial); },
  };
}
