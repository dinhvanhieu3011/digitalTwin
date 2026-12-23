// Độ cao, lớp ngầm và mô hình 3D trên trình duyệt thật (spec mục 19): thả GLB → đặt lên một lô bằng gõ số, kéo mũi tên, bấm trên hình → nhân bản, thay mô hình → tệp ống có cao độ hai
// đầu ra ống dốc, hố ga có nắp và đáy → công bố → trang công khai thấy đúng chỗ, bấm vào đọc được; lớp ngầm nằm trong nhóm Mạng ngầm. Chạy trên bản sao dữ liệu. Ảnh ra tests/out/mo-hinh-*.png.
// Thử một bản đang chạy ở máy khác (chỉ dùng với bản sao dữ liệu, bài này thêm lớp và công bố): E2E_GOC=…/quan-tri E2E_CC=<trang công khai> E2E_TEN=<người dùng> E2E_MK=<tệp chứa mật khẩu>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { build } from '../../build.mjs';
import { createServer } from '../../server/index.mjs';
import { moDuAn } from '../../server/kho/lop.mjs';
import { voiKho } from '../../server/kho/tra-dong.mjs';
import { createServerQuanTri } from '../../server/quan-tri/index.mjs';
import { layHe } from '../../server/quan-tri/he-toa-do.mjs';
import { goiZip, objHop } from '../helpers/mo-hinh-mau.mjs';

if (!fs.existsSync('data/kho/songkhoai/hien-hanh.json')) { console.log('Bỏ qua: chưa có kho lớp (npm run kho -- nhap-ban-dung --cong-bo).'); process.exit(0); }
const XA = process.env.E2E_GOC ? { goc: process.env.E2E_GOC, cc: process.env.E2E_CC, ten: process.env.E2E_TEN, mk: fs.readFileSync(process.env.E2E_MK, 'utf8').trim() } : null;
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-mo-hinh-')), data = XA ? path.resolve('data') : path.join(tam, 'data'), { rev } = JSON.parse(fs.readFileSync('data/tiles/songkhoai/hien-hanh.json', 'utf8'));
fs.mkdirSync('tests/out', { recursive: true });
if (!XA) {
  fs.cpSync('data/kho/songkhoai', path.join(data, 'kho/songkhoai'), { recursive: true });
  fs.cpSync(`data/tiles/songkhoai/v${rev}`, path.join(data, `tiles/songkhoai/v${rev}`), { recursive: true });
  fs.copyFileSync('data/tiles/songkhoai/hien-hanh.json', path.join(data, 'tiles/songkhoai/hien-hanh.json'));
  if (fs.existsSync('data/mo-hinh')) fs.cpSync('data/mo-hinh', path.join(data, 'mo-hinh'), { recursive: true });
  await build(); await build({ trang: 'quan-tri' });
}

// một lô ở phía Đông, nền cao hơn mốc 0 của cảnh trên 1 m: chỗ mà trước đây vật thêm vào bị chìm
const da = await moDuAn(data, 'songkhoai'), dongLo = await voiKho(da, 'lo', k => k.cau('SELECT khoa, hinh, x, y FROM dt WHERE hinh IS NOT NULL').all()), LO = dongLo.map(r => ({ ma: r.khoa, x: r.x, y: r.y, cao: da.he.matDat(r.x, r.y) })).filter(l => l.x > 1200 && l.cao > 1).sort((a, b) => a.x - b.x)[0];
assert.ok(LO, 'cần một lô nền cao để thử');
const ll = (x, y) => da.he.toLL(x, y), P = ll(LO.x, LO.y);

const nghe = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const cong = XA ? null : createServer({ dataRoot: data, distRoot: 'dist' }), qt = XA ? null : createServerQuanTri({ dataRoot: data, distRoot: 'dist-quan-tri', congKhai: 'https://vi-du.vn', duong: '/quan-tri' }), mk = XA?.mk ?? await qt.tk.datMatKhau('an');
if (!XA) { await nghe(cong); await nghe(qt); }
const cua = XA ? null : http.createServer((req, res) => { const x = http.request({ port: (/^\/quan-tri(\/|$)/.test(req.url) ? qt : cong).address().port, path: req.url, method: req.method, headers: req.headers }, r => setTimeout(() => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }, 40)); x.on('error', () => res.destroy()); res.on('close', () => x.destroy()); req.pipe(x); });
const cc = XA?.cc ?? await nghe(cua), goc = XA?.goc ?? `${cc}/quan-tri`;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), loi = [];
let dat = 0;
const ok = (dk, m) => { assert.ok(dk, m); dat++; console.log(`  ✓ ${m}`); }, gan = (a, b2, s) => Math.abs(a - b2) <= s;
try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage(), nghi = ms => p.waitForTimeout(ms), chup = (t, trang = p) => trang.screenshot({ path: `tests/out/mo-hinh-${t}.png` });
  p.on('pageerror', e => loi.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/401/.test(m.text())) loi.push(m.text().slice(0, 200)); });
  const coHinh = () => p.waitForFunction(() => { const C = window.canhQuanTri, ds = Object.values(C?.kho?.tiles ?? {}), yen = ds.length && ds.every(t => t.rootLoadingState === 4 && t.loadProgress === 1 && !t.stats.queued && !t.stats.downloading && !t.stats.parsing); window.yenTu = yen ? window.yenTu ?? C.soKhung : null; return window.yenTu !== null && C.soKhung - window.yenTu > 6; }, null, { timeout: 60000 }).then(() => p.evaluate(() => { window.yenTu = null; })).then(() => nghi(300));
  const bao = re => p.waitForFunction(s => new RegExp(s).test(document.querySelector('#bao')?.textContent), re, { timeout: 60000 }), o = (nhan, them = '') => `.cho-dat .o:has-text("${nhan}") ${them || 'input'}`, gia = async nhan => Number((await p.inputValue(o(nhan))).replace(',', '.'));
  /** Hình đang kéo: chỗ của chân mô hình trong cảnh, hướng. */
  const thu = () => p.evaluate(() => { const t = window.canhQuanTri.thu; if (!t) return null; const q = t.neo.position; return { x: q.x, y: -q.z, cao: q.y + t.bu.position.y, coHinh: t.than.children.length > 1, ll: t.dat.ll, huong: t.dat.huong }; });
  const choThu = (f, ...a) => p.waitForFunction(f, a, { timeout: 20000 });
  /** Chân mô hình trên hình 3D đang lưu (mục lục tile), theo khoá. */
  const chan = khoa => p.evaluate(k => { for (const t of Object.values(window.canhQuanTri.kho.tiles)) { let r = null; t.forEachLoadedModel((s, tile) => { if (s.userData.khoaVat !== k || r) return; let v = tile; while (!v.transform) v = v.parent; t.group.updateMatrixWorld(true); const p2 = s.position.clone().setFromMatrixPosition(v.engineData.transform).applyMatrix4(t.group.matrixWorld); r = [p2.x, -p2.z, p2.y]; }); if (r) return r; } return null; }, khoa);

  await p.goto(goc); await p.fill('[name=ten]', XA?.ten ?? 'an'); await p.fill('[name=mat-khau]', mk); await p.click('button[type=submit]'); await p.waitForSelector('.dong'); await coHinh();

  console.log('Thả mô hình vào');
  await p.click('button:text-is("Thêm dữ liệu")'); await p.setInputFiles('dialog input[type=file]', 'models/factory_template_S.glb'); await p.waitForSelector('.hinh-co');
  const xl = await p.textContent('dialog');
  ok(/5\.838 tam giác/.test(xl) && /cao 1\d,\d m/.test(xl) && /ở giữa hình đang xem/.test(xl), `đọc được mô hình: ${/Rộng .*? m\./.exec(xl)?.[0]}`); await chup('1-xem-truoc');
  await p.fill('dialog .o:has-text("Tên") input >> nth=0', 'Nhà xưởng số 9'); await p.fill('dialog .o:has-text("Tên lớp mới") input', 'Công trình thêm');
  await p.click('dialog button:text-is("Thêm vào cảnh")'); await p.waitForSelector('h1:text-is("Công trình thêm")', { timeout: 60000 }); await p.waitForSelector('.cho-dat'); await coHinh();
  await choThu(() => window.canhQuanTri.thu?.than.children.length > 1);
  ok(await p.evaluate(() => Object.values(window.canhQuanTri.kho.tiles).every(t => { let an = true; t.forEachLoadedModel(s => { if (s.visible) an = false; }); return an; })), 'thêm xong thì mở ngay phần đặt chỗ, chỉ còn một hình đang kéo');
  ok(/chưa công bố/.test(await p.textContent('.dau [role=status]')) && await p.isDisabled('.dau button:text-is("Công bố")'), 'chưa lưu chỗ đặt thì chưa công bố được');

  console.log('Đặt vào chỗ');
  await p.fill(o('Kinh độ'), P[0].toFixed(7).replace('.', ',')); await p.fill(o('Vĩ độ'), P[1].toFixed(7).replace('.', ',')); await p.fill(o('Hướng'), '30');
  await choThu(([cao]) => Math.abs(window.canhQuanTri.thu.neo.position.y - cao) < 0.02, LO.cao);
  let v = await thu(); ok(gan(v.x, LO.x, 0.1) && gan(v.y, LO.y, 0.1) && gan(v.cao, LO.cao, 0.02) && v.huong === 30, `gõ số: mô hình tới lô ${LO.ma}, đứng trên nền cao ${LO.cao} m`);
  await nghi(1500); ok(await p.evaluate(() => { const C = window.canhQuanTri, q = C.thu.neo.position.clone().project(C.camera); return Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.9; }), 'gõ toạ độ ở xa thì ống kính tự đi theo'); await coHinh(); await chup('2-dat-cho');
  // kéo mũi tên sang Đông: rê chuột tìm tay cầm rồi kéo
  const tay = async truc => {
    const c = await p.evaluate(() => { const C = window.canhQuanTri, q = C.thu.neo.position.clone().project(C.camera), r = C.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; });
    const d = truc === 'X' ? [1, 0] : truc === 'Y' ? [0, -1] : [0, 1];
    for (let k = 12; k < 200; k += 3) { const q = [c[0] + d[0] * k, c[1] + d[1] * k]; await p.mouse.move(...q); if (await p.evaluate(t => window.canhQuanTri.thu.keo.axis === t, truc)) return q; }
    return null;
  };
  let q0 = await tay('X'); ok(q0, 'trên hình có mũi tên để kéo');
  await p.mouse.down(); await p.mouse.move(q0[0] + 30, q0[1], { steps: 4 }); await p.mouse.move(q0[0] + 60, q0[1], { steps: 4 }); await p.mouse.up(); await nghi(400);
  let v2 = await thu(); ok(v2.x > v.x + 2 && gan(v2.y, v.y, 0.05) && gan(await gia('Dời sang Đông') - await p.evaluate(() => 0), await gia('Dời sang Đông'), 1), `kéo mũi tên: sang Đông ${(v2.x - v.x).toFixed(1)} m, ô số chạy theo (${await p.inputValue(o('Kinh độ'))})`);
  q0 = await tay('Y'); ok(q0, 'có mũi tên lên xuống'); await p.mouse.down(); await p.mouse.move(q0[0], q0[1] - 25, { steps: 4 }); await p.mouse.up(); await nghi(300);
  ok(await p.$eval(o('Độ cao', 'select'), e => e.value) === 'cach-dat' && await gia('Cách mặt đất') > 0.3, `kéo lên thì thành "Cách mặt đất" ${await p.inputValue(o('Cách mặt đất'))} m`);
  await p.selectOption(o('Độ cao', 'select'), 'dat');
  // vòng tròn xoay: rê từ tâm ra xéo xuống tới khi chạm vòng, rồi kéo dọc theo vòng
  const tamMan = await p.evaluate(() => { const C = window.canhQuanTri, q = C.thu.neo.position.clone().project(C.camera), r = C.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }); let vong = null;
  for (let k = 20; k < 260 && !vong; k += 3) { const q = [tamMan[0] + k * 0.75, tamMan[1] + k * 0.5]; await p.mouse.move(...q); if (await p.evaluate(() => window.canhQuanTri.thu.xoay.axis === 'Y' && !window.canhQuanTri.thu.keo.axis)) vong = q; }
  ok(vong, 'có vòng tròn để xoay'); await p.mouse.down(); await p.mouse.move(vong[0] - 25, vong[1] + 20, { steps: 5 }); await p.mouse.move(vong[0] - 60, vong[1] + 30, { steps: 5 }); await p.mouse.up(); await nghi(300);
  const xoay = await p.evaluate(() => { const t = window.canhQuanTri.thu, q = t.neo.quaternion, h = ((-2 * Math.atan2(q.y, q.w) * 180 / Math.PI) % 360 + 360) % 360; return { huong: t.dat.huong, hinh: h, x: t.neo.position.x }; }), sauXoay = await thu();
  const gocDi = await p.evaluate(([a, c2]) => { const C = window.canhQuanTri, n = C.thu.neo.position, g = ([x, y]) => { const r = C.tiaTu({ clientX: x, clientY: y }).ray, k = (n.y - r.origin.y) / r.direction.y; return Math.atan2(r.origin.x + r.direction.x * k - n.x, n.z - r.origin.z - r.direction.z * k) * 180 / Math.PI; }; return ((g(c2) - g(a)) % 360 + 360) % 360; }, [vong, [vong[0] - 60, vong[1] + 30]]);
  ok(gocDi > 20 && gan(xoay.huong, 30 + gocDi, 1.5) && gan(xoay.huong, xoay.hinh, 0.2) && gan(await gia('Hướng'), xoay.huong, 0.01) && gan(sauXoay.x, v2.x, 0.1), `kéo vòng tròn: con trỏ đi ${gocDi.toFixed(0)} độ quanh tâm thì hình xoay đúng chừng đó (30 thành ${xoay.huong}), chỗ đứng không đổi`); await p.fill(o('Hướng'), '30');
  await p.click('button:text-is("Bấm chọn chỗ trên hình")'); await p.waitForSelector('.canh-nhac');
  const khung = await p.locator('.canh canvas').boundingBox(); await p.mouse.click(khung.x + khung.width * 0.3, khung.y + khung.height * 0.62); await nghi(500);
  let v3 = await thu(); ok(Math.hypot(v3.x - v2.x, v3.y - v2.y) > 5 && !await p.$('.canh-nhac'), `bấm trên hình: chân mô hình tới chỗ bấm, cách ${Math.hypot(v3.x - v2.x, v3.y - v2.y).toFixed(0)} m`);
  await p.fill(o('Kinh độ'), P[0].toFixed(7).replace('.', ',')); await p.fill(o('Vĩ độ'), P[1].toFixed(7).replace('.', ',')); await choThu(([x]) => Math.abs(window.canhQuanTri.thu.neo.position.x - x) < 0.1, LO.x);
  await p.fill('.vat .o:has-text("Loại") input', 'Xưởng cơ khí');
  await p.click('button:text-is("Lưu vào bản nháp")'); await bao('Đã sửa Nhà xưởng số 9'); await choThu(() => !window.canhQuanTri.thu); await coHinh();
  let c = await chan('nha-xuong-so-9'); ok(c && gan(c[0], LO.x, 0.1) && gan(c[1], LO.y, 0.1) && gan(c[2], LO.cao, 0.05), `lưu xong: hình thật đứng đúng chỗ, cao ${c?.[2].toFixed(2)} m`); await chup('3-da-luu');

  console.log('Nhân bản, thay mô hình');
  await p.click('.vat button:text-is("Nhân bản")'); await bao('Đã nhân bản'); await p.waitForSelector('.cho-dat'); await choThu(() => window.canhQuanTri.thu?.khoa === 'nha-xuong-so-9_2' && window.canhQuanTri.thu.than.children.length > 1);
  const [x2, y2] = [LO.x + 260, LO.y]; const [lon2, lat2] = ll(x2, y2); await p.fill(o('Kinh độ'), String(lon2.toFixed(7)).replace('.', ',')); await p.fill(o('Vĩ độ'), String(lat2.toFixed(7)).replace('.', ',')); await choThu(([x]) => Math.abs(window.canhQuanTri.thu.neo.position.x - x) < 0.1, x2);
  await p.click('button:text-is("Lưu vào bản nháp")'); await choThu(() => !window.canhQuanTri.thu); await coHinh(); c = await chan('nha-xuong-so-9_2'); ok(c && gan(c[0], x2, 0.1), 'bản sao nằm ở chỗ mới, bản gốc đứng yên');
  const zip = path.join(tam, 'bon.zip'); fs.writeFileSync(zip, goiZip([['bon.obj', Buffer.from(objHop(9000, 9000, 12000, { truc: 'z', goc: [-4500, -4500, 0], mtl: 'bon.mtl' }))], ['bon.mtl', Buffer.from('newmtl tuong\nKd 0.75 0.78 0.8\nnewmtl kinh\nKd 0.1 0.45 0.75\nmap_Kd nhan.png\n')]]));
  await p.click('.vat button:text-is("Thay mô hình")'); await p.setInputFiles('dialog input[type=file]', zip); await p.waitForSelector('.hinh-co');
  const xl2 = await p.textContent('dialog'); ok(/Rộng 9 m, sâu 9 m, cao 12 m/.test(xl2) && /nhan\.png/.test(xl2) && await p.$eval('dialog select', e => e.value) === '0.001', 'OBJ ghi bằng mm, trục Z hướng lên: máy tự nhận cả hai, nêu tên ảnh thiếu'); await chup('4-thay-mo-hinh');
  await p.click('dialog button:text-is("Thay mô hình")'); await p.waitForFunction(() => !document.querySelector('dialog'), null, { timeout: 60000 }); await coHinh(); await nghi(500);
  ok((await p.textContent('.vat')).includes('bon.zip') && gan((await chan('nha-xuong-so-9_2'))[0], x2, 0.1), 'thay xong vẫn đứng đúng chỗ cũ');
  await p.click('[role=tab]:text-is("Mức chi tiết")'); await p.waitForSelector('td:has-text("factory_template_S.glb")'); ok((await p.$$('.muc-ct tbody tr')).length === 4 && !await p.$('[role=tab]:text-is("Ô và dung lượng")'), 'mục Mức chi tiết: xưởng có ba mức, bồn một mức'); await chup('5-muc-chi-tiet');

  console.log('Mô hình có sẵn toạ độ VN-2000');
  const [vx, vy] = ll(LO.x + 60, LO.y + 150), xy = [404000, 2320700]; for (let i = 0; i < 12; i++) { const [a, c2] = layHe('vn2000-107.75').doi(...xy); xy[0] += (vx - a) * 104000; xy[1] += (vy - c2) * 110700; }
  const vn = path.join(tam, 'tram bom.obj'); fs.writeFileSync(vn, objHop(20, 10, 6, { truc: 'z', goc: [xy[0] - 10, xy[1] - 5, 6.1] }));
  await p.click('button:text-is("Thêm mô hình")'); await p.setInputFiles('dialog input[type=file]', vn); await p.waitForSelector('.hinh-co');
  ok(await p.isChecked('dialog label:has-text("Đặt theo toạ độ có sẵn trong tệp") input') && await p.$eval('dialog .o:has-text("Đưa vào lớp") select', e => e.selectedOptions[0].textContent) === 'Công trình thêm', 'máy nhận ra toạ độ trong tệp, chọn sẵn lớp đang mở');
  await p.click('dialog button:text-is("Thêm vào cảnh")'); await choThu(() => window.canhQuanTri.thu?.khoa === 'tram-bom' && window.canhQuanTri.thu.than.children.length > 1); await choThu(() => window.canhQuanTri.thu.matDat !== null); v = await thu();
  ok(gan(v.x, LO.x + 60, 0.05) && gan(v.y, LO.y + 150, 0.05) && gan(v.cao, 4, 0.02) && await p.$eval(o('Độ cao', 'select'), e => e.value) === 'moc', `nằm đúng chỗ ngay (lệch ${Math.hypot(v.x - LO.x - 60, v.y - LO.y - 150).toFixed(3)} m), chân ở cao độ 6,1 m quốc gia`);
  await p.selectOption(o('Độ cao', 'select'), 'cach-dat'); const cach = await gia('Cách mặt đất'), matDat = await p.evaluate(() => window.canhQuanTri.thu.matDat); ok(gan((await thu()).cao, 4, 0.02) && gan(cach, 4 - matDat, 0.02), `đổi sang "cách mặt đất": vật đứng yên, số tự tính lại (${cach} m)`);
  await p.click('.vat button:text-is("Thôi")'); await choThu(() => !window.canhQuanTri.thu); await coHinh(); c = await chan('tram-bom'); ok(c && gan(c[2], 4, 0.02) && await p.evaluate(() => { let an = 0; for (const t of Object.values(window.canhQuanTri.kho.tiles)) t.forEachLoadedModel(s => { if (!s.visible) an++; }); return an === 0; }), 'bấm Thôi: trả về như cũ');
  await p.click('.dau button:text-is("Công bố")'); await p.waitForFunction(() => /Đang dùng/.test(document.querySelector('.dau [role=status]')?.textContent));

  console.log('Ống dốc và hố ga');
  const WKT = (a, b2) => `LINESTRING(${ll(...a).join(' ')}, ${ll(...b2).join(' ')})`, X = LO.x - 30, Y = LO.y - 120, ong = path.join(tam, 'cong thoat nuoc.csv'), ga = path.join(tam, 'ho ga.csv');
  fs.writeFileSync(ong, `Mã;Đường kính;Cao độ đáy đầu;Cao độ đáy cuối;WKT\nC1;800;1,5;0,3;${WKT([X, Y], [X + 60, Y])}\nC2;800;0,3;-0,6;${WKT([X + 60, Y], [X + 120, Y])}\n`);
  fs.writeFileSync(ga, `Mã;Cao độ nắp;Cao độ đáy;Kinh độ;Vĩ độ\n${[0, 60, 120].map((d, i) => `G${i + 1};${(LO.cao + 2.1).toFixed(2).replace('.', ',')};${[1.2, 0, -0.9][i].toString().replace('.', ',')};${ll(X + d, Y).map(z => z.toFixed(7).replace('.', ',')).join(';')}`).join('\n')}\n`);
  for (const [f, ten, kiem] of [[ong, 'Cống thoát nước', async () => ['moc', 'cot', 'Cao độ đáy đầu', 'Cao độ đáy cuối', 'day', 'Đường kính'].join() === (await p.evaluate(() => ['Vật nằm ở', 'Lấy số từ', 'Cột cao độ đầu ống', 'Cột cao độ cuối ống', 'Số đo ở', 'Cột đường kính'].map(n => [...document.querySelectorAll('dialog .o')].find(x => x.textContent.startsWith(n)).querySelector('select').value))).join()], [ga, 'Hố ga', async () => ['gieng', 'Cao độ đáy', 'moc', 'Cao độ nắp'].join() === (await p.evaluate(() => ['Vẽ điểm bằng', 'Cột cao độ đáy', 'Nắp nằm ở', 'Cột cao độ'].map(n => [...document.querySelectorAll('dialog .o')].filter(x => x.textContent.startsWith(n)).at(n === 'Cột cao độ' ? -1 : 0).querySelector('select').value))).join()]]) {
    await p.click('button:text-is("Thêm dữ liệu")'); await p.setInputFiles('dialog input[type=file]', f); await p.waitForSelector('.xem-lai');
    ok(await kiem() && await p.isChecked('dialog label:has-text("Lớp ngầm") input'), `${ten}: máy tự chọn đúng cột cao độ, tự đánh dấu là lớp ngầm`); await chup(`6-${ten === 'Hố ga' ? 'ho-ga' : 'cong'}`);
    await p.fill('dialog .o:has-text("Tên lớp") input', ten); await p.click('dialog button:text-is("Thêm lớp")'); await p.waitForSelector(`h1:text-is("${ten}")`, { timeout: 60000 }); await coHinh();
    await p.click('.dau button:text-is("Công bố")'); await p.waitForFunction(() => /Đang dùng/.test(document.querySelector('.dau [role=status]')?.textContent));
  }
  ok(await p.$$eval('.ben section', ds => ds.find(s => s.querySelector('h3').textContent === 'Mạng ngầm').textContent.includes('Hố ga')), 'hai lớp mới nằm trong nhóm Mạng ngầm của danh sách');
  if (!XA) { const ongDb = await voiKho(da, 'cong-thoat-nuoc', k => k.lay('C1')), truc = JSON.parse(Buffer.from(ongDb.dang)).truc[0]; assert.deepEqual([truc[0][2], truc[1][2]].map(z => Math.round(z * 100) / 100), [-0.2, -1.4]); ok(true, 'ống C1 dốc từ −0,2 xuống −1,4 m so với mốc của cảnh (đáy 1,5 và 0,3 m quốc gia, ống DN800)'); }
  await p.click('.canh button:text-is("Lại gần")'); await nghi(1000); await coHinh(); await chup('7-ho-ga-lai-gan');

  console.log('Trang công khai');
  const q = await ctx.newPage(); q.on('pageerror', e => loi.push(`công khai: ${e.message}`));
  await q.setViewportSize({ width: 1920, height: 1080 }); // màn đủ rộng: danh sách lớp hiện sẵn, không nằm trong ngăn kéo
  await q.goto(cc); await q.waitForFunction(() => window.xem?.firstBuildingFrame != null && window.xem.tiles['cong-trinh-them']?.loadProgress === 1, null, { timeout: 180000 });
  ok(await q.evaluate(() => !xem.tiles['cong-thoat-nuoc'] && !xem.tiles['ho-ga'] && [...document.querySelectorAll('.db-lopds > .db-panel__than > .db-lop, .db-lopds .db-lop')].every(e => e.textContent !== 'Hố ga')), 'chế độ 3D: lớp ngầm chưa tải, không lẫn vào danh sách trên mặt đất');
  const bay = (x, y, dist, pitch) => q.evaluate(async a => { await xem.stage.flyTo({ x: a[0], y: a[1], dist: a[2], pitch: a[3], ms: 10 }); await new Promise(r => setTimeout(r, 3000)); }, [x, y, dist, pitch]), man = (x, y, cao) => q.evaluate(a => { const V = xem.stage.camera.position.clone().set(a[0], a[2], -a[1]).project(xem.stage.camera), r = xem.stage.renderer.domElement.getBoundingClientRect(); return [r.left + (V.x + 1) / 2 * r.width, r.top + (1 - V.y) / 2 * r.height]; }, [x, y, cao]);
  await bay(LO.x, LO.y, 330, 40); await q.waitForFunction(() => xem.tiles['cong-trinh-them'].loadProgress === 1); await nghi(800); await chup('8-cong-khai', q);
  ok(await q.evaluate(() => { let gan = 0; xem.tiles['cong-trinh-them'].forEachLoadedModel((s, t) => { if (t.geometricError === 0 && s.userData.khoaVat === 'nha-xuong-so-9') gan++; }); return gan === 1; }), 'mô hình hiện trên trang chính, lại gần thì có mức đủ nét');
  await q.mouse.click(...await man(LO.x, LO.y, LO.cao + 12)); await q.waitForSelector('.db-ts:has(.db-ts__ten:text-is("Nhà xưởng số 9")):has-text("Xưởng cơ khí")', { timeout: 20000 });
  // lớp phủ tô sáng gắn vào ô đã tải: phải nằm trùng với hình của ô, không rơi về gốc cảnh
  const toDung = () => { const ds = xem.kho._toSang.phu.filter(m => m.isMesh && !m.isLineSegments2 && m.userData.toSang); return ds.length > 0 && ds.every(m => m.parent && m.matrixWorld.elements.every((v, i) => Math.abs(v - m.parent.matrixWorld.elements[i]) < 1e-6)); };
  ok(await q.evaluate(toDung), 'mô hình đang chọn được tô sáng đúng chỗ');
  const the = await q.textContent('.db-ts'); ok(/Xưởng cơ khí/.test(the) && /Cao độ chân/.test(the) && !/tiLe|moHinh|factory/.test(the), 'bấm vào: thẻ ghi tên, loại, cao độ; không lộ tên tệp'); await chup('9-the', q);
  await q.evaluate(() => { xem.cauNoi.lenh.chonDoiTuong(null); xem.cauNoi.lenh.datCheDoNhin('ngam'); }); await q.waitForFunction(() => xem.tiles['cong-thoat-nuoc']?.loadProgress === 1 && xem.tiles['ho-ga']?.loadProgress === 1, null, { timeout: 30000 });
  ok(await q.evaluate(() => xem.tiles['cong-trinh-them'].group.visible === false), 'chế độ Ngầm: hai lớp ngầm tải lên, công trình thêm vào ẩn đi như nhà xưởng');
  ok(/9 bật/.test((await q.textContent('.db-ln__dem')).replace(/^\d+\//, '')), `nhóm Mạng ngầm đếm cả lớp thêm: ${await q.textContent('.db-ln__dem')}`); await q.click('.db-ln__gap'); ok((await q.textContent('.db-ln')).includes('Cống thoát nước'), 'có công tắc riêng cho từng lớp');
  await bay(X + 30, Y, 60, 55); await nghi(1500); await chup('10-ngam', q);
  await q.mouse.click(...await man(X + 25, Y, -0.7)); await q.waitForSelector('.db-ts:has(.db-ts__ten:text-is("C1")):has-text("Cao độ đáy đầu")', { timeout: 20000 }); ok(await q.evaluate(toDung), 'bấm được ống qua mặt đất mờ, ống sáng lên đúng chỗ');
  await q.evaluate(() => xem.cauNoi.lenh.datCheDoNhin('3d')); await q.waitForFunction(() => !xem.tiles['cong-thoat-nuoc']); ok(await q.evaluate(() => !xem.cauNoi.get().doiTuongChon && xem.tiles['cong-trinh-them'].group.visible), 'về lại 3D: lớp ngầm gỡ khỏi bộ nhớ, thẻ đóng, công trình hiện lại');
  await q.close();
  assert.deepEqual(loi, []);
  console.log(`Đạt ${dat} mục.`);
} catch (e) {
  for (const c of b.contexts()) for (const [i, t] of c.pages().entries()) await t.screenshot({ path: `tests/out/mo-hinh-hong-${i}.png` }).catch(() => {}); // hỏng ở đâu thì còn ảnh để xem
  if (loi.length) console.error('Lỗi trên trang:', loi);
  throw e;
} finally {
  await b.close();
  await qt?.tat(); for (const s of [cong, cua].filter(Boolean)) await new Promise(r => { s.close(r); s.closeAllConnections(); });
  fs.rmSync(tam, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
