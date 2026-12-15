// Ảnh duyệt khung BIM 360° (spec hồ sơ tài sản §8): 6 loại — cột đèn, van, hố ga, RMU, trụ cứu hoả, TBA — trên GPU thật, 2520×1080,
// tắt tự xoay, góc 3/4 mặc định của khung (đặt lại góc nhìn), đã chờ sanSang + vài khung. Chỉ đọc data/.
// Chạy từ gốc dự án (cần dist/ và bản tile có tai-san/, bim/): node scripts/tai-san/chup-bim.mjs
// → tests/out/bim-{cot-den,van,ho-ga,rmu,tru-cuu-hoa,tba}.png + tests/out/bim.html (một trang sáu ảnh).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const rev = JSON.parse(fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8')).rev;
const dm = JSON.parse(fs.readFileSync(`data/tiles/songkhoai/v${rev}/tai-san/danh-muc.json`, 'utf8'));

// [tệp ảnh, tên, khoá loại ưu tiên (thử lần lượt)] — mục đầu đã thi công của khoá loại; không có thì mục đầu có `bim`
const LOAI = [
  ['cot-den', 'Cột đèn', ['chieu-sang/CotDen']],
  ['van', 'Van cổng D250', ['cap-nuoc/Van cổng D250']],
  ['ho-ga', 'Hố ga thăm D1000', ['thoat-mua/HoGaTham_TNM_D1000']],
  ['rmu', 'Tủ RMU', ['dien-trung-the/RMU']],
  ['tru-cuu-hoa', 'Trụ cứu hoả', ['cap-nuoc/HongCuuHoa']],
  ['tba', 'Trạm biến áp', ['dien-ha-the/TBA', 'chieu-sang/TBA', 'dien-trung-the/TBA']],
];
const mucCua = ds => {
  for (const kl of ds) {
    const c = dm.taiSan.filter(m => m.kl === kl && m.bim);
    const m = c.find(x => x.s === 'da-lam') ?? c[0];
    if (m) return m;
  }
  return null;
};

fs.mkdirSync('tests/out', { recursive: true });
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
let b;
const hang = [];
try {
  b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200'] });
  const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => console.error('pageerror:', e.message));
  await page.goto(`http://127.0.0.1:${s.address().port}/`);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
  await page.waitForFunction(() => !!window.xem.taiSan, null, { timeout: 60000 });
  for (const [tep, ten, kl] of LOAI) {
    const m = mucCua(kl);
    if (!m) { console.error(`không có mục cho ${ten} (${kl.join(' / ')})`); continue; }
    await page.evaluate(k => window.xem.cauNoi.lenh.chonTaiSan(k), m.k);
    await page.waitForFunction(k => { const e = document.querySelector('.db-ts'); return !!e && !e.querySelector('.db-ts__tai') && window.xem.cauNoi.get().doiTuongChon?.khoa === k; }, m.k);
    await page.evaluate(() => document.querySelector('.db-ts__bim').click());
    await page.waitForFunction(() => window.xem.bim.sanSang(), null, { timeout: 60000 });
    // tắt tự xoay, đặt lại góc 3/4 mặc định, chờ damping lắng
    await page.evaluate(() => {
      const n = document.querySelector('button.db-bim__nut[aria-label="Tự xoay"]');
      if (n?.getAttribute('aria-pressed') === 'true') n.click();
      document.querySelector('button.db-bim__nut[aria-label="Đặt lại góc nhìn"]').click();
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `tests/out/bim-${tep}.png` });
    const thuoc = await page.evaluate(() => document.querySelector('.db-bim__kt b')?.textContent ?? null);
    hang.push({ tep, ten, k: m.k, kl: m.kl, bim: m.bim, thuoc });
    console.log('chụp', tep, ten, m.k, m.kl, thuoc ?? '');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.db-bim'));
    await page.keyboard.press('Escape');
  }
} finally {
  await b?.close();
  await new Promise(r => s.close(r));
}

const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const html = `<!doctype html><meta charset="utf-8"><title>Khung BIM 360° — 6 loại (bản v${rev})</title>
<style>body{font:14px system-ui;background:#111;color:#ddd;margin:16px}h1{font-size:20px}h2{margin:24px 0 4px;font-size:16px}p{margin:0 0 6px;color:#9ab}img{width:100%;display:block;border:1px solid #333}</style>
<h1>Khung BIM 360° — ảnh duyệt 6 loại, bản tile v${rev}</h1>
<p>2520×1080, tắt tự xoay, góc 3/4 mặc định. Chủ dự án duyệt hình dáng, màu, thước kích thước.</p>
${hang.map((h, i) => `<h2>${i + 1}. ${esc(h.ten)}</h2><p>${esc(h.kl)} · ${esc(h.k)} · ${esc(h.bim)}${h.thuoc ? ` · thước ${esc(h.thuoc)}` : ''}</p><img src="bim-${h.tep}.png" alt="${esc(h.ten)}">`).join('\n')}`;
fs.writeFileSync('tests/out/bim.html', html);
console.log('ghi tests/out/bim.html');
