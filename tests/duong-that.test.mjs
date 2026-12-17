import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { opDuong } from '../src/scene/duong-that.js';

function dai(m, { width = 10.5, he = false, angle = 0 } = {}) {
  const g = new THREE.PlaneGeometry(32, width).rotateX(-Math.PI / 2).rotateY(angle);
  const c = new THREE.Color(he ? '#cfccc4' : '#7d7f82');
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array(4).fill(c.toArray()).flat(), 3));
  g.deleteAttribute('uv');
  return new THREE.Mesh(g, m);
}

function vatLieu() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = 'duong-ht';
  return m;
}

test('IFC không UV: lấy đúng hai mép trên đường chéo, giữ màu, vị trí, chỉ số và dùng chung shader', () => {
  const m = vatLieu(), a = dai(m), b = dai(m, { angle: .37 });
  const { position, color } = b.geometry.attributes, index = b.geometry.index;
  opDuong(a);
  const callback = m.onBeforeCompile;
  opDuong(b);
  const edge = b.geometry.getAttribute('aLeDuong');
  opDuong(b);
  assert.equal(m.onBeforeCompile, callback);
  assert.equal(b.geometry.getAttribute('aLeDuong'), edge);
  assert.equal(b.geometry.attributes.color, color);
  assert.equal(b.geometry.attributes.position, position);
  assert.equal(b.geometry.index, index);
  for (let i = 0; i < 4; i++) {
    assert.equal(edge.getW(i), 1);
    assert.ok(Math.abs(edge.getY(i) - 5.25) < .001);
    assert.ok(Math.abs(Math.abs(edge.getX(i)) - 5.25) < .001);
  }
  assert.ok(edge.getX(0) * edge.getX(2) < 0);
});

test('Hè, ô nút lớn, đường nội bộ thiếu biên không nhận vạch làn', () => {
  const m = vatLieu();
  for (const mesh of [dai(m, { he: true }), dai(m, { width: 20 })]) {
    opDuong(mesh);
    assert.ok(mesh.geometry.getAttribute('aLeDuong').array.every(v => v === 0));
  }
  for (const name of ['duong-noi-bo', 'khop_lo_duong_noi_bo', 'asphalt']) {
    const road = dai(vatLieu());
    road.material.name = name;
    opDuong(road);
    assert.equal(road.geometry.hasAttribute('aLeDuong'), false);
    assert.ok(road.material.customProgramCacheKey().endsWith('|mat-duong'));
  }
});
