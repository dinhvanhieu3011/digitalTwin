// Đọc tệp mô hình 3D người dùng tải lên (spec mục 19.4): GLB; OBJ; .zip chứa glTF + bin + ảnh hoặc OBJ + MTL + ảnh → một dạng chung để server/kho/mo-hinh.mjs dựng ba mức.
// Không bỏ sót mà không báo: ảnh thiếu hay không đọc được đều nêu tên. Chạy trong tiến trình xử lý, không chạy trong máy chủ.
import fs from 'node:fs';
import path from 'node:path';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import * as THREE from 'three';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { kichThuocCua } from '../kho/dat-mo-hinh.mjs';
import { docMtl, docObj } from '../kho/doc-obj.mjs';
import { moZip } from './doc-tep.mjs';
import { layHe, tuNhan } from './he-toa-do.mjs';

export const TAM_GIAC_TOI_DA = 2e6; // ở mức này đỉnh 0,8–1,1 GB RAM; dịch vụ trên máy chủ có trần 1,5 GB cho cả máy chủ quản lý và hai tiến trình xử lý
const LAP = 10497, so = v => v.toLocaleString('vi-VN');

// ---------------- nhận loại tệp ----------------
const DUOI_LA = { fbx: 'FBX', skp: 'SketchUp (SKP)', '3ds': '3DS', max: '3ds Max', dae: 'Collada (DAE)', stl: 'STL', ply: 'PLY', ifc: 'IFC', usdz: 'USDZ', usdc: 'USD', usda: 'USD', blend: 'Blender', '3dm': 'Rhino', dwg: 'DWG', dxf: 'DXF', rvt: 'Revit' };
function dauTep(tep, n = 65536) { const fd = fs.openSync(tep, 'r'); try { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, 0)); } finally { fs.closeSync(fd); } }
const laZip = d => d.length > 4 && d.readUInt32LE(0) === 0x04034b50, laGlb = d => d.toString('latin1', 0, 4) === 'glTF';
const DONG_OBJ = /^(?:#.*|(?:v|vt|vn|vp|f|o|g|s|l|p|usemtl|mtllib|cstype|deg|surf|curv2?|parm|end|lod|mg|bevel|[cd]_interp)(?:\s.*)?)?$/;
function laObj(d) {
  if (d.includes(0)) return false;
  const dong = d.toString('latin1').replace(/^ï»¿/, '').split(/\r?\n|\r/); if (dong.length > 1) dong.pop(); // dòng cuối có thể bị cắt
  return dong.some(s => /^\s*v\s+[-+\d.eE]+\s+[-+\d.eE]+\s+[-+\d.eE]+/.test(s)) && dong.filter(s => !DONG_OBJ.test(s.trim())).length <= dong.length * 0.05; // vài phần mềm ghi lời giới thiệu ở đầu mà quên dấu #
}
/** glTF dạng chữ, tải lên lẻ (thường thiếu .bin). */
const laGltf = d => { const s = d.toString('latin1').trimStart(); return s.startsWith('{') && /"(accessors|bufferViews|asset)"\s*:/.test(s) && !/"type"\s*:\s*"Feature/.test(s); };
/** Tên định dạng 3D chưa đọc được | null. */
function dinhDangLa(d, co) {
  const s = d.toString('latin1', 0, 512);
  if (/^Kaydara FBX Binary|^\s*; FBX/.test(s)) return 'FBX';
  if (s.startsWith('MM') && d.length > 6 && d.readUInt32LE(2) === co) return '3DS';
  if (/^\s*solid\b/.test(s) && /\bfacet\b/.test(d.toString('latin1')) || d.length > 84 && 84 + 50 * d.readUInt32LE(80) === co) return 'STL';
  if (/^ply\r?\n/.test(s)) return 'PLY';
  if (/<COLLADA/.test(s)) return 'Collada (DAE)';
  if (s.startsWith('ISO-10303-21')) return 'IFC';
  if (/^AC10\d\d/.test(s)) return 'DWG';
  if (s.startsWith('BLENDER')) return 'Blender';
  if (s.startsWith('PXR-USDC')) return 'USD';
  if (d.toString('utf16le', 4, 32).startsWith('SketchUp')) return 'SketchUp (SKP)';
  return null;
}
const loiLa = ten => new Error(`chưa đọc được tệp ${ten}: hãy mở bằng phần mềm đã tạo ra nó (hoặc Blender) rồi xuất ra GLB`);
const duoiCua = t => /\.([a-z0-9]+)$/i.exec(t)?.[1].toLowerCase();

/** Tệp này là mô hình 3D (kể cả loại chưa đọc được), không phải dữ liệu bản đồ. */
export function laMoHinh(tep) {
  const d = dauTep(tep), co = fs.statSync(tep).size;
  if (laGlb(d) || laObj(d) || laGltf(d)) return true;
  if (!laZip(d)) return dinhDangLa(d, co) != null;
  let ten; try { ten = [...moZip(tep).keys()].map(duoiCua); } catch { return false; }
  return !ten.includes('shp') && ten.some(t => ['glb', 'gltf', 'obj'].includes(t) || Object.hasOwn(DUOI_LA, t));
}

// ---------------- ảnh ----------------
const tenDoc = s => { try { return decodeURIComponent(s); } catch { return s; } }; // tên có dấu % thật thì để nguyên
const tenChuan = s => path.posix.normalize(tenDoc(s).replaceAll('\\', '/')).normalize('NFC').toLowerCase();
/** Tìm tệp đi kèm trong zip: theo đường dẫn tính từ `thuMuc`, không thấy thì theo tên. Không phân biệt hoa thường: tệp làm trên Windows hay ghi lẫn. */
function timTrong(zip, thuMuc) {
  const theoDuong = new Map(), theoTen = new Map();
  for (const t of zip.keys()) { const k = tenChuan(t); theoDuong.set(k, t); if (!theoTen.has(k.split('/').pop())) theoTen.set(k.split('/').pop(), t); }
  return ten => { const k = tenChuan(ten), t = theoDuong.get(tenChuan(`${thuMuc}${ten}`)) ?? theoDuong.get(k) ?? theoTen.get(k.split('/').pop()); return t == null ? null : zip.get(t).doc(); };
}
/** Ảnh của mô hình: mỗi ảnh một lần, ảnh thiếu hay không đọc được (KTX2, TGA, DDS…) ghi vào `thieu`. */
class KhoAnh {
  constructor() { this.ds = []; this.thieu = []; this.co = new Map(); }
  /** `lay()` → nội dung ảnh | null; ảnh dùng cho nhiều vật liệu thì chỉ mở một lần. */
  async them(khoa, ten, lay) {
    if (this.co.has(khoa)) return this.co.get(khoa);
    const buf = lay(), m = buf?.length ? await sharp(buf).metadata().catch(() => null) : null;
    let i = null;
    if (m?.width) { i = this.ds.length; this.ds.push({ ten, buf: Buffer.from(buf.buffer, buf.byteOffset, buf.length), w: m.width, h: m.height, coAlpha: m.hasAlpha }); } else if (!this.thieu.includes(ten)) this.thieu.push(ten);
    this.co.set(khoa, i);
    return i;
  }
  /** Độ trong của ảnh → 'OPAQUE' (đặc) | 'MASK' (chỗ có chỗ không, như lá cây) | 'BLEND' */
  async doTrong(i) {
    const a = this.ds[i];
    if (!a.coAlpha) return 'OPAQUE';
    return a.trong ??= await sharp(a.buf).resize(128, 128, { fit: 'fill', kernel: 'nearest' }).ensureAlpha().extractChannel(3).raw().toBuffer().then(b => { let mo = 0, trong = 0; for (const v of b) { if (v < 250) mo++; if (v > 20 && v < 235) trong++; } return mo < 0.002 * b.length ? 'OPAQUE' : trong < 0.15 * b.length ? 'MASK' : 'BLEND'; });
  }
}
const VAT_LIEU = { ten: '', mau: [0.6, 0.6, 0.6, 1], nham: 0.85, phat: [0, 0, 0], haiMat: false, alpha: 'OPAQUE', nguong: 0.5, anh: null, lap: [LAP, LAP] };
/** Chốt cách vẽ độ trong: nhiều phần mềm đánh dấu mọi vật liệu là trong suốt, vẽ vậy thì mặt sau đè lên mặt trước. */
async function chotTrong(v, anh) {
  if (v.alpha === 'OPAQUE') return v;
  const a = v.anh == null ? 'OPAQUE' : await anh.doTrong(v.anh);
  if (v.alpha === 'BLEND' && v.mau[3] >= 0.98) v.alpha = a; else if (v.alpha === 'MASK' && a === 'OPAQUE') v.alpha = 'OPAQUE';
  if (v.alpha !== 'BLEND') v.mau[3] = 1;
  return v;
}

// ---------------- glTF ----------------
let ioChung = null;
const moIO = () => ioChung ??= (async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
  io.setLogger(new Logger(Logger.Verbosity.SILENT));
  return io;
})();
const u8 = b => new Uint8Array(b.buffer, b.byteOffset, b.length); // gltf-transform cần Uint8Array thật: Buffer.slice() không chép dữ liệu
function tachGlb(b) {
  if (b.length < 20 || b.readUInt32LE(8) > b.length || b.readUInt32LE(8) < 20) throw new Error('tệp GLB hỏng hoặc bị cắt giữa chừng');
  if (b.readUInt32LE(4) !== 2) throw new Error('tệp GLB đời 1.0, hãy xuất lại bản 2.0');
  let json = null, bin = null;
  try { for (let o = 12; o + 8 <= b.length;) { const n = b.readUInt32LE(o), k = b.readUInt32LE(o + 4), d = b.subarray(o + 8, o + 8 + n); if (k === 0x4e4f534a) json ??= JSON.parse(d.toString('utf8')); else if (k === 0x004e4942) bin ??= d; o += 8 + n; } } catch { json = null; }
  if (!json) throw new Error('tệp GLB hỏng: không đọc được phần mô tả');
  return { json, bin };
}
async function docGltf({ json, bin }, lay, anh, toiDa) {
  const resources = bin ? { '@glb.bin': u8(bin) } : {};
  for (const [loai, ds] of [['bin', json.buffers], ['anh', json.images]]) for (const { uri } of ds ?? []) {
    if (uri == null || /^data:/i.test(uri)) continue;
    const b = lay?.(uri);
    if (!b && loai === 'bin') throw new Error(`thiếu tệp ${tenDoc(uri)}: hãy nén cả .gltf, .bin và ảnh vào một tệp .zip rồi tải lên, hoặc xuất ra GLB`);
    resources[uri] = b ? u8(b) : new Uint8Array(0);
  }
  let doc;
  try { doc = await (await moIO()).readJSON({ json, resources }); } catch (e) { const m = /Missing required extension, "([^"]+)"/.exec(e.message); throw new Error(m ? `mô hình dùng phần mở rộng chưa hỗ trợ: ${m[1]}` : `tệp glTF hỏng: ${e.message}`); }

  const R = doc.getRoot(), canh = R.getDefaultScene() ?? R.listScenes()[0], the = new Map(), dung = [], M4 = THREE.Matrix4, E = [];
  const di = (n, cha) => {
    const M = cha.clone().multiply(new M4().fromArray(n.getMatrix())), mesh = n.getMesh(), lap = n.getExtension('EXT_mesh_gpu_instancing');
    the.set(n, M);
    if (mesh && lap) {
      const [t, q, s] = ['TRANSLATION', 'ROTATION', 'SCALE'].map(k => lap.getAttribute(k)), v = (a, i, md) => (a ? a.getElement(i, []) : md);
      for (let i = 0, k = (t ?? q ?? s)?.getCount() ?? 0; i < k; i++) dung.push({ mesh, M: M.clone().multiply(new M4().compose(new THREE.Vector3(...v(t, i, [0, 0, 0])), new THREE.Quaternion(...v(q, i, [0, 0, 0, 1])), new THREE.Vector3(...v(s, i, [1, 1, 1])))) });
    } else if (mesh) dung.push({ mesh, M, da: n.getSkin() });
    for (const c of n.listChildren()) di(c, M);
  };
  for (const n of canh ? canh.listChildren() : R.listNodes().filter(x => !x.getParentNode())) di(n, new M4());

  const dem = p => { const n = p.getIndices()?.getCount() ?? p.getAttribute('POSITION')?.getCount() ?? 0; return p.getMode() === 4 ? Math.floor(n / 3) : p.getMode() > 4 ? Math.max(0, n - 2) : 0; };
  const tong = dung.reduce((s, d) => s + d.mesh.listPrimitives().reduce((q, p) => q + dem(p), 0), 0);
  if (!tong) throw new Error('mô hình không có mặt nào');
  if (tong > toiDa) throw new Error(`mô hình có ${so(tong)} tam giác, tối đa ${so(toiDa)}: hãy giảm chi tiết trước khi tải lên`);

  const vatLieu = [], soVl = new Map(), phan = [], hop = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const vlCua = async m => { if (!soVl.has(m)) { soVl.set(m, vatLieu.length); vatLieu.push(await vatLieuGltf(m, anh)); } return soVl.get(m); };
  for (const { mesh, M, da } of dung) for (const p of mesh.listPrimitives()) {
    const P = p.getAttribute('POSITION'), so3 = dem(p); if (!P || !so3) continue;
    const vl = await vlCua(p.getMaterial()), v = vatLieu[vl], ix = p.getIndices()?.getArray() ?? null, at = i => (ix ? ix[i] : i), che = p.getMode(), lat = !da && M.determinant() < 0;
    const chiSo = new Uint32Array(so3 * 3), moi = new Int32Array(P.getCount()).fill(-1), giu = [];
    for (let t = 0; t < so3; t++) { // tam giác rời, dải, quạt → tam giác rời; chỉ giữ đỉnh có dùng (nhiều phần hay chung một mảng đỉnh to)
      const g = che === 4 ? [3 * t, 3 * t + 1, 3 * t + 2] : che === 6 ? [0, t + 1, t + 2] : t % 2 ? [t + 1, t, t + 2] : [t, t + 1, t + 2];
      if (lat) [g[1], g[2]] = [g[2], g[1]];
      for (let k = 0; k < 3; k++) { const c = at(g[k]); if (!(c < moi.length)) throw new Error('tệp glTF hỏng: mặt trỏ tới đỉnh không có'); if (moi[c] < 0) { moi[c] = giu.length; giu.push(c); } chiSo[3 * t + k] = moi[c]; }
    }
    const n = giu.length, viTri = new Float64Array(3 * n), N = p.getAttribute('NORMAL'), phapTuyen = N ? new Float32Array(3 * n) : null, U = v.anh == null ? null : p.getAttribute(`TEXCOORD_${v.kenhUv}`), uv = U ? new Float32Array(2 * n) : null, C = p.getAttribute('COLOR_0'), mau = C ? new Float32Array(3 * n) : null;
    const W = da ? xuongCua(p, da, the) : null, m3 = new THREE.Matrix3().getNormalMatrix(M), x = new THREE.Vector3();
    for (let j = 0; j < n; j++) {
      const c = giu[j], Mj = W ? W(c) : M;
      x.fromArray(P.getElement(c, E)).applyMatrix4(Mj).toArray(viTri, 3 * j);
      for (let q = 0; q < 3; q++) { const g = viTri[3 * j + q]; if (!Number.isFinite(g)) throw new Error('tệp glTF hỏng: toạ độ không phải là số'); if (g < hop[q]) hop[q] = g; if (g > hop[q + 3]) hop[q + 3] = g; }
      if (N) x.fromArray(N.getElement(c, E)).applyMatrix3(W ? new THREE.Matrix3().setFromMatrix4(Mj) : m3).normalize().toArray(phapTuyen, 3 * j);
      if (uv) { const [a, b] = U.getElement(c, E); [uv[2 * j], uv[2 * j + 1]] = v.uvDoi ? v.uvDoi(a, b) : [a, b]; }
      if (mau) { C.getElement(c, E); mau[3 * j] = E[0]; mau[3 * j + 1] = E[1]; mau[3 * j + 2] = E[2]; }
    }
    phan.push({ vl, viTri, uv, phapTuyen, mau, chiSo });
  }
  if (!phan.length) throw new Error('mô hình không có mặt nào');
  const goc = [0, 1, 2].map(i => (hop[i] + hop[i + 3]) / 2);
  for (const p of phan) { const v = new Float32Array(p.viTri.length); for (let i = 0; i < v.length; i++) v[i] = p.viTri[i] - goc[i % 3]; p.viTri = v; }
  for (const v of vatLieu) { delete v.uvDoi; delete v.kenhUv; }
  return { hinh: { phan, vatLieu, anh: anh.ds, hop: hop.map((v, i) => v - goc[i % 3]) }, goc, tamGiac: tong };
}
/** Người, cây có khung xương: dựng ở tư thế trong tệp. → (đỉnh) => ma trận */
function xuongCua(p, da, the) {
  const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), ib = da.getInverseBindMatrices(); if (!J || !W) return null;
  const X = da.listJoints().map((n, i) => (the.get(n) ?? new THREE.Matrix4()).clone().multiply(ib ? new THREE.Matrix4().fromArray(ib.getElement(i, [])) : new THREE.Matrix4())), ra = new THREE.Matrix4(), j = [], w = [];
  return c => { J.getElement(c, j); W.getElement(c, w); const s = w[0] + w[1] + w[2] + w[3] || 1; ra.elements.fill(0); for (let k = 0; k < 4; k++) if (w[k] && X[j[k]]) for (let e = 0; e < 16; e++) ra.elements[e] += w[k] / s * X[j[k]].elements[e]; return ra; };
}
async function vatLieuGltf(m, anh) {
  if (!m) return { ...VAT_LIEU };
  const sg = m.getExtension('KHR_materials_pbrSpecularGlossiness'), kinh = m.getExtension('KHR_materials_transmission')?.getTransmissionFactor() ?? 0;
  let [mau, T, tt] = sg ? [sg.getDiffuseFactor(), sg.getDiffuseTexture(), sg.getDiffuseTextureInfo()] : [m.getBaseColorFactor(), m.getBaseColorTexture(), m.getBaseColorTextureInfo()], phat = m.getEmissiveFactor();
  if (m.getEmissiveTexture()) { if (!T) [mau, T, tt] = [[1, 1, 1, mau[3]], m.getEmissiveTexture(), m.getEmissiveTextureInfo()]; phat = [0, 0, 0]; } // ảnh phát sáng không giữ: để nguyên hệ số thì cả vật sáng trắng
  const v = { ...VAT_LIEU, ten: m.getName(), mau: [...mau], nham: m.getMetallicRoughnessTexture() ? 0.8 : Math.max(0.2, m.getRoughnessFactor()), phat: [...phat], haiMat: m.getDoubleSided(), alpha: m.getAlphaMode(), nguong: m.getAlphaCutoff() };
  if (kinh > 0.3 && v.alpha === 'OPAQUE') { v.alpha = 'BLEND'; v.mau[3] *= 1 - 0.65 * kinh; }
  if (T) {
    v.anh = await anh.them(T, T.getName() || T.getURI().replace(/^__.*$/, '') || `ảnh ${soThuTu(anh)}${T.getMimeType() === 'image/ktx2' ? ' (KTX2)' : ''}`, () => T.getImage());
    v.lap = [tt.getWrapS(), tt.getWrapT()];
    const x = tt.getExtension('KHR_texture_transform'), [[ox, oy], [sx, sy], r] = x ? [x.getOffset(), x.getScale(), x.getRotation()] : [[0, 0], [1, 1], 0], c = Math.cos(r), s = Math.sin(r);
    v.kenhUv = x?.getTexCoord() ?? tt.getTexCoord();
    if (x) v.uvDoi = (a, b) => [c * sx * a + s * sy * b + ox, -s * sx * a + c * sy * b + oy];
  }
  return chotTrong(v, anh);
}
const soThuTu = anh => anh.ds.length + anh.thieu.length + 1;

// ---------------- OBJ ----------------
function* catKhuc(b, n = 1 << 20) { for (let i = 0; i < b.length; i += n) yield b.subarray(i, i + n); }
function* docKhuc(tep) { const fd = fs.openSync(tep, 'r'); try { for (let n, b; (n = fs.readSync(fd, b = Buffer.allocUnsafe(1 << 20), 0, 1 << 20, null)) > 0;) yield b.subarray(0, n); } finally { fs.closeSync(fd); } }
async function docObjDu(khuc, lay, anh, toiDa) {
  const o = docObj(khuc, { toiDa }), M = new Map(), chu = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1258').decode(b); } };
  for (const dong of new Set(o.mtl)) { // một dòng mtllib có thể nêu nhiều tệp, và tên tệp có thể có dấu cách
    const mot = lay?.(dong), ds = mot ? [mot] : dong.split(/\s+/).map(t => lay?.(t) ?? null);
    if (ds.every(b => !b)) anh.thieu.push(dong);
    for (const b of ds) if (b) for (const [k, v] of docMtl(chu(b))) if (!M.has(k)) M.set(k, v);
  }
  const vatLieu = [], phan = [], C = new THREE.Color();
  for (const { vatLieu: ten, ...p } of o.phan) {
    const m = M.get(ten), v = { ...VAT_LIEU, ten: ten ?? '', haiMat: true }; // OBJ không ghi mặt nào là mặt ngoài
    if (m) {
      Object.assign(v, { nham: m.nham, phat: C.setRGB(...m.phat, THREE.SRGBColorSpace).toArray() });
      if (m.anh) v.anh = await anh.them(tenChuan(m.anh), m.anh.split('/').pop(), () => lay?.(m.anh) ?? null);
      v.mau = [...(v.anh == null ? C.setRGB(...m.mau, THREE.SRGBColorSpace).toArray() : [1, 1, 1]), m.doDuc < 0.02 ? 1 : m.doDuc]; // có ảnh thì bỏ màu Kd: phần mềm xuất tệp hay ghi bừa số này
      v.alpha = v.mau[3] < 0.98 || (v.anh != null && anh.ds[v.anh].coAlpha) ? 'BLEND' : 'OPAQUE';
      await chotTrong(v, anh);
    } else if (p.mau) v.mau = [1, 1, 1, 1];
    if (p.mau) { const k = p.mau.some(x => x > 1) ? 1 / 255 : 1; for (let i = 0; i < p.mau.length; i += 3) C.setRGB(p.mau[i] * k, p.mau[i + 1] * k, p.mau[i + 2] * k, THREE.SRGBColorSpace).toArray(p.mau, i); } // có phần mềm ghi màu 0–255
    if (v.anh == null) p.uv = null;
    vatLieu.push(v); phan.push({ vl: vatLieu.length - 1, ...p });
  }
  return { hinh: { phan, vatLieu, anh: anh.ds, hop: o.hop.map((v, i) => v - o.tam[i % 3]) }, goc: o.tam, tamGiac: o.soTamGiac };
}
/** Trục đứng của OBJ: định dạng này không ghi. Mặc định Y (quy ước chung); Z khi mặt vuông góc với Z nhiều hơn hẳn, hoặc đáy nằm đúng ở Z = 0 còn Y thì không. → `lat` 0 | 270 */
function trucObj({ phan }, hopTep) {
  if (Math.abs(hopTep[1]) > 1e5 && Math.abs(hopTep[2]) < 1e5) return 270; // toạ độ Bắc nằm ở cột thứ hai
  if (Math.abs(hopTep[2]) > 1e5 && Math.abs(hopTep[1]) < 1e5) return 0;
  let ay = 0, az = 0;
  for (const { viTri: p, chiSo: I } of phan) for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2];
    ay += Math.abs(z1 * x2 - x1 * z2); az += Math.abs(x1 * y2 - y1 * x2);
  }
  const lon = Math.max(...[0, 1, 2].map(i => hopTep[i + 3] - hopTep[i])), day = i => (Math.abs(hopTep[i]) < 0.01 * lon ? 1 : 0);
  return Math.log((az + 1e-9) / (ay + 1e-9)) + 2 * (day(2) - day(1)) > 0.26 ? 270 : 0;
}
const donViObj = lon => (lon <= 1500 ? 1 : lon * 0.001 >= 0.3 && lon * 0.001 <= 1500 ? 0.001 : 1); // to hơn 1,5 km: gần như chắc chắn là mm

/** Mô hình có sẵn toạ độ bản đồ (VN-2000, UTM): chỗ đặt của tâm đáy, cao độ quốc gia của đáy, và hướng (lưới toạ độ lệch hướng Bắc thật chừng một phần ba độ). */
function choSan(goc, hop, { lat, tiLe }, tam) {
  const x = goc[0] * tiLe, y = (lat === 270 ? goc[1] : -goc[2]) * tiLe;
  if (!tam || Math.abs(x) < 1e4 || Math.abs(y) < 1e4) return null;
  const d = tuNhan([[x, y]], tam);
  if (d.daoTruc || !(d.cachKm < 30)) return null;
  const { doi } = layHe(d.ma), a = doi(x, y), b = doi(x, y + 1000), k = Math.PI / 180, tron = (v, n) => Math.round(v * n) / n;
  return { ll: a.map(v => tron(v, 1e8)), he: d.ma, caoDo: tron((lat === 270 ? goc[2] + hop[2] : goc[1] + hop[1]) * tiLe, 1e3), huong: tron(Math.atan2((b[0] - a[0]) * Math.cos(a[1] * k), b[1] - a[1]) / k, 1e3) };
}

/**
 * Đọc một mô hình. `tam`: tâm dự án [kinh, vĩ], để nhận mô hình có sẵn toạ độ. `trong`: tệp nào trong zip khi có nhiều mô hình.
 * → { kieu: 'glb' | 'gltf' | 'obj', hinh: { phan: [{ vl, viTri, uv, phapTuyen, mau, chiSo }], vatLieu, anh, hop } theo trục và đơn vị của tệp, gốc ở tâm hộp;
 *     coTep: [x, y, z] cỡ theo đơn vị của tệp, kichThuoc: [Đông, Bắc, cao] m theo `lat`, `tiLe` máy đoán, tamGiac, soVatLieu, soAnh, anhThieu, viTri: null | { ll, he, caoDo, huong } } | { kieu, nhieu: [tên] }
 */
export async function docMoHinh(tep, { tam = null, trong = null, toiDa = TAM_GIAC_TOI_DA } = {}) {
  const d = dauTep(tep), anh = new KhoAnh();
  let kieu, r;
  if (laZip(d)) {
    const zip = moZip(tep), theo = k => [...zip.keys()].filter(t => duoiCua(t) === k && !t.split('/').pop().startsWith('._')); // ._x: tệp phụ của macOS
    kieu = ['glb', 'gltf', 'obj'].find(k => theo(k).length);
    if (!kieu) { const la = [...zip.keys()].map(duoiCua).find(k => Object.hasOwn(DUOI_LA, k)); throw la ? loiLa(DUOI_LA[la]) : new Error('tệp zip không có mô hình nào (GLB, glTF hoặc OBJ)'); }
    const ds = theo(kieu);
    if (ds.length > 1 && !trong) return { kieu, nhieu: ds };
    const ten = trong ?? ds[0];
    if (!ds.includes(ten)) throw new Error(`tệp zip không có "${ten}"`);
    const nd = zip.get(ten).doc(), lay = timTrong(zip, ten.slice(0, ten.lastIndexOf('/') + 1));
    if (kieu === 'obj') r = await docObjDu(catKhuc(nd), lay, anh, toiDa);
    else r = await docGltf(kieu === 'glb' ? tachGlb(nd) : { json: docJson(nd), bin: null }, lay, anh, toiDa);
  } else if (laGlb(d)) { kieu = 'glb'; r = await docGltf(tachGlb(fs.readFileSync(tep)), null, anh, toiDa); }
  else if (laGltf(d)) { kieu = 'gltf'; r = await docGltf({ json: docJson(fs.readFileSync(tep)), bin: null }, null, anh, toiDa); }
  else {
    const la = dinhDangLa(d, fs.statSync(tep).size);
    if (la) throw loiLa(la);
    kieu = 'obj'; r = await docObjDu(docKhuc(tep), null, anh, toiDa);
  }
  const { hinh, goc, tamGiac } = r, coTep = [0, 1, 2].map(i => hinh.hop[i + 3] - hinh.hop[i]), laO = kieu === 'obj';
  if (!(Math.max(...coTep) > 0)) throw new Error('mô hình không có kích thước');
  const tiLe = laO ? donViObj(Math.max(...coTep)) : 1, lat = laO ? trucObj(hinh, hinh.hop.map((v, i) => v + goc[i % 3])) : 0;
  return { kieu, hinh, coTep, kichThuoc: kichThuocCua(coTep, { lat, tiLe }), tamGiac, soVatLieu: hinh.vatLieu.length, soAnh: hinh.anh.length, anhThieu: anh.thieu.slice(0, 50), lat, tiLe, viTri: choSan(goc, hinh.hop, { lat, tiLe }, tam) };
}
const docJson = b => { try { return JSON.parse(b.toString('utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('tệp glTF hỏng: không đọc được JSON'); } };
