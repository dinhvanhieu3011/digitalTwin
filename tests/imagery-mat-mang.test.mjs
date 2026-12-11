// imagery.js khi mất mạng: ô ảnh đang tải dở (mesh chưa có) mà gọi clear() (chuyển nền Sơ đồ) không được ném lỗi.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createImagery } from '../src/saban/imagery.js';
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
