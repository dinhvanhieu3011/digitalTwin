// Bỏ đồ mẫu khỏi một bản dựng: công trình đặt cho khỏi trống lô, cây ước tính, đèn tín hiệu, hồ sơ lắp đặt và bảo trì tự sinh. Chỉ còn thứ có trong
// quy hoạch, IFC hoặc ảnh vệ tinh. Chạy trong dây chuyền toi-uu.mjs trên bản chép của ô thô; ô thô không bị đụng tới.
import fs from 'node:fs/promises';
import path from 'node:path';
import { prune } from '@gltf-transform/functions';
import { getIO, writeFeatureTable } from './gltf-out.mjs';

const LA_GLB = /^t-[0-9-]+\.glb$/;
const COT_CT = ['ma_cho_dat', 'ma_mo_hinh', 'ten_mo_hinh', 'loai'];
const XUONG_MAU = /^Xưởng mẫu\b/;
const GAN_CAY_IFC = 1; // m: cây trong cảnh cách mọi cây của IFC quá mức này là cây ước tính

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const docNeuCo = async f => { try { return await docJson(f); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** Chỗ đặt là mẫu? `choDatMau`: các chỗ đặt mà danh mục tài sản ghi là chưa có thật. */
export const laMau = (hang, choDatMau) => XUONG_MAU.test(hang.ten_mo_hinh) || choDatMau.has(hang.ma_cho_dat);

/** Bảng thuộc tính toàn cột chuỗi → mảng hàng. */
function docBang(root) {
  const t = root.getExtension('EXT_structural_metadata')?.listPropertyTables()[0];
  const hang = Array.from({ length: t?.getCount() ?? 0 }, () => ({}));
  for (const cot of COT_CT) {
    const p = t?.getProperty(cot), v = p && Buffer.from(p.getValues()), o = p && Buffer.from(p.getStringOffsets());
    hang.forEach((h, i) => { h[cot] = p ? v.toString('utf8', o.readUInt32LE(i * 4), o.readUInt32LE(i * 4 + 4)) : ''; });
  }
  return hang;
}

/** Giữ các tam giác có mã đối tượng trong `doi` (mã cũ → mã mới), bỏ đỉnh thừa. → còn tam giác nào không. Giá trị đỉnh chép nguyên, không lượng tử lại. */
function locTamGiac(p, doi) {
  const ix = p.getIndices(), fid = p.getAttribute('_FEATURE_ID_0'), moi = new Map(), chiSo = [];
  for (let i = 0; i < ix.getCount(); i += 3) {
    const t = [ix.getScalar(i), ix.getScalar(i + 1), ix.getScalar(i + 2)];
    if (!doi.has(fid.getScalar(t[0]))) continue;
    for (const v of t) { if (!moi.has(v)) moi.set(v, moi.size); chiSo.push(moi.get(v)); }
  }
  if (!chiSo.length) return false;
  const cu = [...moi.keys()];
  for (const ten of p.listSemantics()) {
    const a = p.getAttribute(ten), n = a.getElementSize(), tu = a.getArray(), den = new tu.constructor(cu.length * n);
    cu.forEach((v, i) => { for (let k = 0; k < n; k++) den[i * n + k] = ten === '_FEATURE_ID_0' ? doi.get(tu[v * n + k]) : tu[v * n + k]; });
    p.setAttribute(ten, a.clone().setArray(den));
  }
  p.setIndices(ix.clone().setArray(cu.length < 65535 ? Uint16Array.from(chiSo) : Uint32Array.from(chiSo)));
  return true;
}

/** Một ô công trình → GLB chỉ còn các chỗ đặt không phải mẫu | null khi không còn gì. `ghiNhan(hàng, còn giữ)`. */
async function locCongTrinh(io, buf, choDatMau, ghiNhan) {
  const doc = await io.readBinary(buf), root = doc.getRoot(), hang = docBang(root), giu = [], doi = new Map();
  hang.forEach((h, i) => { const mau = laMau(h, choDatMau); ghiNhan(h, !mau); if (!mau) { doi.set(i, giu.length); giu.push(h); } });
  if (giu.length === hang.length) return buf;
  if (!giu.length) return null;
  const cu = root.getExtension('EXT_structural_metadata'), ten = cu.listPropertyTables()[0].getClass(), prims = [];
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) if (locTamGiac(p, doi)) prims.push(p); else { p.dispose(); if (!node.getMesh().listPrimitives().length) node.dispose(); }
  cu.dispose();
  const bang = writeFeatureTable(doc, { name: ten, props: giu });
  for (const p of prims) for (const f of p.getExtension('EXT_mesh_features').listFeatureIDs()) f.setFeatureCount(giu.length).setPropertyTable(bang);
  await doc.transform(prune({ keepAttributes: true, keepExtras: true, keepSolidTextures: true }));
  return Buffer.from(await io.writeBinary(doc));
}

/** Bỏ nội dung đã hết đối tượng và các nhánh rỗng của cây ô. */
export function tiaCay(nut, het) {
  if (nut.content?.uri && het.has(nut.content.uri)) delete nut.content;
  if (nut.children) { nut.children = nut.children.filter(c => tiaCay(c, het)); if (!nut.children.length) delete nut.children; }
  return !!(nut.content || nut.children);
}

/** Bỏ các bản sao không đạt `giu(x Đông, y Bắc)` của một node lặp mẫu. → số bản sao đã bỏ. */
function locBanSao(node, giu) {
  const ins = node.getExtension('EXT_mesh_gpu_instancing'), M = node.getWorldMatrix(), T = ins.getAttribute('TRANSLATION'), e = [], con = [];
  for (let i = 0; i < T.getCount(); i++) { T.getElement(i, e); const [x, z] = [0, 2].map(j => M[j] * e[0] + M[4 + j] * e[1] + M[8 + j] * e[2] + M[12 + j]); if (giu(x, -z)) con.push(i); }
  const bo = T.getCount() - con.length;
  if (!con.length) node.dispose();
  else if (bo) for (const ten of ins.listSemantics()) {
    const a = ins.getAttribute(ten), n = a.getElementSize(), tu = a.getArray(), den = new tu.constructor(con.length * n);
    con.forEach((v, i) => { for (let k = 0; k < n; k++) den[i * n + k] = tu[v * n + k]; });
    ins.setAttribute(ten, a.clone().setArray(den));
  }
  return bo;
}

/** Bỏ các ô `het` khỏi cây ô của lớp ở `dir`. → cây còn gì không. */
async function tiaTileset(dir, het) {
  const f = path.join(dir, 'tileset.json'), ts = await docJson(f), con = tiaCay(ts.root, het);
  await fs.writeFile(f, JSON.stringify(ts));
  return con;
}

/** Sửa từng ô của một lớp: `lam(root)` → số thứ đã bỏ (0: không ghi lại tệp). Ô không còn gì thì bỏ khỏi lớp. */
async function suaLop(ban, lop, lam) {
  const dir = path.join(ban, lop), io = await getIO(), het = new Set();
  let bo = 0;
  for (const f of (await fs.readdir(dir).catch(() => [])).filter(x => LA_GLB.test(x))) {
    const doc = await io.readBinary(await fs.readFile(path.join(dir, f))), n = lam(doc.getRoot());
    if (!n) continue;
    bo += n;
    if (!doc.getRoot().listNodes().length) { het.add(f); await fs.unlink(path.join(dir, f)); continue; }
    await doc.transform(prune({ keepAttributes: true, keepExtras: true }));
    await fs.writeFile(path.join(dir, f), Buffer.from(await io.writeBinary(doc)));
  }
  if (het.size) await tiaTileset(dir, het);
  return bo;
}

/**
 * Bỏ đồ mẫu tại chỗ trong thư mục phiên bản `ban`. → { congTrinh: { bo, giu }, cay, tinHieu, nhan, hoSo } (số thứ đã bỏ), cũng ghi vào meta.boMau.
 */
export async function boMau(ban) {
  const fMeta = path.join(ban, 'meta.json'), meta = await docJson(fMeta), io = await getIO();
  const fDm = path.join(ban, 'tai-san', 'danh-muc.json'), dm = await docNeuCo(fDm), ts = dm?.taiSan ?? [];
  // danh mục chỉ ghi "đã làm" cho công trình thấy trên ảnh vệ tinh; đang làm / chưa làm là mẫu đặt minh hoạ
  const loMau = ts.filter(m => m.b === 'cong-trinh' && m.s !== 'da-lam'), khoaMau = new Set(loMau.map(m => m.k)), choDatMau = new Set(loMau.flatMap(m => m.cd ?? []));

  const giu = new Set(), bo = new Set(), het = new Set(), dirCt = path.join(ban, 'cong-trinh');
  if (meta.layers?.['cong-trinh']) {
    for (const f of (await fs.readdir(dirCt)).filter(x => LA_GLB.test(x))) {
      const buf = await fs.readFile(path.join(dirCt, f)), moi = await locCongTrinh(io, buf, choDatMau, (h, con) => (con ? giu : bo).add(h.ma_cho_dat));
      if (!moi) { het.add(f); await fs.unlink(path.join(dirCt, f)); } else if (moi !== buf) await fs.writeFile(path.join(dirCt, f), moi);
    }
    if (!await tiaTileset(dirCt, het)) throw new Error('bỏ công trình mẫu: không còn công trình nào');
  }

  const O = 4, o = new Map(), khoa = (x, y) => `${x},${y}`;
  for (const m of ts) if (m.l === 'cay' && m.v) { const k = khoa(Math.floor(m.v[0] / O), Math.floor(m.v[1] / O)); if (!o.has(k)) o.set(k, []); o.get(k).push(m.v); }
  const coIfc = (x, y) => { const i = Math.floor(x / O), j = Math.floor(y / O); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const v of o.get(khoa(i + a, j + b)) ?? []) if (Math.hypot(v[0] - x, v[1] - y) <= GAN_CAY_IFC) return true; return false; };
  let tan = 0;
  if (o.size) await suaLop(ban, 'cay-den', root => {
    let n = 0;
    for (const node of root.listNodes()) {
      const p = node.getMesh()?.listPrimitives()[0];
      if (p?.getMaterial()?.getName() !== 'cay' || !node.getExtension('EXT_mesh_gpu_instancing')) continue;
      const laTan = !!node.getExtension('EXT_mesh_gpu_instancing').getAttribute('_COLOR'), k = locBanSao(node, coIfc); // mỗi cây có tán và thân: đếm theo tán
      n += k; if (laTan) tan += k;
    }
    return n;
  });
  const tinHieu = await suaLop(ban, 'duong-nuoc', root => { let n = 0; for (const node of root.listNodes()) if (node.getMesh()?.listPrimitives()[0]?.getMaterial()?.getName() === 'tin-hieu') { node.dispose(); n++; } return n; });

  const fNhan = path.join(ban, 'nhan.json'), nhan = await docNeuCo(fNhan);
  let soNhan = 0;
  if (nhan?.nhan) {
    const maLoMau = new Set(loMau.map(m => m.k.replace(/^lo:/, ''))), HA_TANG = /^(HT|CC)-/;
    // lô hạ tầng, dịch vụ vẫn có thật trong quy hoạch: đổi sang nhãn mã lô. Lô cây xanh không có nhãn như mọi lô cây xanh khác.
    nhan.nhan = nhan.nhan.flatMap(n => { if (n.loai !== 'cong-trinh' || !maLoMau.has(n.ma)) return [n]; soNhan++; return HA_TANG.test(n.ma) ? [{ id: `lo:${n.ma}`, loai: 'lo', ten: n.ma, ma: n.ma, x: n.x, y: n.y, z: n.z }] : []; });
    await fs.writeFile(fNhan, JSON.stringify(nhan));
    if (meta.nhan) meta.nhan.soNhan = nhan.nhan.length;
  }

  let hoSo = 0;
  if (dm) {
    dm.taiSan = ts.filter(m => !khoaMau.has(m.k)).map(({ n, h, tt, ...m }) => { if (n || h || tt) hoSo++; return m; });
    delete dm.homNay;
    await fs.writeFile(fDm, JSON.stringify(dm));
    for (const f of (await fs.readdir(path.join(ban, 'tai-san'))).filter(x => /^chi-tiet-.*\.json$/.test(x))) {
      const ct = await docJson(path.join(ban, 'tai-san', f));
      await fs.writeFile(path.join(ban, 'tai-san', f), JSON.stringify(Object.fromEntries(Object.entries(ct).filter(([k]) => !khoaMau.has(k)).map(([k, { hoSo: _, ...c }]) => [k, c]))));
    }
    if (meta.taiSan) { delete meta.taiSan.homNay; meta.taiSan.lo = dm.taiSan.filter(m => m.b === 'cong-trinh').length; }
  }
  if (meta.cayDen) meta.cayDen.uocTinh = 0;
  meta.boMau = { congTrinh: { bo: bo.size, giu: giu.size }, cay: tan, tinHieu, nhan: soNhan, hoSo };
  await fs.writeFile(fMeta, JSON.stringify(meta));
  return meta.boMau;
}
