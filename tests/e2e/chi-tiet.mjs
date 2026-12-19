// Đo cận cảnh v53. Sau npm run build, chạy node tests/e2e/chi-tiet.mjs [nhãn] [thư mục dist].
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from '../../server/index.mjs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = fileURLToPath(new URL('../out/', import.meta.url));
const label = path.basename(process.argv[2] || 'vat-lieu');
await mkdir(out, { recursive: true });
const s = createServer({ distRoot: path.resolve(process.argv[3] || 'dist') });
await new Promise(r => s.listen(0, '127.0.0.1', r));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], report = {};
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') { errors.push(m.text().slice(0, 1200)); console.error(errors.at(-1)); }
  });
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await page.goto('http://127.0.0.1:' + s.address().port + '/?phan-he=tai-san&nen=so-do');
  await page.waitForFunction(() => window.xem?.firstBuildingFrame && window.xem.taiSan && window.xem.tiles.lo);
  const shots = [
    ['dau'], ['truc', -480, -565, 890, 65, -68], ['xuong', -609, -810, 520, 62, -49],
    ['mat-dung', -603, -843, 138, 65, -54], ['duong', -462, -544, 99, 67, -98],
    ['kenh', -480, -498, 160, 68, -84], ['chieu', -480, -498, 210, 67, -110, 16.5],
    ['ven-kenh', -480, -498, 180, 68, -87, 8.5], ['pho', -480, -498, 180, 68, -87, 19],
    ['bay-dem', -315, -559, 118, 78, -107, 19], ['bay-sang', -525, -482, 130, 77, -108, 8.5],
    ['ke', -483, -475, 44, 77, -81, 8.5], ['nut', -785.8, -333.5, 30, 76, 69, 8.5],
    ['dem', -609, -810, 380, 65, -39, 19],
  ];
  for (const [name, x, y, dist, pitch, azimuth, time] of shots) {
    if (name === 'truc') { await page.getByRole('button', { name: 'Tiện ích' }).click(); await page.getByRole('button', { name: 'Trình diễn 3D' }).click(); }
    if (name === 'xuong') await page.getByRole('button', { name: 'Nhà xưởng' }).click();
    if (name === 'kenh') await page.getByRole('button', { name: 'Ven kênh' }).click();
    if (name === 'ke') await page.getByRole('button', { name: 'Bờ kè', exact: true }).click();
    if (name === 'nut') await page.getByRole('button', { name: 'Nút giao', exact: true }).click();
    if (name === 'dem') await page.getByRole('button', { name: 'Nhà xưởng' }).click();
    if (name !== 'dau') {
      await page.evaluate(async args => {
        const { stage, cauNoi } = window.xem;
        if (args.time) cauNoi.lenh.datGio(args.time);
        await stage.flyTo({ ...args, ms: 50 });
      }, { x, y, dist, pitch, azimuth, time });
    }
    await page.waitForFunction(() => {
      const x = window.xem;
      return !x.stage._fly && Object.values(x.tiles).every(t => !t ||
        (t.root && t.loadProgress === 1 && !t.stats.queued && !t.stats.downloading && !t.stats.parsing));
    });
    const data = await page.evaluate(async () => {
      const frame = () => new Promise(r => requestAnimationFrame(r));
      for (let k = 0; k < 5; k++) await frame();
      const res = performance.getEntriesByType('resource').filter(e => e.name.startsWith(location.origin));
      const times = [];
      let t = await frame();
      for (let i = 0; i < 18; i++) { const next = await frame(); times.push(next - t); t = next; }
      const r = window.xem.stage.renderer.info;
      return { bytes: res.reduce((n, e) => n + e.encodedBodySize, 0), requests: res.length,
        calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures,
        frameMs: +times.sort((a, b) => a - b)[9].toFixed(1) };
    });
    assert.ok(data.calls && data.triangles, name);
    report[name] = data;
    console.log(name, JSON.stringify(data));
    await page.screenshot({ path: out + label + '-' + name + '.png' });
    if (name === 'truc' && process.env.ANH_CHO === '1') {
      await page.screenshot({ path: out + label + '-cho.jpg', quality: 80,
        style: '.db-show,.xm-credits{visibility:hidden!important}' });
    }
    assert.deepEqual(errors, []);
  }
  await writeFile(out + label + '.json', JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  s.close();
}
