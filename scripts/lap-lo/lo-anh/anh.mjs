// Chép từ tinymap scripts/saban/lo-anh/anh.mjs (2026-12-15) — chỉ phần Esri (tile, nen, mauTrongVanh, luoiSvg, polySvg, ghiPng, ghiKiem);
// bỏ nguồn Apple Maps / ảnh 360 (chỉ để khoanh tay). lonLatToPixel chép từ tinymap scripts/saban/mau-mai-lib.mjs.
// Ảnh vệ tinh Esri quanh một lô + lưới mét cục bộ của lô (gốc = trọng tâm lô, x Đông, y Bắc) — để kiểm GLB dựng ra và lấy màu mái.
// Ô ảnh đệm ở tests/out/cache/esri/<z>/<x>/<y>.jpg (không ghi vào tinymap; đọc bộ đệm tinymap nếu có, CHỈ ĐỌC).
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// sharp: dùng CHUNG bản mà @gltf-transform/functions (ndarray-pixels → sharp 0.35) đã nạp. Repo còn sharp 0.32 ở gốc node_modules;
// hai libvips khác bản trong một tiến trình làm hỏng nhau (Windows: ERR_DLOPEN_FAILED / VIPS_IS_OBJECT assertion).
export const sharp = createRequire(import.meta.resolve('ndarray-pixels'))('sharp');

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const CACHE = path.join(ROOT, 'tests/out/cache/esri');
const CACHE_TINYMAP = 'E:/Work/tinymap/tinymap/tools/cache/esri';
const URL_T = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const TILE = 256;

/** lon/lat WGS84 (độ) → điểm ảnh toàn cầu Web Mercator ở mức z (số thực). */
export function lonLatToPixel(lon, lat, z) {
  const n = TILE * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}

export async function tile(z, x, y) {
  for (const dir of [CACHE, CACHE_TINYMAP]) {
    const f = path.join(dir, String(z), String(x), `${y}.jpg`);
    if (existsSync(f)) return fs.readFile(f);
  }
  const r = await fetch(URL_T.replace('{z}', z).replace('{x}', x).replace('{y}', y), { headers: { 'User-Agent': 'digitaltwin-saban/1.0' } });
  if (!r.ok) return null;
  const b = Buffer.from(await r.arrayBuffer());
  const f = path.join(CACHE, String(z), String(x), `${y}.jpg`);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, b);
  return b;
}

/**
 * Ảnh nền theo khung [u0, v0, u1, v1] (m) của hệ trục lô: u = trục xoay `truc` độ (ngược kim đồng hồ từ Đông), v ⟂ u; gốc = `org`
 * (cục bộ dự án). Ảnh ra: u sang phải, v lên trên, `k` px/m (lấy mẫu song tuyến từ ô Esri z).
 * → { raw: RGB, w, h, k, toPx([x, y]) (m cục bộ quanh org → px), uv([x, y]) → [u, v], xy([u, v]) → [x, y] }.
 */
export async function nen(proj, org, box, { z = 18, k = 4, truc = 0 } = {}) {
  const c = Math.cos(truc * Math.PI / 180), s = Math.sin(truc * Math.PI / 180);
  const xy = ([u, v]) => [u * c - v * s, u * s + v * c];
  const uv = ([x, y]) => [x * c + y * s, -x * s + y * c];
  const G = p => { const q = xy(p); const [lo, la] = proj.toLL(org[0] + q[0], org[1] + q[1]); return lonLatToPixel(lo, la, z); };
  const cs = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(G);
  const gx0 = Math.floor(Math.min(...cs.map(p => p[0]))) - 2, gy0 = Math.floor(Math.min(...cs.map(p => p[1]))) - 2;
  const gx1 = Math.ceil(Math.max(...cs.map(p => p[0]))) + 2, gy1 = Math.ceil(Math.max(...cs.map(p => p[1]))) + 2;
  const tx0 = Math.floor(gx0 / 256), tx1 = Math.floor(gx1 / 256), ty0 = Math.floor(gy0 / 256), ty1 = Math.floor(gy1 / 256);
  const comps = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const b = await tile(z, tx, ty);
    if (b) comps.push({ input: b, left: (tx - tx0) * 256, top: (ty - ty0) * 256 });
  }
  const MW = (tx1 - tx0 + 1) * 256, MH = (ty1 - ty0 + 1) * 256;
  const M = await sharp({ create: { width: MW, height: MH, channels: 3, background: '#000' } }).composite(comps).removeAlpha().raw().toBuffer();
  const w = Math.round((box[2] - box[0]) * k), h = Math.round((box[3] - box[1]) * k);
  const raw = Buffer.alloc(w * h * 3);
  // ánh xạ affine (u, v) → px Mercator (tuyến tính đủ chính xác trong vài trăm mét)
  const P0 = G([box[0], box[3]]), Pu = G([box[0] + 1, box[3]]), Pv = G([box[0], box[3] - 1]);
  const du = [Pu[0] - P0[0], Pu[1] - P0[1]], dv = [Pv[0] - P0[0], Pv[1] - P0[1]];
  const ox = tx0 * 256, oy = ty0 * 256;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (i + 0.5) / k, b = (j + 0.5) / k;
    const X = P0[0] + du[0] * a + dv[0] * b - ox - 0.5, Y = P0[1] + du[1] * a + dv[1] * b - oy - 0.5;
    const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
    if (x0 < 0 || y0 < 0 || x0 + 1 >= MW || y0 + 1 >= MH) continue;
    for (let ch = 0; ch < 3; ch++) {
      const q = (yy, xx) => M[(yy * MW + xx) * 3 + ch];
      raw[(j * w + i) * 3 + ch] = Math.round(q(y0, x0) * (1 - fx) * (1 - fy) + q(y0, x0 + 1) * fx * (1 - fy) + q(y0 + 1, x0) * (1 - fx) * fy + q(y0 + 1, x0 + 1) * fx * fy);
    }
  }
  const toPx = p => { const [u, v] = uv(p); return [(u - box[0]) * k, (box[3] - v) * k]; };
  return { raw, w, h, k, toPx, uv, xy, box, truc };
}

/** Màu trung vị (sRGB '#rrggbb') của ảnh trong vành (m cục bộ lô), co vào `inset` m. null nếu ít điểm. */
export function mauTrongVanh(N, ring, inset = 1.5) {
  const px = ring.map(N.toPx);
  const xs = px.map(p => p[0]), ys = px.map(p => p[1]);
  const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const dSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); };
  const R = [], G = [], B = [];
  const ins = inset * N.k;
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(N.h - 1, Math.ceil(Math.max(...ys))); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(N.w - 1, Math.ceil(Math.max(...xs))); x++) {
      if (!inside(x + 0.5, y + 0.5, px)) continue;
      let d = Infinity; for (let i = 0; i < px.length; i++) d = Math.min(d, dSeg(x + 0.5, y + 0.5, px[i], px[(i + 1) % px.length]));
      if (d < ins) continue;
      const o = (y * N.w + x) * 3; R.push(N.raw[o]); G.push(N.raw[o + 1]); B.push(N.raw[o + 2]);
    }
  if (R.length < 6) return null;
  const med = a => a.sort((p, q) => p - q)[a.length >> 1];
  return '#' + [med(R), med(G), med(B)].map(v => v.toString(16).padStart(2, '0')).join('');
}

/** SVG lưới mét theo trục u/v của ảnh (mỗi `buoc` m, đậm + nhãn mỗi `dam` m). */
export function luoiSvg(N, box, { buoc = 10, dam = 50 } = {}) {
  let s = '';
  const X = u => ((u - N.box[0]) * N.k).toFixed(1), Y = v => ((N.box[3] - v) * N.k).toFixed(1);
  const st = t => (Math.abs(t % dam) < 1e-6 ? 'stroke="#00e5ff" stroke-width="1.1" stroke-opacity="0.95"' : 'stroke="#00e5ff" stroke-width="0.6" stroke-opacity="0.5"');
  for (let u = Math.ceil(N.box[0] / buoc) * buoc; u <= N.box[2]; u += buoc) s += `<line x1="${X(u)}" y1="0" x2="${X(u)}" y2="${N.h}" ${st(u)}/>`;
  for (let v = Math.ceil(N.box[1] / buoc) * buoc; v <= N.box[3]; v += buoc) s += `<line x1="0" y1="${Y(v)}" x2="${N.w}" y2="${Y(v)}" ${st(v)}/>`;
  const t = (x, y, txt) => `<text x="${x}" y="${y}" font-size="12" font-family="Arial" font-weight="bold" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${txt}</text>`;
  for (let u = Math.ceil(N.box[0] / dam) * dam; u <= N.box[2]; u += dam) { s += t(+X(u) + 2, 13, u); s += t(+X(u) + 2, N.h - 3, u); }
  for (let v = Math.ceil(N.box[1] / dam) * dam; v <= N.box[3]; v += dam) { s += t(2, +Y(v) - 3, v); s += t(N.w - 30, +Y(v) - 3, v); }
  return s;
}

export const polySvg = (N, ring, st) => `<polygon points="${ring.map(N.toPx).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" ${st}/>`;

export async function ghiPng(N, svg, out) {
  const over = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N.w}" height="${N.h}">${svg}</svg>`);
  await sharp(N.raw, { raw: { width: N.w, height: N.h, channels: 3 } }).composite([{ input: over, top: 0, left: 0 }]).png().toFile(out);
}

/** Ảnh kiểm 3 khung cạnh nhau: ảnh gốc | GLB (đặc) | GLB 50 % chồng ảnh — cùng lưới + ranh lô. */
export async function ghiKiem(N, glbSvg, overSvg, out) {
  const mk = async (svg) => sharp(N.raw, { raw: { width: N.w, height: N.h, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N.w}" height="${N.h}">${svg}</svg>`), top: 0, left: 0 }]).png().toBuffer();
  const a = await mk(overSvg), b = await mk(`<rect width="${N.w}" height="${N.h}" fill="#000" fill-opacity="0.55"/>${glbSvg}${overSvg}`), c = await mk(`<g opacity="0.5">${glbSvg}</g>${overSvg}`);
  const g = 6;
  await sharp({ create: { width: N.w * 3 + 2 * g, height: N.h, channels: 3, background: '#fff' } })
    .composite([{ input: a, left: 0, top: 0 }, { input: b, left: N.w + g, top: 0 }, { input: c, left: 2 * (N.w + g), top: 0 }]).png().toFile(out);
}
