// Như fps3.mjs nhưng cho chế độ Ngầm: 3D → Ngầm 7 mạng → + Quy hoạch → tắt bóng (so sánh) → về 3D. Chạy từ gốc dự án: node scripts/do-hieu-nang/fps-ngam.mjs
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180000);
await page.goto(`http://127.0.0.1:${s.address().port}/`);
await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
await page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.traffic && !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
await page.waitForTimeout(2500);
const r = await page.evaluate(async () => {
  const x = window.xem, st = x.stage, rd = st.renderer;
  const cho = ms => new Promise(q => setTimeout(q, ms));
  const rong = async () => { for (let i = 0; i < 600; i++) { const ok = Object.values(x.tiles).every(t => !t || (t.loadProgress >= 1 && t.stats.downloading + t.stats.parsing + t.stats.queued === 0)); if (ok) return; await cho(500); } };
  const fps = async () => { const ts = []; let last = performance.now(); const t0 = last; await new Promise(res => { const f = () => { const n = performance.now(); ts.push(n - last); last = n; n - t0 < 4000 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }); ts.shift(); const sum = ts.reduce((a, b) => a + b, 0); return { fps: +(1000 / (sum / ts.length)).toFixed(1), toiThieu: +(1000 / Math.max(...ts)).toFixed(1) }; };
  const dang = () => ({ calls: rd.info.render.calls, tri: rd.info.render.triangles });
  const bam = ten => { const e = [...document.querySelectorAll('.db-cdn button')].find(b => b.textContent.trim() === ten); e.click(); };
  const out = {};
  window.__x = setInterval(() => st.rotate(0.6), 16);
  // 3D mặc định, toàn cảnh
  out.ba_d = { ...dang(), ...(await fps()) };
  // Ngầm, 7 lớp
  bam('Ngầm'); await cho(1500); await rong(); await cho(2500);
  out.ngam = { lop: x.ngam.lopDangCo().length, ...dang(), ...(await fps()) };
  // Ngầm + Quy hoạch
  document.querySelector('.db-ln__gap')?.getAttribute('aria-expanded') !== 'true' && document.querySelector('.db-ln__gap')?.click(); await cho(300);
  document.querySelector('button[aria-label="Bật/tắt Hiện phần theo quy hoạch"]').click(); await cho(1500); await rong(); await cho(2500);
  out.ngamQh = { lop: x.ngam.lopDangCo().length, ...dang(), ...(await fps()) };
  // Ngầm tự tắt bóng đổ (cauHinhCanh.bong = false); bật lại tạm thời để biết bóng tốn bao nhiêu
  out.ngamQh_bongTat = x.stage.sun.castShadow === false;
  st.setBong(true); await cho(1000); out.ngamQhCoBong = { ...dang(), ...(await fps()) };
  st.setBong(false);
  // Mặt cắt cũng ở 7 lớp + qh cho tham khảo bị bỏ: về 3D
  document.querySelector('button[aria-label="Bật/tắt Hiện phần theo quy hoạch"]').click(); bam('3D'); await cho(2000); await rong(); await cho(2000);
  out.ba_d_sau = { ...dang(), ...(await fps()) };
  clearInterval(window.__x);
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close(); s.close();
