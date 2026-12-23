// Đọc tệp dữ liệu người dùng tải lên: GeoJSON, CSV, Shapefile nén zip. Đọc lần lượt từng đối tượng, không nạp cả tệp, nên tệp GeoJSON hay CSV vài trăm MB chỉ
// cần ít bộ nhớ. Không bỏ sót dòng nào mà không báo: dòng hỏng được nêu số dòng và lý do. Đồng bộ: chạy trong tiến trình xử lý, không chạy trong máy chủ.
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { parseDbf, parseShp } from 'shpjs';
import { khongDau } from '../kho/tra-dong.mjs';
import { loaiHinh } from '../kho/ve-hinh.mjs';
import { hePrj, heTheoTen, layHe, tuNhan } from './he-toa-do.mjs';

const KHUC = 1 << 20, TOI_DA_COT = 200, TOI_DA_TT = 64 * 1024;
function* docKhuc(tep) {
  const fd = fs.openSync(tep, 'r');
  try { for (let n, b; (n = fs.readSync(fd, b = Buffer.allocUnsafe(KHUC), 0, KHUC, null)) > 0;) yield b.subarray(0, n); } finally { fs.closeSync(fd); }
}
const docDau = (tep, n) => { for (const b of docKhuc(tep)) return b.subarray(0, n); return Buffer.alloc(0); };
const heThu = f => { try { return { ma: f() }; } catch (e) { return { ma: null, la: e.message }; } }; // hệ lạ: không dừng, để người dùng tự chọn hệ

// ---------------- GeoJSON ----------------
/** Cắt từng phần tử của mảng "features" ở ngoài cùng; phần còn lại của tệp trả sau cùng dưới dạng { vo }. */
function* catGeojson(tep) {
  let sau = 0, chuoi = false, thoat = false, trongDs = false, khoa = [], ghi = false, manh = [];
  const vo = [];
  let coVo = 0;
  const themVo = b => { if ((coVo += b.length) > 64 * KHUC) throw new Error('tệp không phải GeoJSON có danh sách "features"'); vo.push(Buffer.from(b)); };
  for (const b of docKhuc(tep)) {
    let dau = 0;
    for (let i = 0; i < b.length; i++) {
      const c = b[i];
      if (chuoi) { if (thoat) thoat = false; else if (c === 92) thoat = true; else if (c === 34) chuoi = false; if (sau === 1 && c !== 34 && khoa.length < 32) khoa.push(c); continue; }
      if (c === 34) { chuoi = true; if (sau === 1) khoa = []; } else if (c === 123 || c === 91) {
        if (trongDs && sau === 2 && c === 123) { ghi = true; dau = i; } else if (sau === 1 && c === 91 && String.fromCharCode(...khoa) === 'features') { trongDs = true; themVo(b.subarray(dau, i + 1)); }
        sau++;
      } else if (c === 125 || c === 93) {
        sau--;
        if (ghi && sau === 2) { ghi = false; yield { chu: Buffer.concat([...manh, b.subarray(dau, i + 1)]).toString('utf8') }; manh = []; } else if (trongDs && sau === 1) { trongDs = false; dau = i; }
      }
    }
    if (ghi) { manh.push(Buffer.from(b.subarray(dau))); if (manh.length > 64) throw new Error('có một đối tượng lớn hơn 64 MB'); } else if (!trongDs) themVo(b.subarray(dau));
  }
  if (sau !== 0 || chuoi) throw new Error('tệp GeoJSON bị cắt giữa chừng hoặc hỏng');
  yield { vo: Buffer.concat(vo).toString('utf8').replace(/^\uFEFF/, '') };
}
function tuFeature(so, f) {
  if (f?.type !== 'Feature') return { so, loi: 'không phải Feature' };
  return { so, geometry: f.geometry, tt: f.id != null && !Object.hasOwn(f.properties ?? {}, 'id') ? { id: f.id, ...f.properties } : f.properties ?? {} };
}
function moGeojson(tep) {
  return { kieu: 'geojson', donVi: 'đối tượng thứ', *doc() {
    let so = 0;
    for (const { chu, vo } of catGeojson(tep)) {
      let f;
      try { f = JSON.parse(vo ?? chu); } catch { if (vo != null) throw new Error('tệp GeoJSON hỏng: không đọc được JSON'); yield { so: ++so, loi: 'JSON hỏng' }; continue; }
      if (vo == null) { yield tuFeature(++so, f); continue; }
      const ten = f.crs?.properties?.name;
      if (ten) this.heGhi = heThu(() => heTheoTen(ten));
      if (!Array.isArray(f.features)) yield* (Array.isArray(f) ? f : [f]).map((x, i) => (loaiHinh(x?.type) ? { so: i + 1, geometry: x, tt: {} } : tuFeature(i + 1, x))); // một đối tượng, một hình, hoặc một mảng
    }
  } };
}

// ---------------- CSV ----------------
/** Bảng mã của tệp chữ: UTF-8, UTF-16 (Excel "Unicode Text"), còn lại coi là windows-1258 (Excel tiếng Việt lưu kiểu cũ). */
function nhanBangMa(tep) {
  const d = docDau(tep, 2);
  if (d[0] === 0xff && d[1] === 0xfe) return 'utf-16le';
  const g = new TextDecoder('utf-8', { fatal: true });
  try { for (const b of docKhuc(tep)) g.decode(b, { stream: true }); g.decode(); return 'utf-8'; } catch { return 'windows-1258'; }
}
/**
 * Cắt chữ thành từng dòng dữ liệu; xuống dòng nằm trong ngoặc kép thuộc về ô. Dấu " chỉ mở ngoặc khi đứng đầu ô, nên 20°58'49" hay ống 5" vẫn là chữ thường.
 * `ngan` null: chưa biết dấu ngăn cách, coi cả bốn dấu là ngăn cách. → { so: số dòng trong tệp, chu }
 */
function* catDong(tep, bangMa, ngan = null) {
  const g = new TextDecoder(bangMa), laNgan = ngan ? c => c === ngan.charCodeAt(0) : c => c === 44 || c === 59 || c === 9 || c === 124;
  let du = '', so = 1, dauDong = 1, ngoac = false, dauO = true, xet = 0;
  const cat = function* (het) {
    let dau = 0;
    for (; xet < du.length; xet++) {
      const c = du.charCodeAt(xet);
      if (c === 10) so++;
      if (ngoac) { if (c === 34) { if (xet + 1 >= du.length && !het) break; if (du.charCodeAt(xet + 1) === 34) xet++; else ngoac = false; } continue; }
      if (c === 10) { yield { so: dauDong, chu: du.slice(dau, xet).replace(/\r$/, '') }; dau = xet + 1; dauDong = so; dauO = true; } else if (laNgan(c)) dauO = true;
      else if (c === 34 && dauO) { ngoac = true; dauO = false; } else if (c !== 32 && c !== 0xfeff) dauO = false;
    }
    du = du.slice(dau); xet -= dau;
    if (!het) { if (du.length > 32 * KHUC) throw new Error(`dòng ${dauDong} quá dài, có thể thiếu dấu ngoặc kép đóng`); return; }
    if (ngoac) throw new Error(`dòng ${dauDong} thiếu dấu ngoặc kép đóng`);
    if (du) yield { so: dauDong, chu: du };
  };
  for (const b of docKhuc(tep)) { du += g.decode(b, { stream: true }); yield* cat(false); }
  du += g.decode(); yield* cat(true);
}
function cacO(chu, ngan) {
  if (!chu.includes('"')) return chu.split(ngan);
  const ra = [];
  for (let i = 0; ; i++) {
    let j = i, o = '';
    while (chu[j] === ' ') j++;
    if (chu[j] === '"') for (j++; j < chu.length; j++) { if (chu[j] !== '"') o += chu[j]; else if (chu[j + 1] === '"') { o += '"'; j++; } else { j++; break; } } else j = i;
    const k = chu.indexOf(ngan, j);
    i = k < 0 ? chu.length : k;
    ra.push(o + chu.slice(j, i));
    if (k < 0) return ra;
  }
}
const CHAM = /^[+-]?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?(e[+-]?\d+)?$/i, PHAY = /^[+-]?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/;
/** Chữ trong CSV → số | null. `phay`: tệp dùng dấu phẩy thập phân. Mã như '0123' và dãy quá 15 chữ số vẫn là chữ. */
export function soCua(s, phay) {
  if (!(phay ? PHAY : CHAM).test(s) || /^[+-]?0\d/.test(s) || s.replace(/e.*$/i, '').replace(/\D/g, '').length > 15) return null;
  return Number(phay ? s.replaceAll('.', '').replace(',', '.') : s.replaceAll(',', ''));
}
/** '20°58'49,3"B' → độ | null */
function doPhutGiay(s) {
  const m = /^(\d{1,3})\s*[°ºd]\s*(?:(\d{1,2})\s*['′’]\s*(?:([\d.,]+)\s*(?:["″”]|'')\s*)?)?([NSEWBĐDTbđ]?)$/u.exec(s);
  return m ? (/[SWT]/.test(m[4]) ? -1 : 1) * (Number(m[1]) + Number(m[2] ?? 0) / 60 + Number((m[3] ?? '0').replace(',', '.')) / 3600) : null;
}
/** Hình dạng chữ: WKT ('POINT(106.8 21)') hoặc GeoJSON. Không đọc được → Error. */
export function docHinhChu(s) {
  if (/^\s*\{/.test(s)) { try { return JSON.parse(s); } catch { throw new Error('hình GeoJSON hỏng'); } }
  if (/^[0-9a-f]{40,}$/i.test(s.trim())) throw new Error('hình ở dạng nhị phân của PostGIS, hãy xuất lại bằng ST_AsText');
  const m = /^\s*(?:SRID=\d+;)?\s*(MULTI)?(POINT|LINESTRING|POLYGON)\s*(?:ZM?|M)?\s*(\([-+\d.eE\s(),]*\))\s*$/i.exec(s);
  if (!m) throw new Error('không đọc được hình WKT');
  const ten = (m[1] ? 'Multi' : '') + { POINT: 'Point', LINESTRING: 'LineString', POLYGON: 'Polygon' }[m[2].toUpperCase()];
  let c;
  try { c = JSON.parse(m[3].replace(/[^(),]+/g, t => (t.trim() ? `[${t.trim().split(/\s+/).map(Number).join(',')}]` : '')).replaceAll('(', '[').replaceAll(')', ']')); } catch { throw new Error('không đọc được hình WKT'); }
  return { type: ten, coordinates: ten === 'Point' ? c[0] : ten === 'MultiPoint' ? c.map(p => (Array.isArray(p[0]) ? p[0] : p)) : c };
}

const chuan = s => khongDau(s).replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]/g, '');
const CAP_XY = [['kinhdo', 'vido'], ['longitude', 'latitude'], ['lon', 'lat'], ['lng', 'lat'], ['long', 'lat'], ['x', 'y'], ['toadox', 'toadoy'], ['xcoord', 'ycoord'], ['coordx', 'coordy'], ['easting', 'northing'], ['dong', 'bac']];
const TEN_HINH = ['wkt', 'geom', 'geometry', 'thegeom', 'wkbgeometry', 'geojson', 'hinh', 'hinhdang', 'shape'];
const DANH_RIENG = new Set(['f', 'limit', 'offset', 'bbox', 'datetime']); // tên tham số của máy chủ lớp: cột trùng tên thì không lọc được
/** Tên cột dùng được làm khoá JSON và tham số địa chỉ: bỏ dấu nháy, điền tên trống, tránh trùng. */
export function tenCot(ds) {
  const co = new Set();
  return ds.map((t, i) => { let s = String(t ?? '').replace(/["'\\\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || `Cột ${i + 1}`; if (DANH_RIENG.has(s)) s += '_'; const goc = s; for (let k = 2; co.has(s); k++) s = `${goc} ${k}`; co.add(s); return s; });
}
function moCsv(tep, { cotX, cotY, cotHinh } = {}) {
  const bangMa = nhanBangMa(tep), dauTien = [], SEP = /^\uFEFF?sep=(.)$/i; // Excel ghi dòng "sep=;" để báo dấu ngăn cách
  let ngan = null;
  for (const d of catDong(tep, bangMa)) {
    const s = SEP.exec(d.chu), c = d.chu.replace(/^\uFEFF/, '');
    if (s) { ngan = s[1]; continue; }
    if (c.trim()) { ngan ??= [',', ';', '\t', '|'].map(k => [k, cacO(c, k).length]).sort((a, b) => b[1] - a[1])[0][0]; break; }
  }
  if (ngan) for (const d of catDong(tep, bangMa, ngan)) if (d.chu.trim() && !SEP.test(d.chu) && dauTien.push({ ...d, chu: d.chu.replace(/^\uFEFF/, '') }) > 2000) break;
  if (dauTien.length < 2) throw new Error('tệp CSV phải có một dòng tên cột và ít nhất một dòng dữ liệu');
  const cot = tenCot(cacO(dauTien[0].chu, ngan));
  if (cot.length > TOI_DA_COT) throw new Error(`tệp có ${cot.length} cột, tối đa ${TOI_DA_COT}`);
  const mau = dauTien.slice(1).map(d => cacO(d.chu, ngan).map(v => v.trim())), dem = re => mau.reduce((s, d) => s + d.filter(v => re.test(v)).length, 0);
  const phay = dem(/^[+-]?[\d.]*\d,\d+$/) > dem(/^[+-]?[\d,]*\d\.\d+$/), ten = cot.map(chuan), theoTen = t => { if (t == null || t === '') return null; if (!cot.includes(t)) throw new Error(`tệp không có cột "${t}"`); return t; };
  let hinh = theoTen(cotHinh), [x, y] = [theoTen(cotX), theoTen(cotY)];
  if (!hinh && !(x && y)) {
    hinh = cot[TEN_HINH.map(t => ten.indexOf(t)).find(i => i >= 0 && mau.some(d => /^\s*(\{|(SRID=\d+;)?\s*(MULTI)?(POINT|LINESTRING|POLYGON)|[0-9a-f]{40})/i.test(d[i] ?? '')))] ?? null;
    if (!hinh) for (const [a, b] of CAP_XY) if (ten.includes(a) && ten.includes(b)) { [x, y] = [cot[ten.indexOf(a)], cot[ten.indexOf(b)]]; break; }
  }
  const coHinh = hinh ? cot.indexOf(hinh) : -1, iX = cot.indexOf(x), iY = cot.indexOf(y), so = s => soCua(s, phay) ?? soCua(s, !phay) ?? doPhutGiay(s);
  return { kieu: 'csv', donVi: 'dòng', bangMa, ngan, phay, cotTep: cot, toaDo: hinh ? { hinh } : x && y ? { x, y } : null, *doc() {
    let daCo = false;
    for (const d of catDong(tep, bangMa, ngan)) {
      if (!d.chu.trim() || SEP.test(d.chu)) continue;
      if (!daCo) { daCo = true; continue; } // dòng tên cột
      const o = cacO(d.chu, ngan);
      if (o.length > cot.length && o.slice(cot.length).some(v => v.trim())) { yield { so: d.so, loi: `có ${o.length} ô, trong khi tệp có ${cot.length} cột` }; continue; }
      const tt = {}, v = i => (o[i] ?? '').trim();
      cot.forEach((c, i) => { if (i !== coHinh && i !== iX && i !== iY && v(i) !== '') tt[c] = v(i); });
      try {
        if (hinh) { if (!v(coHinh)) { yield { so: d.so, loi: 'không có hình' }; continue; } yield { so: d.so, geometry: docHinhChu(v(coHinh)), tt }; continue; }
        const a = so(v(iX)), b = so(v(iY));
        if (a == null || b == null) yield { so: d.so, loi: v(iX) || v(iY) ? `toạ độ không đọc được: "${v(iX)}", "${v(iY)}"` : 'không có toạ độ' }; else yield { so: d.so, geometry: { type: 'Point', coordinates: [a, b] }, tt };
      } catch (e) { yield { so: d.so, loi: e.message }; }
    }
  } };
}

// ---------------- Shapefile ----------------
/** Tệp zip → Map tên → { doc() }. Kiểm cỡ khai báo lẫn cỡ thật khi giải nén: zip vài KB có thể bung ra hàng GB. */
export function moZip(tep, { toiDa = 1 << 30 } = {}) {
  const b = fs.readFileSync(tep), M = new Map();
  let k = b.length - 22;
  while (k >= Math.max(0, b.length - 65558) && b.readUInt32LE(k) !== 0x06054b50) k--;
  if (k < 0 || b.readUInt32LE(k) !== 0x06054b50) throw new Error('tệp zip hỏng');
  let p = b.readUInt32LE(k + 16), tong = 0;
  try {
    for (let n = b.readUInt16LE(k + 10); n > 0; n--) {
      if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('mục lục');
      const co = b.readUInt16LE(p + 8), cach = b.readUInt16LE(p + 10), nen = b.readUInt32LE(p + 20), that = b.readUInt32LE(p + 24), dTen = b.readUInt16LE(p + 28), vt = b.readUInt32LE(p + 42), ten = b.toString('utf8', p + 46, p + 46 + dTen);
      p += 46 + dTen + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
      if (ten.endsWith('/') || ten.includes('__MACOSX')) continue;
      if (co & 1) throw new Error('mật khẩu');
      if ((tong += that) > toiDa) throw new Error('quá lớn');
      M.set(ten, { doc() {
        const o = vt + 30 + b.readUInt16LE(vt + 26) + b.readUInt16LE(vt + 28), s = b.subarray(o, o + nen);
        if (cach === 0) return Buffer.from(s);
        if (cach !== 8) throw new Error(`tệp zip dùng cách nén lạ (${ten})`);
        return inflateRawSync(s, { maxOutputLength: Math.max(1, that) });
      } });
    }
  } catch (e) { throw new Error({ 'mật khẩu': 'tệp zip có mật khẩu', 'quá lớn': 'tệp zip bung ra quá 1 GB' }[e.message] ?? 'tệp zip hỏng'); }
  return M;
}
const laUtf8 = b => { try { new TextDecoder('utf-8', { fatal: true }).decode(b); return true; } catch { return false; } };
function moShp(tep, trong) {
  const zip = moZip(tep), ds = [...zip.keys()].filter(t => /\.shp$/i.test(t));
  if (!ds.length) throw new Error('tệp zip không có tệp .shp nào');
  const lop = ds.map(t => t.replace(/^.*\//, '').replace(/\.shp$/i, ''));
  if (ds.length > 1 && !trong) return { kieu: 'shp', nhieu: lop };
  const i = trong ? lop.indexOf(trong) : 0;
  if (i < 0) throw new Error(`tệp zip không có lớp "${trong}"`);
  const goc = ds[i].slice(0, -4), kem = duoi => { const t = [...zip.keys()].find(t => t.toLowerCase() === `${goc}.${duoi}`.toLowerCase()); return t ? zip.get(t).doc() : null; };
  const prj = kem('prj')?.toString('utf8') ?? null;
  return { kieu: 'shp', donVi: 'đối tượng thứ', trong: lop[i], heGhi: prj ? heThu(() => hePrj(prj)) : null, *doc() {
    const dbf = kem('dbf'), cpg = kem('cpg')?.toString('latin1').trim() || (dbf && !laUtf8(dbf.subarray(dbf.readUInt16LE(8))) ? 'windows-1258' : 'utf-8');
    let hinh, bang;
    try { hinh = parseShp(zip.get(ds[i]).doc(), false); bang = dbf ? parseDbf(dbf, cpg) : null; } catch (e) { throw new Error(`Shapefile hỏng: ${e.message}`); }
    const n = Math.max(hinh.length, bang?.length ?? 0);
    for (let k = 0; k < n; k++) {
      if (k >= hinh.length || !hinh[k]) { yield { so: k + 1, loi: 'không có hình' }; continue; }
      const { bbox, ...geometry } = hinh[k];
      yield { so: k + 1, geometry, tt: Object.fromEntries(Object.entries(bang?.[k] ?? {}).map(([c, v]) => [c, v instanceof Date ? (Number.isNaN(+v) ? null : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`) : Number.isNaN(v) ? null : v])) };
    }
  } };
}

/**
 * Mở tệp, tự nhận loại theo nội dung. `chon`: { trong: lớp trong tệp zip, cotX, cotY | cotHinh: cột toạ độ của CSV }.
 * → { kieu, doc(): lần lượt { so, geometry, tt } | { so, loi }, heGhi?: hệ toạ độ tệp tự khai { ma, la? } (GeoJSON: có sau khi đọc hết), nhieu?: phải chọn một lớp }
 */
export function moTep(tep, chon = {}) {
  const d = docDau(tep, 4096), chu = d.toString('latin1').replace(/^ï»¿/, '').trimStart();
  if (!d.length) throw new Error('tệp rỗng');
  if (d.length > 4 && d.readUInt32LE(0) === 0x04034b50) return moShp(tep, chon.trong);
  if (d.length > 4 && d.readUInt32BE(0) === 9994) throw new Error('hãy nén cả bộ Shapefile (.shp, .dbf, .prj, .shx) vào một tệp .zip rồi tải lên');
  if (chu.startsWith('{') || chu.startsWith('[')) return moGeojson(tep);
  if (chu.startsWith('<') || chu.startsWith('SQLite') || chu.startsWith('%PDF') || (d.includes(0) && !(d[0] === 0xff && d[1] === 0xfe))) throw new Error('chưa đọc được loại tệp này; hiện nhận GeoJSON, CSV, Shapefile nén .zip, và mô hình GLB, OBJ');
  return moCsv(tep, chon);
}

// ---------------- kiểm từng đối tượng, đọc thử ----------------
/** Z dùng được: Shapefile ghi "không có số" bằng một số cực nhỏ. */
const soZ = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;
/** Kiểm hình: toạ độ phải là số, đủ đỉnh. → { type, coordinates } hai chiều; `z`: giữ cả cao độ ở đỉnh nào có số. Sai → Error. */
export function hinhGon(g, doi = null, { z = false } = {}) {
  const sau = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 }[g?.type];
  if (sau === undefined) throw new Error(g ? `chưa vẽ được loại hình ${g.type}` : 'không có hình');
  let it = 0;
  const di = (c, s) => {
    if (s > 0) { if (!Array.isArray(c) || !c.length) throw new Error('hình rỗng'); const r = c.map(x => di(x, s - 1)); if (s === 1 && sau !== 0) it = it ? Math.min(it, r.length) : r.length; return r; }
    if (!Array.isArray(c) || typeof c[0] !== 'number' || typeof c[1] !== 'number' || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) throw new Error('toạ độ không phải là số');
    const cao = z && soZ(c[2]) ? [Math.round(c[2] * 1000) / 1000] : [];
    if (!doi) return [c[0], c[1], ...cao];
    const [a, b] = doi(c[0], c[1]);
    if (!(Math.abs(a) <= 180 && Math.abs(b) <= 90)) throw new Error('toạ độ nằm ngoài Trái đất');
    return [Math.round(a * 1e8) / 1e8, Math.round(b * 1e8) / 1e8, ...cao];
  };
  const coordinates = di(g.coordinates, sau), loai = loaiHinh(g.type);
  if (loai === 'duong' && it < 2) throw new Error('đường phải có ít nhất hai điểm');
  if (loai === 'vung' && it < 3) throw new Error('vùng phải có ít nhất ba đỉnh');
  return { type: g.type, coordinates };
}
const dinhDau = c => { while (Array.isArray(c[0])) c = c[0]; return c; };
const cacZ = c => (Array.isArray(c[0]) ? c.flatMap(cacZ) : soZ(c[2]) ? [c[2]] : []);
/** Giá trị thuộc tính → số | chữ | null theo kiểu cột. */
export function giaTri(v, kieu, phay) {
  if (v == null || v === '') return null;
  if (kieu === 'so') return typeof v === 'number' ? v : soCua(String(v).trim(), phay);
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

/** 'Cao độ đáy', 'caoDoDay', 'cao_do_day' → ['cao', 'do', 'day']. */
export const tu = t => khongDau(t.normalize('NFC').replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')).split(/[^a-z0-9]+/).filter(Boolean);
const LA_MA = t => ['ma', 'khoa', 'id', 'code', 'fid', 'gid', 'uuid', 'guid', 'objectid', 'globalid', 'stt'].findIndex(k => t[0] === k || (k !== 'ma' && k !== 'stt' && t.includes(k)));
/**
 * Độ cao nên lấy từ đâu, đoán theo tên cột và loại hình (spec mục 19.2) → { doCao: cách vẽ | null, gieng: { cotDay | cotCao } | null, ngam: nên là lớp ngầm }.
 * Ống: hai cột cao độ đầu, cuối > Z trong tệp > một cột cao độ > độ sâu chôn. Điểm: có cao độ đáy hoặc độ sâu thì vẽ như hố ga.
 */
function goiYCao(cot, loai, coCao) {
  const C = cot.filter(c => c.kieu === 'so').map(c => ({ ten: c.ten, t: tu(c.ten) })), co = (...k) => t => k.some(x => t.includes(x));
  const caoDo = t => (t.includes('cao') && t.includes('do')) || co('z', 'caodo', 'elev', 'elevation', 'invert', 'codo')(t), dau = co('dau', 'start', 'us', 'upstream', '1'), cuoi = co('cuoi', 'end', 'ds', 'downstream', '2'), day = co('day', 'invert', 'bottom'), nap = co('nap', 'mieng', 'mat', 'dinh', 'top', 'rim'), sau = t => (t.includes('sau') && co('do', 'chieu', 'chon')(t)) || t.includes('depth');
  const tim = f => C.find(c => f(c.t))?.ten, doi = t => (day(t) ? 'day' : co('dinh', 'top', 'crown')(t) ? 'dinh' : 'tim'), moc = o => ({ kieu: 'moc', nguon: 'cot', ...o, so: 0 }), z = coCao ? { kieu: 'moc', nguon: 'z', so: 0, doi: 'tim' } : null, cotSau = tim(sau);
  if (loai.duong) {
    const a = C.find(c => caoDo(c.t) && dau(c.t)), b = C.find(c => caoDo(c.t) && cuoi(c.t)), m = C.find(c => caoDo(c.t));
    if (a && b) return { doCao: { ...moc({ cot: a.ten, cotCuoi: b.ten }), doi: doi(a.t) }, gieng: null, ngam: true };
    return { doCao: z ?? (m ? { ...moc({ cot: m.ten }), doi: doi(m.t) } : cotSau ? { kieu: 'cach-dat', nguon: 'cot', cot: cotSau, nguoc: true, so: 1, doi: 'dinh' } : null), gieng: null, ngam: !!(m || cotSau) };
  }
  const cotDay = loai.diem ? tim(t => caoDo(t) && day(t)) : null, tren = tim(t => caoDo(t) && nap(t) && !day(t)) ?? tim(t => caoDo(t) && !day(t) && !cuoi(t));
  const gieng = cotDay ? { cotDay } : loai.diem && cotSau ? { cotCao: cotSau } : null;
  return { doCao: tren ? { ...moc({ cot: tren }), doi: 'tim' } : z, gieng, ngam: !!gieng };
}
/** Cột nên dùng làm mã, tên, chiều cao, đường kính, đoán theo tên cột. */
function goiY(cot, donNhat, loai, coCao) {
  const theo = f => cot.map(c => [c, f(tu(c.ten), c)]).filter(([, d]) => d >= 0).sort((a, b) => a[1] - b[1])[0]?.[0].ten ?? null, so = c => c.kieu === 'so' && c.lon > 0;
  const tang = theo((t, c) => (so(c) && c.lon <= 200 && t.some(k => ['tang', 'floor', 'floors', 'levels', 'storeys'].includes(k)) ? 0 : -1)), cao = theo((t, c) => (so(c) && c.lon <= 1000 && (t.includes('height') || (t.includes('cao') && !t.includes('do'))) ? 0 : -1));
  return { khoa: cot.filter(c => donNhat.has(c.ten)).sort((a, b) => LA_MA(tu(a.ten)) - LA_MA(tu(b.ten)))[0]?.ten ?? null, ten: theo(t => ['ten', 'name', 'title', 'nhan', 'label'].indexOf(t[0])),
    cao: cao && cao !== tang ? { cot: cao, heSo: 1 } : tang ? { cot: tang, heSo: 3.3 } : null, duongKinh: theo((t, c) => (so(c) && c.lon >= 10 && c.lon <= 10000 ? [t.includes('dn'), t.includes('kinh') && t.includes('duong'), t.includes('diameter')].indexOf(true) : -1)), ...goiYCao(cot, loai, coCao) };
}

/**
 * Đọc thử cả tệp để người dùng xem trước. `tam`: tâm dự án [kinh, vĩ] để đoán hệ toạ độ và báo dữ liệu nằm xa khu; `he`, `daoTruc`: người dùng tự chọn hệ.
 * → { kieu, tong: đối tượng dùng được, loi: { so, ds: [{ so, loi }] }, loaiHinh: { diem, duong, vung }, cot, goiY, he, hop, mau: [[kinh, vĩ], …], xa } | { kieu, nhieu } | { kieu, cot, thieuToaDo }
 */
export function docThu(tep, { tam = null, he = null, daoTruc = null, ...chon } = {}) {
  const N = moTep(tep, chon);
  if (N.nhieu) return { kieu: N.kieu, nhieu: N.nhieu };
  if (N.kieu === 'csv' && !N.toaDo) return { kieu: 'csv', thieuToaDo: true, cotTep: N.cotTep };
  const loi = { so: 0, ds: [] }, loai = { diem: 0, duong: 0, vung: 0 }, C = new Map(), ungVien = new Map(), baoLoi = (so, l) => { loi.so++; if (loi.ds.length < 50) loi.ds.push({ so, loi: l }); };
  let P = new Float64Array(2048), n = 0;
  const cao = { so: 0, thap: Infinity, cao: -Infinity };
  for (const d of N.doc()) {
    if (d.loi) { baoLoi(d.so, d.loi); continue; }
    let p;
    try { p = dinhDau(hinhGon(d.geometry).coordinates); if (JSON.stringify(d.tt).length > TOI_DA_TT) throw new Error('thuộc tính dài quá 64 KB'); } catch (e) { baoLoi(d.so, e.message); continue; }
    const Z = cacZ(d.geometry.coordinates);
    if (Z.some(v => v)) { cao.so++; for (const v of Z) { if (v < cao.thap) cao.thap = v; if (v > cao.cao) cao.cao = v; } }
    loai[loaiHinh(d.geometry.type)]++;
    if (2 * n + 2 > P.length) { const Q = new Float64Array(P.length * 2); Q.set(P); P = Q; }
    P[2 * n] = p[0]; P[2 * n + 1] = p[1]; n++;
    for (const [k, v] of Object.entries(d.tt)) {
      if (v == null || v === '') continue;
      let c = C.get(k);
      if (!c) { if (C.size >= TOI_DA_COT) throw new Error(`tệp có hơn ${TOI_DA_COT} cột`); C.set(k, c = { co: 0, so: true, lon: -Infinity, nho: Infinity, mau: [] }); if (ungVien.size < 5 && LA_MA(tu(k)) >= 0 && n === 1) ungVien.set(k, new Set()); }
      c.co++;
      if (c.so) { const x = typeof v === 'number' ? v : typeof v === 'string' && N.kieu === 'csv' ? soCua(v, N.phay) : null; if (x == null) c.so = false; else { if (x > c.lon) c.lon = x; if (x < c.nho) c.nho = x; } }
      if (c.mau.length < 3) { const s = typeof v === 'object' ? JSON.stringify(v) : String(v); if (!c.mau.includes(s)) c.mau.push(s.slice(0, 80)); }
      const u = ungVien.get(k);
      if (u) { const s = String(v); if (u.has(s)) ungVien.delete(k); else u.add(s); }
    }
  }
  const tho = [...C.keys()], ten = tenCot(tho), donNhat = new Set([...ungVien].filter(([k, s]) => s.size === n).map(([k]) => ten[tho.indexOf(k)]));
  const cot = tho.map((k, i) => { const c = C.get(k); return { ten: ten[i], ...(ten[i] !== k ? { goc: k } : {}), kieu: c.so ? 'so' : 'chu', co: c.co, mau: c.mau, ...(c.so ? { lon: c.lon, nho: c.nho } : {}) }; });
  const chung = { kieu: N.kieu, tong: n, loi, donVi: N.donVi, loaiHinh: loai, cot, goiY: goiY(cot, donNhat, loai, cao.so > 0), coCao: cao.so > 0, cao: cao.so ? cao : null, ...(N.toaDo ? { toaDo: N.toaDo, cotTep: N.cotTep } : {}), ...(N.trong ? { trong: N.trong } : {}) };
  if (!n) return { ...chung, he: null, hop: null, mau: [], xa: null };
  // hệ toạ độ: người dùng chọn > tệp tự khai > đoán theo chỗ dữ liệu rơi xuống
  const mau = Array.from({ length: Math.min(n, 400) }, (_, i) => { const k = Math.floor(i * n / Math.min(n, 400)); return [P[2 * k], P[2 * k + 1]]; }), doan = tuNhan(mau, tam);
  const ma = he ?? N.heGhi?.ma ?? doan.ma, dao = daoTruc ?? (ma === doan.ma ? doan.daoTruc : false), doi = layHe(ma).doi, hop = [Infinity, Infinity, -Infinity, -Infinity], diem = [], buoc = Math.max(1, Math.floor(n / 1500)), xa = { so: 0, km: 0 };
  let hong = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = doi(P[2 * i + (dao ? 1 : 0)], P[2 * i + (dao ? 0 : 1)]);
    if (!(Math.abs(a) <= 180 && Math.abs(b) <= 90)) { hong++; continue; }
    if (a < hop[0]) hop[0] = a; if (b < hop[1]) hop[1] = b; if (a > hop[2]) hop[2] = a; if (b > hop[3]) hop[3] = b;
    if (i % buoc === 0) diem.push([a, b]);
    if (tam) { const km = Math.hypot((a - tam[0]) * 111.32 * Math.cos(tam[1] * Math.PI / 180), (b - tam[1]) * 110.57); if (km > 10) xa.so++; if (km > xa.km) xa.km = Math.round(km * 10) / 10; }
  }
  return { ...chung, he: { ma, daoTruc: dao, chac: he != null || (N.heGhi?.ma === ma) || doan.chac, ghi: N.heGhi ?? null, hong }, hop: hong === n ? null : hop, mau: diem, xa: tam ? xa : null };
}
