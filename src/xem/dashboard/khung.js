// Khung thiết kế của Dashboard: 5 khung cố định, chọn theo cỡ cửa sổ; App co giãn khung vừa cửa sổ (scale). Thuần JS, test được trong Node.

export const KHUNG = Object.freeze({
  k2520: Object.freeze({ w: 2520, h: 1080, kieu: 'rong' }),
  k1920: Object.freeze({ w: 1920, h: 1080, kieu: 'rong' }),
  k1440: Object.freeze({ w: 1440, h: 900, kieu: 'rong' }),
  k1180: Object.freeze({ w: 1180, h: 820, kieu: 'bang-ngang' }),
  k820: Object.freeze({ w: 820, h: 1180, kieu: 'bang-doc' }),
});

const NGANG = ['k2520', 'k1920', 'k1440', 'k1180'];
const NGUONG_VUA = 0.85; // tỉ lệ co tối thiểu để khung còn đọc được

/** Tỉ lệ co khung `ma` vào cửa sổ w × h. */
export const tyLeKhung = (ma, w, h) => Math.min(w / KHUNG[ma].w, h / KHUNG[ma].h);

/** Cửa sổ dọc (h > w) → k820; ngang → khung lớn nhất có tỉ lệ co ≥ 0,85; không khung nào vừa → k1180. */
export function chonKhung(w, h) {
  if (h > w) return 'k820';
  return NGANG.find((ma) => tyLeKhung(ma, w, h) >= NGUONG_VUA) ?? 'k1180';
}

/** Kiểu bảng ngang (k1180): ngăn kéo phải mở khi đang chọn đối tượng hoặc lô, đóng khi bỏ chọn (spec §5). */
export const nganPhaiTuMo = (doiTuongChon, loChon) => !!(doiTuongChon || loChon);
