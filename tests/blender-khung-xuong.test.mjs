// Đo khung nhà xưởng mẫu cho bước dựng chi tiết bằng Blender (scripts/blender/khung-xuong.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { Document, Logger } from '@gltf-transform/core';
import { getIO } from '../scripts/lap-lo/fit-template.mjs';
import { doKhung, cumHop } from '../scripts/blender/khung-xuong.mjs';

const docMau = async ten => (await getIO()).readBinary(await fs.readFile(new URL(`../models/factory_template_${ten}.glb`, import.meta.url)));
const near = (a, b, eps = 0.02, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b} (±${eps})`);

/** Mẫu giả: xưởng có tường panel_wall 20×40 cao 12 và mái roof_white theo danh sách tam giác (không chỉ số). */
function docGia(maiTamGiac) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const prim = (pts, vl) => doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pts.flat())).setBuffer(buf))
    .setMaterial(doc.createMaterial(vl));
  const tuong = [[-10, 0, -20], [10, 0, -20], [10, 12, -20], [-10, 0, -20], [10, 12, -20], [-10, 12, -20],
    [10, 0, 20], [10, 12, 20], [10, 12, -20], [-10, 0, 20], [-10, 12, 20], [-10, 12, -20]];
  const xuong = doc.createNode('factory_building_01')
    .addChild(doc.createNode('factory_building_01_walls').setMesh(doc.createMesh().addPrimitive(prim(tuong, 'panel_wall'))))
    .addChild(doc.createNode('factory_building_01_roof').setMesh(doc.createMesh().addPrimitive(prim(maiTamGiac, 'roof_white'))));
  doc.createScene().addChild(doc.createNode('buildings').addChild(xuong));
  return doc;
}

test('cumHop: tam giác chạm nhau gộp thành một hộp, hộp xa nhau tách riêng', () => {
  const p = { pts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [5, 0, 0], [6, 0, 0], [6, 1, 0]], tris: [[0, 1, 2], [3, 4, 5], [6, 7, 8]] };
  const h = cumHop([p]);
  assert.equal(h.length, 2);
  assert.deepEqual(h[0], { min: [0, 0, 0], max: [1, 1, 1] });
  assert.deepEqual(h[1], { min: [5, 0, 0], max: [6, 1, 0] });
});

test('cumHop: cần lượt gộp thứ hai (A, C xa nhau, B nối giữa, thứ tự A, C, B) → một hộp', () => {
  const tam = (x0, x1) => [[x0, 0, 0], [x1, 0, 0], [x1, 1, 0]];
  const p = { pts: [...tam(0, 1), ...tam(3, 4), ...tam(1, 3)], tris: [[0, 1, 2], [3, 4, 5], [6, 7, 8]] };
  assert.deepEqual(cumHop([p]), [{ min: [0, 0, 0], max: [4, 1, 0] }]);
});

test('doKhung M: mái dốc nóc dọc z, tường 130 × 133,84, 4 dải lấy sáng, 5 cửa cuốn', async () => {
  const k = doKhung(await docMau('M'), { mau: 'M' });
  assert.equal(k.mau, 'M');
  assert.equal(k.kieuMai, 'doc');
  assert.deepEqual([k.tuong.x0, k.tuong.x1, k.tuong.z0, k.tuong.z1], [-65, 65, -66.92, 66.92]);
  assert.equal(k.tuong.cao, 12);
  assert.equal(k.tuong.dinh, 18.5);
  assert.equal(k.mai.xNoc, 0);
  near(k.mai.yDiem, 12);
  near(k.mai.yNoc, 18.56);
  assert.deepEqual([k.mai.x0, k.mai.x1, k.mai.z0, k.mai.z1], [-65.6, 65.6, -67.52, 67.52]);
  assert.deepEqual(k.sang.map(s => Math.round((s.x0 + s.x1) * 50) / 100), [-45.5, -22.75, 22.75, 45.5]);
  assert.equal(k.cua.length, 5);
  const px = k.cua.filter(c => c.mat === '+x');
  assert.equal(px.length, 4);
  assert.ok(px.every(c => c.maiChe && c.cao === 4.8), JSON.stringify(px));
  const mz = k.cua.find(c => c.mat === '-z');
  assert.deepEqual([mz.a0, mz.a1, mz.cao, mz.maiChe], [-3, 3, 5, false]);
  assert.equal(k.matTien, '+z');
  assert.deepEqual(k.cam, []);
  assert.ok(k.vatCan.some(v => v.vl === 'door_dark' && v.mat === '+z'));
});

test('doKhung XL: mái bằng cao 22, có vùng máy móc trên mái, tháp kính là vật cản mặt +z', async () => {
  const k = doKhung(await docMau('XL'), { mau: 'XL' });
  assert.equal(k.kieuMai, 'bang');
  assert.equal(k.mai.y, 22);
  assert.ok(k.tuong.cao > k.mai.y, `tường chắn ${k.tuong.cao} phải cao hơn mặt mái`);
  assert.equal(k.cam.length, 1);
  near(k.cam[0].z0, 78.64, 0.05);
  near(k.cam[0].z1, 118.64, 0.05);
  assert.equal(k.cua.length, 9);
  assert.ok(k.cua.every(c => ['+x', '-x', '+z', '-z'].includes(c.mat)));
  assert.ok(k.vatCan.some(v => v.vl === 'glass_blue' && v.mat === '+z'));
  assert.equal(k.matTien, '+z');
});

test('doKhung: hai mái dốc nóc dọc z (mẫu giả) → kieuMai doc, không cửa → mặt tiền −z', () => {
  const mai = [[-10, 12, -20], [0, 16, -20], [0, 16, 20], [-10, 12, -20], [0, 16, 20], [-10, 12, 20],
    [10, 12, -20], [10, 12, 20], [0, 16, 20], [10, 12, -20], [0, 16, 20], [0, 16, -20]];
  const k = doKhung(docGia(mai));
  assert.equal(k.kieuMai, 'doc');
  assert.deepEqual([k.mai.xNoc, k.mai.yNoc, k.mai.yDiem], [0, 16, 12]);
  assert.equal(k.tuong.cao, 12);
  assert.deepEqual(k.cua, []);
  assert.equal(k.matTien, '-z');
});

test('doKhung: nóc chạy dọc trục x → ném "mái lạ"', () => {
  const mai = [[-10, 12, -20], [10, 12, -20], [10, 16, 0], [-10, 12, -20], [10, 16, 0], [-10, 16, 0],
    [-10, 12, 20], [10, 16, 0], [10, 12, 20], [-10, 12, 20], [-10, 16, 0], [10, 16, 0]];
  assert.throws(() => doKhung(docGia(mai)), /mái lạ/);
});

test('doKhung: không có factory_building_01 → ném', () => {
  const doc = new Document();
  doc.createScene().addChild(doc.createNode('khac'));
  assert.throws(() => doKhung(doc), /factory_building_01/);
});

test('doKhung: mái một dốc (cao ở x = −10, thấp ở x = +10) → ném "mái lạ"', () => {
  const mai = [[-10, 16, -20], [10, 12, -20], [10, 12, 20], [-10, 16, -20], [10, 12, 20], [-10, 16, 20]];
  assert.throws(() => doKhung(docGia(mai)), /mái lạ/);
});

test('doKhung: cửa cuốn mặt +z sát góc x 8..10 (tường x1 = 10) vẫn thuộc mặt +z, không bị tính là +x', () => {
  const mai = [[-10, 12, -20], [0, 16, -20], [0, 16, 20], [-10, 12, -20], [0, 16, 20], [-10, 12, 20],
    [10, 12, -20], [10, 12, 20], [0, 16, 20], [10, 12, -20], [0, 16, 20], [0, 16, -20]];
  const doc = docGia(mai);
  const buf = doc.getRoot().listBuffers()[0];
  const cua = [[8, 0, 20], [10, 0, 20], [10, 4, 20], [8, 0, 20], [10, 4, 20], [8, 4, 20],
    [8, 0, 20.08], [10, 0, 20.08], [10, 4, 20.08], [8, 0, 20.08], [10, 4, 20.08], [8, 4, 20.08],
    [8, 0, 20], [8, 0, 20.08], [8, 4, 20.08]]; // thêm một tam giác cạnh để hai mặt (cách 8 cm) gộp thành một hộp
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(cua.flat())).setBuffer(buf))
    .setMaterial(doc.createMaterial('shutter'));
  doc.getRoot().listNodes().find(n => n.getName() === 'factory_building_01')
    .addChild(doc.createNode('factory_building_01_openings').setMesh(doc.createMesh().addPrimitive(prim)));
  const k = doKhung(doc);
  assert.equal(k.cua.length, 1);
  assert.equal(k.cua[0].mat, '+z');
  assert.equal(k.cua[0].a0, 8);
  assert.equal(k.cua[0].a1, 10);
});
