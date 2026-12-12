// Kiểm thử trình duyệt của trang Digital Twin trên dữ liệu THẬT data/tiles/songkhoai (chỉ đọc).
// Ảnh vệ tinh thay bằng PNG giả (trừ tình huống D: chặn hẳn). Bấm bằng element.click() (page.click treo với SwiftShader).
//   node tests/e2e/dashboard.mjs        → ảnh ra tests/out/dashboard-*.png
// Thoát mã 1 nếu có pageerror, console.error ngoài dự kiến hoặc kiểm tra hỏng. Không có tile → in "Bỏ qua", thoát 0.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../server/index.mjs';
import { build } from '../../build.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = path.join(ROOT, 'tests/out');
const DATA = path.resolve(process.env.TWIN_DATA ?? path.join(ROOT, 'data'));
const DIST = path.join(ROOT, 'dist');
const WIDE = { width: 2520, height: 1080 }, NARROW = { width: 1440, height: 860 };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CAM = ['undefined', 'NaN', 'Phú An Tây', '[object Object]'];

if (!existsSync(path.join(DATA, 'tiles/songkhoai/hien-hanh.json'))) { console.log('Bỏ qua: chưa có tile data/tiles/songkhoai'); process.exit(0); }
mkdirSync(OUT, { recursive: true });
await build({ out: 'dist' });

const errors = [];
const fail = msg => { errors.push(msg); console.error('LỖI:', msg); };
const check = (ok, msg) => { if (ok) console.log('  ✓', msg); else fail(msg); };

async function moMayChu(dataRoot) {
  const s = createServer({ dataRoot, distRoot: DIST, log: m => console.warn('[máy chủ]', m) });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return { s, base: `http://127.0.0.1:${s.address().port}` };
}

let browser = null;
/** anh: 'gia' (PNG 1×1) | 'chan' (mất mạng). boQuaLoi: biểu thức cho console.error được phép. */
async function moTrang(url, { viewport = WIDE, anh = 'gia', boQuaLoi = null } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240_000);
  page.on('pageerror', e => fail('pageerror: ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'error' && !(boQuaLoi && boQuaLoi.test(m.text()))) fail('console.error: ' + m.text()); });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => (anh === 'chan'
    ? r.abort('internetdisconnected')
    : r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG })));
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error, null, { timeout: 120_000 });
  page.msSanSang = Date.now() - t0;
  return page;
}
const idle = page => page.waitForFunction(() => {
  const x = window.xem;
  for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false;
  return !!x.traffic && !!x.tiles.lo;
}, null, { timeout: 300_000, polling: 500 });
const settle = (page, n = 6) => page.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const chu = page => page.evaluate(() => document.body.innerText);
const daNap = page => page.evaluate(() => { let n = 0; for (const t of Object.values(window.xem.tiles)) t?.forEachLoadedModel(() => { n++; }); return n; });
const camTarget = page => page.evaluate(() => window.xem.stage.controls.target.toArray());

const { s: server, base } = await moMayChu(DATA);
const tam = [];
try {
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // ---------- A. Tổng quan ----------
  console.log('== A. Tổng quan ==');
  let page = await moTrang(`${base}/`);
  check(await page.evaluate(() => window.xem.error) === null, 'trang sẵn sàng, không lỗi');
  console.log(`  · G. tới xem.ready: ${page.msSanSang} ms${page.msSanSang > 10_000 ? '  (CẢNH BÁO: > 10 s; SwiftShader chậm hơn máy thật)' : ''}`);
  await idle(page);
  await page.waitForSelector('.db-tl canvas', { timeout: 60_000 });
  await settle(page);
  const a = await page.evaluate(() => ({
    title: document.title,
    ten: document.querySelector('.db-brand__ten')?.textContent,
    phu: document.querySelector('.db-brand__phu')?.textContent,
    muc: [...document.querySelectorAll('.db-nav__m')].map(e => e.textContent.trim()),
    nut: [...document.querySelectorAll('button.db-nav__m')].map(e => e.textContent.trim()),
    font: getComputedStyle(document.querySelector('.db')).fontFamily,
    fontNap: [...document.fonts].some(f => /Inter Variable/.test(f.family) && f.status === 'loaded'),
    phanHe: window.xem.cauNoi.get().phanHe,
    hep: document.getElementById('hep').hidden,
  }));
  check(a.title === 'KCN Amata Sông Khoai — Digital Twin', `tiêu đề trang: ${a.title}`);
  check(a.ten === 'KCN Amata Sông Khoai' && a.phu === 'Quảng Yên, Quảng Ninh', `tên: ${a.ten} · ${a.phu}`);
  check(a.muc.length === 12 && a.muc[11] === 'Báo cáo', `menu 12 mục (${a.muc.length}), mục cuối "${a.muc[11]}"`);
  check(a.nut.length === 2 && a.nut[0] === 'Tổng quan' && a.nut[1] === 'Đất đai & Quy hoạch', `2 mục bấm được: ${a.nut.join(' | ')}`);
  check(a.phanHe === 'tong-quan' && a.hep === true, 'mặc định Tổng quan, không có băng màn hẹp');
  check(/Inter Variable/.test(a.font) && a.fontNap, 'font Inter gói kèm đã nạp');
  const chuA = await chu(page);
  for (const c of CAM) check(!chuA.includes(c), `chữ trên trang không chứa "${c}"`);
  check(chuA.includes('Dữ liệu minh hoạ'), 'có nhãn "Dữ liệu minh hoạ"');
  await page.screenshot({ path: path.join(OUT, 'dashboard-tong-quan.png'), timeout: 240_000 });
  await page.close();

  // ---------- B. Đất đai ----------
  console.log('== B. Đất đai & Quy hoạch ==');
  page = await moTrang(`${base}/?phan-he=dat-dai`);
  await idle(page);
  await page.waitForSelector('.db-lt', { timeout: 60_000 });
  await page.waitForFunction(() => window.xem.lo3d.soLopPhu() > 0, null, { timeout: 60_000 });
  await settle(page);
  const chuB = await chu(page);
  for (const c of CAM) check(!chuB.includes(c), `Đất đai: không chứa "${c}"`);
  check(/Đã cho thuê/.test(chuB) && /\d+,\d+\s*ha/.test(chuB), 'bảng Quỹ đất có số');
  const ma = await page.evaluate(() => document.querySelector('.db-lt').dataset.ma);
  // lô của thẻ đã nạp (SwiftShader: lớp `lo` nạp chậm sau khi idle; bấm sớm thì đúng thiết kế là toast "chưa nạp xong", không bay)
  await page.waitForFunction(m => !!window.xem.lo3d.tamLo(m), ma, { timeout: 240_000 });
  const t0 = await camTarget(page);
  await page.evaluate(() => document.querySelector('.db-lt').click());
  await page.waitForFunction(m => window.xem.cauNoi.get().loChon?.ma === m, ma, { timeout: 30_000 });
  await page.waitForFunction(t => window.xem.stage.controls.target.toArray().some((v, i) => Math.abs(v - t[i]) > 1), t0, { timeout: 30_000 });
  check(true, `bấm thẻ lô ${ma}: loChon khớp, camera bay tới`);
  await page.waitForTimeout(2500);
  await settle(page);
  check((await chu(page)).includes(`Lô ${ma}`), `bảng Thông tin lô hiện "Lô ${ma}"`);
  check(new URL(page.url()).searchParams.get('phan-he') === 'dat-dai', 'địa chỉ giữ ?phan-he=dat-dai');
  await page.screenshot({ path: path.join(OUT, 'dashboard-dat-dai.png'), timeout: 240_000 });

  // ---------- E. đổi cỡ cửa sổ qua ngưỡng 1600 px ----------
  console.log('== E. đổi cỡ cửa sổ ==');
  const n0 = await daNap(page);
  await page.evaluate(() => { window.__taiLai = false; window.addEventListener('beforeunload', () => { window.__taiLai = true; }); window.__moc = window.xem.stage; });
  await page.setViewportSize(NARROW);
  await page.waitForFunction(() => document.getElementById('hep').hidden === false, null, { timeout: 30_000 });
  await settle(page);
  check(await page.evaluate(() => document.getElementById('dashboard').hidden === true), 'hẹp 1440: băng hiện, lớp Dashboard ẩn');
  check(await page.evaluate(() => window.xem.lo3d.soLopPhu()) === 0, 'hẹp: gỡ tô màu lô');
  const n1 = await daNap(page);
  check(n1 > 0, `hẹp: tile vẫn còn (${n0} → ${n1})`);
  await page.setViewportSize(WIDE);
  await page.waitForFunction(() => document.getElementById('hep').hidden === true && document.getElementById('dashboard').hidden === false, null, { timeout: 30_000 });
  await page.waitForFunction(() => window.xem.lo3d.soLopPhu() > 0, null, { timeout: 30_000 });
  const e = await page.evaluate(() => ({ ma: window.xem.cauNoi.get().loChon?.ma, cung: window.__moc === window.xem.stage, taiLai: window.__taiLai, ph: window.xem.cauNoi.get().phanHe }));
  check(e.ma === ma, `rộng lại: lô đang chọn còn nguyên (${e.ma})`);
  check(e.cung && !e.taiLai, 'cảnh 3D không dựng lại, trang không tải lại');
  check(e.ph === 'dat-dai' && (await chu(page)).includes(`Lô ${ma}`), 'rộng lại: vẫn ở Đất đai, bảng lô còn');
  await page.close();

  // ---------- C. tham số lạ ----------
  console.log('== C. tham số lạ ==');
  for (const q of ['?phan-he=khong-co', '?phan-he=cap-nuoc', '?nen=xyz&phan-he=']) {
    page = await moTrang(`${base}/${q}`);
    const c = await page.evaluate(() => ({ err: window.xem.error, ph: window.xem.cauNoi.get().phanHe, nen: window.xem.nen }));
    check(c.err === null && c.ph === 'tong-quan' && c.nen === 've-tinh', `${q} → Tổng quan, nền vệ tinh, không lỗi`);
    await page.close();
  }
  page = await moTrang(`${base}/?du-an=SAI!`);
  check(/sai mã dự án/.test(await page.evaluate(() => window.xem.error)) && /sai mã dự án/.test(await chu(page)), '?du-an=SAI! → thông báo đọc được');
  await page.close();
  page = await moTrang(`${base}/?du-an=khong-co-du-an`, { boQuaLoi: /404/ });
  check((await chu(page)).includes('Chưa có bản dựng 3D cho dự án này.'), '?du-an=khong-co-du-an → "Chưa có bản dựng 3D cho dự án này."');
  await page.close();

  // ---------- D. mất mạng: ô ảnh vệ tinh không tải được ----------
  console.log('== D. mất mạng ==');
  page = await moTrang(`${base}/`, { anh: 'chan', boQuaLoi: /Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/ });
  await page.waitForFunction(() => window.xem.nen === 'so-do', null, { timeout: 120_000 });
  await idle(page);
  await settle(page);
  const d = await page.evaluate(() => ({ err: window.xem.error, mp: !!window.xem.tiles['mat-phang'], nen: window.xem.cauNoi.get().nen, toast: document.getElementById('toast').textContent, db: document.getElementById('dashboard').hidden }));
  check(d.err === null && d.mp && d.nen === 'so-do', 'tự chuyển nền Sơ đồ, không lỗi');
  check(/Không tải được ảnh vệ tinh/.test(d.toast), `có băng báo: "${d.toast}"`);
  check(d.db === false && (await chu(page)).includes('Tổng quan KCN'.slice(0, 9)), 'Dashboard vẫn hiện');
  // Độ sáng đo trên ảnh chụp (canvas WebGL không giữ bộ đệm nên không đọc thẳng được); vùng giữa, nơi không có panel.
  const anh = (await page.screenshot({ clip: { x: 700, y: 300, width: 1200, height: 500 }, timeout: 240_000 })).toString('base64');
  const px = await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const o = document.createElement('canvas'); o.width = 64; o.height = 64;
    const g = o.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data; let s = 0, khac = new Set();
    for (let i = 0; i < d.length; i += 4) { s += d[i] + d[i + 1] + d[i + 2]; khac.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); }
    return { sang: s / (64 * 64 * 3), mau: khac.size };
  }, anh);
  check(px.sang > 20 && px.mau >= 4, `cảnh không đen, có hình (độ sáng TB ${px.sang.toFixed(0)}, ${px.mau} nhóm màu)`);
  await page.screenshot({ path: path.join(OUT, 'dashboard-mat-mang.png'), timeout: 240_000 });
  await page.close();

  // ---------- F. hien-hanh.json trỏ tới bản không có ----------
  console.log('== F. thiếu bản tile ==');
  const d2 = await fs.mkdtemp(path.join(os.tmpdir(), 'twin-e2e-'));
  tam.push(d2);
  await fs.mkdir(path.join(d2, 'tiles', 'songkhoai'), { recursive: true });
  await fs.writeFile(path.join(d2, 'tiles', 'songkhoai', 'hien-hanh.json'), JSON.stringify({ rev: 99 }));
  const m2 = await moMayChu(d2);
  try {
    page = await moTrang(`${m2.base}/`, { boQuaLoi: /404/ });
    const f = await page.evaluate(() => ({ err: window.xem.error, st: document.getElementById('status').hidden, loi: document.getElementById('status').classList.contains('is-error') }));
    check(f.err === 'thieu-ban-tile' && f.st === false && f.loi, 'xem.error = thieu-ban-tile, khung trạng thái hiện lỗi');
    check((await chu(page)).includes('Bản dựng 3D đang chỉ tới không còn trên máy chủ.'), 'câu thông báo đọc được');
    await page.close();
  } finally { await new Promise(r => m2.s.close(r)); }
} catch (e) {
  fail('ngoại lệ: ' + (e.stack || e.message));
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
  for (const d of tam) await fs.rm(d, { recursive: true, force: true });
}

console.log(errors.length ? `\nHỎNG ${errors.length} kiểm tra` : '\nMọi kiểm tra qua');
process.exit(errors.length ? 1 : 0);
