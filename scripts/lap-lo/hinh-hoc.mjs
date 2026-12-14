// Chép từ tinymap scripts/saban/auto-fill-lib.mjs (2026-12-14), chỉnh import — chỉ phần cần cho fit-template:
// convexHull, orientedRectOf (fit-template-lib) và featuresOf, roadLines (CLI fit-template.mjs). Không chép cả auto-fill.
import { orientedRect, ringArea, cleanRing } from '../../src/geo.js';

const D2R = Math.PI / 180;

/** Bao lồi (chuỗi đơn điệu), CCW. */
export function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Hình chữ nhật bao nhỏ nhất có hướng của tập điểm (qua bao lồi): { corners (CCW), lenU, lenV, angle (độ, hướng cạnh dài từ Bắc) }. */
export function orientedRectOf(points) {
  const hull = convexHull(points);
  const r = orientedRect(hull);
  if (!r) return null;
  let c = r.corners;
  if (ringArea(c) < 0) c = c.slice().reverse();
  const long = r.lenU >= r.lenV ? [c[1][0] - c[0][0], c[1][1] - c[0][1]] : [c[2][0] - c[1][0], c[2][1] - c[1][1]];
  let angle = (Math.atan2(long[0], long[1]) / D2R) % 180;
  if (angle < 0) angle += 180;
  return { corners: c, lenU: r.lenU, lenV: r.lenV, angle };
}

export function featuresOf(x) {
  if (!x) return [];
  if (Array.isArray(x)) return x.flatMap(featuresOf);
  if (x.type === 'FeatureCollection') return x.features || [];
  if (x.type === 'Feature') return [x];
  return x.type && x.coordinates ? [{ type: 'Feature', properties: {}, geometry: x }] : [];
}

/** Tim đường (nen.duong) → [{ pts (cục bộ), width (lòng đường, m) }]: lộ giới × heSoLoGioi, thiếu → rongMacDinh. */
export function roadLines(nen, proj, cfgDuong = { rongMacDinh: 12, heSoLoGioi: 0.6, rongMin: 6, rongMax: 48 }) {
  const out = [];
  for (const f of featuresOf(nen?.duong)) {
    const g = f.geometry;
    const parts = g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : [];
    const lg = +f.properties?.logioi;
    const w = Number.isFinite(lg) && lg > 0 ? Math.max(cfgDuong.rongMin, Math.min(cfgDuong.rongMax, lg * cfgDuong.heSoLoGioi)) : cfgDuong.rongMacDinh;
    for (const cs of parts) {
      const pts = cleanRing(cs.map(c => proj.toXY(c[0], c[1])));
      if (pts.length >= 2) out.push({ pts, width: w });
    }
  }
  return out;
}
