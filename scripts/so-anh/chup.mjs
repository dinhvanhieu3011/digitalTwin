// So ảnh cảnh dựng với nền ảnh vệ tinh (spec 7.10 điểm 3), GPU thật, chỉ đọc. Chạy từ gốc dự án: node scripts/so-anh/chup.mjs
// → tests/out/so-anh-<k>-canh.png (cảnh đầy đủ) + so-anh-<k>-ve-tinh.png (ẩn mọi lớp tile + nhãn: chỉ nền vệ tinh) + tests/out/so-anh.html.
// 6 vị trí: toàn cảnh, Cổng chính, cụm XLNT (HT-04), trạm biến áp (HT-08), trục chính đoạn giữa, khu xưởng CN-L. Máy chủ tạm cổng 0; cần dist/ và data/.
// Nền vệ tinh tải từ Internet (Esri): ngoại tuyến thì ảnh "ve-tinh" chỉ còn màu nền.
// Toạ độ flyTo của stage: x Đông, y Bắc (mét cục bộ), dist = khoảng cách camera, pitch = độ nghiêng (0 = thẳng xuống).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';
import { lotToLocal } from '../../src/saban/lots.js';

const doc = f => JSON.parse(fs.readFileSync(`data/du-an/songkhoai/${f}`, 'utf8'));
const duAn = doc('du-an.json'), ctdb = doc('cong-trinh-dac-biet.json');
const proj = makeEllipsoidProjection(duAn.goc.lat, duAn.goc.lon);
const hien = fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8');
const rev = JSON.parse(hien).rev;
const nhanTile = JSON.parse(fs.readFileSync(`data/tiles/songkhoai/v${rev}/nhan.json`, 'utf8')).nhan; // x Đông, y cao, z = −Bắc
const nh = id => { const n = nhanTile.find(q => q.id === id); if (!n) throw new Error(`thiếu nhãn ${id}`); return { x: n.x, y: -n.z }; };
const cong = ctdb.diem.find(d => d.loai === 'cong'), truc = ctdb.diem.find(d => d.loai === 'truc');
const congXY = proj.toXY(cong.lon, cong.lat), trucXY = proj.toXY(truc.lon, truc.lat);
const lotCN = (() => {
  const lo = doc('lo.json'); const ds = Array.isArray(lo) ? lo : lo.lo || lo.features || [];
  const l = ds.find(q => (q.ma ?? q.id ?? q.props?.ma) === 'CN-L-12'); if (!l) throw new Error('thiếu lô CN-L-12 trong lo.json');
  const c = lotToLocal(l, proj).center; return { x: c[0], y: c[1] };
})();
const ht04 = nh('ct:HT-04'), ht08 = nh('ct:HT-08');

const VITRI = [
  ['1', 'Toàn cảnh', null],
  ['2', 'Cổng chính', { x: congXY[0], y: congXY[1], dist: 500, pitch: 45 }],
  ['3', 'Cụm XLNT HT-04', { x: ht04.x, y: ht04.y, dist: 350, pitch: 3 }],
  ['4', 'Trạm biến áp HT-08', { x: ht08.x, y: ht08.y, dist: 300, pitch: 3 }],
  ['5', 'Trục chính đoạn giữa', { x: trucXY[0], y: trucXY[1], dist: 600, pitch: 3 }],
  ['6', 'Khu xưởng CN-L-12', { x: lotCN.x, y: lotCN.y, dist: 400, pitch: 3 }],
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
const hang = [];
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
await b.close(); s.close();

const html = `<!doctype html><meta charset="utf-8"><title>So ảnh cảnh dựng – vệ tinh (bản v${rev})</title>
<style>body{font:14px system-ui;background:#111;color:#ddd;margin:16px}h2{margin:24px 0 4px}p{margin:0 0 6px;color:#9ab}.c{display:flex;gap:8px}.c figure{margin:0;flex:1}.c img{width:100%;display:block}figcaption{color:#9ab;padding:2px 0}</style>
<h1>So ảnh cảnh dựng với nền vệ tinh – bản tile v${rev}</h1>
${hang.map(h => `<h2>${h.k}. ${h.ten}</h2><p>${h.v ? `x ${h.v.x.toFixed(0)} m (Đông), y ${h.v.y.toFixed(0)} m (Bắc), cách ${h.v.dist} m, nghiêng ${h.v.pitch}°` : 'toàn cảnh (xem.home())'}</p>
<div class="c"><figure><img src="so-anh-${h.k}-canh.png"><figcaption>cảnh dựng + nhãn</figcaption></figure><figure><img src="so-anh-${h.k}-ve-tinh.png"><figcaption>chỉ nền vệ tinh</figcaption></figure></div>`).join('\n')}`;
fs.writeFileSync('tests/out/so-anh.html', html);
console.log('ghi tests/out/so-anh.html');
