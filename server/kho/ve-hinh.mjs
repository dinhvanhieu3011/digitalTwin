// Hình GeoJSON + cách vẽ của lớp → đối tượng 3D trong kho. Dùng khi thêm lớp từ tệp và khi người dùng đổi cách hiển thị: hình gốc luôn còn trong cột `hinh` nên
// đổi qua lại không mất gì. Toạ độ GeoJSON là kinh, vĩ độ WGS 84; trong kho là mét quanh gốc dự án.
import { doHinh, khoi, luoi, ong } from './hinh.mjs';
import { hinhTru } from '../tiles/layer-ha-tang.mjs';

/**
 * Cách vẽ theo loại hình, mọi số là mét:
 *   diem   { kieu: 'ghim' | 'tru' | 'khoi', cao, rong, cotCao? }       ghim: cột mảnh có đầu; trụ tròn; khối vuông
 *   duong  { banKinh, cao, cotDuongKinh?: tên cột (mm) }               ống tròn; `cao`: cao độ đường tim so với mặt đất, âm là chìm
 *   vung   { kieu: 'mat' | 'khoi', cao, cotCao?, heSo? }               mặt phẳng; khối cao theo cột (heSo: mét trên một đơn vị, 3,3 nếu cột là số tầng)
 */
export const CACH_VE = Object.freeze({
  diem: { kieu: 'ghim', cao: 5, rong: 1 },
  duong: { banKinh: 0.25, cao: 0.3 },
  vung: { kieu: 'mat', cao: 6 },
});
const CAO_MAT = 0.15; // mặt phẳng đặt cao hơn mặt đất chừng này để không lẫn vào nền
export const loaiHinh = t => ({ Point: 'diem', MultiPoint: 'diem', LineString: 'duong', MultiLineString: 'duong', Polygon: 'vung', MultiPolygon: 'vung' }[t] ?? null);

/** Kiểm và điền đủ cách vẽ người dùng gửi lên. Sai → Error nêu đúng chỗ. */
export function kiemCachVe(cv = {}, tenCot = []) {
  const ra = {}, so = (v, ten, min, max) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`${ten} phải là số từ ${min} đến ${max}`); return v; };
  const cot = (v, ten) => { if (v == null || v === '') return undefined; if (!tenCot.includes(v)) throw new Error(`${ten}: không có cột "${v}"`); return v; };
  const chon = (v, ten, ds) => { if (!ds.includes(v)) throw new Error(`${ten} phải là một trong: ${ds.join(', ')}`); return v; };
  for (const k of Object.keys(cv)) if (!Object.hasOwn(CACH_VE, k)) throw new Error(`cách vẽ: không có loại hình "${k}"`);
  const d = { ...CACH_VE.diem, ...cv.diem }, g = { ...CACH_VE.duong, ...cv.duong }, v = { ...CACH_VE.vung, ...cv.vung };
  ra.diem = { kieu: chon(d.kieu, 'cách vẽ điểm', ['ghim', 'tru', 'khoi']), cao: so(d.cao, 'chiều cao điểm', 0.1, 1000), rong: so(d.rong, 'bề rộng điểm', 0.05, 500), cotCao: cot(d.cotCao, 'cột chiều cao') };
  ra.duong = { banKinh: so(g.banKinh, 'bán kính ống', 0.01, 100), cao: so(g.cao, 'cao độ đường', -500, 5000), cotDuongKinh: cot(g.cotDuongKinh, 'cột đường kính') };
  ra.vung = { kieu: chon(v.kieu, 'cách vẽ vùng', ['mat', 'khoi']), cao: so(v.cao, 'chiều cao vùng', 0.1, 5000), cotCao: cot(v.cotCao, 'cột chiều cao'), heSo: so(v.heSo ?? 1, 'hệ số chiều cao', 0.001, 1000) };
  return JSON.parse(JSON.stringify(ra));
}
/** Đánh dấu cột nào làm đổi hình khi sửa (đường kính ống, chiều cao khối), theo loại hình có trong lớp. */
export function danhDauCot(cot, cv, loai) {
  return cot.map(({ duongKinh, chieuCao, ...c }) => ({ ...c,
    ...(loai.includes('duong') && c.ten === cv.duong.cotDuongKinh ? { duongKinh: true } : {}),
    ...(loai.includes('vung') && cv.vung.kieu === 'khoi' && c.ten === cv.vung.cotCao ? { chieuCao: cv.vung.heSo } : loai.includes('diem') && cv.diem.kieu === 'khoi' && c.ten === cv.diem.cotCao ? { chieuCao: true } : {}) }));
}

/** Vật liệu của ô theo cách vẽ. Lớp toàn vùng phẳng thì trong suốt một phần để còn thấy bản đồ nền bên dưới. */
export const vatLieuCua = (cv, loai) => (loai.length === 1 && loai[0] === 'vung' && cv.vung.kieu === 'mat' ? { ten: 'them-mat', haiMat: true, doNham: 1, doDuc: 0.6 } : { ten: 'them' });

const duong = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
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

/** `geometry` GeoJSON, `tt` thuộc tính, `cv` cách vẽ đã kiểm, `toXY` kinh vĩ → mét, `nang`: nâng thêm (m). → các cột hình của Kho.ghi. Hình rỗng hoặc hỏng → Error. */
export function veHinh(geometry, tt, cv, toXY, nang = 0) {
  const loai = loaiHinh(geometry?.type);
  if (!loai) throw new Error(geometry ? `chưa vẽ được loại hình ${geometry.type}` : 'không có hình');
  const nhieu = geometry.type.startsWith('Multi') ? geometry.coordinates : [geometry.coordinates], xy = p => { const [x, y] = toXY(p[0], p[1]); if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('toạ độ không phải là số'); return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]; };
  let h, truc = null;
  if (loai === 'diem') {
    const { kieu, rong, cotCao } = cv.diem, cao = duong(tt[cotCao]) ?? cv.diem.cao, ds = nhieu.map(xy), k = rong / 2;
    truc = ds.map(([x, y]) => [[x, y, nang + cao]]);
    if (kieu === 'khoi') { const [a, ...b] = ds.map(([x, y]) => ({ vanh: [[x - k, y - k], [x + k, y - k], [x + k, y + k], [x - k, y + k]] })); h = khoi(a.vanh, nang + cao, nang, { them: b }); } else h = luoi(gopTg(ds.map(([x, y]) => (kieu === 'tru' ? hinhTru([x, nang, -y], [x, nang + cao, -y], k, 12) : ghim(x, y, cao, nang)))));
  } else if (loai === 'duong') {
    truc = nhieu.map(d => d.map(p => [...xy(p), nang + cv.duong.cao]).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.005)).filter(d => d.length >= 2);
    if (!truc.length) throw new Error('đường ngắn hơn 5 mm');
    h = ong(truc, (duong(tt[cv.duong.cotDuongKinh]) ?? cv.duong.banKinh * 2000) / 2000);
  } else {
    const phan = nhieu.map(p => { const [ngoai, ...lo] = p.map(r => donVanh(r.map(xy))); return ngoai && { vanh: ngoai, lo: lo.filter(Boolean) }; }).filter(Boolean);
    if (!phan.length) throw new Error('vùng không đủ ba đỉnh');
    const { kieu, cotCao, heSo } = cv.vung, cao = kieu === 'khoi' ? (duong(tt[cotCao]) != null ? tt[cotCao] * heSo : cv.vung.cao) : CAO_MAT;
    h = khoi(phan[0].vanh, nang + cao, nang + (kieu === 'khoi' ? 0 : CAO_MAT), { lo: phan[0].lo, them: phan.slice(1) });
  }
  return { ...h, ...doHinh(h), truc };
}
