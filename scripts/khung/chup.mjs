// Ảnh duyệt Dashboard nhiều khung: 3 màn × 5 cỡ cửa sổ → tests/out/khung/<màn>-<rộng>x<cao>.png + tests/out/khung.html (lưới ảnh, chú thích).
// Mỗi ảnh có một cột đèn đang chọn (thẻ tài sản hiện: thẻ nổi ở kiểu rộng, ngăn phải ở bảng ngang, tab "Thông tin" ở bảng dọc), camera bay tới
// cột đèn rồi lùi ra nhìn nghiêng. Máy chủ tạm cổng ngẫu nhiên; cần dist/ (npm run build) và data/. GPU thật (Chromium có cửa sổ).
//   node scripts/khung/chup.mjs [--swiftshader] [--co 1180x820,820x1180]   (--co: chỉ chụp lại các cỡ này; khung.html dựng từ mọi ảnh đang có)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const CO = [
  { w: 2520, h: 1080, k: 'k2520', ten: 'Màn siêu rộng 21:9' },
  { w: 1920, h: 1080, k: 'k1920', ten: 'Màn trình chiếu / 24"' },
  { w: 1512, h: 860, k: 'k1440', ten: 'MacBook 14"' },
  { w: 1180, h: 820, k: 'k1180', ten: 'Máy tính bảng ngang (cảm ứng)', cham: true },
  { w: 820, h: 1180, k: 'k820', ten: 'Máy tính bảng dọc (cảm ứng)', cham: true },
];
const MAN = [['tong-quan', 'Tổng quan'], ['dat-dai', 'Đất đai & Quy hoạch'], ['tai-san', 'Tài sản & Bảo trì']];
const OUT = 'tests/out/khung';
fs.mkdirSync(OUT, { recursive: true });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SW = process.argv.includes('--swiftshader');
const iCo = process.argv.indexOf('--co');
const CHI = iCo > 0 ? new Set(process.argv[iCo + 1].split(',')) : null;

const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise((r) => s.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${s.address().port}`;
const rev = JSON.parse(fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8')).rev;
const ketQua = [];
let b;
try {
  b = await chromium.launch(SW
    ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
    : { headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1300'] });
  for (const c of CO.filter((c) => !CHI || CHI.has(`${c.w}x${c.h}`))) {
    for (const [man, tenMan] of MAN) {
      const ctx = await b.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1, hasTouch: !!c.cham });
      const page = await ctx.newPage();
      page.setDefaultTimeout(300_000);
      page.on('pageerror', (e) => console.error('pageerror', e.message));
      // ảnh vệ tinh thật khi có mạng; lỗi mạng → PNG 1×1 (như e2e)
      await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.continue().catch(() => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG })));
      await page.goto(`${base}/?phan-he=${man}`);
      await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
      const choRong = () => page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300_000, polling: 500 });
      await choRong();
      await page.waitForFunction(() => !!window.xem.taiSan, null, { timeout: 60_000 });
      const k = await page.evaluate(async () => {
        // cột đèn có bản sao trong cảnh (bộ dựng bỏ đèn nằm trong nước / trên đường): instance 'den' của ô tat-ca đã nạp, cách mục ≤ 1,5 m
        const x = window.xem, M = x.stage.camera.matrixWorld.constructor, V = x.stage.camera.position.constructor, mm = new M(), p = new V();
        let m = null;
        x.tiles['tat-ca'].forEachLoadedModel((sc) => {
          sc.updateMatrixWorld(true);
          sc.traverse((o) => {
            if (m || !o.isInstancedMesh || o.material?.name !== 'den') return;
            for (let i = 0; i < o.count && !m; i++) {
              o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld); p.setFromMatrixPosition(mm);
              const c = x.taiSan.timGan(p.x, -p.z, ['den'], 1.5);
              if (c?.s === 'da-lam' && c.bim) m = c;
            }
          });
        });
        m ??= x.taiSan.ds.find((c) => c.l === 'den' && c.s === 'da-lam' && c.bim);
        await window.xem.cauNoi.lenh.bayToiTaiSan(m.k);
        const st = window.xem.stage;
        await st.flyTo({ x: m.v[0], y: m.v[1], dist: 260, pitch: 58, ms: 10 });
        return m.k;
      });
      await page.waitForFunction((k) => { const e = document.querySelector('.db-ts'); return window.xem.cauNoi.get().doiTuongChon?.khoa === k && !!e && !e.querySelector('.db-ts__tai'); }, k, { timeout: 60_000 });
      await page.waitForTimeout(1200);
      await choRong();
      await page.waitForTimeout(2500);
      const tt = await page.evaluate(() => ({ khung: window.xem.cauNoi.get().khung, tab: document.querySelector('.db-the__tab.is-act')?.textContent ?? null, ngan: document.querySelector('.db-ngan--phai')?.dataset.mo === '1' }));
      const tep = `${man}-${c.w}x${c.h}.png`;
      await page.screenshot({ path: path.join(OUT, tep) });
      console.log(`${tep}: khung ${tt.khung}${tt.tab ? `, tab ${tt.tab}` : ''}${tt.ngan ? ', ngăn phải mở' : ''}, chọn ${k}`);
      ketQua.push({ c, man, tenMan, tep, tt });
      await ctx.close();
    }
  }
} finally {
  await b?.close();
  await new Promise((r) => s.close(r));
}

// ảnh của cỡ không chụp lại lần này: giữ ảnh cũ trên đĩa (chú thích chỉ còn khung)
for (const c of CO) for (const [man, tenMan] of MAN) {
  const tep = `${man}-${c.w}x${c.h}.png`;
  if (!ketQua.some((r) => r.tep === tep) && fs.existsSync(path.join(OUT, tep))) ketQua.push({ c, man, tenMan, tep, tt: { khung: c.k } });
}
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const hang = CO.map((c) => `<section><h2>${esc(c.w)}×${esc(c.h)} → <code>${c.k}</code> · ${esc(c.ten)}</h2><div class="luoi${c.h > c.w ? ' doc' : ''}">${
  ketQua.filter((r) => r.c === c).map((r) => `<figure><a href="khung/${r.tep}"><img src="khung/${r.tep}" alt="${esc(r.tenMan)} ${c.w}×${c.h}" loading="lazy"></a><figcaption>${esc(r.tenMan)} — khung ${esc(r.tt.khung)}${r.tt.tab ? `, tab "${esc(r.tt.tab)}"` : ''}${r.tt.ngan ? ', ngăn phải mở' : ''}</figcaption></figure>`).join('')
}</div></section>`).join('\n');
fs.writeFileSync('tests/out/khung.html', `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dashboard nhiều khung — 3 màn × 5 cỡ (bản v${rev})</title>
<style>body{margin:0;padding:16px;background:#0d0f12;color:#e6e8eb;font:14px/1.45 system-ui,sans-serif}h1{font-size:18px;margin:0 0 4px}p{color:#9aa0a8;margin:0 0 16px}
h2{font-size:15px;margin:24px 0 8px}code{color:#8ec1f8}.luoi{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px}.luoi.doc{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
figure{margin:0;background:#16191d;border:1px solid #262b31;border-radius:10px;overflow:hidden}img{display:block;width:100%;height:auto}figcaption{padding:6px 10px;color:#b8bdc4;font-size:13px}</style>
<h1>Dashboard nhiều khung — 3 màn × 5 cỡ cửa sổ</h1><p>Bản tile v${rev}. Mỗi ảnh đang chọn một cột đèn (thẻ tài sản). Bấm ảnh để xem cỡ thật. Tạo bởi <code>node scripts/khung/chup.mjs</code>.</p>
${hang}
</html>
`);
console.log('ghi tests/out/khung.html');
