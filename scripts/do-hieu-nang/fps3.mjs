// Đo fps / lệnh vẽ / tam giác trên GPU thật (Chromium có cửa sổ, 2520×1080, camera xoay). Chạy từ gốc dự án: node scripts/do-hieu-nang/fps3.mjs (3D: mặc định (có Quy hoạch) / thẻ tài sản mở (3 lượt xen kẽ, trung vị; tụt ≤ 5 %) / khung BIM mở (cảnh 0 khung/giây, khung BIM ≥ 30) / tắt nhãn (3 lượt xen kẽ bật-tắt, lấy trung vị) / tắt Quy hoạch / tắt bóng / tắt nhà). Cần dist/ và data/ có sẵn.
// FPS_CHI_TAI_SAN=1: chỉ đo phần tài sản (mặc định + thẻ + khung BIM).
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
const s = createServer({ dataRoot: 'data', distRoot: 'dist', log: () => {} });
await new Promise(r => s.listen(0, '127.0.0.1', r));
let b;
try {
  b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-size=2560,1200', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  const page = await b.newPage({ viewport: { width: 2520, height: 1080 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(180000);
  await page.goto(`http://127.0.0.1:${s.address().port}/`);
  await page.waitForFunction(() => window.xem?.ready === true || window.xem?.error);
  await page.waitForFunction(() => { const x = window.xem; for (const t of Object.values(x.tiles)) if (t && (t.loadProgress < 1 || t.stats.downloading + t.stats.parsing + t.stats.queued > 0 || !t.root)) return false; return !!x.tiles.lo; }, null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(2500);
  const LO_GAN = { x: 100, y: -350, dist: 600, pitch: 70 }; // quanh lô CN-L-08…13 (dãy lô gần trục chính): ở đây hiện nhiều nhãn lô nhất (chồng hộp / ô chắn giới hạn số nhãn; số thật in ở soNhanHien)
  const CHI_TS = process.env.FPS_CHI_TAI_SAN === '1';
  const r = await page.evaluate(async ([lo, CHI_TS]) => {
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
    // Hồ sơ tài sản (bản dựng có tai-san/): thẻ tài sản mở / đóng xen kẽ 3 lượt (trung vị; tụt ≤ 5 %), rồi khung BIM mở: cảnh tạm dừng
    // (xem.soKhung đứng yên → 0 khung/giây), khung BIM đo bằng requestAnimationFrame (vòng vẽ riêng setAnimationLoop).
    if (x.taiSan) {
      const trungViTs = a => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
      const den = x.taiSan.ds.find(m => m.l === 'den' && m.s === 'da-lam' && m.bim);
      const mo = [], dong = [];
      for (let i = 0; i < 3; i++) {
        for (const k of i % 2 === 0 ? [false, true] : [true, false]) {
          if (k) x.cauNoi.lenh.chonTaiSan(den.k); else x.cauNoi.lenh.chonDoiTuong(null);
          await cho(1200);
          if (!!document.querySelector('.db-ts') !== k) throw new Error(`thẻ tài sản ${k ? 'không mở' : 'không đóng'}`);
          (k ? mo : dong).push(await fps());
        }
      }
      const fm = trungViTs(mo), fd = trungViTs(dong);
      out.the = { mo, dong, fps_theMo: fm, fps_theDong: fd, tutPhanTram: +((1 - fm / fd) * 100).toFixed(1) };
      x.cauNoi.lenh.chonTaiSan(den.k); await cho(800);
      document.querySelector('.db-ts__bim').click();
      for (let i = 0; i < 200 && !x.bim.sanSang(); i++) await cho(100);
      if (!x.bim.sanSang()) throw new Error('khung BIM không sẵn sàng sau 20 s');
      await cho(1000);
      const n0 = x.soKhung, t0 = performance.now();
      const fpsBim = await fps();
      out.bim = { loai: den.kl, fps_khungBim: fpsBim, fps_canh: +((x.soKhung - n0) / ((performance.now() - t0) / 1000)).toFixed(1), dangTamDung: st.dangTamDung };
      x.cauNoi.lenh.dongBim(); x.cauNoi.lenh.chonDoiTuong(null); await cho(1000);
    }
    if (CHI_TS) { clearInterval(window.__x); return { out, byMat: {} }; }
    // Nhãn (spec 7.10 điểm 2): xen kẽ bật / tắt 3 lượt để loại nhiễu; tụt ≤ 5 % so với tắt nhãn. Bật = mặc định (lớp 'nhan' bật).
    // Hai góc: toàn cảnh (ít nhãn: công trình + trục + cổng) và bay gần dãy lô CN-L (600 m, nghiêng 70°: nhiều nhãn lô nhất). Có kiểm công tắc thật sự đổi trạng thái.
    const rong = async () => { for (let i = 0; i < 600; i++) { if (Object.values(x.tiles).every(t => !t || (t.loadProgress >= 1 && t.stats.downloading + t.stats.parsing + t.stats.queued === 0))) return; await cho(500); } };
    const trungVi = a => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
    const doNhan = async (luot = 3) => {
      const bat = [], tat = []; let nhanHien = 0;
      for (let i = 0; i < luot; i++) {
        for (const k of i % 2 === 0 ? [false, true] : [true, false]) { // đảo thứ tự mỗi lượt để loại độ lệch do thứ tự
          x.cauNoi.lenh.batLop('nhan', k); await cho(800);
          if (x.nhan.tat() === k || (k ? x.nhan.ds() === 0 : x.nhan.ds() !== 0)) throw new Error(`${k ? 'bật' : 'tắt'} nhãn không có tác dụng`);
          if (k) nhanHien = x.nhan.ds();
          (k ? bat : tat).push(await fps());
        }
      }
      const b = trungVi(bat), t = trungVi(tat);
      return { soNhanHien: nhanHien, bat, tat, fps_batNhan: b, fps_tatNhan: t, tutPhanTram: +((1 - b / t) * 100).toFixed(1) };
    };
    out.nhan_toanCanh = await doNhan();
    st.flyTo({ ...lo, ms: 10 }); await cho(1500); await rong(); await cho(4000);
    out.nhan_ganLo = await doNhan(6);
    x.home(); await cho(1500); await rong(); await cho(1500);
    x.cauNoi.set({ quyHoach: false }); await cho(1500); await rong(); await cho(1500);
    out.fps_tatQuyHoach = await fps(); out.calls_tatQuyHoach = rd.info.render.calls;
    x.cauNoi.set({ quyHoach: true }); await cho(1500); await rong(); await cho(1500);
    rd.shadowMap.enabled = false; st.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    await new Promise(q => setTimeout(q, 800)); out.fps_tatBong = await fps(); out.calls_tatBong = rd.info.render.calls;
    rd.shadowMap.enabled = true; st.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    x.cauNoi.lenh.batLop('nha', false); await new Promise(q => setTimeout(q, 800)); out.fps_tatNha = await fps(); out.calls_tatNha = rd.info.render.calls;
    clearInterval(window.__x);
    return { out, byMat: Object.fromEntries(Object.entries(byMat).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14)) };
  }, [LO_GAN, CHI_TS]);
  console.log(JSON.stringify(r.out)); for (const [k, v] of Object.entries(r.byMat)) console.log(' ', k.padEnd(28), 'mesh', String(v[0]).padStart(6), 'tam giác', v[1]);
} finally {
  await b?.close();
  await new Promise(r => s.close(r));
}
