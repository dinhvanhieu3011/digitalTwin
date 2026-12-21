// Ghép GLB chi tiết (Blender xuất, scripts/blender/dung-chi-tiet.py) vào nhà xưởng mẫu — sửa Document gốc tại chỗ.
//   xoaChiTiet(doc) → số nút chi tiết đã gỡ khỏi factory_building_01 (chưa dọn mesh/accessor mồ côi — gọi donDep)
//   donDep(doc)     → prune vật liệu, texture, mesh, accessor không dùng (KHÔNG đụng nút: giữ nguyên cây nút của mẫu)
//   ghepChiTiet(goc, chiTiet) → { them: [tên nút], tris, vatLieuMoi: [tên vật liệu không có trong mẫu] }
// Chi tiết thành nút con `factory_building_01_details_<nhóm>` của factory_building_01, gắn SAU các nút con cũ (fit-template và
// test của nó lấy nút con đầu tiên có mesh). Vật liệu trùng tên → vật liệu của mẫu; vật liệu mới bỏ các phần mở rộng
// (KHR_materials_*) Blender tự thêm. Chạy lại: gỡ chi tiết cũ trước → kết quả như chạy một lần.
import { PropertyType } from '@gltf-transform/core';
import { mergeDocuments, prune, unpartition } from '@gltf-transform/functions';
import { nutXuong, TIEN_TO } from './khung-xuong.mjs';

export function xoaChiTiet(doc) {
  let n = 0;
  const xoa = node => { for (const c of node.listChildren()) xoa(c); node.dispose(); };
  for (const c of nutXuong(doc).listChildren()) if (c.getName().startsWith(TIEN_TO)) { xoa(c); n++; }
  return n;
}

export async function donDep(doc) {
  await doc.transform(prune({
    propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.MESH, PropertyType.PRIMITIVE, PropertyType.ACCESSOR],
    keepAttributes: true, keepLeaves: true, keepSolidTextures: true,
  }));
}

const demTris = mesh => mesh.listPrimitives()
  .reduce((s, p) => s + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);

export async function ghepChiTiet(goc, chiTiet) {
  const xuong = nutXuong(goc), root = goc.getRoot();
  // kiểm trước khi đụng mẫu gốc
  const goiNut = new Set();
  for (const s of chiTiet.getRoot().listScenes()) for (const n of s.listChildren()) {
    if (!n.getName().startsWith(TIEN_TO) || !n.getMesh() || n.listChildren().length) throw new Error(`nút lạ trong GLB chi tiết: "${n.getName()}"`);
    goiNut.add(n);
    for (const p of n.getMesh().listPrimitives()) {
      if (!p.getMaterial()?.getName()) throw new Error(`nút "${n.getName()}" trong GLB chi tiết có primitive không vật liệu hoặc vật liệu không tên`);
    }
  }
  for (const n of chiTiet.getRoot().listNodes()) {
    if (!goiNut.has(n)) throw new Error(`nút lạ trong GLB chi tiết: "${n.getName()}" (không phải nút gốc của cảnh)`);
  }
  xoaChiTiet(goc);
  await donDep(goc); // dọn vật liệu mồ côi của lần ghép trước, kẻo vật liệu mới bị đổi nhầm sang bản cũ
  const vlGoc = new Map(root.listMaterials().map(m => [m.getName(), m]));
  const extCu = new Set(root.listExtensionsUsed().map(e => e.extensionName));
  const canhCu = new Set(root.listScenes());
  mergeDocuments(goc, chiTiet);
  const them = [], vatLieuMoi = [];
  let tris = 0;
  for (const s of root.listScenes()) {
    if (canhCu.has(s)) continue;
    for (const n of s.listChildren()) {
      s.removeChild(n);
      xuong.addChild(n);
      them.push(n.getName());
      tris += demTris(n.getMesh());
      for (const p of n.getMesh().listPrimitives()) {
        const vl = p.getMaterial(), ten = vl?.getName() ?? '';
        if (vlGoc.has(ten)) { p.setMaterial(vlGoc.get(ten)); continue; }
        if (!vatLieuMoi.includes(ten)) vatLieuMoi.push(ten);
        for (const e of vl?.listExtensions() ?? []) vl.setExtension(e.extensionName, null);
      }
    }
    s.dispose();
  }
  for (const e of root.listExtensionsUsed()) if (!extCu.has(e.extensionName)) e.dispose();
  await goc.transform(unpartition());
  await donDep(goc);
  return { them: them.sort(), tris: Math.round(tris), vatLieuMoi: vatLieuMoi.sort() };
}
