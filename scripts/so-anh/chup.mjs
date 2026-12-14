// So ảnh cảnh dựng với nền ảnh vệ tinh (spec 7.10 điểm 3), GPU thật, chỉ đọc. Chạy từ gốc dự án: node scripts/so-anh/chup.mjs
// → tests/out/so-anh-<k>-canh.png (cảnh đầy đủ) + so-anh-<k>-ve-tinh.png (ẩn mọi lớp tile + nhãn: chỉ nền vệ tinh) + tests/out/so-anh.html.
// 6 vị trí: toàn cảnh, Cổng chính, cụm XLNT (HT-04), trạm biến áp (HT-08), Trục chính, khu xưởng CN-L-12 (toạ độ lấy từ nhan.json của bản tile hiện hành). Máy chủ tạm cổng 0; cần dist/ và data/.
// Nền vệ tinh tải từ Internet (Esri): ngoại tuyến thì ảnh "ve-tinh" chỉ còn màu nền.
// Toạ độ flyTo của stage: x Đông, y Bắc (mét cục bộ), dist = khoảng cách camera, pitch = độ nghiêng (0 = thẳng xuống).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

// Mọi vị trí đọc từ nhan.json của bản tile hiện hành (x Đông, y cao, z = −Bắc → flyTo { x, y: −z }); không phụ thuộc cong-trinh-dac-biet.json / lo.json.
const rev = JSON.parse(fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8')).rev;
const nhanTile = JSON.parse(fs.readFileSync(`data/tiles/songkhoai/v${rev}/nhan.json`, 'utf8')).nhan;
const nh = (tieuChi, mo) => { const n = nhanTile.find(tieuChi); if (!n) throw new Error(`nhan.json v${rev} thiếu ${mo}`); return { x: n.x, y: -n.z }; };
const cong = nh(q => q.loai === 'cong', 'nhãn cổng (loai "cong")'), truc = nh(q => q.loai === 'truc', 'nhãn trục (loai "truc")');
const lotCN = nh(q => q.id === 'lo:CN-L-12', 'nhãn lô CN-L-12');
const ht04 = nh(q => q.id === 'ct:HT-04', 'nhãn ct:HT-04'), ht08 = nh(q => q.id === 'ct:HT-08', 'nhãn ct:HT-08');

const VITRI = [
  ['1', 'Toàn cảnh', null],
  ['2', 'Cổng chính', { x: cong.x, y: cong.y, dist: 500, pitch: 45 }],
  ['3', 'Cụm XLNT HT-04', { x: ht04.x, y: ht04.y, dist: 350, pitch: 3 }],
  ['4', 'Trạm biến áp HT-08', { x: ht08.x, y: ht08.y, dist: 300, pitch: 3 }],
  ['5', 'Trục chính đoạn giữa', { x: truc.x, y: truc.y, dist: 600, pitch: 3 }],
  ['6', 'Khu xưởng CN-L-12', { x: lotCN.x, y: lotCN.y, dist: 400, pitch: 3 }],
];

fs.mkdirSync('tests/out', { recursive: true });
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
let b;
const hang = [];
try {
  b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200'] });
  const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:${s.address().port}/`);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
  const idle = () => page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
  await idle();
  await page.evaluate(() => { document.getElementById('dashboard').style.visibility = 'hidden'; });
  for (const [k, ten, v] of VITRI) {
    await page.evaluate(v => (v ? window.xem.stage.flyTo({ ...v, ms: 10 }) : window.xem.home()), v);
    await page.waitForTimeout(1500); await idle(); await page.waitForTimeout(4000);
    await page.screenshot({ path: `tests/out/so-anh-${k}-canh.png` });
    // ẩn nhãn TRƯỚC (batLop chạy apDungLop → đặt lại group.visible của lớp 'lo'), rồi ẩn mọi lớp tile → chỉ nền vệ tinh
    await page.evaluate(() => { const x = window.xem; x.cauNoi.lenh.batLop('nhan', false); window.__an = []; for (const t of Object.values(x.tiles)) if (t) { window.__an.push([t, t.group.visible]); t.group.visible = false; } });
    await page.waitForTimeout(3500);
    const kt = await page.evaluate(() => { const x = window.xem; return { nhanTat: x.nhan.tat(), conHien: Object.entries(x.tiles).filter(([, t]) => t && t.group.visible).map(([k]) => k) }; });
    if (!kt.nhanTat || kt.conHien.length) throw new Error(`ảnh vệ tinh ${k}: nhãn tắt=${kt.nhanTat}, lớp còn hiện: ${kt.conHien.join(',')}`);
    await page.screenshot({ path: `tests/out/so-anh-${k}-ve-tinh.png` });
    await page.evaluate(() => { for (const [t, v] of window.__an) t.group.visible = v; window.xem.cauNoi.lenh.batLop('nhan', true); });
    hang.push({ k, ten, v });
    console.log('chụp', k, ten, v ? `x ${v.x.toFixed(0)} y ${v.y.toFixed(0)} dist ${v.dist} pitch ${v.pitch}` : 'xem.home()');
  }
} finally {
  await b?.close();
  await new Promise(r => s.close(r));
}

const html = `<!doctype html><meta charset="utf-8"><title>So ảnh cảnh dựng – vệ tinh (bản v${rev})</title>
<style>body{font:14px system-ui;background:#111;color:#ddd;margin:16px}h2{margin:24px 0 4px}p{margin:0 0 6px;color:#9ab}.c{display:flex;gap:8px}.c figure{margin:0;flex:1}.c img{width:100%;display:block}figcaption{color:#9ab;padding:2px 0}</style>
<h1>So ảnh cảnh dựng với nền vệ tinh – bản tile v${rev}</h1>
${hang.map(h => `<h2>${h.k}. ${h.ten}</h2><p>${h.v ? `x ${h.v.x.toFixed(0)} m (Đông), y ${h.v.y.toFixed(0)} m (Bắc), cách ${h.v.dist} m, nghiêng ${h.v.pitch}°` : 'toàn cảnh (xem.home())'}</p>
<div class="c"><figure><img src="so-anh-${h.k}-canh.png"><figcaption>cảnh dựng + nhãn</figcaption></figure><figure><img src="so-anh-${h.k}-ve-tinh.png"><figcaption>chỉ nền vệ tinh</figcaption></figure></div>`).join('\n')}`;
fs.writeFileSync('tests/out/so-anh.html', html);
console.log('ghi tests/out/so-anh.html');
