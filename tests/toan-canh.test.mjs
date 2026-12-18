import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { brotliCompressSync } from 'node:zlib';
import * as THREE from 'three';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { dongGoi, taoMucGiua, tachAnh, chuanBiCanh } from '../server/tiles/toan-canh.mjs';
import { moGoi, khoGoi } from '../src/xem/goi.js';
import { tanGan } from '../src/scene/be-mat.js';
import { createServer } from '../server/index.mjs';

test('Gói: một lần tải, huỷ một ô không làm mất ô khác; gói lỗi quay về GLB', async () => {
  const files = [['a.glb', Buffer.from([0, 1])], ['b.glb', Buffer.from([3, 2, 1])]];
  const data = dongGoi(files);
  const broken = Uint8Array.from(data.subarray(0, -1)).buffer;
  assert.throws(() => moGoi(broken));
  let count = 0;
  const store = khoGoi({ lo: 'a', 'cong-trinh': 'b', err: 'x' }, async url => {
    count++;
    return new Response(url === 'x' ? broken : data);
  });
  const abort = new AbortController();
  const a = store.lay('/3d/x/lo/a.glb', abort.signal);
  const b = store.lay('/3d/x/lo/b.glb');
  abort.abort();
  await assert.rejects(a, { name: 'AbortError' });
  assert.deepEqual(Array.from(await b), [3, 2, 1]);
  assert.equal(count, 1);
  assert.deepEqual(Array.from(await store.lay('/assets/a.glb')), [0, 1]);
  assert.equal(await store.lay('/3d/x/err/a.glb'), null);
  assert.equal(await store.lay('/3d/x/lo/c.glb'), null);
  assert.equal(await store.lay('/3d/x/ngam/a.glb'), null);
});

test('Hồ sơ tải nhanh là tuỳ chọn khi thiếu bộ tile', async () => {
  assert.equal(await chuanBiCanh('tests/fixtures/khong-co', 'dist/assets'), null);
});

test('Gzip: nén đúng nội dung, HEAD và 304 theo biến thể, tôn trọng gzip;q=0', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'canh-'));
  const s = createServer({ distRoot: root });
  t.after(async () => {
    s.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  const text = 'khung cảnh '.repeat(4000);
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets', 'a.json'), text);
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + s.address().port + '/assets/a.json';
  const get = (enc, method = 'GET', headers = {}) => fetch(url, { method, headers: { 'accept-encoding': enc, ...headers } });
  const a = await get('br, gzip');
  assert.equal(a.headers.get('content-encoding'), 'gzip');
  assert.equal(a.headers.get('vary'), 'Accept-Encoding');
  assert.equal(await a.text(), text);
  const etag = a.headers.get('etag');
  const head = await get('gzip', 'HEAD');
  assert.equal(head.headers.get('etag'), etag);
  assert.equal(await head.text(), '');
  assert.equal((await get('gzip', 'GET', { 'if-none-match': etag })).status, 304);
  const raw = await get('*, gzip;q=0', 'GET', { 'if-none-match': etag });
  assert.equal(raw.status, 200);
  assert.notEqual(raw.headers.get('etag'), etag);
  assert.equal(raw.headers.get('content-encoding'), null);
  assert.equal(await raw.text(), text);
});

test('Brotli: giữ MIME, kích thước nén, ETag riêng và ưu tiên trình duyệt', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'nen-'));
  const s = createServer({ distRoot: root, dataRoot: root });
  t.after(async () => { s.close(); await fs.rm(root, { recursive: true, force: true }); });
  const src = JSON.stringify({ text: 'kênh nước '.repeat(18000) });
  const br = brotliCompressSync(src);
  const dir = path.join(root, 'assets');
  await fs.mkdir(dir);
  await fs.writeFile(path.join(dir, 'test.json'), src);
  await fs.writeFile(path.join(dir, 'test.json.br'), br);
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + s.address().port + '/assets/test.json';
  const get = (enc, method = 'GET', headers = {}) => fetch(url, { method, headers: { 'accept-encoding': enc, ...headers } });
  const a = await get('gzip, br');
  const etag = a.headers.get('etag');
  assert.equal(a.headers.get('content-encoding'), 'br');
  assert.equal(a.headers.get('vary'), 'Accept-Encoding');
  assert.equal(a.headers.get('content-length'), String(br.length));
  assert.match(a.headers.get('content-type'), /application\/json/);
  assert.equal(await a.text(), src);
  assert.equal((await get('br', 'HEAD')).headers.get('etag'), etag);
  assert.equal((await get('br', 'GET', { 'if-none-match': etag })).status, 304);
  for (const enc of ['br;q=0, *', 'br;q=0.5, gzip']) {
    const b = await get(enc);
    assert.equal(b.headers.get('content-encoding'), 'gzip');
    assert.notEqual(b.headers.get('etag'), etag);
    assert.equal(await b.text(), src);
  }
  await fs.unlink(path.join(dir, 'test.json.br'));
  assert.equal((await get('br,gzip', 'HEAD')).headers.get('content-encoding'), 'gzip');
});

test('Tán gần: khớp chính xác hộp tán IFC và không sửa mô hình xa', () => {
  const old = new THREE.IcosahedronGeometry(1, 1).scale(2, 4, 3).translate(1, 5, 6);
  const near = tanGan(old);
  near.computeBoundingBox();
  assert.ok((near.index?.count ?? near.attributes.position.count) > old.attributes.position.count);
  assert.ok(near.boundingBox.min.distanceTo(old.boundingBox.min) < 0.001);
  assert.ok(near.boundingBox.max.distanceTo(old.boundingBox.max) < 0.001);
  assert.ok(near.attributes.color && !old.attributes.color);
});

const file = 'data/tiles/songkhoai/v53/cong-trinh/t-0-0-0-1-1.glb';
test('GLB v53: giữ hình học chi tiết, ảnh gốc và ID chọn ở cả hai mức', { skip: !existsSync(file) }, async () => {
  const orig = await fs.readFile(file);
  const images = [];
  const full = await tachAnh(orig, async buf => { images.push(buf); return 'img' + images.length; });
  const json = b => JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const bin = b => b.subarray(28 + b.readUInt32LE(12));
  const slice = (b, v) => bin(b).subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const a = json(orig), b = json(full);
  assert.equal(b.images.length, images.length);
  assert.ok(images.length > 0 && full.length < orig.length);
  for (const [i, img] of a.images.entries()) assert.deepEqual(slice(orig, a.bufferViews[img.bufferView]), images[i]);
  for (const [i, view] of b.bufferViews.entries()) {
    const src = a.bufferViews[i + images.length];
    assert.deepEqual(slice(orig, src.extensions?.EXT_meshopt_compression ?? src),
      slice(full, view.extensions?.EXT_meshopt_compression ?? view));
  }
  const mid = await taoMucGiua(orig);
  assert.ok(mid.length < full.length);
  const io = await getIO();
  const doc = await io.readBinary(mid);
  assert.equal(doc.getRoot().listTextures().length, 0);
  const table = doc.getRoot().getExtension('EXT_structural_metadata').listPropertyTables()[0];
  const key = a.extensions.EXT_structural_metadata.propertyTables[0].properties.ma_cho_dat;
  assert.deepEqual(Buffer.from(table.getProperty('ma_cho_dat').getValues()), slice(orig, a.bufferViews[key.values]));
  for (const m of doc.getRoot().listMeshes()) {
    assert.ok(m.listPrimitives()[0].getAttribute('_FEATURE_ID_0'));
  }
});
