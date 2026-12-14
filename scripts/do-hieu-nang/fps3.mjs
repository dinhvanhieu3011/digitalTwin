// Đo fps / lệnh vẽ / tam giác trên GPU thật (Chromium có cửa sổ, 2520×1080, camera xoay). Chạy từ gốc dự án: node scripts/do-hieu-nang/fps3.mjs (3D: mặc định (có Quy hoạch) / tắt nhãn (3 lượt xen kẽ bật-tắt, lấy trung vị) / tắt Quy hoạch / tắt bóng / tắt nhà). Cần dist/ và data/ có sẵn.
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180000);
await page.goto(`http://127.0.0.1:${s.address().port}/`);
await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
await page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
await page.waitForTimeout(2500);
const r = await page.evaluate(async () => {
  const x = window.xem, st = x.stage, rd = st.renderer;
  const byLop = {}, byMat = {};
  x.tiles['tat-ca'].forEachLoadedModel((sc, tile) => {
    const uri = String(tile?.content?.uri || tile?.__basePath || '');
    let vis = true; for (let o = sc; o; o = o.parent) if (o.visible === false) { vis = false; break; }
    sc.traverse(o => {
      if (!(o.isMesh || o.isInstancedMesh)) return;
      const g = o.geometry, tri = Math.round((g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (o.isInstancedMesh ? o.count : 1));
      const m = Array.isArray(o.material) ? 'multi' : (o.material?.name || '(không tên)');
      const k = (sc.parent ? 'hiện' : 'đệm') + '|' + (m.length > 18 ? 'glb-riêng' : m);
      (byMat[k] ??= [0, 0]); byMat[k][0]++; byMat[k][1] += tri;
    });
  });
  const fps = async () => { const ts = []; let last = performance.now(); const t0 = last; await new Promise(res => { const f = () => { const n = performance.now(); ts.push(n - last); last = n; n - t0 < 3000 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }); ts.shift(); return +(1000 / (ts.reduce((a, b) => a + b, 0) / ts.length)).toFixed(1); };
  const out = { calls: rd.info.render.calls, tri: rd.info.render.triangles };
  window.__x = setInterval(() => st.rotate(0.6), 16);
  out.fps_macDinh = await fps();   // Quy hoạch mặc định BẬT (qh-thiet-bi cũng tải ở 3D)
  const cho = ms => new Promise(q => setTimeout(q, ms));
  // Nhãn (spec 7.10 điểm 2): xen kẽ bật / tắt 3 lượt để loại nhiễu; tụt ≤ 5 % so với tắt nhãn. Bật = mặc định (lớp 'nhan' bật).
  const trungVi = a => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
  const cobat = [out.fps_macDinh], cotat = [];
  for (let i = 0; i < 3; i++) {
    x.cauNoi.lenh.batLop('nhan', false); await cho(800); cotat.push(await fps());
    x.cauNoi.lenh.batLop('nhan', true); await cho(800); if (i < 2) cobat.push(await fps());
  }
  out.nhan = { soNhanHien: x.nhan.ds(), bat: cobat, tat: cotat, fps_batNhan: trungVi(cobat), fps_tatNhan: trungVi(cotat) };
  out.nhan.tutPhanTram = +((1 - out.nhan.fps_batNhan / out.nhan.fps_tatNhan) * 100).toFixed(1);
  const rong = async () => { for (let i = 0; i < 600; i++) { if (Object.values(x.tiles).every(t => !t || (t.loadProgress >= 1 && t.stats.downloading + t.stats.parsing + t.stats.queued === 0))) return; await cho(500); } };
  x.cauNoi.set({ quyHoach: false }); await cho(1500); await rong(); await cho(1500);
  out.fps_tatQuyHoach = await fps(); out.calls_tatQuyHoach = rd.info.render.calls;
  x.cauNoi.set({ quyHoach: true }); await cho(1500); await rong(); await cho(1500);
  rd.shadowMap.enabled = false; st.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  await new Promise(q => setTimeout(q, 800)); out.fps_tatBong = await fps(); out.calls_tatBong = rd.info.render.calls;
  rd.shadowMap.enabled = true; st.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  x.cauNoi.lenh.batLop('nha', false); await new Promise(q => setTimeout(q, 800)); out.fps_tatNha = await fps(); out.calls_tatNha = rd.info.render.calls;
  clearInterval(window.__x);
  return { out, byMat: Object.fromEntries(Object.entries(byMat).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14)) };
});
console.log(JSON.stringify(r.out)); for (const [k, v] of Object.entries(r.byMat)) console.log(' ', k.padEnd(28), 'mesh', String(v[0]).padStart(6), 'tam giác', v[1]);
await b.close(); s.close();
