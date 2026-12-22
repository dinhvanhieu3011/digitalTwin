// Đo tốc độ người xem cảm nhận được, so với đích trong spec 2026-12-22 mục 1. Mỗi lượt là một hồ sơ trình duyệt MỚI (chưa có tệp, chưa có
// shader trong bộ đệm) rồi mở lại lần hai. Cần Chrome có card đồ hoạ; không có thì kết quả không dùng để so.
//   node tests/e2e/do-tai.mjs [địa chỉ] [--luot 5] [--cpu 4] [--tre 30] [--mbps 50]
//   Không có địa chỉ: tự mở máy chủ với dist/ và data/ (đặt TWIN_BAN=<N> để đo bản nháp).
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';

const { values: v, positionals: [diaChi] } = parseArgs({ allowPositionals: true, options: { luot: { type: 'string', default: '5' }, cpu: { type: 'string', default: '1' }, tre: { type: 'string', default: '30' }, mbps: { type: 'string', default: '50' } } });
const [LUOT, CPU, TRE, MBPS] = [v.luot, v.cpu, v.tre, v.mbps].map(Number);
let server = null, url = diaChi;
if (!url) {
  server = createServer({ dataRoot: process.env.TWIN_DATA ?? 'data', distRoot: 'dist' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}

const DICH = CPU > 1 ? { 'mo-dau.nhaHien': 4500, 'ngam-dau.xong': 6000, 'ngam-lai.xong': 5000 }
  : { 'mo-dau.nhaHien': 2200, 'mo-dau.hetKhung': 2500, 'mo-lai.nhaHien': 1000, 'ngam-dau.xong': 1500, 'ngam-lai.xong': 800 };
const giua = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const kq = {};
const ghi = (ten, o) => { for (const [k, x] of Object.entries(o)) (kq[`${ten}.${k}`] ??= []).push(Math.round(x)); };

const tuy = { headless: true, viewport: { width: 1920, height: 1080 }, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] };
let gpu = '';
for (let i = 0; i < LUOT; i++) {
  const hoSo = fs.mkdtempSync(path.join(os.tmpdir(), 'do-tai-'));
  const ctx = await chromium.launchPersistentContext(hoSo, tuy).catch(() => chromium.launchPersistentContext(hoSo, { ...tuy, channel: 'chrome' }));
  await ctx.addInitScript(() => { window.__dung = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__dung.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); });
  for (const lan of ['dau', 'lai']) {
    const p = await ctx.newPage(), c = await ctx.newCDPSession(p);
    let yeuCau = 0, byte = 0;
    await c.send('Network.enable');
    if (MBPS) await c.send('Network.emulateNetworkConditions', { offline: false, latency: TRE, downloadThroughput: MBPS * 125000, uploadThroughput: MBPS * 125000 });
    if (CPU > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    c.on('Network.requestWillBeSent', e => { if (/\/3d\//.test(e.request.url)) yeuCau++; });
    c.on('Network.loadingFinished', e => { byte += e.encodedDataLength; });
    await p.goto(url, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.xem?.firstBuildingFrame != null, null, { timeout: 120_000, polling: 50 });
    await p.waitForTimeout(CPU > 1 ? 12_000 : 6000);
    ghi(`mo-${lan}`, await p.evaluate(() => {
      const f = window.xem.firstBuildingFrame, sau = window.__dung.filter(([t]) => t >= f);
      return { nhaHien: f, hetKhung: Math.max(f, ...sau.filter(([, d]) => d >= 100).map(([t, d]) => t + d)), dungLauNhat: Math.max(0, ...sau.map(([, d]) => d)) };
    }));
    gpu ||= await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
    /** Làm một việc rồi chờ mọi lớp ngầm nạp xong, shader biên dịch xong và vẽ thêm hai khung. */
    const viec = async (ten, lam, doi) => {
      yeuCau = 0; byte = 0;
      const o = await p.evaluate(async ([ma, d]) => {
        const X = window.xem, t0 = performance.now(), nghi = ms => new Promise(r => setTimeout(r, ms));
        if (ma === 'ngam') X.cauNoi.set({ cheDoNhin: 'ngam' }); else await X.stage.flyTo(d);
        const bay = performance.now();
        for (;;) {
          await nghi(20);
          const L = Object.entries(X.tiles).filter(([l, t]) => t && /^(ngam|qh)-/.test(l)).map(([, t]) => t);
          if (L.length > 5 && L.every(t => t.root && t.loadProgress >= 1 && !t.stats.downloading && !t.stats.parsing) && !X.stage.dangDichShader) break;
          if (performance.now() - t0 > 100_000) break;
        }
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const xong = performance.now();
        await nghi(400);
        return { xong: xong - (ma === 'ngam' ? t0 : bay), dungLauNhat: Math.max(0, ...window.__dung.filter(([t]) => t >= t0).map(([, x]) => x)), lenhVe: X.stage.renderer.info.render.calls };
      }, [lam, doi]);
      ghi(ten, { ...o, yeuCau, kb: byte / 1024 });
    };
    await viec(`ngam-${lan}`, 'ngam');
    await viec(`gan-${lan}`, 'bay', { x: -300, y: 0, dist: 500, pitch: 50 });
    await p.close();
  }
  await ctx.close();
  fs.rmSync(hoSo, { recursive: true, force: true });
}
server?.close();

console.log(`${url}  ${LUOT} lượt, trễ ${TRE} ms, ${MBPS} Mbps, CPU/${CPU}, ${gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 60)}`);
const so = (k, dv = 'ms') => (kq[k] ? `${giua(kq[k]).toLocaleString('vi')} ${dv}` : '—').padStart(10);
for (const [k, ten] of [['mo-dau', 'Mở trang lần đầu'], ['mo-lai', 'Mở lại trang']]) console.log(`${ten.padEnd(26)} nhà hiện ${so(`${k}.nhaHien`)}   hết khựng ${so(`${k}.hetKhung`)}   đứng lâu nhất ${so(`${k}.dungLauNhat`)}`);
for (const [k, ten] of [['ngam-dau', 'Bật Ngầm lần đầu'], ['ngam-lai', 'Bật Ngầm, mở lại'], ['gan-dau', 'Lại gần (500 m) lần đầu'], ['gan-lai', 'Lại gần, mở lại']]) console.log(`${ten.padEnd(26)} xong     ${so(`${k}.xong`)}   đứng lâu nhất ${so(`${k}.dungLauNhat`)}   ${so(`${k}.yeuCau`, 'yc')} ${so(`${k}.kb`, 'KB')} ${so(`${k}.lenhVe`, 'lệnh vẽ')}`);
let dat = true;
for (const [k, tran] of Object.entries(DICH)) { const x = giua(kq[k]); if (x > tran) dat = false; console.log(`${x <= tran ? 'ĐẠT      ' : 'CHƯA ĐẠT '} ${k}: ${x} / ${tran} ms`); }
fs.mkdirSync('tests/out', { recursive: true });
fs.writeFileSync('tests/out/do-tai.json', JSON.stringify({ url, luc: new Date().toISOString(), LUOT, CPU, TRE, MBPS, gpu, dat, kq }, null, 2));
process.exitCode = dat ? 0 : 1;
