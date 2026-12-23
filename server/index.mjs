// Máy chủ tĩnh CHỈ ĐỌC của Digital Twin: không có route ghi, không đăng nhập.
//   /, /index.html, /assets/*   → dist/
//   /3d/<du-an>/meta.json        → meta.json của bản đang dùng (hien-hanh.json) ghép với các lớp trong kho, no-cache: trang hỏi đúng một câu này
//   /3d/<du-an>/lop|goi|danh-muc/…/<mã băm>.… → <data>/kho/<du-an>/…   lớp trong kho (server/kho/): tên theo nội dung → cache vĩnh viễn
//   /3d/<du-an>/v<N>/<đường dẫn> → <data>/tiles/<du-an>/v<N>/…   bản đã công bố không bao giờ sửa → cache vĩnh viễn, gửi tệp .br nén sẵn
//   /3d/<du-an>/<lớp>/tileset.json → địa chỉ cố định của một lớp, luôn là bản đang dùng (QGIS, Cesium…): lớp trong kho hay lớp nền đều một kiểu
//   /3d/<du-an>/<đường dẫn>      → như trên với bản đang dùng, no-cache + ETag (trang cũ còn mở lúc nâng cấp)
//   /ogc/<du-an>/…               → máy chủ lớp (lop-ogc.mjs): danh mục lớp, tra đối tượng
//   /vi-du/<tên>.html            → dist/vi-du/ (trang mẫu dùng lớp)
//   /mo-hinh/<băm 64 hex>.glb|png → <data>/mo-hinh/
//   node server/index.mjs [--dev]     PORT (8080) · HOST (127.0.0.1) · TWIN_DATA (data) · TWIN_BAN (xem thử bản dựng nháp số N) · TWIN_NHAP=1 (xem thử lớp nháp)
import http from 'node:http';
import { createGzip, createBrotliCompress, brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { taoMayChuLop } from './lop-ogc.mjs';
import { ghepMeta, moKhoCongKhai, TEP_KHO } from './kho/phuc-vu.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const LOAI = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.tiles': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MO_HINH_RE = /^[0-9a-f]{64}\.(glb|png)$/;
const BAN_RE = /^v([1-9]\d{0,8})$/;
const NEN = new Set(['.js', '.mjs', '.css', '.html', '.json', '.geojson', '.glb', '.tiles', '.svg']);

// Khai báo tường minh ghi đè dấu *. Khi cùng ưu tiên, dùng bản nén sẵn.
function uuTien(header = '', encoding) {
  let sao = false;
  for (const part of header.toLowerCase().split(',')) {
    const [name, q] = part.trim().split(/\s*;\s*q\s*=\s*/);
    const ok = q == null ? 1 : Math.max(0, Math.min(1, Number(q) || 0));
    if (name === encoding) return ok;
    if (name === '*') sao = ok;
  }
  return sao;
}

/** Đoạn đường dẫn đã giải mã, hoặc null nếu có đoạn không an toàn (rỗng, `.`, `..`, chứa `/`, `\`, NUL, mã hoá hỏng). */
function cacDoan(pathname) {
  const out = [];
  const tho0 = pathname.split('/').slice(1);
  if (tho0.length > 1 && tho0.at(-1) === '') tho0.pop(); // một dấu `/` cuối: bỏ qua (→ 404 thay vì 400)
  for (const tho of tho0) {
    let d;
    try { d = decodeURIComponent(tho); } catch { return null; }
    if (d === '' || d === '.' || d === '..' || /[\\/\0]/.test(d)) return null;
    out.push(d);
  }
  return out;
}

const trong = (cha, con) => con === cha || con.startsWith(cha + path.sep);

/** Số bản nháp cần xem thử (biến môi trường TWIN_BAN) | null. */
const banXemThu = () => (/^[1-9]\d*$/.test(process.env.TWIN_BAN ?? '') ? Number(process.env.TWIN_BAN) : null);

/**
 * Phần xử lý yêu cầu, tách khỏi máy chủ để trang quản lý dùng lại. `rieng`: nội dung sau đăng nhập, không cho bộ nhớ đệm dùng chung giữ. `dungTrang`: hàm đóng gói lại
 * trang khi chạy --dev. → { xuLy(req, res), dong() }
 */
export function taoXuLy({ dataRoot, distRoot, dev = false, log = console.error, banNhap = banXemThu(), lopNhap = process.env.TWIN_NHAP === '1', rieng = false, dungTrang } = {}) {
  const LAU = `${rieng ? 'private' : 'public'}, max-age=31536000, immutable`;
  const DATA = path.resolve(dataRoot ?? path.join(ROOT, 'data'));
  const DIST = path.resolve(distRoot ?? path.join(ROOT, 'dist'));
  const revNho = new Map(); // du-an → rev đã đọc ở lần meta.json gần nhất
  /** Thư mục của bản `rev`; `banNhap`: số của bản nháp đang xem thử (nhap-<N>), chỉ máy chủ được bật chế độ đó mới phục vụ. */
  const thuMucBan = (duAn, rev) => path.join(DATA, 'tiles', duAn, `${rev === banNhap ? 'nhap-' : 'v'}${rev}`);
  const mayChuLop = taoMayChuLop();
  const khoLop = moKhoCongKhai(DATA, { nhap: lopNhap, log }), metaNho = new Map(); // du-an → { dau, etag, tho, br, gzip }: meta.json đã ghép kho

  const json = (res, status, obj, head) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': LOAI['.json'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-cache' });
    res.end(head ? undefined : body);
  };
  const chu = (res, status, msg, head, extra = {}) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(msg), ...extra });
    res.end(head ? undefined : msg);
  };

  /** Trả file `abs` nếu (sau realpath) còn nằm dưới `goc`; không thì 404. Có ETag (cỡ + giờ sửa): If-None-Match khớp → 304. */
  async function traFile(req, res, goc, abs, cache, head, nenSan = false) {
    let that, gocThat, st;
    try {
      [that, gocThat] = await Promise.all([fsp.realpath(abs), fsp.realpath(goc)]);
      st = await fsp.stat(that);
    } catch { return chu(res, 404, 'Không tìm thấy', head); }
    if (res.destroyed) return; // Camera đã đổi vùng hoặc trang đã đóng trong lúc stat.
    if (!st.isFile() || !trong(gocThat, that)) return chu(res, 404, 'Không tìm thấy', head);
    const ext = path.extname(that).toLowerCase();
    const nenDuoc = st.size >= 1024 && NEN.has(ext);
    const accept = req.headers['accept-encoding'];
    const gz = nenDuoc && uuTien(accept, 'gzip'), br = nenDuoc && uuTien(accept, 'br');
    let encoding = gz ? 'gzip' : '', san = false;
    if (br && br >= gz && st.size >= 1024 && nenSan) {
      // Dùng đường dẫn đã realpath và từ chối liên kết tại tệp kèm.
      const comp = await fsp.lstat(that+'.br').catch(() => null);
      if (comp?.isFile() && comp.mtimeMs >= st.mtimeMs) {
        that += '.br';
        st = comp;
        encoding = 'br';
        san = true;
      }
    } else if (br && br >= gz && ext === '.json' && st.size >= 131072) {
      // Danh mục tài sản phụ thuộc phiên bản dữ liệu, đọc trực tiếp từ nguồn.
      encoding = 'br';
    }
    if (res.destroyed) return;
    if (nenDuoc) res.setHeader('Vary', 'Accept-Encoding');
    const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}${encoding ? '-'+encoding : ''}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': cache });
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': LOAI[ext] ?? 'application/octet-stream',
      ...(encoding && { 'Content-Encoding': encoding }),
      ...((!encoding || san) && { 'Content-Length': st.size }),
      'Cache-Control': cache,
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
    });
    if (head) return res.end();
    const streams = [fs.createReadStream(that)];
    if (encoding === 'gzip') streams.push(createGzip({ level: 4 }));
    if (encoding === 'br' && !san) streams.push(createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }));
    pipeline(...streams, res, e => {
      if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') log(`đọc file lỗi: ${e.code ?? e.message}`);
    });
  }

  /** rev hiện hành của dự án: { rev } | { loi }. `docLai`: đọc lại hien-hanh.json (yêu cầu meta.json). */
  async function revCua(duAn, docLai) {
    if (!docLai && revNho.has(duAn)) return { rev: revNho.get(duAn) };
    // dự án không có bản nháp đó thì dùng con trỏ như thường
    const thu = banNhap != null && fs.existsSync(path.join(DATA, 'tiles', duAn, `nhap-${banNhap}`));
    let rev = thu ? banNhap : null;
    if (!thu) try {
      rev = JSON.parse(await fsp.readFile(path.join(DATA, 'tiles', duAn, 'hien-hanh.json'), 'utf8'))?.rev;
    } catch { revNho.delete(duAn); return { loi: 'chua-dung-tile' }; }
    if (!Number.isInteger(rev) || rev < 0) { revNho.delete(duAn); return { loi: 'chua-dung-tile' }; }
    try {
      if (!(await fsp.stat(thuMucBan(duAn, rev))).isDirectory()) throw new Error('không phải thư mục');
    } catch { revNho.delete(duAn); return { loi: 'thieu-ban-tile' }; }
    revNho.set(duAn, rev);
    return { rev };
  }

  /** meta.json của bản dựng `r` ghép với kho `k`; giữ sẵn bản nén tới khi một trong hai đổi. */
  async function traMeta(req, res, duAn, r, k, head) {
    const dau = `${r.rev ?? '-'}|${k.dau}`;
    let m = metaNho.get(duAn);
    if (m?.dau !== dau) {
      const goc = r.loi ? null : JSON.parse(await fsp.readFile(path.join(thuMucBan(duAn, r.rev), 'meta.json'), 'utf8'));
      const tho = Buffer.from(JSON.stringify(ghepMeta(goc, k.hh, k.duAn)));
      m = { dau, etag: `"${createHash('sha256').update(tho).digest('hex').slice(0, 20)}"`, tho, br: brotliCompressSync(tho), gzip: gzipSync(tho) };
      metaNho.set(duAn, m);
    }
    const accept = req.headers['accept-encoding'], br = uuTien(accept, 'br'), gz = uuTien(accept, 'gzip'), kieu = br && br >= gz ? 'br' : gz ? 'gzip' : null, etag = kieu ? m.etag.replace(/"$/, `-${kieu}"`) : m.etag;
    const chung = { ETag: etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, chung); return res.end(); }
    const body = m[kieu ?? 'tho'];
    res.writeHead(200, { ...chung, 'Content-Type': LOAI['.json'], 'Content-Length': body.length, ...(kieu && { 'Content-Encoding': kieu }), 'X-Content-Type-Options': 'nosniff' });
    res.end(head ? undefined : body);
  }

  /** Mục lục 3D Tiles hiện hành của một lớp trong kho ở địa chỉ cố định /3d/<dự án>/<lớp>/tileset.json; tệp bên trong vẫn là các tệp tên theo mã băm. */
  async function traTileset(req, res, k, ten, head) {
    const f = k.hh.tile[ten], etag = `"${path.basename(f, '.json')}"`, chung = { ETag: etag, 'Cache-Control': 'no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, chung); return res.end(); }
    const lop = `../${f.split('/').slice(0, 2).join('/')}`, body = Buffer.from((await fsp.readFile(path.join(k.dir, f), 'utf8')).replaceAll('"../../o/', `"${lop}/o/`).replaceAll('"../', (m, i, s) => (s.startsWith(`"${lop}/`, i) ? m : `"${lop}/muc-luc/`)));
    res.writeHead(200, { ...chung, 'Content-Type': LOAI['.json'], 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
    res.end(head ? undefined : body);
  }

  async function xuLy(req, res) {
    const head = req.method === 'HEAD';
    if (req.method !== 'GET' && !head) return chu(res, 405, 'Chỉ đọc', false, { Allow: 'GET, HEAD' });
    const pathname = (req.url ?? '/').split(/[?#]/)[0];
    if (pathname === '/' || pathname === '/index.html') {
      if (dev) {
        if (dungTrang) await dungTrang(DIST); else await (await import(pathToFileURL(path.join(ROOT, 'build.mjs')).href)).build({ dev: true, out: DIST });
      }
      if (!fs.existsSync(path.join(DIST, 'index.html'))) return chu(res, 404, 'Chưa có bản build: chạy "npm run build" trước.', head);
      return traFile(req, res, DIST, path.join(DIST, 'index.html'), 'no-cache', head);
    }
    const seg = cacDoan(pathname);
    if (!seg) return chu(res, 400, 'Đường dẫn không hợp lệ', head);

    if (seg[0] === 'assets' && seg.length > 1) {
      const goc = path.join(DIST, 'assets');
      return traFile(req, res, goc, path.join(goc, ...seg.slice(1)), LAU, head, true);
    }
    if (seg[0] === 'vi-du' && seg.length === 2 && /^[a-z0-9-]+\.html$/.test(seg[1])) {
      const goc = path.join(DIST, 'vi-du');
      return traFile(req, res, goc, path.join(goc, seg[1]), 'no-cache', head);
    }
    if (seg[0] === 'mo-hinh' && seg.length === 2 && MO_HINH_RE.test(seg[1])) {
      const goc = path.join(DATA, 'mo-hinh');
      return traFile(req, res, goc, path.join(goc, seg[1]), LAU, head);
    }
    if (seg[0] === '3d' && seg.length >= 3 && ID_RE.test(seg[1]) && seg[1] !== 'k') {
      const duAn = seg[1], con = seg.slice(2), ban = BAN_RE.exec(con[0]);
      if (ban && con.length > 1) {
        const goc = thuMucBan(duAn, Number(ban[1]));
        return traFile(req, res, goc, path.join(goc, ...con.slice(1)), LAU, head, true);
      }
      if (TEP_KHO.test(con.join('/'))) { const goc = path.join(DATA, 'kho', duAn); return traFile(req, res, goc, path.join(goc, ...con), LAU, head, true); }
      const laMeta = con.length === 1 && con[0] === 'meta.json';
      const r = await revCua(duAn, laMeta), k = laMeta ? await (await khoLop).doc(duAn) : null;
      if (k) return traMeta(req, res, duAn, r, k, head);
      if (con.length === 2 && con[1] === 'tileset.json') { const t = await (await khoLop).doc(duAn); if (t && Object.hasOwn(t.hh.tile, con[0])) return traTileset(req, res, t, con[0], head); }
      if (r.loi) return json(res, 404, { loi: r.loi }, head);
      const goc = thuMucBan(duAn, r.rev);
      return traFile(req, res, goc, path.join(goc, ...con), 'no-cache', head, true);
    }
    if (seg[0] === 'ogc' && seg.length >= 2 && ID_RE.test(seg[1])) {
      const r = await revCua(seg[1], true), kho = await (await khoLop).doc(seg[1]);
      if (r.loi && !kho) return json(res, 404, { code: 'NotFound', description: r.loi }, head);
      return mayChuLop(req, res, { ban: r.loi ? null : thuMucBan(seg[1], r.rev), rev: r.rev ?? null, duAn: seg[1], con: seg.slice(2), kho });
    }
    return chu(res, 404, 'Không tìm thấy', head);
  }

  return {
    xuLy: (req, res) => xuLy(req, res).catch(e => {
      log(`lỗi máy chủ: ${e?.stack ?? e}`);
      if (!res.headersSent) chu(res, 500, 'Lỗi máy chủ', req.method === 'HEAD'); else res.destroy();
    }),
    dong: () => khoLop.then(k => k.dong()),
  };
}

export function createServer(tuy) {
  const { xuLy, dong } = taoXuLy(tuy), server = http.createServer(xuLy);
  server.on('close', dong);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dev = process.argv.includes('--dev');
  const port = Number(process.env.PORT ?? 8080), host = process.env.HOST ?? '127.0.0.1';
  const dataRoot = path.resolve(process.env.TWIN_DATA ?? path.join(ROOT, 'data'));
  const banNhap = banXemThu();
  const server = createServer({ dataRoot, distRoot: path.join(ROOT, 'dist'), dev });
  server.listen(port, host, () => {
    const a = server.address();
    console.log(`Digital Twin: http://${host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host}:${a.port}/  (dữ liệu: ${dataRoot}${dev ? ', dev' : ''}${banNhap ? `, xem thử bản nháp ${banNhap}` : ''})`);
    if (host === '0.0.0.0' || host === '::') console.warn('CẢNH BÁO: đang mở cho cả mạng LAN, trang không có đăng nhập.');
  });
}
