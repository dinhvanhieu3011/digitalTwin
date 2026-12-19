// Chrome, khung 1280×720, nền Sơ đồ. Mỗi lượt lia dùng cùng 120 vị trí.
// node tests/e2e/di-chuyen.mjs [nhãn] [thư mục dist]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from '../../server/index.mjs';

const out = new URL('../out/', import.meta.url);
await mkdir(out, { recursive: true });
const server = createServer({ distRoot: path.resolve(process.argv[3] || 'dist') });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], report = {};
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)); });
  page.setDefaultTimeout(90000);
  await page.goto('http://127.0.0.1:' + server.address().port + '/?phan-he=tai-san&nen=so-do');
  await page.waitForFunction(() => window.xem?.firstBuildingFrame && window.xem?.tiles.lo?.root);
  await page.getByRole('button', { name: 'Tiện ích' }).click(); 
  await page.getByRole('button', { name: 'Trình diễn 3D' }).click();
  for (const [key, dist] of [['truc', 120], ['xuong', 70], ['kenh', 38]]) {
    await page.evaluate(k => window.xem.cauNoi.lenh.trinhDien(k), key);
    await page.waitForFunction(() => !window.xem.stage._fly && Object.values(window.xem.tiles).every(t =>
      !t || (t.root && t.loadProgress === 1 && !t.stats.queued && !t.stats.downloading && !t.stats.parsing)));
    report[key] = await page.evaluate(async span => {
      const { stage } = window.xem, shadow = stage.sun.shadow, old = shadow.updateMatrices;
      const next = () => new Promise(r => requestAnimationFrame(r));
      const { position } = stage.camera, { target } = stage.controls;
      const start = position.clone(), pivot = target.clone();
      let count = 0;
      shadow.updateMatrices = function (...args) { count++; return old.apply(this, args); };
      const frames = [], calls = [], triangles = [];
      let last = await next();
      // Chạy trước một lượt để nạp các ô dọc tuyến.
      for (let i = -60; i < 120; i++) {
        if (!i) count = 0;
        const x = span * Math.sin(2*Math.PI*(i+1)/(i<0 ? 60 : 120));
        target.x = pivot.x + x;
        position.x = start.x + x;
        const t = await next();
        if (i >= 0) {
          frames.push(t-last);
          calls.push(stage.renderer.info.render.calls);
          triangles.push(stage.renderer.info.render.triangles);
        }
        last = t;
      }
      shadow.updateMatrices = old;
      target.copy(pivot);
      position.copy(start);
      const mean = a => Math.round(a.reduce((s,x) => s+x,0)/a.length);
      frames.sort((a,b) => a-b);
      return { frames: frames.length, shadowPasses: count, calls: mean(calls), triangles: mean(triangles),
        p50: +frames[59].toFixed(1), p95: +frames[113].toFixed(1), over33ms: frames.filter(v => v>33.5).length };
    }, dist);
    assert.ok(report[key].calls > 0 && report[key].triangles > 0);
    console.log(key, JSON.stringify(report[key]));
  }
  assert.deepEqual(errors, []);
  await writeFile(new URL(path.basename(process.argv[2] || 'di-chuyen') + '.json', out), JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.close();
}
