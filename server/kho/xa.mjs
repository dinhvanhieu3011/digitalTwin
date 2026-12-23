// Mức nhìn xa (spec 2026-12-23 mục 5.1). `net`: đường tim mọi tuyến, vẽ bằng nét rộng cố định trên màn hình. `anh`: ảnh nhìn từ trên, nền trong suốt.
import sharp from 'sharp';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { glbNet } from '../tiles/muc-xa.mjs';
import { rai } from './phu.mjs';

/**
 * Đường tim [[[x, y, cao], …], …] của nhiều đối tượng → GLB đoạn thẳng; đường chỉ có một điểm là vật dạng điểm, vẽ thành chấm. null khi không có gì để vẽ
 * (đoạn ngắn hơn `boNganM` thì bỏ).
 */
export async function glbDuongTim(cacTruc, mau, { boNganM = 2, doi = p => p } = {}) {
  const p = [], c = [];
  for (const truc of cacTruc) for (const day of truc) {
    if (day.length === 1) c.push(day[0][0], day[0][2], -day[0][1]);
    for (let i = 0; i + 1 < day.length; i++) {
      const [a, b] = [day[i], day[i + 1]];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= boNganM) p.push(a[0], a[2], -a[1], b[0], b[2], -b[1]);
    }
  }
  return p.length || c.length ? glbNet(doi(Float32Array.from(p)), mau, doi(Float32Array.from(c))) : null;
}

/** Tấm vẽ vuông P × P điểm, góc dưới trái (x, y), cạnh c (m). `phu`: độ phủ; `mau`: màu tuyến tính × độ phủ. */
export function taoTam({ x, y, c, P = 2048 }) {
  const phu = new Float32Array(P * P), mau = new Float32Array(P * P * 3), e = c / P;
  return {
    x, y, c, P, phu, mau,
    ve(tamGiac, [r, g, b]) {
      rai(tamGiac, e, (px, py, dt) => {
        const i = Math.floor((px - x) / e), j = Math.floor((y + c - py) / e);
        if (i < 0 || j < 0 || i >= P || j >= P) return;
        const k = j * P + i, w = dt / (e * e);
        phu[k] += w; mau[k * 3] += w * r; mau[k * 3 + 1] += w * g; mau[k * 3 + 2] += w * b;
      });
    },
  };
}
/** Thu nhỏ `s` lần: trung bình mỗi khối s × s điểm của độ phủ (cắt ở 1) và màu × độ phủ. */
export function thuNho({ P, phu, mau, x, y, c }, s) {
  const n = P / s, k = new Float32Array(n * n), m = new Float32Array(n * n * 3);
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
    const a = j * P + i, p = phu[a];
    if (!p) continue;
    const b = Math.floor(j / s) * n + Math.floor(i / s), q = (p > 1 ? 1 / p : 1) / (s * s);
    k[b] += p * q;
    for (let h = 0; h < 3; h++) m[b * 3 + h] += mau[a * 3 + h] * q;
  }
  return { x, y, c, P: n, phu: k, mau: m };
}
/** Chép tấm nhỏ vào đúng chỗ của nó trên tấm to có cùng cỡ điểm ảnh. */
export function dan(to, nho) {
  const i0 = Math.round((nho.x - to.x) / to.c * to.P), j0 = Math.round((to.y + to.c - nho.y - nho.c) / to.c * to.P);
  for (let j = 0; j < nho.P; j++) {
    const tu = j * nho.P, den = (j0 + j) * to.P + i0;
    to.phu.set(nho.phu.subarray(tu, tu + nho.P), den);
    to.mau.set(nho.mau.subarray(tu * 3, (tu + nho.P) * 3), den * 3);
  }
}
const srgb = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export function xuatWebp({ P, phu, mau }) {
  const px = Buffer.alloc(P * P * 4);
  for (let k = 0; k < P * P; k++) if (phu[k] > 0) {
    for (let h = 0; h < 3; h++) px[k * 4 + h] = srgb(Math.min(1, mau[k * 3 + h] / phu[k]));
    px[k * 4 + 3] = 255 * Math.min(1, phu[k]);
  }
  return sharp(px, { raw: { width: P, height: P, channels: 4 } }).webp({ quality: 60, alphaQuality: 30, effort: 2 }).toBuffer(); // so với mức 75/80: nhẹ hơn gần nửa, mắt không phân biệt được ở tầm nhìn dùng ảnh
}

/** Ảnh → GLB: tấm lưới n × n ô phủ đúng hình vuông của ảnh ở độ cao `cao`. `doi`: đổi toạ độ cảnh sang hệ của ô (toa-do.mjs). `doDuc`: như vật liệu của ô thật. */
export async function glbAnh(webp, { x, y, c }, { cao = 0, n = 1, doi = p => p, doDuc = 1 } = {}) {
  const doc = new Document(); doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buffer = doc.createBuffer(), p = [], uv = [], ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    p.push(x + i / n * c, cao, -(y + j / n * c)); uv.push(i / n, 1 - j / n);
    if (i < n && j < n) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  }
  const mang = (v, kieu) => doc.createAccessor().setArray(v).setType(kieu).setBuffer(buffer);
  const vl = doc.createMaterial('anh-xa').setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true).setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, doDuc])
    .setBaseColorTexture(doc.createTexture().setImage(webp).setMimeType('image/webp'));
  const prim = doc.createPrimitive().setMaterial(vl).setIndices(mang(n > 200 ? new Uint32Array(ix) : new Uint16Array(ix), 'SCALAR'))
    .setAttribute('POSITION', mang(doi(Float32Array.from(p)), 'VEC3')).setAttribute('TEXCOORD_0', mang(Float32Array.from(uv), 'VEC2'))
    .setAttribute('NORMAL', mang(Float32Array.from(p, (_, i) => (i % 3 === 1 ? 1 : 0)), 'VEC3'));
  doc.getRoot().setDefaultScene(doc.createScene().addChild(doc.createNode('Ảnh nhìn từ trên').setMesh(doc.createMesh().addPrimitive(prim))));
  return Buffer.from(await new NodeIO().registerExtensions([EXTTextureWebP]).writeBinary(doc));
}

/** Các tầng ảnh của khung vuông cạnh c: cạnh ảnh chia 4 mỗi tầng cho tới khi một điểm ảnh ≤ `pxMin` m. → [cạnh tầng 0, tầng 1, …] */
export function tangAnh(c, { P = 2048, pxMin = 6 } = {}) { const t = [c]; while (t.at(-1) / P > pxMin) t.push(t.at(-1) / 4); return t; }
/** Sai số hình học của ảnh có điểm ảnh `px` m: thay bằng mức rõ hơn khi một điểm ảnh to hơn 1,5 điểm màn hình. */
export const saiSoAnh = px => px / 1.5;
