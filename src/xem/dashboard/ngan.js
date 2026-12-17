// Ngăn kéo đang mở của Dashboard (khung bảng): sổ đăng ký chung để cảnh 3D (main.js) đóng chúng khi chạm lên cảnh / bấm Esc.
// Thuần JS (không React, không DOM), test được trong Node.

const NGUONG_CHAM = 4; // px — như bindPicking: dời quá ngưỡng này là kéo (xoay / lia), không phải chạm

/** Một lần bấm / chạm (toạ độ lúc xuống `a`, lúc nhả `b`, [x, y]) là "chạm" khi dời ≤ 4 px. */
export const laCham = (a, b, nguong = NGUONG_CHAM) => !!a && !!b && Math.hypot(b[0] - a[0], b[1] - a[1]) <= nguong;

const dangMo = new Map(); // hàm đóng → { cham }: cham = đóng khi chạm lên cảnh (ngăn trái); false = chỉ Esc (ngăn phải, spec §5)

/** Ngăn đang mở đăng ký hàm đóng của nó (`cham`: đóng cả khi chạm cảnh); → hàm huỷ đăng ký (gọi khi ngăn đóng / gỡ). */
export function dangKyNganMo(dong, { cham = true } = {}) {
  dangMo.set(dong, { cham });
  return () => { dangMo.delete(dong); };
}

/** Có ngăn nào đang mở không. */
export const coNganMo = () => dangMo.size > 0;

/**
 * Đóng các ngăn đang mở — Esc (mặc định): mọi ngăn; chạm cảnh (`cham: true`): chỉ ngăn đóng-khi-chạm. → true nếu có ngăn bị đóng
 * (người gọi coi lần chạm / phím đó đã được dùng).
 */
export function dongMoiNgan({ cham = false } = {}) {
  const ds = [...dangMo].filter(([, o]) => !cham || o.cham).map(([dong]) => dong);
  for (const dong of ds) dong();
  return ds.length > 0;
}
