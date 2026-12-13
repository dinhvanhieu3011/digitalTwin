// Hào nước giữa trục chính: mọi đầu mút luôn bo nửa hình tròn (bán kính = nửa bề rộng hào).
// Mảnh nước của roadnet bị cắt vuông/xiên ở mặt ngã giao, hộp vungBoNuoc, đầu tim → thay bằng "viên thuốc" dọc tim lệch tâm.
import { ensureCCW, ringCentroid } from '../geo.js';
import { offsetLine } from './roadnet-section.js';

const MIN_SEG = 1e-6;

function polyStations(line) {
  const st = [0];
  for (let i = 1; i < line.length; i++) st.push(st[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return st;
}

/** Chiếu điểm lên polyline → { d: khoảng cách, s: trạm } (điểm gần nhất). */
function project(line, st, x, y) {
  let best = { d: Infinity, s: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const ax = line[i][0], ay = line[i][1], dx = line[i + 1][0] - ax, dy = line[i + 1][1] - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < MIN_SEG) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < best.d) best = { d, s: st[i] + t * Math.sqrt(l2) };
  }
  return best;
}

/** Đoạn con của polyline từ trạm s0 tới s1 (s0 < s1). */
function subLine(line, st, s0, s1) {
  const at = s => {
    for (let i = 0; i + 1 < line.length; i++) {
      if (s <= st[i + 1] || i + 2 === line.length) {
        const L = st[i + 1] - st[i];
        const t = L > MIN_SEG ? Math.max(0, Math.min(1, (s - st[i]) / L)) : 0;
        return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t];
      }
    }
    return line[line.length - 1].slice();
  };
  const out = [at(s0)];
  for (let i = 0; i < line.length; i++) if (st[i] > s0 + 1e-6 && st[i] < s1 - 1e-6) out.push([line[i][0], line[i][1]]);
  out.push(at(s1));
  return out;
}

function pill(sub, r, soDoan) {
  const n = sub.length;
  let d0 = null, d1 = null;
  for (let i = 0; i + 1 < n && !d0; i++) { const L = Math.hypot(sub[i + 1][0] - sub[i][0], sub[i + 1][1] - sub[i][1]); if (L > MIN_SEG) d0 = [(sub[i + 1][0] - sub[i][0]) / L, (sub[i + 1][1] - sub[i][1]) / L]; }
  for (let i = n - 2; i >= 0 && !d1; i--) { const L = Math.hypot(sub[i + 1][0] - sub[i][0], sub[i + 1][1] - sub[i][1]); if (L > MIN_SEG) d1 = [(sub[i + 1][0] - sub[i][0]) / L, (sub[i + 1][1] - sub[i][1]) / L]; }
  const right = offsetLine(sub, -r), left = offsetLine(sub, r);
  const ring = right.map(p => [p[0], p[1]]);
  const E = sub[n - 1], S = sub[0];
  const th1 = Math.atan2(d1[1], d1[0]), th0 = Math.atan2(d0[1], d0[0]);
  for (let k = 1; k < soDoan; k++) { const a = th1 - Math.PI / 2 + (Math.PI * k) / soDoan; ring.push([E[0] + r * Math.cos(a), E[1] + r * Math.sin(a)]); }
  for (let i = n - 1; i >= 0; i--) ring.push(left[i]);
  for (let k = 1; k < soDoan; k++) { const a = th0 + Math.PI / 2 + (Math.PI * k) / soDoan; ring.push([S[0] + r * Math.cos(a), S[1] + r * Math.sin(a)]); }
  return ensureCCW(ring);
}

/**
 * Bo tròn hai đầu của các mảnh hào nước.
 * @param pieces [{ rings }] mảnh nước (rings không đóng, mét cục bộ)
 * @param tuyen  [{ pts, lech: [lo, hi] }] tim thô của từng mục hienTrang.dai loại nước
 * @returns {{ pieces: {rings:number[][][]}[], boCong: number, giuNguyen: number }}
 */
export function boCongHao(pieces, tuyen, { soDoan = 12 } = {}) {
  const out = [];
  let boCong = 0, giuNguyen = 0;
  const lines = [];
  for (const t of tuyen || []) {
    try {
      if (!t || !Array.isArray(t.pts) || t.pts.length < 2 || !Array.isArray(t.lech)) continue;
      const lo = Math.min(t.lech[0], t.lech[1]), hi = Math.max(t.lech[0], t.lech[1]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= 0) continue;
      const line = offsetLine(t.pts, (lo + hi) / 2);
      lines.push({ line, st: polyStations(line), r: (hi - lo) / 2 });
    } catch { /* bỏ tuyến hỏng */ }
  }
  for (const w of pieces || []) {
    let res = null;
    try {
      const ring = w.rings && w.rings[0];
      if (ring && ring.length >= 3 && lines.length) {
        const c = ringCentroid(ring);
        let best = null;
        for (const L of lines) {
          // trọng tâm của mảnh gấp khúc có thể xa tim: chấp nhận nếu trọng tâm HOẶC mọi đỉnh nằm gần tim
          let dmax = 0;
          for (const q of ring) dmax = Math.max(dmax, project(L.line, L.st, q[0], q[1]).d);
          const d = Math.min(project(L.line, L.st, c[0], c[1]).d, dmax);
          if (d <= L.r + 2 && (!best || d < best.d)) best = { d, L };
        }
        if (best) {
          const { line, st, r } = best.L;
          let a = Infinity, b = -Infinity;
          for (const q of ring) { const s = project(line, st, q[0], q[1]).s; if (s < a) a = s; if (s > b) b = s; }
          if (b - a > 2 * r + 0.5) {
            const p = pill(subLine(line, st, a + r, b - r), r, soDoan);
            if (p.length >= 3 && p.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))) res = { rings: [p] };
          }
        }
      }
    } catch { res = null; }
    if (res) { out.push(res); boCong++; } else { out.push(w); giuNguyen++; }
  }
  return { pieces: out, boCong, giuNguyen };
}
