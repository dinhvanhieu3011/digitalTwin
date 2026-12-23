// Cả vòng trên trình duyệt thật: đăng nhập → sửa một ống → xem nháp → công bố → quay lại → thả tệp thành lớp mới → trang công khai tự có lớp đó, bấm vào đọc được
// thông tin → thay dữ liệu → tạo dự án mới. Hai máy chủ đứng sau một cổng như trên bansaoso.c2tech.vn: /quan-tri/ là trang quản lý, còn lại là trang công khai. Chạy trên bản sao dữ liệu. Cần đã nhập kho (npm run kho -- nhap-ban-dung --cong-bo). Ảnh ra tests/out/quan-tri-*.png.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { build } from '../../build.mjs';
import { createServer } from '../../server/index.mjs';
import { createServerQuanTri } from '../../server/quan-tri/index.mjs';

if (!fs.existsSync('data/kho/songkhoai/hien-hanh.json')) { console.log('Bỏ qua: chưa có kho lớp (npm run kho -- nhap-ban-dung --cong-bo).'); process.exit(0); }
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-quan-tri-')), data = path.join(tam, 'data'), { rev } = JSON.parse(fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8'));
fs.cpSync('data/kho/songkhoai', path.join(data, 'kho/songkhoai'), { recursive: true });
fs.cpSync(`data/tiles/songkhoai/v${rev}`, path.join(data, `tiles/songkhoai/v${rev}`), { recursive: true });
fs.copyFileSync('data/tiles/songkhoai/hien-hanh.json', path.join(data, 'tiles/songkhoai/hien-hanh.json'));
if (fs.existsSync('data/mo-hinh')) fs.cpSync('data/mo-hinh', path.join(data, 'mo-hinh'), { recursive: true });
fs.mkdirSync('tests/out', { recursive: true });
await build(); await build({ trang: 'quan-tri' });

const cong = createServer({ dataRoot: data, distRoot: 'dist' }), nghe = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const qt = createServerQuanTri({ dataRoot: data, distRoot: 'dist-quan-tri', congKhai: 'https://vi-du.vn', duong: '/quan-tri' }), mk = await qt.tk.datMatKhau('an');
await nghe(cong); await nghe(qt);
// thay cho nginx: chuyển nguyên địa chỉ tới đúng máy chủ, thêm độ trễ như khi máy chủ ở xa để lộ các chỗ bấm nhanh hơn dữ liệu về
const cua = http.createServer((req, res) => { const x = http.request({ port: (/^\/quan-tri(\/|$)/.test(req.url) ? qt : cong).address().port, path: req.url, method: req.method, headers: req.headers }, r => setTimeout(() => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }, 60)); x.on('error', () => res.destroy()); res.on('close', () => x.destroy()); req.pipe(x); });
const cc = await nghe(cua), goc = `${cc}/quan-tri`;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), loi = [];
let dat = 0;
const ok = (dk, m) => { assert.ok(dk, m); dat++; console.log(`  ✓ ${m}`); };
try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), nghi = ms => p.waitForTimeout(ms), chup = t => p.screenshot({ path: `tests/out/quan-tri-${t}.png` });
  p.on('pageerror', e => loi.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/401/.test(m.text())) loi.push(m.text().slice(0, 200)); });
  /** Hình đã tải xong và đứng yên. */
  const coHinh = () => p.waitForFunction(() => { const k = window.canhQuanTri?.kho, ds = Object.values(k?.tiles ?? {}); return ds.length && ds.every(t => t.rootLoadingState === 4 && t.loadProgress === 1 && !t.stats.downloading && !t.stats.parsing); }, null, { timeout: 60000 }).then(() => nghi(300));
  const tab = t => p.click(`[role=tab]:text-is("${t}")`), lop = t => p.click(`.dong:has(span:text-is("${t}"))`), trangThai = () => p.textContent('.dau [role=status]');

  console.log('Đăng nhập');
  await p.goto(goc);
  await p.fill('[name=ten]', 'an'); await p.fill('[name=mat-khau]', 'sai'); await p.click('button[type=submit]');
  ok(/sai tên hoặc mật khẩu/.test(await p.textContent('[role=alert]')), 'sai mật khẩu thì báo, không vào được');
  await p.fill('[name=mat-khau]', mk); await p.click('button[type=submit]'); await p.waitForSelector('.dong');
  const ds = await p.$$eval('.dong span', o => o.map(x => x.textContent));
  ok(ds.includes('Cấp nước') && ds.includes('Lô đất') && ds.includes('Công trình'), `danh sách có ${ds.length} lớp, kể cả lớp nền`);

  console.log('Xem và sửa');
  await lop('Cấp nước'); await p.waitForSelector('h1:text-is("Cấp nước")'); await coHinh();
  ok(await p.evaluate(() => { const C = window.canhQuanTri, gl = C.renderer.getContext(), px = new Uint8Array(4 * 200); C.renderer.render(C.canh, C.camera); gl.readPixels(C.canvas.width >> 2, C.canvas.height >> 1, 200, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return new Set(Array.from({ length: 200 }, (_, i) => px.slice(i * 4, i * 4 + 3).join())).size; }) > 3, 'khung 3D có hình');
  ok(/Đã tải \d+ KB trong 1 yêu cầu/.test(await p.textContent('.tai')), `nhìn toàn khu: ${await p.textContent('.tai')}`);
  await chup('1-lop');
  await p.click('.canh button:text-is("Lại gần")'); await nghi(900); await coHinh();
  const vat = await p.evaluate(() => { const C = window.canhQuanTri, r = C.canvas.getBoundingClientRect(); for (let y = 0.2; y < 0.85; y += 0.006) for (let x = 0.1; x < 0.9; x += 0.01) { const v = C.kho.chonTai(x * 2 - 1, 1 - y * 2); if (v?.lop === C.dang.ma && v.hang.loai === 'ong') return { x: r.left + x * r.width, y: r.top + y * r.height, khoa: v.khoa }; } return null; });
  ok(vat, 'lại gần thì bấm trúng được ống');
  await p.mouse.click(vat.x, vat.y); await p.waitForSelector('.vat');
  ok((await p.textContent('.vat')).includes(vat.khoa), 'bấm vào hình: bảng mở đúng vật đó');
  ok(await p.evaluate(() => { const ds = window.canhQuanTri.kho._toSang.phu, m = ds.find(x => x.userData.toSang); return ds.length >= 2 && m.matrixWorld.elements.every((v, i) => Math.abs(v - m.parent.matrixWorld.elements[i]) < 1e-6); }), 'vật đang chọn được tô sáng cả hình lẫn đường tim, nằm đúng trên vật');
  await p.click('.vat button:text-is("Sửa")'); await p.fill('.vat .o:has-text("Đường kính") input', '900'); await p.click('button:text-is("Lưu vào bản nháp")');
  await p.waitForFunction(() => /chưa công bố/.test(document.querySelector('.dau [role=status]')?.textContent)); await coHinh();
  ok(/chưa công bố, bản \d+/.test(await trangThai()), `sửa xong thành bản nháp: ${await trangThai()}`);
  const dn = async truoc => (await (await ctx.request.get(`${goc}${truoc}/ogc/songkhoai/collections/cap-nuoc/items/${encodeURIComponent(vat.khoa)}`)).json()).properties.dn;
  const cu = await dn('/dung');
  assert.deepEqual([await dn(''), cu !== 900], [900, true]); ok(true, `nháp là 900, người xem vẫn thấy ${cu}`);
  ok(await p.evaluate(k => { let r = null; for (const t of Object.values(window.canhQuanTri.kho.tiles)) t.group.traverse(m => { const s = m.userData?.structuralMetadata, n = s?.tableAccessors?.[0]?.count ?? 0; for (let i = 0; i < n; i++) { const h = s.getPropertyTableData(0, i); if (`ifc:${h.ma}` === k) r = h.dn; } }); return r; }, vat.khoa) === 900, 'hình 3D trong khung đã là ống mới');
  await chup('2-nhap');
  await p.click('.canh button:text-is("Đang dùng")'); await coHinh(); await p.click('.canh button:text-is("Bản nháp")'); await coHinh();

  console.log('Công bố, quay lại');
  await p.click('.dau button:text-is("Công bố")'); await p.waitForFunction(() => /Đang dùng/.test(document.querySelector('.dau [role=status]')?.textContent));
  assert.equal(await dn('/dung'), 900); ok(true, 'công bố xong người xem thấy ngay');
  await tab('Lịch sử'); await p.click('td button:text-is("Quay lại") >> nth=0'); await p.click('dialog button:text-is("Quay lại")');
  await p.waitForFunction(() => /dùng lại bản/.test(document.querySelector('#bao')?.textContent)); assert.equal(await dn('/dung'), cu);
  await p.waitForFunction(() => /Đường kính \(mm\): [\d.]+ → 900/.test(document.querySelector('.noi')?.textContent)); ok(true, 'quay lại bản cũ: người xem thấy lại số cũ, nhật ký vẫn ghi ai đã sửa gì');

  console.log('Phương án, cách hiển thị');
  await lop('Nước tái sử dụng'); await p.waitForSelector('h1:text-is("Nước tái sử dụng")'); await tab('Phương án');
  await p.click('button:text-is("Tự chọn")'); await p.check('#pa-mot-tep', { force: true }); await p.click('button:has-text("Dựng bản nháp với phương án này")');
  await p.waitForFunction(() => /Đã dựng bản nháp/.test(document.querySelector('#bao')?.textContent), null, { timeout: 60000 });
  await p.click('.dau button:text-is("Công bố")'); ok(/đổi phương án từ Lưới \+ nét từ xa sang Một tệp/.test(await p.textContent('dialog')), 'đổi phương án thì công bố phải xác nhận'); await p.click('dialog button:text-is("Thôi")');
  await p.click('button:text-is("Để máy chủ chọn")'); await p.waitForFunction(() => /trả về phương án/.test(document.querySelector('#bao')?.textContent), null, { timeout: 60000 }); await chup('3-phuong-an');

  console.log('Thả tệp thành lớp mới');
  const csv = (n, them = '') => 'Mã;Tên trạm;Kinh độ;Vĩ độ;Số tầng\n' + Array.from({ length: n }, (_, i) => `T${i + 1};Trạm số ${i + 1};${(106.808 + i * 0.003).toFixed(4).replace('.', ',')};${(20.9775 + (i % 3) * 0.0015).toFixed(4).replace('.', ',')};${1 + i % 4}`).join('\n') + them;
  const tep1 = path.join(tam, 'tram quan trac.csv'), tep2 = path.join(tam, 'tram moi.csv'); fs.writeFileSync(tep1, csv(12, '\nT99;Hỏng;;;1\n')); fs.writeFileSync(tep2, csv(9));
  await p.click('button:text-is("Thêm dữ liệu")'); await p.setInputFiles('dialog input[type=file]', tep1); await p.waitForSelector('.xem-lai');
  const xl = await p.textContent('dialog');
  ok(/12 điểm/.test(xl) && /dòng 14: không có toạ độ/.test(xl) && /Máy chủ tự nhận/.test(xl), 'xem trước: đếm đúng, nêu dòng hỏng, tự nhận hệ toạ độ');
  ok(await p.isDisabled('dialog button:text-is("Thêm lớp")'), 'còn dòng hỏng thì phải đồng ý bỏ qua mới thêm được'); await chup('4-xem-truoc');
  await p.check('dialog label:has-text("Bỏ qua các dòng này") input'); await p.selectOption('dialog .o:has-text("Vẽ điểm bằng") select', 'tru'); await p.fill('dialog .o:has-text("Bề rộng") input', '6'); await p.fill('dialog .o:has-text("Chiều cao (m)") input', '30');
  await p.click('dialog button:text-is("Thêm lớp")'); await p.waitForSelector('h1:text-is("Tram quan trac")', { timeout: 60000 }); await coHinh();
  ok((await p.$$('.bang tbody tr')).length === 12, 'lớp mới mở ra, bảng đủ 12 dòng');
  await tab('Cách hiển thị'); await p.fill('.hang-o input', 'Trạm quan trắc'); await p.click('button:text-is("Đổi tên")'); await p.waitForSelector('h1:text-is("Trạm quan trắc")');
  await p.click('.dau button:text-is("Công bố")'); await p.waitForFunction(() => /Đang dùng/.test(document.querySelector('.dau [role=status]')?.textContent)); await chup('5-lop-moi');

  console.log('Trang công khai');
  const q = await ctx.newPage(); q.on('pageerror', e => loi.push(`công khai: ${e.message}`));
  await q.goto(cc); await q.waitForFunction(() => window.xem?.firstBuildingFrame != null && window.xem.tiles['tram-quan-trac']?.loadProgress === 1, null, { timeout: 180000 });
  ok(await q.$$eval('.db-lop', o => o.some(e => e.textContent === 'Trạm quan trắc' && e.querySelector('button').getAttribute('aria-pressed') === 'true')), 'lớp mới có trong "Lớp hiển thị" và đang bật');
  const diem = await q.evaluate(async () => { const v = xem.kho.viTri(106.808, 20.9775); await xem.stage.flyTo({ x: v.x, y: -v.z, dist: 220, pitch: 35, ms: 10 }); await new Promise(r => setTimeout(r, 2500)); const c = xem.kho.viTri(106.808, 20.9775, 24).project(xem.stage.camera), r = xem.stage.renderer.domElement.getBoundingClientRect(); return [r.left + (c.x + 1) / 2 * r.width, r.top + (1 - c.y) / 2 * r.height]; });
  await q.waitForFunction(() => window.xem.tiles['tram-quan-trac'].loadProgress === 1); await q.mouse.click(...diem); await q.waitForSelector('.db-ts:has(.db-ts__ten:text-is("Trạm số 1")):has-text("Số tầng")', { timeout: 20000 });
  const the = await q.textContent('.db-ts'); ok(/Trạm quan trắc/.test(the) && /Số tầng/.test(the) && /T1/.test(the), 'bấm vào trạm: thẻ đọc được thông tin từ tệp gốc'); await q.screenshot({ path: 'tests/out/quan-tri-6-cong-khai.png' });
  await q.evaluate(() => xem.cauNoi.lenh.batLop('tram-quan-trac', false)); ok(await q.evaluate(() => !xem.tiles['tram-quan-trac'] && !xem.cauNoi.get().doiTuongChon), 'tắt lớp thì hình và thẻ cùng biến mất');
  ok((await (await ctx.request.get(`${cc}/3d/songkhoai/tram-quan-trac/tileset.json`)).json()).root, 'địa chỉ 3D Tiles cố định của lớp mới chạy');
  await q.close();

  console.log('Thay dữ liệu, dự án mới, gỡ lớp');
  await p.click('button:text-is("Thay dữ liệu")'); await p.setInputFiles('dialog input[type=file]', tep2); await p.waitForSelector('.xem-lai'); ok(await p.$eval('dialog .o:has-text("Vẽ điểm bằng") select', e => e.value) === 'tru', 'thay dữ liệu giữ cách vẽ cũ');
  await p.click('dialog button:text-is("Thay dữ liệu")'); await p.waitForFunction(() => !document.querySelector('dialog') && /chưa công bố/.test(document.querySelector('.dau [role=status]')?.textContent), null, { timeout: 60000 });
  await p.click('.dau button:text-is("Công bố")'); ok(/mất 3 trên 12 đối tượng/.test(await p.textContent('dialog')), 'mất nhiều đối tượng thì phải xác nhận'); await p.click('dialog button:text-is("Vẫn công bố")'); await p.waitForFunction(() => /Đang dùng/.test(document.querySelector('.dau [role=status]')?.textContent));
  await p.click('button:text-is("Thêm dữ liệu")'); await p.setInputFiles('dialog input[type=file]', tep2); await p.waitForSelector('.xem-lai'); await p.selectOption('dialog .o:has-text("Dự án") select', ':moi'); await p.waitForSelector('dialog .o:has-text("Tên dự án") input');
  await p.fill('dialog .o:has-text("Tên dự án") input', 'Thành phố thử'); await p.fill('dialog .o:has-text("Tên lớp") input', 'Điểm'); await p.click('dialog button:text-is("Thêm lớp")'); await p.waitForSelector('h1:text-is("Điểm")', { timeout: 60000 }); await coHinh();
  ok(await p.$eval('header select', e => e.selectedOptions[0].textContent) === 'Thành phố thử', 'dự án mới tạo từ tệp, mở ra ngay'); await chup('7-du-an-moi');
  await tab('Lịch sử'); await p.click('button:text-is("Xoá lớp")'); await p.click('dialog button:text-is("Xoá lớp")'); await p.waitForSelector('text=chưa có lớp nào'); ok(true, 'xoá lớp cuối cùng: trang hướng dẫn thêm dữ liệu');
  await p.click('nav button:text-is("Máy chủ")'); await p.waitForSelector('h3:text-is("Hàng đợi xử lý")'); await nghi(500); ok((await p.$$('main tbody tr')).length > 8, 'trang Máy chủ liệt kê các việc đã làm'); await chup('8-may-chu');
  await p.click('.nguoi summary'); await p.click('.nguoi button:text-is("Thoát")'); await p.waitForSelector('[name=mat-khau]'); ok((await ctx.request.get(`${goc}/api/du-an`)).status() === 401, 'thoát rồi thì không đọc được nữa');
  const rieng = createServerQuanTri({ dataRoot: data, distRoot: 'dist-quan-tri' }), g2 = await nghe(rieng); // chạy ở gốc máy chủ, như `npm run quan-tri` trên máy dev
  try { const p2 = await (await b.newContext()).newPage(); await p2.goto(g2); await p2.fill('[name=ten]', 'an'); await p2.fill('[name=mat-khau]', mk); await p2.click('button[type=submit]'); await p2.waitForSelector('.bang tbody tr'); ok(new URL(p2.url()).pathname === '/', 'chạy ở gốc máy chủ cũng được'); } finally { await rieng.tat(); }
  assert.deepEqual(loi, []);
  console.log(`Đạt ${dat} mục.`);
} finally {
  await b.close();
  await qt.tat(); for (const s of [cong, cua]) await new Promise(r => { s.close(r); s.closeAllConnections(); });
  fs.rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
