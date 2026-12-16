// Bảng toạ độ panel của 3 màn theo khung kiểu rộng (spec §5). Mỗi mục là object style tuyệt đối trong khung thiết kế (px).
// k2520 = đúng toạ độ cũ (mẫu sample_html ở 2520×1080). k1920: cột trái 300, phải 380. k1440: cột trái 280, phải 340, thanh chỉ số
// thấp 72. Lề / khe 16 px; panel dưới nằm giữa hai cột; thanh chỉ số tới trước cột phải. Thuần JS, test được trong Node.
import { KHUNG } from './khung.js';

const KPI_2520 = { left: 16, top: 64, width: 2052, height: 80 };
const PHAI_2520 = { right: 16, top: 64, width: 420, height: 1000 };

// k1920 (1920×1080): trái x 16–316, dưới x 332–1508, phải x 1524–1904; dưới thấp ~0,85× cũ.
const KPI_1920 = { left: 16, top: 64, width: 1492, height: 80 };
const PHAI_1920 = { right: 16, top: 64, width: 380, height: 1000 };
// k1440 (1440×900): trái x 16–296, dưới x 312–1068, phải x 1084–1424; thanh chỉ số y 64–136, cột trái từ y 152.
const KPI_1440 = { left: 16, top: 64, width: 1052, height: 72 };
const PHAI_1440 = { right: 16, top: 64, width: 340, height: 820 };

export const BO_TRI = Object.freeze({
  'tong-quan': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352 },
      lop: { left: 16, bottom: 16, width: 352, maxHeight: 296 },
      phai: PHAI_2520,
      duoi: { left: 384, bottom: 16, width: 1676, height: 128 },
      duoiMatCat: { left: 384, bottom: 16, width: 1676, height: 280 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, maxHeight: 600 }, // 156–756
      lop: { left: 16, bottom: 16, width: 300, maxHeight: 292 }, // 772–1064
      phai: PHAI_1920,
      duoi: { left: 332, bottom: 16, width: 1176, height: 112 },
      duoiMatCat: { left: 332, bottom: 16, width: 1176, height: 240 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, maxHeight: 476 }, // 152–628
      lop: { left: 16, bottom: 16, width: 280, maxHeight: 240 }, // 644–884
      phai: PHAI_1440,
      duoi: { left: 312, bottom: 16, width: 756, height: 112 },
      duoiMatCat: { left: 312, bottom: 16, width: 756, height: 220 },
    },
  },
  'dat-dai': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      lopNgam: { left: 384, top: 156, width: 300 },
      phai: PHAI_2520,
      duoi: { left: 384, bottom: 16, width: 1676, height: 168 },
      duoiMatCat: { left: 384, bottom: 16, width: 1676, height: 280 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, bottom: 16 },
      lopNgam: { left: 332, top: 156, width: 280, maxHeight: 400 },
      phai: PHAI_1920,
      duoi: { left: 332, bottom: 16, width: 1176, height: 150 },
      duoiMatCat: { left: 332, bottom: 16, width: 1176, height: 240 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, bottom: 16 },
      lopNgam: { left: 312, top: 152, width: 260, maxHeight: 380 },
      phai: PHAI_1440,
      duoi: { left: 312, bottom: 16, width: 756, height: 150 },
      duoiMatCat: { left: 312, bottom: 16, width: 756, height: 220 },
    },
  },
  'tai-san': {
    k2520: {
      kpi: KPI_2520,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      phai: PHAI_2520,
      duoi: { left: 384, bottom: 16, width: 1676, height: 178 },
    },
    k1920: {
      kpi: KPI_1920,
      trai: { left: 16, top: 156, width: 300, bottom: 16 },
      phai: PHAI_1920,
      duoi: { left: 332, bottom: 16, width: 1176, height: 156 },
    },
    k1440: {
      kpi: KPI_1440,
      trai: { left: 16, top: 152, width: 280, bottom: 16 },
      phai: PHAI_1440,
      duoi: { left: 312, bottom: 16, width: 756, height: 156 },
    },
  },
});

/** Bố trí của màn `man` ở khung `khung`; khung chưa có bố trí riêng (kiểu bảng — Task 3/4) → k2520. */
export const boTri = (man, khung) => BO_TRI[man]?.[khung] ?? BO_TRI[man]?.k2520 ?? BO_TRI['tong-quan'].k2520;

/**
 * Hộp { x0, y0, x1, y1 } (px khung) của một style tuyệt đối trong khung `khung`. Chiều cao: height, maxHeight (tối đa), hoặc top + bottom;
 * chỉ có top → cao theo nội dung, hộp dẹt tại top.
 */
export function hopCua(st, khung) {
  const { w: W, h: H } = KHUNG[khung];
  const x0 = st.left != null ? st.left : W - st.right - st.width;
  const cao = st.height ?? st.maxHeight;
  let y0, y1;
  if (st.top != null && st.bottom != null) { y0 = st.top; y1 = H - st.bottom; }
  else if (st.top != null) { y0 = st.top; y1 = st.top + (cao ?? 0); }
  else { y1 = H - st.bottom; y0 = y1 - (cao ?? 0); }
  return { x0, y0, x1: x0 + st.width, y1 };
}
