// build.mjs: nhiều file (index.html + assets/ có băm), font Inter gói kèm, không gọi CDN.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';

let out, html, tep;

before(async () => {
  out = await fs.mkdtemp(path.join(os.tmpdir(), 'twin-build-'));
  await build({ out });
  html = await fs.readFile(path.join(out, 'index.html'), 'utf8');
  tep = await fs.readdir(path.join(out, 'assets'));
});
after(() => fs.rm(out, { recursive: true, force: true }));

test('build ra index.html trỏ tới file có thật trong assets/', () => {
  const tro = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]).filter(u => !/^(https?:|data:|#)/.test(u));
  assert.ok(tro.some(u => /^\/assets\/[^/]+\.js$/.test(u)), 'có thẻ script trỏ vào assets/');
  assert.ok(tro.some(u => /^\/assets\/[^/]+\.css$/.test(u)), 'có thẻ link css trỏ vào assets/');
  for (const u of tro) assert.ok(existsSync(path.join(out, u)), `thiếu ${u}`);
  assert.match(html, /<script type="module" src="\/assets\/[^"]+\.js"><\/script>/);
});

test('không còn chỗ giữ <!--ASSETS-->', () => {
  assert.ok(!html.includes('<!--ASSETS-->'));
  assert.ok(!html.includes('<!--STYLES-->') && !html.includes('<!--SCRIPT-->'));
});

test('không gọi Google Fonts hay CDN', async () => {
  const cam = ['fonts.googleapis', 'fonts.gstatic', 'cdnjs.', 'jsdelivr', 'unpkg.com'];
  for (const f of ['index.html', ...tep.filter(t => /\.(js|css)$/.test(t)).map(t => `assets/${t}`)]) {
    const s = await fs.readFile(path.join(out, f), 'utf8');
    for (const c of cam) assert.ok(!s.includes(c), `${f} chứa ${c}`);
  }
});

test('font Inter là file .woff2 trong assets/, có bộ chữ tiếng Việt', async () => {
  const woff = tep.filter(t => t.endsWith('.woff2'));
  assert.ok(woff.some(t => /inter-vietnamese/.test(t)), 'thiếu inter-vietnamese*.woff2');
  assert.ok(woff.some(t => /inter-latin-wght/.test(t)), 'thiếu inter-latin*.woff2');
  const css = (await Promise.all(tep.filter(t => t.endsWith('.css')).map(t => fs.readFile(path.join(out, 'assets', t), 'utf8')))).join('\n');
  assert.match(css, /Inter Variable/);
  for (const m of css.matchAll(/url\(([^)]+\.woff2)\)/g)) {
    const u = m[1].replace(/["']/g, '');
    assert.ok(existsSync(path.join(out, 'assets', path.basename(u))), `css trỏ tới font không có: ${u}`);
  }
});

test('có ít nhất một chunk JS tách ngoài điểm vào (hai màn nạp động)', async () => {
  const chunk = tep.filter(t => /^c-.*\.js$/.test(t));
  assert.ok(chunk.length >= 2, `chỉ có ${chunk.length} chunk`);
  const main = tep.find(t => /^main-.*\.js$/.test(t));
  const s = await fs.readFile(path.join(out, 'assets', main), 'utf8');
  assert.ok(!s.includes('Lô trống sẵn sàng cho thuê'), 'màn Đất đai không nằm trong file điểm vào');
});

test('trang không còn thanh Sa bàn, thẻ lô cũ, nút chế độ', () => {
  for (const id of ['btn-dashboard', 'card', 'ten-du-an', 'btn-home', 'gio']) assert.ok(!html.includes(`id="${id}"`), id);
  for (const id of ['stage', 'dashboard', 'toast', 'status', 'line']) assert.ok(html.includes(`id="${id}"`), id);
});

test('tiêu đề trang và ngôn ngữ', () => {
  assert.match(html, /<html lang="vi">/);
  assert.match(html, /<title>KCN Amata Sông Khoai — Digital Twin<\/title>/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
});

test('build lại vào thư mục cũ: dọn file cũ, không để sót', async () => {
  await fs.writeFile(path.join(out, 'assets', 'rac-cu.js'), '//');
  const r = await build({ out });
  assert.ok(!existsSync(path.join(out, 'assets', 'rac-cu.js')));
  assert.ok(r.files.includes('index.html') && r.files.some(f => f.startsWith('assets/')));
});

test('trang quản lý đóng gói riêng: trang công khai không chứa nó, nó không gọi ra ngoài', async t => {
  const ra = await fs.mkdtemp(path.join(os.tmpdir(), 'twin-build-qt-'));
  t.after(() => fs.rm(ra, { recursive: true, force: true }));
  const { files } = await build({ out: ra, trang: 'quan-tri' }), trangChu = await fs.readFile(path.join(ra, 'index.html'), 'utf8');
  assert.match(trangChu, /<title>Máy chủ 3D<\/title>[\s\S]*<script type="module" src="assets\/[^"]+\.js">/, 'địa chỉ tương đối để chạy được dưới đường dẫn con');
  const chu = (await Promise.all(files.filter(f => /\.(js|css)$/.test(f)).map(f => fs.readFile(path.join(ra, f), 'utf8')))).join('\n');
  assert.ok(chu.includes('/api/dang-nhap'));
  for (const c of ['fonts.googleapis', 'jsdelivr', 'unpkg.com', 'cdnjs.']) assert.ok(!chu.includes(c), c);
  for (const f of tep.filter(f => f.endsWith('.js'))) assert.ok(!(await fs.readFile(path.join(out, 'assets', f), 'utf8')).includes('/api/dang-nhap'), `${f} của trang công khai chứa mã trang quản lý`);
});
