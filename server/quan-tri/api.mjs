// API của trang quản lý: /api/… Đọc thì trả ngay. Mọi việc đổi dữ liệu đưa vào hàng đợi và trả { viec: mã }; trang theo dõi qua /api/su-kien (Server-Sent Events).
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { cacLop, docBan, docHienHanh, docLop, moDuAn, phanhCongBo, tinhTrang } from '../kho/lop.mjs';
import { hinhDoiTuong } from '../kho/phuc-vu.mjs';
import { PHUONG_AN, THAM_SO } from '../kho/phuong-an.mjs';
import { cacBan, motDong, nhatKySua, ranhNen, voiKho } from '../kho/tra-dong.mjs';
import { ID_RE } from '../store.mjs';
import { writeJsonAtomic } from '../tiles/io.mjs';
import { HE } from './he-toa-do.mjs';
import { maDaDung, maTuTen } from './nap-tep.mjs';
import { moTra } from './tho-tra.mjs';
import { LoiDangNhap } from './tai-khoan.mjs';

export class Loi extends Error { constructor(status, m) { super(m); this.status = status; } }
const TOI_DA_JSON = 2 << 20;

async function docThan(req, toiDa = TOI_DA_JSON) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Loi(415, 'nội dung phải là JSON');
  const manh = []; let n = 0;
  for await (const b of req) { if ((n += b.length) > toiDa) throw new Loi(413, 'nội dung quá lớn'); manh.push(b); }
  try { const j = JSON.parse(Buffer.concat(manh).toString('utf8') || '{}'); if (j === null || typeof j !== 'object' || Array.isArray(j)) throw 0; return j; } catch { throw new Loi(400, 'JSON hỏng'); }
}
/** Chỉ lấy các trường được phép của một đối tượng người dùng gửi lên. */
const lay = (o, ...ten) => Object.fromEntries(ten.filter(k => o?.[k] !== undefined).map(k => [k, o[k]]));

/** `dataRoot`, `tk`: moTaiKhoan(), `hang`: HangDoi, `congKhai`: địa chỉ trang công khai, `tepMB`: trần mỗi tệp tải lên. → { xuLy(req, res, url), dong() } */
export function taoApi({ dataRoot, tk, hang, congKhai, tepMB = 500 }) {
  const TAI_LEN = path.join(dataRoot, 'quan-tri', 'tai-len'), CAI_DAT = path.join(dataRoot, 'quan-tri', 'cai-dat.json'), nghe = new Set(), khoi = Date.now(), tra = moTra(dataRoot);
  /** Công tắc tự động cho lớp mới; từng lớp đổi riêng được. */
  const macDinh = async () => ({ congBo: false, ...await fs.readFile(CAI_DAT, 'utf8').then(JSON.parse, () => ({})) });
  const duAn = async ma => { if (!ID_RE.test(ma)) throw new Loi(404, 'không có dự án này'); try { return await moDuAn(dataRoot, ma); } catch { throw new Loi(404, `không có dự án ${ma}`); } };
  const lop = async (da, ma) => { if (!ID_RE.test(ma)) throw new Loi(404, 'không có lớp này'); try { return await docLop(da, ma); } catch { throw new Loi(404, `dự án ${da.ma} không có lớp "${ma}"`); } };
  /** Bản dựng đang dùng của dự án (lớp nền) → meta.json | null */
  const nen = async (ma, tep = 'meta.json') => { try { const goc = path.join(dataRoot, 'tiles', ma), { rev } = JSON.parse(await fs.readFile(path.join(goc, 'hien-hanh.json'), 'utf8')); return JSON.parse(await fs.readFile(path.join(goc, `v${rev}`, tep), 'utf8')); } catch { return null; } };
  const gon = v => ({ id: v.id, loai: v.loai, moTa: v.moTa, duAn: v.duAn, lop: v.lop, nguoi: v.nguoi, lan: v.lan, trangThai: v.trangThai, taoLuc: v.taoLuc, batDau: v.batDau, ketThuc: v.ketThuc, loi: v.loi, nhatKy: v.nhatKy.slice(-30) });
  const xep = v => ({ viec: hang.them(v).id });

  const phat = (ten, dl) => { const s = `event: ${ten}\ndata: ${JSON.stringify(dl)}\n\n`; for (const r of nghe) r.write(s); };
  hang.on('viec', v => { if (nghe.size) phat('viec', gon(v)); });
  const nhip = setInterval(() => { for (const r of nghe) r.write(': còn đây\n\n'); }, 25e3).unref();

  const donTep = async () => { for (const f of await fs.readdir(TAI_LEN).catch(() => [])) { const p = path.join(TAI_LEN, f), st = await fs.stat(p).catch(() => null); if (st && Date.now() - st.mtimeMs > 864e5) await fs.rm(p, { force: true }).catch(() => {}); } };
  const tepCo = async id => { if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) throw new Loi(400, 'thiếu tệp'); await fs.access(path.join(TAI_LEN, `${id}.bin`)).catch(() => { throw new Loi(410, 'tệp đã hết hạn, hãy tải lên lại'); }); return id; };

  const cacDuAn = async () => {
    const ra = [];
    for (const d of await fs.readdir(path.join(dataRoot, 'kho'), { withFileTypes: true }).catch(() => [])) {
      if (!d.isDirectory() || !ID_RE.test(d.name)) continue;
      const da = await moDuAn(dataRoot, d.name).catch(() => null);
      if (da) ra.push({ ma: da.ma, ten: da.cauHinh.ten, goc: da.cauHinh.goc, soLop: (await cacLop(da)).length });
    }
    return ra;
  };
  /** Các mô hình của bản `b`, kèm số vật dùng mỗi mô hình. */
  const cacMoHinh = async (da, ma, b) => { const dem = new Map(await voiKho(da, ma, k => k.cau("SELECT json_extract(CAST(dang AS TEXT), '$.mh') mh, count(*) n FROM dt WHERE phan=0 GROUP BY 1").all().map(r => [r.mh, r.n]))); return Object.entries(b.phan[0].moHinh).map(([mh, k]) => ({ ma: mh, ten: k.ten, kichThuoc: [k.hop[3] - k.hop[0], k.hop[5] - k.hop[2], k.hop[4] - k.hop[1]].map(v => Math.round(v * 100) / 100), hop: k.hop, tamGiac: k.tamGiac, so: dem.get(mh) ?? 0, muc: k.muc.map(m => lay(m, 'ten', 'tamGiac', 'br', 'saiSo')), nguon: k.nguon, anhThieu: k.anhThieu })); };
  /** Một lớp, đủ cho sáu mục của trang. */
  const chiTiet = async (da, ma) => {
    const l = await lop(da, ma), H = await docHienHanh(da), b = l.moi ? await docBan(da, ma, l.moi) : null, t = (await tinhTrang(da, [ma])).lop[0];
    const o = (b?.phan ?? []).flatMap(p => p.nut.filter(n => n.ten).map(n => ({ phan: p.ma, hop: n.hop.slice(0, 4).map(Math.round), so: n.so, br: n.br })));
    return {
      ...lay(l, 'ma', 'ten', 'nhom', 'batSan', 'ngam', 'moHinh', 'mau', 'loaiHinh', 'cachVe', 'cot', 'cotTen', 'nguon', 'tuDong', 'phuongAn', 'thamSo'), tile: l.phan.map(p => p.ma), tinhTrang: t,
      ban: b && { ...lay(b, 'ban', 'luc', 'nguoi', 'viec', 'phuongAn', 'tuDong', 'cham'), o, xa: b.phan.flatMap(p => (p.xa?.net ? [{ phan: p.ma, loai: 'net', br: p.xa.net.br }] : (p.xa?.anh ?? []).map(a => ({ phan: p.ma, loai: 'anh', br: a.br })))), ...(l.moHinh ? { moHinh: await cacMoHinh(da, ma, b) } : {}) },
      phanh: t.nhap && !t.canXuLy ? await phanhCongBo(da, ma) : [], congBoLanNao: H?.lop[ma] != null,
    };
  };

  const GET = {
    '/api/toi': ({ nguoi }) => ({ ten: nguoi }),
    '/api/chung': async () => ({ macDinh: await macDinh(), phuongAn: PHUONG_AN, thamSo: THAM_SO, he: HE.map(h => lay(h, 'ma', 'ten')), congKhai, tepMB }),
    '/api/du-an': cacDuAn,
    '/api/du-an/:da': async ({ p }) => {
      const da = await duAn(p.da), t = await tinhTrang(da), n = await nen(p.da, 'lop.json');
      return { ma: da.ma, ...lay(da.cauHinh, 'ten', 'goc', 'phang'), ...t, nen: n && { rev: n.rev, lop: n.lop.filter(l => l.soDoiTuong && !t.lop.some(x => x.ma === l.ma)) } }; // lớp nền: từ bản dựng, chỉ xem
    },
    '/api/du-an/:da/ranh': async ({ p }) => ranhNen(await duAn(p.da)),
    '/api/du-an/:da/lop/:lop': async ({ p }) => chiTiet(await duAn(p.da), p.lop),
    '/api/du-an/:da/lop/:lop/dong': async ({ req, p, q }) => {
      const da = await duAn(p.da), l = await lop(da, p.lop), loc = {};
      for (const [k, v] of q) if (k.startsWith('loc.')) loc[k.slice(4)] = l.cot.find(c => c.ten === k.slice(4))?.kieu === 'so' ? Number(v) : v;
      const r = await tra.dong(da.ma, l.ma, { tim: (q.get('tim') ?? '').slice(0, 200), loc, sap: q.get('sap') || null, giam: q.get('giam') === '1', tu: Number(q.get('tu')) || 0, so: Number(q.get('so')) || 50 }, req);
      return { ...r, dong: r.dong.map(d => ({ ...d, ll: da.he.toLL(d.viTri[0], d.viTri[1]) })) };
    },
    '/api/du-an/:da/lop/:lop/dong/:khoa': async ({ p }) => { const da = await duAn(p.da); await lop(da, p.lop); const d = await motDong(da, p.lop, p.khoa); if (!d) throw new Loi(404, `lớp ${p.lop} không có đối tượng ${p.khoa}`); return { ...d, ll: da.he.toLL(d.viTri[0], d.viTri[1]) }; },
    '/api/du-an/:da/lop/:lop/ban': async ({ p }) => { const da = await duAn(p.da); await lop(da, p.lop); return { ban: await cacBan(da, p.lop), sua: await nhatKySua(da, p.lop, { so: 100 }) }; },
    '/api/du-an/:da/lop/:lop/tai-ve': async ({ p, res }) => { // GeoJSON của bản đang sửa; đọc từng đoạn, mỗi đoạn mở kho rồi đóng ngay để không cản việc ghi
      const da = await duAn(p.da);
      await lop(da, p.lop);
      res.writeHead(200, { 'Content-Type': 'application/geo+json; charset=utf-8', 'Content-Disposition': `attachment; filename="${p.lop}.geojson"`, 'Cache-Control': 'no-store' });
      res.write(`{"type":"FeatureCollection","name":${JSON.stringify(p.lop)},"features":[\n`);
      for (let id = 0, dau = true; ;) {
        const ds = await voiKho(da, p.lop, k => k.cau('SELECT id, khoa, tt, hinh, kieu, dang, x, y FROM dt WHERE id>? AND tt IS NOT NULL ORDER BY id LIMIT 500').all(id));
        if (!ds.length || res.destroyed) break;
        id = ds.at(-1).id;
        if (!res.write((dau ? '' : ',\n') + ds.map(r => JSON.stringify({ type: 'Feature', id: r.khoa, geometry: hinhDoiTuong(r, ([x, y]) => da.he.toLL(x, y).map(v => Math.round(v * 1e8) / 1e8)), properties: JSON.parse(r.tt) })).join(',\n'))) await Promise.race([once(res, 'drain'), once(res, 'close')]);
        dau = false;
      }
      res.end('\n]}\n');
    },
    '/api/du-an/:da/mat-dat': async ({ p, q }) => { // cao: mét so với mốc 0 của cảnh; caoDo: cao độ quốc gia
      const da = await duAn(p.da), ll = ['lon', 'lat'].map(k => (q.get(k) ? Number(q.get(k)) : NaN));
      if (!ll.every(Number.isFinite)) throw new Loi(400, 'cần kinh độ, vĩ độ');
      const cao = da.he.matDat(...da.he.toXY(...ll)); return { cao, caoDo: Math.round((cao + da.he.caoDoGoc) * 100) / 100 };
    },
    '/api/viec': () => hang.ds().filter(v => v.loai !== 'doc-thu').slice(0, 60).map(gon),
    '/api/viec/:id': ({ p }) => { const v = hang.lay(p.id); if (!v) throw new Loi(404, 'không có việc này'); return { ...gon(v), ketQua: v.ketQua ?? null, chiTiet: v.chiTiet }; },
    '/api/may': async () => {
      const d = await fs.statfs(dataRoot);
      return { diaTrong: d.bavail * d.bsize, diaTong: d.blocks * d.bsize, ramTrong: os.freemem(), ramTong: os.totalmem(), ramMayChu: process.memoryUsage.rss(), node: process.versions.node, tuLuc: new Date(khoi).toISOString(), loi: os.availableParallelism() };
    },
    '/api/su-kien': ({ req, res }) => {
      if (nghe.size >= 100) throw new Loi(503, 'quá nhiều trang đang mở');
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      nghe.add(res);
      for (const v of hang.ds()) if (['cho', 'chay'].includes(v.trangThai)) res.write(`event: viec\ndata: ${JSON.stringify(gon(v))}\n\n`);
      res.on('close', () => nghe.delete(res));
    },
  };

  const POST = {
    '/api/thoat': ({ phien, res, cookie }) => { tk.thoat(phien); res.setHeader('Set-Cookie', cookie('', 0)); return {}; },
    '/api/mat-khau': async ({ nguoi, phien, than }) => { await tk.doiMatKhau(nguoi, than.cu, than.moi, phien); return {}; },
    '/api/cai-dat': async ({ than }) => { const m = await macDinh(); if (typeof than.congBo === 'boolean') m.congBo = than.congBo; await writeJsonAtomic(CAI_DAT, m); return m; },
    '/api/tep': async ({ req, q }) => {
      const tran = tepMB * 1048576, id = randomBytes(12).toString('hex'), f = path.join(TAI_LEN, `${id}.bin`), khai = Number(req.headers['content-length'] ?? 0);
      if (khai > tran) throw new Loi(413, `tệp lớn hơn ${tepMB} MB`);
      await fs.mkdir(TAI_LEN, { recursive: true });
      await donTep();
      const d = await fs.statfs(TAI_LEN);
      if (d.bavail * d.bsize < 2 * khai + (1 << 30)) throw new Loi(507, 'ổ đĩa sắp đầy, chưa nhận thêm tệp');
      let n = 0;
      try { await pipeline(req, async function* (s) { for await (const b of s) { if ((n += b.length) > tran) throw new Loi(413, `tệp lớn hơn ${tepMB} MB`); yield b; } }, createWriteStream(f)); } catch (e) { await fs.rm(f, { force: true }); throw e; }
      return { tep: id, ten: (q.get('ten') ?? '').slice(0, 200), co: n };
    },
    '/api/du-an': async ({ than, nguoi }) => {
      const ten = String(than.ten ?? '').trim(), { lon, lat } = than.goc ?? {};
      if (!ten || ten.length > 120) throw new Loi(400, 'tên dự án phải có từ 1 đến 120 ký tự');
      if (!(Math.abs(lon) <= 180 && Math.abs(lat) <= 85)) throw new Loi(400, 'dự án cần một tâm (kinh độ, vĩ độ)');
      const ma = maTuTen(ten, [...(await cacDuAn()).map(d => d.ma), ...(await fs.readdir(path.join(dataRoot, 'tiles')).catch(() => []))]);
      return { ...xep({ loai: 'tao-du-an', moTa: `Tạo dự án ${ten}`, duAn: ma, nguoi, nhe: true, thamSo: { ten, goc: { lon, lat }, doCao: 0, phang: false } }), ma };
    },
    '/api/doc-thu': async ({ than, nguoi }) => { if (than.duAn != null) await duAn(than.duAn); return xep({ loai: 'doc-thu', moTa: 'Đọc thử tệp', duAn: than.duAn ?? null, nguoi, lan: 'doc', thamSo: { tep: await tepCo(than.tep), ...lay(than, 'he', 'daoTruc', 'trong', 'cotX', 'cotY', 'cotHinh') } }); },
    '/api/du-an/:da/nap': async ({ p, than, nguoi }) => {
      const da = await duAn(p.da), cu = than.thay != null ? await lop(da, than.thay) : null, ten = cu?.ten ?? String(than.ten ?? '').trim();
      if (!ten || ten.length > 120) throw new Loi(400, 'tên lớp phải có từ 1 đến 120 ký tự');
      const ma = cu?.ma ?? maTuTen(ten, await maDaDung(da, await nen(da.ma)));
      return { ...xep({ loai: 'nap-tep', moTa: cu ? `Thay dữ liệu lớp ${ten}` : `Thêm lớp ${ten}`, duAn: da.ma, lop: ma, nguoi, thamSo: { tep: await tepCo(than.tep), thay: !!cu, ten, ...(cu ? {} : { tuDong: { congBo: (await macDinh()).congBo } }), ...lay(than, 'tenTep', 'mau', 'cachVe', 'ngam', 'cotKhoa', 'cotTen', 'boLoi', 'he', 'daoTruc', 'trong', 'cotX', 'cotY', 'cotHinh', 'tuDong') } }), ma };
    },
    '/api/du-an/:da/nap-mo-hinh': async ({ p, than, nguoi }) => {
      const da = await duAn(p.da), l = than.lop != null ? await lop(da, String(than.lop)) : null, tenLop = l?.ten ?? String(than.tenLop ?? '').trim(), ten = String(than.ten ?? '').trim();
      if (l && !l.moHinh) throw new Loi(400, `lớp ${l.ten} chứa dữ liệu từ tệp bản đồ, không thêm mô hình vào được`);
      if (!tenLop || tenLop.length > 120) throw new Loi(400, 'tên lớp phải có từ 1 đến 120 ký tự');
      if (than.thay == null ? !ten || ten.length > 200 : !l) throw new Loi(400, than.thay == null ? 'tên mô hình phải có từ 1 đến 200 ký tự' : 'thiếu lớp chứa vật cần thay');
      const ma = l?.ma ?? maTuTen(tenLop, await maDaDung(da, await nen(da.ma))), cu = than.thay != null ? await motDong(da, ma, String(than.thay)) : null;
      if (than.thay != null && !cu) throw new Loi(404, `lớp ${l.ten} không có vật ${than.thay}`);
      return { ...xep({ loai: 'nap-mo-hinh', moTa: cu ? `Thay mô hình của ${cu.tt.ten}` : `Thêm mô hình ${ten}`, duAn: da.ma, lop: ma, nguoi, thamSo: { tep: await tepCo(than.tep), ten, ...(l ? {} : { tenLop, tuDong: { congBo: (await macDinh()).congBo } }), ...lay(than, 'tenTep', 'trong', 'tiLe', 'lat', 'dat', 'thay', 'mau', 'ngam') } }), ma };
    },
    '/api/du-an/:da/cong-bo': async ({ p, than, nguoi }) => { const da = await duAn(p.da), ds = (Array.isArray(than.lop) ? than.lop : []).map(String); for (const m of ds) await lop(da, m); return xep({ loai: 'cong-bo', moTa: ds.length === 1 ? `Công bố lớp ${(await lop(da, ds[0])).ten}` : 'Công bố mọi bản nháp', duAn: da.ma, lop: ds.length === 1 ? ds[0] : null, nguoi, nhe: true, thamSo: { lop: ds, lyDo: than.lyDo } }); },
    '/api/du-an/:da/don': async ({ p, nguoi }) => { const da = await duAn(p.da); return xep({ loai: 'don', moTa: `Dọn tệp cũ của ${da.cauHinh.ten}`, duAn: da.ma, nguoi }); },
    '/api/du-an/:da/lop/:lop/:viec': async ({ p, than, nguoi }) => {
      const da = await duAn(p.da), l = await lop(da, p.lop), chung = { duAn: da.ma, lop: l.ma, nguoi };
      if (p.viec === 'sua') { if (!Array.isArray(than.ds) || !than.ds.length || than.ds.length > 1000) throw new Loi(400, 'mỗi lần sửa từ 1 đến 1.000 đối tượng'); return xep({ ...chung, loai: 'sua', moTa: than.ds.length === 1 ? `${than.ds[0].banSaoCua ? 'Nhân bản' : than.ds[0].xoa ? 'Xoá' : 'Sửa'} ${than.ds[0].banSaoCua ?? than.ds[0].khoa}` : `Sửa ${than.ds.length} đối tượng`, nhe: true, thamSo: { ds: than.ds.map(d => lay(d, 'khoa', 'thuocTinh', 'dich', 'xoa', 'cu', 'dichCu', 'dat', 'datCu', 'banSaoCua')) } }); }
      if (p.viec === 'dat') { const thamSo = lay(than, 'ten', 'batSan', 'ngam', 'mau', 'cachVe', 'phuongAn', 'thamSo', 'tuDong'); return xep({ ...chung, loai: 'dat', moTa: `Đổi cài đặt lớp ${l.ten}`, nhe: !['mau', 'cachVe', 'phuongAn', 'thamSo'].some(k => k in thamSo), thamSo }); }
      if (p.viec === 'xu-ly') return xep({ ...chung, loai: 'xu-ly', moTa: `Xử lý lại lớp ${l.ten}` });
      if (p.viec === 'quay-lai') { if (!Number.isInteger(than.ban)) throw new Loi(400, 'thiếu số bản'); return xep({ ...chung, loai: 'quay-lai', moTa: `Lớp ${l.ten} quay lại bản ${than.ban}`, nhe: true, thamSo: lay(than, 'ban', 'boNhap') }); }
      if (p.viec === 'go') return xep({ ...chung, loai: 'go', moTa: than.xoa ? `Xoá lớp ${l.ten}` : `Gỡ lớp ${l.ten} khỏi trang`, nhe: true, thamSo: { xoa: than.xoa === true } });
      throw new Loi(404, 'không có địa chỉ này');
    },
    '/api/viec/:id/huy': ({ p }) => { if (!hang.huy(p.id)) throw new Loi(409, 'việc này đã xong'); return {}; },
  };
  const doan = m => Object.entries(m).map(([k, f]) => [k.split('/').slice(1), f]), DUONG = { GET: doan(GET), POST: doan(POST) };
  function tim(method, seg) {
    for (const [mau, f] of DUONG[method] ?? []) {
      if (mau.length !== seg.length) continue;
      const p = {};
      if (mau.every((m, i) => (m[0] === ':' ? ((p[m.slice(1)] = seg[i]), true) : m === seg[i]))) return [f, p];
    }
    return null;
  }

  /** `phien`: mã phiên trong cookie, `nguoi`: tên người đang đăng nhập | null, `ip`, `cookie(mã phiên, tuổi giây)` → nội dung Set-Cookie. */
  async function xuLy(req, res, url, { phien, nguoi, ip, cookie }) {
    const tra = (status, obj, them = {}) => { const b = Buffer.from(JSON.stringify(obj)); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', ...them }); res.end(b); };
    try {
      if (!['GET', 'POST'].includes(req.method)) throw new Loi(405, 'phương thức không được hỗ trợ');
      // trang lạ không tự thêm được đầu mục x-quan-tri, và trình duyệt tự khai yêu cầu đến từ đâu
      if (req.method === 'POST' && (req.headers['x-quan-tri'] !== '1' || !['same-origin', undefined].includes(req.headers['sec-fetch-site']))) throw new Loi(403, 'yêu cầu không đến từ trang quản lý');
      if (req.method === 'POST' && url.pathname === '/api/dang-nhap') {
        const { ten, matKhau } = await docThan(req, 4096), t = await tk.dangNhap(ten, matKhau, ip);
        return tra(200, { ten }, { 'Set-Cookie': cookie(t) });
      }
      if (!nguoi) throw new Loi(401, 'chưa đăng nhập');
      let seg;
      try { seg = url.pathname.split('/').slice(1).map(decodeURIComponent); } catch { throw new Loi(400, 'địa chỉ hỏng'); }
      const [f, p] = tim(req.method, seg) ?? (() => { throw new Loi(404, 'không có địa chỉ này'); })();
      const than = req.method === 'POST' && url.pathname !== '/api/tep' ? await docThan(req) : null, r = await f({ req, res, p, q: url.searchParams, than, nguoi, phien, cookie });
      if (r !== undefined && !res.headersSent) tra(200, r);
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (req.method === 'POST' && !req.complete) { if (e.status === 413) req.resume(); else res.setHeader('Connection', 'close'); } // tệp quá lớn: đọc bỏ phần còn lại, ngắt ngay thì trình duyệt chỉ thấy "mất kết nối"
      if (e instanceof LoiDangNhap) return tra(e.cho ? 429 : 401, { loi: e.message }, e.cho ? { 'Retry-After': e.cho } : {});
      if (e instanceof Loi) return tra(e.status, { loi: e.message });
      if (e?.constructor === Error && !e.code) return tra(400, { loi: e.message }); // lỗi của server/kho/ viết sẵn cho người dùng đọc
      if (['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET', 'ABORT_ERR'].includes(e?.code)) return res.destroy();
      throw e;
    }
  }
  return { xuLy, dong() { tra.tat(); clearInterval(nhip); for (const r of nghe) r.end(); nghe.clear(); } };
}
