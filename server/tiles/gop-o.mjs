// Gộp các ô nhẹ của một lớp hạ tầng (spec 2026-12-22 mục 6, bước ②). Bộ dựng chia mọi lớp tới ô 350 m dù nhẹ hay nặng; 14 lớp ngầm
// thành 556 tệp khoảng 20 KB, trình duyệt phải hỏi và giải mã từng tệp. Ở đây đi từ gốc xuống: nhánh nào đủ nhẹ và đủ hẹp thì các lá
// của nó thành MỘT ô. Kết quả là cây hai mức: gốc → các ô gộp.
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getIO, writeGlb } from './gltf-out.mjs';
import { HA_TANG_FEATURES } from './layer-ha-tang.mjs';

/** Hộp bao của ô phình hơn cạnh danh nghĩa một chút vì ống nằm vắt qua ranh ô. */
const DU_CANH = 1.05;

/** Các lá có nội dung dưới `n` (kể cả chính nó). */
export function cacLa(n) {
  return n.children?.length ? n.children.flatMap(cacLa) : n.content?.uri ? [n] : [];
}
/** Cạnh ngang dài nhất của hộp bao (m). */
export function canhNgang(n) {
  const b = n.boundingVolume.box;
  return 2 * Math.max(Math.hypot(b[3], b[4], b[5]), Math.hypot(b[6], b[7], b[8]));
}

/** Bảng thuộc tính `ha_tang` của một GLB → mảng hàng đủ cột (cột chuỗi trống hết không được ghi trong tệp → ''). */
export function docHangHaTang(root) {
  const t = root.getExtension('EXT_structural_metadata')?.listPropertyTables()[0];
  if (!t) return [];
  const rows = Array.from({ length: t.getCount() }, () => ({}));
  for (const [cot, kieu] of Object.entries(HA_TANG_FEATURES.types)) {
    const p = t.getProperty(cot);
    if (!p) { rows.forEach(r => { r[cot] = kieu === 'STRING' ? '' : 0; }); continue; }
    const v = Buffer.from(p.getValues());
    if (kieu === 'STRING') {
      const o = Buffer.from(p.getStringOffsets());
      rows.forEach((r, i) => { r[cot] = v.toString('utf8', o.readUInt32LE(i * 4), o.readUInt32LE(i * 4 + 4)); });
    } else rows.forEach((r, i) => { r[cot] = kieu === 'INT32' ? v.readInt32LE(i * 4) : v.readFloatLE(i * 4); });
  }
  return rows;
}

const soTamGiac = root => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);

/** Nhiều GLB hạ tầng → một GLB. Hàng thuộc tính giống hệt nhau (một ống nằm trên nhiều ô) gộp làm một. */
async function gopGlb(io, bufs) {
  const hinh = [], props = [], chiSo = new Map();
  let vl = null;
  for (const buf of bufs) {
    const root = (await io.readBinary(buf)).getRoot();
    const doi = docHangHaTang(root).map(h => {
      const k = JSON.stringify(h);
      if (!chiSo.has(k)) { chiSo.set(k, props.length); props.push(h); }
      return chiSo.get(k);
    });
    for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      vl ??= p.getMaterial();
      const n = p.getAttribute('POSITION').getCount(), g = new THREE.BufferGeometry(), e = [];
      for (const [ten, nguon] of [['position', 'POSITION'], ['normal', 'NORMAL'], ['color', 'COLOR_0']]) {
        const a = p.getAttribute(nguon), out = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a.getElement(i, e); out[i * 3] = e[0]; out[i * 3 + 1] = e[1]; out[i * 3 + 2] = e[2]; }
        g.setAttribute(ten, new THREE.BufferAttribute(out, 3));
      }
      const f = p.getAttribute('_FEATURE_ID_0'), id = new Float32Array(n);
      for (let i = 0; i < n; i++) id[i] = doi[f.getScalar(i)];
      g.setAttribute(HA_TANG_FEATURES.ids, new THREE.BufferAttribute(id, 1));
      g.setIndex(new THREE.Uint32BufferAttribute(p.getIndices().getArray(), 1));
      hinh.push(g.applyMatrix4(new THREE.Matrix4().fromArray(node.getWorldMatrix())));
    }
  }
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: vl.getRoughnessFactor(), metalness: vl.getMetallicFactor(),
    side: vl.getDoubleSided() ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.name = vl.getName();
  const mesh = new THREE.Mesh(mergeGeometries(hinh), mat);
  mesh.name = 'Hạ tầng ngầm';
  return (await writeGlb([mesh], { features: { name: HA_TANG_FEATURES.name, ids: HA_TANG_FEATURES.ids, props, types: HA_TANG_FEATURES.types } })).buf;
}

/**
 * Gộp tại chỗ lớp ở `dir`. `tranKB`: tổng dung lượng các ô thô của một ô gộp; `canhToiDaM`: cạnh danh nghĩa lớn nhất.
 * Tổng tam giác và tập mã đối tượng phải giữ nguyên, khác → ném lỗi (tệp mới chưa thay tệp cũ).
 * → { truoc, sau, bytesTruoc, bytesSau, tamGiac, soMa }
 */
export async function gopLop(dir, { tranKB, canhToiDaM }) {
  const io = await getIO();
  const f = path.join(dir, 'tileset.json');
  const ts = JSON.parse(await fs.readFile(f, 'utf8'));
  const la = cacLa(ts.root), tep = new Map();
  for (const n of la) tep.set(n.content.uri, await fs.readFile(path.join(dir, n.content.uri)));
  const nang = ds => ds.reduce((s, n) => s + tep.get(n.content.uri).length, 0);

  const nhom = [];
  (function chia(n) {
    const ds = cacLa(n);
    if (!ds.length) return;
    if (!n.children?.length || (nang(ds) <= tranKB * 1024 && canhNgang(n) <= canhToiDaM * DU_CANH)) nhom.push({ n, ds });
    else n.children.forEach(chia);
  })(ts.root);

  const dem = async bufs => {
    let tamGiac = 0; const ma = new Set();
    for (const b of bufs) { const r = (await io.readBinary(b)).getRoot(); tamGiac += soTamGiac(r); for (const h of docHangHaTang(r)) ma.add(h.ma); }
    return { tamGiac, ma };
  };
  const goc = await dem(tep.values()), moi = new Map(), con = [];
  for (const [i, { n, ds }] of nhom.entries()) {
    const uri = ds.length === 1 ? ds[0].content.uri : `g-${i}.glb`;
    moi.set(uri, ds.length === 1 ? tep.get(uri) : await gopGlb(io, ds.map(x => tep.get(x.content.uri))));
    con.push({ boundingVolume: (ds.length === 1 ? ds[0] : n).boundingVolume, geometricError: 0, content: { uri } });
  }
  const kq = await dem(moi.values());
  if (kq.tamGiac !== goc.tamGiac || kq.ma.size !== goc.ma.size || [...goc.ma].some(m => !kq.ma.has(m))) {
    throw new Error(`gộp ô ${path.basename(dir)}: mất đối tượng (${goc.ma.size} → ${kq.ma.size} mã, ${goc.tamGiac} → ${kq.tamGiac} tam giác)`);
  }
  for (const [uri, buf] of moi) if (tep.get(uri) !== buf) await fs.writeFile(path.join(dir, uri), buf);
  for (const uri of tep.keys()) if (!moi.has(uri)) await fs.unlink(path.join(dir, uri));
  const { transform, boundingVolume, geometricError } = ts.root;
  ts.root = { ...(transform ? { transform } : {}), boundingVolume, geometricError, refine: 'ADD', children: con };
  await fs.writeFile(f, JSON.stringify(ts));
  return { truoc: la.length, sau: con.length, bytesTruoc: nang(la), bytesSau: [...moi.values()].reduce((s, b) => s + b.length, 0), tamGiac: kq.tamGiac, soMa: kq.ma.size };
}
