// Trang mẫu dùng lớp (/vi-du/lop.html): bật, tắt, mức nhìn xa / gần, tra đối tượng, bay tới, bấm chọn — chỉ qua src/lop/. Chạy sau node build.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const server = createServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } }), loi = [], yeuCau = [];
  page.on('pageerror', e => loi.push(e.message));
  page.on('console', m => { if (m.type() === 'error') loi.push(m.text()); });
  page.on('request', r => yeuCau.push(new URL(r.url()).pathname));
  await page.goto(`${base}/vi-du/lop.html`);
  await page.waitForFunction(() => window.kho, null, { timeout: 60_000 });
  const nghi = () => page.waitForFunction(() => Object.values(window.kho.tiles).every(t => t.root && t.loadProgress >= 1 && !t.stats.downloading && !t.stats.parsing), null, { timeout: 120_000 });
  const dem = ten => page.evaluate(ten => { let net = 0, ong = 0; window.kho.tiles[ten]?.group.traverseVisible(o => { if (o.userData.netXa) net++; else if (o.isMesh) ong++; }); return { net, ong }; }, ten);

  await nghi();
  assert.equal(await page.locator('#lop input').count(), 13, 'danh mục có đủ lớp');
  assert.deepEqual(await dem('ngam-cap-nuoc'), { net: 1, ong: 0 }, 'từ xa: đường tim');
  assert.ok(yeuCau.filter(u => u.includes('/v')).every(u => /\/3d\/songkhoai\/v\d+\//.test(u) || u.startsWith('/vi-du')), 'mọi tệp dữ liệu có số bản trong địa chỉ');

  await page.check('input[name="thoat-mua"]');
  await page.waitForFunction(() => document.querySelectorAll('#doi-tuong button').length === 12, null, { timeout: 30_000 });
  assert.match(await page.textContent('#ten'), /^Thoát nước mưa: 1\.822 đối tượng$/);
  await page.click('#doi-tuong button');
  await page.waitForTimeout(500);
  await nghi();
  const gan = await dem('ngam-thoat-mua');
  assert.ok(gan.net === 0 && gan.ong > 0, `lại gần: ống thật (${JSON.stringify(gan)})`);

  const vat = await page.evaluate(() => { const r = document.getElementById('canh').getBoundingClientRect(); for (let y = 0.1; y < 0.95; y += 0.01) for (let x = 0.05; x < 0.95; x += 0.01) { const v = window.kho.chonTai(x * 2 - 1, 1 - y * 2); if (v?.lop === 'thoat-mua' && v.hang.loai === 'cong') return { x: r.left + x * r.width, y: r.top + y * r.height, ten: v.hang.ten_loai }; } return null; });
  assert.ok(vat, 'lại gần thì bấm trúng được cống');
  await page.mouse.click(vat.x, vat.y);
  await page.waitForFunction(t => document.getElementById('ten').textContent === `Thoát nước mưa: ${t}`, vat.ten, { timeout: 10_000 });
  assert.ok(await page.evaluate(() => window.kho._toSang.phu.length) >= 2, 'vật đang chọn được tô sáng');

  await page.uncheck('input[name="thoat-mua"]');
  assert.equal(await page.evaluate(() => window.kho.dangBat('thoat-mua')), false);
  const van = await page.evaluate(async () => { const r = await window.kho.tim('cap-nuoc', { loc: { loai: 'van' }, toiDa: 1 }); return { tong: r.tong, chiTiet: !!(await window.kho.xem('cap-nuoc', r.doiTuong[0].khoa)).chiTiet }; });
  assert.deepEqual(van, { tong: 115, chiTiet: true });
  await assert.rejects(page.evaluate(() => window.kho.bat('khong-co')), /không có lớp/);
  assert.deepEqual(loi, []);
  console.log('Đạt kiểm tra trang mẫu: danh mục, bật / tắt, xa / gần, tra đối tượng, bay tới, bấm chọn.');
} finally {
  await browser?.close();
  server.close();
}
