// Kiểm thử trình duyệt của trang Digital Twin trên dữ liệu THẬT data/tiles/songkhoai (chỉ đọc).
// Ảnh vệ tinh thay bằng PNG giả (trừ tình huống D: chặn hẳn). Bấm bằng element.click() (page.click treo với SwiftShader).
//   node tests/e2e/dashboard.mjs        → ảnh ra tests/out/dashboard-*.png
// Quy hoạch mặc định BẬT: H kiểm Ngầm + Quy hoạch trước, rồi tắt Quy hoạch (I trở đi chạy với Quy hoạch tắt).
// Thoát mã 1 nếu có pageerror, console.error ngoài dự kiến hoặc kiểm tra hỏng. Không có tile → in "Bỏ qua", thoát 0.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../../server/index.mjs';
import { build } from '../../build.mjs';
import { BO_MON } from '../../src/xem/che-do-nhin.js';
import { tuyenGan, locTheoQuyHoach } from '../../src/xem/mat-cat.js';
import { thongKeTaiSan, dsSapHan } from '../../src/xem/dashboard/tai-san.js';
import { fmtSo } from '../../src/xem/dashboard/logic.js';
import { pointInRing } from '../../src/geo.js';
import { ktHienThi } from '../../src/xem/bim/bim-logic.js';
import { doSau, nhanSau } from '../../src/xem/tai-san.js';
import { ngayVietNam } from '../../server/tiles/tai-san.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = path.join(ROOT, 'tests/out');
const DATA = path.resolve(process.env.TWIN_DATA ?? path.join(ROOT, 'data'));
const DIST = path.join(ROOT, 'dist');
const WIDE = { width: 2520, height: 1080 };
// H–N (hạ tầng ngầm): SwiftShader vẽ 15 lớp ngầm ở 2520×1080 chỉ ~0,3 khung/giây → cửa sổ nhỏ hơn (khung thiết kế k1440).
const VIEW_NGAM = { width: 1680, height: 860 };
// Khung thiết kế Dashboard theo cỡ cửa sổ (src/xem/dashboard/khung.js): 5 cỡ của phần Q.
const CO_KHUNG = [
  { w: 2520, h: 1080, k: 'k2520' }, { w: 1920, h: 1080, k: 'k1920' }, { w: 1512, h: 860, k: 'k1440' },
  { w: 1180, h: 820, k: 'k1180', cham: true }, { w: 820, h: 1180, k: 'k820', cham: true },
  // laptop Windows scale 125 % (ảnh chủ dự án): khung k1180 giãn ngang (dw > 0) — thanh trên / ngăn kéo phải chạm sát mép cửa sổ
  { w: 1532, h: 742, k: 'k1180', cham: true, gian: true },
];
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
async function moTrang(url, { viewport = WIDE, anh = 'gia', boQuaLoi = null, dsf = 1, truoc = null, cham = false } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dsf, hasTouch: cham }); // cham: màn cảm ứng (máy tính bảng)
  page.setDefaultTimeout(240_000);
  page.on('pageerror', e => fail('pageerror: ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'warning' && /^lớp lô: .*LRU/.test(m.text())) fail('lớp lô bị bộ nhớ đệm từ chối: ' + m.text()); });
  page.on('console', m => { if (m.type() === 'error' && !(boQuaLoi && boQuaLoi.test(m.text()))) fail('console.error: ' + m.text()); });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => (anh === 'chan'
    ? r.abort('internetdisconnected')
    : r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG })));
  if (truoc) await truoc(page);
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error, null, { timeout: 120_000 });
  page.msSanSang = Date.now() - t0;
  return page;
}
const idle = page => page.waitForFunction(() => {
  const x = window.xem;
  for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false;
  return !!x.tiles.lo;
}, null, { timeout: 300_000, polling: 500 });
const settle = (page, n = 6) => page.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const chu = page => page.evaluate(() => document.body.innerText);
const daNap = page => page.evaluate(() => { let n = 0; for (const t of Object.values(window.xem.tiles)) t?.forEachLoadedModel(() => { n++; }); return n; });
const camTarget = page => page.evaluate(() => window.xem.stage.controls.target.toArray());

// E2E_CHI_HN=1: bỏ A–F, chỉ chạy H–N (lặp nhanh khi sửa H–N; lượt chạy cuối phải đủ A–N)
const CHI_HN = process.env.E2E_CHI_HN === '1';
const CHI_O = process.env.E2E_CHI_O === '1'; // chỉ chạy O (nhãn)
const CHI_P = process.env.E2E_CHI_P === '1'; // chỉ chạy P (tài sản & BIM)
const CHI_Q = process.env.E2E_CHI_Q === '1'; // chỉ chạy Q (nhiều khung)
let page = null;
const { s: server, base } = await moMayChu(DATA);
const tam = [];
try {
  // E2E_GPU=1: GPU thật, có cửa sổ (lặp nhanh khi sửa); lượt chạy chuẩn dùng SwiftShader
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
    : process.env.E2E_GPU === '1'
    ? { headless: false, args: ['--ignore-gpu-blocklist'] }
    : { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  if (!CHI_HN && !CHI_O && !CHI_P && !CHI_Q) {
  // ---------- A. Tổng quan ----------
  console.log('== A. Tổng quan ==');
  page = await moTrang(`${base}/`);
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
    hep: !!document.getElementById('hep'),
    khung: window.xem.cauNoi.get().khung,
  }));
  check(a.title === 'KCN Amata Sông Khoai — Digital Twin', `tiêu đề trang: ${a.title}`);
  check(a.ten === 'KCN Amata Sông Khoai' && a.phu === 'Quảng Yên, Quảng Ninh', `tên: ${a.ten} · ${a.phu}`);
  check(a.muc.length === 12 && a.muc[11] === 'Báo cáo', `menu 12 mục (${a.muc.length}), mục cuối "${a.muc[11]}"`);
  check(a.nut.length === 3 && a.nut[0] === 'Tổng quan' && a.nut[1] === 'Đất đai & Quy hoạch' && a.nut[2] === 'Tài sản & Bảo trì', `3 mục bấm được: ${a.nut.join(' | ')}`);
  check(a.phanHe === 'tong-quan' && !a.hep && a.khung === 'k2520', `mặc định Tổng quan, khung ${a.khung}, không còn băng màn hẹp #hep`);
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
  // lớp lô phải nạp được (bộ nhớ đệm riêng, không bị lớp khác chiếm): có lô, có lớp phủ, không ô nào bị từ chối; lô lấp mới (v43+) chọn được
  const loNap = await page.waitForFunction(() => window.xem.lo3d.soLo() > 0 && window.xem.lo3d.soLopPhu() > 0, null, { timeout: 120_000 }).then(() => true, () => false);
  const lruLo = await page.evaluate(() => { const t = window.xem.tiles.lo; return t ? { refused: t.stats.refused, rieng: t.lruCache !== window.xem.tiles['tat-ca']?.lruCache } : null; });
  check(loNap, `lớp lô đã nạp: ${await page.evaluate(() => window.xem.lo3d.soLo())} lô, ${await page.evaluate(() => window.xem.lo3d.soLopPhu())} mesh phủ màu`);
  check(lruLo?.refused === 0 && lruLo.rieng, `lớp lô: bộ nhớ đệm riêng, 0 ô bị từ chối (refused=${lruLo?.refused})`);
  const maLap = await page.evaluate(async () => { const r = await fetch('/3d/songkhoai/hien-trang-lo.json').then(x => (x.ok ? x.json() : null), () => null); return r ? Object.keys(r).sort()[0] ?? null : null; });
  if (maLap) {
    // lớp lô nạp dần (SwiftShader chậm): chờ tới khi lô lấp có trong bảng tra; bộ nhớ đệm từ chối thì không bao giờ có → hỏng
    const timDuoc = await page.waitForFunction(m => !!window.xem.lo3d.tim(m), maLap, { timeout: 240_000 }).then(() => true, () => false);
    check(timDuoc, `lô lấp ${maLap} (hien-trang-lo.json) chọn được trong lớp lô`);
  }
  const bangHt = maLap ? await page.evaluate(() => fetch('/3d/songkhoai/hien-trang-lo.json').then(x => x.json())) : {};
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
  // thẻ lô: lô được lấp có nhóm "Hiện trạng" (theo hien-trang-lo.json); lô không được lấp không có
  if (maLap) {
    const nhan = { 'da-san-lap': 'đã san lấp', 'chua-gpmb': 'chưa giải phóng mặt bằng' }[bangHt[maLap]];
    await page.evaluate(m => window.xem.cauNoi.lenh.chonLo(m), maLap);
    await page.waitForFunction(m => window.xem.cauNoi.get().loChon?.ma === m, maLap, { timeout: 30_000 });
    await settle(page);
    const chuLap = await page.evaluate(() => document.querySelector('.db-li')?.textContent ?? ''); // textContent: không bị text-transform của CSS
    check(chuLap.includes(`Lô ${maLap}`) && chuLap.includes('Hiện trạng') && chuLap.includes(nhan), `thẻ lô lấp ${maLap}: nhóm "Hiện trạng" + "${nhan}"`);
    const khac = await page.evaluate(b => ['CN-S-01', 'CN-M-01', 'HT-01'].find(m => !(m in b) && window.xem.lo3d.tim(m)) ?? null, bangHt);
    check(!!khac, 'có lô không được lấp để so (CN-S-01 / CN-M-01 / HT-01)');
    if (khac) {
      await page.evaluate(m => window.xem.cauNoi.lenh.chonLo(m), khac);
      await page.waitForFunction(m => window.xem.cauNoi.get().loChon?.ma === m, khac, { timeout: 30_000 });
      await settle(page);
      const chuKhac = await page.evaluate(() => document.querySelector('.db-li')?.textContent ?? '');
      check(chuKhac.includes(`Lô ${khac}`) && !chuKhac.includes('Hiện trạng') && !chuKhac.includes('chưa giải phóng mặt bằng'), `thẻ lô ${khac} (không lấp): không có nhóm "Hiện trạng"`);
    }
    // trả lô đang chọn về lô của thẻ (phần E kiểm lô chọn còn nguyên sau khi đổi cỡ cửa sổ)
    await page.evaluate(m => window.xem.cauNoi.lenh.chonLo(m), ma);
    await page.waitForFunction(m => window.xem.cauNoi.get().loChon?.ma === m, ma, { timeout: 30_000 });
    await settle(page);
  }
  // màn Đất đai chỉ chọn LÔ: bấm giữa lô (từ trên cao) → loChon của lô đó; bấm ngoài mọi lô (xa vùng dự án, trời) → bỏ chọn
  const tamB = await page.evaluate(m => window.xem.lo3d.tamLo(m), ma);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.xem.cauNoi.get().loChon, null, { timeout: 15_000 });
  await page.evaluate(([x, y]) => { const st = window.xem.stage, c = st.camera; st._fly?.done(); c.position.set(x + 20, 140, -y + 60); st.controls.target.set(x, 0, -y); st.controls.update(); c.updateMatrixWorld(); }, [tamB.x, tamB.y]);
  await idle(page); await settle(page, 6);
  const [lx, ly] = await page.evaluate(([x, y]) => { const st = window.xem.stage, v = st.camera.position.clone().set(x, 0, -y).project(st.camera), r = st.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [tamB.x, tamB.y]);
  await page.evaluate(([x, y]) => window.xem.pick(x, y), [lx, ly]);
  await settle(page, 4);
  const sauLo = await page.evaluate(() => ({ lo: window.xem.cauNoi.get().loChon?.ma ?? null, dt: window.xem.cauNoi.get().doiTuongChon, ph: window.xem.cauNoi.get().phanHe }));
  check(sauLo.lo === ma && sauLo.dt === null && sauLo.ph === 'dat-dai', `Đất đai: bấm giữa lô ${ma} (${Math.round(lx)}, ${Math.round(ly)}) → loChon ${sauLo.lo}, không có đối tượng hạ tầng / tài sản`);
  await page.screenshot({ path: path.join(OUT, 'dashboard-dat-dai.png'), timeout: 240_000 });

  // ---------- E. đổi cỡ cửa sổ qua các khung thiết kế (2520 → 1512 → 1180 → 820 → 2520): Dashboard luôn hiện ----------
  console.log('== E. đổi cỡ cửa sổ ==');
  const n0 = await daNap(page);
  await page.evaluate(() => { window.__taiLai = false; window.addEventListener('beforeunload', () => { window.__taiLai = true; }); window.__moc = window.xem.stage; });
  for (const c of [CO_KHUNG[2], CO_KHUNG[3], CO_KHUNG[4], CO_KHUNG[0]]) {
    await page.setViewportSize({ width: c.w, height: c.h });
    await page.waitForFunction(k => window.xem.cauNoi.get().khung === k && !!document.querySelector(`.db-khung--${k}`), c.k, { timeout: 30_000 });
    await settle(page);
    const e = await page.evaluate(() => ({
      ma: window.xem.cauNoi.get().loChon?.ma, ph: window.xem.cauNoi.get().phanHe, che: window.xem.cauNoi.get().cheDoNhin,
      db: document.getElementById('dashboard').hidden, hep: !!document.getElementById('hep'), phu: window.xem.lo3d.soLopPhu(),
      cung: window.__moc === window.xem.stage, taiLai: window.__taiLai,
    }));
    check(!e.db && !e.hep && e.ma === ma && e.ph === 'dat-dai' && e.che === '3d' && e.phu > 0 && e.cung && !e.taiLai,
      `${c.w}×${c.h} → ${c.k}: Dashboard hiện, lô ${e.ma} còn chọn, vẫn Đất đai, chế độ ${e.che}, tô màu lô (${e.phu}), cảnh không dựng lại / không tải lại`);
  }
  check((await daNap(page)) > 0, `tile vẫn còn sau khi đổi cỡ (${n0} → ${await daNap(page)})`);
  check((await chu(page)).includes(`Lô ${ma}`), 'rộng lại (k2520): bảng lô còn');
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
  }

  // ====================== H–N: hạ tầng ngầm (chỉ khi bản dựng có meta.haTang) ======================
  const meta = await (await fetch(`${base}/3d/songkhoai/meta.json`)).json();
  const coNgam = !!meta.haTang && ((meta.haTang.boMon?.length ?? 0) > 0);
  if (CHI_O || CHI_P || CHI_Q) { /* bỏ H–N */ } else if (!coNgam) console.log('Bỏ qua H–N: bản dựng chưa có hạ tầng ngầm');
  else {
    console.log(`\n(H–N chạy trên bản dựng v${meta.rev}, cửa sổ ${VIEW_NGAM.width}×${VIEW_NGAM.height})`);
    const MA_NGAM = meta.haTang.boMon;
    const NHAN = Object.fromEntries(BO_MON.map(b => [b.ma, b.nhan]));
    const CAO_DO_GOC = 2.1;
    const graph = ma => fetch(`${base}/3d/songkhoai/mang/${ma}.json`).then(r => r.json());
    const mangCap = await graph('cap-nuoc');
    const nutCap = new Map(mangCap.nut.map(n => [n.id, n]));
    const canh = mangCap.canh.find(c => c.trangThai === 'da-lam');
    const A = nutCap.get(canh.a), B = nutCap.get(canh.b);
    const L = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / L, uy = (B.y - A.y) / L;
    const mx = (A.x + B.x) / 2, my = (canh.zA + canh.zB) / 2 - CAO_DO_GOC, mz = -(A.y + B.y) / 2; // trung điểm cạnh, toạ độ cảnh
    console.log(`  · cạnh thử: cap-nuoc#${canh.id} ma=${canh.ma} dài ${canh.dai} m, DN ${canh.dn}`);

    page = await moTrang(`${base}/`, { viewport: VIEW_NGAM });
    const cho = (fn, arg, ms = 300_000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 400 });
    const bamChu = (sel, ten) => page.evaluate(([sel, ten]) => { const e = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === ten || x.getAttribute('aria-label') === ten); if (!e) throw new Error('không thấy nút ' + ten); e.click(); }, [sel, ten]);
    const bamNhan = nhan => page.evaluate(n => { const e = document.querySelector(`button[aria-label="${n}"]`); if (!e) throw new Error('không thấy nút ' + n); if (e.disabled) throw new Error('nút mờ ' + n); e.click(); }, nhan);
    /** Mở mục "Mạng ngầm" (gập mặc định) nếu chưa mở. */
    const moMangNgam = async () => {
      await page.waitForSelector('.db-ln__gap');
      await page.evaluate(() => { const g = document.querySelector('.db-ln__gap'); if (g.getAttribute('aria-expanded') !== 'true') g.click(); });
      await page.waitForSelector('button[aria-label="Bật/tắt Cấp nước"]');
    };
    const dangCo = () => page.evaluate(() => window.xem.ngam.lopDangCo());
    const tt = () => page.evaluate(() => { const t = window.xem.cauNoi.get(); return { che: t.cheDoNhin, ph: t.phanHe, qh: t.quyHoach, ln: t.lopNgam, dt: t.doiTuongChon, mc: t.matCat }; });
    const doiChe = async (nhan, ma) => {
      await bamChu('.db-cdn button', nhan);
      await page.waitForFunction(c => window.xem.cauNoi.get().cheDoNhin === c, ma, { timeout: 30_000 });
      await settle(page, 4); await idle(page); await settle(page, 6);
    };
    const chieuCam = (x, y, z, cao = 22, lui = 22) => page.evaluate(([x, y, z, cao, lui]) => {
      const st = window.xem.stage, c = st.camera;
      c.position.set(x + lui * 0.3, y + cao, z + lui); st.controls.target.set(x, y, z); st.controls.update(); c.updateMatrixWorld();
    }, [x, y, z, cao, lui]);
    const manHinh = ([x, y, z]) => page.evaluate(([x, y, z]) => {
      const st = window.xem.stage, v = st.camera.position.clone().set(x, y, z).project(st.camera), r = st.renderer.domElement.getBoundingClientRect();
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    }, [x, y, z]);
    const chup = async ten => { await settle(page, 6); await page.screenshot({ path: path.join(OUT, ten), timeout: 300_000 }); };
    /** Vật liệu mặt đất (chung + riêng tile + ảnh vệ tinh) trong cảnh hiện tại: [{ uuid, ten, anh, opacity, … }]. */
    const matDat = () => page.evaluate(() => {
      const x = window.xem, CHUNG = ['duong', 'cau', 'nuoc', 'mang-xanh', 'duong-noi-bo', 'duong-ht'], RIENG = /^(?:nen|nen_.+|mat_.+|khop_lo_.+)$/;
      const GIU = ['opacity', 'transparent', 'depthWrite', 'blending', 'blendSrc', 'blendDst', 'blendEquation'];
      const out = new Map();
      const them = (m, anh) => { if (m && !out.has(m.uuid)) out.set(m.uuid, { uuid: m.uuid, ten: anh ? '(ảnh vệ tinh)' : m.name, anh, ...Object.fromEntries(GIU.map(k => [k, m[k]])) }); };
      x.stage.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material ?? [])) if (m && (CHUNG.includes(m.name) || RIENG.test(m.name ?? ''))) them(m, false); });
      for (const o of x.imagery?.group.children ?? []) if (o.isMesh) them(o.material, true);
      return [...out.values()];
    });
    // mọi mesh nhà của MỌI mô hình đã nạp (cả tile đệm đang rời cảnh): nhà không được kẹt ẩn ở đâu cả
    const nhaMesh = () => page.evaluate(() => { let n = 0, hien = 0; window.xem.tiles['tat-ca'].forEachLoadedModel(sc => sc.traverse(o => { if (o.isMesh && window.xem.laNha(o)) { n++; if (o.visible) hien++; } })); return { n, hien }; });
    // mọi mesh cây (tán + thân; ước tính lẫn IFC: vật liệu `cay`) của MỌI mô hình đã nạp: ẩn hết ở Ngầm, hiện hết ở chế độ khác
    const cayMesh = () => page.evaluate(() => { let n = 0, hien = 0; window.xem.tiles['tat-ca'].forEachLoadedModel(sc => sc.traverse(o => { if (window.xem.laCay(o)) { n++; if (o.visible) hien++; } })); return { n, hien }; });
    const thongKe = () => page.evaluate(() => { const i = window.xem.stage.renderer.info.render; return { calls: i.calls, tri: i.triangles }; });

    await idle(page); await settle(page, 8);
    const base3d = await matDat();
    const nha3d = await nhaMesh();
    const cay3d = await cayMesh();
    const tk3d = await thongKe();
    check(base3d.length > 3 && base3d.some(m => m.anh), `mốc 3D: ${base3d.length} vật liệu mặt đất (có ảnh vệ tinh)`);
    check(nha3d.n > 0 && nha3d.hien === nha3d.n, `mốc 3D: ${nha3d.n} mesh nhà, đều hiện`);
    check(cay3d.n > 0 && cay3d.hien === cay3d.n, `mốc 3D: ${cay3d.n} mesh cây, đều hiện`);
    const camY0 = await page.evaluate(() => window.xem.stage.camera.position.y);

    // ---------- H. Ngầm (Quy hoạch bật sẵn → sau đó tắt Quy hoạch) ----------
    console.log('== H. Ngầm ==');
    await doiChe('Ngầm', 'ngam');
    let co = await dangCo();
    check(MA_NGAM.every(m => co.includes(`ngam-${m}`)) && co.filter(l => l.startsWith('ngam-')).length === MA_NGAM.length && co.some(l => l.startsWith('qh-')), `lopDangCo có ${MA_NGAM.length} lớp ngam-* và qh-* (Quy hoạch bật sẵn): ${co.join(', ')}`);
    check((await tt()).qh === true, 'Ngầm: quyHoach mặc định true');
    check(MA_NGAM.length === 7, `bản dựng có đủ 7 bộ môn (${MA_NGAM.length})`);
    const tkNgamQh = await thongKe();
    // Không so số tam giác vẽ của khung với 3D: ở Ngầm nhà bị ẩn và bóng đổ tắt (bỏ cả lượt vẽ bản đồ bóng) nên số này GIẢM
    // (1,73 → ~1,3 triệu), mà so được hay không phụ thuộc cả hai việc đó. Kiểm trực tiếp phần ngầm: mỗi lớp ngam-* có hình trong cảnh.
    console.log(`  · 3D: ${tk3d.calls} lệnh, ${tk3d.tri} tam giác → Ngầm + Quy hoạch: ${tkNgamQh.calls} lệnh, ${tkNgamQh.tri} tam giác (khung, gồm bóng)`);
    // từ toàn cảnh: mỗi lớp chỉ là nét đường tim (mức nhìn xa), chưa tải ống thật; lại gần mới có ống
    const netXa = await page.evaluate(() => Object.entries(window.xem.tiles).filter(([k, t]) => t && /^(ngam|qh)-/.test(k) && k !== 'qh-thiet-bi').map(([k, t]) => {
      let net = 0, ong = 0; t.group.traverseVisible(o => { if (o.userData.netXa) net++; else if (o.isMesh) ong++; });
      return { k, net, ong };
    }));
    check(netXa.length >= 7 && netXa.every(x => x.net === 1 && x.ong === 0), `toàn cảnh: ${netXa.length} lớp ngầm đều ở mức nhìn xa (${netXa.filter(x => x.net !== 1 || x.ong).map(x => `${x.k} ${x.net}/${x.ong}`).join(', ') || 'mỗi lớp một nét, không ống'})`);
    const tgLop = () => page.evaluate(() => Object.fromEntries(Object.entries(window.xem.tiles).filter(([k]) => /^ngam-/.test(k)).map(([k, t]) => {
      let n = 0; t.forEachLoadedModel(sc => { if (sc.parent) sc.traverse(o => { if (o.isMesh && o.visible) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); });
      return [k, Math.round(n)];
    })));
    const toi = async (x, y) => { await page.evaluate(([x, y]) => window.xem.stage.flyTo({ x, y, dist: 600, pitch: 55, ms: 10 }), [x, y]); await settle(page, 8); await idle(page); await settle(page, 8); };
    await toi(-1650, -650); // nút giao có đủ 7 mạng đã làm
    const taiNut = await tgLop();
    check(Object.keys(taiNut).length === 7 && Object.values(taiNut).every(n => n > 100), `nút giao: mỗi lớp ngầm có ống thật (${Object.entries(taiNut).map(([k, n]) => `${k.slice(5)} ${n}`).join(', ')})`);
    await toi(-300, 0);
    const conNet = await page.evaluate(() => { let n = 0; for (const [k, t] of Object.entries(window.xem.tiles)) if (t && /^(ngam|qh)-/.test(k)) t.group.traverseVisible(o => { if (o.userData.netXa) n++; }); return n; });
    check(conNet === 0, `lại gần: không còn nét nhìn xa (${conNet})`);
    const tamGiacNgam = Object.values(await tgLop()).reduce((a, b) => a + b, 0);
    check(tamGiacNgam > 0 && tamGiacNgam < 150_000, `lại gần: chỉ hiện những ô trong tầm nhìn: ${tamGiacNgam} tam giác (cả khu: 231.930)`);
    check(await page.evaluate(() => window.xem.stage.sun.castShadow === false), 'Ngầm: đổ bóng tắt (sun.castShadow === false)');
    const matNgam = await matDat();
    const sai = matNgam.filter(m => { const g = base3d.find(b => b.uuid === m.uuid); return g && Math.abs(m.opacity - g.opacity * 0.25) > 1e-6; });
    const soSoSanh = matNgam.filter(m => base3d.some(b => b.uuid === m.uuid)).length;
    check(soSoSanh > 3 && sai.length === 0, `vật liệu mặt đất opacity ×0,25 (${soSoSanh} vật liệu so sánh${sai.length ? '; sai: ' + sai.map(m => `${m.ten}=${m.opacity}`).join(',') : ''})`);
    const anhNgam = matNgam.filter(m => m.anh);
    check(anhNgam.length > 0 && anhNgam.every(m => m.blending === 5 /* THREE.CustomBlending */) && base3d.filter(m => m.anh).every(m => m.blending !== 5), `ảnh vệ tinh ở Ngầm: ${anhNgam.length} ô dùng CustomBlending (3D: blending ${base3d.find(m => m.anh).blending}) → bước khôi phục ở L không tầm thường`);
    const nhaNgam = await nhaMesh();
    check(nhaNgam.n > 0 && nhaNgam.hien === 0, `nhà ẩn (${nhaNgam.hien}/${nhaNgam.n} mesh còn hiện)`);
    const cayNgam = await cayMesh();
    check(cayNgam.n > 0 && cayNgam.hien === 0, `Ngầm: cây ẩn (${cayNgam.hien}/${cayNgam.n} mesh cây còn hiện; lớp tile nạp thêm / quay lại từ bộ nhớ đệm cũng ẩn)`);
    await chieuCam(mx, my, mz, 140, 8); await settle(page, 6); await idle(page); await settle(page, 6); // nhìn từ trên xuống tuyến thử: ống chạy dọc đường
    await chup('dashboard-ngam-quy-hoach.png');
    await moMangNgam();
    await bamNhan('Bật/tắt Hiện phần theo quy hoạch'); await settle(page, 4); await idle(page); await settle(page, 6);
    check(!(await dangCo()).some(l => /^qh-/.test(l)) && (await tt()).qh === false, 'tắt Quy hoạch → gỡ qh-* (giữ tắt cho I)');
    const tkNgam = await thongKe();
    console.log(`  · Ngầm: ${tkNgam.calls} lệnh, ${tkNgam.tri} tam giác (SwiftShader); Ngầm + Quy hoạch: ${tkNgamQh.calls} lệnh`);
    await chup('dashboard-ngam.png');
    await bamNhan('Bật/tắt Cấp nước'); await settle(page, 4);
    co = await dangCo();
    check(!co.includes('ngam-cap-nuoc') && co.length === MA_NGAM.length - 1 && await page.evaluate(() => !window.xem.tiles['ngam-cap-nuoc']), 'tắt Cấp nước → lớp ngam-cap-nuoc bị gỡ');
    await bamNhan('Bật/tắt Cấp nước'); await settle(page, 4); await idle(page); await settle(page, 4);
    co = await dangCo();
    check(co.includes('ngam-cap-nuoc') && co.length === MA_NGAM.length, 'bật lại Cấp nước → có lại');

    // ---------- I. Chọn đối tượng ----------
    console.log('== I. Chọn đối tượng ==');
    await chieuCam(mx, my, mz, 22, 22); await settle(page, 6); await idle(page); await settle(page, 6);
    const [px, py] = await manHinh([mx, my, mz]);
    await page.evaluate(([x, y]) => window.xem.pick(x, y), [px, py]);
    // thẻ tài sản (.db-ts) thay thẻ đối tượng cũ: chờ nạp xong hồ sơ (hết "Đang tải…", có dòng)
    await page.waitForFunction(() => { const e = document.querySelector('.db-ts'); return !!e && !e.querySelector('.db-ts__tai') && !!e.querySelector('.db-li__d'); }, null, { timeout: 60_000 });
    let t = await tt();
    check(t.dt?.cls === 'ha_tang', `pick (${Math.round(px)},${Math.round(py)}) → cls ${t.dt?.cls}, loại ${t.dt?.row?.loai}`);
    check(t.dt?.row?.ma === canh.ma, `row.ma === ma cạnh (${t.dt?.row?.ma} / ${canh.ma})`);
    const chuDt = await page.evaluate(() => document.querySelector('.db-ts').innerText);
    console.log('  · thẻ: ' + chuDt.replace(/\n/g, ' | '));
    check(/DN/.test(chuDt) && /Cao độ đáy/.test(chuDt), 'thẻ hiện "DN" và "Cao độ đáy"');
    // bỏ dòng Mã IFC (GlobalId có thể chứa "-1" tình cờ)
    const chuDtKhongMa = await page.evaluate(() => [...document.querySelectorAll('.db-ts .db-li__d')].filter(d => !/^Mã IFC/.test(d.textContent)).map(d => d.textContent).join(' | ') + ' ' + document.querySelector('.db-ts__ten').textContent);
    for (const c of ['-1', '-9999', 'NaN', 'undefined']) check(!chuDtKhongMa.includes(c), `thẻ không chứa "${c}"`);
    await page.evaluate(() => document.querySelector('.db-ts__dong').click());
    await page.waitForFunction(() => !document.querySelector('.db-ts') && window.xem.cauNoi.get().doiTuongChon === null, null, { timeout: 15_000 });
    check(true, 'bấm ✕ → panel ẩn, doiTuongChon null');
    // màn Đất đai & Quy hoạch chỉ chọn lô: cùng điểm bấm trúng ống (đã chọn được ở trên) → không chọn hạ tầng, không mở thẻ tài sản
    const phanHeI = await page.evaluate(() => window.xem.cauNoi.get().phanHe);
    await page.evaluate(() => window.xem.cauNoi.set({ phanHe: 'dat-dai' }));
    await page.evaluate(([x, y]) => window.xem.pick(x, y), [px, py]);
    await settle(page, 6);
    const datDaiOng = await page.evaluate(() => ({ dt: window.xem.cauNoi.get().doiTuongChon, the: !!document.querySelector('.db-ts'), ph: window.xem.cauNoi.get().phanHe }));
    check(datDaiOng.dt === null && !datDaiOng.the && datDaiOng.ph === 'dat-dai', `Đất đai: bấm đúng điểm trúng ống (${phanHeI}: chọn được) → không chọn hạ tầng (doiTuongChon ${datDaiOng.dt?.cls ?? null})`);
    await page.keyboard.press('Escape'); // bỏ lô nếu tia rơi xuống lô dưới điểm bấm
    await page.evaluate(ph => window.xem.cauNoi.set({ phanHe: ph }), phanHeI);

    // ---------- J. Mặt cắt ----------
    console.log('== J. Mặt cắt ==');
    await doiChe('Mặt cắt', 'mat-cat');
    // Hai điểm mặt cắt BẤM THẬT trên canvas, trong một lô có mô hình xưởng (mesh cong_trinh không phải nhà: sân, cỏ, đường nội bộ),
    // dọc một cạnh đã làm của mạng ngầm chạy cạnh lô (lệch 6–12 m vào trong lô) → có trắc dọc. Không có đường lùi gọi matCat.bam.
    const mangBat = {};
    for (const ma of meta.haTang.mang) mangBat[ma] = await graph(ma);
    const ungVien = [];
    for (const [ma, g] of Object.entries(mangBat)) {
      const nut = new Map(g.nut.map(n => [n.id, n]));
      for (const c of g.canh) {
        const p = nut.get(c.a), q = nut.get(c.b), Lc = p && q ? Math.hypot(q.x - p.x, q.y - p.y) : 0;
        if (c.trangThai !== 'da-lam' || Lc < 25) continue;
        const ex = (q.x - p.x) / Lc, ey = (q.y - p.y) / Lc;
        for (const off of [6, 9, 12]) for (const ben of [1, -1]) {
          const nx = -ey * off * ben, ny = ex * off * ben, d = (t) => [p.x + ex * Lc * t + nx, -(p.y + ey * Lc * t + ny)]; // [x, zCảnh]
          ungVien.push({ ma, id: c.id, a: d(0.2), b: d(0.8), ux: ex, uy: ey });
        }
      }
    }
    // toàn cảnh trước khi dò: tile ngoài khung nhìn bị tách khỏi nhóm, tia không thấy
    await page.evaluate(() => window.xem.home()); await settle(page, 8); await idle(page); await settle(page, 6);
    /** Ứng viên đầu tiên có cả hai điểm và trung điểm nằm trên mesh cong_trinh không phải nhà (tia thẳng đứng). */
    const doanLo = await page.evaluate(ds => {
      const x = window.xem, ray = new (x.stage._ray(0, 0).constructor)();
      const lop = h => { const o = h.object, i = o.userData?.meshFeatures?.getFeatureInfo?.()?.[0], sm = o.userData?.structuralMetadata; return i && sm ? sm.tableAccessors?.[i.propertyTable]?.definition?.class ?? null : null; };
      const san = (X, Z) => { // → y mặt sân (cảnh) | null
        ray.set({ x: X, y: 300, z: Z }, { x: 0, y: -1, z: 0 });
        const h = ray.intersectObject(x.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
        return h && lop(h) === 'cong_trinh' && !x.laNha(h.object) ? h.point.y : null;
      };
      for (const u of ds) {
        const ya = san(...u.a), yb = san(...u.b);
        if (ya != null && yb != null && san((u.a[0] + u.b[0]) / 2, (u.a[1] + u.b[1]) / 2) != null) return { ...u, ya, yb };
      }
      return null;
    }, ungVien);
    check(!!doanLo, `tìm được đoạn trong lô có mô hình xưởng dọc cạnh ${doanLo?.ma}#${doanLo?.id} (${ungVien.length} ứng viên)`);
    const aP = doanLo.a, bP = doanLo.b, lux = doanLo.ux, luy = doanLo.uy;
    console.log(`  · đoạn mặt cắt [${aP.map(v => v.toFixed(1))}] → [${bP.map(v => v.toFixed(1))}], mặt sân y ${doanLo.ya.toFixed(2)} / ${doanLo.yb.toFixed(2)} m`);
    const cx = (aP[0] + bP[0]) / 2, cz = (aP[1] + bP[1]) / 2;
    // camera dốc, đứng phía trong lô: tia qua điểm bấm xuống tới độ sâu ống chỉ đi ngang ~1–2 m, không chạm ống (lệch ≥ 6 m)
    await page.evaluate(([cx, cz, ux, uy]) => { const st = window.xem.stage, c = st.camera; c.position.set(cx + uy * 25, 90, cz + ux * 25); st.controls.target.set(cx, 0, cz); st.controls.update(); c.updateMatrixWorld(); }, [cx, cz, lux, luy]);
    await settle(page, 6); await idle(page); await settle(page, 6);
    await page.evaluate(() => { // ghi mọi chữ từng xuất hiện trong bảng trắc dọc (bắt "Đang tính trắc dọc…" nếu có)
      window.__td = new Set(); const ghi = () => { const e = document.querySelector('.db-td'); if (e) window.__td.add(e.innerText.replace(/\s+/g, ' ')); };
      window.__ob = new MutationObserver(ghi); window.__ob.observe(document.body, { subtree: true, childList: true, characterData: true }); ghi();
    });
    for (const [k, p] of [aP, bP].entries()) {
      const [x, y] = await manHinh([p[0], k ? doanLo.yb : doanLo.ya, p[1]]);
      const trung = await page.evaluate(([x, y]) => { const t = window.xem, r = t.stage._ray(x, y), h = r.intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false); return { ngam: !!t.ngam.chamNgam(r), nha: !!h && t.laNha(h.object), ten: h?.object.name ?? null }; }, [x, y]);
      console.log(`  · bấm điểm ${k + 1} tại (${Math.round(x)}, ${Math.round(y)}): trúng mesh "${trung.ten}", nhà ${trung.nha}, ống ngầm ${trung.ngam}`);
      await page.mouse.click(x, y);
      await settle(page, 4);
    }
    const dung = (await tt()).mc;
    const lechDiem = (p, q) => (p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : Infinity);
    check(!!dung?.a && !!dung?.b && lechDiem(dung.a, aP) < 1.5 && lechDiem(dung.b, bP) < 1.5, `bấm canvas trên sân lô có mô hình xưởng → đặt hai điểm (lệch ${lechDiem(dung?.a, aP).toFixed(2)} m, ${lechDiem(dung?.b, bP).toFixed(2)} m)`);
    await cho(() => { const m = window.xem.cauNoi.get().matCat; return m && m.b && !m.dangTinh && (m.tracDoc || m.thongBao); }, null, 120_000);
    await page.waitForSelector('.db-td canvas', { timeout: 60_000 }); await settle(page, 10);
    const mc = (await tt()).mc;
    check(await page.evaluate(() => window.xem.stage.renderer.clippingPlanes.length) === 1, 'renderer.clippingPlanes.length === 1');
    check(mc.tracDoc?.diem.length >= 2, `matCat.tracDoc.diem ≥ 2 (${mc.tracDoc?.diem.length})`);
    const sLy = mc.tracDoc.diem.map(d => d.s);
    check(sLy.every((v, i) => i === 0 || v >= sLy[i - 1]), `lý trình không giảm: ${sLy.map(v => v.toFixed(1)).join(', ')}`);
    // "Một tuyến": s cuối ≤ 1,2 × nhịp hình chiếu của chính tuyến lên ab (tuyến lấy cả cạnh có trung điểm cách ab ≤ 15 m nên có thể thò ra
    // ngoài hai đầu ab; so với |ab| sẽ sai. Cạnh song song cộng dồn thì s cuối gấp nhiều lần nhịp hình chiếu → bắt được).
    const mangMc = locTheoQuyHoach(await graph(mc.boMon), (await tt()).qh);
    const ab = [[mc.a[0], -mc.a[1]], [mc.b[0], -mc.b[1]]], tuyenMc = tuyenGan(mangMc, ab[0], ab[1]);
    const nutMc = new Map(mangMc.nut.map(n => [n.id, n])), canhMc = new Map(mangMc.canh.map(c => [c.id, c]));
    const dAb = Math.hypot(ab[1][0] - ab[0][0], ab[1][1] - ab[0][1]), chieuAb = n => ((n.x - ab[0][0]) * (ab[1][0] - ab[0][0]) + (n.y - ab[0][1]) * (ab[1][1] - ab[0][1])) / dAb;
    const hc = tuyenMc.canh.flatMap(id => [canhMc.get(id).a, canhMc.get(id).b].map(i => chieuAb(nutMc.get(i)))), nhip = Math.max(...hc) - Math.min(...hc);
    console.log(`  · tuyến ${mc.boMon}: ${tuyenMc.canh.length} cạnh, nhịp hình chiếu ${nhip.toFixed(1)} m, |ab| ${dAb.toFixed(1)} m, s cuối ${sLy[sLy.length - 1].toFixed(1)} m`);
    check(tuyenMc.canh.length * 2 === sLy.length && sLy[sLy.length - 1] <= 1.2 * nhip, `một tuyến: s cuối ${sLy[sLy.length - 1].toFixed(1)} ≤ 1,2 × nhịp hình chiếu (${(1.2 * nhip).toFixed(1)}), ${tuyenMc.canh.length} cạnh`);
    const td = await page.evaluate(() => ({ td: document.querySelector('.db-td .db-panel__td')?.textContent, canvas: !!document.querySelector('.db-td canvas'), thay: !document.querySelector('.db-tl, .db-lg'), chu: document.querySelector('.db-td__chu')?.textContent ?? null, vet: [...window.__td] }));
    check(td.canvas && td.thay, 'bảng trắc dọc có canvas và thay bảng dưới cũ');
    check(/Trắc dọc/.test(td.td) && td.td.includes(NHAN[mc.boMon]) && /dài/.test(td.td), `tiêu đề "${td.td}" (tên bộ môn ${NHAN[mc.boMon]}, "dài")`);
    const bat = td.vet.some(v => /Đang tính trắc dọc…/.test(v));
    console.log(`  · "Đang tính trắc dọc…" ${bat ? 'bắt được' : 'không bắt được (tính xong trước khi React vẽ)'}`);
    check(td.vet.filter(v => /Đang tính trắc dọc…/.test(v)).every(v => !/Không có tuyến ống gần mặt cắt/.test(v)), 'khi đang tính không hiện thông báo cũ');
    check(td.chu === null, 'có biểu đồ, không có chữ thông báo');
    await page.evaluate(() => window.__ob.disconnect());
    // nhìn gần đoạn cắt để ảnh thấy mặt cắt ống
    await page.evaluate(([cx, cz, ux, uy]) => { const st = window.xem.stage, c = st.camera, p = st.renderer.clippingPlanes[0]; c.position.set(cx - p.normal.x * 16, 5, cz - p.normal.z * 16); st.controls.target.set(cx, -1.2, cz); st.controls.update(); c.updateMatrixWorld(); }, [cx, cz, ux, uy]); // thấp ngang mặt cắt, phía bị cắt: thấy mặt cắt ống
    await settle(page, 4); await idle(page);
    await chup('dashboard-mat-cat.png');
    // hai điểm giữa lô xa đường
    const xa = await page.evaluate(async () => {
      const x = window.xem, nut = [];
      for (const ma of ['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the']) { const g = await (await fetch(`/3d/songkhoai/mang/${ma}.json`)).json(); for (const n of g.nut) nut.push([n.x, n.y]); }
      const meta = await (await fetch('/3d/songkhoai/meta.json')).json(), bx = meta.layers.lo.box, R = x.stage._ray(0, 0).constructor, ray = new R(), ds = [];
      for (let X = bx.min[0]; X < bx.max[0]; X += 25) for (let Z = bx.min[2]; Z < bx.max[2]; Z += 25) {
        ray.set({ x: X, y: 200, z: Z }, { x: 0, y: -1, z: 0 });
        if (!ray.intersectObject(x.tiles.lo.group, true)[0]) continue;
        let d = 1e9; for (const [nx, ny] of nut) { const q = Math.hypot(nx - X, ny + Z); if (q < d) d = q; }
        ds.push([d, X, Z]);
      }
      ds.sort((p, q) => q[0] - p[0]); return ds[0];
    });
    check(xa && xa[0] > 40, `điểm trong lô cách nút mạng gần nhất ${xa?.[0].toFixed(0)} m`);
    await page.evaluate(([X, Z]) => { const m = window.xem.matCat; m.xoa(); m.bam([X - 15, Z, 0.3]); m.bam([X + 15, Z, 0.3]); }, [xa[1], xa[2]]);
    await cho(() => { const m = window.xem.cauNoi.get().matCat; return m && m.b && !m.dangTinh && (m.tracDoc || m.thongBao); }, null, 120_000);
    await page.waitForSelector('.db-td__chu', { timeout: 30_000 });
    check((await page.evaluate(() => document.querySelector('.db-td__chu').textContent)) === 'Không có tuyến ống gần mặt cắt', 'giữa lô xa đường: "Không có tuyến ống gần mặt cắt"');

    // ---------- K. 2D ----------
    console.log('== K. 2D ==');
    await doiChe('2D', '2d');
    const k = await page.evaluate(() => { const c = window.xem.stage.camera, d = c.getWorldDirection(c.position.clone()); return { orto: !!c.isOrthographicCamera, y: d.y, xz: Math.hypot(d.x, d.z), cat: window.xem.stage.renderer.clippingPlanes.length }; });
    check(k.orto && k.y < -0.999 && k.xz < 0.05, `2D: camera trực giao nhìn thẳng xuống (dir.y ${k.y.toFixed(4)})`);
    check(k.cat === 0, '2D: không còn mặt phẳng cắt');
    await page.evaluate(([x, y]) => window.xem.stage.flyTo({ x, y, dist: 1500, ms: 10 }), [mx, -mz]); await settle(page, 8); await idle(page); await settle(page, 6); // vừa đủ thấy cả ngã tư và vài lô
    await chup('dashboard-2d.png');

    // ---------- L. Khôi phục ----------
    console.log('== L. Khôi phục ==');
    await doiChe('3D', '3d'); await doiChe('Ngầm', 'ngam'); await doiChe('2D', '2d');
    await bamChu('button.db-nav__m', 'Đất đai & Quy hoạch');
    await page.waitForFunction(() => window.xem.cauNoi.get().phanHe === 'dat-dai', null, { timeout: 30_000 });
    await settle(page, 4);
    await doiChe('Mặt cắt', 'mat-cat');
    check(await page.evaluate(() => window.xem.stage.sun.castShadow === true), 'Mặt cắt: đổ bóng bật (chỉ Ngầm tắt)');
    // đặt hai điểm của J (trong lô có mô hình xưởng, dọc cạnh đã làm) bằng matCat.bam → có mặt phẳng cắt, rồi mới thu hẹp (J đã kiểm bấm thật)
    await page.evaluate(([a, b]) => { window.xem.matCat.bam([a[0], a[1], 0.3]); window.xem.matCat.bam([b[0], b[1], 0.3]); }, [aP, bP]);
    await cho(() => { const m = window.xem.cauNoi.get().matCat; return m && m.b && !m.dangTinh && (m.tracDoc || m.thongBao); }, null, 120_000);
    check(await page.evaluate(() => window.xem.stage.renderer.clippingPlanes.length) === 1, 'L: trước khi đổi khung, đã đặt 2 điểm → clippingPlanes.length === 1');
    // đổi sang khung bảng ngang (1180×820): Dashboard vẫn hiện, mặt cắt giữ nguyên; dải dưới mở ra là Trắc dọc
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForFunction(() => window.xem.cauNoi.get().khung === 'k1180' && !!document.querySelector('.db-khung--k1180 .db-dai'), null, { timeout: 30_000 });
    await settle(page, 6);
    const hep = await page.evaluate(() => ({ cat: window.xem.stage.renderer.clippingPlanes.length, mc: !!window.xem.cauNoi.get().matCat?.b, che: window.xem.cauNoi.get().cheDoNhin, db: document.getElementById('dashboard').hidden }));
    check(hep.cat === 1 && hep.mc && hep.che === 'mat-cat' && !hep.db, `1180×820 (k1180) ở Mặt cắt: Dashboard hiện, vẫn cắt (${hep.cat}), giữ hai điểm, chế độ ${hep.che}`);
    await page.evaluate(() => document.querySelector('.db-dai__gap').click());
    await page.waitForSelector('.db-dai .db-td canvas', { timeout: 60_000 }).catch(() => {});
    check(await page.evaluate(() => !!document.querySelector('.db-dai.is-mo .db-td canvas')), 'k1180: mở dải dưới → bảng Trắc dọc có biểu đồ');
    await page.setViewportSize(VIEW_NGAM);
    await page.waitForFunction(() => window.xem.cauNoi.get().khung === 'k1440' && !!document.querySelector('.db-khung--k1440 .db-td'), null, { timeout: 30_000 });
    await settle(page, 6); await idle(page);
    const rong = await page.evaluate(() => ({ cat: window.xem.stage.renderer.clippingPlanes.length, mc: !!window.xem.cauNoi.get().matCat?.b }));
    check(rong.cat === 1 && rong.mc, `về 1680×860 (k1440): mặt cắt còn (${rong.cat}), bảng Trắc dọc ở panel dưới`);
    await bamChu('button.db-nav__m', 'Tổng quan');
    await page.waitForFunction(() => window.xem.cauNoi.get().phanHe === 'tong-quan', null, { timeout: 30_000 });
    await doiChe('3D', '3d');
    await page.evaluate(() => window.xem.home()); await settle(page, 8); await idle(page); await settle(page, 6);
    const cuoi = await matDat(), nhaCuoi = await nhaMesh(), cayCuoi = await cayMesh();
    const GIU = ['opacity', 'transparent', 'depthWrite', 'blending', 'blendSrc', 'blendDst', 'blendEquation'];
    const theoTen = new Map(); for (const m of base3d) if (!theoTen.has(m.ten)) theoTen.set(m.ten, m);
    let soSanh = 0, lech = [];
    for (const m of cuoi) {
      const g = base3d.find(b => b.uuid === m.uuid) ?? theoTen.get(m.ten);
      if (!g) continue;
      soSanh++;
      for (const f of GIU) if (m[f] !== g[f]) lech.push(`${m.ten}.${f}: ${g[f]} → ${m[f]}`);
    }
    check(soSanh > 3 && lech.length === 0, `3D cuối: ${soSanh} vật liệu mặt đất (cả ảnh vệ tinh) trả đúng opacity/transparent/depthWrite/blend${lech.length ? ' — LỆCH: ' + lech.slice(0, 6).join('; ') : ''}`);
    const anh0 = base3d.find(b => b.anh), anhCuoi = cuoi.filter(m => m.anh);
    check(anhCuoi.length > 0 && anhCuoi.every(m => GIU.every(f => m[f] === anh0[f])), `ảnh vệ tinh (${anhCuoi.length} ô): blending ${anh0.blending} → ${anhCuoi[0]?.blending}, như ban đầu`);
    check(nhaCuoi.n > 0 && nhaCuoi.hien === nhaCuoi.n, `nhà hiện lại (${nhaCuoi.hien}/${nhaCuoi.n})`);
    check(cayCuoi.n > 0 && cayCuoi.hien === cayCuoi.n, `cây hiện lại (${cayCuoi.hien}/${cayCuoi.n})`);
    const l = await page.evaluate(() => ({ cat: window.xem.stage.renderer.clippingPlanes.length, mc: window.xem.cauNoi.get().matCat, orto: !!window.xem.stage.camera.isOrthographicCamera, y: window.xem.stage.camera.position.y, che: window.xem.cauNoi.get().cheDoNhin, ph: window.xem.cauNoi.get().phanHe, co: window.xem.ngam.lopDangCo(), qh: window.xem.cauNoi.get().quyHoach }));
    check(await page.evaluate(() => window.xem.stage.sun.castShadow === true), '3D cuối: đổ bóng bật lại');
    check(l.che === '3d' && l.cat === 0 && l.mc === null, `3D cuối: chế độ ${l.che}, clippingPlanes ${l.cat}, matCat ${l.mc}`);
    check(!l.co.some(x => /^ngam-/.test(x) || (/^qh-/.test(x) && !(l.qh && x === 'qh-thiet-bi'))), `lopDangCo không còn ngam-/qh-: [${l.co.join(', ')}]`);
    check(!l.orto && l.y > 0, `camera phối cảnh, độ cao ${l.y.toFixed(1)} m (ban đầu ${camY0.toFixed(1)})`);

    // ---------- M. Cây, đèn ----------
    console.log('== M. Cây, đèn ==');
    check(meta.cayDen?.nguon === 'ifc', `meta.cayDen.nguon === 'ifc' (${meta.cayDen?.nguon})`);
    const dem = () => page.evaluate(() => {
      let ban = 0, mesh = 0, bat = 0, tat = 0;
      for (const t of Object.values(window.xem.tiles)) t?.forEachLoadedModel(sc => sc.traverse(o => {
        if (!o.isInstancedMesh || !o.layers.isEnabled(1)) return;
        if (sc.parent) { ban += o.count; mesh++; if (o.castShadow) bat++; else tat++; }
      }));
      const c = window.xem.stage.camera, d = c.position.distanceTo(window.xem.stage.controls.target);
      return { ban, mesh, bat, tat, dist: d, soCayBat: window.xem.stage.soCay.bat };
    });
    await page.evaluate(() => window.xem.home()); await settle(page, 8); await idle(page); await settle(page, 8);
    const xa2 = await dem();
    check(xa2.ban > 3000, `lớp cay-den: ${xa2.ban} cây/bụi (instance) trong ${xa2.mesh} mesh cây`);
    check(xa2.mesh > 0 && xa2.bat === 0 && !xa2.soCayBat, `toàn cảnh (cách ${Math.round(xa2.dist)} m): không mesh cây nào castShadow (${xa2.tat} tắt, ${xa2.bat} bật)`);
    await page.evaluate(() => window.xem.stage.flyTo({ x: -500, y: 100, dist: 300, pitch: 55, ms: 10 }));
    await settle(page, 10); await idle(page); await settle(page, 8);
    const gan = await dem();
    check(gan.dist < 1400 && gan.bat > 0 && gan.soCayBat, `bay gần (cách ${Math.round(gan.dist)} m): ${gan.bat}/${gan.mesh} mesh cây castShadow`);
    await page.evaluate(() => window.xem.home()); await settle(page, 6);

    // ---------- N. Làm đẹp ----------
    console.log('== N. Làm đẹp ==');
    const gio = await page.evaluate(() => window.xem.cauNoi.get().gio);
    check(gio === 8.5, `giờ mặc định ${gio} (8:30)`);
    await page.close();
    page = await moTrang(`${base}/`, { viewport: VIEW_NGAM, dsf: 2 });
    const pr = await page.evaluate(() => ({ dpr: window.devicePixelRatio, pr: window.xem.stage.renderer.getPixelRatio() }));
    check(pr.dpr === 2 && pr.pr <= 1.5, `deviceScaleFactor 2 → getPixelRatio() = ${pr.pr} (≤ 1,5)`);
    await page.close();
  }

  // ====================== O. Nhãn nổi (cần nhan.json trong bản dựng hiện hành) ======================
  const nhanJson = await fetch(`${base}/3d/songkhoai/nhan.json`).then(r => (r.ok ? r.json() : null), () => null);
  if (CHI_P || CHI_Q) { /* bỏ O */ } else if (!nhanJson?.nhan?.length) console.log('Bỏ qua O: bản dựng hiện hành chưa có nhan.json (dựng lại tile: node server/tiles/worker.mjs --du-an songkhoai --giu 30)');
  else {
    console.log('== O. Nhãn ==');
    const dsNhan = nhanJson.nhan;
    const loNhan = dsNhan.find(n => n.loai === 'lo'), tba = dsNhan.find(n => n.ten === 'Trạm biến áp 110 kV số 1');
    check(!!loNhan && !!tba, `nhan.json: ${dsNhan.length} nhãn, có lô CN và "Trạm biến áp 110 kV số 1" (${tba?.ma})`);
    page = await moTrang(`${base}/`, { viewport: WIDE });
    const dang = () => page.evaluate(() => [...document.querySelectorAll('.xm-nhan:not(.is-an)')].map(e => ({ loai: e.dataset.loai, ma: e.dataset.ma ?? null, ten: e.textContent })));
    const choDs = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120_000, polling: 300 });
    const bamLop = () => page.evaluate(() => document.querySelector('button[aria-label="Bật/tắt Nhãn"]').click());
    await idle(page);
    await page.evaluate(() => window.xem.home()); await settle(page, 8);
    await choDs(() => window.xem.nhan.ds() > 0);
    let d = await dang();
    check(d.length >= 10, `toàn cảnh: ${d.length} nhãn hiện (≥ 10)`);
    check(!d.some(x => x.loai === 'lo'), 'toàn cảnh: không có nhãn lô');
    check(d.some(x => x.ten === 'Cổng chính') && d.some(x => x.ten === 'Trục chính'), 'toàn cảnh: có "Cổng chính" và "Trục chính"');
    const hop = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].map(e => e.getBoundingClientRect());
      let chong = 0;
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i].left < r[j].right && r[j].left < r[i].right && r[i].top < r[j].bottom && r[j].top < r[i].bottom) chong++;
      return chong;
    });
    const cat = await page.evaluate(() => {
      const W = innerWidth, H = innerHeight;
      const panel = [...document.querySelectorAll('#dashboard .db-khung > *')].map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
      let ngoai = 0, che = 0;
      for (const e of document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')) {
        const r = e.getBoundingClientRect();
        if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) ngoai++;
        if (panel.some(p => r.left < p.right && p.left < r.right && r.top < p.bottom && p.top < r.bottom)) che++;
      }
      return { ngoai, che, cat: [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].filter(e => e.scrollWidth > e.clientWidth).length };
    });
    check(cat.ngoai === 0 && cat.che === 0, `toàn cảnh: ${cat.ngoai} nhãn tràn khung, ${cat.che} nhãn dưới panel Dashboard (${cat.cat} chữ bị cắt …)`);
    check(hop === 0, `toàn cảnh: ${hop} cặp chữ chồng nhau`);
    await page.screenshot({ path: path.join(OUT, 'dashboard-nhan.png'), timeout: 240_000 });

    // đứng yên: không đụng DOM khi camera không đổi
    const doi = await page.evaluate(() => new Promise(r => {
      const lop = document.querySelector('.xm-nhan-lop'); let n = 0;
      const mo = new MutationObserver(m => { n += m.length; });
      mo.observe(lop, { attributes: true, subtree: true, childList: true });
      setTimeout(() => { mo.disconnect(); r(n); }, 1500);
    }));
    check(doi === 0, `camera đứng yên 1,5 s: ${doi} thay đổi DOM trong lớp nhãn`);

    // gần một lô công nghiệp → có nhãn lô
    await page.evaluate(n => window.xem.stage.flyTo({ x: n.x, y: -n.z, dist: 300, pitch: 55, ms: 10 }), loNhan);
    await settle(page, 10);
    await choDs(() => document.querySelector('.xm-nhan--lo:not(.is-an)'));
    d = await dang();
    check(d.some(x => x.loai === 'lo' && x.ma === loNhan.ma), `bay gần lô ${loNhan.ma} (300 m): có nhãn lô (${d.filter(x => x.loai === 'lo').length} nhãn lô)`);

    // tắt / bật công tắc Nhãn
    await bamLop(); await settle(page, 6);
    check(await page.evaluate(() => window.xem.nhan.ds() === 0 && window.xem.nhan.tat() && window.xem.cauNoi.get().lopBat.nhan === false), 'tắt công tắc "Nhãn": xem.nhan.ds() === 0');
    await bamLop(); await settle(page, 6);
    await choDs(() => window.xem.nhan.ds() > 0);
    check(await page.evaluate(() => !window.xem.nhan.tat()), `bật lại: ${await page.evaluate(() => window.xem.nhan.ds())} nhãn`);

    // lớp nhãn không bắt chuột: cuộn / kéo bắt đầu trên ghim vẫn tới canvas, kéo không chọn
    const tamPin = ten => page.evaluate(t => {
      for (const e of document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')) if (e.textContent === t) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
      return null;
    }, ten);
    const kc = () => page.evaluate(() => { const st = window.xem.stage; return st.camera.position.distanceTo(st.controls.target); });
    await page.evaluate(() => window.xem.home()); await settle(page, 8);
    await choDs(() => window.xem.nhan.ds() > 0);
    check(await page.evaluate(() => getComputedStyle(document.querySelector('.xm-nhan-lop')).pointerEvents === 'none' && [...document.querySelectorAll('.xm-nhan__ten, .xm-nhan__cham')].every(e => getComputedStyle(e).pointerEvents === 'none')), 'lớp nhãn và mọi phần tử con: pointer-events: none');
    const pinCong = await tamPin('Cổng chính');
    check(!!pinCong, `toàn cảnh: thấy ghim "Cổng chính" ở (${Math.round(pinCong?.x)}, ${Math.round(pinCong?.y)})`);
    const d0 = await kc();
    await page.mouse.move(pinCong.x, pinCong.y);
    await page.mouse.wheel(0, -600);
    await page.waitForFunction(v => { const st = window.xem.stage; return Math.abs(st.camera.position.distanceTo(st.controls.target) - v) > 1; }, d0, { timeout: 30_000 });
    check((await kc()) < d0, `cuộn bánh xe trên ghim: khoảng cách camera ${Math.round(d0)} → ${Math.round(await kc())} m (zoom vào)`);
    await page.evaluate(() => window.xem.home()); await settle(page, 8);
    await choDs(() => window.xem.nhan.ds() > 0);
    const pinK = await tamPin('Cổng chính');
    const t0k = await camTarget(page);
    await page.mouse.move(pinK.x, pinK.y); await page.mouse.down(); await page.mouse.move(pinK.x + 40, pinK.y + 10, { steps: 4 }); await page.mouse.move(pinK.x + 120, pinK.y + 30, { steps: 6 }); await page.mouse.up();
    await settle(page, 6);
    const t1k = await camTarget(page);
    check(Math.hypot(t1k[0] - t0k[0], t1k[2] - t0k[2]) > 5, `kéo bắt đầu trên ghim: camera dịch ${Math.round(Math.hypot(t1k[0] - t0k[0], t1k[2] - t0k[2]))} m (kéo tới canvas)`);
    check(await page.evaluate(() => !window.xem.cauNoi.get().loChon && !window.xem.picked), 'kéo bắt đầu trên ghim: không chọn gì');

    // bấm ghim "Cổng chính" từ xa → bay tới điểm của nhãn (nhánh flyTo)
    await page.evaluate(() => window.xem.home()); await settle(page, 8);
    await choDs(() => window.xem.nhan.ds() > 0);
    const gong = dsNhan.find(n => n.loai === 'cong');
    const pinC = await tamPin('Cổng chính');
    const tC0 = await camTarget(page);
    check(Math.hypot(tC0[0] - gong.x, tC0[2] - gong.z) > 500, `toàn cảnh: camera cách Cổng chính ${Math.round(Math.hypot(tC0[0] - gong.x, tC0[2] - gong.z))} m (> 500)`);
    await page.mouse.click(pinC.x, pinC.y);
    await page.waitForFunction(g => { const t = window.xem.stage.controls.target; return Math.hypot(t.x - g.x, t.z - g.z) < 60; }, gong, { timeout: 60_000 });
    check(true, 'bấm ghim "Cổng chính" (chuột thật): camera bay tới điểm của nhãn (< 60 m)');

    // bấm ghim công trình từ xa → bay tới lô, chọn lô, sang Đất đai
    await page.evaluate(n => window.xem.stage.flyTo({ x: n.x, y: -n.z, dist: 500, pitch: 50, ms: 10 }), tba);
    await settle(page, 10); await idle(page); await settle(page, 6);
    await page.waitForFunction(m => !!window.xem.lo3d.tamLo(m), tba.ma, { timeout: 240_000 });
    await page.evaluate(n => window.xem.stage.flyTo({ x: n.x + 600, y: -n.z, dist: 1800, pitch: 50, ms: 10 }), tba); // lùi xa, ghim lệch khỏi tâm
    await settle(page, 12);
    await page.waitForFunction(() => [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].some(e => e.textContent === 'Trạm biến áp 110 kV số 1'), null, { timeout: 60_000, polling: 300 });
    const pinT = await tamPin('Trạm biến áp 110 kV số 1');
    const tT0 = await camTarget(page);
    check(Math.hypot(tT0[0] - tba.x, tT0[2] - tba.z) > 500, `lùi xa: camera cách ${tba.ten} ${Math.round(Math.hypot(tT0[0] - tba.x, tT0[2] - tba.z))} m (> 500)`);
    await page.mouse.click(pinT.x, pinT.y);
    await page.waitForFunction(m => window.xem.cauNoi.get().loChon?.ma === m, tba.ma, { timeout: 60_000 });
    await page.waitForFunction(g => { const t = window.xem.stage.controls.target; return Math.hypot(t.x - g.x, t.z - g.z) < 60; }, tba, { timeout: 60_000 });
    check(await page.evaluate(() => window.xem.cauNoi.get().phanHe === 'dat-dai'), `bấm ghim "${tba.ten}" từ xa: loChon.ma === ${tba.ma}, phanHe = dat-dai, camera tới điểm nhãn (< 60 m)`);
    await page.screenshot({ path: path.join(OUT, 'dashboard-nhan-chon.png'), timeout: 240_000 });

    // chế độ Ngầm: chỉ nhãn công trình (SwiftShader vẽ 15 lớp ngầm ở 2520 px rất chậm → hạ về cỡ H–N)
    await page.setViewportSize(VIEW_NGAM);
    await page.evaluate(() => window.xem.home()); await settle(page, 6);
    await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('ngam'));
    await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'ngam', null, { timeout: 30_000 });
    await settle(page, 10);
    await choDs(() => window.xem.nhan.ds() > 0);
    d = await dang();
    check(d.length > 0 && d.every(x => x.loai === 'cong-trinh'), `chế độ Ngầm: ${d.length} nhãn, đều là công trình`);
    await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d')); await settle(page, 6);

    // cửa sổ 1400 px (khung k1440): Dashboard vẫn hiện, nhãn vẫn chạy và tránh panel
    await page.setViewportSize({ width: 1400, height: 860 });
    await page.waitForFunction(() => window.xem.cauNoi.get().khung === 'k1440' && !!document.querySelector('.db-khung--k1440'), null, { timeout: 30_000 });
    await page.evaluate(() => window.xem.home()); await settle(page, 10);
    await choDs(() => window.xem.nhan.ds() > 0);
    await page.waitForTimeout(400); // doOChan hẹn 120 ms sau đổi bố cục
    await settle(page, 4);
    const o14 = await page.evaluate(() => {
      const panel = [...document.querySelectorAll('#dashboard .db-khung > *')].map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
      const ten = [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].map(e => e.getBoundingClientRect());
      return { db: document.getElementById('dashboard').hidden, n: window.xem.nhan.ds(), che: ten.filter(r => panel.some(p => r.left < p.right && p.left < r.right && r.top < p.bottom && p.top < r.bottom)).length };
    });
    check(!o14.db && o14.n >= 5 && o14.che === 0, `cửa sổ 1400 px (k1440, Dashboard hiện): ${o14.n} nhãn, ${o14.che} nhãn dưới panel`);
    await page.close();

    // bản dựng cũ không có nhan.json (máy chủ trả 404 như bản ≤ v40): chạy như trước, không lỗi, không toast
    page = await moTrang(`${base}/`, {
      viewport: VIEW_NGAM, boQuaLoi: /404/,
      truoc: p => p.route('**/nhan.json', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"loi":"khong-co"}' })),
    });
    await idle(page); await settle(page, 10);
    check(await page.evaluate(() => window.xem.error === null && window.xem.nhan.ds() === 0 && !document.querySelector('.xm-nhan-lop') && document.getElementById('toast').hidden), 'không có nhan.json (404): trang chạy, không nhãn, không toast');
    await page.close();
  }

  // ====================== P. Tài sản & BIM (cần tai-san/danh-muc.json trong bản dựng hiện hành) ======================
  const dmTs = await fetch(`${base}/3d/songkhoai/tai-san/danh-muc.json`).then(r => (r.ok ? r.json() : null), () => null);
  if (CHI_HN || CHI_O || CHI_Q) { /* bỏ P */ } else if (!dmTs?.taiSan?.length) console.log('Bỏ qua P: bản dựng hiện hành chưa có tai-san/danh-muc.json (dựng lại tile: node server/tiles/worker.mjs --du-an songkhoai --giu 30)');
  else {
    console.log(`\n== P. Tài sản & BIM (v${meta.rev}, cửa sổ ${VIEW_NGAM.width}×${VIEW_NGAM.height}) ==`);
    const CAO_DO_GOC = Number.isFinite(meta.caoDoGoc) ? meta.caoDoGoc : 2.1;
    page = await moTrang(`${base}/`, { viewport: VIEW_NGAM });
    const yeuCauGlb = []; // mọi yêu cầu GLB của khung BIM (bộ đệm resource timing của trình duyệt đầy vì tile nên không dùng được)
    page.on('request', r => { const u = new URL(r.url()).pathname; if (/\.glb$/.test(u) && /\/bim\//.test(u)) yeuCauGlb.push(u); });
    const ttP = () => page.evaluate(() => { const t = window.xem.cauNoi.get(); return { dt: t.doiTuongChon, ph: t.phanHe, bim: t.bimMo }; });
    const camP = (x, y, z, cao, lui) => page.evaluate(([x, y, z, cao, lui]) => {
      const st = window.xem.stage, c = st.camera;
      st._fly?.done(); c.position.set(x + lui * 0.3, y + cao, z + lui); st.controls.target.set(x, y, z); st.controls.update(); c.updateMatrixWorld();
    }, [x, y, z, cao, lui]);
    const manHinhP = ([x, y, z]) => page.evaluate(([x, y, z]) => {
      const st = window.xem.stage, v = st.camera.position.clone().set(x, y, z).project(st.camera), r = st.renderer.domElement.getBoundingClientRect();
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    }, [x, y, z]);
    const yCanh = v => (Number.isFinite(v?.[2]) ? v[2] : CAO_DO_GOC) - CAO_DO_GOC; // cao độ IFC → y cảnh
    /** Chờ thẻ tài sản của khoá k nạp xong (hết "Đang tải…"). */
    const choThe = k => page.waitForFunction(k => {
      const e = document.querySelector('.db-ts'), d = window.xem.cauNoi.get().doiTuongChon;
      return !!e && !e.querySelector('.db-ts__tai') && !!e.querySelector('.db-li__d') && d?.khoa === k;
    }, k, { timeout: 60_000 });
    /** Chữ thẻ (textContent: không bị text-transform), bỏ dòng Mã IFC. */
    const chuThe = () => page.evaluate(() => {
      const e = document.querySelector('.db-ts'); if (!e) return null;
      const c = e.cloneNode(true);
      for (const d of c.querySelectorAll('.db-li__d')) if (/^Mã IFC/.test(d.querySelector('.db-li__nhan')?.textContent ?? '')) d.remove();
      return c.textContent;
    });
    const boChonP = async () => { await page.evaluate(() => window.xem.cauNoi.lenh.chonDoiTuong(null)); await page.waitForFunction(() => window.xem.cauNoi.get().doiTuongChon === null && !document.querySelector('.db-ts'), null, { timeout: 15_000 }); };
    const nghi = async () => { await settle(page, 4); await idle(page); await settle(page, 6); };

    await idle(page); await settle(page, 6);
    await page.waitForFunction(() => !!window.xem.taiSan, null, { timeout: 60_000 });
    // đèn / cây có bản sao trong lớp cay-den (bộ dựng bỏ bản nằm trong nước / trên đường): khoá mục danh mục có instance đèn / thân cây
    // của các ô tat-ca đã nạp cách ≤ 1,5 m (vị trí instance lệch tâm hình vài dm do bộ ghi glTF đặt tâm hình) — ứng viên của P.2
    const coTrongLop = await page.evaluate(() => {
      const x = window.xem, M = x.stage.camera.matrixWorld.constructor, V = x.stage.camera.position.constructor, mm = new M(), p = new V();
      const ra = { den: [], cay: [] };
      x.tiles['tat-ca'].forEachLoadedModel(sc => {
        sc.updateMatrixWorld(true);
        sc.traverse(o => {
          if (!o.isInstancedMesh) return;
          const vl = o.material?.name;
          if (vl !== 'den' && !(vl === 'cay' && /^Thân/.test(o.name))) return;
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld); p.setFromMatrixPosition(mm);
            const m = x.taiSan.timGan(p.x, -p.z, [vl], 1.5);
            if (m) ra[vl].push(m.k);
          }
        });
      });
      return { den: [...new Set(ra.den)], cay: [...new Set(ra.cay)] };
    });
    console.log(`  · bản sao trong lớp cay-den (ô đã nạp, toàn cảnh): ${coTrongLop.den.length} đèn, ${coTrongLop.cay.length} cây khớp danh mục`);
    const chiTietP = {};
    for (const b of ['chieu-sang', 'cay-xanh']) chiTietP[b] = await fetch(`${base}/3d/songkhoai/tai-san/chi-tiet-${b}.json`).then(r => r.json());
    // ---- P.1 ----
    const p1 = await page.evaluate(() => ({ n: window.xem.taiSan.ds.length, homNay: window.xem.cauNoi.get().taiSan?.homNay }));
    check(p1.n > 5000, `P.1 xem.taiSan.ds.length = ${p1.n} (> 5000)`);
    check(p1.homNay === ngayVietNam(meta.ngayDung), `P.1 cauNoi.taiSan.homNay = ${p1.homNay} = ngày dựng giờ Việt Nam (${meta.ngayDung})`);

    // ---- P.2 / P.3 ----
    const LOAI_P = ['den', 'van', 'ho-ga', 'rmu', 'tba', 'tru-cuu-hoa', 'cay', 'kenh'];
    const soMoBim = { lan: [] };
    /** Mở khung BIM của thẻ đang hiện → ms tới sanSang (null: quá hạn). */
    const moBimP = async (han = 120_000) => {
      const t0 = Date.now();
      await page.evaluate(() => { const b = document.querySelector('.db-ts__bim'); if (!b || b.disabled) throw new Error('nút BIM không bấm được'); b.click(); });
      const ok = await page.waitForFunction(() => window.xem.bim.sanSang(), null, { timeout: han, polling: 50 }).then(() => true, () => false);
      return ok ? Date.now() - t0 : null;
    };
    const dongBimP = async () => {
      await page.evaluate(() => document.querySelector('.db-bim__dong').click());
      await page.waitForFunction(() => !document.querySelector('.db-bim') && !window.xem.stage.dangTamDung, null, { timeout: 15_000 });
    };
    const dataTep = () => page.evaluate(() => document.querySelector('.db-bim__vung')?.dataset.tep ?? null);
    /** Điểm cao nhất mặt đất / mặt lô dưới (x, zCảnh) (bỏ đèn, cây, dấu chọn) → y | null. */
    const matDuoi = (x, z, boQua = ['den', 'cay']) => page.evaluate(([x, z, boQua]) => {
      const t = window.xem, R = t.stage._ray(0, 0).constructor, ray = new R();
      ray.set({ x, y: 500, z }, { x: 0, y: -1, z: 0 });
      const ds = [t.tiles['tat-ca']?.group, t.tiles.lo?.group, t.tiles['mat-phang']?.group].filter(Boolean);
      const h = ray.intersectObjects(ds, true).find(h => h.object.visible !== false && !boQua.includes(h.object.material?.name));
      return h ? { y: h.point.y, vl: h.object.material?.name ?? null } : null;
    }, [x, z, boQua]);
    const dauChonY = () => page.evaluate(() => { const g = window.xem.stage.scene.getObjectByName('_tai-san-chon'); return g ? g.position.y : null; });

    for (const loai of LOAI_P) {
      const trongLop = coTrongLop[loai] ? new Set(coTrongLop[loai]) : null;
      const ungVien = dmTs.taiSan.filter(m => m.l === loai && m.s === 'da-lam' && (!trongLop || trongLop.has(m.k)));
      check(ungVien.length > 0, `P.2 [${loai}] có mục đã làm (${ungVien.length})`);
      if (!ungVien.length) continue;
      const chonBam = loai === 'den' || loai === 'cay' || loai === 'kenh';
      let muc = null, ketQua = null;
      for (const m of ungVien.slice(0, chonBam ? 5 : 1)) {
        await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), m.k);
        await choThe(m.k);
        if (!chonBam) { muc = m; break; }
        // chọn bằng bấm điểm màn hình: bỏ chọn, nhìn dốc xuống, bấm hình chiếu của v + 1 m (kênh: điểm trong vành)
        await boChonP();
        let diem;
        if (loai === 'kenh') {
          const [x0, y0] = pointInRing(m.v[0], m.v[1], m.vanh) ? m.v : (() => { // điểm trong vành gần tâm hộp nhất
            const xs = m.vanh.map(p => p[0]), ys = m.vanh.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            let tot = null;
            for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
              const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 40, y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 40;
              if (pointInRing(x, y, m.vanh) && (!tot || Math.hypot(x - cx, y - cy) < Math.hypot(tot[0] - cx, tot[1] - cy))) tot = [x, y];
            }
            return tot;
          })();
          diem = [x0, 0, -y0];
          await camP(diem[0], diem[1], diem[2], 120, 30);
        } else {
          // v[2] của cột đèn là đáy móng (~1 m dưới mặt đất): lấy cao độ mặt đất zMat của chi tiết; nhắm v + 1 m trên mặt đất (cây) / + 4 m (thân cột đèn)
          const zMat = chiTietP[m.b]?.[m.k]?.zMat;
          const nen = Math.max(yCanh(m.v), Number.isFinite(zMat) ? zMat - CAO_DO_GOC : -Infinity);
          diem = [m.v[0], nen + (loai === 'den' ? 4 : 1), -m.v[1]];
          await camP(diem[0], diem[1], diem[2], 6, 26); // nhìn gần ngang: tia qua thân cột / thân cây
        }
        await nghi();
        let [px, py] = await manHinhP(diem);
        if (loai !== 'kenh') { // cột đèn một cần nằm lệch tâm hộp bao IFC (v) ~0,85 m (≈ 25 px ở 26 m): dò quanh hình chiếu (≤ 48 px) điểm ảnh có tia trúng mesh đèn / cây của chính mục này
          const tot = await page.evaluate(([px, py, vl, k]) => {
            const t = window.xem;
            for (let r = 0; r <= 48; r += 3) for (let a = 0; a < (r ? 24 : 1); a++) {
              const x = px + r * Math.cos(a * Math.PI / 12), y = py + r * Math.sin(a * Math.PI / 12);
              const h = t.stage._ray(x, y).intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
              if (h?.object.material?.name === vl && t.taiSan.timGan(h.point.x, -h.point.z, [vl], 3)?.k === k) return [x, y];
            }
            return null;
          }, [px, py, loai, m.k]);
          if (tot) [px, py] = tot;
        }
        await page.evaluate(([x, y]) => window.xem.pick(x, y), [px, py]);
        await settle(page, 4);
        const t = await ttP();
        if (t.dt?.khoa === m.k) { muc = m; ketQua = { px, py }; break; }
        console.log(`  · [${loai}] ${m.k}: bấm (${Math.round(px)}, ${Math.round(py)}) → ${t.dt?.khoa ?? t.dt?.cls ?? 'không chọn'} — thử mục kế`);
      }
      check(!!muc, `P.2 [${loai}] ${chonBam ? `bấm điểm màn hình → doiTuongChon.khoa === ${muc?.k}${ketQua ? ` (${Math.round(ketQua.px)}, ${Math.round(ketQua.py)})` : ''}` : `bayToiTaiSan(${muc?.k}) → .db-ts`}`);
      if (!muc) continue;
      if (chonBam) await choThe(muc.k);
      if (chonBam && ketQua) {
        // màn Đất đai & Quy hoạch chỉ chọn lô: cùng điểm bấm (ở màn Tài sản chọn được mục này) không chọn tài sản, không mở thẻ
        const phanHeP = await page.evaluate(() => window.xem.cauNoi.get().phanHe);
        await page.keyboard.press('Escape'); // bỏ chọn (không đóng khung BIM: chưa mở)
        await page.waitForFunction(() => window.xem.cauNoi.get().doiTuongChon === null, null, { timeout: 15_000 });
        await page.evaluate(() => window.xem.cauNoi.set({ phanHe: 'dat-dai' }));
        await page.evaluate(([x, y]) => window.xem.pick(x, y), [ketQua.px, ketQua.py]);
        await settle(page, 4);
        const dd = await page.evaluate(() => ({ dt: window.xem.cauNoi.get().doiTuongChon, the: !!document.querySelector('.db-ts'), ph: window.xem.cauNoi.get().phanHe }));
        check(dd.dt === null && !dd.the && dd.ph === 'dat-dai', `P.2 [${loai}] Đất đai: bấm cùng điểm → không chọn tài sản (doiTuongChon ${dd.dt?.khoa ?? null}), không mở thẻ`);
        await page.keyboard.press('Escape'); // bỏ lô (nếu tia rơi xuống lô dưới điểm bấm)
        await page.evaluate(ph => window.xem.cauNoi.set({ phanHe: ph, loChon: null }), phanHeP);
        await page.evaluate(([x, y]) => window.xem.pick(x, y), [ketQua.px, ketQua.py]);
        await choThe(muc.k);
      }
      const chu = await chuThe();
      check(chu.includes('Thông số (IFC)') && chu.includes('minh hoạ'), `P.2 [${loai}] thẻ có "Thông số (IFC)" và "minh hoạ"`);
      const sai = ['-1', '-9999', 'NaN', 'undefined'].filter(c => chu.includes(c));
      check(sai.length === 0, `P.2 [${loai}] thẻ không chứa -1 / -9999 / NaN / undefined${sai.length ? ' — CÓ: ' + sai.join(', ') + ' trong: ' + chu.replace(/\s+/g, ' ').slice(0, 400) : ''}`);
      // dấu chọn: vòng chân đèn / gốc cây, lớp phủ mặt nước — không chìm / không nổi > 1 m
      if (loai === 'den' || loai === 'kenh') {
        const yDau = await dauChonY();
        const nen = await matDuoi(loai === 'kenh' ? (await page.evaluate(() => window.xem.stage.controls.target.x)) : muc.v[0], loai === 'kenh' ? (await page.evaluate(() => window.xem.stage.controls.target.z)) : -muc.v[1], loai === 'kenh' ? ['den', 'cay'] : ['den', 'cay']);
        const lech = yDau != null && nen ? yDau - nen.y : null;
        console.log(`  · [${loai}] dấu chọn y ${yDau?.toFixed(2)}, mặt dưới (${nen?.vl}) y ${nen?.y.toFixed(2)} → lệch ${lech?.toFixed(2)} m`);
        check(lech != null && Math.abs(lech) <= 1, `P.2 [${loai}] ${loai === 'den' ? 'vòng chân cột' : 'lớp phủ mặt nước'} cách mặt dưới ${lech?.toFixed(2)} m (≤ 1 m)`);
        if (loai === 'den') await camP(muc.v[0], yCanh(muc.v), -muc.v[1], 14, 22); else await camP(muc.v[0], 0, -muc.v[1], 260, 160);
        await nghi();
        await page.screenshot({ path: path.join(OUT, loai === 'den' ? 'tai-san-vong.png' : 'tai-san-nuoc.png'), timeout: 240_000 });
      }
      // ---- P.3: khung BIM ----
      const ms = await moBimP();
      check(ms != null, `P.3 [${loai}] bấm "Xem mô hình BIM" → sanSang sau ${ms} ms${ms != null && ms > 10_000 ? ' (CẢNH BÁO: > 10 s, SwiftShader)' : ''}`);
      if (ms == null) { await page.evaluate(() => window.xem.cauNoi.lenh.dongBim()); continue; }
      soMoBim.lan.push([loai, ms]);
      const tep = await dataTep();
      check(loai === 'cay' ? tep === 'cay' : /\/bim\//.test(tep ?? ''), `P.3 [${loai}] data-tep = ${tep}`);
      if (loai === 'den') {
        const s0 = await page.evaluate(() => ({ dung: window.xem.stage.dangTamDung, n: window.xem.soKhung }));
        await settle(page, 30);
        const s1 = await page.evaluate(() => window.xem.soKhung);
        check(s0.dung === true && s1 === s0.n, `P.3 khung BIM mở: stage.dangTamDung ${s0.dung}, xem.soKhung ${s0.n} → ${s1} sau 30 khung`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('.db-bim'), null, { timeout: 15_000 });
        await settle(page, 10);
        const e1 = await page.evaluate(() => ({ k: window.xem.cauNoi.get().doiTuongChon?.khoa, n: window.xem.soKhung, dung: window.xem.stage.dangTamDung }));
        check(e1.k === muc.k && e1.n > s1 && !e1.dung, `P.3 Esc → khung đóng, doiTuongChon còn (${e1.k}), soKhung tăng lại (${s1} → ${e1.n})`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.xem.cauNoi.get().doiTuongChon === null, null, { timeout: 15_000 }).catch(() => {});
        check((await ttP()).dt === null, 'P.3 Esc lần hai → doiTuongChon === null');
        // mở lại cùng loại: GLB trong bộ đệm, một renderer cả phiên
        await page.evaluate(k => window.xem.cauNoi.lenh.chonTaiSan(k), muc.k);
        await choThe(muc.k);
        const ms2 = await moBimP();
        const soR = await page.evaluate(() => window.xem.bim.soRenderer());
        const glbTai = yeuCauGlb.filter(u => u === tep).length;
        soMoBim.moLai = ms2;
        console.log(`  · mở lại khung BIM cùng loại: ${ms2} ms (lần đầu ${ms} ms)${ms2 != null && ms2 >= 1000 ? ' — ≥ 1 000 ms do SwiftShader, đo trên M1' : ''}`);
        check(ms2 != null && soR === 1 && glbTai === 1, `P.3 mở lại cùng loại: sanSang sau ${ms2} ms, 1 WebGLRenderer khung BIM (${soR}), GLB tải 1 lần (${glbTai})`);
        await dongBimP();
      } else {
        check(await page.evaluate(() => window.xem.stage.dangTamDung === true), `P.3 [${loai}] cảnh tạm dừng khi khung mở`);
        await dongBimP();
        check(true, `P.3 [${loai}] ✕ → khung đóng, cảnh chạy lại`);
      }
      await boChonP();
    }
    // TBA 110 kV (lô HT-08): khung BIM mở GLB công trình của thư viện
    await page.evaluate(() => window.xem.cauNoi.lenh.bayToiTaiSan('lo:HT-08'));
    await choThe('lo:HT-08');
    const msHt = await moBimP();
    const tepHt = await dataTep();
    check(msHt != null && /\/mo-hinh\//.test(tepHt ?? ''), `P.3 [lo:HT-08] khung BIM: data-tep ${tepHt}, sanSang sau ${msHt} ms`);
    if (msHt != null) await dongBimP(); else await page.evaluate(() => window.xem.cauNoi.lenh.dongBim());
    await boChonP();
    if (await page.evaluate(() => window.xem.cauNoi.get().loChon)) await page.evaluate(() => window.xem.cauNoi.set({ loChon: null, phanHe: 'tong-quan' }));

    // ---- P.10: thẻ công trình XLNT có nhóm "Quan trắc nước thải tự động" (thật, amatavn.com) + "Số đo trực tuyến" (minh hoạ); lô khác thì không ----
    const nhomThe = () => page.evaluate(() => [...document.querySelectorAll('.db-ts .db-ts__nhom')].map(n => ({
      ten: n.querySelector('.db-ts__ntt')?.textContent ?? '', chip: n.querySelector('.db-ts__nguon')?.textContent ?? '', mh: !!n.querySelector('.db-ts__nguon--mh'),
      dong: [...n.querySelectorAll('.db-li__d')].map(d => d.textContent),
    })));
    for (const maXl of ['HT-04', 'HT-01']) {
      await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), `lo:${maXl}`);
      await choThe(`lo:${maXl}`);
      const ng = await nhomThe();
      const qt = ng.find(g => g.ten === 'Quan trắc nước thải tự động'), sd = ng.find(g => g.ten === 'Số đo trực tuyến');
      check(!!qt && qt.chip === 'amatavn.com' && !qt.mh && qt.dong.some(d => d.includes('16.000 m³/ngày')), `P.10 [lo:${maXl}] nhóm "Quan trắc nước thải tự động": chip "${qt?.chip}", ${qt?.dong.length} dòng, có 16.000 m³/ngày`);
      check(!!sd && sd.chip === 'minh hoạ' && sd.mh && sd.dong.some(d => /^COD/.test(d)) && sd.dong.some(d => /^Cập nhật lần cuối/.test(d)), `P.10 [lo:${maXl}] nhóm "Số đo trực tuyến": chip "${sd?.chip}" (minh hoạ), ${sd?.dong.length} dòng`);
      const chuQt = await chuThe();
      check(!/QCVN|Sở TN|camera/i.test(chuQt), `P.10 [lo:${maXl}] thẻ không nêu QCVN / Sở / camera`);
      await boChonP();
    }
    await page.evaluate(() => window.xem.cauNoi.lenh.bayToiTaiSan('lo:HT-08'));
    await choThe('lo:HT-08');
    check(!(await nhomThe()).some(g => g.ten === 'Quan trắc nước thải tự động' || g.ten === 'Số đo trực tuyến'), 'P.10 [lo:HT-08] lô không phải XLNT: không có nhóm quan trắc nước thải');
    await boChonP();

    // ---- P.7: kênh nhiều phần (số đo cả phần tử, thước = mô hình), bấm phần phụ; đèn có "Lần thay bóng" ----
    const dongThe = nhan => page.evaluate(n => [...document.querySelectorAll('.db-ts .db-li__d')].find(d => d.querySelector('.db-li__nhan')?.textContent === n)?.querySelector('.db-li__gt')?.textContent ?? null, nhan);
    const soVN = t => (t == null ? null : Number(t.replace(/[^\d,]/g, '').replace(',', '.')));
    const ctNuoc = await fetch(`${base}/3d/songkhoai/tai-san/chi-tiet-mat-nuoc.json`).then(r => r.json());
    const kenh8 = dmTs.taiSan.find(m => m.b === 'mat-nuoc' && m.ten === 'Kênh 8');
    check(!!kenh8 && Array.isArray(kenh8.vanhPhu) && kenh8.vanhPhu.length >= 1, `P.7 Kênh 8 có vanhPhu (${kenh8?.vanhPhu?.length ?? 0} phần phụ)`);
    if (kenh8) {
      await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), kenh8.k);
      await choThe(kenh8.k);
      // bay tới kênh nhiều phần: đích camera (Đông, Bắc) phải nằm trong một vành của kênh, không phải tâm hộp bao chung (đất trống)
      const dichK = await page.evaluate(() => { const t = window.xem.stage.controls.target; return [t.x, -t.z]; });
      const trongK = [kenh8.vanh, ...kenh8.vanhPhu].some(r => pointInRing(dichK[0], dichK[1], r));
      check(trongK, `P.7 bay tới Kênh 8: đích camera (${dichK.map(v => v.toFixed(0)).join('; ')}) nằm trên mặt nước của kênh`);
      const dtChu = await dongThe('Diện tích'), ktChu = await dongThe('Kích thước');
      const ktDung = ktHienThi(ctNuoc[kenh8.k]?.kt);
      check(soVN(dtChu) > 12_000, `P.7 thẻ Kênh 8: Diện tích ${dtChu} (> 12.000 m² — cả phần tử, không chỉ phần lớn nhất)`);
      check(ktChu != null && ktChu === ktDung, `P.7 thẻ Kênh 8: Kích thước ${ktChu} = chiTiet.kt ${ktDung}`);
      const msK = await moBimP();
      if (msK == null) { check(false, 'P.7 khung BIM Kênh 8 không sẵn sàng'); await page.evaluate(() => window.xem.cauNoi.lenh.dongBim()); } else {
        const th = await page.evaluate(() => ({ x: document.querySelector('.db-bim__thuoc--x')?.textContent, y: document.querySelector('.db-bim__thuoc--y')?.textContent,
          z: document.querySelector('.db-bim__thuoc--z')?.textContent, kt: document.querySelector('.db-bim__kt b')?.textContent ?? null }));
        const ktm = ctNuoc[kenh8.k].kt.map(v => ktHienThi([v, v, v]).split(' × ')[0] + ' m');
        check(th.x === ktm[0] && th.y === ktm[1] && th.z === ktm[2] && th.kt === ktChu,
          `P.7 khung BIM Kênh 8: thước (hộp bao GLB không co giãn) ${th.x} / ${th.y} / ${th.z} = Kích thước thẻ ${ktChu} (bảng phải ${th.kt})`);
        await page.evaluate(() => {
          const n = document.querySelector('button.db-bim__nut[aria-label="Tự xoay"]');
          if (n?.getAttribute('aria-pressed') === 'true') n.click();
          document.querySelector('button.db-bim__nut[aria-label="Đặt lại góc nhìn"]')?.click();
        });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(OUT, 'bim-kenh-8.png'), timeout: 240_000 });
        await dongBimP();
      }
      await boChonP();
    }
    // bấm vào phần phụ của kênh nhiều phần → chọn kênh đó (thử các kênh nhiều phần, điểm trong vành phụ gần tâm vành nhất)
    const diemTrong = r => {
      const xs = r.map(p => p[0]), ys = r.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      let tot = null;
      for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
        const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 40, y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 40;
        if (pointInRing(x, y, r) && (!tot || Math.hypot(x - cx, y - cy) < Math.hypot(tot[0] - cx, tot[1] - cy))) tot = [x, y];
      }
      return tot;
    };
    let p7 = null;
    const nhieuPhan = dmTs.taiSan.filter(m => m.b === 'mat-nuoc' && Array.isArray(m.vanhPhu));
    for (const m of nhieuPhan) {
      for (const r of m.vanhPhu) {
        const d = diemTrong(r);
        if (!d || pointInRing(d[0], d[1], m.vanh)) continue;
        await camP(d[0], 0, -d[1], 120, 30); await nghi();
        const [px, py] = await manHinhP([d[0], 0, -d[1]]);
        await page.evaluate(([x, y]) => window.xem.pick(x, y), [px, py]);
        await settle(page, 4);
        const k = (await ttP()).dt?.khoa ?? null;
        if (k === m.k) { p7 = { m, d }; break; }
        console.log(`  · [kênh phần phụ] ${m.ten}: bấm (${d.map(v => v.toFixed(0))}) → ${k ?? 'không chọn'} — thử phần kế`);
        await boChonP().catch(() => {});
      }
      if (p7) break;
    }
    check(!!p7, `P.7 bấm điểm trong phần phụ (vanhPhu) của kênh nhiều phần → chọn đúng kênh${p7 ? ` (${p7.m.ten}, ${p7.d.map(v => v.toFixed(0)).join('; ')})` : ` (${nhieuPhan.length} kênh nhiều phần)`}`);
    if (p7) await boChonP();
    // đèn có lần thay bóng
    const denThay = Object.entries(chiTietP['chieu-sang']).find(([, c]) => typeof c?.hoSo?.den?.lanThayBong === 'string')?.[0];
    check(!!denThay, `P.7 có đèn có hoSo.den.lanThayBong (${denThay})`);
    if (denThay) {
      await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), denThay);
      await choThe(denThay);
      const ngay = chiTietP['chieu-sang'][denThay].hoSo.den.lanThayBong.split('-').reverse().join('/');
      const lt = await dongThe('Lần thay bóng');
      check(lt === ngay, `P.7 thẻ đèn ${denThay}: "Lần thay bóng" ${lt} (= ${ngay})`);
      await boChonP();
    }

    // ---- P.4: cây ước tính (không có trong danh mục) không chọn được ----
    await page.evaluate(() => window.xem.home()); await nghi();
    /** Gốc các instance cây (mesh vật liệu 'cay' có thân: bỏ bụi) của các ô tat-ca đang hiện, không có cây danh mục trong 3 m. */
    const cayUoc = await page.evaluate(() => {
      const x = window.xem, M = x.stage.camera.matrixWorld.constructor, V = x.stage.camera.position.constructor, m = new M(), p = new V(), out = [];
      x.tiles['tat-ca'].forEachLoadedModel(sc => {
        if (!sc.parent) return;
        sc.updateMatrixWorld(true);
        sc.traverse(o => {
          if (!o.isInstancedMesh || o.material?.name !== 'cay') return;
          o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          if (bb.max.x - bb.min.x > 1.5) return; // tán (cây và bụi dùng chung) — lấy thân: chỉ cây có thân
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); p.setFromMatrixPosition(m);
            if (x.taiSan.timGan(p.x, -p.z, ['cay'], 3) === null) out.push([p.x, p.y, p.z, bb.max.y * m.elements[5]]);
          }
        });
      });
      return out;
    });
    console.log(`  · ${cayUoc.length} cây có thân không thuộc danh mục (cây ước tính) trong các ô đang nạp`);
    let p4 = null;
    for (const [x, y, z, h] of cayUoc.slice(0, 8)) {
      await camP(x, y, z, 30, 10); await nghi();
      // lại tìm đúng instance quanh (x, z) sau khi ô chi tiết nạp; bấm điểm giữa tán (đỉnh thân + 1,5 m)
      const diem = [x, y + h + 1.5, z];
      const [sx, sy] = await manHinhP(diem);
      const trung = await page.evaluate(([sx, sy]) => {
        const t = window.xem, r = t.stage._ray(sx, sy), hh = r.intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
        return hh ? { vl: hh.object.material?.name ?? null, gan: t.taiSan.timGan(hh.point.x, -hh.point.z, ['cay'], 3)?.k ?? null } : null;
      }, [sx, sy]);
      if (trung?.vl !== 'cay' || trung.gan) continue;
      await page.evaluate(([sx, sy]) => window.xem.pick(sx, sy), [sx, sy]);
      await settle(page, 6);
      p4 = { x, z, sx, sy, dt: (await ttP()).dt, the: await page.evaluate(() => !!document.querySelector('.db-ts')) };
      break;
    }
    check(!!p4, 'P.4 tìm được cây ước tính có tán trúng tia trong khung nhìn');
    if (p4) check(!p4.the && p4.dt === null, `P.4 bấm tán cây ước tính (${p4.x.toFixed(0)}, ${(-p4.z).toFixed(0)}) → không thẻ, doiTuongChon null`);

    // ---- P.5: màn 11 ----
    await page.evaluate(() => window.xem.home()); await nghi();
    await page.evaluate(() => window.xem.cauNoi.set({ phanHe: 'tai-san' }));
    await page.waitForSelector('.db-bt__d', { timeout: 60_000 });
    await settle(page, 4);
    const tk = thongKeTaiSan(dmTs.taiSan, dmTs.homNay);
    const soChieuSang = dmTs.taiSan.filter(m => m.b === 'chieu-sang').length;
    const p5 = await page.evaluate(() => ({
      kpi: [...document.querySelectorAll('.db-kpi__o')].find(e => e.querySelector('.db-kpi__nhan')?.textContent === 'Tổng tài sản')?.querySelector('.db-kpi__so')?.textContent ?? null,
      cs: [...document.querySelectorAll('.db-tn:not(.db-tn--2):not(.db-tn--la)')].find(e => e.querySelector('.db-tn__ten')?.textContent === 'Chiếu sáng')?.querySelector('.db-tn__so')?.textContent ?? null,
    }));
    check(p5.kpi === fmtSo(tk.tong), `P.5 KPI "Tổng tài sản" = ${p5.kpi} (thongKeTaiSan.tong ${tk.tong})`);
    check(p5.cs === fmtSo(soChieuSang, 0), `P.5 cây danh mục: "Chiếu sáng" ${p5.cs} (= ${soChieuSang} mục chieu-sang)`);
    const phuBt = await page.evaluate(() => document.querySelector('.db-bt .db-panel__phu')?.textContent ?? '');
    check(phuBt.endsWith('· minh hoạ'), `P.5 tiêu đề phụ "Lịch bảo trì": "${phuBt}" (ghi minh hoạ)`);
    const dau = dsSapHan(dmTs.taiSan, dmTs.homNay, 1)[0];
    const tg0 = await camTarget(page);
    await page.evaluate(() => document.querySelector('.db-bt__d').click());
    await page.waitForFunction(k => window.xem.cauNoi.get().doiTuongChon?.khoa === k, dau.k, { timeout: 30_000 }).catch(() => {});
    await page.waitForFunction(t => { const v = window.xem.stage.controls.target; return Math.hypot(v.x - t[0], v.z - t[2]) > 10 && !window.xem.stage._fly; }, tg0, { timeout: 60_000 }).catch(() => {});
    const tg1 = await camTarget(page);
    const kd = (await ttP()).dt?.khoa;
    check(kd === dau.k && Math.hypot(tg1[0] - tg0[0], tg1[2] - tg0[2]) > 10, `P.5 bấm dòng đầu "Sắp đến hạn bảo trì" (${dau.k}, ${dau.l}) → doiTuongChon.khoa ${kd}, camera dời ${Math.hypot(tg1[0] - tg0[0], tg1[2] - tg0[2]).toFixed(0)} m`);
    await page.screenshot({ path: path.join(OUT, 'dashboard-tai-san.png'), timeout: 240_000 });
    // ---- P.5b: bộ lọc bộ môn dạng nút thả; Ngầm bỏ cây trong cảnh và 3 nhóm không phải hạ tầng ngầm khỏi cây + nút thả ----
    const NHOM_NOI = ['Cây xanh', 'Kênh, hồ', 'Công trình hạ tầng'];
    const nhomCay = () => page.evaluate(() => [...document.querySelectorAll('.db-ts-cay__ds > div > .db-tn .db-tn__ten')].map(e => e.textContent));
    const tuyChon = () => page.evaluate(() => [...document.querySelectorAll('.db-ts-bm__o .db-ts-bm__ten')].map(e => e.textContent));
    const nutBm = () => page.evaluate(() => { const n = document.querySelector('.db-ts-bm__nut'); return { nhan: n?.querySelector('.db-ts-bm__nhan')?.textContent, mo: n?.getAttribute('aria-expanded'), popup: n?.getAttribute('aria-haspopup'), ds: !!document.querySelector('.db-ts-bm__ds') }; });
    const chonBm = ma => page.evaluate(m => document.querySelector(`.db-ts-bm__o[data-bo-mon="${m}"]`).click(), ma);
    check(await page.evaluate(() => !document.querySelector('.db-ts-chip') && !!document.querySelector('.db-ts-bm__nut')), 'P.5b bộ lọc bộ môn là nút thả (không còn dải chip)');
    const bm0 = await nutBm();
    check(bm0.nhan === 'Tất cả bộ môn' && bm0.mo === 'false' && bm0.popup === 'listbox' && !bm0.ds, `P.5b nút: "${bm0.nhan}", aria-expanded ${bm0.mo}, aria-haspopup ${bm0.popup}, đóng`);
    const cay0 = await nhomCay();
    await page.evaluate(() => document.querySelector('.db-ts-bm__nut').click());
    const bm1 = await nutBm(), op1 = await tuyChon();
    check(bm1.mo === 'true' && bm1.ds && op1.length === 12 && op1[0] === 'Tất cả bộ môn' && NHOM_NOI.every(n => op1.includes(n)), `P.5b mở: aria-expanded ${bm1.mo}, ${op1.length} mục (Tất cả + 11 nhóm)`);
    const cao = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.db-ts-bm__nut, .db-ts-bm__o')].map(e => e.getBoundingClientRect().height)));
    check(cao >= 28, `P.5b nút / mục cao tối thiểu ${cao} px`);
    await chonBm('thoat-mua'); await settle(page, 2);
    const cB1 = await nhomCay(), nB1 = await nutBm();
    check(cB1.length === 1 && cB1[0] === 'Thoát nước mưa' && nB1.nhan === 'Thoát nước mưa' && nB1.ds, `P.5b chọn Thoát nước mưa: nút "${nB1.nhan}", cây ${JSON.stringify(cB1)}, danh sách còn mở`);
    await chonBm('cap-nuoc'); await settle(page, 2);
    const cB2 = await nhomCay(), nB2 = await nutBm();
    check(cB2.length === 2 && nB2.nhan === '2 bộ môn', `P.5b chọn thêm Cấp nước: nút "${nB2.nhan}", cây ${JSON.stringify(cB2)}`);
    // Esc chỉ đóng danh sách: đối tượng đang chọn (từ dòng bảo trì ở trên) còn nguyên
    const khoaTruoc = (await ttP()).dt?.khoa;
    await page.keyboard.press('Escape'); await settle(page, 2);
    check(!(await nutBm()).ds && (await ttP()).dt?.khoa === khoaTruoc && !!khoaTruoc, `P.5b Esc → đóng danh sách, doiTuongChon còn (${khoaTruoc})`);
    // chạm ngoài đóng
    await page.evaluate(() => document.querySelector('.db-ts-bm__nut').click());
    await page.mouse.move(900, 300); await page.evaluate(() => document.querySelector('.db-bt').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await settle(page, 2);
    check(!(await nutBm()).ds, 'P.5b chạm ngoài → đóng danh sách');
    // Ngầm: cây trong cảnh ẩn; cây tài sản + nút thả bỏ 3 nhóm; lựa chọn Cây xanh (nếu có) bị bỏ qua
    await page.evaluate(() => document.querySelector('.db-ts-bm__nut').click());
    await chonBm('cay-xanh'); await settle(page, 2);
    check((await nutBm()).nhan === '3 bộ môn', 'P.5b chọn thêm Cây xanh: "3 bộ môn"');
    await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('ngam'));
    await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'ngam', null, { timeout: 30_000 });
    await settle(page, 6);
    const cayNg = await page.evaluate(() => { let n = 0, hien = 0; window.xem.tiles['tat-ca'].forEachLoadedModel(sc => sc.traverse(o => { if (window.xem.laCay(o)) { n++; if (o.visible) hien++; } })); return { n, hien }; });
    const nhomNg = await nhomCay(), opNg = await tuyChon(), nNg = await nutBm();
    check(cayNg.n > 0 && cayNg.hien === 0, `P.5b Ngầm: ${cayNg.n} mesh cây, ${cayNg.hien} còn hiện`);
    check(NHOM_NOI.every(n => !nhomNg.includes(n)) && nhomNg.includes('Thoát nước mưa'), `P.5b Ngầm: cây tài sản không còn ${NHOM_NOI.join(' / ')} (${JSON.stringify(nhomNg)})`);
    check(opNg.length === 9 && NHOM_NOI.every(n => !opNg.includes(n)) && nNg.nhan === '2 bộ môn' && nNg.ds, `P.5b Ngầm: nút thả ${opNg.length} mục, không có 3 nhóm nổi; lựa chọn Cây xanh bị bỏ qua (nút "${nNg.nhan}")`);
    await page.screenshot({ path: path.join(OUT, 'dashboard-tai-san-ngam.png'), timeout: 240_000 });
    await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
    await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === '3d', null, { timeout: 30_000 });
    await settle(page, 6);
    const cay3 = await page.evaluate(() => { let n = 0, hien = 0; window.xem.tiles['tat-ca'].forEachLoadedModel(sc => sc.traverse(o => { if (window.xem.laCay(o)) { n++; if (o.visible) hien++; } })); return { n, hien }; });
    const nhom3 = await nhomCay(), n3 = await nutBm();
    check(cay3.n > 0 && cay3.hien === cay3.n, `P.5b về 3D: cây hiện lại (${cay3.hien}/${cay3.n})`);
    check(nhom3.includes('Cây xanh') && n3.nhan === '3 bộ môn', `P.5b về 3D: ${nhom3.length} nhóm, lựa chọn Cây xanh còn nguyên ("${n3.nhan}")`);
    // Tất cả bộ môn: xoá chọn
    await page.evaluate(() => document.querySelector('.db-ts-bm__o--tat').click()); await settle(page, 2);
    const nT = await nutBm(), cT = await nhomCay();
    check(nT.nhan === 'Tất cả bộ môn' && cT.length === cay0.length, `P.5b "Tất cả bộ môn" → xoá chọn (${cT.length} nhóm = ${cay0.length})`);
    await page.evaluate(() => document.querySelector('.db-ts-bm__nut').click());
    console.log(`  · thời gian mở khung BIM (SwiftShader): ${soMoBim.lan.map(([l, ms]) => `${l} ${ms}`).join(', ')} ms; mở lại ${soMoBim.moLai} ms`);
    await page.close();

    // ---- P.8: đối tượng ngầm — chọn ngay rồi bay; dấu chọn nhìn xuyên (trụ / hộp) + cọc + nhãn "sâu"; nút "Xem dưới đất" ----
    // trang mới: trang P dùng lâu (mở / đóng khung BIM nhiều lần) làm SwiftShader treo lần chụp ảnh dù cảnh vẫn vẽ (soKhung tăng)
    page = await moTrang(`${base}/?phan-he=tai-san`, { viewport: VIEW_NGAM });
    await idle(page); await settle(page, 6);
    await page.waitForFunction(() => !!window.xem.taiSan, null, { timeout: 60_000 });
    await page.waitForSelector('.db-ts-cay .db-tn', { timeout: 60_000 });
    const congP8 = dmTs.taiSan.find(m => m.b === 'thoat-mua' && m.t === 'CongNgang_So11');
    check(!!congP8, `P.8 danh mục có CongNgang_So11 (${congP8?.k})`);
    /** Dấu chọn hiện hành: tên các con của nhóm _tai-san-chon (theo cây), có vẽ xuyên không, nhãn độ sâu. */
    const dauP8 = () => page.evaluate(() => {
      const g = window.xem.stage.scene.getObjectByName('_tai-san-chon');
      const ten = [], xuyen = [];
      g?.traverse(o => { if (o !== g && o.name) ten.push(o.name); if (o.isMesh) xuyen.push(o.material.depthTest === false && o.renderOrder >= 9); });
      const nh = document.querySelector('.xm-nhan--sau');
      return { co: !!g, ten, xuyen: xuyen.length > 0 && xuyen.every(Boolean), nhan: nh && !nh.classList.contains('is-an') ? nh.textContent : null };
    });
    /** Chụp ảnh P.8: SwiftShader đôi khi treo lần chụp (không ra khung) — thử tối đa 3 lần × 90 s, ghi trạng thái khung khi treo. */
    const chupP8 = async ten => {
      for (let lan = 1; lan <= 3; lan++) {
        const n0 = await page.evaluate(() => window.xem.soKhung);
        try { await page.screenshot({ path: path.join(OUT, ten), timeout: 90_000 }); return true; } catch (e) {
          const n1 = await page.evaluate(() => ({ n: window.xem.soKhung, an: document.visibilityState, dung: window.xem.stage.dangTamDung }));
          console.log(`  · chụp ${ten} lần ${lan} treo 90 s: soKhung ${n0} → ${n1.n}, ${n1.an}, tạm dừng ${n1.dung}`);
          await settle(page, 4);
        }
      }
      return false;
    };
    if (congP8) {
      const bam = await page.evaluate(async k => {
        const nut = ten => [...document.querySelectorAll('.db-ts-cay .db-tn')].find(e => e.querySelector('.db-tn__ten')?.textContent === ten);
        nut('Thoát nước mưa')?.click();
        await new Promise(r => requestAnimationFrame(r));
        nut('Cống')?.click();
        await new Promise(r => requestAnimationFrame(r));
        const la = nut('CongNgang_So11');
        if (!la) return null;
        const t0 = performance.now();
        la.click();
        // chờ thẻ bằng MutationObserver (không phụ thuộc khung hình), ghi lúc đó camera còn đang bay không
        await new Promise(r => { if (document.querySelector('.db-ts')) r(); else { const mo = new MutationObserver(() => { if (document.querySelector('.db-ts')) { mo.disconnect(); r(); } }); mo.observe(document.body, { childList: true, subtree: true }); } });
        return { ms: performance.now() - t0, bay: !!window.xem.stage._fly, khoa: window.xem.cauNoi.get().doiTuongChon?.khoa };
      }, congP8.k);
      check(!!bam && bam.ms < 300 && bam.bay && bam.khoa === congP8.k,
        `P.8 bấm dòng CongNgang_So11 trong cây → .db-ts sau ${bam?.ms?.toFixed(0)} ms (< 300), camera còn đang bay ${bam?.bay}, khoa ${bam?.khoa}`);
      await page.waitForFunction(() => !window.xem.stage._fly, null, { timeout: 30_000 });
      await choThe(congP8.k);
      await page.waitForFunction(() => !!document.querySelector('.xm-nhan--sau:not(.is-an)') && !!window.xem.stage.scene.getObjectByName('_tai-san-chon')?.getObjectByName('_cong'), null, { timeout: 60_000 }).catch(() => {});
      const d8 = await dauP8();
      const soTru = d8.ten.filter(t => t === '_tru').length, soCong = d8.ten.filter(t => t === '_cong').length;
      const ctCong = (await fetch(`${base}/3d/songkhoai/tai-san/chi-tiet-thoat-mua.json`).then(r => r.json()))[congP8.k];
      check(/^phan-tu\//.test(congP8.bim ?? '') && Array.isArray(ctCong?.bimGoc) && Number.isFinite(ctCong?.zMat),
        `P.8 CongNgang_So11: bim ${congP8.bim}, chiTiet bimGoc [${ctCong?.bimGoc}], zMat ${ctCong?.zMat}`);
      check(d8.co && soCong >= 2 && soTru === 0 && d8.ten.includes('_coc') && d8.xuyen && /^sâu \d+,\d m$/.test(d8.nhan ?? ''),
        `P.8 cống: dấu chọn là mesh GLB phần tử (${soCong} nút _cong, ${soTru} trụ), cọc, vẽ xuyên ${d8.xuyen}, nhãn "${d8.nhan}"`);
      const nhanDung = nhanSau(doSau(congP8, ctCong, CAO_DO_GOC));
      check(d8.nhan === nhanDung, `P.8 nhãn sâu theo mặt đất thật zMat ${ctCong?.zMat} (không phải caoDoGoc ${CAO_DO_GOC}): "${d8.nhan}" = ${nhanDung}`);
      // hộp bao GLB trên cảnh trùng chỗ các trục cũ: trung điểm mọi đoạn trục nằm trong hộp bao (nới 0,5 m)
      const khop = await page.evaluate(truc => {
        const T = window.xem.stage.scene.getObjectByName('_tai-san-chon').getObjectByName('_cong');
        const b = T.position.clone();
        T.updateMatrixWorld(true);
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        T.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox;
          for (const [x, z] of [[bb.min.x, bb.min.z], [bb.max.x, bb.max.z]]) { b.set(x, 0, z).applyMatrix4(o.matrixWorld); x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); } });
        return truc.map(t => { const x = (t[0][0] + t[t.length - 1][0]) / 2, z = -(t[0][1] + t[t.length - 1][1]) / 2;
          return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); });
      }, ctCong.truc);
      check(khop.every(d => d <= 0.5), `P.8 GLB cống trùng chỗ trục IFC: trung điểm ${khop.length} đoạn cách hộp bao GLB ${khop.map(d => d.toFixed(2)).join(' / ')} m (≤ 0,5)`);
      // cọc: đầu trên = mặt đất thật (zMat → y cảnh zMat − caoDoGoc), đầu dưới thấp hơn
      const coc = await page.evaluate(() => {
        const g = window.xem.stage.scene.getObjectByName('_tai-san-chon');
        const l = g.children.find(o => o.name === '_coc' && o.isLine);
        const a = l.geometry.attributes.position;
        return [a.getY(0), a.getY(1)];
      });
      check(Math.abs(coc[1] - (ctCong.zMat - CAO_DO_GOC)) < 0.01 && coc[0] < coc[1], `P.8 cọc: đầu trên y ${coc[1].toFixed(2)} (mặt đất thật = ${(ctCong.zMat - CAO_DO_GOC).toFixed(2)}), đầu dưới y ${coc[0].toFixed(2)}`);
      check(await page.evaluate(() => !!document.querySelector('.db-ts__ngam')), 'P.8 thẻ cống có nút "Xem dưới đất"');
      const the8 = await page.evaluate(() => ({
        sau: [...document.querySelectorAll('.db-ts .db-li__d')].find(d => d.querySelector('.db-li__nhan')?.textContent === 'Chiều sâu')?.querySelector('.db-li__gt')?.textContent ?? null,
        mat: [...document.querySelectorAll('.db-ts .db-li__d')].find(d => d.querySelector('.db-li__nhan')?.textContent === 'Cao độ mặt đất')?.querySelector('.db-li__gt')?.textContent ?? null,
        noi: [...document.querySelectorAll('.db-ts .db-ts__noi')].map(e => [...e.children].map(c => c.textContent).join(': ')),
      }));
      check(!!the8.sau && !!the8.mat && the8.noi.length >= 1, `P.8 thẻ cống: Cao độ mặt đất ${the8.mat}, Chiều sâu ${the8.sau}, Kết nối [${the8.noi.join(' | ')}]`);
      // khung BIM của cống: GLB phần tử, không co giãn
      const ms8 = await moBimP();
      if (ms8 == null) { check(false, 'P.8 khung BIM CongNgang_So11 không sẵn sàng'); await page.evaluate(() => window.xem.cauNoi.lenh.dongBim()); } else {
        const tep8 = await dataTep();
        const th8 = await page.evaluate(() => ['x', 'y', 'z'].map(t => document.querySelector(`.db-bim__thuoc--${t}`)?.textContent ?? ''));
        check(/\/bim\/phan-tu\//.test(tep8 ?? '') && th8.every(t => /^\d+,\d\d m$/.test(t)), `P.8 khung BIM cống (GLB phần tử, không co giãn): data-tep ${tep8}, thước hộp bao GLB ${th8.join(' / ')}, sanSang ${ms8} ms`);
        await page.evaluate(() => {
          const n = document.querySelector('button.db-bim__nut[aria-label="Tự xoay"]');
          if (n?.getAttribute('aria-pressed') === 'true') n.click();
          document.querySelector('button.db-bim__nut[aria-label="Đặt lại góc nhìn"]')?.click();
        });
        await page.waitForTimeout(1500);
        check(await chupP8('bim-cong-ngang-so11.png'), 'P.8 chụp bim-cong-ngang-so11.png');
        await dongBimP();
      }
      await nghi();
      check(await chupP8('ngam-cong-3d.png'), 'P.8 chụp ngam-cong-3d.png');
      // nút "Xem dưới đất": chế độ Ngầm, lớp ngam-thoat-mua nạp, lựa chọn giữ
      await page.evaluate(() => document.querySelector('.db-ts__ngam').click());
      await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'ngam' && !!window.xem.tiles['ngam-thoat-mua'], null, { timeout: 30_000 }).catch(() => {});
      await page.waitForFunction(() => !window.xem.stage._fly, null, { timeout: 30_000 });
      await nghi();
      const n8 = await page.evaluate(() => {
        const t = window.xem.cauNoi.get(), l = window.xem.tiles['ngam-thoat-mua'];
        let mo = 0; l?.forEachLoadedModel(() => { mo++; });
        return { cd: t.cheDoNhin, lop: t.lopNgam['thoat-mua'], mo, khoa: t.doiTuongChon?.khoa, nut: !!document.querySelector('.db-ts__ngam') };
      });
      const d8n = await dauP8();
      check(n8.cd === 'ngam' && n8.lop === true && n8.mo > 0 && n8.khoa === congP8.k,
        `P.8 "Xem dưới đất" → cheDoNhin ${n8.cd}, lớp ngam-thoat-mua nạp ${n8.mo} mô hình, doiTuongChon.khoa giữ (${n8.khoa})`);
      check(d8n.co && d8n.ten.includes('_cong') && !n8.nut, `P.8 ở Ngầm: dấu chọn còn (${d8n.ten.length} phần), nút "Xem dưới đất" ẩn`);
      check(await chupP8('ngam-cong-ngam.png'), 'P.8 chụp ngam-cong-ngam.png');
      await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
      await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === '3d', null, { timeout: 30_000 });
    }
    // ống cống tròn thoát nước mưa (thoát mưa không có loại 'ong': ống là cống Cong:D…) hai đầu chạm hố ga → "Kết nối" + hộp vàng
    const ctTm = await fetch(`${base}/3d/songkhoai/tai-san/chi-tiet-thoat-mua.json`).then(r => r.json());
    const hgTm = dmTs.taiSan.filter(m => m.b === 'thoat-mua' && m.l === 'ho-ga');
    const ganHg = ([x, y]) => hgTm.some(h => Math.hypot(h.v[0] - x, h.v[1] - y) <= Math.max(...(ctTm[h.k]?.kt ?? [4, 4]).slice(0, 2)) / 2 + 1);
    const ongP8 = dmTs.taiSan.filter(m => m.b === 'thoat-mua' && m.l === 'cong' && /^Cong:D\d+$/.test(m.t ?? '') && ctTm[m.k]?.truc?.length === 1)
      .find(m => { const t = ctTm[m.k].truc[0]; return ganHg(t[0]) && ganHg(t[t.length - 1]); });
    check(!!ongP8, `P.8 có ống cống tròn thoát mưa hai đầu chạm hố ga (${ongP8?.k} ${ongP8?.t})`);
    if (ongP8) {
      await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), ongP8.k);
      await choThe(ongP8.k);
      await page.waitForFunction(() => !!window.xem.stage.scene.getObjectByName('_tai-san-chon')?.getObjectByName('_noi'), null, { timeout: 30_000 }).catch(() => {});
      const o8 = await page.evaluate(() => {
        const g = window.xem.stage.scene.getObjectByName('_tai-san-chon');
        const noi = []; g?.traverse(o => { if (o.name === '_noi' && o.isMesh) noi.push({ mau: o.material.color.getHexString(), xuyen: o.material.depthTest === false }); });
        return { noi, the: [...document.querySelectorAll('.db-ts .db-ts__noi')].map(e => [...e.children].map(c => c.textContent).join(': ')) };
      });
      check(o8.the.filter(t => t.startsWith('Hố ga')).length >= 1 && o8.noi.length >= 1 && o8.noi.every(n => n.mau === 'f2a93b' && n.xuyen),
        `P.8 ống ${ongP8.t}: Kết nối [${o8.the.join(' | ')}], ${o8.noi.length} hộp vàng #f2a93b vẽ xuyên trên cảnh`);
      const v0 = ctTm[ongP8.k].truc[0], gx = (v0[0][0] + v0.at(-1)[0]) / 2, gy = (v0[0][1] + v0.at(-1)[1]) / 2;
      const L8 = Math.hypot(v0.at(-1)[0] - v0[0][0], v0.at(-1)[1] - v0[0][1]); // khung cả ống + hai hố ga
      await camP(gx, 0, -gy, Math.max(30, L8 * 1.3), Math.max(15, L8 * 0.45)); await nghi(); // nhìn gần thẳng xuống: hai đầu không bị bảng dưới che
      check(await chupP8('ngam-ong-ketnoi.png'), 'P.8 chụp ngam-ong-ketnoi.png');
      // bấm dòng "Kết nối" → bay tới hố ga đó
      const kHg = await page.evaluate(() => { document.querySelector('.db-ts .db-ts__noi')?.click(); return true; });
      await page.waitForFunction(() => window.xem.cauNoi.get().doiTuongChon?.khoa?.startsWith('ifc:') && !window.xem.stage._fly, null, { timeout: 30_000 }).catch(() => {});
      const kSau = (await ttP()).dt?.khoa;
      check(kHg && kSau !== ongP8.k && hgTm.some(h => h.k === kSau), `P.8 bấm dòng Kết nối → chọn hố ga ${kSau}`);
      await boChonP();
    }
    // hố ga chìm (đỉnh hộp thấp hơn mặt đất > 0,3 m): hộp nhìn xuyên + nhãn sâu; bỏ chọn → nhãn ẩn
    const hgP8 = dmTs.taiSan.find(m => m.b === 'thoat-mua' && m.l === 'ho-ga' && Number.isFinite(ctTm[m.k]?.zMat) && m.v[2] + ctTm[m.k].kt[2] < ctTm[m.k].zMat - 0.3);
    check(!!hgP8, `P.8 có hố ga thoát mưa chìm (${hgP8?.k})`);
    if (hgP8) {
      await page.evaluate(k => window.xem.cauNoi.lenh.bayToiTaiSan(k), hgP8.k);
      await choThe(hgP8.k);
      await page.waitForFunction(() => !!window.xem.stage.scene.getObjectByName('_tai-san-chon')?.getObjectByName('_hop') && !!document.querySelector('.xm-nhan--sau:not(.is-an)'), null, { timeout: 30_000 }).catch(() => {});
      const dh = await dauP8();
      check(dh.ten.includes('_hop') && dh.ten.includes('_coc') && dh.xuyen && /^sâu \d+,\d m$/.test(dh.nhan ?? ''), `P.8 hố ga ${hgP8.k}: hộp + cọc vẽ xuyên ${dh.xuyen}, nhãn "${dh.nhan}"`);
      await boChonP();
      check(await page.evaluate(() => !document.querySelector('.xm-nhan--sau:not(.is-an)') && !window.xem.stage.scene.getObjectByName('_tai-san-chon')), 'P.8 bỏ chọn → không dấu chọn, nhãn độ sâu ẩn');
    }

    // ---- P.9: lớp ngầm vẽ cống hộp theo hình IFC thật đã tối giản (không còn trụ 8 cạnh chéo); bấm vào hình → chọn đúng cống ----
    const ct9 = congP8 ? ctTm[congP8.k] : null;
    check(Array.isArray(ct9?.bimGoc) && Array.isArray(ct9?.truc), `P.9 CongNgang_So11 có bimGoc + ${ct9?.truc?.length} đoạn trục`);
    if (ct9?.bimGoc && meta.haTang?.stats?.hinhIfc) {
      const ma9 = congP8.k.slice(4), [gx, gy, gz] = ct9.bimGoc;
      check(meta.haTang.stats.hinhIfc >= 100, `P.9 meta.haTang.stats.hinhIfc = ${meta.haTang.stats.hinhIfc} cống hộp vẽ theo hình IFC`);
      await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('ngam'));
      await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'ngam' && !!window.xem.tiles['ngam-thoat-mua'], null, { timeout: 30_000 });
      await camP(gx, gz - CAO_DO_GOC, -gy, 45, 30); await nghi();
      /** Tam giác của mã `ma` trong các ô ngam-thoat-mua đã nạp: số tam giác, hộp bao, trọng tâm các tam giác (hệ cảnh). */
      const hinh9 = await page.evaluate(ma => {
        const l = window.xem.tiles['ngam-thoat-mua'], V = window.xem.stage.camera.position.constructor;
        const out = { tri: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tam: [] };
        l?.forEachLoadedModel(sc => {
          sc.updateMatrixWorld(true);
          sc.traverse(o => {
            const info = o.userData?.meshFeatures?.getFeatureInfo?.()?.[0], sm = o.userData?.structuralMetadata;
            const fid = o.geometry?.getAttribute('_feature_id_0');
            if (!o.isMesh || !info || !sm || !fid) return;
            const t = sm.tableAccessors?.[info.propertyTable];
            let id = -1;
            for (let i = 0; i < (t?.count ?? 0); i++) if (sm.getPropertyTableData(info.propertyTable, i).ma === ma) { id = i; break; }
            if (id < 0) return;
            const pos = o.geometry.getAttribute('position'), idx = o.geometry.index, n = idx ? idx.count : pos.count;
            const p = [new V(), new V(), new V()];
            for (let k = 0; k < n; k += 3) {
              const v = [0, 1, 2].map(j => (idx ? idx.getX(k + j) : k + j));
              if (Math.round(fid.getX(v[0])) !== id) continue;
              out.tri++;
              v.forEach((vi, j) => { p[j].fromBufferAttribute(pos, vi).applyMatrix4(o.matrixWorld); ['x', 'y', 'z'].forEach((c, q) => { out.lo[q] = Math.min(out.lo[q], p[j][c]); out.hi[q] = Math.max(out.hi[q], p[j][c]); }); });
              out.tam.push([(p[0].x + p[1].x + p[2].x) / 3, (p[0].y + p[1].y + p[2].y) / 3, (p[0].z + p[1].z + p[2].z) / 3]);
            }
          });
        });
        return out;
      }, ma9);
      const soDoan9 = ct9.truc.length;
      check(hinh9.tri > 12 && hinh9.tri !== 32 * soDoan9 && hinh9.tri <= 400,
        `P.9 lớp ngầm: ${ma9} có ${hinh9.tri} tam giác (hình IFC tối giản, không phải ${soDoan9} trụ × 32 = ${32 * soDoan9})`);
      // hộp bao trên cảnh khớp bimGoc: tâm 2D ±(nửa cạnh), đáy y = cao độ goc − caoDoGoc (± 0,05 m)
      const tam9 = [(hinh9.lo[0] + hinh9.hi[0]) / 2, -(hinh9.lo[2] + hinh9.hi[2]) / 2];
      check(Math.abs(hinh9.lo[1] - (gz - CAO_DO_GOC)) <= 0.05 && Math.hypot(tam9[0] - gx, tam9[1] - gy) <= 1,
        `P.9 hình đặt đúng chỗ: đáy y ${hinh9.lo[1].toFixed(2)} (goc ${(gz - CAO_DO_GOC).toFixed(2)}), tâm (${tam9.map(v => v.toFixed(1)).join('; ')}) ≈ goc (${gx.toFixed(1)}; ${gy.toFixed(1)})`);
      // bấm: điểm của hình gần hình chiếu tâm bimGoc + nửa chiều cao nhất (tâm hộp bao có thể rơi vào khoảng trống giữa hai cánh)
      const dich = [gx, gz - CAO_DO_GOC + (hinh9.hi[1] - hinh9.lo[1]) / 2, -gy];
      const diem = hinh9.tam.reduce((b, p) => (Math.hypot(p[0] - dich[0], p[2] - dich[2]) < Math.hypot(b[0] - dich[0], b[2] - dich[2]) ? p : b), hinh9.tam[0] ?? dich);
      await boChonP().catch(() => {});
      const [sx, sy] = await manHinhP(diem);
      await page.evaluate(([x, y]) => window.xem.pick(x, y), [sx, sy]);
      await page.waitForFunction(() => !!window.xem.cauNoi.get().doiTuongChon, null, { timeout: 15_000 }).catch(() => {});
      const dt9 = (await ttP()).dt;
      check(dt9?.cls === 'ha_tang' && dt9?.row?.ma === ma9 && dt9?.khoa === congP8.k && dt9?.lop === 'ngam-thoat-mua',
        `P.9 bấm hình cống trên lớp ngầm (${Math.round(sx)}, ${Math.round(sy)}) → cls ${dt9?.cls}, row.ma ${dt9?.row?.ma}, khoa ${dt9?.khoa}, lớp ${dt9?.lop}`);
      await boChonP().catch(() => {});
      await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
    } else if (ct9?.bimGoc) console.log('  · Bỏ qua P.9: bản dựng chưa có meta.haTang.stats.hinhIfc (dựng lại tile)');
    await page.close();

    // ---- P.6: bản dựng cũ (v47: không có tai-san/, bim/) ----
    const REV_CU = 47;
    const vCu = path.join(DATA, 'tiles/songkhoai', `v${REV_CU}`);
    if (!existsSync(vCu)) console.log(`Bỏ qua P.6: không có ${vCu}`);
    else {
      const d3 = await fs.mkdtemp(path.join(os.tmpdir(), 'twin-e2e-cu-'));
      tam.push(d3);
      await fs.mkdir(path.join(d3, 'tiles', 'songkhoai'), { recursive: true });
      await fs.cp(vCu, path.join(d3, 'tiles', 'songkhoai', `v${REV_CU}`), { recursive: true }); // chép (không liên kết: dọn thư mục tạm không đụng data/)
      await fs.writeFile(path.join(d3, 'tiles', 'songkhoai', 'hien-hanh.json'), JSON.stringify({ rev: REV_CU }));
      const m3 = await moMayChu(d3);
      try {
        const loi404 = [];
        page = await moTrang(`${m3.base}/`, {
          viewport: VIEW_NGAM, boQuaLoi: /Failed to load resource: the server responded with a status of 404/,
          truoc: p => p.on('response', r => { if (r.status() === 404) loi404.push(new URL(r.url()).pathname); }),
        });
        await idle(page); await settle(page, 6);
        check(await page.evaluate(() => window.xem.error === null && window.xem.taiSan === null && window.xem.rev), `P.6 bản v${REV_CU}: trang chạy, xem.taiSan null`);
        const mangCu = await fetch(`${m3.base}/3d/songkhoai/mang/cap-nuoc.json`).then(r => r.json());
        const nutCu = new Map(mangCu.nut.map(n => [n.id, n]));
        const cCu = mangCu.canh.find(c => c.trangThai === 'da-lam');
        const A2 = nutCu.get(cCu.a), B2 = nutCu.get(cCu.b);
        const g = [(A2.x + B2.x) / 2, (cCu.zA + cCu.zB) / 2 - CAO_DO_GOC, -(A2.y + B2.y) / 2];
        await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('ngam'));
        await page.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'ngam', null, { timeout: 30_000 });
        await camP(g[0], g[1], g[2], 22, 22); await nghi();
        const [qx, qy] = await manHinhP(g);
        await page.evaluate(([x, y]) => window.xem.pick(x, y), [qx, qy]);
        await page.waitForFunction(() => { const e = document.querySelector('.db-ts'); return !!e && !e.querySelector('.db-ts__tai'); }, null, { timeout: 30_000 }).catch(() => {});
        const cu = await page.evaluate(() => ({
          the: !!document.querySelector('.db-ts'), nhom: [...document.querySelectorAll('.db-ts .db-ts__ntt')].map(e => e.textContent),
          tat: document.querySelector('.db-ts__bim')?.disabled ?? null, cls: window.xem.cauNoi.get().doiTuongChon?.cls,
        }));
        check(cu.the && cu.cls === 'ha_tang' && cu.nhom.join('|') === 'Thông số' && cu.tat === true, `P.6 bấm ống (pick) → thẻ nhóm cũ [${cu.nhom.join(', ')}], nút BIM disabled ${cu.tat}`);
        await page.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
        await page.evaluate(() => window.xem.cauNoi.set({ phanHe: 'tai-san' }));
        await settle(page, 6);
        check((await chu(page)).includes('Bản dựng chưa có danh mục tài sản'), 'P.6 màn 11: "Bản dựng chưa có danh mục tài sản"');
        const la404 = [...new Set(loi404)].filter(u => !/\/tai-san\//.test(u));
        check(la404.length === 0, `P.6 404 chỉ của tai-san/ (bản cũ không có): ${[...new Set(loi404)].join(', ') || 'không có'}${la404.length ? ' — LẠ: ' + la404.join(', ') : ''}`);
        await page.close();
      } finally { await new Promise(r => m3.s.close(r)); }
    }
  }

  // ====================== Q. Nhiều khung: 5 cỡ cửa sổ × 3 màn (hộp panel, thẻ, khung BIM, đổi cỡ, chạm, nhãn, Mặt cắt) ======================
  const dmQ = await fetch(`${base}/3d/songkhoai/tai-san/danh-muc.json`).then(r => (r.ok ? r.json() : null), () => null);
  if (CHI_HN || CHI_O || CHI_P) { /* bỏ Q */ } else if (!dmQ?.taiSan?.length) console.log('Bỏ qua Q: bản dựng hiện hành chưa có tai-san/danh-muc.json');
  else {
    console.log('\n== Q. Nhiều khung ==');
    const MAN_Q = [['tong-quan', 'Tổng quan KCN'], ['dat-dai', 'Đất đai & Quy hoạch'], ['tai-san', 'Tài sản & Bảo trì']];
    const denQ = dmQ.taiSan.filter(m => m.l === 'den' && m.s === 'da-lam' && m.bim);
    /**
     * Hộp các phần tử con hiện của .db-khung (px thiết kế, trừ chú thích "Dữ liệu minh hoạ" không nhận chuột và khung BIM phủ cả khung):
     * tràn khung, chồng nhau (trừ nút chế độ nhìn đặt trên thanh chỉ số — có chủ đích); khung bảng: nút < 36 px thiết kế (trừ công tắc
     * 26×14 có vùng chạm nới bằng ::after).
     */
    const doHop = (pg, can = []) => pg.evaluate(can => {
      const k = document.querySelector('#dashboard .db-khung');
      const kr = k.getBoundingClientRect(), s = kr.width / k.offsetWidth, W = k.offsetWidth, H = k.offsetHeight;
      const hop = r => ({ x0: (r.left - kr.left) / s, y0: (r.top - kr.top) / s, x1: (r.right - kr.left) / s, y1: (r.bottom - kr.top) / s });
      const ds = [...k.children].filter(e => !e.matches('.db-minh-hoa, .db-bim') && !e.closest('[hidden]'))
        .map(e => ({ e, ten: [...e.classList].join('.'), ...hop(e.getBoundingClientRect()) }))
        .filter(d => d.x1 - d.x0 > 0.5 && d.y1 - d.y0 > 0.5);
      const thieu = can.filter(sel => !ds.some(d => d.e.matches(sel))); // khối phải có (hiện, có hộp) ở khung / màn / trạng thái này
      const loi = [];
      for (const d of ds) if (d.x0 < -0.5 || d.y0 < -0.5 || d.x1 > W + 0.5 || d.y1 > H + 0.5) loi.push(`tràn: ${d.ten} [${[d.x0, d.y0, d.x1, d.y1].map(Math.round)}]`);
      const duoc = (a, b) => (a.ten.startsWith('db-cdn') && b.ten.startsWith('db-kpi')) || (b.ten.startsWith('db-cdn') && a.ten.startsWith('db-kpi'));
      for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
        const a = ds[i], b = ds[j];
        if (a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5 && !duoc(a, b)) loi.push(`chồng: ${a.ten} × ${b.ten}`);
      }
      const bang = !k.classList.contains('db-khung--rong'), nho = [];
      if (bang) for (const e of k.querySelectorAll('button, input[type=range]')) {
        if (e.closest('[hidden], .db-bim') || e.matches('.db-tg')) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (r.height / s < 35.5) nho.push(`${(e.className || e.textContent).slice(0, 28)} ${Math.round(r.width / s)}×${Math.round(r.height / s)}`);
      }
      return { ma: window.xem.cauNoi.get().khung, s: +s.toFixed(3), ten: ds.map(d => d.ten), loi, nho: [...new Set(nho)], thieu };
    }, can);
    /**
     * Khối (con trực tiếp của .db-khung) phải hiện theo kiểu khung × màn × trạng thái: một panel ngừng dựng ở khung nào thì Q hỏng.
     * tt: 'trong' | 'mo-het' (bảng ngang: hai ngăn + dải mở) | 'tab' (bảng dọc) | 'chon' | 'mat-cat' | 'mat-cat-dai' (bảng ngang: + dải mở).
     */
    const KHOI_RONG = {
      'tong-quan': ['.db-tq-trai', '.db-lopds', '.db-cbl'], 'dat-dai': ['.db-dd-trai', '.db-li', '.db-ln'], 'tai-san': ['.db-ts-cay', '.db-bt'],
    };
    const DUOI_RONG = { 'tong-quan': '.db-tl', 'dat-dai': '.db-lg' };
    const canCo = (kieu, man, tt) => {
      const chon = tt === 'chon' || tt.startsWith('mat-cat'), cat = tt.startsWith('mat-cat');
      if (kieu === 'bang-doc') return ['.db-top', '.db-the.is-mo', '.db-cdn'];
      if (kieu === 'bang-ngang') {
        const ngan = tt === 'mo-het' ? ['.db-ngan--trai', '.db-ngan--phai'] : chon ? ['.db-ngan-tay--trai', '.db-ngan--phai'] : ['.db-ngan-tay--trai', '.db-ngan-tay--phai'];
        return ['.db-top', '.db-kpi', '.db-cdn', tt === 'mo-het' || tt === 'mat-cat-dai' ? '.db-dai.is-mo' : '.db-dai:not(.is-mo)', ...ngan];
      }
      const ds = ['.db-top', '.db-kpi', '.db-cdn', ...KHOI_RONG[man]];
      if (man === 'tai-san') ds.push(chon ? '.db-ts.db-ts--panel' : '.db-ts-rong');
      else { ds.push(cat ? '.db-td' : DUOI_RONG[man]); if (chon) ds.push('.db-ts.db-ts--noi'); }
      return ds;
    };
    const kiemHop = async (pg, nhan, can = []) => {
      const h = await doHop(pg, can);
      check(h.loi.length === 0, `Q ${h.ma} ${nhan}: ${h.ten.length} khối trong khung, không chồng (${h.ten.join(', ')})${h.loi.length ? ' — ' + h.loi.join('; ') : ''}`);
      check(can.length > 0 && h.thieu.length === 0 && (!can.includes('.db-the.is-mo') || h.ten.length === 3), `Q ${h.ma} ${nhan}: đủ khối phải có [${can.join(' ')}]${h.thieu.length ? ' — THIẾU: ' + h.thieu.join(' ') : ''}`);
      if (h.nho.length || /bang/.test(nhan)) check(h.nho.length === 0, `Q ${h.ma} ${nhan}: vùng chạm ≥ 36 px${h.nho.length ? ' — NHỎ: ' + h.nho.join('; ') : ''}`);
      return h;
    };
    /** Màn Tài sản: nút thả bộ môn mở ra trong panel (không bị panel / ngăn / tấm thẻ cắt, ≥ 36 px thiết kế ở khung bảng) rồi đóng lại. */
    const kiemBm = async (pg, nhan) => {
      const kq = await pg.evaluate(async () => {
        const nut = document.querySelector('.db-ts-bm__nut');
        if (!nut || !nut.getClientRects().length) return null;
        nut.click();
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const ds = document.querySelector('.db-ts-bm__ds'), p = ds?.closest('.db-panel'), cuon = ds?.closest('.db-ngan__ds, .db-the__nd');
        if (!ds) return { mo: false };
        const k = document.querySelector('#dashboard .db-khung'), s = k.getBoundingClientRect().width / k.offsetWidth;
        const r = ds.getBoundingClientRect(), pr = p.getBoundingClientRect(), cr = cuon?.getBoundingClientRect() ?? pr;
        const o = [...ds.querySelectorAll('.db-ts-bm__o')].map(e => e.getBoundingClientRect().height / s);
        const kq = { mo: true, trongPanel: r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1 && r.left >= pr.left - 1 && r.right <= pr.right + 1,
          trongCuon: r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1, trongCuaSo: r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1,
          soMuc: o.length, nhoNhat: Math.min(...o), ariaMo: nut.getAttribute('aria-expanded') === 'true', cao: Math.round(r.height / s), bang: !k.classList.contains('db-khung--rong') };
        nut.click();
        return kq;
      });
      if (!kq) return;
      check(kq.mo && kq.ariaMo && kq.trongPanel && kq.trongCuon && kq.trongCuaSo && kq.soMuc === 12 && (!kq.bang || kq.nhoNhat >= 35.5),
        `Q ${nhan}: nút thả bộ môn mở trong panel (${kq.soMuc} mục, cao ${kq.cao}, trong panel ${kq.trongPanel}, trong vùng cuộn ${kq.trongCuon}, trong cửa sổ ${kq.trongCuaSo}${kq.bang ? `, mục ≥ 36 px: nhỏ nhất ${kq.nhoNhat?.toFixed(1)}` : ''})`);
    };
    const choIdle = async pg => { await settle(pg, 4); await idle(pg); await settle(pg, 6); };
    const camQ = (pg, x, y, z, cao, lui) => pg.evaluate(([x, y, z, cao, lui]) => {
      const st = window.xem.stage, c = st.camera;
      st._fly?.done(); c.position.set(x + lui * 0.3, y + cao, z + lui); st.controls.target.set(x, y, z); st.controls.update(); c.updateMatrixWorld();
    }, [x, y, z, cao, lui]);
    const manHinhQ = (pg, p) => pg.evaluate(([x, y, z]) => {
      const st = window.xem.stage, v = st.camera.position.clone().set(x, y, z).project(st.camera), r = st.renderer.domElement.getBoundingClientRect();
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    }, p);
    const ttQ = pg => pg.evaluate(() => {
      const t = window.xem.cauNoi.get(), c = window.xem.stage.camera;
      return { khoa: t.doiTuongChon?.khoa ?? null, lo: t.loChon?.ma ?? null, khung: t.khung, bim: t.bimMo?.k ?? null, cam: c.position.toArray().map(v => v.toFixed(2)).join(','),
        phai: document.querySelector('.db-ngan--phai')?.dataset.mo === '1', trai: document.querySelector('.db-ngan--trai')?.dataset.mo === '1',
        tab: document.querySelector('.db-the__tab.is-act')?.id?.replace('db-the-tab-', '') ?? null };
    });
    const boChonQ = async pg => {
      await pg.evaluate(() => { window.xem.cauNoi.lenh.chonDoiTuong(null); window.xem.cauNoi.set({ loChon: null }); });
      await pg.waitForFunction(() => !window.xem.cauNoi.get().doiTuongChon && !window.xem.cauNoi.get().loChon, null, { timeout: 15_000 });
      await settle(pg, 4);
    };
    const choThe = (pg, k) => pg.waitForFunction(k => {
      const e = document.querySelector('.db-ts');
      return window.xem.cauNoi.get().doiTuongChon?.khoa === k && !!e && !e.querySelector('.db-ts__tai') && !!e.querySelector('.db-li__d');
    }, k, { timeout: 60_000 }).then(() => true, () => false);
    /** Thẻ tài sản đang hiện đúng chỗ của khung: rộng → thẻ nổi (Tài sản: panel phải); bảng ngang → trong ngăn phải đang mở; bảng dọc → tab Thông tin. */
    const theDungCho = (pg, kieu, man) => pg.evaluate(([kieu, man]) => {
      if (kieu === 'rong') return !!document.querySelector(man === 'tai-san' ? '.db-khung > .db-ts--panel' : '.db-khung > .db-ts--noi');
      if (kieu === 'bang-ngang') return document.querySelector('.db-ngan--phai')?.dataset.mo === '1' && !!document.querySelector('.db-ngan--phai .db-ts');
      return document.querySelector('#db-the-tab-thong-tin')?.getAttribute('aria-selected') === 'true' && !!document.querySelector('#db-the-nd-thong-tin:not([hidden]) .db-ts');
    }, [kieu, man]);
    const moBimQ = async pg => {
      await pg.evaluate(() => { const b = document.querySelector('.db-ts__bim'); if (!b || b.disabled) throw new Error('nút BIM không bấm được'); b.click(); });
      return pg.waitForFunction(() => window.xem.bim.sanSang(), null, { timeout: 120_000, polling: 100 }).then(() => true, () => false);
    };
    const dongBimQ = async pg => {
      await pg.evaluate(() => document.querySelector('.db-bim__dong')?.click());
      await pg.waitForFunction(() => !document.querySelector('.db-bim') && !window.xem.stage.dangTamDung, null, { timeout: 15_000 });
    };
    /** Nhãn nổi đang hiện có hộp chữ chồng lên các hộp `sel` (vùng ngăn / tấm thẻ) → số nhãn chồng / tổng. */
    const nhanDuoi = (pg, sel) => pg.evaluate(sel => {
      const vung = [...document.querySelectorAll(sel)].filter(e => !e.closest('[hidden]')).map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
      const ten = [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].map(e => e.getBoundingClientRect());
      return { n: ten.length, che: ten.filter(r => vung.some(p => r.left < p.right && p.left < r.right && r.top < p.bottom && p.top < r.bottom)).length };
    }, sel);
    const choNhan = async pg => { await pg.waitForTimeout(450); await settle(pg, 6); }; // doOChan hẹn 120 ms sau đổi bố cục, rồi một khung chọn lại nhãn
    /** Kéo một / hai ngón bằng sự kiện chạm (CDP) — pointerType 'touch' như máy tính bảng. */
    const keoCham = async (pg, tu, toi, buoc = 10) => {
      const cdp = await pg.context().newCDPSession(pg);
      const gui = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await gui('touchStart', tu);
      for (let i = 1; i <= buoc; i++) { await gui('touchMove', tu.map(([x, y], k) => [x + (toi[k][0] - x) * i / buoc, y + (toi[k][1] - y) * i / buoc])); await pg.waitForTimeout(16); }
      await gui('touchEnd', []);
      await cdp.detach();
      await settle(pg, 6);
    };
    /**
     * Chạm (touchscreen.tap) lên cột đèn trên cảnh: bay gần một cột đèn, dò quanh hình chiếu điểm ảnh có tia trúng mesh đèn của chính
     * mục đó, chạm. Vùng `yMax`: điểm phải nằm trên đỉnh tấm thẻ (k820); `xMax`: bên trái ngăn phải đang mở. `giu`: không bỏ chọn trước
     * (chọn thẳng từ đối tượng đang chọn); `chi`: chỉ thử mục này. → { k, x, y } | null.
     */
    const chamCotDen = async (pg, yMax = Infinity, { giu = false, chi = null, xMax = Infinity } = {}) => {
      // cột đèn có bản sao trong cảnh (bộ dựng bỏ đèn trong nước / trên đường): instance mesh vật liệu 'den' của các ô tat-ca đã nạp,
      // khớp mục danh mục cách ≤ 1,5 m → [{ k, p: [x, y, z] gốc instance }]
      await pg.evaluate(() => window.xem.home()); await choIdle(pg);
      const ds = await pg.evaluate(() => {
        const x = window.xem, M = x.stage.camera.matrixWorld.constructor, V = x.stage.camera.position.constructor, mm = new M(), p = new V(), out = new Map();
        x.tiles['tat-ca'].forEachLoadedModel(sc => {
          sc.updateMatrixWorld(true);
          sc.traverse(o => {
            if (!o.isInstancedMesh || o.material?.name !== 'den') return;
            for (let i = 0; i < o.count && out.size < 40; i++) {
              o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld); p.setFromMatrixPosition(mm);
              const m = x.taiSan.timGan(p.x, -p.z, ['den'], 1.5);
              if (m && !out.has(m.k)) out.set(m.k, [p.x, p.y, p.z]);
            }
          });
        });
        return [...out].map(([k, p]) => ({ k, p }));
      });
      for (const m of ds.filter(m => !chi || m.k === chi).slice(0, 12)) {
        if (!giu) await boChonQ(pg);
        const diem = [m.p[0], m.p[1] + 1, m.p[2]];
        // cây hai bên đường hay che cột: thử camera 8 hướng quanh cột (nhìn gần ngang, cách 26 m), giữ hướng có điểm ảnh trúng chính cột này
        let tot = null;
        for (let h = 0; h < 8 && !tot; h++) {
          const g = h * Math.PI / 4;
          await pg.evaluate(([x, y, z, g]) => {
            const st = window.xem.stage, c = st.camera;
            st._fly?.done(); c.position.set(x + Math.sin(g) * 26, y + 6, z + Math.cos(g) * 26); st.controls.target.set(x, y, z); st.controls.update(); c.updateMatrixWorld();
          }, [...diem, g]);
          if (h === 0) await choIdle(pg); else await settle(pg, 2);
          const [px, py] = await manHinhQ(pg, diem);
          tot = await pg.evaluate(([px, py, k, yMax, xMax]) => {
            const t = window.xem;
            for (let r = 0; r <= 48; r += 3) for (let a = 0; a < (r ? 24 : 1); a++) {
              const x = px + r * Math.cos(a * Math.PI / 12), y = py + r * Math.sin(a * Math.PI / 12);
              if (y > yMax || x > xMax) continue;
              const h = t.stage._ray(x, y).intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
              if (h?.object.material?.name === 'den' && t.taiSan.timGan(h.point.x, -h.point.z, ['den'], 3)?.k === k) return [x, y];
            }
            return null;
          }, [px, py, m.k, yMax, xMax]);
        }
        if (tot) await settle(pg, 4);
        if (!tot) { console.log(`  · ${m.k}: không thấy điểm ảnh trúng thân cột — thử cột kế`); continue; }
        await pg.touchscreen.tap(tot[0], tot[1]);
        const ok = await pg.waitForFunction(k => window.xem.cauNoi.get().doiTuongChon?.khoa === k, m.k, { timeout: 10_000 }).then(() => true, () => false);
        if (ok) return { k: m.k, x: tot[0], y: tot[1] };
        console.log(`  · ${m.k}: chạm (${Math.round(tot[0])}, ${Math.round(tot[1])}) → ${(await ttQ(pg)).khoa ?? 'không chọn'} — thử cột kế`);
      }
      return null;
    };

    for (const c of CO_KHUNG) {
      console.log(`-- ${c.w}×${c.h}${c.cham ? ' (cảm ứng)' : ''} → ${c.k}`);
      const pg = await moTrang(`${base}/?phan-he=tong-quan`, { viewport: { width: c.w, height: c.h }, cham: c.cham });
      page = pg;
      await idle(pg);
      await pg.waitForFunction(() => !!window.xem.taiSan, null, { timeout: 60_000 });
      await settle(pg, 6);
      const kieu = await pg.evaluate(() => [...document.querySelector('.db-khung').classList].find(x => /^db-khung--(rong|bang-ngang|bang-doc)$/.test(x))?.slice(10));
      const kq0 = await ttQ(pg);
      check(kq0.khung === c.k && await pg.evaluate(k => !!document.querySelector(`.db-khung--${k}`) && !document.getElementById('dashboard').hidden, c.k), `Q ${c.w}×${c.h}: cauNoi.khung = ${kq0.khung} (${kieu}), Dashboard hiện`);
      const den = denQ[0];
      // ---- khung ngang phủ kín bề rộng cửa sổ (giãn, không chừa dải cảnh trống hai bên); thanh trên + cột phải chạm mép ----
      if (kieu !== 'bang-doc') {
        const ph = await pg.evaluate(() => {
          const k = document.querySelector('.db-khung'), kr = k.getBoundingClientRect(), t = document.querySelector('.db-top').getBoundingClientRect();
          return { l: kr.left, r: kr.right, tl: t.left, tr: t.right, w: innerWidth, dw: k.style.getPropertyValue('--db-dw'), wf: k.offsetWidth };
        });
        check(Math.abs(ph.l) < 1 && Math.abs(ph.r - ph.w) < 1 && Math.abs(ph.tl) < 1 && Math.abs(ph.tr - ph.w) < 1 && (!c.gian || Number.parseFloat(ph.dw) > 400),
          `Q ${c.w}×${c.h}: khung ngang phủ kín bề rộng cửa sổ (khung [${Math.round(ph.l)}, ${Math.round(ph.r)}] / ${ph.w}, thanh trên [${Math.round(ph.tl)}, ${Math.round(ph.tr)}], rộng ${Math.round(ph.wf)}, --db-dw ${ph.dw})`);
      }

      // ---- 3 màn: trống / chọn thiết bị / chọn + Mặt cắt ----
      for (const [man, tieuDe] of MAN_Q) {
        await pg.evaluate(m => window.xem.cauNoi.set({ phanHe: m }), man);
        await pg.waitForFunction(t => [...document.querySelectorAll('.db-kpi__td')].some(e => e.textContent === t), tieuDe, { timeout: 60_000 });
        await pg.waitForTimeout(400); await settle(pg, 4);
        await kiemHop(pg, `${man} (trống)`, canCo(kieu, man, 'trong'));
        if (man === 'tai-san' && kieu === 'rong') await kiemBm(pg, `${c.k} ${man}`);
        if (kieu === 'bang-ngang') { // mở cả hai ngăn + dải dưới: dải hẹp lại tránh ngăn, không chồng
          await pg.evaluate(() => { document.querySelector('.db-ngan-tay--trai')?.click(); document.querySelector('.db-ngan-tay--phai')?.click(); });
          await pg.waitForTimeout(300);
          await pg.evaluate(() => document.querySelector('.db-dai__gap')?.click());
          await pg.waitForTimeout(400); await settle(pg, 4);
          await kiemHop(pg, `${man} (bang ngang: hai ngăn + dải dưới mở)`, canCo(kieu, man, 'mo-het'));
          if (man === 'tai-san') await kiemBm(pg, `${c.k} ${man} (ngăn trái)`);
          await pg.evaluate(() => { document.querySelector('.db-dai__dong')?.click(); for (const b of document.querySelectorAll('.db-ngan__dong')) b.click(); });
          await pg.waitForFunction(() => [...document.querySelectorAll('.db-ngan')].every(e => e.hidden), null, { timeout: 5_000 });
        }
        if (kieu === 'bang-doc') for (const tab of ['danh-sach', 'duoi']) {
          await pg.evaluate(t => document.querySelector(`#db-the-tab-${t}`)?.click(), tab);
          await pg.waitForTimeout(300);
          await kiemHop(pg, `${man} (bang doc: tab ${tab})`, canCo(kieu, man, 'tab'));
          if (man === 'tai-san' && tab === 'danh-sach') await kiemBm(pg, `${c.k} ${man} (tab Danh sách)`);
        }
        await pg.evaluate(k => window.xem.cauNoi.lenh.chonTaiSan(k), den.k);
        const coThe = await choThe(pg, den.k);
        await pg.waitForTimeout(400); await settle(pg, 4);
        check(coThe && await theDungCho(pg, kieu, man), `Q ${c.k} ${man}: chọn ${den.k} → thẻ hiện ${kieu === 'rong' ? (man === 'tai-san' ? '(panel phải)' : '(thẻ nổi .db-ts--noi)') : kieu === 'bang-ngang' ? '(ngăn phải tự mở)' : '(tab Thông tin)'}`);
        await kiemHop(pg, `${man} (chọn thiết bị)`, canCo(kieu, man, 'chon'));
        if (man !== 'tai-san') {
          await pg.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('mat-cat'));
          await pg.waitForFunction(() => !!document.querySelector('.db-td') || window.xem.cauNoi.get().khung === 'k1180' || window.xem.cauNoi.get().khung === 'k820', null, { timeout: 30_000 });
          await pg.waitForTimeout(400); await settle(pg, 4);
          check((await ttQ(pg)).khoa === den.k, `Q ${c.k} ${man}: Mặt cắt giữ lựa chọn`);
          await kiemHop(pg, `${man} (chọn + Mặt cắt)`, canCo(kieu, man, 'mat-cat'));
          if (kieu === 'bang-ngang') {
            await pg.evaluate(() => document.querySelector('.db-dai__gap')?.click());
            await pg.waitForSelector('.db-dai.is-mo .db-td', { timeout: 15_000 }).catch(() => {});
            await pg.waitForTimeout(300);
            check(await pg.evaluate(() => !!document.querySelector('.db-dai.is-mo .db-td')), `Q ${c.k} ${man}: Mặt cắt → dải dưới là Trắc dọc`);
            await kiemHop(pg, `${man} (bang ngang: chọn + Mặt cắt + dải dưới mở)`, canCo(kieu, man, 'mat-cat-dai'));
            await pg.evaluate(() => document.querySelector('.db-dai__dong')?.click());
          }
          if (kieu === 'bang-doc') {
            await pg.evaluate(() => document.querySelector('#db-the-tab-duoi')?.click());
            await pg.waitForTimeout(300);
            check(await pg.evaluate(() => !!document.querySelector('#db-the-nd-duoi:not([hidden]) .db-td')), `Q ${c.k} ${man}: Mặt cắt → tab "Dưới" là Trắc dọc`);
          }
          await pg.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
          await pg.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === '3d', null, { timeout: 30_000 });
        }
        await boChonQ(pg);
      }

      // ---- thanh chỉ số tràn (k1920 / k1440, thanh cuộn ẩn): lăn chuột dọc trên dải → cuộn ngang; trang không cuộn ----
      if (c.k === 'k1920' || c.k === 'k1440') {
        await pg.evaluate(() => window.xem.cauNoi.set({ phanHe: 'tong-quan' }));
        await pg.waitForFunction(() => [...document.querySelectorAll('.db-kpi__td')].some(e => e.textContent === 'Tổng quan KCN'), null, { timeout: 60_000 });
        await settle(pg, 4);
        const ds0 = await pg.evaluate(() => { const e = document.querySelector('.db-kpi__ds'), r = e.getBoundingClientRect(); e.scrollLeft = 0; return { tran: e.scrollWidth - e.clientWidth, x: r.left + r.width / 2, y: r.top + r.height / 2, an: getComputedStyle(e).scrollbarWidth }; });
        const dist0 = await pg.evaluate(() => { const st = window.xem.stage; return st.camera.position.distanceTo(st.controls.target); });
        await pg.mouse.move(ds0.x, ds0.y);
        await pg.mouse.wheel(0, 240);
        await pg.waitForTimeout(300);
        const ds1 = await pg.evaluate(() => document.querySelector('.db-kpi__ds').scrollLeft);
        const dist1 = await pg.evaluate(() => { const st = window.xem.stage; return st.camera.position.distanceTo(st.controls.target); });
        check(ds0.tran > 0 && ds0.an === 'none' && ds1 > 0 && Math.abs(dist1 - dist0) < 0.01,
          `Q ${c.k}: dải chỉ số tràn ${ds0.tran} px, thanh cuộn ẩn — lăn chuột dọc → scrollLeft ${ds1} (cuộn ngang), camera không thu phóng`);
        await pg.evaluate(() => { document.querySelector('.db-kpi__ds').scrollLeft = 0; });
      }
      // ---- dòng ghi nguồn ảnh vệ tinh / phiên bản (.xm-credits) không bị Dashboard che: k1180 trên dải gập, k820 trên tấm thẻ ----
      if (kieu !== 'rong') {
        const cr = await pg.evaluate(() => {
          const l = document.getElementById('line').getBoundingClientRect();
          const che = [...document.querySelectorAll('#dashboard .db-khung > *')].filter(e => !e.closest('[hidden]') && !e.matches('.db-minh-hoa'))
            .map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1 && l.left < r.right && r.left < l.right && l.top < r.bottom && r.top < l.bottom).length;
          return { y1: Math.round(l.bottom), h: innerHeight, che, hien: l.width > 0 };
        });
        check(cr.hien && cr.che === 0, `Q ${c.k}: dòng "Bản v…" (đáy y ${cr.y1}) không nằm dưới khối Dashboard nào (${cr.che})`);
      }

      // ---- khung BIM (Tổng quan, cột đèn) ----
      await pg.evaluate(() => window.xem.cauNoi.set({ phanHe: 'tong-quan' }));
      await pg.waitForFunction(() => [...document.querySelectorAll('.db-kpi__td')].some(e => e.textContent === 'Tổng quan KCN'), null, { timeout: 60_000 });
      await pg.evaluate(k => window.xem.cauNoi.lenh.chonTaiSan(k), den.k);
      await choThe(pg, den.k);
      await pg.waitForTimeout(300);
      const bimOk = await moBimQ(pg);
      check(bimOk, `Q ${c.k}: bấm "Xem mô hình BIM" → xem.bim.sanSang()`);
      if (bimOk && c.k === 'k2520') {
        // Review Focus 1: đang chọn + khung BIM mở, kéo cỡ cửa sổ qua mọi khung → vẫn chọn, khung BIM còn, không lỗi
        for (const d of [CO_KHUNG[1], CO_KHUNG[2], CO_KHUNG[3], CO_KHUNG[4], CO_KHUNG[0]]) {
          await pg.setViewportSize({ width: d.w, height: d.h });
          await pg.waitForFunction(k => window.xem.cauNoi.get().khung === k && !!document.querySelector(`.db-khung--${k}`), d.k, { timeout: 30_000 });
          await pg.waitForTimeout(300);
          const t = await ttQ(pg);
          const bimHien = await pg.evaluate(() => { const r = document.querySelector('.db-bim')?.getBoundingClientRect(); return !!r && r.width > 100 && r.height > 100; });
          check(t.khoa === den.k && t.bim === den.k && bimHien && await pg.evaluate(() => window.xem.stage.dangTamDung === true),
            `Q đổi cỡ ${d.w}×${d.h} (${d.k}) khi khung BIM mở: vẫn chọn ${t.khoa}, bimMo ${t.bim}, khung BIM hiện, cảnh tạm dừng`);
        }
        check(await pg.evaluate(() => window.xem.bim.sanSang()), 'Q về 2520×1080: khung BIM vẫn sẵn sàng');
      }
      if (bimOk) await dongBimQ(pg); else await pg.evaluate(() => window.xem.cauNoi.lenh.dongBim());
      check((await ttQ(pg)).khoa === den.k, `Q ${c.k}: đóng khung BIM → vẫn chọn ${den.k}`);
      await boChonQ(pg);

      // ---- khung bảng ngang: nhãn tránh ngăn đang mở; chạm chọn; kéo xoay; chạm đóng ngăn (không chọn) ----
      if (kieu === 'bang-ngang') {
        await pg.evaluate(() => window.xem.home()); await choIdle(pg);
        await pg.waitForFunction(() => window.xem.nhan.ds() > 0, null, { timeout: 120_000, polling: 300 });
        await choNhan(pg);
        // vùng ngăn phải khi mở (bo-tri nganPhai) đo trên ngăn thật: mở, đo hộp, đóng
        const dong0 = await pg.evaluate(() => {
          const k = document.querySelector('.db-khung').getBoundingClientRect(), s = k.width / document.querySelector('.db-khung').offsetWidth;
          const p = { l: k.right - (16 + 360) * s, r: k.right - 16 * s, t: k.top + 152 * s, b: k.bottom - 76 * s };
          const ten = [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].map(e => e.getBoundingClientRect());
          return { n: ten.length, trong: ten.filter(r => r.left < p.r && p.l < r.right && r.top < p.b && p.t < r.bottom).length };
        });
        console.log(`  · ngăn đóng: ${dong0.n} nhãn, ${dong0.trong} nằm ở vùng ngăn phải (ngăn đóng không chặn nhãn)`);
        await pg.evaluate(() => { document.querySelector('.db-ngan-tay--trai')?.click(); document.querySelector('.db-ngan-tay--phai')?.click(); });
        await pg.waitForFunction(() => [...document.querySelectorAll('.db-ngan')].every(e => e.dataset.mo === '1'), null, { timeout: 5_000 });
        await choNhan(pg);
        const mo = await nhanDuoi(pg, '.db-ngan');
        check(mo.n > 0 && mo.che === 0, `Q k1180 Review Focus 2: hai ngăn mở → ${mo.che}/${mo.n} nhãn nằm dưới ngăn (có nhãn hiện)`);
        await pg.keyboard.press('Escape'); // Esc: đóng ngăn (không có lựa chọn)
        await pg.waitForFunction(() => [...document.querySelectorAll('.db-ngan')].every(e => e.hidden), null, { timeout: 5_000 });
        await choNhan(pg);
        const dong1 = await pg.evaluate(() => {
          const k = document.querySelector('.db-khung').getBoundingClientRect(), s = k.width / document.querySelector('.db-khung').offsetWidth;
          const p = { l: k.right - (16 + 360) * s, r: k.right - 16 * s, t: k.top + 152 * s, b: k.bottom - 76 * s };
          const ten = [...document.querySelectorAll('.xm-nhan:not(.is-an) .xm-nhan__ten')].map(e => e.getBoundingClientRect());
          return ten.filter(r => r.left < p.r && p.l < r.right && r.top < p.b && p.t < r.bottom).length;
        });
        check(dong0.trong > 0 && dong1 === dong0.trong, `Q k1180: ngăn đóng không chặn nhãn — vùng ngăn phải có ${dong0.trong} nhãn trước khi mở, ${dong1} sau khi đóng lại`);

        await pg.evaluate(() => window.xem.cauNoi.lenh.batLop('nhan', false)); // chạm thử không trúng nhãn (bấm nhãn = bay tới)
        const ch = await chamCotDen(pg);
        check(!!ch, `Q k1180 Review Focus 3: chạm (touchscreen.tap) lên cột đèn trên cảnh → chọn ${ch?.k}${ch ? ` (${Math.round(ch.x)}, ${Math.round(ch.y)})` : ''}`);
        if (ch) {
          await pg.waitForFunction(() => document.querySelector('.db-ngan--phai')?.dataset.mo === '1', null, { timeout: 5_000 }).catch(() => {});
          const t1 = await ttQ(pg);
          check(t1.phai && await pg.evaluate(() => !!document.querySelector('.db-ngan--phai .db-ts')), 'Q k1180: chạm chọn → ngăn phải tự mở, có thẻ tài sản');
          await keoCham(pg, [[300, 450]], [[520, 500]]);
          const t2 = await ttQ(pg);
          check(t2.cam !== t1.cam && t2.phai && t2.khoa === ch.k, `Q k1180: kéo một ngón trên cảnh → camera đổi (${t2.cam !== t1.cam}), ngăn phải còn mở (${t2.phai}), vẫn chọn`);
          await keoCham(pg, [[350, 420], [550, 420]], [[250, 420], [650, 420]]);
          const t3 = await ttQ(pg);
          check(t3.cam !== t2.cam && t3.phai && t3.khoa === ch.k, `Q k1180: chụm hai ngón → camera đổi (${t3.cam !== t2.cam}), ngăn phải còn mở (${t3.phai}), vẫn chọn`);
          // Esc khi menu ⚙ mở: chỉ đóng menu (ngăn phải còn mở, vẫn chọn)
          await pg.evaluate(() => document.querySelector('.db-gon__cc')?.click());
          await pg.waitForSelector('.db-gon__pop', { timeout: 5_000 });
          await pg.keyboard.press('Escape');
          await pg.waitForTimeout(300);
          const te = await ttQ(pg);
          check(await pg.evaluate(() => !document.querySelector('.db-gon__pop')) && te.phai && te.khoa === ch.k, `Q k1180: Esc khi menu ⚙ mở → chỉ đóng menu (ngăn phải còn mở ${te.phai}, vẫn chọn ${te.khoa === ch.k})`);
          // ngăn TRÁI mở: chạm cảnh chỉ đóng ngăn trái (lần chạm bị dùng, không chọn); ngăn phải không đóng khi chạm ngoài
          await pg.evaluate(() => document.querySelector('.db-ngan-tay--trai')?.click());
          await pg.waitForFunction(() => document.querySelector('.db-ngan--trai')?.dataset.mo === '1', null, { timeout: 5_000 });
          await pg.evaluate(() => { window.xem.picked = null; });
          await pg.touchscreen.tap(560, 430);
          await pg.waitForFunction(() => !!document.querySelector('.db-ngan--trai[hidden]'), null, { timeout: 5_000 }).catch(() => {});
          const t4 = await ttQ(pg);
          check(!t4.trai && t4.phai && t4.khoa === ch.k && await pg.evaluate(() => window.xem.picked === null),
            `Q k1180: ngăn trái mở, chạm cảnh → ngăn trái đóng (${!t4.trai}), không chọn gì mới (vẫn ${t4.khoa}); ngăn phải vẫn mở (${t4.phai})`);
          // ngăn PHẢI mở với đối tượng A: chạm đối tượng B trên cảnh → chọn thẳng B (lần chạm không bị nuốt), ngăn phải còn mở với thẻ B
          const kA = denQ.find(m => m.k !== ch.k).k;
          await pg.evaluate(k => window.xem.cauNoi.lenh.chonTaiSan(k), kA);
          await choThe(pg, kA);
          await pg.waitForFunction(() => document.querySelector('.db-ngan--phai')?.dataset.mo === '1', null, { timeout: 5_000 });
          const xNgan = await pg.evaluate(() => document.querySelector('.db-ngan--phai').getBoundingClientRect().left - 8);
          const ch2 = await chamCotDen(pg, Infinity, { giu: true, chi: ch.k, xMax: xNgan });
          await choThe(pg, ch.k);
          const t5 = await ttQ(pg);
          check(!!ch2 && t5.khoa === ch.k && t5.phai && await pg.evaluate(() => !!document.querySelector('.db-ngan--phai .db-ts')),
            `Q k1180: ngăn phải mở (đang chọn ${kA}), chạm cột đèn khác trên cảnh → chọn ngay ${t5.khoa}, ngăn phải còn mở với thẻ mới`);
        }
        await pg.evaluate(() => window.xem.cauNoi.lenh.batLop('nhan', true));
      }

      // ---- khung bảng dọc: nhãn tránh tấm thẻ; chạm chọn → tab Thông tin; kéo xoay; Mặt cắt bằng hai lần chạm → tab "Dưới" có Trắc dọc ----
      if (kieu === 'bang-doc') {
        await pg.evaluate(() => window.xem.home()); await choIdle(pg);
        await pg.waitForFunction(() => window.xem.nhan.ds() > 0, null, { timeout: 120_000, polling: 300 });
        await choNhan(pg);
        const nd = await nhanDuoi(pg, '#dashboard .db-khung > *');
        check(nd.che === 0 && nd.n > 0, `Q k820 Review Focus 2: ${nd.n} nhãn, ${nd.che} nằm dưới tấm thẻ / panel`);
        const yThe = await pg.evaluate(() => document.querySelector('.db-the').getBoundingClientRect().top);
        await pg.evaluate(() => window.xem.cauNoi.lenh.batLop('nhan', false));
        await pg.evaluate(() => document.querySelector('#db-the-tab-chi-so')?.click());
        const ch = await chamCotDen(pg, yThe - 8);
        check(!!ch, `Q k820 Review Focus 3: chạm lên cột đèn (trên tấm thẻ) → chọn ${ch?.k}${ch ? ` (${Math.round(ch.x)}, ${Math.round(ch.y)})` : ''}`);
        if (ch) {
          await pg.waitForTimeout(300);
          const t1 = await ttQ(pg);
          check(t1.tab === 'thong-tin' && await pg.evaluate(() => !!document.querySelector('#db-the-nd-thong-tin:not([hidden]) .db-ts')), `Q k820: chạm chọn → tab ${t1.tab}, có thẻ tài sản`);
          await keoCham(pg, [[300, 300]], [[500, 340]]);
          const t2 = await ttQ(pg);
          check(t2.cam !== t1.cam && t2.tab === 'thong-tin' && t2.khoa === ch.k, `Q k820: kéo một ngón trên cảnh → camera đổi (${t2.cam !== t1.cam}), tab giữ, vẫn chọn`);
        }
        await boChonQ(pg);
        // Mặt cắt: hai lần chạm trên mặt đất cạnh một ống đã làm (lệch 6–12 m vào trong, camera dốc) — như J, bằng chạm
        await pg.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('mat-cat'));
        await pg.waitForFunction(() => window.xem.cauNoi.get().cheDoNhin === 'mat-cat', null, { timeout: 30_000 });
        const ungVienQ = [];
        for (const ma of meta.haTang?.mang ?? []) {
          const g = await fetch(`${base}/3d/songkhoai/mang/${ma}.json`).then(r => r.json());
          const nut = new Map(g.nut.map(n => [n.id, n]));
          for (const e of g.canh) {
            const p = nut.get(e.a), q = nut.get(e.b), Lc = p && q ? Math.hypot(q.x - p.x, q.y - p.y) : 0;
            if (e.trangThai !== 'da-lam' || Lc < 30) continue;
            const ex = (q.x - p.x) / Lc, ey = (q.y - p.y) / Lc;
            for (const off of [6, 9]) for (const ben of [1, -1]) {
              const d = t => [p.x + ex * Lc * t - ey * off * ben, -(p.y + ey * Lc * t + ex * off * ben)];
              ungVienQ.push({ a: d(0.2), b: d(0.8), ux: ex, uy: ey });
            }
          }
          if (ungVienQ.length > 400) break;
        }
        let datDuoc = null;
        for (const u of ungVienQ.filter((_, i) => i % 37 === 0).slice(0, 8)) {
          const cx = (u.a[0] + u.b[0]) / 2, cz = (u.a[1] + u.b[1]) / 2;
          await pg.evaluate(([cx, cz, ux, uy]) => { const st = window.xem.stage, c = st.camera; st._fly?.done(); c.position.set(cx + uy * 25, 90, cz + ux * 25); st.controls.target.set(cx, 0, cz); st.controls.update(); c.updateMatrixWorld(); }, [cx, cz, u.ux, u.uy]);
          await choIdle(pg);
          const diem = await pg.evaluate(([u, yMax]) => {
            const t = window.xem, R = t.stage._ray(0, 0).constructor, ray = new R(), r = t.stage.renderer.domElement.getBoundingClientRect(), out = [];
            for (const [X, Z] of [u.a, u.b]) {
              ray.set({ x: X, y: 300, z: Z }, { x: 0, y: -1, z: 0 });
              const h = ray.intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
              if (!h || t.laNha(h.object)) return null;
              const v = t.stage.camera.position.clone().set(X, h.point.y, Z).project(t.stage.camera);
              const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
              if (sx < 20 || sx > r.right - 20 || sy < 120 || sy > yMax) return null;
              const tia = t.stage._ray(sx, sy), hh = tia.intersectObject(t.tiles['tat-ca'].group, true).find(h => h.object.visible !== false);
              if (t.ngam.chamNgam(tia) || (hh && t.laNha(hh.object))) return null;
              out.push([sx, sy]);
            }
            return out;
          }, [u, yThe - 8]);
          if (!diem) continue;
          await pg.evaluate(() => window.xem.matCat.xoa());
          for (const [x, y] of diem) { await pg.touchscreen.tap(x, y); await settle(pg, 4); }
          const mc = await pg.evaluate(() => { const m = window.xem.cauNoi.get().matCat; return { a: !!m?.a, b: !!m?.b }; });
          if (mc.a && mc.b) { datDuoc = diem; break; }
        }
        check(!!datDuoc, `Q k820: Mặt cắt — hai lần chạm trên mặt đất đặt hai điểm${datDuoc ? ` (${datDuoc.map(p => p.map(Math.round).join(',')).join(' → ')})` : ''}`);
        if (datDuoc) {
          await pg.waitForFunction(() => { const m = window.xem.cauNoi.get().matCat; return m && m.b && !m.dangTinh && (m.tracDoc || m.thongBao); }, null, { timeout: 120_000, polling: 400 });
          await pg.evaluate(() => document.querySelector('#db-the-tab-duoi')?.click());
          await pg.waitForSelector('#db-the-nd-duoi:not([hidden]) .db-td', { timeout: 30_000 });
          await pg.waitForSelector('#db-the-nd-duoi:not([hidden]) .db-td canvas', { timeout: 15_000 }).catch(() => {});
          await settle(pg, 6);
          const td = await pg.evaluate(() => ({
            td: document.querySelector('#db-the-nd-duoi .db-panel__td')?.textContent ?? '', canvas: !!document.querySelector('#db-the-nd-duoi .db-td canvas'),
            chu: document.querySelector('#db-the-nd-duoi .db-td__chu')?.textContent ?? null, cat: window.xem.stage.renderer.clippingPlanes.length,
          }));
          check(td.cat === 1 && (td.canvas || (td.chu && !/Bấm hai điểm/.test(td.chu))), `Q k820: tab "Dưới" hiện Trắc dọc của mặt cắt vừa đặt — "${td.td}"${td.canvas ? ', có biểu đồ' : `, "${td.chu}"`}, clippingPlanes ${td.cat}`);
          await pg.screenshot({ path: path.join(OUT, 'dashboard-q-k820-mat-cat.png'), timeout: 240_000 }).catch(e => console.log('  · chụp k820 Mặt cắt treo: ' + e.message));
        }
        await pg.evaluate(() => window.xem.cauNoi.lenh.datCheDoNhin('3d'));
        await pg.evaluate(() => window.xem.cauNoi.lenh.batLop('nhan', true));
      }
      await pg.close();
    }
  }
} catch (e) {
  fail('ngoại lệ: ' + (e.stack || e.message));
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
  for (const d of tam) await fs.rm(d, { recursive: true, force: true });
}

console.log(errors.length ? `\nHỎNG ${errors.length} kiểm tra` : '\nMọi kiểm tra qua');
process.exit(errors.length ? 1 : 0);
