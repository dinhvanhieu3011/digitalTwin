// Máy chủ quản lý dữ liệu 3D (kiểu GeoServer, Cesium ion): thêm lớp, sửa đối tượng, chọn phương án, công bố, quay lại. Chạy riêng với máy chủ công khai
// (server/index.mjs) nhưng dùng chung thư mục dữ liệu: công bố xong thì trang công khai thấy ngay. Phải đăng nhập mới xem được dữ liệu.
//   /, /assets/*                 → dist-quan-tri/ (trang quản lý, không chứa dữ liệu)
//   /api/*                       → api.mjs
//   /3d, /ogc, /mo-hinh          → như máy chủ công khai, nhưng là mọi bản nháp mới nhất
//   /dung/3d, /dung/ogc          → bản đang công bố
//   node server/quan-tri/index.mjs [--dev] · … mat-khau <tên> (tạo người dùng, đặt lại mật khẩu) · … xoa-nguoi <tên> · … ds-nguoi
//   QUAN_TRI_DUONG ('', vd '/quan-tri'): trang nằm dưới đường dẫn này, nginx chuyển nguyên địa chỉ sang
//   PORT (8090) · HOST (127.0.0.1) · TWIN_DATA (data) · TWIN_CONG_KHAI (http://127.0.0.1:8080, địa chỉ trang công khai) · QUAN_TRI_RAM_MB (1536) · QUAN_TRI_TEP_MB (500)
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { taoXuLy } from '../index.mjs';
import { taoApi } from './api.mjs';
import { HangDoi } from './hang-doi.mjs';
import { moTaiKhoan } from './tai-khoan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const CONG_KHAI = /^\/(?:index\.html|assets\/[\w.-]+)?$/; // chỉ chừng này xem được khi chưa đăng nhập; so trên đường dẫn thô để /%33d không lọt qua
const docCookie = (req, ten) => (req.headers.cookie ?? '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === ten)?.[1] ?? null;
const noiMay = a => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

export function createServerQuanTri({ dataRoot = path.join(ROOT, 'data'), distRoot = path.join(ROOT, 'dist-quan-tri'), dev = false, log = console.error, congKhai = 'http://127.0.0.1:8080', duong = '', ramMB, tepMB, tho } = {}) {
  if (duong && !/^(\/[a-z0-9-]+)+$/.test(duong)) throw new Error(`đường dẫn con không hợp lệ: ${duong}`);
  const DATA = path.resolve(dataRoot), tk = moTaiKhoan(path.join(DATA, 'quan-tri')), hang = new HangDoi({ dataRoot: DATA, ramMB, tho });
  const chung = { dataRoot: DATA, distRoot, log, banNhap: null, rieng: true };
  const nhap = taoXuLy({ ...chung, dev, lopNhap: true, dungTrang: async out => (await import(pathToFileURL(path.join(ROOT, 'build.mjs')).href)).build({ dev: true, out, trang: 'quan-tri' }) }), dung = taoXuLy({ ...chung, lopNhap: false });

  const server = http.createServer(async (req, res) => {
    // Đứng sau nginx cùng máy thì tin địa chỉ và giao thức nginx báo; gọi thẳng vào thì không
    const quaNginx = noiMay(req.socket.remoteAddress), ip = (quaNginx && req.headers['x-real-ip']) || req.socket.remoteAddress, https = quaNginx && req.headers['x-forwarded-proto'] === 'https';
    const cookie = (t, tuoi = 12 * 3600) => `qt=${t}; Path=${duong}/; HttpOnly; SameSite=Strict; Max-Age=${tuoi}${https ? '; Secure' : ''}`;
    res.setHeader('Content-Security-Policy', CSP); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (duong) { // bỏ phần đường dẫn con; phía sau như chạy ở gốc
        if (req.url === duong || req.url.startsWith(`${duong}?`)) { res.writeHead(308, { Location: `${duong}/` }); return res.end(); }
        if (!req.url.startsWith(`${duong}/`)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy'); }
        req.url = req.url.slice(duong.length);
      }
      const url = new URL(req.url, 'http://x'), phien = docCookie(req, 'qt'), nguoi = await tk.phien(phien);
      if (url.pathname.startsWith('/api/')) return await api.xuLy(req, res, url, { phien, nguoi, ip, cookie });
      if (!nguoi && !CONG_KHAI.test(req.url.split(/[?#]/)[0])) { res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('{"loi":"chưa đăng nhập"}'); }
      if (req.url.startsWith('/dung/')) { req.url = req.url.slice(5); return await dung.xuLy(req, res); }
      await nhap.xuLy(req, res);
    } catch (e) {
      log(`lỗi máy chủ quản lý: ${e?.stack ?? e}`);
      if (res.headersSent) return res.destroy();
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end('{"loi":"lỗi máy chủ, xem nhật ký để biết thêm"}');
    }
  });
  const api = taoApi({ dataRoot: DATA, tk, hang, congKhai, tepMB });
  server.on('close', () => { api.dong(); nhap.dong(); dung.dong(); });
  return Object.assign(server, { tk, hang, async tat() { await hang.dong(); api.dong(); server.closeAllConnections(); await new Promise(r => server.close(r)); await Promise.all([nhap.dong(), dung.dong()]); } });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataRoot = path.resolve(process.env.TWIN_DATA ?? path.join(ROOT, 'data')), [lenh, ten] = process.argv.slice(2).filter(a => !a.startsWith('--')), so = v => (Number(v) > 0 ? Number(v) : undefined);
  const tk = moTaiKhoan(path.join(dataRoot, 'quan-tri'));
  if (lenh === 'mat-khau') console.log(`Mật khẩu của ${ten}: ${await tk.datMatKhau(ten ?? '')}\nChỉ hiện một lần. Đổi trong trang quản lý sau khi đăng nhập.`);
  else if (lenh === 'xoa-nguoi') { await tk.xoaNguoi(ten ?? ''); console.log(`Đã xoá ${ten}, các phiên đang mở của người này hết dùng được ngay.`); }
  else if (lenh === 'ds-nguoi') for (const n of await tk.dsNguoi()) console.log(`${n.ten}\tđặt mật khẩu lúc ${n.luc}`);
  else if (lenh) { console.error(`không có lệnh "${lenh}" (có: mat-khau, xoa-nguoi, ds-nguoi)`); process.exitCode = 1; }
  else {
    const port = Number(process.env.PORT ?? 8090), host = process.env.HOST ?? '127.0.0.1', server = createServerQuanTri({ dataRoot, dev: process.argv.includes('--dev'), congKhai: process.env.TWIN_CONG_KHAI, duong: process.env.QUAN_TRI_DUONG || '', ramMB: so(process.env.QUAN_TRI_RAM_MB), tepMB: so(process.env.QUAN_TRI_TEP_MB) });
    if (!(await server.tk.dsNguoi()).length) {
      if (process.stdout.isTTY) console.log(`Tài khoản đầu tiên: admin\nMật khẩu: ${await server.tk.datMatKhau('admin')}\nChỉ hiện một lần. Đổi trong trang quản lý sau khi đăng nhập.\n`);
      else console.warn('Chưa có tài khoản nào. Tạo bằng: npm run quan-tri:mat-khau -- admin'); // không in mật khẩu vào nhật ký dịch vụ
    }
    server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${port} đang có chương trình khác dùng, đặt PORT khác rồi chạy lại.` : e); process.exit(1); });
    server.listen(port, host, () => {
      console.log(`Máy chủ 3D, trang quản lý: http://${['0.0.0.0', '::'].includes(host) ? '127.0.0.1' : host}:${server.address().port}${process.env.QUAN_TRI_DUONG || ''}/  (dữ liệu: ${dataRoot})`);
      if (['0.0.0.0', '::'].includes(host)) console.warn('CẢNH BÁO: đang mở cho cả mạng mà không qua HTTPS, mật khẩu đi trên mạng ở dạng đọc được.');
    });
    for (const t of ['SIGINT', 'SIGTERM']) process.on(t, () => server.tat().then(() => process.exit(0)));
  }
}
