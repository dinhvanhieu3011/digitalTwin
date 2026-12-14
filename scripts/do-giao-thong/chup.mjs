// Chụp 24 ảnh kiểm giao thông theo IFC thiết kế (spec 7.9) trên bản tile hiện hành, GPU thật, chỉ đọc. Chạy từ gốc dự án:
// node scripts/do-giao-thong/chup.mjs → tests/out/gt-<n>-<ten>.png (2520×1080, ẩn dashboard). Máy chủ tạm cổng 0; cần dist/ và data/.
// Toạ độ flyTo của stage: x Đông, y Bắc (mét cục bộ), dist = khoảng cách camera, pitch = độ nghiêng (0 = thẳng xuống).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const CANH = [
  ['1-toan-canh', null],                                                // xem.home()
  ['2-truc-dong', { x: 900, y: -560, dist: 420, pitch: 58 }],
  ['3-nut-giua', { x: -600, y: -60, dist: 380, pitch: 50 }],
  ['4-dau-tay-xuong', { x: -2380, y: 330, dist: 500, pitch: 3 }],
  ['5-doan-xa', { x: 1700, y: -700, dist: 300, pitch: 62 }],
  // ngã giao cắt trục chính: nút roadnet (x -1325, y -137, bán kính 61,5 m) cách mép hào 9 m — nút gần hào nhất trong M.osm.junctions
  ['6-nga-giao-truc', { x: -1325, y: -137, dist: 260, pitch: 55 }],
  // đường nhánh đoạn "chưa làm": cụm cây xanh trangThai 'chua-lam' (79 cây / bán kính 60 m) cạnh mặt đường, quanh (-2562, 585)
  ['7-nhanh-chua-lam', { x: -2562, y: 585, dist: 220, pitch: 55 }],
  // góc thấp nhìn dọc hào: tim hào ở x = −300 là y ≈ −566 (hào y −594…−539), camera gần ngang
  ['8-goc-thap-dao-hao', { x: -300, y: -566, dist: 160, pitch: 74 }],
  // kênh giữa hai đường một chiều (K-25, K-26…): lô Songsuoi dưới mặt đường IFC — nước, không mặt đường, không cây
  ['9-kenh-giua', { x: 340, y: -725, dist: 250, pitch: 55 }],
  // kênh nhánh K-9 nhìn thẳng xuống: viên thuốc hai đầu tròn, phần lô còn lại là mặt đường (điểm 4d)
  ['10-kenh-nhanh-k9', { x: 233, y: -87, dist: 220, pitch: 3 }],
  // đầu hào bo tròn hai phía ngã tư đầu tây + một ngã giao n7: quanh hào không còn đuôi nước (điểm 4d, hành lang ±12 m)
  ['11-dau-hao-dong-ngatu', { x: -2365, y: 385, dist: 120, pitch: 3 }],
  ['12-dau-hao-tay-ngatu', { x: -2550, y: 520, dist: 160, pitch: 3 }],
  ['13-dau-hao-n7', { x: 1859, y: -869, dist: 220, pitch: 3 }],
  // lô cây xanh chuyên dụng rộng dưới mặt đường (điểm 4b, 2026-12-14): hào nước bo tròn hai đầu giữa hai đường, không mảng xanh / cây trong nước
  ['14-cxcd-029', { x: 763, y: -487, dist: 500, pitch: 3 }],
  ['15-cxcd-008', { x: 781, y: -1050, dist: 500, pitch: 3 }],
  ['16-cxcd-033', { x: -1309, y: 454, dist: 500, pitch: 3 }],
  ['17-cxcd-028', { x: -1548, y: -590, dist: 500, pitch: 3 }],
  // hào liền giữa các ngã giao (điểm 4e, 2026-12-14): hai viên thuốc liên tiếp trên cùng đường nhánh, khe < 120 m không ngã giao → một hào; khe có ngã giao vẫn đầu tròn
  ['18-noi-cxcd-033', { x: -1309, y: 454, dist: 600, pitch: 3 }],
  ['19-noi-1528', { x: -1528, y: -540, dist: 700, pitch: 3 }],
  ['20-noi-cxcd-029', { x: 763, y: -487, dist: 700, pitch: 3 }],
  ['21-noi-tay', { x: -2440, y: 1060, dist: 500, pitch: 3 }],
  // hai tim quy hoạch nối đuôi nhau (CXCD-020+K-3+K-4 / CXCD-033): khe quanh (−1490, 586) liền nước, không khúc đường chắn
  ['22-noi-duoi-tim', { x: -1490, y: 586, dist: 200, pitch: 3 }],
  // lô trải qua hai tim nối đuôi (CXCD-029, y −735…−240, tim đổi ở y ≈ −470): cả dải là nước, đầu tròn hai đầu — nghiêng giống ảnh chủ dự án và nhìn xuống
  ['23-cxcd-029-nghieng', { x: 762, y: -480, dist: 650, pitch: 50 }],
  ['24-cxcd-029-xuong', { x: 762, y: -480, dist: 600, pitch: 3 }],
];

fs.mkdirSync('tests/out', { recursive: true });
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200'] });
const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(240000);
await page.goto(`http://127.0.0.1:${s.address().port}/`);
await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
const idle = () => page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
await idle();
await page.evaluate(() => { document.getElementById('dashboard').style.visibility = 'hidden'; });
for (const [ten, v] of CANH) {
  await page.evaluate(v => (v ? window.xem.stage.flyTo({ ...v, ms: 10 }) : window.xem.home()), v);
  await page.waitForTimeout(1500); await idle(); await page.waitForTimeout(4000);
  await page.screenshot({ path: `tests/out/gt-${ten}.png` });
  console.log('chụp', ten);
}
await b.close(); s.close();
