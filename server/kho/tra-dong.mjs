// Đọc kho đang sửa cho trang quản lý: bảng dữ liệu, các bản của lớp, nhật ký sửa, ranh lô làm nền bản đồ ô. Chỉ đọc.
import fs from 'node:fs/promises';
import path from 'node:path';
import { Kho } from './csdl.mjs';
import { hinhDoiTuong } from './phuc-vu.mjs';
import { docBan, docHienHanh, docLop, soTra } from './lop.mjs';
import { docDat } from './lop-mo-hinh.mjs';

export const khongDau = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Ký tự → chữ thường không dấu; 0: dấu thanh đứng rời, bỏ qua. Tìm trên một triệu dòng thì tra bảng nhanh hơn chuẩn hoá từng chuỗi cả chục lần.
const GOC = Uint16Array.from({ length: 65536 }, (_, c) => (c >= 0x300 && c <= 0x36f ? 0 : c >= 0xd800 && c <= 0xdfff ? c : khongDau(String.fromCharCode(c)).charCodeAt(0) || c));
/** `s` có chứa `q` không, không phân biệt dấu và hoa thường. `q` đã qua khongDau. */
export function coChu(s, q) {
  const n = s.length, m = q.length, q0 = q.charCodeAt(0);
  for (let i = 0; i < n; i++) {
    if (GOC[s.charCodeAt(i)] !== q0) continue;
    let j = 1, k = i + 1;
    for (; j < m && k < n; k++) { const c = GOC[s.charCodeAt(k)]; if (c === 0) continue; if (c !== q.charCodeAt(j)) break; j++; }
    if (j === m) return true;
  }
  return false;
}
const cotJson = ten => `json_extract(tt, '$."${ten.replace(/["']/g, '')}"')`;

/** Mở kho đang sửa của lớp để đọc, chạy `f`, rồi đóng ngay: không cản tiến trình đang ghi. */
export async function voiKho(da, ma, f) {
  const kho = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true });
  try { return await f(kho); } finally { kho.dong(); }
}
const dongRa = r => ({ khoa: r.khoa, tt: r.tt, viTri: [r.x, r.y, r.cao], co: r.co, phan: r.phan, kieu: r.kieu, ...(r.dich ? { dich: r.dich } : {}) });

/**
 * Bảng dữ liệu. `tim`: chữ có trong bất kỳ giá trị nào, không phân biệt dấu và hoa thường; `loc`: { cột: giá trị }; `sap`: cột, `giam`: giảm dần.
 * → { tong, dong: [{ khoa, tt, viTri: [x, y, cao], co, phan, kieu, dich? }] }
 */
export async function docDong(da, lop, { tim = '', loc = {}, sap = null, giam = false, tu = 0, so = 50 } = {}) {
  const ten = new Set(lop.cot.map(c => c.ten)), kiem = c => { if (!ten.has(c)) throw new Error(`lớp ${lop.ma} không có cột "${c}"`); return c; };
  const st = await fs.stat(path.join(da.lopDir(lop.ma), 'kho.db')), q = khongDau(tim).trim(), dau = JSON.stringify([da.dir, lop.ma, st.mtimeMs, st.size, q, loc, sap, giam]);
  return voiKho(da, lop.ma, kho => {
    let id = nhoId.get(dau); // một lượt đọc cả lớp ra danh sách dòng khớp, giữ lại: sang trang khác, hỏi lại thì có ngay
    if (!id) {
      const dk = ['tt IS NOT NULL'], ts = [], tho = /["\\\u0000-\u001f]/.test(q); // chữ có dấu nháy, gạch chéo: trong JSON viết khác, phải mở ra mới so được
      if (q) { kho.db.function('co_chu', { deterministic: true }, tt => ((tho || coChu(tt, q)) && Object.values(JSON.parse(tt)).some(v => coChu(String(v ?? ''), q)) ? 1 : 0)); dk.push('co_chu(tt)=1'); }
      for (const [c, v] of Object.entries(loc)) { dk.push(`${cotJson(kiem(c))} = ?`); ts.push(v); }
      // gom sẵn trong SQLite rồi mới sang JS: một triệu lượt gọi qua lại tốn thời gian hơn chính việc tìm
      id = dk.length === 1 && !sap ? { length: kho.cau('SELECT count(*) n FROM dt WHERE tt IS NOT NULL').get().n }
        : Int32Array.from(JSON.parse(kho.cau(`SELECT json_group_array(id ORDER BY ${sap ? `${cotJson(kiem(sap))} ${giam ? 'DESC' : 'ASC'}, ` : ''}id) ds FROM dt WHERE ${dk.join(' AND ')}`).get(...ts).ds));
    }
    nhoId.delete(dau); nhoId.set(dau, id);
    if (nhoId.size > 8) nhoId.delete(nhoId.keys().next().value);
    tu = Math.max(0, tu);
    so = Math.min(500, Math.max(1, so));
    const COT = 'SELECT khoa, tt, x, y, cao, co, phan, kieu, dich FROM dt', trang = id.subarray ? Array.from(id.subarray(tu, tu + so), i => kho.cau(`${COT} WHERE id=?`).get(i)) : kho.cau(`${COT} WHERE tt IS NOT NULL ORDER BY id LIMIT ? OFFSET ?`).all(so, tu);
    return { tong: id.length, dong: trang.map(r => dongRa({ ...r, tt: JSON.parse(r.tt), dich: r.dich && JSON.parse(r.dich) })) };
  });
}
const nhoId = new Map();
export const motDong = (da, ma, khoa) => voiKho(da, ma, kho => { const d = kho.lay(khoa); return d ? { ...dongRa(d), ...(d.kieu === 'mo-hinh' ? { dat: docDat(d) } : {}), phuKien: !d.tt, hinh: hinhDoiTuong(kho.cau('SELECT hinh, kieu, dang, x, y FROM dt WHERE khoa=?').get(khoa), ([x, y]) => da.he.toLL(x, y)) } : null; });

/** Nhật ký sửa, mới nhất trước: [{ luc, nguoi, khoa, them?, xoa?, bo?: đã bỏ vì quay lại bản cũ, doi: [[cột, giá trị cũ, giá trị mới]] }] */
export function nhatKySua(da, ma, { so = 50 } = {}) {
  return voiKho(da, ma, kho => kho.cau('SELECT * FROM sua ORDER BY rowid DESC LIMIT ?').all(so).map(s => {
    const a = JSON.parse(s.truoc ?? 'null') ?? {}, b = JSON.parse(s.sau ?? 'null');
    return { luc: s.luc, nguoi: s.nguoi, khoa: s.khoa, ...(b ? {} : { xoa: true }), ...(s.truoc == null ? { them: true } : {}), ...(s.bo ? { bo: true } : {}), doi: b ? [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => [k, a[k] ?? null, b[k] ?? null]) : [] };
  }));
}

/** Các bản của lớp, mới nhất trước. `luiDuoc`: còn bản chụp để quay lại. */
export async function cacBan(da, ma) {
  const l = await docLop(da, ma), dang = (await docHienHanh(da))?.lop[ma] ?? null, tep = await fs.readdir(path.join(da.lopDir(ma), 'ban'));
  const so = tep.flatMap(f => (/^\d+\.json$/.test(f) ? [parseInt(f, 10)] : [])).sort((a, b) => b - a);
  return Promise.all(so.map(async n => {
    const b = await docBan(da, ma, n);
    return { ban: n, tu: b.tu, luc: b.luc, nguoi: b.nguoi ?? null, viec: b.viec, sua: b.sua?.length ?? 0, phuongAn: b.phuongAn, tuDong: b.tuDong, soDoiTuong: soTra(b), br: b.phan.reduce((s, p) => s + p.br, 0), dangDung: n === dang, dangSua: n === l.moi, daCongBo: tep.includes(`${n}.db`) };
  }));
}

/** Ranh các lô (mét quanh gốc dự án) để vẽ nền bản đồ ô: [[x0, y0, x1, y1, …], …] | null khi dự án không có lớp lô. */
export async function ranhNen(da) {
  if (!await fs.access(path.join(da.lopDir('lo'), 'kho.db')).then(() => true, () => false)) return null;
  return voiKho(da, 'lo', kho => kho.cau('SELECT hinh FROM dt WHERE hinh IS NOT NULL').all().flatMap(r => {
    const g = JSON.parse(r.hinh);
    return (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).map(p => p[0].flatMap(q => da.he.toXY(...q).map(Math.round)));
  }));
}
