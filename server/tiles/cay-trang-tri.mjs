// Kiểm tra cây trang trí đã gộp vào nhà xưởng bằng đúng mặt đường đã
// xuất bản. Không cần dữ liệu IFC gốc trên máy chạy bản trình diễn.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Matrix4, Vector3 } from 'three';
import { getIO } from './gltf-out.mjs';
import { duongTai } from './layer-giao-thong.mjs';

function toaDo(node, p) {
  const mat = new Matrix4().fromArray(node.getWorldMatrix());
  const pos = p.getAttribute('POSITION'), index = p.getIndices();
  const v = new Vector3(), xyz = [];
  return i => v.fromArray(pos.getElement(index.getScalar(i), xyz)).applyMatrix4(mat);
}

export async function matDuongDaDung(dir, pho) {
  const io = await getIO(), polys = [];
  for (const name of await readdir(dir)) {
    if (!/^t-[0-9-]+\.glb$/.test(name)) continue;
    const root = (await io.readBinary(await readFile(path.join(dir, name)))).getRoot();
    pho?.docO(name, root);
    for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const ix = p.getIndices(), colors = p.getAttribute('COLOR_0');
      if (p.getMaterial()?.getName() !== 'duong-ht' || !ix || !colors) continue;
      const point = toaDo(node, p), rgb = [];
      for (let i=0; i<ix.getCount(); i+=3) {
        if (colors.getElement(ix.getScalar(i), rgb)[0] > .4) continue; // hè
        polys.push([[i, i+1, i+2].map(k => { const v = point(k); return [v.x, v.z]; })]);
      }
    }
  }
  return duongTai([{ loai: 'duong', polys }]);
}

// Mẫu v53 có 20 tam giác mỗi thân hoặc tán. Đối chiếu tâm hai phần
// thay vì dựa vào thứ tự cây, vì có thể có nhiều màu lá trong một ô.
export function cayTrenDuong(root, trenDuong) {
  const than = [], la = [], kq = new Map();
  for (const [nodeId, node] of root.listNodes().entries()) {
    const prims = node.getMesh()?.listPrimitives();
    if (prims?.length !== 1) continue;
    const p = prims[0], name = p.getMaterial()?.getName();
    if (!/^tree_(trunk|leaf|leaf_dark)$/.test(name) || !p.getIndices()) continue;
    const point = toaDo(node, p), count = p.getIndices().getCount();
    if (count % 60) continue;
    for (let i=0; i<count; i+=60) {
      let x0=Infinity, z0=Infinity, x1=-Infinity, z1=-Infinity;
      for (let j=i; j<i+60; j++) {
        const v = point(j);
        x0 = Math.min(x0,v.x); x1 = Math.max(x1,v.x);
        z0 = Math.min(z0,v.z); z1 = Math.max(z1,v.z);
      }
      const trunk = name === 'tree_trunk';
      if (Math.max(x1-x0,z1-z0) > (trunk ? 1 : 7)) continue;
      const x = (x0+x1)/2, z = (z0+z1)/2;
      if (!trunk || trenDuong(x,z)) (trunk ? than : la).push({ nodeId, i: i/60, x, z });
    }
  }
  for (const stem of than) {
    const crown = la.find(v => Math.abs(v.x-stem.x)<.15 && Math.abs(v.z-stem.z)<.15);
    if (!crown) continue;
    for (const { nodeId, i } of [stem, crown]) {
      if (!kq.has(nodeId)) kq.set(nodeId, []);
      kq.get(nodeId).push(i);
    }
  }
  return kq;
}
