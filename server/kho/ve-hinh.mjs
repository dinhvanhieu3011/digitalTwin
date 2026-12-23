// Hình GeoJSON + cách vẽ của lớp → đối tượng 3D trong kho. Dùng khi thêm lớp từ tệp và khi người dùng đổi cách hiển thị: hình gốc luôn còn trong cột `hinh` nên
// đổi qua lại không mất gì. Toạ độ GeoJSON là kinh, vĩ độ WGS 84; trong kho là mét quanh gốc dự án.
import { doHinh, khoi, luoi, ong, tamGiac } from './hinh.mjs';
import { hinhTru } from '../tiles/layer-ha-tang.mjs';

/**
 * Cách vẽ theo loại hình, mọi số là mét:
 *   diem   { kieu: 'ghim' | 'tru' | 'khoi' | 'gieng', cao, rong, cotCao?, cotDay? }   ghim: cột mảnh có đầu; trụ tròn; khối vuông; giếng (hố ga): từ độ cao của điểm
 *                                                                      XUỐNG tới cao độ ở `cotDay` (mốc quốc gia), không có thì sâu `cotCao` hoặc `cao`
 *   duong  { banKinh, cao, cotDuongKinh?: tên cột (mm) }               ống tròn; `cao`: đường tim cách mặt đất chừng này, âm là chìm (khi không có `doCao`)
 *   vung   { kieu: 'mat' | 'khoi', cao, cotCao?, heSo? }               mặt phẳng; khối cao theo cột (heSo: mét trên một đơn vị, 3,3 nếu cột là số tầng)
 *   doCao  { kieu: 'dat' | 'cach-dat' | 'moc', nguon: 'so' | 'cot' | 'z', so, cot?, cotCuoi?, nguoc?, doi? }   đặt vật ở độ cao nào (spec mục 19.2), chung mọi loại hình.
 *          Không có: điểm, vùng nằm trên mặt đất, đường theo `duong.cao`. `nguoc`: số dương là xuống dưới (độ sâu). `doi`: số đo ở 'day' | 'tim' | 'dinh' ống.
 *          Nguồn là cột hoặc Z mà dòng đó thiếu số: cách mặt đất `so`.
 */
export const CACH_VE = Object.freeze({
  diem: { kieu: 'ghim', cao: 5, rong: 1 },
  duong: { banKinh: 0.25, cao: 0.3 },
  vung: { kieu: 'mat', cao: 6 },
});
const KIEU_CAO = ['dat', 'cach-dat', 'moc'], NGUON_CAO = ['so', 'cot', 'z'], DO_O = ['day', 'tim', 'dinh'];
const CAO_MAT = 0.15; // mặt phẳng đặt cao hơn mặt đất chừng này để không lẫn vào nền
export const loaiHinh = t => ({ Point: 'diem', MultiPoint: 'diem', LineString: 'duong', MultiLineString: 'duong', Polygon: 'vung', MultiPolygon: 'vung' }[t] ?? null);

/** Kiểm và điền đủ cách vẽ người dùng gửi lên. Sai → Error nêu đúng chỗ. */
export function kiemCachVe(cv = {}, tenCot = []) {
  const ra = {}, so = (v, ten, min, max) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`${ten} phải là số từ ${min} đến ${max}`); return v; };
  const cot = (v, ten) => { if (v == null || v === '') return undefined; if (!tenCot.includes(v)) throw new Error(`${ten}: không có cột "${v}"`); return v; };
  const chon = (v, ten, ds) => { if (!ds.includes(v)) throw new Error(`${ten} phải là một trong: ${ds.join(', ')}`); return v; };
  for (const k of Object.keys(cv)) if (!Object.hasOwn(CACH_VE, k) && k !== 'doCao') throw new Error(`cách vẽ: không có loại hình "${k}"`);
  const d = { ...CACH_VE.diem, ...cv.diem }, g = { ...CACH_VE.duong, ...cv.duong }, v = { ...CACH_VE.vung, ...cv.vung };
  ra.diem = { kieu: chon(d.kieu, 'cách vẽ điểm', ['ghim', 'tru', 'khoi', 'gieng']), cao: so(d.cao, 'chiều cao điểm', 0.1, 1000), rong: so(d.rong, 'bề rộng điểm', 0.05, 500), cotCao: cot(d.cotCao, 'cột chiều cao'), cotDay: d.kieu === 'gieng' ? cot(d.cotDay, 'cột cao độ đáy') : undefined };
  ra.duong = { banKinh: so(g.banKinh, 'bán kính ống', 0.01, 100), cao: so(g.cao, 'cao độ đường', -500, 5000), cotDuongKinh: cot(g.cotDuongKinh, 'cột đường kính') };
  ra.vung = { kieu: chon(v.kieu, 'cách vẽ vùng', ['mat', 'khoi']), cao: so(v.cao, 'chiều cao vùng', 0.1, 5000), cotCao: cot(v.cotCao, 'cột chiều cao'), heSo: so(v.heSo ?? 1, 'hệ số chiều cao', 0.001, 1000) };
  if (cv.doCao) {
    const c = cv.doCao, nguon = c.kieu === 'dat' ? 'so' : chon(c.nguon ?? 'so', 'nguồn của độ cao', NGUON_CAO);
    ra.doCao = { kieu: chon(c.kieu, 'kiểu độ cao', KIEU_CAO), nguon, so: so(c.so ?? 0, 'độ cao', -1000, 9000), doi: chon(c.doi ?? 'tim', 'số đo ở', DO_O), nguoc: c.nguoc === true || undefined, cot: nguon === 'cot' ? cot(c.cot, 'cột cao độ') : undefined, cotCuoi: nguon === 'cot' ? cot(c.cotCuoi, 'cột cao độ cuối') : undefined };
    if (nguon === 'cot' && !ra.doCao.cot) throw new Error('chưa chọn cột cao độ');
  }
  return JSON.parse(JSON.stringify(ra));
}
/** Các cột mà cách vẽ đọc: sửa một trong số này thì hình đổi. */
export const cotCuaCachVe = cv => new Set([cv.diem?.cotCao, cv.diem?.cotDay, cv.duong?.cotDuongKinh, cv.vung?.cotCao, cv.doCao?.cot, cv.doCao?.cotCuoi].filter(Boolean));
/** Đánh dấu cột nào làm đổi hình khi sửa (đường kính ống, chiều cao khối), theo loại hình có trong lớp. */
export function danhDauCot(cot, cv, loai) {
  return cot.map(({ duongKinh, chieuCao, ...c }) => ({ ...c,
    ...(loai.includes('duong') && c.ten === cv.duong.cotDuongKinh ? { duongKinh: true } : {}),
    ...(loai.includes('vung') && cv.vung.kieu === 'khoi' && c.ten === cv.vung.cotCao ? { chieuCao: cv.vung.heSo } : loai.includes('diem') && cv.diem.kieu === 'khoi' && c.ten === cv.diem.cotCao ? { chieuCao: true } : {}) }));
}

/** Vật liệu của ô theo cách vẽ. Lớp toàn vùng phẳng thì trong suốt một phần để còn thấy bản đồ nền bên dưới. */
export const vatLieuCua = (cv, loai) => (loai.length === 1 && loai[0] === 'vung' && cv.vung.kieu === 'mat' ? { ten: 'them-mat', haiMat: true, doNham: 1, doDuc: 0.6 } : { ten: 'them' });

const so = v => (typeof v === 'number' && Number.isFinite(v) ? v : null), duong = v => (so(v) > 0 ? v : null);
/** Độ cao (m, trong cảnh) theo luật `dc` cho đối tượng có thuộc tính `tt` → (điểm [x, y, z?], t: 0–1 dọc theo đường) → số. */
function taoDoCao(dc, tt, { matDat = () => 0, caoDoGoc = 0 }) {
  if (dc.kieu === 'dat') return ([x, y]) => matDat(x, y);
  const a = so(tt?.[dc.cot]), b = so(tt?.[dc.cotCuoi]), dau = dc.nguoc ? -1 : 1;
  return ([x, y, z], t = 0) => {
    const v = dc.nguon === 'so' ? dc.so : dc.nguon === 'z' ? so(z) : a !== null && b !== null ? a + (b - a) * t : a ?? b;
    return v === null ? matDat(x, y) + dau * dc.so : dc.kieu === 'moc' ? v - caoDoGoc : matDat(x, y) + dau * v;
  };
}
/** Bỏ đỉnh trùng liên tiếp và đỉnh khép kín; dưới 3 đỉnh → null. */
function donVanh(r) {
  const v = r.filter((p, i) => i === 0 || Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) > 0.005);
  while (v.length > 1 && Math.hypot(v[0][0] - v.at(-1)[0], v[0][1] - v.at(-1)[1]) <= 0.005) v.pop();
  return v.length >= 3 ? v : null;
}
function ghim(x, y, cao, day) {
  const r = cao * 0.018, R = cao * 0.13, dinh = [x, day + cao - R, -y], q = [[R, 0, 0], [0, 0, -R], [-R, 0, 0], [0, 0, R]], out = [];
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; for (const s of [1, -1]) { const t = [a, b, [0, R * s, 0]]; if (s < 0) t.reverse(); for (const p of t) out.push(dinh[0] + p[0], dinh[1] + p[1], dinh[2] + p[2]); } }
  return Float32Array.from([...hinhTru([x, day, -y], [x, day + cao - 2 * R, -y], r, 5), ...out]);
}
const gopTg = ds => { if (ds.length === 1) return ds[0]; const out = new Float32Array(ds.reduce((s, d) => s + d.length, 0)); let o = 0; for (const d of ds) { out.set(d, o); o += d.length; } return out; };

/**
 * `geometry` GeoJSON (có thể kèm Z), `tt` thuộc tính, `cv` cách vẽ đã kiểm, `he`: { toXY: kinh vĩ → mét, matDat?, caoDoGoc? } hoặc chỉ hàm toXY, `nang`: nâng thêm (m).
 * → các cột hình của Kho.ghi. Hình rỗng hoặc hỏng → Error.
 */
export function veHinh(geometry, tt, cv, he, nang = 0) {
  if (typeof he === 'function') he = { toXY: he };
  const loai = loaiHinh(geometry?.type);
  if (!loai) throw new Error(geometry ? `chưa vẽ được loại hình ${geometry.type}` : 'không có hình');
  const nhieu = geometry.type.startsWith('Multi') ? geometry.coordinates : [geometry.coordinates], mm = v => Math.round(v * 1000) / 1000;
  const xy = p => { const [x, y] = he.toXY(p[0], p[1]); if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('toạ độ không phải là số'); return p.length > 2 ? [mm(x), mm(y), p[2]] : [mm(x), mm(y)]; };
  const dc = cv.doCao ?? (loai === 'duong' ? { kieu: 'cach-dat', nguon: 'so', so: cv.duong.cao, doi: 'tim' } : { kieu: 'dat' }), taiCao = taoDoCao(dc, tt, he), cao0 = (p, t) => mm(taiCao(p, t) + nang);
  let h, truc = null;
  if (loai === 'diem') {
    const { kieu, rong, cotCao, cotDay } = cv.diem, cao = duong(tt[cotCao]) ?? cv.diem.cao, k = rong / 2, ds = nhieu.map(xy).map(p => {
      const goc = cao0(p);
      if (kieu !== 'gieng') return { p, day: goc, dinh: mm(goc + cao) };
      const d = so(tt[cotDay]) === null ? null : mm(tt[cotDay] - (he.caoDoGoc ?? 0) + nang);
      return { p, day: d !== null && d < goc ? d : mm(goc - cao), dinh: goc };
    });
    truc = ds.map(({ p: [x, y], dinh }) => [[x, y, dinh]]);
    const o = ([x, y]) => [[x - k, y - k], [x + k, y - k], [x + k, y + k], [x - k, y + k]];
    // khối nhiều phần chỉ có chung một đáy, một đỉnh: các điểm của một đối tượng ở độ cao khác nhau thì ghi thành lưới tam giác
    if ((kieu === 'khoi' || kieu === 'gieng') && ds.every(d => d.day === ds[0].day && d.dinh === ds[0].dinh)) h = khoi(o(ds[0].p), ds[0].dinh, ds[0].day, { them: ds.slice(1).map(d => ({ vanh: o(d.p) })) });
    else h = luoi(gopTg(ds.map(({ p, day, dinh }) => (kieu === 'tru' ? hinhTru([p[0], day, -p[1]], [p[0], dinh, -p[1]], k, 12) : kieu === 'ghim' ? ghim(p[0], p[1], cao, day) : tamGiac(khoi(o(p), dinh, day))))));
  } else if (loai === 'duong') {
    const r = (duong(tt[cv.duong.cotDuongKinh]) ?? cv.duong.banKinh * 2000) / 2000, bu = dc.doi === 'day' ? r : dc.doi === 'dinh' ? -r : 0;
    const dai = p => p.reduce((s, q, i) => [...s, i ? s[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0], []), tuyen = nhieu.map(d => d.map(xy)), het = tuyen.map(dai), tong = het.reduce((s, l) => s + l.at(-1), 0) || 1;
    let qua = 0;
    truc = tuyen.map((d, i) => { const ra = d.map((p, j) => [p[0], p[1], mm(cao0(p, (qua + het[i][j]) / tong) + bu)]).filter((p, j, a) => j === 0 || Math.hypot(p[0] - a[j - 1][0], p[1] - a[j - 1][1], p[2] - a[j - 1][2]) > 0.005); qua += het[i].at(-1); return ra; }).filter(d => d.length >= 2);
    if (!truc.length) throw new Error('đường ngắn hơn 5 mm');
    h = ong(truc, r);
  } else {
    const phan = nhieu.map(p => { const [ngoai, ...lo] = p.map(r => donVanh(r.map(xy))); return ngoai && { vanh: ngoai, lo: lo.filter(Boolean) }; }).filter(Boolean);
    if (!phan.length) throw new Error('vùng không đủ ba đỉnh');
    const { kieu, cotCao, heSo } = cv.vung, cao = kieu === 'khoi' ? (duong(tt[cotCao]) != null ? tt[cotCao] * heSo : cv.vung.cao) : CAO_MAT, dinh = phan.flatMap(p => p.vanh), z = dinh.map(p => p[2]).filter(v => so(v) !== null);
    const goc = cao0([...[0, 1].map(i => phan[0].vanh.reduce((s, p) => s + p[i], 0) / phan[0].vanh.length), ...(z.length ? [Math.min(...z)] : [])]), hai = r => r.map(([x, y]) => [x, y]);
    h = khoi(hai(phan[0].vanh), mm(goc + cao), mm(goc + (kieu === 'khoi' ? 0 : CAO_MAT)), { lo: phan[0].lo.map(hai), them: phan.slice(1).map(p => ({ vanh: hai(p.vanh), lo: p.lo.map(hai) })) });
  }
  return { ...h, ...doHinh(h), truc };
}
