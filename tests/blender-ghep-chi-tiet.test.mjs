// Ghép GLB chi tiết vào nhà xưởng mẫu (scripts/blender/ghep-chi-tiet.mjs) — Document giả.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, Logger } from '@gltf-transform/core';
import { KHRMaterialsIOR } from '@gltf-transform/extensions';
import { getIO } from '../scripts/lap-lo/fit-template.mjs';
import { ghepChiTiet, xoaChiTiet } from '../scripts/blender/ghep-chi-tiet.mjs';
import { TIEN_TO } from '../scripts/blender/khung-xuong.mjs';

const SILENT = new Logger(Logger.Verbosity.SILENT);
const tamGiac = (doc, buf, vl) => doc.createMesh().addPrimitive(doc.createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf))
  .setMaterial(vl));

function docGoc() {
  const doc = new Document();
  doc.setLogger(SILENT);
  const buf = doc.createBuffer();
  const xuong = doc.createNode('factory_building_01').setExtras({ ma: 'X' })
    .addChild(doc.createNode('factory_building_01_walls').setMesh(tamGiac(doc, buf, doc.createMaterial('galvanized'))));
  doc.createScene().addChild(doc.createNode('factory_template_T').setExtras({ lot_id: 'T' }).addChild(doc.createNode('buildings').addChild(xuong)));
  return doc;
}

function docChiTiet({ tenLa = null } = {}) {
  const doc = new Document();
  doc.setLogger(SILENT);
  const buf = doc.createBuffer();
  const pin = doc.createMaterial('solar_panel');
  pin.setExtension('KHR_materials_ior', doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(1.5));
  doc.createScene()
    .addChild(doc.createNode(tenLa ?? TIEN_TO + 'tuong').setMesh(tamGiac(doc, buf, doc.createMaterial('galvanized'))))
    .addChild(doc.createNode(TIEN_TO + 'solar').setMesh(tamGiac(doc, buf, pin)));
  return doc;
}

const demDoc = doc => {
  const r = doc.getRoot();
  return { nodes: r.listNodes().length, meshes: r.listMeshes().length, mats: r.listMaterials().length, acc: r.listAccessors().length };
};

test('ghepChiTiet: gắn dưới factory_building_01, dùng lại vật liệu trùng tên, bỏ KHR_materials_*, một buffer, một cảnh', async () => {
  const goc = docGoc();
  const kq = await ghepChiTiet(goc, docChiTiet());
  assert.deepEqual(kq.them, [TIEN_TO + 'solar', TIEN_TO + 'tuong']);
  assert.deepEqual(kq.vatLieuMoi, ['solar_panel']);
  assert.equal(kq.tris, 2);
  const root = goc.getRoot();
  const xuong = root.listNodes().find(n => n.getName() === 'factory_building_01');
  assert.equal(xuong.listChildren()[0].getName(), 'factory_building_01_walls', 'nút con đầu tiên vẫn là nút gốc');
  assert.deepEqual(xuong.listChildren().map(n => n.getName()).sort(), ['factory_building_01_walls', TIEN_TO + 'solar', TIEN_TO + 'tuong'].sort());
  assert.deepEqual(root.listMaterials().map(m => m.getName()).sort(), ['galvanized', 'solar_panel']);
  assert.equal(root.listBuffers().length, 1);
  assert.equal(root.listScenes().length, 1);
  assert.deepEqual(root.listExtensionsUsed().map(e => e.extensionName), []);
  assert.deepEqual(xuong.getExtras(), { ma: 'X' });
  assert.ok((await (await getIO()).writeBinary(goc)).byteLength > 0);
});

test('ghepChiTiet hai lần = một lần (xoá chi tiết cũ trước khi gắn)', async () => {
  const goc = docGoc();
  await ghepChiTiet(goc, docChiTiet());
  const a = demDoc(goc);
  await ghepChiTiet(goc, docChiTiet());
  assert.deepEqual(demDoc(goc), a);
  assert.equal(xoaChiTiet(goc), 2);
});

test('ghepChiTiet: nút trong GLB chi tiết không có tiền tố → ném, mẫu gốc không đổi số nút gốc', async () => {
  const goc = docGoc();
  await assert.rejects(() => ghepChiTiet(goc, docChiTiet({ tenLa: 'cube' })), /nút lạ/);
});

// Tài liệu chi tiết một nút `solar` với vật liệu solar_panel màu `mau`
function docSolar(mau) {
  const doc = new Document();
  doc.setLogger(SILENT);
  const buf = doc.createBuffer();
  doc.createScene().addChild(doc.createNode(TIEN_TO + 'solar')
    .setMesh(tamGiac(doc, buf, doc.createMaterial('solar_panel').setBaseColorFactor(mau))));
  return doc;
}

test('ghepChiTiet lần hai: vật liệu mới của Blender thay bản cũ (không dùng lại bản mồ côi của lần trước)', async () => {
  const goc = docGoc();
  const do_ = [1, 0, 0, 1], xanh = [0, 0, 1, 1];
  assert.deepEqual((await ghepChiTiet(goc, docSolar(do_))).vatLieuMoi, ['solar_panel']);
  const kq = await ghepChiTiet(goc, docSolar(xanh));
  assert.deepEqual(kq.vatLieuMoi, ['solar_panel']);
  const root = goc.getRoot();
  assert.equal(root.listMaterials().filter(m => m.getName() === 'solar_panel').length, 1);
  const solar = root.listNodes().find(n => n.getName() === TIEN_TO + 'solar');
  assert.deepEqual(Array.from(solar.getMesh().listPrimitives()[0].getMaterial().getBaseColorFactor()), xanh);
});

test('ghepChiTiet: nút chi tiết có nút con, hoặc nút không phải gốc của cảnh → ném "nút lạ", mẫu gốc không đổi', async () => {
  for (const kieu of ['con', 'treo']) {
    const goc = docGoc(), truoc = demDoc(goc);
    const ct = docChiTiet();
    const solar = ct.getRoot().listNodes().find(n => n.getName() === TIEN_TO + 'solar');
    if (kieu === 'con') solar.addChild(ct.createNode('con'));
    else ct.createNode(TIEN_TO + 'treo'); // nút không thuộc cảnh nào
    await assert.rejects(() => ghepChiTiet(goc, ct), /nút lạ/, kieu);
    assert.deepEqual(demDoc(goc), truoc, kieu);
  }
});

test('ghepChiTiet: primitive không vật liệu / vật liệu không tên → ném, nêu tên nút, mẫu gốc không đổi', async () => {
  for (const kieu of ['khong', 'trong']) {
    const goc = docGoc(), truoc = demDoc(goc);
    const ct = docChiTiet();
    const solar = ct.getRoot().listNodes().find(n => n.getName() === TIEN_TO + 'solar');
    const p = solar.getMesh().listPrimitives()[0];
    if (kieu === 'khong') p.setMaterial(null); else p.getMaterial().setName('');
    await assert.rejects(() => ghepChiTiet(goc, ct), new RegExp(TIEN_TO + 'solar'), kieu);
    assert.deepEqual(demDoc(goc), truoc, kieu);
  }
});
