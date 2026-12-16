// Hình IFC thật của cống hộp cho lớp tile ngầm (layer-ha-tang.mjs): GLB phần tử THÔ `data/du-an/<id>/bim/phan-tu/*.glb`
// (scripts/ifc/xuat_bim.py, mục `phanTu` của bim/danh-muc.json) → hàn đỉnh → giản lược (meshoptimizer) → tam giác toạ độ cảnh.
// Đọc GLB thô (đỉnh float, chưa lượng tử hoá) và nhân ma trận node bằng số thực: không vướng lỗi kẹp đỉnh của GLB nén meshopt
// (commit 8c2ef46). Khi chọn / khung BIM trang xem vẫn dùng GLB đầy đủ của bản dựng (`<bản>/bim/phan-tu/`).
// Trục: gốc GLB = tâm đáy hộp bao `goc` [Đông, Bắc, cao độ IFC]; đỉnh glTF (x, y lên, z) → cục bộ (x, −z, y) + goc → cảnh
// (x Đông, y = cao độ − caoDoGoc, z = −Bắc) = (x + goc0, y + goc2 − caoDoGoc, z − goc1) — cùng phép `hinhCongXuyen` (src/xem/main.js).
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO, Logger } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

/** Mục tiêu giản lược: số tam giác tối đa mỗi phần tử khi sai số còn trong SAI_SO_TOI_DA. */
export const TAM_GIAC_MUC_TIEU = 300;
/**
 * Sai số hình tối đa của giản lược (m, tuyệt đối). Cống hộp cao 3,3–5,4 m, dài tới 600 m: ép mọi phần tử về 300 tam giác thì cống dài
 * (So30: 6 468 tam giác) mất cả thành lẫn cánh (sai số ~3 m) — nên dừng ở sai số này dù còn quá mục tiêu (≈ 10 / 156 phần tử).
 * 0,3 m < bề dày thành, cánh: hình vẫn đọc ra hộp có thành, đáy, cánh hai đầu.
 */
export const SAI_SO_TOI_DA = 0.3;
/** Lưới hàn đỉnh (m): đỉnh trùng nhau trong 1 mm là một (GLB thô ghi ba đỉnh riêng mỗi tam giác). */
const LUOI_HAN = 1e-3;

let ioP = null;
function getIO() {
  ioP ??= Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]).then(() => {
    const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    io.setLogger(new Logger(Logger.Verbosity.SILENT));
    return io;
  });
  return ioP;
}

/**
 * GLB (Buffer) → { pos: Float32Array (glTF, ma trận thế giới của node đã nhân), idx: Uint32Array } gộp mọi primitive tam giác.
 * Không có tam giác → ném Error.
 */
export async function docHinhGlb(buf) {
  const io = await getIO();
  const doc = await io.readBinary(new Uint8Array(buf));
  const P = [], I = [];
  const v = [0, 0, 0];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const goc = P.length / 3;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        for (let r = 0; r < 3; r++) P.push(M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]);
      }
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) I.push(goc + (idx ? idx.getScalar(i + k) : i + k));
    }
  }
  if (!I.length) throw new Error('GLB không có tam giác');
  return { pos: new Float32Array(P), idx: new Uint32Array(I) };
}

/** Hàn đỉnh theo lưới LUOI_HAN, bỏ tam giác suy biến (hai đỉnh trùng sau hàn). → { pos, idx } mới. */
export function hanDinh({ pos, idx }) {
  const khoa = new Map(), Q = [], remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const k = `${Math.round(pos[3 * i] / LUOI_HAN)},${Math.round(pos[3 * i + 1] / LUOI_HAN)},${Math.round(pos[3 * i + 2] / LUOI_HAN)}`;
    let r = khoa.get(k);
    if (r === undefined) { r = Q.length / 3; khoa.set(k, r); Q.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); }
    remap[i] = r;
  }
  const I = [];
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a !== b && b !== c && a !== c) I.push(a, b, c);
  }
  return { pos: new Float32Array(Q), idx: new Uint32Array(I) };
}

/**
 * Hàn đỉnh + giản lược (MeshoptSimplifier, sai số tuyệt đối) về ≤ `mucTieu` tam giác nếu sai số ≤ `saiSo` m; không thì dừng ở sai số
 * đó. Cần `await MeshoptSimplifier.ready` trước (docHinhGlb / napHinhCong đã chờ). → { pos, idx } (đỉnh không dùng vẫn nằm trong pos).
 */
export function toiGianHinh(hinh, { mucTieu = TAM_GIAC_MUC_TIEU, saiSo = SAI_SO_TOI_DA } = {}) {
  const h = hanDinh(hinh);
  if (h.idx.length / 3 <= mucTieu) return h;
  const [idx] = MeshoptSimplifier.simplify(h.idx, h.pos, 3, mucTieu * 3, saiSo, ['ErrorAbsolute']);
  return { pos: h.pos, idx };
}

/**
 * Đặt hình glTF { pos, idx } vào cảnh: gốc GLB = `goc` [Đông, Bắc, cao độ IFC] → Float32Array tam giác không index (toạ độ cảnh).
 * (x, y, z) glTF → (x + goc0, y + goc2 − caoDoGoc, z − goc1). Phép tịnh tiến thuần: chiều mặt giữ nguyên.
 */
export function datHinhCong({ pos, idx }, goc, caoDoGoc = 0) {
  const out = new Float32Array(idx.length * 3);
  const dx = goc[0], dy = goc[2] - caoDoGoc, dz = -goc[1];
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] * 3;
    out[3 * i] = pos[j] + dx; out[3 * i + 1] = pos[j + 1] + dy; out[3 * i + 2] = pos[j + 2] + dz;
  }
  return out;
}

const so = v => typeof v === 'number' && Number.isFinite(v);
const TEN_GLB = /^[A-Za-z0-9][A-Za-z0-9._-]*\.glb$/;

/**
 * Nạp hình tối giản của mọi cống trong `phanTu` (bim/danh-muc.json: { 'ifc:<GlobalId>': { tep, goc } }) từ `<bimDir>/phan-tu/<tep>`.
 * Mục hỏng (goc thiếu, tên tệp lạ, tệp thiếu / hỏng) → bỏ, ghi `loi` (lớp ngầm dựng trụ như cũ cho mã đó).
 * → { hinh: Map<GlobalId, { tamGiac: Float32Array (cảnh), x, y (tâm hộp bao 2D, Đông / Bắc), soTamGiac, goc: số tam giác GLB thô }>,
 *     loi: [{ khoa, loi }] }.
 */
export async function napHinhCong({ bimDir, phanTu, caoDoGoc = 0, mucTieu = TAM_GIAC_MUC_TIEU, saiSo = SAI_SO_TOI_DA }) {
  const hinh = new Map(), loi = [];
  if (!phanTu || typeof phanTu !== 'object' || Array.isArray(phanTu)) return { hinh, loi };
  await getIO();
  for (const k of Object.keys(phanTu).sort()) {
    const d = phanTu[k];
    if (!k.startsWith('ifc:')) { loi.push({ khoa: k, loi: 'khoá không phải ifc:<GlobalId>' }); continue; }
    if (!Array.isArray(d?.goc) || d.goc.length !== 3 || !d.goc.every(so)) { loi.push({ khoa: k, loi: 'thiếu goc [x, y, z]' }); continue; }
    if (typeof d.tep !== 'string' || !TEN_GLB.test(d.tep)) { loi.push({ khoa: k, loi: `tên tệp không hợp lệ: ${d.tep}` }); continue; }
    let tho;
    try { tho = await docHinhGlb(await fs.readFile(path.join(bimDir, 'phan-tu', d.tep))); } catch (e) { loi.push({ khoa: k, loi: `${d.tep}: ${e.code ?? e.message}` }); continue; }
    const g = toiGianHinh(tho, { mucTieu, saiSo });
    const t = datHinhCong(g, d.goc, caoDoGoc);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < t.length; i += 3) { x0 = Math.min(x0, t[i]); x1 = Math.max(x1, t[i]); z0 = Math.min(z0, t[i + 2]); z1 = Math.max(z1, t[i + 2]); }
    hinh.set(k.slice(4), { tamGiac: t, x: (x0 + x1) / 2, y: -(z0 + z1) / 2, soTamGiac: t.length / 9, goc: tho.idx.length / 3 });
  }
  return { hinh, loi };
}
