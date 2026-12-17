// Đo khung hình/giây cảnh 3D ở MỘT cỡ cửa sổ (mặc định 1512×860 → khung Dashboard k1440, MacBook 14") cho hai bản dựng, xen kẽ:
// mỗi lượt mở trang mới, chờ tile nạp xong, camera xoay liên tục, đo 3 s; trung vị các lượt; tụt (%) của bản sau so với bản trước.
// GPU thật (Chromium có cửa sổ, tắt vsync). Chạy từ gốc dự án:
//   node scripts/do-hieu-nang/fps-khung.mjs <dist-trước> <dist-sau> [rộng cao] [số lượt] [phân hệ]
// vd. so nhánh với main: build main vào thư mục khác (git worktree + node build.mjs --out <thư mục>), rồi
//   node scripts/do-hieu-nang/fps-khung.mjs <dist-main> dist 1512 860 3 tong-quan
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const [truoc, sau] = [process.argv[2], process.argv[3]];
if (!truoc || !sau) { console.error('cần <dist-trước> <dist-sau>'); process.exit(2); }
const W = Number(process.argv[4] ?? 1512), H = Number(process.argv[5] ?? 860), LUOT = Number(process.argv[6] ?? 3), PH = process.argv[7] ?? 'tong-quan';

const moMay = async (dist) => { const s = createServer({ dataRoot: 'data', distRoot: dist, log: () => {} }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return s; };
const may = { truoc: await moMay(truoc), sau: await moMay(sau) };
const trungVi = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
let b;
try {
  b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', `--window-size=${W + 40},${H + 160}`, '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  const kq = { truoc: [], sau: [] }, khung = {};
  for (let i = 0; i < LUOT; i++) {
    for (const ten of i % 2 === 0 ? ['truoc', 'sau'] : ['sau', 'truoc']) { // đảo thứ tự mỗi lượt
      const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(300_000);
      await page.goto(`http://127.0.0.1:${may[ten].address().port}/?phan-he=${PH}`);
      await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
      await page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300_000, polling: 500 });
      await page.waitForTimeout(2500);
      const r = await page.evaluate(async () => {
        const x = window.xem, st = x.stage;
        const fps = async () => { const ts = []; let last = performance.now(); const t0 = last; await new Promise((res) => { const f = () => { const n = performance.now(); ts.push(n - last); last = n; n - t0 < 3000 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }); ts.shift(); return +(1000 / (ts.reduce((a, c) => a + c, 0) / ts.length)).toFixed(1); };
        const id = setInterval(() => st.rotate(0.6), 16);
        await new Promise((q) => setTimeout(q, 800));
        const v = await fps();
        clearInterval(id);
        return { fps: v, khung: x.cauNoi.get().khung ?? (document.getElementById('hep')?.hidden === false ? 'hẹp (Dashboard ẩn)' : 'k2520'), calls: st.renderer.info.render.calls };
      });
      kq[ten].push(r.fps); khung[ten] = r.khung;
      console.log(`lượt ${i + 1} ${ten.padEnd(5)} ${r.fps} khung/giây (khung ${r.khung}, ${r.calls} lệnh vẽ)`);
      await page.close();
    }
  }
  const t = trungVi(kq.truoc), s = trungVi(kq.sau);
  console.log(JSON.stringify({ co: `${W}×${H}`, phanHe: PH, khung, truoc: kq.truoc, sau: kq.sau, trungViTruoc: t, trungViSau: s, tutPhanTram: +((1 - s / t) * 100).toFixed(1) }));
} finally {
  await b?.close();
  for (const s of Object.values(may)) await new Promise((r) => s.close(r));
}
