// Ngăn kéo đang mở của Dashboard (khung bảng): sổ đăng ký chung để cảnh 3D (main.js) đóng chúng khi chạm lên cảnh / bấm Esc.
// Thuần JS (không React, không DOM), test được trong Node.

const NGUONG_CHAM = 4; // px — như bindPicking: dời quá ngưỡng này là kéo (xoay / lia), không phải chạm

/** Một lần bấm / chạm (toạ độ lúc xuống `a`, lúc nhả `b`, [x, y]) là "chạm" khi dời ≤ 4 px. */
export const laCham = (a, b, nguong = NGUONG_CHAM) => !!a && !!b && Math.hypot(b[0] - a[0], b[1] - a[1]) <= nguong;

const dangMo = new Set();

/** Ngăn đang mở đăng ký hàm đóng của nó; → hàm huỷ đăng ký (gọi khi ngăn đóng / gỡ). */
export function dangKyNganMo(dong) {
  dangMo.add(dong);
  return () => { dangMo.delete(dong); };
}

/** Có ngăn nào đang mở không. */
export const coNganMo = () => dangMo.size > 0;

/** Đóng mọi ngăn đang mở; → true nếu có ngăn bị đóng (người gọi coi lần chạm / phím đó đã được dùng). */
export function dongMoiNgan() {
  if (!dangMo.size) return false;
  for (const dong of [...dangMo]) dong();
  return true;
}
