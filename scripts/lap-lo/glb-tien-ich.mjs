// Tiện ích dựng/ghi GLB dùng chung cho dung-lo-anh.mjs và dich-vu.mjs (tách 2026-12-15, giữ nguyên hàm).
import { createHash } from 'node:crypto';
import { getBounds } from '@gltf-transform/core';
import { getIO } from './fit-template.mjs';
import { sharp } from './lo-anh/anh.mjs';

const r4 = v => Math.round(v * 10000) / 10000;
export const sha256 = b => createHash('sha256').update(b).digest('hex');

/** bbox / số nút / số tam giác của GLB (như thongSoGlb trong lap-lo-trong.mjs). */
export async function thongSoGlb(buf) {
  const doc = await (await getIO()).readBinary(buf);
  const root = doc.getRoot();
  const b = getBounds(root.getDefaultScene() || root.listScenes()[0]);
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices() ? p.getIndices().getCount() / 3 : p.getAttribute('POSITION').getCount() / 3;
  const bbox = { x: r4(b.max[0] - b.min[0]), y: r4(b.max[1] - b.min[1]), z: r4(b.max[2] - b.min[2]), min: b.min.map(r4), max: b.max.map(r4) };
  return { bbox, nodes: root.listNodes().length, tris: Math.round(tris) };
}

/** Chép từ tinymap scripts/saban/lo-anh/dung-lo.mjs: tam giác GLB (x Đông, −z Bắc) → SVG nhìn từ trên (màu vật liệu, cao vẽ sau). */
export async function svgTuGlb(buf, N) {
  const doc = await (await getIO()).readBinary(buf);
  const tris = [];
  doc.getRoot().listScenes()[0].traverse(n => {
    const mesh = n.getMesh(); if (!mesh) return;
    const M = n.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const a = p.getAttribute('POSITION'), ix = p.getIndices();
      const f = p.getMaterial()?.getBaseColorFactor() || [0.6, 0.6, 0.6, 1];
      const col = f.slice(0, 3).map(v => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
      const V = []; const e = [];
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); V.push([M[0] * e[0] + M[4] * e[1] + M[8] * e[2] + M[12], M[1] * e[0] + M[5] * e[1] + M[9] * e[2] + M[13], M[2] * e[0] + M[6] * e[1] + M[10] * e[2] + M[14]]); }
      const n3 = ix ? ix.getCount() : V.length;
      for (let i = 0; i < n3; i += 3) { const t = [0, 1, 2].map(k => V[ix ? ix.getScalar(i + k) : i + k]); tris.push({ t, col, y: Math.max(t[0][1], t[1][1], t[2][1]) }); }
    }
  });
  tris.sort((p, q) => p.y - q.y);
  let s = '';
  for (const { t, col } of tris) {
    const P = t.map(v => N.toPx([v[0], -v[2]]));
    if (Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0])) < 0.02) continue;
    s += `<polygon points="${P.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="rgb(${col})"/>`;
  }
  return s;
}

/** Nền xám (không mạng): cùng dạng nen() để vẽ ảnh nhỏ / ảnh kiểm. */
export function nenXam(box, { k = 4, truc = 0 } = {}) {
  const c = Math.cos(truc * Math.PI / 180), s = Math.sin(truc * Math.PI / 180);
  const uv = ([x, y]) => [x * c + y * s, -x * s + y * c];
  const w = Math.round((box[2] - box[0]) * k), h = Math.round((box[3] - box[1]) * k);
  const toPx = p => { const [u, v] = uv(p); return [(u - box[0]) * k, (box[3] - v) * k]; };
  return { raw: Buffer.alloc(w * h * 3, 70), w, h, k, toPx, uv, box, truc };
}

/** Ảnh nhỏ thư viện (≤ 256 px): GLB nhìn từ trên chồng ảnh nền, ranh lô đỏ. */
export async function anhNho(N, glbSvg, lotSvg) {
  const over = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N.w}" height="${N.h}">${glbSvg}${lotSvg}</svg>`);
  const full = await sharp(N.raw, { raw: { width: N.w, height: N.h, channels: 3 } }).composite([{ input: over, top: 0, left: 0 }]).png().toBuffer();
  return sharp(full).resize(256, 256, { fit: 'contain', background: '#202020' }).png().toBuffer();
}
