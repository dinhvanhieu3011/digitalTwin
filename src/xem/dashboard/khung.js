// Khung thiết kế của Dashboard: 5 khung, chọn theo cỡ cửa sổ; App co khung theo chiều cao (scale) và giãn chiều rộng cho kín cửa sổ (khung ngang). Thuần JS, test được trong Node.

export const KHUNG = Object.freeze({
  k2520: Object.freeze({ w: 2520, h: 1080, kieu: 'rong' }),
  k1920: Object.freeze({ w: 1920, h: 1080, kieu: 'rong' }),
  k1440: Object.freeze({ w: 1440, h: 900, kieu: 'rong' }),
  k1180: Object.freeze({ w: 1180, h: 820, kieu: 'bang-ngang' }),
  k820: Object.freeze({ w: 820, h: 1180, kieu: 'bang-doc' }),
});

const NGANG = ['k2520', 'k1920', 'k1440', 'k1180'];
const NGUONG_VUA = 0.85; // tỉ lệ co tối thiểu để khung còn đọc được

/** Tỉ lệ co khung `ma` vào cửa sổ w × h (khung cố định cả hai chiều). */
export const tyLeKhung = (ma, w, h) => Math.min(w / KHUNG[ma].w, h / KHUNG[ma].h);

/**
 * Cỡ khung thực: khung ngang giữ nguyên CHIỀU CAO thiết kế (co theo chiều cao cửa sổ), còn chiều rộng giãn ra cho kín cửa sổ để thanh trên /
 * ngăn kéo / cột phải chạm sát mép cửa sổ (không chừa dải cảnh trống hai bên). `s` = tỉ lệ co, `wf` = rộng khung (px thiết kế, ≥ rộng
 * thiết kế), `dw` = wf − rộng thiết kế (px thiết kế; CSS đọc qua --db-dw). Khung dọc (k820) và cửa sổ hẹp hơn khung (co theo chiều
 * rộng) → dw = 0, khung căn giữa như cũ.
 */
export function kichThuocKhung(ma, w, h) {
  const K = KHUNG[ma], s = tyLeKhung(ma, w, h);
  if (K.kieu === 'bang-doc') return { s, wf: K.w, dw: 0 };
  const wf = Math.max(K.w, w / s);
  return { s, wf, dw: wf - K.w };
}

/**
 * Cửa sổ dọc (h > w) → k820; ngang → khung lớn nhất đủ rộng khi giữ chiều cao thiết kế: s = h / H ≥ 0,85 và w / s ≥ W (khung được giãn
 * ngang chứ không co); không khung nào vừa → k1180.
 */
export function chonKhung(w, h) {
  if (h > w) return 'k820';
  return NGANG.find((ma) => h / KHUNG[ma].h >= NGUONG_VUA && w / (h / KHUNG[ma].h) >= KHUNG[ma].w) ?? 'k1180';
}

/** Kiểu bảng ngang (k1180): ngăn kéo phải mở khi đang chọn đối tượng hoặc lô, đóng khi bỏ chọn (spec §5). */
export const nganPhaiTuMo = (doiTuongChon, loChon) => !!(doiTuongChon || loChon);

/**
 * Khoá của lựa chọn hiện hành (lô hoặc đối tượng) để nhận ra "chọn mới": cùng nội dung khác tham chiếu → cùng khoá. Không chọn → null.
 * Đối tượng: khoá hồ sơ `khoa`, không có thì lớp + mã hàng (hạ tầng chưa có hồ sơ).
 */
export function khoaChon(doiTuongChon, loChon) {
  if (loChon) return `lo:${loChon.ma ?? ''}`;
  if (!doiTuongChon) return null;
  const d = doiTuongChon;
  return `dt:${d.cls ?? ''}:${d.khoa ?? d.row?.ma ?? d.row?.id ?? ''}:${d.lop ?? ''}`;
}

/**
 * Ngăn kéo phải (bảng ngang) khi lựa chọn có thể đã đổi: so khoá (khoaChon) với `khoaTruoc` → { khoa, mo }. `mo` null = giữ trạng thái
 * hiện tại (cùng lựa chọn, kể cả tham chiếu mới — ngăn người dùng đã đóng tay không tự mở lại); chọn khác → true; bỏ chọn → false.
 */
export function nganPhaiSauDoiChon(khoaTruoc, doiTuongChon, loChon) {
  const khoa = khoaChon(doiTuongChon, loChon);
  return { khoa, mo: khoa === khoaTruoc ? null : nganPhaiTuMo(doiTuongChon, loChon) };
}

/** Kiểu bảng dọc (k820): đang chọn đối tượng / lô → tab "Thông tin" của tấm thẻ; bỏ chọn → giữ tab hiện tại (spec §5). */
export const tabTuChon = (doiTuongChon, loChon, tabHienTai) => (doiTuongChon || loChon ? 'thong-tin' : tabHienTai);
