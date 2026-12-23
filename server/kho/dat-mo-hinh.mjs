// Phép đặt một mô hình vào cảnh (spec mục 19.4). Thuần số học, không phụ thuộc gì: máy chủ dùng để ghi mục lục, trang quản lý dùng để hiện mô hình khi đang kéo, nên hai bên luôn khớp.
// Mô hình theo quy ước glTF: x sang phải, y lên, −z là mặt trước. Hệ đặt: Đông, Bắc, cao, gốc ở tâm đáy của mô hình sau khi lật và đổi cỡ.
//   huong  độ, theo chiều kim đồng hồ từ hướng Bắc (mặt trước quay về đâu)      tiLe  nhân cỡ (tệp ghi bằng mm: 0,001)
//   lat    0 | 90 | 180 | 270: lật quanh trục ngang, để mô hình có Z hướng lên (270) đứng dậy
const D2R = Math.PI / 180;
const goc4 = v => ({ 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] })[((Math.round(v / 90) * 90) % 360 + 360) % 360];

/** Điểm [x, y, z] của mô hình → [Đông, Bắc, cao] sau khi lật và đổi cỡ, chưa quay, chưa dời. */
const lat3 = ([x, y, z], [c, s], k) => [k * x, k * (-z * c - y * s), k * (-z * s + y * c)];
const goc8 = h => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [h[i & 1 ? 3 : 0], h[i & 2 ? 4 : 1], h[i & 4 ? 5 : 2]]);
/** Phần tính chung: điểm mô hình → hệ đặt, dưới dạng ba cột và phần dời. */
function phep(hop, { huong = 0, tiLe = 1, lat = 0 } = {}) {
  const L = goc4(lat), g = goc8(hop).map(p => lat3(p, L, tiLe)), min = i => Math.min(...g.map(p => p[i])), max = i => Math.max(...g.map(p => p[i])), t = [(min(0) + max(0)) / 2, (min(1) + max(1)) / 2, min(2)];
  const a = -huong * D2R, ca = Math.cos(a), sa = Math.sin(a), quay = ([e, n, u]) => [e * ca - n * sa, e * sa + n * ca, u], cot = p => quay(lat3(p, L, tiLe));
  return { X: cot([1, 0, 0]), Y: cot([0, 1, 0]), Z: cot([0, 0, 1]), T: quay(t.map(v => -v)) };
}
const cot16 = (a, b, c, t) => [...a, 0, ...b, 0, ...c, 0, ...t, 1].map(v => (Math.abs(v) < 1e-12 ? 0 : v));

/** Ma trận `transform` của tile (cột chính): hệ của ô (x, −z, y của glTF, bộ nạp 3D Tiles tự đổi) → Đông, Bắc, cao quanh điểm đặt. */
export function maTranDat(hop, dat) { const { X, Y, Z, T } = phep(hop, dat); return cot16(X, Z.map(v => -v), Y, T); }
/** Cùng phép đó cho mô hình nạp thẳng bằng GLTFLoader: hệ glTF → hệ cảnh three.js (x Đông, y cao, z = −Bắc) quanh điểm đặt. */
export function maTranCanh(hop, dat) { const c = ([e, n, u]) => [e, u, -n], { X, Y, Z, T } = phep(hop, dat); return cot16(c(X), c(Y), c(Z), c(T)); }
/** Hộp bao [x0, y0, x1, y1, thấp, cao] (Đông, Bắc, cao) của mô hình đặt ở `vt` [x, y, cao]. */
export function hopDat(hop, { vt = [0, 0, 0], ...dat }) {
  const { X, Y, Z, T } = phep(hop, dat), g = goc8(hop).map(([x, y, z]) => [0, 1, 2].map(i => X[i] * x + Y[i] * y + Z[i] * z + T[i] + vt[i]));
  const min = i => Math.min(...g.map(p => p[i])), max = i => Math.max(...g.map(p => p[i]));
  return [min(0), min(1), max(0), max(1), min(2), max(2)];
}
/** Cỡ trong tệp [x, y, z] → [Đông, Bắc, cao] mét sau khi lật và đổi đơn vị. */
export const kichThuocCua = ([x, y, z], { lat = 0, tiLe = 1 }) => (lat % 180 ? [x, y, z] : [x, z, y]).map(v => v * tiLe);
