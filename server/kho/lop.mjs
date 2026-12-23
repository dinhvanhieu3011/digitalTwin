// Vòng đời của một lớp trong kho (spec 2026-12-23 mục 3, 4, 6): tạo, xử lý thành ô, sửa từng đối tượng, công bố, quay lại, dọn.
//   data/kho/<dự án>/du-an.json · hien-hanh.json (đang dùng) · nhap.json (xem thử mọi bản nháp) · lich-su.jsonl · goi/ · danh-muc/
//   data/kho/<dự án>/lop/<lớp>/lop.json · kho.db (đang sửa) · ban/<n>.json, ban/<n>.db · o/ · muc-luc/ · thay-doi/   (ba thư mục cuối: tên theo mã băm)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { saiSoXa } from '../tiles/muc-xa.mjs';
import { dongGoi } from '../tiles/goi.mjs';
import { acquireLock } from '../tiles/khoa.mjs';
import { writeJsonAtomic } from '../tiles/io.mjs';
import { ID_RE, renameWithRetry } from '../store.mjs';
import { Kho } from './csdl.mjs';
import { chia, nutCho } from './chia.mjs';
import { cacTruc, caoAnh, chonPhuongAn, khungAnh } from './chon-phuong-an.mjs';
import { apSua, hoSoDe, kiemGiaTri, phanCua } from './doi-tuong.mjs';
import { cayTile, ghiMucLuc, ghiTheoBam, hopCay } from './dung.mjs';
import { cauHinhMoHinh, cayMoHinh, docDat, dongVat, khoaMoi, tenBanSao, tinhDat } from './lop-mo-hinh.mjs';
import { matDatCua } from './mat-dat.mjs';
import { layPhuongAn, thamSoCua } from './phuong-an.mjs';
import { LOC_NHANH } from './phuc-vu.mjs';
import { ghiAnh, moDoi } from './tho.mjs';
import { heToaDo } from './toa-do.mjs';
import { danhDauCot, kiemCachVe, vatLieuCua, veHinh } from './ve-hinh.mjs';
import { dan, glbDuongTim, taoTam, thuNho } from './xa.mjs';

const docNeuCo = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const coTep = f => fs.stat(f).then(() => true, () => false);
const maHopLe = (ma, ten) => { if (typeof ma !== 'string' || !ID_RE.test(ma)) throw new Error(`mã ${ten} không hợp lệ: ${ma}`); return ma; };
export const thuMucKho = (dataRoot, duAn) => path.join(dataRoot, 'kho', maHopLe(duAn, 'dự án'));

/** Mở dự án trong kho: mọi việc đi qua đối tượng này. */
export async function moDuAn(dataRoot, duAn) {
  const dir = thuMucKho(dataRoot, duAn), cauHinh = await docNeuCo(path.join(dir, 'du-an.json'));
  if (!cauHinh) throw new Error(`chưa có dự án ${duAn} trong kho`);
  return { ma: duAn, dir, cauHinh, he: { ...heToaDo(cauHinh), caoDoGoc: cauHinh.caoDoGoc ?? 0, matDat: matDatCua(dataRoot, duAn) }, lopDir: ma => path.join(dir, 'lop', maHopLe(ma, 'lớp')) };
}
/** `cauHinh`: { ten, goc: { lon, lat }, doCao, phang, khu?: [x0, y0, x1, y1], caoDoGoc?, vung? }. */
export async function taoDuAn(dataRoot, duAn, cauHinh) {
  if (!Number.isFinite(cauHinh?.goc?.lon) || !Number.isFinite(cauHinh.goc.lat)) throw new Error('dự án thiếu gốc toạ độ (goc.lon, goc.lat)');
  await writeJsonAtomic(path.join(thuMucKho(dataRoot, duAn), 'du-an.json'), cauHinh);
  return moDuAn(dataRoot, duAn);
}
export async function cacLop(da) {
  const ten = (await fs.readdir(path.join(da.dir, 'lop')).catch(e => { if (e.code === 'ENOENT') return []; throw e; })).filter(m => ID_RE.test(m)).sort();
  const co = await Promise.all(ten.map(m => coTep(path.join(da.dir, 'lop', m, 'lop.json')))); // thư mục dở dang của một lần nạp hỏng không phải là lớp
  return ten.filter((_, i) => co[i]);
}
export async function docLop(da, ma) { const l = await docNeuCo(path.join(da.lopDir(ma), 'lop.json')); if (!l) throw new Error(`dự án ${da.ma} không có lớp "${ma}"`); return l; }
const ghiLop = (da, l) => writeJsonAtomic(path.join(da.lopDir(l.ma), 'lop.json'), l);
export const docBan = (da, ma, n) => docNeuCo(path.join(da.lopDir(ma), 'ban', `${n}.json`));
const ghiLichSu = (da, muc) => fs.appendFile(path.join(da.dir, 'lich-su.jsonl'), JSON.stringify({ luc: new Date().toISOString(), ...muc }) + '\n');

async function giuKhoa(da, f) {
  const khoa = await acquireLock(da.dir);
  if (!khoa) throw new Error(`đang có việc khác chạy trên dự án ${da.ma}, thử lại sau`);
  try { return await f(); } finally { await khoa.release(); }
}

/** Các mục của lớp gắn liền với hình trong ô: mỗi bản giữ riêng, quay lại bản nào thì lấy lại đúng của bản đó. Tên, nhóm, phương án, công tắc tự động là của lớp. */
const THEO_BAN = ['mau', 'phan', 'bang', 'cot', 'cotTen', 'cotCaoDay', 'hoSo', 'loaiHinh', 'cachVe', 'nguon'];
const cuaBan = (l, b) => { const r = { ...l }; if (b?.lop) for (const k of THEO_BAN) if (b.lop[k] === undefined) delete r[k]; else r[k] = b.lop[k]; return r; };

const LOP_MAC_DINH = { nhom: null, mau: null, tuDong: { phuongAn: true, congBo: false }, phuongAn: null, thamSo: {}, moi: 0, dem: 0 };
/**
 * Tạo hoặc nạp lại một lớp. `cauHinh`: { ma, ten, nhom, mau, phan: [{ ma, trangThai, khi?, vatLieu: { ten, haiMat, doNham, doDuc } }], cotTen?: cột tên gọi,
 *   bang: { ten, cot, tu?, khoa?: { cot, dau } } (bảng ghi trong ô; `khoa`: khoá đối tượng = dau + giá trị cột đó), cot: [{ ten, kieu, … }] }.
 * `ds`: mảng hoặc iterator đối tượng (cột của Kho.ghi). Nạp lại thì các bản đã công bố còn nguyên, kho đang sửa bị thay; `nhatKy`: nhật ký sửa giữ lại.
 */
export function napLop(da, cauHinh, ds, { nhatKy = [] } = {}) {
  return giuKhoa(da, async () => {
    maHopLe(cauHinh.ma, 'lớp');
    for (const p of cauHinh.phan) maHopLe(p.ma, 'phần');
    const dir = da.lopDir(cauHinh.ma), cu = await docNeuCo(path.join(dir, 'lop.json')), tam = path.join(dir, 'kho.moi.db');
    await fs.mkdir(path.join(dir, 'ban'), { recursive: true });
    await fs.rm(tam, { force: true });
    const kho = new Kho(tam);
    let so;
    try { so = kho.ghi(ds); kho.chepNhatKy(nhatKy); if (!so) throw new Error(`lớp ${cauHinh.ma} không có đối tượng nào`); } catch (e) { kho.dong(); await fs.rm(cu ? tam : dir, { recursive: true, force: true }); throw e; }
    kho.dong();
    await renameWithRetry(tam, path.join(dir, 'kho.db'));
    await ghiLop(da, { ...LOP_MAC_DINH, ...(cu && { tuDong: cu.tuDong, phuongAn: cu.phuongAn, thamSo: cu.thamSo, moi: cu.moi, dem: cu.dem }), ...cauHinh });
    return { so };
  });
}

/**
 * Đặt các mục của lớp: tên, nhóm, màu, cách vẽ, phương án (mã | 'tu-dong'), tham số, công tắc tự động. Sai một mục thì không mục nào được ghi.
 * Tên, nhóm, `batSan` (lớp thêm: hiện sẵn khi mở trang công khai) và `ngam` (lớp thêm: thuộc nhóm Mạng ngầm) chỉ là nhãn: lớp đang dùng thì người xem thấy ngay, không qua bản nháp.
 * → { lop, can: 've-lai' (hình đổi) | 'xu-ly' (hình cũ, ô phải dựng lại) | null }
 */
export function datLop(da, ma, { ten, nhom, batSan, ngam, mau, cachVe, phuongAn, thamSo, tuDong }) {
  return giuKhoa(da, async () => {
    const l = await docLop(da, ma), cach = () => JSON.stringify([l.moHinh ? null : l.mau, l.phuongAn, l.tuDong.phuongAn, l.thamSo]), truoc = cach(), cachVeCu = JSON.stringify(l.cachVe), nhan = JSON.stringify([l.ten, l.nhom, l.batSan, l.ngam]);
    if (l.moHinh && (cachVe !== undefined || phuongAn || thamSo)) throw new Error('lớp mô hình chỉ có một cách hiển thị, không đổi được');
    if (ten !== undefined) { if (typeof ten !== 'string' || !ten.trim() || ten.length > 120) throw new Error('tên lớp phải có từ 1 đến 120 ký tự'); l.ten = ten.trim(); }
    if (nhom !== undefined) { if (nhom !== null && !ID_RE.test(nhom)) throw new Error(`nhóm không hợp lệ: ${nhom}`); l.nhom = nhom; }
    if (batSan !== undefined) l.batSan = batSan === true;
    if (ngam !== undefined) l.ngam = ngam === true;
    if (mau !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(mau)) throw new Error('màu phải có dạng #rrggbb'); l.mau = mau; }
    if (cachVe !== undefined) { if (!l.cachVe) throw new Error(`lớp ${ma} chỉ có hình sẵn, chưa đổi cách vẽ được`); l.cachVe = kiemCachVe(cachVe, l.cot.map(c => c.ten)); l.cot = danhDauCot(l.cot, l.cachVe, l.loaiHinh); l.phan = l.phan.map(p => ({ ...p, vatLieu: vatLieuCua(l.cachVe, l.loaiHinh) })); }
    if (phuongAn === 'tu-dong') l.tuDong.phuongAn = true;
    else if (phuongAn) {
      const pa = layPhuongAn(phuongAn), kho = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true });
      try { if (pa.xa === 'net' && !kho.cau('SELECT 1 FROM dt WHERE truc IS NOT NULL LIMIT 1').get()) throw new Error(`phương án "${pa.ten}" không dùng được cho lớp ${ma}: đối tượng không có đường tim`); } finally { kho.dong(); }
      l.phuongAn = pa.ma; l.tuDong.phuongAn = false;
    }
    if (thamSo) { l.thamSo = { ...l.thamSo, ...thamSo }; thamSoCua(l.thamSo); }
    for (const [k, v] of Object.entries(tuDong ?? {})) { if (!Object.hasOwn(l.tuDong, k) || typeof v !== 'boolean') throw new Error(`không có công tắc "${k}"`); l.tuDong[k] = v; }
    await ghiLop(da, l);
    if (l.moi && JSON.stringify([l.ten, l.nhom, l.batSan, l.ngam]) !== nhan) { const H = await docHienHanh(da); if (H?.lop[ma]) await doiConTro(da, H.lop, { viec: 'doi-ten', lop: { [ma]: H.lop[ma] }, ten: l.ten }); else await ghiNhap(da); }
    return { lop: l, can: JSON.stringify(l.cachVe) !== cachVeCu ? 've-lai' : cach() !== truoc ? 'xu-ly' : null };
  });
}

/** Vẽ lại mọi đối tượng của lớp từ hình gốc theo cách vẽ hiện hành (sau datLop). Thuộc tính, chỗ đã dời và nhật ký sửa giữ nguyên; phải xử lý lại lớp sau đó. */
export async function veLai(da, ma) {
  const l = await docLop(da, ma);
  if (!l.cachVe) throw new Error(`lớp ${ma} chỉ có hình sẵn, chưa đổi cách vẽ được`);
  const cu = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true }), nhatKy = cu.nhatKy();
  return napLop(da, l, (function* () {
    try { for (const d of cu.tatCa()) yield { ...d, ...veHinh(d.hinh, d.tt, l.cachVe, da.he, d.dich?.[2] ?? 0), phan: phanCua(l, d.tt) }; } finally { cu.dong(); } // đóng trước khi napLop đổi tên tệp
  })(), { nhatKy });
}

/**
 * Bỏ các cột minh hoạ (số tự sinh của bản dựng cũ, đánh dấu `minhHoa`) khỏi lớp và khỏi mọi đối tượng. Hình, chỗ đã dời, các sửa đổi khác và nhật ký giữ nguyên;
 * phải xử lý lại lớp sau đó. → tên các cột đã bỏ
 */
export async function boCotMinhHoa(da, ma) {
  const l = await docLop(da, ma), bo = l.cot.filter(c => c.minhHoa).map(c => c.ten);
  if (!bo.length) return bo;
  const cu = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true }), nhatKy = cu.nhatKy();
  await napLop(da, { ...l, cot: l.cot.filter(c => !c.minhHoa) }, (function* () {
    try { for (const d of cu.tatCa()) yield { ...d, tt: d.tt && Object.fromEntries(Object.entries(d.tt).filter(([k]) => !bo.includes(k))) }; } finally { cu.dong(); }
  })(), { nhatKy });
  return bo;
}

// ---------------- dựng ----------------
const LUONG = Math.max(1, Math.min(Number(process.env.KHO_LUONG) || 4, os.availableParallelism() - 1));
const IT_O = 24; // ít ô hơn thì dựng luôn trong một luồng

/** Mức nhìn xa của phần `p` → { net } | { anh } | null (phần không có đường tim, hoặc phương án không có mức nhìn xa). */
async function dungXa({ da, l, kho, dir, doi, p, cot, goc, pa, thamSo }) {
  const dirO = path.join(dir, 'o');
  if (pa.xa === 'net') {
    const h = [Infinity, Infinity, -Infinity, -Infinity, Infinity, -Infinity];
    for (const t of cacTruc(kho, p)) for (const day of t) for (const [x, y, z] of day) { if (x < h[0]) h[0] = x; if (y < h[1]) h[1] = y; if (x > h[2]) h[2] = x; if (y > h[3]) h[3] = y; if (z < h[4]) h[4] = z; if (z > h[5]) h[5] = z; }
    const T = da.he.dat((h[0] + h[2]) / 2, (h[1] + h[3]) / 2), buf = await glbDuongTim(cacTruc(kho, p), l.phan[p].mau ?? l.mau, { boNganM: thamSo.boNganM, doi: v => da.he.doi(v, T) });
    return buf && { net: { ...await ghiTheoBam(dirO, buf, 'glb'), hop: h, saiSo: saiSoXa(thamSo.doiNetM) } };
  }
  if (pa.xa !== 'anh') return null;
  const P = thamSo.anhPx, A = khungAnh(goc, cot, P), cao = caoAnh(cot), du = cot.co.reduce((m, v) => Math.max(m, v), 0) / 2;
  /** Tầng cuối vẽ thẳng từ kho; tầng trên ghép từ bản thu nhỏ của tầng dưới. → tấm thu nhỏ cho tầng trên nữa. */
  const ve = async i => {
    const { x, y, c, cuoi, cha } = A[i];
    if (cuoi) { const { nho, ...r } = await doi.chay({ viec: 'anh', phan: p, x, y, c, P, cao, du, thu: cha >= 0 ? 4 : 0 }); Object.assign(A[i], r); return nho; }
    const to = taoTam({ x, y, c, P }), con = A.flatMap((a, j) => (a.cha === i ? [j] : [])), lam = async j => { const n = await ve(j); if (n) dan(to, n); };
    // mỗi tấm chiếm 67 MB: vẽ hai ảnh một lúc, tấm ghép thì lần lượt
    const hang = [...con], chay = async () => { for (let j; (j = hang.shift()) !== undefined;) await lam(j); };
    await Promise.all(Array.from({ length: A[con[0]]?.cuoi ? 2 : 1 }, chay));
    Object.assign(A[i], await ghiAnh(dir, da.he, to, cao, l.phan[p].vatLieu.doDuc));
    return cha >= 0 ? thuNho(to, 4) : null;
  };
  await ve(0);
  return { anh: A.map(({ x, y, c, cha, saiSo, ten, bytes, br }) => ({ x, y, c, cha, saiSo, ten, bytes, br, cao })) };
}

/** Mục lục của một phần từ cây ô và mức nhìn xa của nó → các trường ghi vào bản. */
async function ketPhan({ da, dir, ten, nut, xa, pa, thamSo }) {
  const goc = cayTile({ nut, xa, he: da.he, cach: pa.chia, pxTach: thamSo.pxTach }), co = nut.filter(n => n.ten);
  const chung = { ma: ten, so: co.reduce((s, n) => s + n.so, 0), nut, xa };
  if (!goc) return { ...chung, mucLuc: null, tepMucLuc: [], soO: 0, bytes: 0, br: 0, oLonNhat: 0 };
  const m = await ghiMucLuc(path.join(dir, 'muc-luc'), goc), them = xa?.net ? [xa.net] : xa?.anh ?? [];
  return { ...chung, mucLuc: m.ten, tepMucLuc: m.tep, soO: co.length, bytes: [...co, ...them].reduce((s, n) => s + n.bytes, 0), br: [...co, ...them].reduce((s, n) => s + n.br, 0), oLonNhat: Math.max(...co.map(n => n.br)) };
}

/** Thông tin để tra cứu: số đối tượng, hộp bao kinh vĩ, loại hình, các cột có dữ liệu kèm giá trị (khi ít giá trị khác nhau). */
function traCuu(kho, l, he) {
  const dem = new Map(l.cot.map(c => [c.ten, { so: 0, gt: new Set() }])), h = [Infinity, Infinity, -Infinity, -Infinity];
  let so = 0;
  for (const r of kho.cau('SELECT tt, x0, y0, x1, y1 FROM dt WHERE tt IS NOT NULL').iterate()) {
    so++;
    if (r.x0 < h[0]) h[0] = r.x0; if (r.y0 < h[1]) h[1] = r.y0; if (r.x1 > h[2]) h[2] = r.x1; if (r.y1 > h[3]) h[3] = r.y1;
    for (const [k, v] of Object.entries(JSON.parse(r.tt))) { const c = dem.get(k); if (!c) continue; c.so++; if (c.gt.size <= 30) c.gt.add(v); }
  }
  if (!so) return { soDoiTuong: 0 };
  const hinh = kho.cau("SELECT DISTINCT CASE WHEN hinh IS NOT NULL THEN replace(json_extract(hinh, '$.type'), 'Multi', '') WHEN kieu='khoi' THEN 'Polygon' WHEN kieu='ong' THEN 'LineString' ELSE 'Point' END t FROM dt WHERE tt IS NOT NULL ORDER BY t").all().map(r => r.t);
  const cot = l.cot.filter(c => dem.get(c.ten).so).map(c => { const { gt } = dem.get(c.ten); return { ten: c.ten, kieu: c.kieu, ...(c.kieu === 'chu' && gt.size <= 30 && gt.size < so ? { giaTri: [...gt].sort() } : {}), ...(c.minhHoa ? { minhHoa: true } : {}) }; });
  return { soDoiTuong: so, hop: [...he.toLL(h[0], h[1]), ...he.toLL(h[2], h[3])].map(v => Math.round(v * 1e7) / 1e7), hinh, cot };
}
/** Hồ sơ của các đối tượng đã sửa so với lúc nhập, cho trang đọc hồ sơ dựng sẵn → tên tệp trong thay-doi/ | null. */
async function ghiThayDoi(kho, l, dir) {
  if (!l.cot.some(c => c.hoSo)) return null;
  const ra = {};
  for (const khoa of kho.daSua()) { const d = kho.lay(khoa); if (!d) ra[khoa] = null; else if (d.tt) ra[khoa] = hoSoDe(l, d); }
  return Object.keys(ra).length ? (await ghiTheoBam(path.join(dir, 'thay-doi'), Buffer.from(JSON.stringify(ra)), 'json')).ten : null;
}

async function luuBan(da, l, kho, ban) {
  const n = l.dem + 1, dir = da.lopDir(l.ma);
  const day = { ban: n, tu: l.moi || null, luc: new Date().toISOString(), ...ban, lop: Object.fromEntries(THEO_BAN.filter(k => l[k] !== undefined).map(k => [k, l[k]])), thayDoi: await ghiThayDoi(kho, l, dir) };
  await writeJsonAtomic(path.join(dir, 'ban', `${n}.json`), day);
  kho.ghiChu('cay', n); // từ đây cột `o` của kho khớp với cây trong ban/<n>.json
  await ghiLop(da, { ...l, moi: n, dem: n });
  await ghiNhap(da);
  return day;
}

/** Xử lý cả lớp: chọn phương án (hoặc dùng phương án người dùng đã chọn), dựng mọi ô, ra một bản nháp. → nội dung ban/<n>.json. */
export function xuLy(da, ma, { nguoi, luong = LUONG, log = () => {} } = {}) {
  return giuKhoa(da, async () => {
    const l = await docLop(da, ma);
    if (l.moHinh) return xuLyMoHinh(da, l, { nguoi, log });
    const dir = da.lopDir(ma), thamSo = thamSoCua(l.thamSo), t0 = Date.now(), buoc = s => log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${s}`);
    const kho = new Kho(path.join(dir, 'kho.db'));
    let doi = null;
    try {
      const cot = l.phan.map((_, p) => kho.docCot(p)), truoc = l.moi ? await docBan(da, ma, l.moi) : null;
      if (!cot.some(c => c.n)) throw new Error(`lớp ${ma} không có đối tượng nào để dựng`);
      const cham = await chonPhuongAn({ kho, lop: l, duAn: da.cauHinh, cot, thamSo, dangDung: truoc?.tuDong ? truoc.phuongAn : null });
      const pa = layPhuongAn(l.tuDong.phuongAn ? cham.chon : l.phuongAn ?? cham.chon);
      if (!cham.bang.some(b => b.ma === pa.ma)) throw new Error(`phương án "${pa.ten}" không dùng được cho lớp ${ma}: đối tượng không có đường tim`);
      buoc(`phương án: ${pa.ten}${l.tuDong.phuongAn ? '' : ' (chọn tay)'}. ${cham.lyDo}`);
      const cay = cot.map(c => chia(pa.chia, c, thamSo));
      kho.trongMotLuot(() => { kho.ghiChu('cay', null); cay.forEach(({ gan }, p) => kho.ganO(cot[p].id, gan)); });
      const viec = cay.flatMap(({ nut }, p) => nut.flatMap((n, o) => (n.so ? [[p, o]] : [])));
      doi = moDoi({ kho: path.join(dir, 'kho.db'), dir, lop: l, duAn: da.cauHinh }, viec.length > IT_O ? Math.min(luong, viec.length) : 1);
      await Promise.all(viec.map(async ([p, o]) => { const n = cay[p].nut[o], so = n.so; Object.assign(n, await doi.chay({ viec: 'o', phan: p, o })); if (n.so !== so) throw new Error(`ô ${o} có ${n.so} đối tượng, kho có ${so}`); }));
      buoc(`${viec.length} ô`);
      const phan = [];
      for (const [p, { nut }] of cay.entries()) {
        const xa = nut.length ? await dungXa({ da, l, kho, dir, doi, p, cot: cot[p], goc: nut[0], pa, thamSo }) : null;
        phan.push(await ketPhan({ da, dir, ten: l.phan[p].ma, nut, xa, pa, thamSo }));
      }
      buoc('mức nhìn xa và mục lục');
      return await luuBan(da, l, kho, { viec: 'xu-ly', nguoi, phuongAn: pa.ma, tuDong: l.tuDong.phuongAn, thamSo, cham, phan, tra: traCuu(kho, l, da.he) });
    } finally { await doi?.dong(); kho.dong(); }
  });
}

/**
 * Sửa một hay nhiều đối tượng: chỉ dựng lại ô chứa chúng, ra một bản nháp mới. `ds`: [{ khoa, thuocTinh?: { cột: giá trị | null }, dich?: [x, y, cao], xoa?: true }].
 * Kèm `cu` { cột: giá trị người sửa đang nhìn thấy }, `dichCu` thì kiểm trước khi ghi: người khác vừa đổi thì từ chối để xem lại.
 * Một mục sai thì không mục nào được ghi. → { ban, soO: số ô dựng lại, nhac: [lời nhắc] }
 * Lớp mô hình: thêm `dat` { ll, huong, tiLe, lat, kieuCao, soCao } (chỗ đặt, xem tinhDat), `datCu` để kiểm, `banSaoCua`: khoá của vật đem nhân bản. → kèm khoa: [khoá của từng mục]
 */
export function sua(da, ma, ds, { nguoi } = {}) {
  return giuKhoa(da, async () => {
    const l = await docLop(da, ma);
    if (l.moHinh) return suaMoHinh(da, l, ds, { nguoi });
    const dir = da.lopDir(ma), tep = path.join(dir, 'kho.db'), kho = new Kho(tep);
    let doi = null;
    try {
      const truoc = l.moi ? await docBan(da, ma, l.moi) : null;
      if (!truoc || kho.ghiChu('cay') !== l.moi) throw new Error(`lớp ${ma} cần được xử lý lại trước khi sửa từng đối tượng`);
      const pa = layPhuongAn(truoc.phuongAn), { thamSo } = truoc, phan = truoc.phan.map(p => ({ ...p, nut: p.nut.map(n => ({ ...n })) }));
      const canO = new Set(), doiXa = new Set(), nhac = [];
      let daXoa = 0;
      const cham = (d, hinh) => { if (d.phan < 0) return; canO.add(`${d.phan}:${d.o}`); if (hinh && (d.truc || pa.xa === 'anh')) doiXa.add(d.phan); };
      kho.trongMotLuot(() => {
        kho.ghiChu('cay', null);
        for (const { khoa, xoa, cu, dichCu, ...s } of ds) {
          const d = kho.lay(khoa);
          if (!d) throw new Error(`lớp ${ma} không có đối tượng ${khoa}`);
          const lech = Object.entries(cu ?? {}).filter(([k, v]) => (d.tt?.[k] ?? null) !== (v ?? null)).map(([k, v]) => `${k}: ${v ?? 'trống'} → ${d.tt?.[k] ?? 'trống'}`);
          if (dichCu !== undefined && JSON.stringify(d.dich ?? null) !== JSON.stringify(dichCu)) lech.push('đã dời chỗ');
          if (lech.length) throw new Error(`${khoa} vừa được người khác đổi (${lech.join('; ')}). Xem lại rồi lưu lần nữa`);
          if (xoa) { kho.xoa(khoa, { nguoi }); if (d.tt) daXoa++; cham(d, true); if (d.phan >= 0) phan[d.phan].nut[d.o].so--; continue; }
          const { moi, doiHinh, nhac: n } = apSua(l, d, s, da.he), sang = moi.phan !== d.phan;
          nhac.push(...n);
          if (moi.phan >= 0) {
            const { nut } = phan[moi.phan];
            moi.o = nutCho(nut, pa.chia, { x: moi.x, y: moi.y, cu: sang ? -1 : d.o }, thamSo);
            if (sang || moi.o !== d.o) { phan[d.phan].nut[d.o].so--; nut[moi.o].so++; }
          }
          kho.thay(khoa, moi, { nguoi });
          cham(d, doiHinh || sang); cham(moi, doiHinh || sang);
        }
      });
      doi = moDoi({ kho: tep, dir, lop: l, duAn: da.cauHinh }, 1);
      for (const k of canO) { const [p, o] = k.split(':').map(Number); Object.assign(phan[p].nut[o], await doi.chay({ viec: 'o', phan: p, o })); }
      for (const p of new Set([...canO].map(k => Number(k.split(':')[0])))) {
        const cu = phan[p];
        let { xa } = cu, anhCu = cu.anhCu ?? 0;
        if (doiXa.has(p)) {
          if (pa.xa === 'net') xa = await dungXa({ da, l, kho, dir, doi, p, pa, thamSo });
          else if (xa?.anh) anhCu += ds.length; // vẽ lại ảnh cả lớp tốn hơn nhiều so với sửa một ô: để dành cho lần xử lý sau
        }
        phan[p] = { ...await ketPhan({ da, dir, ten: cu.ma, nut: cu.nut, xa, pa, thamSo }), ...(anhCu ? { anhCu } : {}) };
        if (anhCu > cu.nut.length) nhac.push(`ảnh nhìn từ xa của ${cu.ma} đã cũ ${anhCu} lần sửa, nên xử lý lại lớp`);
      }
      const ban = await luuBan(da, l, kho, { viec: 'sua', nguoi, sua: ds.map(d => d.khoa).slice(0, 100), phuongAn: truoc.phuongAn, tuDong: truoc.tuDong, thamSo, cham: truoc.cham, phan, tra: { ...truoc.tra, soDoiTuong: truoc.tra.soDoiTuong - daXoa }, traCu: true });
      return { ban, soO: canO.size, nhac };
    } finally { await doi?.dong(); kho.dong(); }
  });
}

// ---------------- lớp mô hình 3D ----------------
/** Bản nháp của lớp mô hình: chỉ mục lục phải ghi lại, tệp hình dùng chung. Mô hình không vật nào dùng nữa thì bỏ khỏi kho. */
async function banMoHinh(da, l, kho, them) {
  const ds = kho.cau('SELECT khoa, dang FROM dt WHERE phan=0 ORDER BY id').all().map(r => ({ khoa: r.khoa, ...docDat(r) })), co = new Set(ds.map(d => d.mh));
  const kieu = Object.fromEntries(Object.entries(kho.ghiChu('mo-hinh') ?? {}).filter(([m]) => co.has(m))), tep = [...new Map(Object.values(kieu).flatMap(k => k.muc.map(x => [x.ten, x]))).values()], tong = k => tep.reduce((s, x) => s + x[k], 0);
  kho.ghiChu('mo-hinh', kieu);
  const { goc, hop } = ds.length ? cayMoHinh(ds, kieu, da.he) : { goc: null, hop: null }, m = goc && await ghiMucLuc(path.join(da.lopDir(l.ma), 'muc-luc'), goc);
  const phan = [{ ma: l.phan[0].ma, so: ds.length, nut: [], xa: null, moHinh: kieu, hop, mucLuc: m?.ten ?? null, tepMucLuc: m?.tep ?? [], soO: tep.length, bytes: tong('bytes'), br: tong('br'), oLonNhat: Math.max(0, ...tep.map(x => x.br)) }];
  return luuBan(da, l, kho, { ...them, phuongAn: 'mo-hinh', tuDong: true, thamSo: {}, cham: null, phan, tra: traCuu(kho, l, da.he) });
}
/** Xử lý lại: vật đặt theo mặt đất thì hỏi lại mặt đất (bản dựng nền có thể vừa đổi). */
async function xuLyMoHinh(da, l, { nguoi, log }) {
  const kho = new Kho(path.join(da.lopDir(l.ma), 'kho.db'));
  try {
    const kieu = kho.ghiChu('mo-hinh') ?? {}; let doi = 0;
    kho.trongMotLuot(() => { kho.ghiChu('cay', null); for (const d of [...kho.tatCa()]) { const cu = docDat(d), dat = tinhDat(cu, {}, da.he); if (dat.vt[2] !== cu.vt[2]) { kho.ghiLai(d.khoa, dongVat(d.khoa, d.tt, dat, kieu[dat.mh], da.he)); doi++; } } });
    log(`${kho.so()} vật, ${Object.keys(kieu).length} mô hình${doi ? `, ${doi} vật đứng lại theo mặt đất mới` : ''}`);
    return await banMoHinh(da, l, kho, { viec: 'xu-ly', nguoi });
  } finally { kho.dong(); }
}
async function suaMoHinh(da, l, ds, { nguoi }) {
  const kho = new Kho(path.join(da.lopDir(l.ma), 'kho.db')), khoaRa = [];
  try {
    if (!l.moi || kho.ghiChu('cay') !== l.moi) throw new Error(`lớp ${l.ma} cần được xử lý lại trước khi sửa từng đối tượng`);
    const kieu = kho.ghiChu('mo-hinh') ?? {}, coRoi = k => !!kho.cau('SELECT 1 FROM dt WHERE khoa=?').get(k), moTa = d => (kieu[d.mh] ?? (() => { throw new Error(`kho thiếu mô hình ${d.mh}`); })());
    kho.trongMotLuot(() => {
      kho.ghiChu('cay', null);
      for (const { khoa, banSaoCua, xoa, cu, datCu, dat, dich, thuocTinh = {} } of ds) {
        const goc = kho.lay(banSaoCua ?? khoa);
        if (!goc) throw new Error(`lớp ${l.ma} không có đối tượng ${banSaoCua ?? khoa}`);
        const datDang = docDat(goc), lech = Object.entries(cu ?? {}).filter(([k, v]) => (goc.tt[k] ?? null) !== (v ?? null)).map(([k, v]) => `${k}: ${v ?? 'trống'} → ${goc.tt[k] ?? 'trống'}`);
        if (Object.entries(datCu ?? {}).some(([k, v]) => JSON.stringify(datDang[k]) !== JSON.stringify(v))) lech.push('đã đổi chỗ đặt');
        if (lech.length) throw new Error(`${khoa} vừa được người khác đổi (${lech.join('; ')}). Xem lại rồi lưu lần nữa`);
        if (xoa) { kho.xoa(khoa, { nguoi }); khoaRa.push(khoa); continue; }
        const tt = { ...goc.tt }, moi = dat || dich ? tinhDat(datDang, dat ?? {}, da.he, dich) : datDang;
        for (const [ten, tho] of Object.entries(thuocTinh)) { const [, v] = kiemGiaTri(l, ten, tho); if (v === null) delete tt[ten]; else tt[ten] = v; }
        if (banSaoCua) {
          const k = khoaMoi(banSaoCua, coRoi);
          if (!thuocTinh.ten) tt.ten = tenBanSao(tt.ten, k);
          kho.them(dongVat(k, tt, moi, moTa(moi), da.he), { nguoi }); khoaRa.push(k);
        } else { kho.thay(khoa, dongVat(khoa, tt, moi, moTa(moi), da.he), { nguoi }); khoaRa.push(khoa); }
      }
    });
    return { ban: await banMoHinh(da, l, kho, { viec: 'sua', nguoi, sua: khoaRa.slice(0, 100) }), soO: 0, nhac: [], khoa: khoaRa };
  } finally { kho.dong(); }
}
/**
 * Thêm một vật dùng mô hình `kieu` (mô tả; tệp hình đã nằm trong o/ của lớp), hoặc thay mô hình của vật `vat.thay` mà giữ nguyên chỗ đặt. Lớp chưa có thì tạo: `lop` = { ma, ten, mau?, ngam?, tuDong? }.
 * `vat`: { ten, khoa?, thay?, dat }. → { ban, khoa }
 */
export function themMoHinh(da, lop, { kieu, vat }, { nguoi } = {}) {
  return giuKhoa(da, async () => {
    const dir = da.lopDir(lop.ma), tep = path.join(dir, 'kho.db'), cu = await docNeuCo(path.join(dir, 'lop.json')), l = cu ?? { ...LOP_MAC_DINH, ...cauHinhMoHinh(lop), ...(lop.ngam ? { ngam: true } : {}), tuDong: { ...LOP_MAC_DINH.tuDong, ...lop.tuDong } };
    if (!l.moHinh) throw new Error(`lớp "${l.ten}" chứa dữ liệu từ tệp bản đồ, không thêm mô hình vào được`);
    if (vat.dat || !vat.thay) tinhDat(null, vat.dat, da.he); // sai thì báo trước khi đụng tới đĩa
    await fs.mkdir(path.join(dir, 'ban'), { recursive: true });
    if (!cu) await fs.rm(tep, { force: true });
    const mh = createHash('sha256').update(kieu.muc.map(m => m.ten).join()).digest('hex').slice(0, 12), kho = new Kho(tep);
    let khoa = vat.thay ?? null;
    try {
      const coRoi = k => !!kho.cau('SELECT 1 FROM dt WHERE khoa=?').get(k), ten = String(vat.ten ?? '').trim();
      kho.trongMotLuot(() => {
        kho.ghiChu('cay', null);
        kho.ghiChu('mo-hinh', { ...kho.ghiChu('mo-hinh'), [mh]: kieu });
        if (khoa) { const d = kho.lay(khoa); if (!d) throw new Error(`lớp ${l.ma} không có đối tượng ${khoa}`); kho.thay(khoa, dongVat(khoa, d.tt, { ...tinhDat(docDat(d), vat.dat, da.he), mh }, kieu, da.he), { nguoi }); return; }
        if (!ten || ten.length > 200) throw new Error('tên mô hình phải có từ 1 đến 200 ký tự');
        khoa = khoaMoi(vat.khoa ?? 'mo-hinh', coRoi);
        kho.them(dongVat(khoa, { ten }, { mh, ...tinhDat(null, vat.dat, da.he) }, kieu, da.he), { nguoi });
      });
      if (!cu) await ghiLop(da, l);
      return { ban: await banMoHinh(da, l, kho, { viec: vat.thay ? 'sua' : 'them', nguoi, sua: [khoa] }), khoa };
    } finally { kho.dong(); }
  });
}

// ---------------- công bố ----------------
const GOI_MOT_TEP = 256 * 1024; // lớp một tệp nhẹ hơn mức này: gói mục lục và ô thành một lượt tải
const GOI_MO_HINH = 1024 * 1024;

/** Mọi thứ trang web cần để mở các lớp ở đúng bản `lop` ({ mã: số bản }): mục lục, gói tải một lượt, danh mục lớp, hồ sơ đã sửa. */
async function ghep(da, lop) {
  const tile = {}, layers = {}, goi = {}, thayDoi = {}, danhMuc = [], them = [], chungXa = [], phan = [];
  /** Mức xa của mọi mô hình trong phần: vài KB mỗi cái, gói chung; nhiều quá thì để tải dần. */
  const mucXa = p => { const x = [...new Map(Object.values(p.moHinh).map(k => [k.muc[0].ten, k.muc[0].br])).entries()]; return x.reduce((s, [, b]) => s + b, 0) <= GOI_MO_HINH ? x.map(([t]) => t) : []; };
  const lay = async f => [f, await fs.readFile(path.join(da.dir, f))], dirGoi = path.join(da.dir, 'goi');
  for (const [ma, n] of Object.entries(lop)) {
    const b = await docBan(da, ma, n), l = cuaBan(await docLop(da, ma), b), goc = `lop/${ma}`;
    if (!b) throw new Error(`lớp ${ma} không có bản ${n}`);
    const oGocNgay = p => (!p.xa || layPhuongAn(b.phuongAn).chia === 'to-truoc') && p.nut[0].br <= GOI_MOT_TEP; // lưới có mức nhìn xa: ô thật để lại gần mới tải
    for (const p of b.phan) {
      phan.push(p.ma);
      if (!p.mucLuc) continue;
      tile[p.ma] = `${goc}/muc-luc/${p.mucLuc}`;
      const h = p.hop ?? hopCay(p.nut);
      layers[p.ma] = { files: p.soO, bytes: p.bytes, box: { min: [h[0], h[4], -h[3]], max: [h[2], h[5], -h[1]] } }; // hệ cảnh như meta.json của bộ dựng cũ
      // các tệp cần cho cái nhìn đầu tiên: mục lục, mức nhìn xa, ô gốc
      const dau = p.moHinh ? mucXa(p) : [p.xa?.net?.ten ?? p.xa?.anh?.[0].ten, oGocNgay(p) ? p.nut[0].ten : null].filter(Boolean);
      if (!dau.length) continue;
      const tep = await Promise.all([tile[p.ma], ...dau.map(t => `${goc}/o/${t}`)].map(lay));
      if (p.xa?.net && l.nhom === 'ngam') chungXa.push([p.ma, tep]); else goi[p.ma] = `goi/${(await ghiTheoBam(dirGoi, dongGoi(tep), 'tiles')).ten}`;
    }
    if (b.thayDoi) thayDoi[ma] = `${goc}/thay-doi/${b.thayDoi}`;
    const { soDoiTuong, hop, hinh, cot } = b.tra;
    danhMuc.push({ ma, ten: l.ten, nhom: l.nhom ?? undefined, mau: l.mau ?? undefined, tile: l.phan.filter(p => tile[p.ma]).map(p => ({ ma: p.ma, trangThai: p.trangThai ?? 'da-lam' })), soDoiTuong, ...(soDoiTuong ? { hop, hinh, cot } : {}), ...(l.bang.khoa ? { khoaO: l.bang.khoa } : {}), ...(l.cotTen ? { cotTen: l.cotTen } : {}), ...(l.hoSo ? { hoSo: l.hoSo } : {}), ...(l.moHinh ? { moHinh: true } : {}) });
    if (l.nhom === 'them') { const { nhom, hop, hinh, cot, ...gon } = danhMuc.at(-1); them.push({ ...gon, batSan: l.batSan !== false, ...(l.ngam ? { ngam: true } : {}) }); } // trang công khai liệt kê lớp thêm ngay từ meta.json, không phải tải danh mục
  }
  if (chungXa.length) { // nét nhìn xa của các mạng ngầm chỉ vài KB và hay bật cùng nhau: bật bao nhiêu mạng cũng một lượt tải
    const f = `goi/${(await ghiTheoBam(dirGoi, dongGoi(chungXa.flatMap(([, t]) => t)), 'tiles')).ten}`;
    for (const [m] of chungXa) goi[m] = f;
  }
  const dm = await ghiTheoBam(path.join(da.dir, 'danh-muc'), Buffer.from(JSON.stringify({ lop: danhMuc })), 'json');
  const h = Object.keys(layers).length ? Object.values(layers).reduce((s, { box: { min, max } }) => [Math.min(s[0], min[0]), Math.min(s[1], -max[2]), Math.max(s[2], max[0]), Math.max(s[3], -min[2])], [Infinity, Infinity, -Infinity, -Infinity]) : [-500, -500, 500, 500];
  const [tay, nam] = da.he.toLL(h[0], h[1]), [dong, bac] = da.he.toLL(h[2], h[3]);
  return { lop, phan, tile, layers, goi, them, danhMuc: `danh-muc/${dm.ten}`, thayDoi, vung: { tay, nam, dong, bac }, chieu: { kx: da.he.kx, ky: da.he.ky } };
}
/** Số đối tượng tra được của một bản; lớp chỉ có hình thì đếm hình. */
export const soTra = b => b.tra.soDoiTuong || b.phan.reduce((s, p) => s + p.so, 0);
export const docHienHanh = da => docNeuCo(path.join(da.dir, 'hien-hanh.json'));
/** Con trỏ xem thử: như thể mọi bản nháp đã được công bố. Máy chủ chạy với TWIN_NHAP=1 dùng tệp này. */
async function ghiNhap(da) {
  const lop = {};
  for (const ma of await cacLop(da)) { const { moi } = await docLop(da, ma); if (moi) lop[ma] = moi; }
  await writeJsonAtomic(path.join(da.dir, 'nhap.json'), { so: (await docHienHanh(da))?.so ?? 0, nhap: true, ...await ghep(da, lop) });
}
async function doiConTro(da, lop, muc) {
  const cu = await docHienHanh(da), so = (cu?.so ?? 0) + 1;
  await writeJsonAtomic(path.join(da.dir, 'hien-hanh.json'), { so, luc: new Date().toISOString(), ...await ghep(da, lop) });
  await ghiLichSu(da, { ...muc, so });
  await ghiNhap(da);
  return so;
}
/** Bản đọc cho tra cứu công khai: chụp kho, lập chỉ mục các cột có thể lọc khi lớp đông. */
async function chupBan(da, l, kho) {
  const dir = path.join(da.lopDir(l.ma), 'ban'), f = path.join(dir, `${l.moi}.db`);
  if (await coTep(f)) return;
  const tam = path.join(dir, `${l.moi}.moi.db`), ban = await docBan(da, l.ma, l.moi);
  kho.chup(tam);
  if (ban.traCu) { delete ban.traCu; ban.tra = traCuu(kho, l, da.he); }
  const chup = new Kho(tam);
  try { if (ban.tra.soDoiTuong > LOC_NHANH) for (const c of ban.tra.cot) if (c.giaTri) chup.db.exec(`CREATE INDEX IF NOT EXISTS "loc_${c.ten.replaceAll('"', '')}" ON dt(json_extract(tt, '$."${c.ten.replaceAll('"', '').replaceAll("'", '')}"'))`); } finally { chup.dong(); }
  await writeJsonAtomic(path.join(dir, `${l.moi}.json`), ban);
  await renameWithRetry(tam, f);
}

/** Công bố bản nháp của các lớp `cacMa` (bỏ trống: mọi lớp có bản nháp). Hỏng giữa chừng thì con trỏ vẫn ở bản cũ, gọi lại là làm tiếp. → { so, lop: [mã đã đổi] } */
export function congBo(da, cacMa, { nguoi, lyDo } = {}) {
  return giuKhoa(da, async () => {
    const H = await docHienHanh(da), lop = { ...H?.lop }, doi = [];
    for (const ma of cacMa?.length ? cacMa : await cacLop(da)) {
      const l = await docLop(da, ma);
      if (!l.moi) { if (cacMa?.length) throw new Error(`lớp ${ma} chưa được xử lý`); continue; }
      if (lop[ma] === l.moi) continue;
      const kho = new Kho(path.join(da.lopDir(ma), 'kho.db'));
      try { if (kho.ghiChu('cay') !== l.moi) throw new Error(`lớp ${ma} có dữ liệu mới chưa xử lý`); await chupBan(da, l, kho); } finally { kho.dong(); }
      lop[ma] = l.moi;
      doi.push(ma);
    }
    if (!doi.length) return { so: H?.so ?? 0, lop: [] };
    return { so: await doiConTro(da, lop, { viec: 'cong-bo', lop: Object.fromEntries(doi.map(m => [m, lop[m]])), nguoi, lyDo }), lop: doi };
  });
}

/** Đưa lớp về bản `n` đã công bố, kể cả kho đang sửa: lần sửa sau bắt đầu từ đúng bản đó. Bản nháp chưa công bố bị bỏ khi `boNhap`. */
export function quayLai(da, ma, n, { nguoi, lyDo, boNhap = false } = {}) {
  return giuKhoa(da, async () => {
    const H = await docHienHanh(da), l = await docLop(da, ma), dir = da.lopDir(ma), db = path.join(dir, 'ban', `${n}.db`);
    const b = await docBan(da, ma, n);
    if (!b || !await coTep(db)) throw new Error(`lớp ${ma} không có bản ${n} đã công bố`);
    if (l.moi !== H?.lop[ma] && l.moi !== n && !boNhap) throw new Error(`lớp ${ma} có bản nháp ${l.moi} chưa công bố; quay lại sẽ bỏ nó (thêm --bo-nhap)`);
    const tam = path.join(dir, 'kho.moi.db'), dang = new Kho(path.join(dir, 'kho.db'), { chiDoc: true });
    let nhatKy;
    try { nhatKy = dang.nhatKy(); } finally { dang.dong(); }
    await fs.copyFile(db, tam);
    const lui = new Kho(tam);
    try { // dữ liệu về bản cũ, còn ai đã sửa gì thì vẫn tra được: các lần sửa sau bản đó được đánh dấu là đã bỏ
      const dau = s => `${s.luc}|${s.khoa}|${s.sau}`, cuaBanCu = new Map(lui.nhatKy().filter(s => !s.bo).map(s => [dau(s), s])), het = new Map([...cuaBanCu, ...nhatKy.map(s => [dau(s), s])]);
      lui.chepNhatKy([...het.values()].sort((x, y) => (x.luc < y.luc ? -1 : x.luc > y.luc ? 1 : 0)).map(s => ({ ...s, bo: cuaBanCu.has(dau(s)) ? 0 : 1 })));
    } finally { lui.dong(); }
    await renameWithRetry(tam, path.join(dir, 'kho.db'));
    await ghiLop(da, { ...cuaBan(l, b), moi: n });
    return { so: await doiConTro(da, { ...H.lop, [ma]: n }, { viec: 'quay-lai', lop: { [ma]: n }, tu: H.lop[ma], nguoi, lyDo }) };
  });
}

/** Gỡ lớp khỏi trang; `xoa`: chuyển luôn thư mục lớp vào da-xoa/ (không xoá hẳn, lấy lại được bằng tay). */
export function goLop(da, ma, { nguoi, lyDo, xoa = false } = {}) {
  return giuKhoa(da, async () => {
    const H = await docHienHanh(da);
    await docLop(da, ma);
    if (xoa) { await fs.mkdir(path.join(da.dir, 'da-xoa'), { recursive: true }); await renameWithRetry(da.lopDir(ma), path.join(da.dir, 'da-xoa', `${ma}-${Date.now()}`)); }
    if (!H?.lop[ma]) { if (xoa) { await ghiNhap(da); await ghiLichSu(da, { viec: 'xoa', lop: { [ma]: null }, nguoi, lyDo }); } return { so: H?.so ?? 0 }; }
    const { [ma]: tu, ...lop } = H.lop;
    return { so: await doiConTro(da, lop, { viec: xoa ? 'xoa' : 'go', lop: { [ma]: null }, tu, nguoi, lyDo }) };
  });
}

const O_TOI_DA = 1024 * 1024, MO_HINH_TOI_DA = 8 * 1024 * 1024; // byte gửi đi của một ô, của mức gần một mô hình
/** Lý do phải chờ người xem lại thay vì tự công bố bản nháp của lớp; rỗng: cứ công bố. Lớp chưa công bố lần nào thì chỉ kiểm dung lượng và độ thấy. */
export async function phanhCongBo(da, ma) {
  const l = await docLop(da, ma), moi = await docBan(da, ma, l.moi), so = (await docHienHanh(da))?.lop[ma], cu = so && await docBan(da, ma, so), dem = b => b.phan.reduce((s, p) => s + p.so, 0), y = [];
  if (cu && dem(moi) < 0.9 * dem(cu)) y.push(`mất ${dem(cu) - dem(moi)} trên ${dem(cu)} đối tượng`);
  if (cu && cu.phuongAn !== moi.phuongAn) y.push(`đổi phương án từ ${layPhuongAn(cu.phuongAn).ten} sang ${layPhuongAn(moi.phuongAn).ten}`);
  const nang = Math.max(0, ...moi.phan.map(p => p.oLonNhat));
  if (nang > (l.moHinh ? MO_HINH_TOI_DA : O_TOI_DA)) y.push(`có ${l.moHinh ? 'mô hình' : 'ô'} nặng ${(nang / 1048576).toFixed(1).replace('.', ',')} MB, trần ${l.moHinh ? 8 : 1} MB`);
  if (moi.viec === 'xu-ly' && moi.cham?.canhBao) y.push('không phương án nào hiện đủ rõ ở cả ba tầm nhìn');
  return y;
}
/** Sau khi có bản nháp: lớp bật "tự công bố" và không vướng phanh thì công bố luôn. → { so } đã công bố | { cho: [lý do] } | null (lớp không bật) */
export async function tuCongBo(da, ma, { nguoi } = {}) {
  if (!(await docLop(da, ma)).tuDong.congBo) return null;
  const y = await phanhCongBo(da, ma);
  return y.length ? { cho: y } : { so: (await congBo(da, [ma], { nguoi, lyDo: 'tự công bố' })).so };
}

/** Xoá một tệp; đang bị tiến trình khác mở (Windows) thì để lần dọn sau. */
const boTep = f => fs.rm(f, { force: true }).then(() => true, e => { if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) return false; throw e; });
/** Dọn: mỗi lớp giữ bản đang dùng, bản đang sửa và `giu` bản công bố mới nhất; tệp không bản nào còn trỏ tới thì xoá. → { ban, tep, bytes } đã xoá */
export function don(da, { giu = 5, homNay = Date.now() } = {}) {
  return giuKhoa(da, async () => {
    const H = await docHienHanh(da), N = await docNeuCo(path.join(da.dir, 'nhap.json')), xoa = { ban: 0, tep: 0, bytes: 0 };
    const quet = async (dir, giuTep) => { // giuTep: Set '<2 ký tự>/<mã băm>.<đuôi>'
      for (const d of await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])) {
        if (!d.isFile()) continue;
        const f = path.join(d.parentPath, d.name), st = await fs.stat(f);
        if (giuTep.has(path.relative(dir, f).replaceAll('\\', '/').replace(/\.br$/, '')) || homNay - st.mtimeMs < 36e5) continue; // tệp vừa ghi: có thể đang thuộc một việc khác
        if (await boTep(f)) { xoa.tep++; xoa.bytes += st.size; }
      }
    };
    for (const ma of await cacLop(da)) {
      const l = await docLop(da, ma), dir = da.lopDir(ma), dirBan = path.join(dir, 'ban'), ten = await fs.readdir(dirBan);
      const cong = ten.flatMap(f => (/^\d+\.db$/.test(f) ? [parseInt(f, 10)] : [])).sort((a, b) => b - a), giuBan = new Set([H?.lop[ma], l.moi, ...cong.slice(0, giu)].filter(Boolean));
      for (const f of ten) if (!giuBan.has(parseInt(f, 10))) { const p = path.join(dirBan, f), { size } = await fs.stat(p); if (await boTep(p)) { xoa.bytes += size; if (f.endsWith('.json')) xoa.ban++; } }
      const o = new Set(), mucLuc = new Set(), thayDoi = new Set();
      for (const n of giuBan) {
        const b = await docBan(da, ma, n);
        for (const p of b?.phan ?? []) { p.nut.forEach(x => o.add(x.ten)); for (const k of Object.values(p.moHinh ?? {})) k.muc.forEach(x => o.add(x.ten)); if (p.xa?.net) o.add(p.xa.net.ten); for (const a of p.xa?.anh ?? []) o.add(a.ten); p.tepMucLuc.forEach(t => mucLuc.add(t)); }
        if (b?.thayDoi) thayDoi.add(b.thayDoi);
      }
      await quet(path.join(dir, 'o'), o); await quet(path.join(dir, 'muc-luc'), mucLuc); await quet(path.join(dir, 'thay-doi'), thayDoi);
    }
    const boDau = f => f.split('/').slice(1).join('/');
    await quet(path.join(da.dir, 'goi'), new Set([H, N].flatMap(x => Object.values(x?.goi ?? {}).map(boDau))));
    await quet(path.join(da.dir, 'danh-muc'), new Set([H, N].flatMap(x => (x?.danhMuc ? [boDau(x.danhMuc)] : []))));
    const thung = path.join(da.dir, 'da-xoa'); // lớp đã xoá: để 30 ngày rồi mới xoá hẳn
    for (const d of await fs.readdir(thung).catch(() => [])) if (homNay - Number(/-(\d{13})$/.exec(d)?.[1] ?? homNay) > 30 * 864e5) { await fs.rm(path.join(thung, d), { recursive: true, force: true }); xoa.tep++; }
    if (xoa.tep || xoa.ban) await ghiLichSu(da, { viec: 'don', ...xoa });
    return xoa;
  });
}

/** Tình trạng từng lớp, cho dòng lệnh và trang quản lý. */
export async function tinhTrang(da, cacMa = null) {
  const H = await docHienHanh(da), ra = [];
  for (const ma of cacMa ?? await cacLop(da)) {
    const l = await docLop(da, ma), b = l.moi ? await docBan(da, ma, l.moi) : null, kho = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true });
    let cay; try { cay = kho.ghiChu('cay'); } finally { kho.dong(); }
    ra.push({ ma, ten: l.ten, nhom: l.nhom, mau: l.mau, loaiHinh: l.loaiHinh ?? null, ...(l.moHinh ? { moHinh: true } : {}), ...(l.ngam ? { ngam: true } : {}), canXuLy: !l.moi || cay !== l.moi, dangDung: H?.lop[ma] ?? null, moi: l.moi || null, nhap: !!l.moi && H?.lop[ma] !== l.moi, phuongAn: b?.phuongAn ?? null, tuDong: l.tuDong, soDoiTuong: b ? soTra(b) : 0, soO: b?.phan.reduce((s, p) => s + p.soO, 0) ?? 0, br: b?.phan.reduce((s, p) => s + p.br, 0) ?? 0, cham: b?.cham ?? null, luc: b?.luc ?? null });
  }
  return { so: H?.so ?? 0, lop: ra };
}
