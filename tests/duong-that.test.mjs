import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { opDuong } from '../src/scene/duong-that.js';

function dai(ten, m = new THREE.MeshStandardMaterial({ vertexColors: true })) {
  m.name = ten;
  return new THREE.Mesh(new THREE.PlaneGeometry(32, 10.5).rotateX(-Math.PI / 2), m);
}
const ma = m => { const s = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} }; m.onBeforeCompile(s, null); return s.vertexShader + s.fragmentShader; };

test('mặt đường IFC: chỉ đổi chất liệu, giữ nguyên hình, dùng chung một shader', () => {
  const a = dai('duong-ht'), b = dai('duong-ht', a.material), truoc = Object.keys(b.geometry.attributes);
  opDuong(a);
  const callback = a.material.onBeforeCompile;
  opDuong(b);
  assert.equal(a.material.onBeforeCompile, callback);
  assert.deepEqual(Object.keys(b.geometry.attributes), truoc);
  assert.ok(a.material.customProgramCacheKey().endsWith('|duong-ifc'));
});

test('không kẻ vạch làn: IFC không có vạch', () => {
  const o = dai('duong-ht');
  opDuong(o);
  const s = ma(o.material);
  assert.match(s, /DT_IFC/);
  assert.doesNotMatch(s, /dtLane|divider|median/);
});

test('đường nội bộ, nhựa trong lô dùng chung chất liệu; vật liệu khác không đụng tới', () => {
  for (const ten of ['duong-noi-bo', 'khop_lo_duong_noi_bo', 'asphalt']) { const o = dai(ten); opDuong(o); assert.ok(o.material.customProgramCacheKey().endsWith('|mat-duong')); }
  const co = dai('grass'), khoa = co.material.customProgramCacheKey();
  opDuong(co);
  assert.equal(co.material.customProgramCacheKey(), khoa);
});
