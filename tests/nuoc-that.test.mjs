import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeMats, adoptMesh } from '../src/xem/adopt.js';
import { U } from '../src/scene/materials.js';

function shader(mat) {
  const s = { ...THREE.ShaderLib.standard, uniforms: {} };
  mat.onBeforeCompile(s);
  return s;
}

test('Kênh và bể dùng chung trường gợn nhỏ có mipmap, không thay đổi hình học và màu riêng của bể', () => {
  const mats = makeMats(), kenh = shader(mats.nuoc);
  const tex = kenh.uniforms.uGonNuoc.value;
  assert.ok(tex.isDataTexture && tex.generateMipmaps);
  assert.equal(tex.image.data.byteLength, 65536);
  assert.equal(tex.wrapS, THREE.RepeatWrapping);
  assert.equal(tex.wrapT, THREE.RepeatWrapping);
  assert.equal(kenh.uniforms.uNight, U.uNight);
  assert.equal(kenh.uniforms.uTime, U.uTime);
  assert.match(kenh.fragmentShader, /texture2D\(uMask,/);
  for (const name of ['water_pond', 'water_brown', 'nuoc_2f6142']) {
    const mat = new THREE.MeshStandardMaterial({ name, color: '#71513c' });
    const g = new THREE.PlaneGeometry(4, 7);
    const mesh = new THREE.Mesh(g, mat);
    adoptMesh(mesh, mats, { tongMau: true });
    assert.equal(mesh.geometry, g);
    assert.equal(mesh.material, mat);
    assert.equal(mat.name, name);
    assert.equal(mat.color.getHex(), 0x71513c);
    const be = shader(mat);
    assert.equal(be.uniforms.uGonNuoc.value, tex);
    assert.doesNotMatch(be.fragmentShader, /texture2D\(uMask,/);
  }
});

test('Không áp gợn nước cho lớp lót, bọt, thành bể và bề mặt thông thường', () => {
  const mats = makeMats();
  for (const name of ['pond_liner', 'water_foam', 'bo_c9c9c0', 'mat_a89a7a']) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ name }));
    adoptMesh(mesh, mats, { tongMau: true });
    assert.equal(shader(mesh.material).uniforms.uGonNuoc, undefined, name);
  }
});
