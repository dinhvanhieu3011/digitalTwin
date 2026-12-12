// Phần thuần của task 10 "làm đẹp cảnh 3D" phía bộ dựng tile:
// - biến thể màu mái xưởng mẫu (lớp cong-trinh): mỗi chỗ đặt một trong MAU_MAI.length màu, chọn theo băm mã chỗ đặt (ổn định).
//   Vật liệu mái gốc của thư viện là `roof_white`; biến thể 0 giữ đúng tên đó (trang xem chỉnh màu theo bảng tong-mau.js), các
//   biến thể khác tên `roof_white_m<k>` mang sẵn màu cuối (trang không chỉnh). Số vật liệu thêm ≤ 4 mỗi lá → kết quả gộp primitive
//   theo vật liệu của task 9 gần như giữ nguyên (mỗi lá thêm tối đa 4 primitive).
// - lọc cây ước tính (lớp cay-den, thêm lại bên cạnh cây IFC): bỏ cây trong bán kính BAN_KINH_CAY_IFC quanh một cây IFC và trong
//   vùng cấm (đa giác có lỗ, vd. khuôn viên lô đã có mô hình xưởng — mô hình tự có cây riêng).
import { hashSeed, pointInPolygon } from '../../src/geo.js';

export const MAI_GOC = 'roof_white';
/**
 * Màu mái (tuyến tính, như baseColorFactor của glTF). Biến thể 0 là `roof_white` gốc (trang chỉnh thành xám ấm theo bảng);
 * còn lại: xám sáng, xanh dương nhạt, xanh lá nhạt, be — trầm, hợp tông ảnh vệ tinh.
 */
export const MAU_MAI = Object.freeze([
  Object.freeze([0.81, 0.82, 0.84]),          // gốc (trang đổi thành xám ấm)
  Object.freeze([0.42, 0.44, 0.46]),          // xám sáng  (#adb0b4)
  Object.freeze([0.28, 0.37, 0.47]),          // xanh dương nhạt (#8fa3b6)
  Object.freeze([0.31, 0.39, 0.32]),          // xanh lá nhạt (#97a898)
  Object.freeze([0.46, 0.41, 0.33]),          // be (#b5ab9b)
]);

/** Độ nhám của mọi biến thể mái — bằng độ nhám trang xem đặt cho `roof_white` (src/scene/tong-mau.js), để mọi mái cùng độ bóng. */
export const NHAM_MAI = 0.62;

/** Tên vật liệu của biến thể k. */
export const tenMaiBienThe = k => (k === 0 ? MAI_GOC : `${MAI_GOC}_m${k}`);

/** Mã chỗ đặt → chỉ số biến thể mái trong [0, MAU_MAI.length). Cùng mã → cùng kết quả. */
export function bienTheMai(ma) {
  // băm FNV-1a rồi trộn thêm (bit thấp của FNV kém đều với chuỗi ngắn giống nhau)
  let h = hashSeed('mai:' + String(ma));
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) % MAU_MAI.length;
}

export const BAN_KINH_CAY_IFC = 6; // m

/**
 * Cây ước tính [{ x, y, … }] → bản đã lọc (cùng thứ tự, cùng đối tượng): bỏ cây cách một điểm của `cayIfc` ([[x, y]]) < `banKinh`
 * mét, hoặc nằm trong một đa giác của `vungCam` ([vành ngoài, lỗ…], mét cục bộ), hoặc cách mép vành ngoài của nó < `leCam` mét
 * (chân nhà khảo sát + 1 m). Lưới đều cạnh banKinh: O(n + m).
 */
export function locCayUocTinh(trees, { cayIfc = [], banKinh = BAN_KINH_CAY_IFC, vungCam = [], leCam = 0 } = {}) {
  const R = banKinh, R2 = R * R;
  const luoi = new Map();
  const khoa = (i, j) => i * 1048576 + j;
  for (const [x, y] of cayIfc ?? []) {
    const k = khoa(Math.floor(x / R), Math.floor(y / R));
    let o = luoi.get(k);
    if (!o) luoi.set(k, o = []);
    o.push(x, y);
  }
  const gan = (x, y) => {
    const i0 = Math.floor(x / R), j0 = Math.floor(y / R);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const o = luoi.get(khoa(i, j));
      if (!o) continue;
      for (let t = 0; t < o.length; t += 2) { const dx = o[t] - x, dy = o[t + 1] - y; if (dx * dx + dy * dy < R2) return true; }
    }
    return false;
  };
  const cam = (vungCam ?? []).map(rings => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { rings, x0: x0 - leCam, y0: y0 - leCam, x1: x1 + leCam, y1: y1 + leCam };
  });
  const L2 = leCam * leCam;
  const satMep = (x, y, ring) => {
    for (let i = 0, n = ring.length; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
      const t = l > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
      const ex = a[0] + t * dx - x, ey = a[1] + t * dy - y;
      if (ex * ex + ey * ey < L2) return true;
    }
    return false;
  };
  const trongCam = (x, y) => cam.some(c => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1
    && (pointInPolygon(x, y, c.rings) || (leCam > 0 && satMep(x, y, c.rings[0]))));
  return trees.filter(t => !(luoi.size && gan(t.x, t.y)) && !(cam.length && trongCam(t.x, t.y)));
}
