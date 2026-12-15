// Chụp 6 lô đã lấp (spec 7.11) bằng GPU thật: nghiêng (pitch 50) và nhìn xuống → tests/out/lap-lo-<mã>-nghieng.png / -xuong.png.
// Chạy từ gốc dự án: node scripts/lap-lo/chup.mjs [--tien-to lap-lo] [mã lô …]. Máy chủ tạm cổng 0; cần dist/ và data/. Chỉ đọc.
// --tien-to: tiền tố tệp ra (mặc định "lap-lo"; sửa mô hình 2026-12-15 dùng "sua-mh").
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
import { createStore } from '../../server/store.mjs';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';
import { lotToLocal } from '../../src/saban/lots.js';

const args = process.argv.slice(2);
const iTien = args.indexOf('--tien-to');
const TIEN_TO = iTien >= 0 ? args.splice(iTien, 2)[1] : 'lap-lo';
const MA = args.length ? args : ['CN-XL-01', 'CN-XL-03', 'CN-L-03', 'CN-S-11', 'HT-03', 'CC-02'];
const canh = await createStore('data').readCanh('songkhoai');
const proj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
const viTri = MA.map(ma => {
  const lo = canh.lo.find(l => l.ma === ma);
  if (!lo) throw new Error(`không có lô ${ma}`);
  const ll = lotToLocal(lo, proj);
  const kt = ll.size;
  return { ma, x: ll.center[0], y: ll.center[1], kt };
});

fs.mkdirSync('tests/out', { recursive: true });
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
let b;
try {
  b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200'] });
  const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:${s.address().port}/`);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
  const idle = () => page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
  await idle();
  await page.evaluate(() => { document.getElementById('dashboard').style.visibility = 'hidden'; });
  for (const v of viTri) {
    for (const [ten, pitch, dist] of [['nghieng', 50, Math.max(250, v.kt * 1.6)], ['xuong', 3, Math.max(300, v.kt * 1.9)]]) {
      await page.evaluate(a => window.xem.stage.flyTo({ ...a, ms: 10 }), { x: v.x, y: v.y, dist, pitch });
      await page.waitForTimeout(1500); await idle(); await page.waitForTimeout(4000);
      await page.screenshot({ path: `tests/out/${TIEN_TO}-${v.ma}-${ten}.png` });
      console.log('chụp', v.ma, ten, `x ${v.x.toFixed(0)} y ${v.y.toFixed(0)} dist ${dist.toFixed(0)} pitch ${pitch}`);
    }
  }
} finally {
  await b?.close();
  await new Promise(r => s.close(r));
}
