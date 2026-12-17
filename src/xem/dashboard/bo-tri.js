// Bảng toạ độ panel của 3 màn theo khung (spec §5). Mỗi mục là object style tuyệt đối trong khung thiết kế (px).
// k2520 = đúng toạ độ cũ (mẫu sample_html ở 2520×1080). k1920: cột trái 300, phải 380. k1440: cột trái 280, phải 340, thanh chỉ số
// thấp 72. Lề / khe 16 px; panel dưới nằm giữa hai cột; thanh chỉ số tới trước cột phải. Thuần JS, test được trong Node.
import { KHUNG, kichThuocKhung } from './khung.js';

const KPI_2520 = { gian: true, left: 16, top: 64, width: 2052, height: 80 };
const PHAI_2520 = { right: 16, top: 64, width: 420, height: 1000 };

// k1920 (1920×1080): trái x 16–316, dưới x 332–1508, phải x 1524–1904; dưới thấp ~0,85× cũ.
const KPI_1920 = { gian: true, left: 16, top: 64, width: 1492, height: 80 };
const PHAI_1920 = { right: 16, top: 64, width: 380, height: 1000 };
// k1440 (1440×900): trái x 16–296, dưới x 312–1068, phải x 1084–1424; thanh chỉ số y 64–136, cột trái từ y 152.
const KPI_1440 = { gian: true, left: 16, top: 64, width: 1052, height: 72 };
const PHAI_1440 = { right: 16, top: 64, width: 340, height: 820 };
// k1180 (1180×820, bảng ngang): cảnh chiếm chỗ chính. Thanh chỉ số y 64–136 (khối tiêu đề 250, ô rộng 170 → thấy ~3,8 ô, vuốt ngang;
// chừa 250 bên phải cho nút chế độ nhìn). Ngăn kéo trái 320 / phải 360 từ y 152 tới trên dải dưới gập (y 744); dải dưới gập cao 44,
// mở cao 40 % khung (328), cùng đáy y 804. Ngăn kéo và dải mở đè lên cảnh (có chủ đích).
const BANG_NGANG = Object.freeze({
  kpi: { gian: true, left: 16, top: 64, width: 1148, height: 72, '--kpi-dau': '250px', '--kpi-o': '170px', '--kpi-chua': '250px' },
  nganTrai: { left: 16, top: 152, width: 320, bottom: 76 },
  nganPhai: { right: 16, top: 152, width: 360, bottom: 76 },
  duoi: { gian: true, left: 16, bottom: 16, width: 1148, height: 328 },
  duoiGap: { gian: true, left: 16, bottom: 16, width: 1148, height: 44 },
});
// k820 (820×1180, bảng dọc): cảnh 3D phần trên (y 56–634, ~54 % khung); tấm thẻ có tab đè phần dưới: mở cao 530 (~45 % khung,
// y 634–1164), thu gọn còn thanh tab 56 (y 1108–1164); cùng đáy, lề 16. Nội dung tab cuộn trong tấm thẻ.
const BANG_DOC = Object.freeze({
  the: { left: 16, bottom: 16, width: 788, height: 530 },
  theGap: { left: 16, bottom: 16, width: 788, height: 56 },
});

export const BO_TRI = Object.freeze({
  'tong-quan': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352 },
      lop: { left: 16, bottom: 16, width: 352, maxHeight: 296 },
      phai: PHAI_2520,
      duoi: { gian: true, left: 384, bottom: 16, width: 1676, height: 128 },
      duoiMatCat: { gian: true, left: 384, bottom: 16, width: 1676, height: 280 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, maxHeight: 600 }, // 156–756
      lop: { left: 16, bottom: 16, width: 300, maxHeight: 292 }, // 772–1064
      phai: PHAI_1920,
      duoi: { gian: true, left: 332, bottom: 16, width: 1176, height: 112 },
      duoiMatCat: { gian: true, left: 332, bottom: 16, width: 1176, height: 240 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, maxHeight: 476 }, // 152–628
      lop: { left: 16, bottom: 16, width: 280, maxHeight: 240 }, // 644–884
      phai: PHAI_1440,
      duoi: { gian: true, left: 312, bottom: 16, width: 756, height: 112 },
      duoiMatCat: { gian: true, left: 312, bottom: 16, width: 756, height: 220 },
    },
    k1180: BANG_NGANG,
    k820: BANG_DOC,
  },
  'dat-dai': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      lopNgam: { left: 384, top: 156, width: 300 },
      phai: PHAI_2520,
      duoi: { gian: true, left: 384, bottom: 16, width: 1676, height: 168 },
      duoiMatCat: { gian: true, left: 384, bottom: 16, width: 1676, height: 280 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, bottom: 16 },
      lopNgam: { left: 332, top: 156, width: 280, maxHeight: 400 },
      phai: PHAI_1920,
      duoi: { gian: true, left: 332, bottom: 16, width: 1176, height: 150 },
      duoiMatCat: { gian: true, left: 332, bottom: 16, width: 1176, height: 240 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, bottom: 16 },
      lopNgam: { left: 312, top: 152, width: 260, maxHeight: 380 },
      phai: PHAI_1440,
      duoi: { gian: true, left: 312, bottom: 16, width: 756, height: 150 },
      duoiMatCat: { gian: true, left: 312, bottom: 16, width: 756, height: 220 },
    },
    k1180: BANG_NGANG,
    k820: BANG_DOC,
  },
  'tai-san': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      phai: PHAI_2520,
      duoi: { gian: true, left: 384, bottom: 16, width: 1676, height: 178 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, bottom: 16 },
      phai: PHAI_1920,
      duoi: { gian: true, left: 332, bottom: 16, width: 1176, height: 156 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, bottom: 16 },
      phai: PHAI_1440,
      duoi: { gian: true, left: 312, bottom: 16, width: 756, height: 156 },
    },
    k1180: BANG_NGANG,
    k820: BANG_DOC,
  },
});

/** Bố trí của màn `man` ở khung `khung`; khung không có trong bảng → k2520. */
export const boTri = (man, khung) => BO_TRI[man]?.[khung] ?? BO_TRI[man]?.k2520 ?? BO_TRI['tong-quan'].k2520;

/** Độ rộng (px khung) của hộp `st` khi khung giãn thêm `dW` px thiết kế: hộp có cờ `gian` (thanh chỉ số, dải dưới) rộng thêm dW. */
export const rongHop = (st, dW = 0) => st.width + (st.gian ? dW : 0);

/**
 * Hộp { x0, y0, x1, y1 } (px khung) của một style tuyệt đối trong khung `khung`; khung giãn ngang thêm `dW` px (kichThuocKhung): hộp neo
 * trái giữ mép trái, hộp neo phải bám mép phải mới, hộp `gian` rộng thêm dW. Chiều cao: height, maxHeight (tối đa), hoặc top + bottom;
 * chỉ có top → cao theo nội dung, hộp dẹt tại top.
 */
export function hopCua(st, khung, dW = 0) {
  const { w: W, h: H } = KHUNG[khung];
  const rong = rongHop(st, dW);
  const x0 = st.left != null ? st.left : W + dW - st.right - rong;
  const cao = st.height ?? st.maxHeight;
  let y0, y1;
  if (st.top != null && st.bottom != null) { y0 = st.top; y1 = H - st.bottom; }
  else if (st.top != null) { y0 = st.top; y1 = st.top + (cao ?? 0); }
  else { y1 = H - st.bottom; y0 = y1 - (cao ?? 0); }
  return { x0, y0, x1: x0 + rong, y1 };
}

/**
 * Style CSS (inline) của hộp bố trí: bỏ cờ `gian`; hộp `gian` có width = calc(<rộng thiết kế>px + var(--db-dw)) — --db-dw do App đặt trên
 * .db-khung (px thiết kế, 0 khi khung không giãn). Hộp không `gian` giữ nguyên (cùng tham chiếu). Hộp rỗng → undefined.
 */
export function kieuHop(st) {
  if (!st || !st.gian) return st;
  const { gian, ...con } = st; // eslint-disable-line no-unused-vars
  return { ...con, width: `calc(${st.width}px + var(--db-dw, 0px))` };
}

/**
 * Phần dưới cảnh bị Dashboard che cố định (px cửa sổ, cửa sổ w × h, khung `ma` co giãn giữa cửa sổ): bảng dọc → từ đỉnh tấm thẻ mở;
 * bảng ngang → từ đỉnh dải dưới gập (thanh 44 px luôn có); kiểu rộng → 0. main.js dùng để nâng dòng ghi nguồn ảnh vệ tinh / phiên bản.
 */
export function cheDuoiCanh(ma, w, h) {
  const K = KHUNG[ma], B = BO_TRI['tong-quan'][ma];
  const hop = K?.kieu === 'bang-doc' ? B?.the : K?.kieu === 'bang-ngang' ? B?.duoiGap : null;
  if (!hop) return 0;
  const { s } = kichThuocKhung(ma, w, h), dinh = h / 2 - (K.h / 2) * s;
  return h - (dinh + hopCua(hop, ma).y0 * s);
}

/**
 * Hộp dải dưới khung bảng ngang: gập → `duoiGap`; mở → `duoi`, hẹp lại tránh ngăn kéo đang mở (ngăn trái / phải cùng chiều cao với
 * phần trên của dải mở) để danh sách / biểu đồ không bị che.
 */
export function hopDaiDuoi(B, { mo = false, trai = false, phai = false } = {}) {
  if (!mo) return B.duoiGap;
  const { left, width } = B.duoi;
  const bot = (n) => n.width + 16;
  const l = trai ? B.nganTrai.left + bot(B.nganTrai) : left;
  const w = width - (l - left) - (phai ? bot(B.nganPhai) : 0);
  return { ...B.duoi, left: l, width: w };
}
