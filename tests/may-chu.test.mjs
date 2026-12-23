// Máy chủ tĩnh chỉ đọc (server/index.mjs): dist, /3d/<du-an>/… theo hien-hanh.json, /mo-hinh/<băm>.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import nodeFs from 'node:fs';
import { createServer } from '../server/index.mjs';

const BAM = 'a'.repeat(64);
let goc, server, port;

/** Yêu cầu thô: đường dẫn gửi nguyên văn (fetch sẽ tự chuẩn hoá `..`). */
function goi(duongDan, { method = 'GET', p = port, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: p, path: duongDan, method, headers }, res => {
      const bufs = [];
      res.on('data', b => bufs.push(b));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(bufs).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

async function dung(dataRoot, distRoot) {
  const s = createServer({ dataRoot, distRoot, log: () => {} });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return s;
}

before(async () => {
  goc = await fs.mkdtemp(path.join(os.tmpdir(), 'twin may chu-')); // có dấu cách
  const data = path.join(goc, 'du lieu'), dist = path.join(goc, 'dist');
  const t = path.join(data, 'tiles', 'sk');
  await fs.mkdir(path.join(t, 'v17', 'lo'), { recursive: true });
  await fs.mkdir(path.join(t, 'v18', 'lo'), { recursive: true });
  await fs.writeFile(path.join(t, 'hien-hanh.json'), JSON.stringify({ rev: 18 }));
  await fs.writeFile(path.join(t, 'v17', 'meta.json'), JSON.stringify({ rev: 17 }));
  await fs.writeFile(path.join(t, 'v18', 'meta.json'), JSON.stringify({ rev: 18 }));
  await fs.writeFile(path.join(t, 'v18', 'lo', 'tileset.json'), '{"asset":{}}');
  await fs.writeFile(path.join(t, 'v18', 'lo', 't-0.glb'), Buffer.from('glTF-gia'));
  await fs.mkdir(path.join(data, 'tiles', 'chua-co'), { recursive: true });
  await fs.mkdir(path.join(data, 'tiles', 'lech'), { recursive: true });
  await fs.writeFile(path.join(data, 'tiles', 'lech', 'hien-hanh.json'), JSON.stringify({ rev: 99 }));
  await fs.mkdir(path.join(data, 'du-an', 'sk'), { recursive: true });
  await fs.writeFile(path.join(data, 'du-an', 'sk', 'lo.json'), '{"BI-MAT":1}');
  await fs.mkdir(path.join(data, 'mo-hinh'), { recursive: true });
  await fs.writeFile(path.join(data, 'mo-hinh', `${BAM}.glb`), Buffer.from('glTF-mo-hinh'));
  await fs.writeFile(path.join(data, 'mo-hinh', 'thu-vien.json'), '{"BI-MAT":1}');
  await fs.mkdir(path.join(dist, 'assets'), { recursive: true });
  await fs.writeFile(path.join(dist, 'index.html'), '<!doctype html><title>twin</title>');
  await fs.writeFile(path.join(dist, 'assets', 'a.js'), 'export{}');
  await fs.writeFile(path.join(dist, 'assets', 'f.woff2'), Buffer.from('wOF2'));
  server = await dung(data, dist);
  port = server.address().port;
});

after(async () => {
  await new Promise(r => server.close(r));
  await fs.rm(goc, { recursive: true, force: true });
});

test('GET /3d/<du-an>/meta.json đọc đúng bản trong hien-hanh.json', async () => {
  const r = await goi('/3d/sk/meta.json');
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.body), { rev: 18 });
  assert.match(r.headers['content-type'], /application\/json/);
  assert.equal(r.headers['cache-control'], 'no-cache');
});

test('đổi hien-hanh.json → meta.json kế tiếp theo bản mới, không cần khởi động lại', async () => {
  const f = path.join(goc, 'du lieu', 'tiles', 'sk', 'hien-hanh.json');
  await fs.writeFile(f, JSON.stringify({ rev: 17 }));
  try {
    assert.deepEqual(JSON.parse((await goi('/3d/sk/meta.json')).body), { rev: 17 });
    assert.equal((await goi('/3d/sk/lo/tileset.json')).status, 404, 'v17 không có lo/tileset.json');
  } finally {
    await fs.writeFile(f, JSON.stringify({ rev: 18 }));
    await goi('/3d/sk/meta.json');
  }
});

test('file tile: tileset.json và .glb đúng Content-Type; glb được cache lâu', async () => {
  const ts = await goi('/3d/sk/lo/tileset.json');
  assert.equal(ts.status, 200);
  assert.match(ts.headers['content-type'], /application\/json/);
  const glb = await goi('/3d/sk/lo/t-0.glb');
  assert.equal(glb.status, 200);
  assert.equal(glb.headers['content-type'], 'model/gltf-binary');
  assert.equal(glb.body, 'glTF-gia');
});

test('GLB tile không cache vĩnh viễn (URL không chứa số bản): no-cache + ETag, If-None-Match → 304', async () => {
  const a = await goi('/3d/sk/lo/t-0.glb');
  assert.equal(a.headers['cache-control'], 'no-cache');
  assert.ok(a.headers.etag, 'có ETag');
  const b = await goi('/3d/sk/lo/t-0.glb', { headers: { 'If-None-Match': a.headers.etag } });
  assert.equal(b.status, 304);
  assert.equal(b.body, '');
  // dựng bản mới: cùng tên file, nội dung khác → ETag khác, trả 200 nội dung mới
  const f = path.join(goc, 'du lieu', 'tiles', 'sk', 'v18', 'lo', 't-0.glb');
  await fs.writeFile(f, Buffer.from('glTF-ban-moi'));
  try {
    const c = await goi('/3d/sk/lo/t-0.glb', { headers: { 'If-None-Match': a.headers.etag } });
    assert.equal(c.status, 200);
    assert.equal(c.body, 'glTF-ban-moi');
    assert.notEqual(c.headers.etag, a.headers.etag);
  } finally { await fs.writeFile(f, Buffer.from('glTF-gia')); }
  // file tên theo nội dung vẫn cache lâu
  assert.match((await goi(`/mo-hinh/${BAM}.glb`)).headers['cache-control'], /immutable/);
});

test('trình duyệt huỷ tải giữa chừng → luồng đọc file được đóng (không rò handle)', async () => {
  const f = path.join(goc, 'du lieu', 'tiles', 'sk', 'v18', 'lo', 'to.glb');
  await fs.writeFile(f, Buffer.alloc(8 * 1024 * 1024, 1));
  const luong = [];
  const that = nodeFs.createReadStream;
  nodeFs.createReadStream = (...a) => { const s = that(...a); luong.push(s); return s; };
  try {
    await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: '/3d/sk/lo/to.glb' }, res => {
        res.once('data', () => { req.destroy(); resolve(); });
      });
      req.on('error', e => (e.code === 'ECONNRESET' ? resolve() : reject(e)));
      req.end();
    });
    assert.equal(luong.length, 1);
    const han = Date.now() + 3000;
    while (!luong[0].destroyed && Date.now() < han) await new Promise(r => setTimeout(r, 20));
    assert.equal(luong[0].destroyed, true, 'ReadStream phải bị huỷ khi kết nối đóng');
  } finally {
    nodeFs.createReadStream = that;
    await fs.rm(f, { force: true });
  }
});

test('hien-hanh.json không có → 404 JSON {loi:"chua-dung-tile"}', async () => {
  for (const d of ['chua-co', 'khong-ton-tai']) {
    const r = await goi(`/3d/${d}/meta.json`);
    assert.equal(r.status, 404);
    assert.deepEqual(JSON.parse(r.body), { loi: 'chua-dung-tile' });
  }
});

test('hien-hanh trỏ tới v<N> không tồn tại → 404 JSON {loi:"thieu-ban-tile"}', async () => {
  const r = await goi('/3d/lech/meta.json');
  assert.equal(r.status, 404);
  assert.deepEqual(JSON.parse(r.body), { loi: 'thieu-ban-tile' });
});

test('đường dẫn độc không ra khỏi thư mục bản tile', async () => {
  const doc = [
    '/3d/sk/../../du-an/sk/lo.json',
    '/3d/sk/%2e%2e/%2e%2e/du-an/sk/lo.json',
    '/3d/sk/..%2f..%2fdu-an/sk/lo.json',
    '/3d/sk/..%5c..%5cdu-an%5csk%5clo.json',
    '/3d/sk/lo/..%5C..%5C..%5C..%5Cdu-an/sk/lo.json',
    '/3d/sk/%00/meta.json',
    '/3d/sk//meta.json',
    '/3d/sk/nhap-17/meta.json',
    '/3d/sk/v17/../v18/../../../du-an/sk/lo.json',
    '/3d/sk/v0/meta.json',
    '/3d/sk/hien-hanh.json',
    '/3d/../du-an/sk/lo.json',
    '/assets/../../du%20lieu/du-an/sk/lo.json',
    '/assets/%2e%2e/%2e%2e/du%20lieu/du-an/sk/lo.json',
    '/mo-hinh/../du-an/sk/lo.json',
  ];
  for (const d of doc) {
    const r = await goi(d);
    assert.ok(r.status === 400 || r.status === 404, `${d} → ${r.status}`);
    assert.ok(!r.body.includes('BI-MAT'), `${d} lộ nội dung`);
    assert.ok(!r.body.includes('"rev":17'), `${d} lộ bản khác`);
  }
});

test('mã dự án sai dạng → 404', async () => {
  for (const d of ['/3d/SK!/meta.json', '/3d/k/meta.json', '/3d/-sk/meta.json', '/3d/', '/3d']) {
    assert.equal((await goi(d)).status, 404, d);
  }
});

test('POST, PUT, DELETE → 405 với Allow: GET, HEAD', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    for (const d of ['/', '/3d/sk/meta.json', `/mo-hinh/${BAM}.glb`]) {
      const r = await goi(d, { method });
      assert.equal(r.status, 405, `${method} ${d}`);
      assert.equal(r.headers.allow, 'GET, HEAD');
    }
  }
});

test('/mo-hinh chỉ nhận tên băm 64 hex .glb/.png', async () => {
  const ok = await goi(`/mo-hinh/${BAM}.glb`);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers['content-type'], 'model/gltf-binary');
  assert.equal(ok.body, 'glTF-mo-hinh');
  for (const d of ['/mo-hinh/thu-vien.json', `/mo-hinh/${BAM}.json`, `/mo-hinh/${'A'.repeat(64)}.glb`, `/mo-hinh/${BAM.slice(1)}.glb`, `/mo-hinh/${'b'.repeat(64)}.glb`, `/mo-hinh/x/${BAM}.glb`]) {
    const r = await goi(d);
    assert.equal(r.status, 404, d);
    assert.ok(!r.body.includes('BI-MAT'));
  }
});

test('/ trả index.html; /assets/a.js đúng Content-Type; file không có → 404', async () => {
  for (const d of ['/', '/index.html', '/?phan-he=dat-dai']) {
    const r = await goi(d);
    assert.equal(r.status, 200, d);
    assert.match(r.headers['content-type'], /text\/html/);
    assert.equal(r.headers['cache-control'], 'no-cache');
    assert.match(r.body, /<title>twin/);
  }
  const js = await goi('/assets/a.js');
  assert.equal(js.status, 200);
  assert.match(js.headers['content-type'], /javascript/);
  assert.match(js.headers['cache-control'], /immutable/);
  assert.equal((await goi('/assets/f.woff2')).headers['content-type'], 'font/woff2');
  for (const d of ['/assets/khong-co.js', '/khong-co.html', '/assets/', '/assets']) assert.equal((await goi(d)).status, 404, d);
});

test('HEAD trả header, không body', async () => {
  const r = await goi('/3d/sk/lo/t-0.glb', { method: 'HEAD' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-length'], '8');
  assert.equal(r.body, '');
});

test('thư mục dữ liệu có dấu cách trong đường dẫn vẫn phục vụ được', async () => {
  assert.match(goc, / /);
  assert.equal((await goi('/3d/sk/meta.json')).status, 200);
});

test('chưa build (không có dist/index.html) → 404 có lời nhắc, không ném lỗi', async () => {
  const trong = await fs.mkdtemp(path.join(os.tmpdir(), 'twin-trong-'));
  const s = await dung(path.join(goc, 'du lieu'), trong);
  try {
    const r = await goi('/', { p: s.address().port });
    assert.equal(r.status, 404);
    assert.match(r.body, /npm run build/);
  } finally {
    await new Promise(r => s.close(r));
    await fs.rm(trong, { recursive: true, force: true });
  }
});

test('máy chủ công khai chỉ dùng built-in của Node và các tệp trong server/ (máy chủ thật không có src/ và node_modules)', async () => {
  const goc = path.resolve('server'), daXem = new Set(), hang = [path.join(goc, 'index.mjs')];
  for (let f; (f = hang.pop());) {
    if (daXem.has(f)) continue;
    daXem.add(f);
    const ma = await fs.readFile(f, 'utf8');
    for (const [, ten] of ma.matchAll(/(?:^|\n)\s*(?:import|export)[^;'"]*?from\s*'([^']+)'/g)) {
      if (ten.startsWith('node:')) continue;
      assert.ok(ten.startsWith('.'), `${path.basename(f)} dùng thư viện ${ten}`);
      const d = path.resolve(path.dirname(f), ten);
      assert.ok(d.startsWith(goc + path.sep), `${path.basename(f)} dùng tệp ngoài server/: ${ten}`);
      hang.push(d);
    }
  }
  assert.ok([...daXem].some(f => f.endsWith('phuc-vu.mjs')));
});
