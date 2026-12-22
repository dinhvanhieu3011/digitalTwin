// Chạy sau npm run build. Cùng cỡ màn, không gọi Esri, cache trình duyệt trống.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { createServer } from '../../server/index.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const out = fileURLToPath(new URL('../out/', import.meta.url));
await mkdir(out, { recursive: true });
const server = createServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const label = process.argv[2] || 'view';
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  page.on('console', m => {
    if (m.type() === 'error') { errors.push(m.text()); console.error(m.text().slice(0, 350)); }
  });
  page.on('response', r => { if (!r.ok() && r.status() !== 304) console.warn(r.status(), r.url()); });
  page.setDefaultTimeout(150000);
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(3000);
    function sample() {
      const x = window.xem;
      if (x?.tiles?.['tat-ca'] && x.soKhung) {
        let found = false;
        x.tiles['tat-ca'].group.traverseVisible(o => { if (!found && o.isMesh && x.laNha(o)) found = true; });
        if (found) { window.firstHouse = performance.now(); return; }
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/?phan-he=tai-san&nen=so-do');
  async function idle() {
    await page.waitForFunction(() => {
      const x = window.xem;
      return window.firstHouse && x?.tiles.lo && x?.taiSan && Object.values(x.tiles).every(t =>
        !t || (t.root && t.loadProgress === 1 && !t.stats.queued && !t.stats.downloading && !t.stats.parsing));
    });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  }
  async function measure(name) {
    await idle();
    const data = await page.evaluate(() => {
      const x = window.xem, s = x.stage;
      const resources = performance.getEntriesByType('resource').filter(e => e.name.startsWith(location.origin));
      const sizes = {};
      for (const r of resources) {
        const k = new URL(r.name).pathname.split('/');
        const key = k[1] === '3d' ? k[3] : k[1];
        sizes[key] = (sizes[key] || 0) + r.encodedBodySize;
      }
      return { firstHouse: Math.round(window.firstHouse), idle: Math.round(performance.now()),
        bytes: resources.reduce((n, r) => n + r.encodedBodySize, 0), requests: resources.length, sizes,
        target: s.controls.target.toArray(), distance: Math.round(s.camera.position.distanceTo(s.controls.target)),
        draw: s.renderer.info.render, memory: s.renderer.info.memory };
    });
    console.log(name, JSON.stringify(data));
    await page.screenshot({ path: out + label + '-' + name + '.png' });
  }
  await measure('home');
  const ready = await page.evaluate(() => {
    const r = performance.getEntriesByType('resource');
    return { fast: window.xem.canhNhanh, packed: r.filter(t => t.name.endsWith('.tiles') && t.decodedBodySize > 0).length,
      images: r.filter(t => /cong-trinh\/anh-.*\.(png|jpg)$/.test(t.name)).length };
  });
  if (ready.fast) {
    assert.ok(ready.packed > 0, 'Các gói toàn cảnh được tải');
    assert.equal(ready.images, 0, 'Không tải texture công trình ở toàn cảnh');
  }
  await page.evaluate(() => window.xem.stage.flyTo({ x: -1640, y: -745, dist: 390, pitch: 59, ms: 200 }));
  await measure('near');
  await page.evaluate(() => {
    window.xem.cauNoi.lenh.batLop('nhan', false);
    return window.xem.stage.flyTo({ x: -609, y: -810, dist: 540, pitch: 61, ms: 300 });
  });
  await measure('factory');
  if (ready.fast) {
    assert.ok(await page.evaluate(() => performance.getEntriesByType('resource')
      .some(t => /cong-trinh\/anh-.*\.(png|jpg)$/.test(t.name))), 'Đến gần nhà xưởng mới tải ảnh vật liệu');
  }
  const back = await page.evaluate(() => window.xem.stage.camera.position.toArray());
  await page.getByRole('button', { name: 'Tiện ích' }).click(); 
  await page.getByRole('button', { name: 'Trình diễn 3D' }).click();
  await page.waitForFunction(() => window.xem.cauNoi.get().trinhDien === 'truc' && !window.xem.stage._fly);
  await measure('tour');
  await page.getByRole('button', { name: 'Nhà xưởng' }).click();
  await page.waitForFunction(() => window.xem.cauNoi.get().trinhDien === 'xuong' && !window.xem.stage._fly);
  await measure('tour-factory');
  await page.locator('.db-show__sun').click();
  await page.locator('.db-show__sun').click();
  await measure('night');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.xem.cauNoi.get().trinhDien);
  const restored = await page.evaluate(() => window.xem.stage.camera.position.toArray());
  assert.ok(restored.every((v, i) => Math.abs(v - back[i]) < 0.1), 'Trả lại góc nhìn khi thoát');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForSelector('.db-kp__anh');
  await page.evaluate(() => { window.xem.cauNoi.lenh.batLop('nhan', true); window.xem.home(); });
  await idle();
  await page.screenshot({ path: out + label + '-desktop.png' });
  const overflow = await page.locator('.db-top').evaluate(el => el.scrollWidth - el.clientWidth);
  assert.ok(overflow < 2, 'Thanh trên vừa màn 1440');
  await page.locator('.db-kp__anh').click();
  await page.waitForFunction(() => window.xem.cauNoi.get().trinhDien === 'truc' && !window.xem.stage._fly);
  for (const [name, id] of [['Ven kênh', 'kenh'], ['Bờ kè', 'ke'], ['Nút giao', 'nut'], ['Xử lý nước', 'nuoc'], ['Toàn cảnh', 'toan-canh']]) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForFunction(k => window.xem.cauNoi.get().trinhDien === k && !window.xem.stage._fly, id);
    if (id === 'kenh') {
      const fly = page.getByRole('button', { name: 'Bay dọc kênh' });
      await fly.click();
      await page.waitForFunction(() => window.xem.stage._fly?.luot);
      await page.getByRole('button', { name: 'Dừng bay' }).click();
      await page.waitForFunction(() => !window.xem.cauNoi.get().bayDocKenh && !window.xem.stage._fly);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await fly.click();
      await page.waitForFunction(() => !window.xem.stage._fly && Math.abs(window.xem.stage.controls.target.x + 315) < .1);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await fly.click(); // Đổi góc giữa chuyến bay không được khởi động lại chặng sau.
    }
    assert.equal(await page.evaluate(() => window.xem.cauNoi.get().bayDocKenh), id === 'kenh');
  }
  await page.locator('.db-show__back').click();
  if (await page.evaluate(() => window.xem.rev === 53)) {
    await page.locator('.db-kp__muc').filter({ hasText: 'HT-01' }).click();
    await page.waitForFunction(() => window.xem.cauNoi.get().doiTuongChon?.khoa === 'lo:HT-01');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
