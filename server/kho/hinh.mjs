// Hình của đối tượng → tam giác trong toạ độ cảnh (x Đông, y cao, z = −Bắc). Ba kiểu, cột `dang` của kho:
//   luoi  Float32Array tam giác có sẵn [x, y, z] × 3 mỗi tam giác
//   ong   JSON { truc: [[[x, y, cao], …], …], r }        ống tròn 8 cạnh theo đường tim
//   khoi  JSON { vanh: [[x, y], …], cao, day?, lo?: [vành lỗ, …], them?: [{ vanh, lo? }, …] }   khối đứng trên một vành (nhà, bể); `them`: các phần rời
//         cùng một đối tượng; cao = day thì chỉ là một mặt phẳng
import * as THREE from 'three';
import { DOAN_TOI_DA, hinhTru } from '../tiles/layer-ha-tang.mjs';

const nhoJson = b => JSON.parse(typeof b === 'string' ? b : Buffer.from(b).toString('utf8'));

/** Tam giác của mặt trên một khối: chỉ số đỉnh của [vành ngoài, ...các lỗ] nối liền. Vành lồi tới 4 đỉnh, không lỗ thì xoè quạt, khỏi qua bộ chia đa giác. */
function matTren(v, lo) {
  const V2 = r => r.map(([x, y]) => new THREE.Vector2(x, y));
  if (lo.length) return THREE.ShapeUtils.triangulateShape(V2(v), lo.map(V2));
  const loi = v.length <= 4 && v.every(([x, y], i) => { const b = v[(i + 1) % v.length], c = v[(i + 2) % v.length]; return (b[0] - x) * (c[1] - b[1]) - (b[1] - y) * (c[0] - b[0]) >= 0; });
  return loi ? Array.from({ length: v.length - 2 }, (_, i) => [0, i + 1, i + 2]) : THREE.ShapeUtils.triangulateShape(V2(v), []);
}
/** Vành theo đúng chiều: ngoài ngược chiều kim đồng hồ nhìn từ trên, lỗ thuận chiều. */
function dungChieu(v, nguoc) {
  let dt = 0;
  for (let i = 0, n = v.length; i < n; i++) { const [a, b] = v[i], [c, d] = v[(i + 1) % n]; dt += a * d - c * b; }
  return dt < 0 === nguoc ? v : [...v].reverse();
}
function hinhKhoi({ vanh, cao, day = 0, lo = [], them = [] }, chiMatTren) {
  const tuong = !chiMatTren && cao > day, phan = [{ vanh, lo }, ...them].map(p => {
    const ngoai = dungChieu(p.vanh, false), trong = (p.lo ?? []).map(r => dungChieu(r, true));
    return { vanh: [ngoai, ...trong], dinh: trong.length ? [ngoai, ...trong].flat() : ngoai, tren: matTren(ngoai, trong) };
  });
  const out = new Float32Array(phan.reduce((s, p) => s + p.tren.length * 9 + (tuong ? p.dinh.length * 18 : 0), 0));
  let o = 0;
  const d = ([x, y], h) => { out[o++] = x; out[o++] = h; out[o++] = -y; };
  for (const p of phan) {
    if (tuong) for (const v of p.vanh) for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; d(a, day); d(b, day); d(b, cao); d(a, day); d(b, cao); d(a, cao); }
    for (const t of p.tren) for (const i of t) d(p.dinh[i], cao);
  }
  return out;
}

/** → Float32Array, 9 số mỗi tam giác. `chiMatTren`: chỉ cần những gì nhìn thấy từ trên (khối thì bỏ tường, nhanh gấp mấy lần). */
export function tamGiac({ kieu, dang }, { chiMatTren = false } = {}) {
  if (kieu === 'luoi') { const b = Buffer.from(dang.buffer ?? dang, dang.byteOffset ?? 0, dang.byteLength); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  const d = nhoJson(dang);
  if (kieu === 'khoi') return hinhKhoi(d, chiMatTren);
  if (kieu !== 'ong') throw new Error(`kiểu hình lạ: ${kieu}`);
  const manh = [], cs = p => [p[0], p[2], -p[1]];
  for (const day of d.truc) for (let i = 0; i + 1 < day.length; i++) {
    const [a, b] = [day[i], day[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / DOAN_TOI_DA - 1e-9));
    const tai = t => a.map((v, k) => v + (b[k] - v) * t);
    for (let k = 0; k < n; k++) manh.push(hinhTru(cs(tai(k / n)), cs(tai((k + 1) / n)), d.r));
  }
  const out = new Float32Array(manh.reduce((s, m) => s + m.length, 0));
  let o = 0;
  for (const m of manh) { out.set(m, o); o += m.length; }
  return out;
}

/** Các cột suy từ hình: tâm, hộp bao, đỉnh, cỡ, ước lượng byte. */
export function doHinh(d, tg = tamGiac(d)) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, cao = -Infinity;
  for (let i = 0; i < tg.length; i += 3) {
    x0 = Math.min(x0, tg[i]); x1 = Math.max(x1, tg[i]); cao = Math.max(cao, tg[i + 1]); y0 = Math.min(y0, -tg[i + 2]); y1 = Math.max(y1, -tg[i + 2]);
  }
  if (!Number.isFinite(x0)) throw new Error('đối tượng không có hình');
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, x0, y0, x1, y1, cao, co: Math.max(x1 - x0, y1 - y0, 0.01), nang: Math.round(tg.length / 9 * 6 + 60) };
}
/** Hình ống từ đường tim; `r` nhỏ hơn 3 cm vẽ thành 3 cm để còn thấy được (như bộ dựng cũ). */
export const ong = (truc, r) => ({ kieu: 'ong', dang: Buffer.from(JSON.stringify({ truc, r: Math.max(0.03, r) })) });
/** `them`: { lo?: các vành lỗ, them?: các phần rời [{ vanh, lo? }] }. */
export const khoi = (vanh, cao, day = 0, { lo, them } = {}) => ({ kieu: 'khoi', dang: Buffer.from(JSON.stringify({ vanh, cao, day, ...(lo?.length ? { lo } : {}), ...(them?.length ? { them } : {}) })) });
export const luoi = tg => ({ kieu: 'luoi', dang: Buffer.from(tg.buffer, tg.byteOffset, tg.byteLength) });
