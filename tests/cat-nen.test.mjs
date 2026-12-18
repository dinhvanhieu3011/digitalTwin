import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { getIO, writeGlb } from '../server/tiles/gltf-out.mjs';
import { catNen } from '../server/tiles/cat-nen.mjs';

// Nền dốc 10 × 10 m, đỏ tăng tuyến tính theo x; phép cắt dùng toạ độ thế giới.
function mat(name, x = 100) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 10, 10, 1, 10, 10, 1, 0], 3));
  g.setAttribute('color', new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  g.setAttribute('ids', new Float32BufferAttribute([0, 0, 0, 0], 1));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  const mesh = new Mesh(g, new MeshStandardMaterial({ name }));
  mesh.position.set(x, 0, -40);
  return mesh;
}
const rect = (x, z, w) => [[x, z], [x + w, z], [x + w, z + w], [x, z + w], [x, z]];
const nuoc = [[rect(102, -38, 6), rect(104, -36, 2).reverse()]];

test('cắt nền và mảng xanh theo mặt nước, giữ đảo, độ dốc, màu, metadata và đường', async () => {
  const { buf } = await writeGlb([mat('nen'), mat('mang-xanh'), mat('duong-ht')], {
    exactPosition: () => true,
    features: { name: 'mat', ids: 'ids', props: [{ ma: 12 }] },
  });
  const [[file, data]] = await catNen([['a.glb', buf]], nuoc);
  assert.equal(file, 'a.glb');
  const doc = await (await getIO()).readBinary(data);
  const root = doc.getRoot();
  assert.equal(root.listMeshes().length, 3);
  const table = root.getExtension('EXT_structural_metadata').listPropertyTables()[0];
  assert.equal(table.getProperty('ma').getValues()[0], 12);
  for (const node of root.listNodes()) {
    assert.deepEqual(node.getTranslation(), [100, 0, -40]);
    const prim = node.getMesh().listPrimitives()[0], ind = prim.getIndices();
    const pos = prim.getAttribute('POSITION'), col = prim.getAttribute('COLOR_0');
    assert.equal(prim.getExtension('EXT_mesh_features').listFeatureIDs()[0].getPropertyTable(), table);
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y] = pos.getElement(i, []);
      assert.ok(Math.abs(y - x / 10) < 1e-6);
      assert.ok(Math.abs(col.getElement(i, [])[0] - x / 10) < 2e-5);
      assert.equal(prim.getAttribute('_FEATURE_ID_0').getScalar(i), 0);
    }
    let area = 0;
    for (let i = 0; i < ind.getCount(); i += 3) {
      const [a, b, c] = [0, 1, 2].map(j => pos.getElement(ind.getScalar(i + j), []));
      const s = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      assert.ok(s > 0, 'giữ chiều mặt tam giác');
      area += s / 2;
    }
    assert.equal(area, prim.getMaterial().getName() === 'duong-ht' ? 100 : 68);
  }
});

test('giữ nguyên byte tile xa, bỏ mặt bị ngập toàn bộ, giữ thứ tự tệp', async () => {
  const { buf: xa } = await writeGlb([mat('nen', 200)], { exactPosition: () => true });
  const { buf: gan } = await writeGlb([mat('mang-xanh'), mat('duong-ht')], { exactPosition: () => true });
  const files = [['xa.glb', xa], ['gan.glb', gan]];
  assert.equal(await catNen(files, []), files);
  const out = await catNen(files, [[rect(100, -40, 10)]]);
  assert.deepEqual(out.map(([name]) => name), ['xa.glb', 'gan.glb']);
  assert.equal(out[0][1], xa);
  const doc = await (await getIO()).readBinary(out[1][1]);
  const prims = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives());
  assert.deepEqual(prims.map(p => p.getMaterial().getName()), ['duong-ht']);
});
