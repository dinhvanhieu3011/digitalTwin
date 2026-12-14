// Lớp giao thông THEO THIẾT KẾ (spec 7.9, đợt sửa giao thông 2026-12-12): các mảnh mặt đường ('duong') và hè ('he') cắt lưới ≤ 20 m từ
// 02_GiaoThong.ifc (cao độ IFC), file data/du-an/<id>/ifc/giao-thong-thiet-ke.json (scripts/ifc/giao_thong_thiet_ke.py) → MỘT mesh phẳng
// 'Đường thiết kế' thay mesh 'Đường' tự sinh của composeStatic. Slab IFC phủ kín hành lang nên phần trùng hào nước và dải phân cách cỏ
// của roadnet (engine-model daiGiua) được KHOÉT khỏi từng mảnh. `duongTai` cho biết điểm có nằm trên mặt đường (sau khoét) không — dùng
// bỏ cây trên đường. Thuần THREE + I/O đọc tệp; không có tệp → null (người gọi dựng như cũ).
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { clipToRing } from './clip.mjs';
import { triangulateMp } from '../../src/saban/duong-noi-bo-mesh.js';
import { safeOp } from '../../src/saban/flat.js';
import { pointInPolygon } from '../../src/geo.js';
import { lotToLocal } from '../../src/saban/lots.js';

/** Mặt đường cao hơn mặt đất (y 0) và mảng xanh (≤ 0,024), thấp hơn đường nội bộ khảo sát không liên quan (0,03 ở lô) — vật liệu có polygonOffset. */
export const LO_Y_ROAD = 0.05;
const COLOR = { duong: '#7d7f82', he: '#cfccc4' };
const NANG_HE = 0.002;   // hè cao hơn mặt đường 2 mm (chồng nhau ở mép → không z-fighting)
const FILE = 'ifc/giao-thong-thiet-ke.json';
const CELL = 20;         // ô chỉ mục duongTai (m); mảnh ≤ 20 m nên mỗi mảnh chiếm ≤ 4 ô

/** Đọc tệp mảnh; không có → null; hỏng → lỗi tiếng Việt nêu tên tệp. */
export async function docGiaoThong(dataRoot, duAn) {
  const f = path.join(dataRoot, 'du-an', duAn, ...FILE.split('/'));
  let text;
  try { text = await fs.readFile(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error(`${FILE} không phải JSON hợp lệ: ${e.message}`); }
  if (!d || !Array.isArray(d.features)) throw new Error(`${FILE} sai cấu trúc: thiếu mảng features`);
  return d;
}

const closed = r => { const a = r[0], b = r[r.length - 1]; return a[0] === b[0] && a[1] === b[1] ? r : [...r, a]; };
const okPt = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const ringArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
const polyArea = p => p.reduce((s, r, i) => s + (i ? -1 : 1) * ringArea(r), 0);
const mpArea = mp => mp.reduce((s, p) => s + polyArea(p), 0);
const bboxOf = ring => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};
const giao = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** Đa giác khoét [ngoài, lỗ…] → { rings (đóng), bbox } hoặc null khi hỏng / không có diện tích. */
function chuanKhoet(poly) {
  if (!Array.isArray(poly)) return null;
  const rings = poly.map(r => (Array.isArray(r) ? r : []).filter(okPt)).filter(r => r.length >= 3).map(closed);
  if (!rings.length || !(ringArea(rings[0]) > 0)) return null;
  return { rings, bbox: bboxOf(rings[0]) };
}

/**
 * fc: GeoJSON mảnh (lon/lat[/z], properties.loai 'duong' | 'he'); proj: M.proj của buildEngineModel = makeEllipsoidProjection (toXY); caoDoGoc: m (không phải số → 0).
 * khoet: danh sách đa giác [vành ngoài, lỗ…] mét cục bộ (hào nước, dải cỏ giữa) — trừ khỏi từng mảnh (chỉ đa giác có bbox giao bbox mảnh).
 * op (kiểm thử): thay safeOp.
 * → { manh: [{ loai, polys (MultiPolygon mét cục bộ, vành đóng), y }], stats: { khoetLoi, dienTichKhoet } }
 * y = trung bình z vành ngoài − caoDoGoc + LO_Y_ROAD (+ 2 mm với hè); thiếu z → mặt đất. khoetLoi = số mảnh mà phép trừ hỏng (safeOp trả
 * nguyên đầu vào dù có giao) — mảnh giữ nguyên, không ném.
 */
export function manhThietKe(fc, proj, caoDoGoc, { khoet = [], op = safeOp } = {}) {
  const g0 = Number.isFinite(caoDoGoc) ? caoDoGoc : 0;
  const kh = khoet.map(chuanKhoet).filter(Boolean);
  const manh = [];
  const stats = { khoetLoi: 0, dienTichKhoet: 0 };
  for (const f of fc?.features ?? []) {
    if (f?.geometry?.type !== 'Polygon' || !Array.isArray(f.geometry.coordinates)) continue;
    const rings = f.geometry.coordinates.map(rg => (Array.isArray(rg) ? rg : []).filter(okPt)).filter(rg => rg.length >= 3);
    if (!rings.length) continue;
    const zs = rings[0].map(p => p[2]).filter(Number.isFinite);
    const zAll = zs.length ? zs : rings.flat().map(p => p[2]).filter(Number.isFinite);
    const z = zAll.length ? zAll.reduce((s, v) => s + v, 0) / zAll.length : g0;
    const loai = f.properties?.loai === 'he' ? 'he' : 'duong';
    const y = z - g0 + LO_Y_ROAD + (loai === 'he' ? NANG_HE : 0);
    const loc = rings.map(rg => closed(rg.map(p => proj.toXY(p[0], p[1]))));
    let polys = [loc];
    const bb = bboxOf(loc[0]);
    const gan = kh.filter(k => giao(k.bbox, bb));
    if (gan.length) {
      const truoc = mpArea(polys);
      const kq = op('difference', polys, gan.map(k => k.rings));
      if (kq === polys) stats.khoetLoi++;
      else { polys = kq; stats.dienTichKhoet += truoc - mpArea(kq); }
    }
    if (!polys.length) continue;
    manh.push({ loai, polys, y });
  }
  return { manh, stats };
}

/** { manh: số mảnh, dienTich: { duong, he } (m², sau khoét) } — nhật ký dựng + meta. */
export function thongKeManh(manh) {
  const dienTich = { duong: 0, he: 0 };
  for (const m of manh) dienTich[m.loai] += mpArea(m.polys);
  return { manh: manh.length, dienTich };
}

/** → THREE.Mesh 'Đường thiết kế' (không index; màu đỉnh theo loai), cắt theo ring (areaRing); không còn tam giác → null. */
export function giaoThongMesh(manh, ring) {
  const pos = [], col = [];
  const c = new THREE.Color();
  for (const m of manh) {
    const flat = [];
    triangulateMp(m.polys, m.y, flat);
    if (!flat.length) continue;
    c.set(COLOR[m.loai] ?? COLOR.duong);
    for (let k = 0; k < flat.length / 3; k++) col.push(c.r, c.g, c.b);
    pos.push(...flat);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const cut = clipToRing(g, ring);
  if (!cut.getAttribute('position').count) return null;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.name = 'duong-ht';
  const mesh = new THREE.Mesh(cut, mat);
  mesh.name = 'Đường thiết kế';
  mesh.receiveShadow = true;
  return mesh;
}

/** (x, y) mét cục bộ → true khi điểm nằm trong một mảnh loai 'duong' (sau khoét; lỗ không tính). Lưới chỉ mục ô 20 m. */
export function duongTai(manh) {
  const luoi = new Map();
  const key = (i, j) => i * 1048576 + j;   // |i|, |j| < 2^19 (≤ 10 000 km)
  for (const m of manh) {
    if (m.loai !== 'duong') continue;
    for (const rings of m.polys) {
      const bbox = bboxOf(rings[0]);
      const e = { rings, bbox };
      for (let i = Math.floor(bbox[0] / CELL); i <= Math.floor(bbox[2] / CELL); i++) {
        for (let j = Math.floor(bbox[1] / CELL); j <= Math.floor(bbox[3] / CELL); j++) {
          const k = key(i, j);
          const l = luoi.get(k);
          if (l) l.push(e); else luoi.set(k, [e]);
        }
      }
    }
  }
  return (x, y) => {
    const l = luoi.get(key(Math.floor(x / CELL), Math.floor(y / CELL)));
    if (!l) return false;
    for (const e of l) if (x >= e.bbox[0] && x <= e.bbox[2] && y >= e.bbox[1] && y <= e.bbox[3] && pointInPolygon(x, y, e.rings)) return true;
    return false;
  };
}

/** Lô Songsuoi có ≥ tỉ lệ này diện tích nằm dưới mặt đường IFC chưa khoét → kênh giữa hai đường một chiều (spec 7.9 điểm 4b). */
export const TI_LE_KENH_GIUA = 0.5;

/** Lô cây xanh chuyên dụng (CXCD) rộng ≥ bấy nhiêu mét, ≥ 50 % dưới mặt đường IFC chưa khoét → cũng là hào giữa hai đường (chủ dự án, 2026-12-14). */
export const RONG_HAO_CXCD = 20;

/** Chỉ số bề rộng của lô: 4A/P (đường kính thuỷ lực) — dải dài w×L cho ≈ 2w (10×150 → 18,75), nên ngưỡng RONG_HAO_CXCD = 20 ứng với bề rộng thực ≈ 10 m. */
function beRongUocTinh(rings) {
  let A = 0, P = 0;
  for (const part of rings) {   // chỉ vành ngoài: lỗ (lô kênh nằm lọt trong) không làm lô hẹp đi
    const r = part[0];
    let a = 0;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      a += (p[0] * q[1] - q[0] * p[1]) / 2;
      P += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    A += Math.abs(a);
  }
  return P > 0 ? 4 * A / P : 0;
}

/**
 * Lô kênh (chiTieu.phanLop có "Songsuoi") và lô cây xanh chuyên dụng rộng ≥ RONG_HAO_CXCD m ("Cayxanhchuyendung") nằm dưới mặt đường IFC
 * chưa khoét ≥ tiLe diện tích. Đo bằng lưới điểm mẫu `buoc` m (lệch nửa bước khỏi bbox) trong lô; lô hẹp không dính điểm nào thì chia nhỏ
 * bước (≤ 6 lần). trenDuongTho = duongTai(manh chưa khoét).
 * → [{ ma, rings, loai }]: rings = các phần [vành ngoài, lỗ…] mét cục bộ (như lotToLocal), loai 'kenh' | 'cxcd', thứ tự theo lots.
 */
export function kenhGiuaDuong(lots, proj, trenDuongTho, { tiLe = TI_LE_KENH_GIUA, buoc = 2 } = {}) {
  const out = [];
  for (const l of lots ?? []) {
    const phanLop = String(l?.chiTieu?.phanLop ?? '');
    const loai = /Songsuoi/.test(phanLop) ? 'kenh' : /Cayxanhchuyendung/.test(phanLop) ? 'cxcd' : null;
    if (!loai) continue;
    const { rings, bbox } = lotToLocal(l, proj);
    if (!rings.length) continue;
    if (loai === 'cxcd' && beRongUocTinh(rings) < RONG_HAO_CXCD) continue;
    let trong = 0, tren = 0;
    for (let b = buoc, k = 0; k < 7 && !trong; b /= 2, k++) {
      for (let x = bbox[0] + b / 2; x < bbox[2]; x += b) {
        for (let y = bbox[1] + b / 2; y < bbox[3]; y += b) {
          if (!rings.some(part => pointInPolygon(x, y, part))) continue;
          trong++;
          if (trenDuongTho(x, y)) tren++;
        }
      }
    }
    if (trong && tren / trong >= tiLe) out.push({ ma: String(l.ma), rings, loai });
  }
  return out;
}
