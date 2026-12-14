// Hào nước giữa trục chính: mọi đầu mút luôn bo nửa hình tròn (bán kính = nửa bề rộng hào).
// Mảnh nước của roadnet bị cắt vuông/xiên ở mặt ngã giao, hộp vungBoNuoc, đầu tim → thay bằng "viên thuốc" dọc tim lệch tâm.
import { ensureCCW, ringCentroid, ringArea } from '../geo.js';
import { offsetLine, bandPieces } from './roadnet-section.js';
import { safeOp, unionAll } from './flat.js';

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
  const capS = [], capE = [];
  const E = sub[n - 1], S = sub[0];
  const th1 = Math.atan2(d1[1], d1[0]), th0 = Math.atan2(d0[1], d0[0]);
  for (let k = 1; k < soDoan; k++) { const a = th1 - Math.PI / 2 + (Math.PI * k) / soDoan; const q = [E[0] + r * Math.cos(a), E[1] + r * Math.sin(a)]; ring.push(q); capE.push(q); }
  capE.push(right[n - 1], left[n - 1]); capS.push(right[0], left[0]);
  for (let i = n - 1; i >= 0; i--) ring.push(left[i]);
  for (let k = 1; k < soDoan; k++) { const a = th0 + Math.PI / 2 + (Math.PI * k) / soDoan; const q = [S[0] + r * Math.cos(a), S[1] + r * Math.sin(a)]; ring.push(q); capS.push(q); }
  return { ring: ensureCCW(ring), cap0: capS, cap1: capE };
}

/**
 * Bo tròn hai đầu của các mảnh hào nước.
 * @param pieces [{ rings }] mảnh nước (rings không đóng, mét cục bộ)
 * @param tuyen  [{ pts, lech: [lo, hi] }] tim thô của từng mục hienTrang.dai loại nước
 * @param opts   { soDoan = 12 (đoạn mỗi nửa tròn), tranh = [[x0, y0, x1, y1]…] hộp cấm: đầu lùi vào trong cho nửa tròn không lọt vào hộp (hộp sẽ bị khoét lại, không được cắt cụt đầu tròn) }
 * @returns {{ pieces: {rings:number[][][]}[], boCong: number, giuNguyen: number }}
 */
export function boCongHao(pieces, tuyen, { soDoan = 12, tranh = [] } = {}) {
  const trongHop = q => tranh.some(b => Array.isArray(b) && q[0] > b[0] + 1e-6 && q[0] < b[2] - 1e-6 && q[1] > b[1] + 1e-6 && q[1] < b[3] - 1e-6);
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
            let lui = 0, p = null, sa = a, sb = b;
            for (let it = 0; it < 400 && sb - sa > 2 * r + 0.5; it++) {
              p = pill(subLine(line, st, sa + r, sb - r), r, soDoan);
              const v0 = tranh.length && p.cap0.some(trongHop), v1 = tranh.length && p.cap1.some(trongHop);
              if (!v0 && !v1) { lui = 1; break; }
              if (v0) sa += 0.5;
              if (v1) sb -= 0.5;
            }
            if (!lui && !tranh.length) p = pill(subLine(line, st, a + r, b - r), r, soDoan);
            if (lui || !tranh.length) {
              if (p && p.ring.length >= 3 && p.ring.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))) res = { rings: [p.ring] };
            }
          }
        }
      }
    } catch { res = null; }
    if (res) { out.push(res); boCong++; } else { out.push(w); giuNguyen++; }
  }
  return { pieces: out, boCong, giuNguyen };
}

const KC_TIM_TOI_DA = 60; // m: tim xa trọng tâm lô hơn mức này → không phải kênh dọc đường

/** Phân vị q (0..1) của mảng đã sắp. */
const phanVi = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** Độ lệch có dấu (trái dương) của điểm so với polyline, theo đoạn gần nhất. */
function lechCoDau(line, x, y) {
  let best = { d: Infinity, s: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const ax = line[i][0], ay = line[i][1], dx = line[i + 1][0] - ax, dy = line[i + 1][1] - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < MIN_SEG) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    const px = x - ax - t * dx, py = y - ay - t * dy;
    const d = Math.hypot(px, py);
    if (d < best.d) best = { d, s: (-dy * px + dx * py) / Math.sqrt(l2) };
  }
  return best;
}

/**
 * Kênh giữa đường (lô Songsuoi dưới mặt đường IFC): viên thuốc nửa tròn hai đầu nằm trong lô, dọc tim đường gần nhất.
 * @param lotRings [[vành ngoài, lỗ…], …] các phần của lô (mét cục bộ, như lotToLocal) — lấy phần lớn nhất
 * @param timLines [[[x, y]…], …] tim đường (mét cục bộ)
 * @returns rings[] (vành không đóng, [viên thuốc]) hoặc null → giữ lô như cũ
 */
export function vienThuocKenh(lotRings, timLines, { soDoan = 12 } = {}) {
  try {
    let part = null, pa = 0;
    for (const p of lotRings || []) { const a = Math.abs(ringArea(p?.[0] || [])); if (p?.[0]?.length >= 3 && a > pa) { part = p; pa = a; } }
    if (!part) return null;
    const outer = part[0];
    const c = ringCentroid(outer);
    let best = null;
    for (const t of timLines || []) {
      if (!Array.isArray(t) || t.length < 2) continue;
      const st = polyStations(t);
      const d = project(t, st, c[0], c[1]).d;
      if (d <= KC_TIM_TOI_DA && (!best || d < best.d)) best = { d, t };
    }
    if (!best) return null;
    const lech = outer.map(q => lechCoDau(best.t, q[0], q[1]).s).filter(Number.isFinite).sort((a, b) => a - b);
    if (lech.length < 3) return null;
    const lo = phanVi(lech, 0.1), hi = phanVi(lech, 0.9);
    if (!(hi - lo >= 1)) return null;
    const r = boCongHao([{ rings: [outer] }], [{ pts: best.t, lech: [lo, hi] }], { soDoan });
    if (r.boCong !== 1) return null;
    const dong = ring => (ring.length && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring : [...ring, ring[0]]);
    const lotMp = [part.map(dong)];
    const giao = safeOp('intersection', [[dong(r.pieces[0].rings[0])]], lotMp);
    let big = null, ba = 0;
    for (const poly of giao) { const a = Math.abs(ringArea(poly[0])); if (a > ba) { big = poly; ba = a; } }
    if (!big || ba < 1) return null;
    const ring = big[0].slice(0, -1);
    return ring.length >= 3 && ring.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1])) ? [ring] : null;
  } catch { return null; }
}

export const LE_HANH_LANG = 12; // m: hành lang quanh hào — ngoài mép hào mỗi bên; trong hành lang không có nước nào khác ngoài hào

const dongV = r => (r.length && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r : [...r, r[0]]);
const bboxMp = mp => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of mp) for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};

/**
 * Phần hành lang quanh hào mà không phải hào: dải dọc tim từ lech lo − le tới hi + le, trừ hào cuối (đã bo tròn).
 * @param tuyen [{ pts, lech: [lo, hi] }] như boCongHao;  @param hao [{ rings }] hào cuối
 * @returns MultiPolygon polygon-clipping (vành đóng) — [] nếu không có tuyến / lỗi
 */
export function gonHaoCuaHanhLang(tuyen, hao, le = LE_HANH_LANG) {
  try {
    const bands = [];
    for (const t of tuyen || []) {
      if (!t || !Array.isArray(t.pts) || t.pts.length < 2 || !Array.isArray(t.lech)) continue;
      const lo = Math.min(t.lech[0], t.lech[1]), hi = Math.max(t.lech[0], t.lech[1]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= 0) continue;
      bands.push(...bandPieces(t.pts, lo - le, hi + le));
    }
    if (!bands.length) return [];
    const corridor = unionAll(bands);
    const haoMp = (hao || []).filter(w => w.rings?.[0]?.length >= 3).map(w => w.rings.map(dongV));
    return haoMp.length ? safeOp('difference', corridor, haoMp) : corridor;
  } catch { return []; }
}

/**
 * Trừ gon khỏi các vùng nước (không đụng hồ bơi `pool`; chỉ vùng có bbox giao bbox của gon); giữ mọi khoá khác; mảnh rỗng bỏ.
 * @param areas [{ rings, … }] (vành không đóng);  @param gon MultiPolygon polygon-clipping
 */
export function truGonKhoiNuoc(areas, gon) {
  if (!gon?.length) return areas;
  const [gx0, gy0, gx1, gy1] = bboxMp(gon);
  const out = [];
  for (const w of areas) {
    const r0 = w.rings?.[0];
    let giao = false;
    if (!w.pool && r0?.length >= 3) {
      let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
      for (const [x, y] of r0) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
      giao = a0 <= gx1 && a1 >= gx0 && b0 <= gy1 && b1 >= gy0;
    }
    if (!giao) { out.push(w); continue; }
    const mp = safeOp('difference', [w.rings.map(dongV)], gon);
    for (const poly of mp) if (poly[0]?.length >= 4) out.push({ ...w, rings: poly.map(r => r.slice(0, -1)) });
  }
  return out;
}
