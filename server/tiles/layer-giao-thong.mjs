// Lớp giao thông HIỆN TRẠNG (đợt 1 spec 2026-12-09-nguon-ifc-quy-hoach): các mảnh lòng đường đã trải mặt (đo trên ảnh Apple, mép ngoài
// theo IFC, cao độ IFC) từ data/du-an/<id>/ifc/giao-thong-hien-trang.json (scripts/ifc/giao_thong_hien_trang.py) → MỘT mesh phẳng
// 'Đường hiện trạng' thay mesh 'Đường' tự sinh của composeStatic. Thuần THREE + I/O đọc tệp; không có tệp → null (dựng như cũ).
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { clipToRing } from './clip.mjs';
import { triangulateMp } from '../../src/saban/duong-noi-bo-mesh.js';

/** Mặt đường cao hơn mặt đất (y 0) và mảng xanh (≤ 0,024), thấp hơn đường nội bộ khảo sát không liên quan (0,03 ở lô) — vật liệu có polygonOffset. */
export const LO_Y_ROAD = 0.05;
const COLOR = { 'da-lam': '#7d7f82', 'dang-lam': '#8d8a82', 'hien-huu': '#6e7073' };
const RANK = { 'dang-lam': 0, 'hien-huu': 1, 'da-lam': 2 };   // mảnh ưu tiên cao vẽ sau, nâng thêm 2 mm mỗi bậc
const FILE = 'ifc/giao-thong-hien-trang.json';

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

/**
 * fc: GeoJSON mảnh (lon/lat[/z]); proj: makeProjection (toXY); caoDoGoc: m (không phải số → 0); ring: areaRing (mét cục bộ).
 * → THREE.Mesh 'Đường hiện trạng' (không index; y = z − caoDoGoc + LO_Y_ROAD, thiếu z → mặt đất) hoặc null khi không còn tam giác nào.
 * userData.manh = [{ o, trang_thai, nguon }] theo thứ tự mảnh được dùng.
 */
export function giaoThongMesh(fc, proj, caoDoGoc, ring) {
  const g0 = Number.isFinite(caoDoGoc) ? caoDoGoc : 0;
  const feats = (fc?.features ?? [])
    .filter(f => f?.geometry?.type === 'Polygon' && Array.isArray(f.geometry.coordinates))
    .map((f, i) => ({ f, i, r: RANK[f.properties?.trang_thai] ?? 1 }))
    .sort((a, b) => a.r - b.r || a.i - b.i);
  const pos = [], col = [], manh = [];
  const c = new THREE.Color();
  for (const { f, r } of feats) {
    const rings = f.geometry.coordinates
      .map(rg => (Array.isArray(rg) ? rg : []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])))
      .filter(rg => rg.length >= 3);
    if (!rings.length) continue;
    // z từng đỉnh (thiếu → trung vị z của mảnh, hoặc 0); toạ độ mét cục bộ
    const zs = rings.flat().map(p => p[2]).filter(Number.isFinite).sort((a, b) => a - b);
    const med = zs.length ? zs[zs.length >> 1] : null;
    const zOf = p => (Number.isFinite(p[2]) ? p[2] : med ?? g0) - g0;
    const loc = rings.map(rg => closed(rg.map(p => { const [x, y] = proj.toXY(p[0], p[1]); return [x, y, zOf(p)]; })));
    const flat = [];
    triangulateMp([loc.map(rg => rg.map(p => [p[0], p[1]]))], 0, flat);
    if (!flat.length) continue;
    // y của đỉnh mới (cắt / tam giác hoá lại) = nội suy theo mặt phẳng z của mảnh: mảnh dài ≤ 20 m nên coi z gần hằng → trung bình z
    const zm = loc[0].reduce((s, p) => s + p[2], 0) / loc[0].length;
    const y = zm + LO_Y_ROAD + r * 0.002;
    for (let k = 0; k < flat.length; k += 3) flat[k + 1] = y;
    c.set(COLOR[f.properties?.trang_thai] ?? COLOR['hien-huu']);
    for (let k = 0; k < flat.length / 3; k++) col.push(c.r, c.g, c.b);
    pos.push(...flat);
    manh.push({ o: f.properties?.o ?? null, trang_thai: f.properties?.trang_thai ?? null, nguon: f.properties?.nguon ?? null });
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const cut = clipToRing(g, ring);
  if (!cut.getAttribute('position').count) return null;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'duong-ht';
  const mesh = new THREE.Mesh(cut, m);
  mesh.name = 'Đường hiện trạng';
  mesh.receiveShadow = true;
  mesh.userData.manh = manh;
  return mesh;
}
