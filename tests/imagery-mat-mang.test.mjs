// imagery.js khi mất mạng: ô ảnh đang tải dở (mesh chưa có) mà gọi clear() (chuyển nền Sơ đồ) không được ném lỗi.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createImagery } from '../src/saban/imagery.js';
import { defaultLevels, planTiles } from '../src/saban/imagery-plan.js';
import { makeEllipsoidProjection } from '../src/saban/proj.js';

let goc, dangTai;
beforeEach(() => {
  goc = THREE.TextureLoader.prototype.load;
  dangTai = [];
  THREE.TextureLoader.prototype.load = function (url, onLoad, _onProgress, onError) { dangTai.push({ url, onLoad, onError }); };
});
afterEach(() => { THREE.TextureLoader.prototype.load = goc; });

function taoStage() {
  return {
    scene: new THREE.Scene(),
    renderer: { capabilities: { getMaxAnisotropy: () => 1 } },
    controls: { target: new THREE.Vector3(0, 0, 0) },
    camera: { position: new THREE.Vector3(0, 3000, 3000) },
  };
}
const PROVIDER = { url: 'https://anh.invalid/{z}/{y}/{x}', maxZoom: 18 };
const BB = [-3000, -1500, 3000, 1500];

test('Chỉ tải ảnh trong vùng nhìn và tính lại sau khi đổi hướng, kể cả 2D', () => {
  const stage = taoStage();
  const cam = new THREE.PerspectiveCamera(34, 16 / 9, 1, 30000);
  stage.camera = stage.persp = cam;
  cam.position.set(0, 500, 900);
  cam.lookAt(stage.controls.target);
  const im = createImagery(stage);
  const proj = makeEllipsoidProjection(20.98, 106.826);
  const full = planTiles(defaultLevels(BB), { x: 0, y: 0, d: cam.position.length() }, proj);
  im.show(PROVIDER, proj, BB);
  const total = im.stats.queued + im.stats.inflight;
  assert.ok(total > 0 && total < full.length, 'loại ô ngoài khung, vẫn có nền');
  while (dangTai.length) dangTai.shift().onLoad(texGia());
  assert.ok(im.tilesAt(13) && im.tilesAt(18));
  cam.position.set(0, 500, -900);
  cam.lookAt(stage.controls.target);
  im.update(true);
  assert.ok(im.stats.queued + im.stats.inflight > 0);
  im.clear();
  stage.camera = new THREE.OrthographicCamera(-500, 500, 300, -300, 1, 30000);
  stage.camera.position.set(0, 9000, 0);
  stage.camera.lookAt(stage.controls.target);
  im.show(PROVIDER, proj, BB);
  while (dangTai.length) dangTai.shift().onLoad(texGia());
  assert.ok(im.tilesAt(18) > 0, '2D dựa vào chiều rộng khung thay vì độ cao camera');
  im.dispose();
});

test('ô đang tải dở + clear() → không ném, không còn ô', () => {
  const im = createImagery(taoStage());
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  assert.ok(dangTai.length > 0, 'có ô đang tải');
  assert.doesNotThrow(() => im.clear());
  assert.equal(im.active, false);
  assert.equal(im.stats.tiles, 0);
});

test('4 ô đầu lỗi, chưa ô nào tải được → onError gọi đúng một lần; clear() trong onError không ném', () => {
  const im = createImagery(taoStage());
  let n = 0, loi = null;
  im.onError = () => { n++; try { im.clear(); } catch (e) { loi = e; } };
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  for (let k = 0; k < 6 && dangTai.length; k++) dangTai.shift().onError(new Error('mất mạng'));
  assert.equal(loi, null, String(loi?.stack));
  assert.equal(n, 1);
  assert.equal(im.active, false);
});

test('ô tải xong sau khi đã clear() → bị huỷ, không thêm vào cảnh', () => {
  const stage = taoStage();
  const im = createImagery(stage);
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  const o = dangTai[0];
  im.clear();
  let huy = false;
  o.onLoad({ dispose() { huy = true; } });
  assert.equal(huy, true);
  assert.equal(im.group.children.length, 0);
});

const texGia = () => ({ dispose() {} });

test('Bỏ đúng phần ảnh nền có ô con, khôi phục khi lùi xa và dùng lại ảnh đã tải', () => {
  const stage = taoStage(), im = createImagery(stage);
  stage.camera.position.set(0, 800, 0);
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  while (dangTai.length) dangTai.shift().onLoad(texGia());
  im.update(true);
  const tiles = im.group.children;
  const visible18 = () => tiles.filter(o => o.name.startsWith('Ảnh 18/') && o.visible).length;
  const n = visible18(), count = im.stats.requested;
  assert.ok(n > 0);
  assert.ok(tiles.some(o => o.name.startsWith('Ảnh 15/') && !o.visible));
  const partial = tiles.find(o => o.visible && o.geometry.drawRange.count < o.geometry.index.count);
  assert.ok(partial && partial.geometry.drawRange.count % 6 === 0);
  stage.camera.position.set(0, 8000, 0);
  im.update(true);
  assert.equal(visible18(), 0);
  assert.ok(tiles.filter(o => o.name.startsWith('Ảnh 15/')).every(o =>
    o.visible && o.geometry.drawRange.count === o.geometry.index.count));
  stage.camera.position.set(0, 800, 0);
  im.update(true);
  assert.equal(visible18(), n);
  assert.equal(im.stats.requested, count);
  im.dispose();
});

test('Giữ nền cũ nếu ô ảnh chi tiết chưa xong hoặc gặp lỗi', () => {
  const im = createImagery(taoStage());
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  while (dangTai.length && !dangTai[0].url.includes('/16/')) dangTai.shift().onLoad(texGia());
  im.update();
  const count = () => im.group.children.filter(o => o.name.startsWith('Ảnh 15/'))
    .reduce((n, o) => n + o.geometry.drawRange.count, 0);
  const initial = count();
  dangTai.shift().onError(new Error('404'));
  im.update();
  assert.equal(count(), initial);
  dangTai.shift().onLoad(texGia());
  im.update();
  assert.equal(count(), initial - 6);
  im.dispose();
});

test('mạng rớt GIỮA CHỪNG (đã có ô tải được): 8 ô lỗi liên tiếp → onError một lần', () => {
  const im = createImagery(taoStage());
  let n = 0;
  im.onError = () => { n++; };
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  dangTai.shift().onLoad(texGia());
  dangTai.shift().onLoad(texGia());
  for (let k = 0; k < 7; k++) dangTai.shift().onError(new Error('mất mạng'));
  assert.equal(n, 0, '7 lỗi liên tiếp: chưa báo');
  dangTai.shift().onError(new Error('mất mạng'));
  assert.equal(n, 1, 'lỗi thứ 8 liên tiếp: báo');
  for (let k = 0; k < 5 && dangTai.length; k++) dangTai.shift().onError(new Error('mất mạng'));
  assert.equal(n, 1, 'không báo lặp');
});

test('lỗi lẻ tẻ xen giữa các ô tải được (máy chủ ảnh thiếu vài ô) → không báo', () => {
  const im = createImagery(taoStage());
  let n = 0;
  im.onError = () => { n++; };
  im.show(PROVIDER, makeEllipsoidProjection(20.98, 106.826), BB);
  for (let v = 0; v < 4 && dangTai.length >= 8; v++) {
    dangTai.shift().onLoad(texGia());
    for (let k = 0; k < 7; k++) dangTai.shift().onError(new Error('404'));
  }
  assert.equal(n, 0);
});
