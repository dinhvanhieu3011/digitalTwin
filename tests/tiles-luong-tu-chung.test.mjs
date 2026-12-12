// luong-tu-chung.mjs (task 10, mục 8): nén meshopt với lưới lượng tử chung; mesh rộng (> NGUONG_RONG) giữ POSITION float32.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { nenLuoiChung, NGUONG_RONG } from '../server/tiles/luong-tu-chung.mjs';

/** Tài liệu: mỗi mục { ten, pts: [[x,y,z]…] } → một mesh tam giác (không chỉ số) dưới một node ngay dưới cảnh. */
function docOf(meshes) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const scene = doc.createScene('s');
  for (const { ten, pts } of meshes) {
    const a = doc.createAccessor().setType('VEC3').setArray(new Float32Array(pts.flat())).setBuffer(buf);
    const prim = doc.createPrimitive().setAttribute('POSITION', a).setMaterial(doc.createMaterial(ten));
    scene.addChild(doc.createNode(ten).setMesh(doc.createMesh(ten).addPrimitive(prim)));
  }
  return doc;
}
async function vongLai(doc) {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  io.setLogger(new Logger(Logger.Verbosity.SILENT));
  return io.readBinary(await io.writeBinary(doc));
}
const dinh = (doc, ten) => {
  const node = doc.getRoot().listNodes().find(n => n.getName() === ten);
  const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  const a = node.getMesh().listPrimitives()[0].getAttribute('POSITION');
  return { a, v: Array.from({ length: a.getCount() }, (_, i) => new THREE.Vector3().fromArray(a.getElement(i, [])).applyMatrix4(m)) };
};

test('nenLuoiChung: hai mesh hẹp có đỉnh chung → sau nén + giải mã trùng ≤ 0,1 mm; mesh rộng giữ float32 đúng tuyệt đối', async () => {
  const P = [120.123, 7.777, -55.321];
  const tuong = [[0, 0, 0], [P[0], 0, 0], P, [0, 0, 0], P, [0.5, 7.777, -55.321]];
  const mai = [P, [P[0] + 3.3, 9.1, P[2]], [P[0], 9.1, P[2] - 40.7]];
  const W = NGUONG_RONG + 1500;
  const co = [[-W / 2, 0.15, 0], [W / 2, 0.15, 0], [0, 0.15, -W / 3]];
  const doc = docOf([{ ten: 'tuong', pts: tuong }, { ten: 'mai', pts: mai }, { ten: 'co', pts: co }]);
  const n = await nenLuoiChung(doc, { encoder: MeshoptEncoder });
  assert.equal(n, 1, 'một mesh rộng giữ float');
  const d = await vongLai(doc);
  const t = dinh(d, 'tuong').v, m = dinh(d, 'mai').v, c = dinh(d, 'co');
  const p1 = t.find(v => v.distanceTo(new THREE.Vector3(...P)) < 0.05), p2 = m.find(v => v.distanceTo(new THREE.Vector3(...P)) < 0.05);
  assert.ok(p1 && p2);
  assert.ok(p1.distanceTo(p2) <= 1e-4, `lệch ${(p1.distanceTo(p2) * 1000).toFixed(3)} mm`);
  assert.equal(c.a.getComponentType(), 5126, 'POSITION mesh rộng: FLOAT');
  assert.equal(c.a.getNormalized(), false);
  for (const v of co) assert.ok(c.v.some(w => w.distanceTo(new THREE.Vector3(...v)) < 1e-3), `đỉnh mặt cỏ ${v} đúng`);
  // bước lưới chung tính trên mesh hẹp (~120 m → ~2 mm), không bị mặt cỏ kéo lên
  for (const v of tuong) assert.ok(t.some(w => w.distanceTo(new THREE.Vector3(...v)) < 3e-3), `đỉnh tường ${v}`);
  assert.equal(d.getRoot().listAccessors().some(a => a.listParents().some(p => p.getAttribute?.('_POSF'))), false, 'không còn _POSF');
});

test('nenLuoiChung: không mesh rộng → 0, chạy như meshopt với lưới chung', async () => {
  const doc = docOf([{ ten: 'a', pts: [[0, 0, 0], [10, 0, 0], [0, 5, 0]] }, { ten: 'b', pts: [[10, 0, 0], [20, 0, 0], [10, 5, 0]] }]);
  assert.equal(await nenLuoiChung(doc, { encoder: MeshoptEncoder }), 0);
  const d = await vongLai(doc);
  const a = dinh(d, 'a').v, b = dinh(d, 'b').v;
  const pa = a.find(v => Math.abs(v.x - 10) < 0.01), pb = b.find(v => Math.abs(v.x - 10) < 0.01 && v.y < 0.01);
  assert.ok(pa.distanceTo(pb) <= 1e-4);
});
