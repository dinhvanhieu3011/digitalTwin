// lo-3d.js: chỉ mục lô theo mã, tâm lô, lớp phủ tô màu, bay tới — thuần THREE, chạy trong Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { taoLo3d, bayToi } from '../src/xem/lo-3d.js';
import { rowsOf } from '../src/xem/features.js';

/** Tile giả: Group → Mesh(material 'lo') gồm 2 hình vuông trên mặt XZ: id 0 (0..10 × 0..10), id 1 (20..40 × 0..10). */
function tileGia() {
  const sq = (x0, x1, z0, z1) => [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z0, x1, 0, z1, x0, 0, z1];
  const pos = [...sq(0, 10, 0, 10), ...sq(20, 40, 0, 10)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('_feature_id_0', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]), 1));
  const m = new THREE.MeshBasicMaterial();
  m.name = 'lo';
  const mesh = new THREE.Mesh(g, m);
  const root = new THREE.Group();
  root.add(mesh);
  return { root, mesh };
}
const ROWS = () => [{ ma_lo: 'CN-A' }, { ma_lo: 'CN-B' }];
const phu = scene => { const out = []; scene.traverse(o => { if (o.name === '_lo-to-mau') out.push(o); }); return out; };

test('tim/hang theo mã sau themTile', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const { root, mesh } = tileGia();
  lo.themTile(root);
  assert.equal(lo.tim('CN-B').id, 1);
  assert.equal(lo.tim('CN-B').mesh, mesh);
  assert.equal(lo.hang('CN-A').ma_lo, 'CN-A');
  assert.equal(lo.tim('X'), null);
  assert.equal(lo.hang('X'), null);
});

test('tamLo theo matrixWorld', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  root.updateMatrixWorld(true);
  lo.themTile(root);
  const c = lo.tamLo('CN-B');
  assert.ok(Math.abs(c.x - 130) < 1e-6, `x=${c.x}`);
  assert.ok(Math.abs(c.y - -5) < 1e-6, `y=${c.y}`);
  assert.ok(Math.abs(c.r - Math.hypot(20, 10) / 2) < 1e-6, `r=${c.r}`);
  assert.equal(lo.tamLo('X'), null);
});

test('toMau tạo lớp phủ, null gỡ hết', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  root.updateMatrixWorld(true);
  lo.themTile(root);
  lo.toMau({ 'CN-A': '#7CC4A0', 'CN-B': '#7CC4A0', 'KHONG-CO': '#ff0000' });
  assert.equal(lo.soLopPhu(), 1);
  const [g] = phu(scene);
  assert.ok(g, 'scene có _lo-to-mau');
  assert.equal(g.matrixAutoUpdate, false);
  assert.ok(Math.abs(g.matrix.elements[12] - 100) < 1e-9 && Math.abs(g.matrix.elements[13] - 0.1) < 1e-9);
  assert.equal(g.children.length, 1, 'một màu một Mesh');
  const m = g.children[0];
  assert.equal(m.renderOrder, 4);
  assert.equal(m.material.opacity, 0.35);
  assert.equal(m.material.depthWrite, false);
  assert.equal(m.geometry.getAttribute('position').count, 12, 'cả hai lô cùng màu gộp một hình');
  lo.toMau({ 'CN-A': '#7CC4A0', 'CN-B': '#E0A040' });
  assert.equal(phu(scene)[0].children.length, 2, 'hai màu hai Mesh; bảng mới thay bảng cũ');
  let disposed = 0;
  const geo = phu(scene)[0].children[0].geometry;
  geo.addEventListener('dispose', () => { disposed++; });
  lo.toMau(null);
  assert.equal(lo.soLopPhu(), 0);
  assert.equal(phu(scene).length, 0);
  assert.equal(disposed, 1, 'huỷ geometry khi gỡ');
});

test('boTile gỡ lớp phủ và mục của tile đó', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const a = tileGia(), b = tileGia();
  lo.themTile(a.root);
  lo.toMau({ 'CN-A': '#7CC4A0' });
  assert.equal(lo.soLopPhu(), 1);
  lo.boTile(a.root);
  assert.equal(lo.tim('CN-A'), null);
  assert.equal(lo.soLopPhu(), 0);
  assert.equal(phu(scene).length, 0);
  // tile khác không bị đụng
  lo.themTile(b.root);
  lo.boTile(a.root);
  assert.ok(lo.tim('CN-A'), 'mục của tile b còn');
});

test('tile nạp sau khi đang tô → được tô', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  lo.toMau({ 'CN-A': '#7CC4A0' });
  assert.equal(lo.soLopPhu(), 0);
  lo.themTile(tileGia().root);
  assert.equal(lo.soLopPhu(), 1);
});

test('tile bị dỡ khi đang tô → lớp phủ gỡ theo; nạp lại tile → tô lại (focus 2)', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const { root } = tileGia();
  lo.toMau({ 'CN-A': '#7CC4A0' });
  lo.themTile(root);
  assert.equal(phu(scene).length, 1);
  lo.boTile(root);
  assert.equal(phu(scene).length, 0, 'không để lớp phủ mồ côi trong scene');
  lo.themTile(root);
  assert.equal(phu(scene).length, 1, 'nạp lại → tô lại');
  assert.equal(lo.soLopPhu(), 1);
  lo.themTile(root); // nạp trùng không nhân đôi
  assert.equal(phu(scene).length, 1);
});

test('mã trùng giữa các tile: giữ bản cuối', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  const a = tileGia(), b = tileGia();
  lo.themTile(a.root);
  lo.themTile(b.root);
  assert.equal(lo.tim('CN-A').mesh, b.mesh);
});

test('tile không có bảng thuộc tính (rowsOf null) → bỏ qua, không ném', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: () => null });
  lo.themTile(tileGia().root);
  assert.equal(lo.tim('CN-A'), null);
  lo.toMau({ 'CN-A': '#fff' });
  assert.equal(lo.soLopPhu(), 0);
});

test('rowsOf đọc mọi hàng bảng thuộc tính', () => {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  mesh.userData.meshFeatures = { getFeatureInfo: () => [{ propertyTable: 0 }] };
  mesh.userData.structuralMetadata = { tableAccessors: [{ count: 2 }], getPropertyTableData: (t, i) => ({ ma_lo: 'M' + i }) };
  assert.deepEqual(rowsOf(mesh).map(r => r.ma_lo), ['M0', 'M1']);
  assert.equal(rowsOf(new THREE.Mesh()), null, 'không metadata → null');
});

// ---- bayToi (lệnh bayToiLo của main.js): focus 1 ----
test('bayToi: lô chưa nạp → false + toast, không ném, không bay', async () => {
  const lo = taoLo3d({ scene: new THREE.Scene(), rowsOf: ROWS });
  const toasts = [];
  let bay = 0;
  const stage = { flyTo: async () => { bay++; } };
  assert.equal(await bayToi({ lo3d: lo, stage, toast: m => toasts.push(m) }, 'CN-Z'), false);
  assert.deepEqual(toasts, ['Lô CN-Z chưa nạp xong — thử lại sau giây lát.']);
  assert.equal(bay, 0);
});

test('bayToi: lô đã nạp → flyTo đúng tham số, trả true; flyTo ném → false, không ném ra', async () => {
  const lo = taoLo3d({ scene: new THREE.Scene(), rowsOf: ROWS });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  root.updateMatrixWorld(true);
  lo.themTile(root);
  let arg = null;
  assert.equal(await bayToi({ lo3d: lo, stage: { flyTo: async a => { arg = a; } }, toast: () => {} }, 'CN-B'), true);
  assert.ok(Math.abs(arg.x - 130) < 1e-6 && Math.abs(arg.y + 5) < 1e-6);
  assert.equal(arg.pitch, 45);
  assert.equal(arg.dist, 180, 'r ≈ 11 → sàn 180 m');
  const toasts = [];
  assert.equal(await bayToi({ lo3d: lo, stage: { flyTo: () => { throw new Error('x'); } }, toast: m => toasts.push(m) }, 'CN-B'), false);
});

// ---- đường nhom / datNhom: tile đệm (rời nhóm) hoặc chưa gắn nhóm lúc load-model; nhóm có xoay 90° quanh Y + tịnh tiến ----
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} ≠ ${b}`);
function nhomXoay() {
  const g = new THREE.Group();
  g.position.set(1000, 0, 500);
  g.rotation.y = Math.PI / 2; // (x,y,z) → (z,y,−x)
  g.updateMatrixWorld(true);
  return g;
}
const tinhTien = y => new THREE.Matrix4().makeTranslation(0, y, 0);

test('nhom: tile rời nhóm (root.parent null) → matranThe/tamLo/lớp phủ có phép đặt nhóm (qua taoLo3d({ nhom }))', () => {
  const nhom = nhomXoay(), scene = new THREE.Scene();
  const lo = taoLo3d({ scene, rowsOf: ROWS, nhom });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  assert.equal(root.parent, null);
  lo.themTile(root);
  // chuỗi: mesh.matrix = T(100,0,0); root = đơn vị → ma trận mong đợi = nhom · T(100,0,0)
  const want = nhom.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(100, 0, 0));
  assert.deepEqual(lo.matranThe(mesh).elements.map(v => +v.toFixed(6)), want.elements.map(v => +v.toFixed(6)));
  // lô CN-B cục bộ x 20..40, z 0..10 → trong tile x 120..140 → quay: x'=z∈0..10, z'=−x∈−140..−120 → +(1000,500): x 1000..1010, z 360..380
  const c = lo.tamLo('CN-B');
  near(c.x, 1005, 'x'); near(c.y, -370, 'y'); near(c.r, Math.hypot(10, 20) / 2, 'r');
  lo.toMau({ 'CN-B': '#7CC4A0' });
  const [g] = phu(scene);
  const wantG = tinhTien(0.1).multiply(want);
  assert.deepEqual(g.matrix.elements.map(v => +v.toFixed(6)), wantG.elements.map(v => +v.toFixed(6)), 'lớp phủ = T(0,0.1,0)·nhom·chuỗi');
  assert.equal(g.matrixAutoUpdate, false);
});

test('nhom: đặt sau bằng datNhom (như main.js) cho cùng kết quả', () => {
  const nhom = nhomXoay();
  const lo = taoLo3d({ scene: new THREE.Scene(), rowsOf: ROWS });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  lo.themTile(root);
  near(lo.tamLo('CN-B').x, 130, 'chưa có nhóm → nhóm đơn vị');
  lo.datNhom(nhom);
  const c = lo.tamLo('CN-B');
  near(c.x, 1005, 'x'); near(c.y, -370, 'y'); near(c.r, Math.hypot(10, 20) / 2, 'r');
});

test('nhom: mesh ĐÃ nằm trong nhom → không áp nhóm hai lần (= matrixWorld)', () => {
  const nhom = nhomXoay(), scene = new THREE.Scene();
  const lo = taoLo3d({ scene, rowsOf: ROWS, nhom });
  const { root, mesh } = tileGia();
  mesh.position.set(100, 0, 0);
  nhom.add(root);
  nhom.updateMatrixWorld(true);
  lo.themTile(root);
  const mw = mesh.matrixWorld.clone();
  assert.deepEqual(lo.matranThe(mesh).elements.map(v => +v.toFixed(6)), mw.elements.map(v => +v.toFixed(6)), 'bằng matrixWorld, không nhân nhóm lần hai');
  const c = lo.tamLo('CN-B');
  near(c.x, 1005, 'x'); near(c.y, -370, 'y'); near(c.r, Math.hypot(10, 20) / 2, 'r');
  lo.toMau({ 'CN-B': '#7CC4A0' });
  const wantG = tinhTien(0.1).multiply(mw);
  assert.deepEqual(phu(scene)[0].matrix.elements.map(v => +v.toFixed(6)), wantG.elements.map(v => +v.toFixed(6)));
});

test('nhom: tile lồng (root có phép biến đổi riêng) rời nhóm → nhom · root · mesh', () => {
  const nhom = nhomXoay();
  const lo = taoLo3d({ scene: new THREE.Scene(), rowsOf: ROWS, nhom });
  const { root, mesh } = tileGia();
  root.position.set(0, 0, 50);
  mesh.position.set(100, 0, 0);
  lo.themTile(root);
  const want = nhom.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 50)).multiply(new THREE.Matrix4().makeTranslation(100, 0, 0));
  assert.deepEqual(lo.matranThe(mesh).elements.map(v => +v.toFixed(6)), want.elements.map(v => +v.toFixed(6)));
  // z trong tile 50..60 → x' 50..60 → +1000; x 120..140 → z' −140..−120 → +500
  const c = lo.tamLo('CN-B');
  near(c.x, 1055, 'x'); near(c.y, -370, 'y');
});

test('soLo: 0 khi chưa nạp tile, bằng số lô sau themTile, về 0 sau boTile', () => {
  const scene = new THREE.Scene(), lo = taoLo3d({ scene, rowsOf: ROWS });
  assert.equal(lo.soLo(), 0);
  const { root } = tileGia();
  lo.themTile(root);
  assert.ok(lo.soLo() > 0);
  lo.boTile(root);
  assert.equal(lo.soLo(), 0);
});
