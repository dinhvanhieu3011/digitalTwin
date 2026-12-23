// Sửa một ống trong kho lớp rồi công bố: người đã xem trang trước đó chỉ tải lại đúng ô vừa đổi, hồ sơ và hình trên trang theo bản mới; quay lại thì không phải
// tải gì. Chạy trên bản sao của data/kho nên không đụng dữ liệu thật. Cần đã nhập kho (npm run kho -- nhap-ban-dung --cong-bo) và node build.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from '../../server/index.mjs';
import { Kho } from '../../server/kho/csdl.mjs';
import { congBo, docHienHanh, moDuAn, quayLai, sua } from '../../server/kho/lop.mjs';

if (!fs.existsSync('data/kho/songkhoai/hien-hanh.json')) { console.log('Bỏ qua: chưa có kho lớp (npm run kho -- nhap-ban-dung --cong-bo).'); process.exit(0); }
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-kho-')), data = path.join(tam, 'data'), hoSo = path.join(tam, 'ho-so');
fs.mkdirSync(data);
fs.cpSync('data/kho', path.join(data, 'kho'), { recursive: true });
for (const d of ['tiles', 'mo-hinh']) if (fs.existsSync(`data/${d}`)) fs.symlinkSync(path.resolve('data', d), path.join(data, d), 'junction');
const server = createServer({ dataRoot: data, distRoot: 'dist' });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
let ctx;
try {
  const da = await moDuAn(data, 'songkhoai'), kho = new Kho(path.join(da.dir, 'lop', 'cap-nuoc', 'kho.db'), { chiDoc: true });
  const o = kho.cau("SELECT khoa, x, y, o FROM dt WHERE phan=0 AND kieu='ong' AND co > 40 ORDER BY id").get();
  kho.dong();
  ctx = await chromium.launchPersistentContext(hoSo, { executablePath: process.env.CHROME_PATH || undefined, viewport: { width: 1280, height: 760 }, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  /** Mở trang, bật Ngầm, bay tới ống. → tệp dữ liệu 3D phải lấy từ máy chủ, và những gì trang biết về ống đó. */
  async function xem() {
    const p = await ctx.newPage(), c = await ctx.newCDPSession(p), tai = [], loi = [], ten = new Map();
    p.on('pageerror', e => loi.push(e.message));
    await c.send('Network.enable');
    c.on('Network.responseReceived', ({ requestId, response: r }) => { if (/\/3d\//.test(r.url) && !r.fromDiskCache && !r.fromPrefetchCache) ten.set(requestId, new URL(r.url).pathname.replace('/3d/songkhoai/', '')); });
    c.on('Network.requestServedFromCache', ({ requestId }) => ten.delete(requestId));
    c.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => { if (ten.has(requestId)) tai.push([ten.get(requestId), encodedDataLength]); });
    await p.goto(url);
    await p.waitForFunction(() => window.xem?.firstBuildingFrame != null, null, { timeout: 180_000 });
    const biet = await p.evaluate(async ({ khoa, x, y }) => {
      const X = window.xem, nghi = ms => new Promise(r => setTimeout(r, ms));
      X.cauNoi.set({ cheDoNhin: 'ngam', phanHe: 'tai-san' });
      await X.stage.flyTo({ x, y, dist: 200, pitch: 55, ms: 10 });
      for (let i = 0; i < 1200; i++) { await nghi(100); const L = Object.entries(X.tiles).filter(([l, t]) => t && /^ngam-/.test(l)).map(([, t]) => t); if (X.taiSan && L.length > 5 && L.every(t => t.root && t.loadProgress >= 1 && !t.stats.downloading && !t.stats.parsing)) break; }
      await nghi(500);
      let hang = null;
      X.tiles['ngam-cap-nuoc'].group.traverseVisible(m => { const sm = m.userData?.structuralMetadata, n = sm?.tableAccessors?.[0]?.count ?? 0; for (let i = 0; i < n && !hang; i++) { const h = sm.getPropertyTableData(0, i); if (`ifc:${h.ma}` === khoa) hang = h; } });
      return { muc: X.taiSan.theoKhoa(khoa)?.t, dn: (await X.taiSan.chiTiet(khoa))?.dn, trongO: hang && [hang.dn, hang.ten_loai], ban: X.kho.nguon.meta.kho.so };
    }, o);
    await p.waitForTimeout(500);
    await p.close();
    assert.deepEqual(loi, []);
    return { tai, biet };
  }

  const lan1 = await xem();
  assert.ok(lan1.biet.dn > 0 && lan1.biet.trongO, 'ống phải nằm trong ô đang xem');
  const lai = await xem();
  assert.ok(lai.tai.every(([t]) => t === 'meta.json' || !lan1.tai.some(([c]) => c === t)), `mở lại khi chưa có gì đổi: không tải lại gì (${lai.tai.map(([t]) => t)})`);

  const daCo = new Set(fs.readdirSync(da.dir, { recursive: true }).map(f => f.replaceAll('\\', '/'))), cu = await docHienHanh(da), r = await sua(da, 'cap-nuoc', [{ khoa: o.khoa, thuocTinh: { dn: 400, ten: 'Ống vừa sửa' } }], { nguoi: 'e2e' });
  await congBo(da, ['cap-nuoc']);
  const moi = await docHienHanh(da), oMoi = `lop/cap-nuoc/o/${r.ban.phan[0].nut[o.o].ten}`;
  const lan2 = await xem();
  assert.deepEqual([lan2.biet.muc, lan2.biet.dn, lan2.biet.trongO], ['Ống vừa sửa', 400, [400, 'Ống vừa sửa']]);
  // tệp đã có từ trước mà giờ mới tải: ô lân cận camera chưa ghé lần nào, không phải tải lại
  const taiLai = lan2.tai.filter(([t]) => !daCo.has(t)), gheThem = lan2.tai.filter(([t]) => daCo.has(t)).map(([t]) => t);
  assert.ok(gheThem.every(t => ![...lan1.tai, ...lai.tai].some(([c]) => c === t)), `tải lại tệp không đổi: ${gheThem}`);
  assert.deepEqual(taiLai.map(([t]) => t).sort(), ['meta.json', oMoi, moi.goi['ngam-cap-nuoc'], moi.thayDoi['cap-nuoc']].sort(), 'chỉ tải lại ô vừa đổi, gói nhìn xa (có mục lục mới) và hồ sơ đã sửa');
  const kb = taiLai.reduce((s, [, n]) => s + n, 0) / 1024;

  await quayLai(da, 'cap-nuoc', cu.lop['cap-nuoc']);
  const lan3 = await xem();
  assert.deepEqual([lan3.biet.dn, lan3.biet.muc], [lan1.biet.dn, lan1.biet.muc]);
  assert.ok(lan3.tai.every(([t]) => t === 'meta.json' || ![...lan1.tai, ...lai.tai, ...lan2.tai].some(([c]) => c === t)), `quay lại: tệp cũ phải còn trong bộ nhớ đệm của trình duyệt (${lan3.tai.map(([t]) => t)})`);
  console.log(`Đạt: sửa một ống, người xem tải lại ${taiLai.length} tệp, ${Math.round(kb)} KB (${taiLai.map(([t, n]) => `${t.split('/')[0] === 'lop' ? t.split('/')[2] : t.split('/')[0]} ${(n / 1024).toFixed(1)}`).join(', ')}); quay lại thì chỉ hỏi meta.json.`);
} finally {
  await ctx?.close();
  await new Promise(r => { server.close(r); server.closeAllConnections(); });
  fs.rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
