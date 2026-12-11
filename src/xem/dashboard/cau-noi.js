// Cầu nối 3D ↔ React của Dashboard: kho trạng thái nhỏ + bảng lệnh. Thuần JS (không React) để test được trong Node.
// main.js gắn hàm thật bằng dangKyLenh; React đọc trạng thái qua subscribe/get (hook useCauNoi nằm trong App.jsx).

const MAC_DINH = () => ({
  cheDo: 'sa-ban',
  phanHe: 'tong-quan',
  rong: false,
  loChon: null, // { ma, hang } — hang: hàng thuộc tính của tile lô
  lopLo: true,  // false khi khoá xem không có quyền lớp lô
  lopBat: { lo: true, nha: true, xe: true },
  ten: '',
  phu: '',
  thongBao: null,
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
    doiCheDo: goi('doiCheDo'),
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
