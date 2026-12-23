// Diện tích nhìn từ trên xuống của các tam giác, chia thành mẩu cỡ điểm ảnh. Dùng chung cho ảnh nhìn từ trên (xa.mjs) và chấm độ thấy (cham.mjs).

/**
 * `t`: tam giác trong toạ độ cảnh; `px`: cạnh một điểm ảnh (m); gọi f(x Đông, y Bắc, m²). Chỉ tính một phía (mặt trên), nên vật kín không bị đếm đôi.
 * Tam giác mảnh hơn một điểm ảnh được rải dọc cạnh dài nhất: nếu dồn vào một điểm thì ống 50 m bị tính nhầm là một chấm đậm.
 * `toiDa`: số mẩu nhiều nhất theo mỗi chiều của một tam giác to (chấm điểm không cần phủ kín từng điểm ảnh).
 */
export function rai(t, px, f, toiDa = Infinity) {
  let tren = 0, duoi = 0;
  const kep = i => (t[i + 3] - t[i]) * (t[i + 2] - t[i + 8]) - (t[i + 6] - t[i]) * (t[i + 2] - t[i + 5]); // 2 × diện tích có dấu, y Bắc = −z
  for (let i = 0; i < t.length; i += 9) { const a = kep(i); if (a > 0) tren += a; else duoi -= a; }
  const dau = tren >= duoi ? 0.5 : -0.5, X = [0, 0, 0], Y = [0, 0, 0];
  for (let i = 0; i < t.length; i += 9) {
    const A = dau * kep(i);
    if (!(A > 1e-9)) continue;
    for (let k = 0; k < 3; k++) { X[k] = t[i + k * 3]; Y[k] = -t[i + k * 3 + 2]; }
    let a = 0, L = -1;
    for (let k = 0; k < 3; k++) { const l = Math.hypot(X[(k + 1) % 3] - X[k], Y[(k + 1) % 3] - Y[k]); if (l > L) { L = l; a = k; } }
    const b = (a + 1) % 3, c = (a + 2) % 3;
    if (2 * A / L < px) {
      const n = Math.min(Math.ceil(L / px), toiDa * 4);
      if (n < 2) { f((X[0] + X[1] + X[2]) / 3, (Y[0] + Y[1] + Y[2]) / 3, A); continue; }
      const dx = (X[b] - X[a]) / L, dy = (Y[b] - Y[a]) / L, g = Math.min(0.999, Math.max(0.001, ((X[c] - X[a]) * dx + (Y[c] - Y[a]) * dy) / L));
      for (let k = 0; k < n; k++) { const q = (k + 0.5) / n; f(X[a] + (X[b] - X[a]) * q, Y[a] + (Y[b] - Y[a]) * q, A * 2 * (q < g ? q / g : (1 - q) / (1 - g)) / n); }
      continue;
    }
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), s = Math.max(px / 2, Math.max(x1 - x0, y1 - y0) / toiDa), chieu = Math.sign(dau);
    const canh = (j, k, x, y) => chieu * ((X[k] - X[j]) * (y - Y[j]) - (Y[k] - Y[j]) * (x - X[j])) >= 0;
    for (let y = y0 + s / 2; y < y1; y += s) for (let x = x0 + s / 2; x < x1; x += s) if (canh(0, 1, x, y) && canh(1, 2, x, y) && canh(2, 0, x, y)) f(x, y, s * s);
  }
}
