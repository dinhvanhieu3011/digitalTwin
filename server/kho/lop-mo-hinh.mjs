// Lớp mô hình 3D (spec mục 19.4): mỗi vật một dòng trong kho, chỉ ghi "mô hình nào, đặt ở đâu"; tệp hình dựng một lần (mo-hinh.mjs), nhiều vật dùng chung. Chỗ đặt nằm ở mục lục nên
// dời, xoay, đổi cỡ không phải dựng lại gì. Phần tính toán ở đây thuần, việc ghi nằm ở lop.mjs.
//   ghi_chu 'mo-hinh' của kho: { mã: { ten, hop, tamGiac, muc: [{ ten: tệp trong o/, saiSo, tamGiac, bytes, br }] xa → gần, nguon } }
//   cột `dang` của một vật: { mh: mã mô hình, vt: [x Đông, y Bắc, cao trong cảnh], huong, tiLe, lat, kieuCao: 'dat' | 'cach-dat' | 'moc', soCao }
import * as THREE from 'three';
import { hopDat, maTranDat } from './dat-mo-hinh.mjs';

const tron = (v, k) => Math.round(v * k) / k, mm = v => tron(v, 1000);
export const docDat = d => JSON.parse(Buffer.from(d.dang).toString('utf8'));

/** Cấu hình của một lớp mô hình mới. Bốn cột cuối chép từ chỗ đặt để xem trong bảng; đổi bằng cách dời vật. */
export const cauHinhMoHinh = ({ ma, ten, mau }) => ({
  ma, ten, nhom: 'them', mau: /^#[0-9a-f]{6}$/i.test(mau ?? '') ? mau : '#4f8ef7', loaiHinh: ['mo-hinh'], moHinh: true, cotTen: 'ten',
  cot: [{ ten: 'ten', nhan: 'Tên', kieu: 'chu', batBuoc: true }, { ten: 'loai', nhan: 'Loại', kieu: 'chu' }, { ten: 'ghiChu', nhan: 'Ghi chú', kieu: 'chu' }, { ten: 'moHinh', nhan: 'Tệp mô hình', kieu: 'chu', chiDoc: true }, { ten: 'viTri', nhan: 'Vị trí', kieu: 'chu', chiDoc: true },
    { ten: 'caoDo', nhan: 'Cao độ chân (m)', kieu: 'so', chiDoc: true }, { ten: 'huong', nhan: 'Hướng (độ)', kieu: 'so', chiDoc: true }, { ten: 'tiLe', nhan: 'Cỡ (lần)', kieu: 'so', chiDoc: true }],
  phan: [{ ma, trangThai: 'da-lam', vatLieu: { ten: 'mo-hinh' } }], bang: { ten: 'dt', cot: { khoa: 'STRING' }, khoa: { cot: 'khoa', dau: '' } },
});

const caoCua = ({ kieuCao, soCao, vt: [x, y] }, he) => mm(kieuCao === 'moc' ? soCao - (he.caoDoGoc ?? 0) : he.matDat(x, y) + (kieuCao === 'dat' ? 0 : soCao));
/**
 * Chỗ đặt mới từ chỗ đặt cũ `cu` (null: vật mới) và phần đổi `moi`: { ll?: [kinh, vĩ], huong?, tiLe?, lat?, kieuCao?, soCao? }, `dich`: [x Đông, y Bắc, cao] dời thêm (m).
 * Cao độ tính lại từ mặt đất tại chỗ mới. Sai → Error nêu đúng chỗ.
 */
export function tinhDat(cu, moi = {}, he, dich = null) {
  const d = { vt: [0, 0, 0], huong: 0, tiLe: 1, lat: 0, kieuCao: 'dat', soCao: 0, ...cu }, so = (v, ten, a, b) => { if (typeof v !== 'number' || !(v >= a && v <= b)) throw new Error(`${ten} phải là số từ ${a} đến ${b}`); return v; };
  if (moi.huong !== undefined) d.huong = tron(((so(moi.huong, 'hướng', -3600, 3600) % 360) + 360) % 360, 100) % 360;
  if (moi.tiLe !== undefined) d.tiLe = tron(so(moi.tiLe, 'cỡ', 0.001, 1000), 1e6);
  if (moi.lat !== undefined) { if (![0, 90, 180, 270].includes(moi.lat)) throw new Error('lật chỉ nhận 0, 90, 180, 270 độ'); d.lat = moi.lat; }
  if (moi.kieuCao !== undefined) { if (!['dat', 'cach-dat', 'moc'].includes(moi.kieuCao)) throw new Error('kiểu độ cao phải là một trong: dat, cach-dat, moc'); if (moi.kieuCao !== d.kieuCao) { d.kieuCao = moi.kieuCao; d.soCao = 0; } }
  if (moi.soCao !== undefined) d.soCao = mm(so(moi.soCao, 'độ cao', -1000, 9000));
  let [x, y] = d.vt;
  if (moi.ll !== undefined) { if (!Array.isArray(moi.ll) || moi.ll.length !== 2 || !moi.ll.every(Number.isFinite)) throw new Error('chỗ đặt phải là kinh độ, vĩ độ'); [x, y] = he.toXY(...moi.ll); }
  if (dich) { if (dich.length !== 3 || !dich.every(Number.isFinite)) throw new Error('độ dời phải là ba số: x Đông, y Bắc, cao (m)'); x += dich[0]; y += dich[1]; if (dich[2]) { if (d.kieuCao === 'dat') Object.assign(d, { kieuCao: 'cach-dat', soCao: 0 }); d.soCao = mm(d.soCao + dich[2]); } }
  if (!(Math.hypot(x, y) < 1e5)) throw new Error('chỗ đặt cách khu hơn 100 km, kiểm lại toạ độ');
  if (d.kieuCao === 'dat') d.soCao = 0;
  d.vt = [mm(x), mm(y), 0];
  d.vt[2] = caoCua(d, he);
  return d;
}
/** Vật → dòng ghi vào kho. `tt`: thuộc tính người dùng đặt; `k`: mô tả của mô hình. */
export function dongVat(khoa, tt, dat, k, he) {
  const h = hopDat(k.hop, dat), ll = he.toLL(dat.vt[0], dat.vt[1]), caoDo = tron(dat.vt[2] + (he.caoDoGoc ?? 0), 100);
  return { khoa, phan: 0, x: dat.vt[0], y: dat.vt[1], x0: h[0], y0: h[1], x1: h[2], y1: h[3], cao: h[5], co: mm(Math.max(h[2] - h[0], h[3] - h[1], h[5] - h[4])), nang: k.muc.at(-1).bytes, kieu: 'mo-hinh', dang: Buffer.from(JSON.stringify(dat)), o: 0,
    tt: { ...tt, moHinh: k.ten, viTri: `${ll[1].toFixed(6)}, ${ll[0].toFixed(6)}`, caoDo, huong: dat.huong, tiLe: dat.tiLe }, hinh: { type: 'Point', coordinates: [...ll.map(v => tron(v, 1e8)), caoDo] } };
}
/** Khoá chưa dùng, theo khoá gốc: 'tram-bom', 'tram-bom_2' → 'tram-bom_3'. Gạch dưới chỉ dùng cho bản sao, nên 'nha-so-9' không bị hiểu là bản sao thứ chín. */
export function khoaMoi(goc, coRoi) { if (!coRoi(goc)) return goc; const g = goc.replace(/_\d+$/, ''); for (let n = 2; ; n++) if (!coRoi(`${g}_${n}`)) return `${g}_${n}`; }
/** Tên của bản sao có khoá `khoa`: 'Nhà số 9' → 'Nhà số 9 (2)'. */
export const tenBanSao = (ten, khoa) => `${ten.replace(/ \(\d+\)$/, '')} (${/_(\d+)$/.exec(khoa)[1]})`;

// ---------------- mục lục ----------------
const O_NHO = 350, MOI_O = 120, NHIEU = 64, SAI_SO_GOC = 1e5; // quá 64 vật thì gom theo ô, mỗi ô chừng 120 vật, để khỏi xét từng vật ngoài tầm nhìn
const gop = (a, b) => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3]), Math.min(a[4], b[4]), Math.max(a[5], b[5])] : b);
/**
 * Cây tile. `ds`: [{ khoa, …chỗ đặt }], `kieu`: { mã: mô tả mô hình }. Mỗi vật một nhánh: tile trống mang `transform` (nhỏ hơn hai điểm màn hình thì không tải gì) → mức xa → mức vừa → mức gần,
 * mức sau thay mức trước. `extras.khoa` ở tile có hình: bấm vào biết là vật nào. `geometricError` theo mét của mô hình, chưa nhân cỡ: chuẩn 3D Tiles quy định `transform` tự nhân.
 * → { goc: tile gốc, hop }
 */
export function cayMoHinh(ds, kieu, he) {
  const vat = ds.map(d => { const k = kieu[d.mh]; if (!k) throw new Error(`vật ${d.khoa} dùng mô hình ${d.mh} không có trong kho`); return { d, k, hop: hopDat(k.hop, d), D: Math.max(k.hop[3] - k.hop[0], k.hop[4] - k.hop[1], k.hop[5] - k.hop[2]) }; });
  const hop = vat.reduce((s, v) => gop(s, v.hop), null), T0 = he.dat((hop[0] + hop[2]) / 2, (hop[1] + hop[3]) / 2);
  const nhanh = ({ d, k, D }) => {
    const [x, y, cao] = d.vt, M = new THREE.Matrix4().fromArray(maTranDat(k.hop, d)), dich = (a, b, c) => new THREE.Matrix4().makeTranslation(a, b, c).multiply(M), h = k.hop, r = v => tron(v, 1e3);
    const transform = he.phang ? dich(x, y, cao).toArray().map((v, i) => tron(v, i < 12 ? 1e12 : 1e4)) : he.tuongDoi(new THREE.Matrix4().fromArray(he.dat(x, y)).multiply(dich(0, 0, cao)).toArray(), T0);
    const boundingVolume = { box: [r((h[0] + h[3]) / 2), r(-(h[2] + h[5]) / 2), r((h[1] + h[4]) / 2), r((h[3] - h[0]) / 2 + 0.01), 0, 0, 0, r((h[5] - h[2]) / 2 + 0.01), 0, 0, 0, r((h[4] - h[1]) / 2 + 0.01)] };
    const con = k.muc.reduceRight((sau, m) => ({ boundingVolume, geometricError: tron(m.saiSo, 1e4), refine: 'REPLACE', content: { uri: `../../o/${m.ten}` }, extras: { khoa: d.khoa }, ...(sau ? { children: [sau] } : {}) }), null);
    return { transform, boundingVolume, geometricError: tron(D / 2, 1e4), refine: 'ADD', children: [con] };
  };
  let children = vat.map(nhanh);
  if (vat.length > NHIEU) {
    const o = new Map(), canh = Math.max(O_NHO, Math.sqrt((hop[2] - hop[0]) * (hop[3] - hop[1]) * MOI_O / vat.length));
    vat.forEach((v, i) => { const m = `${Math.floor(v.d.vt[0] / canh)},${Math.floor(v.d.vt[1] / canh)}`; (o.get(m) ?? o.set(m, []).get(m)).push(i); });
    children = [...o.values()].map(ds => ({ boundingVolume: he.vung(ds.reduce((s, i) => gop(s, vat[i].hop), null)), geometricError: tron(Math.max(...ds.map(i => vat[i].D * Math.max(1, vat[i].d.tiLe))) * 0.55, 1e3), refine: 'ADD', children: ds.map(i => children[i]) }));
  }
  return { goc: { transform: T0, boundingVolume: he.vung(hop), geometricError: SAI_SO_GOC, refine: 'ADD', children }, hop };
}
