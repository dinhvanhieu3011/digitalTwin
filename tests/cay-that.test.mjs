import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { dangKyTan, lamMemTan, tanGan } from '../src/scene/cay-that.js';
import { taoSoCay } from '../src/scene/khong-khi.js';
import { apTongMau } from '../src/scene/tong-mau.js';

test('Tán IFC dùng chung hình khi gần, trả về đúng hình gốc khi xa, dỡ ô cuối mới giải phóng', () => {
  const so = taoSoCay();
  so.dat(false);
  const cay = () => {
    const m = new THREE.MeshStandardMaterial();
    m.name = 'cay';
    apTongMau(m);
    const o = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), m, 1);
    o.setColorAt(0, new THREE.Color('#648b59'));
    o.setMatrixAt(0, new THREE.Matrix4().makeTranslation(11, 23, 1));
    dangKyTan(o, so);
    return o;
  };
  const a = cay(), b = cay(), g = a.geometry;
  const mat = a.instanceMatrix.array.slice(), rgb = a.instanceColor.array.slice();
  so.dat(true);
  const near = a.geometry;
  assert.equal(near, b.geometry);
  assert.ok(near.index.count / 3 <= 180);
  assert.ok(near.attributes.position.count <= 100);
  assert.equal(a.material.vertexColors, true);
  assert.deepEqual(a.instanceMatrix.array, mat);
  assert.deepEqual(a.instanceColor.array, rgb);
  const sh = { ...THREE.ShaderLib.standard, uniforms: {} };
  a.material.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /tmNoise\(laP\)/);
  assert.match(sh.vertexShader, /float laTint/);
  so.dat(false);
  assert.equal(a.geometry, g);
  assert.equal(a.material.vertexColors, false);
  const far = { ...THREE.ShaderLib.standard, uniforms: {} };
  a.material.onBeforeCompile(far);
  assert.doesNotMatch(far.fragmentShader, /tmNoise\(laP\)/);
  let count = 0;
  near.addEventListener('dispose', () => count++);
  so.boDangKy(a);
  assert.equal(count, 0);
  so.dat(true);
  assert.equal(b.geometry, near);
  so.boDangKy(b);
  assert.equal(count, 1);
});

test('Tán nhấp nhô có sắc độ khác nhau, không đổi hộp bao mẫu hai tầng', () => {
  const g = new THREE.IcosahedronGeometry(1, 0).scale(.8, 1, .7);
  const p = g.attributes.position;
  const xyz = new Float32Array(p.count * 6);
  xyz.set(p.array);
  xyz.set(p.array, p.count * 3);
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  const near = tanGan(g);
  near.computeBoundingBox();
  assert.ok(g.boundingBox.min.distanceTo(near.boundingBox.min) < 1e-5);
  assert.ok(g.boundingBox.max.distanceTo(near.boundingBox.max) < 1e-5);
  assert.ok(new Set(near.attributes.color.array).size > 20);
  assert.ok(near.attributes.normal.array.every(Number.isFinite));
});

test('Vỏ tán khép kín, mỗi cạnh được hai mặt chia sẻ theo hai chiều ngược nhau', () => {
  const g = tanGan(new THREE.IcosahedronGeometry(1, 1));
  const ix = g.index.array, n = g.attributes.position.count, edges = new Set();
  for (let i = 0; i < ix.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = ix[i+j], b = ix[i+(j+1)%3];
      assert.ok(a < n && a !== b && !edges.has(a*n+b));
      edges.add(a*n+b);
    }
  }
  for (const key of edges) assert.ok(edges.has((key%n)*n + Math.floor(key/n)));
  assert.equal(n - edges.size / 2 + ix.length / 3, 2);
});

test('Tán sân xưởng làm mềm pháp tuyến nhưng không sửa vị trí, thứ tự hay mã tài sản', () => {
  const g = new THREE.IcosahedronGeometry(1, 0);
  g.setAttribute('position', new THREE.Int16BufferAttribute(
    Int16Array.from(g.attributes.position.array, x => Math.round(x * 32767)), 3, true));
  const n = g.attributes.position.count;
  const ids = new THREE.Uint16BufferAttribute(new Uint16Array(n).fill(7), 1);
  g.setAttribute('_feature_id_0', ids);
  const xyz = g.attributes.position.array.slice();
  const normals = g.attributes.normal.array.slice();
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  const idx = g.index.array.slice();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
  lamMemTan(mesh);
  assert.deepEqual(g.index.array, idx);
  assert.deepEqual(g.attributes.position.array, xyz);
  assert.equal(g.attributes._feature_id_0, ids);
  assert.notDeepEqual(g.attributes.normal.array, normals);
  assert.equal(g.attributes.color.count, n);
  assert.ok(g.attributes.color.array.every(c => c > 60), 'màu lá sáng không bị tràn số 8 bit');
  assert.equal(mesh.material.vertexColors, true);
});
