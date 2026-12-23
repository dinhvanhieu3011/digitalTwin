// Nhập các lớp quản lý được của một bản dựng (v<N> đã tối ưu, server/tiles/toi-uu.mjs) vào kho: 7 mạng ngầm và lô đất. Hình lấy từ ô thô, thuộc tính và
// đường tim lấy từ danh mục lớp, hồ sơ tài sản của chính bản đó, nên không cần dữ liệu IFC gốc. Lớp nền đặc thù (đường, công trình, cây, kè) vẫn dùng bản dựng.
import fs from 'node:fs/promises';
import path from 'node:path';
import { BO_MON, TEN_LOAI } from '../../src/xem/che-do-nhin.js';
import { getIO } from '../tiles/gltf-out.mjs';
import { BO_MON_LOP } from '../tiles/ha-tang-doc.mjs';
import { HA_TANG_FEATURES } from '../tiles/layer-ha-tang.mjs';
import { heToaDo } from './toa-do.mjs';
import { doHinh, luoi, ong, tamGiac } from './hinh.mjs';

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const O_THO = /^t-[0-9-]+\.glb$/;
const LECH_ONG = 0.03; // m: hình sinh từ đường tim lệch hình trong ô thô quá mức này thì giữ hình có sẵn

/** Bảng thuộc tính đầu tiên của GLB → mảng hàng, theo đúng kiểu khai trong tệp. */
function docBang(root) {
  const ext = root.getExtension('EXT_structural_metadata'), t = ext?.listPropertyTables()[0];
  if (!t) return [];
  const cls = ext.getSchema().getClass(t.getClass()), rows = Array.from({ length: t.getCount() }, () => ({}));
  for (const k of cls.listPropertyKeys()) {
    const c = cls.getProperty(k), p = t.getProperty(k), chu = c.getType() === 'STRING';
    if (!p) { rows.forEach(r => { r[k] = c.getDefault() ?? (chu ? '' : 0); }); continue; }
    const v = Buffer.from(p.getValues()), o = chu && Buffer.from(p.getStringOffsets());
    rows.forEach((r, i) => { r[k] = chu ? v.toString('utf8', o.readUInt32LE(i * 4), o.readUInt32LE(i * 4 + 4)) : c.getComponentType() === 'INT32' ? v.readInt32LE(i * 4) : v.readFloatLE(i * 4); });
  }
  return rows;
}
/** Tách ô thô của các lớp tile `cac` thành từng đối tượng: Map khoá → { hang, lop, mau, tg: Float32Array tam giác (toạ độ cảnh) }. */
export async function tachDoiTuong(dir, cac, cotKhoa) {
  const io = await getIO(), M = new Map();
  for (const lop of cac) for (const f of (await fs.readdir(path.join(dir, lop)).catch(() => [])).filter(x => O_THO.test(x)).sort()) {
    const root = (await io.readBinary(await fs.readFile(path.join(dir, lop, f)))).getRoot(), hang = docBang(root), e = [];
    for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const a = p.getAttribute('POSITION'), c = p.getAttribute('COLOR_0'), fid = p.getAttribute('_FEATURE_ID_0'), ix = p.getIndices(), W = node.getWorldMatrix();
      if (!fid || !ix) continue;
      for (let i = 0; i < ix.getCount(); i += 3) {
        const v0 = ix.getScalar(i), h = hang[fid.getScalar(v0)], k = h[cotKhoa];
        let d = M.get(k);
        if (!d) M.set(k, d = { hang: h, lop, mau: c ? [...c.getElement(v0, [])].slice(0, 3) : null, tg: [] });
        for (let j = 0; j < 3; j++) { a.getElement(ix.getScalar(i + j), e); for (let q = 0; q < 3; q++) d.tg.push(W[q] * e[0] + W[4 + q] * e[1] + W[8 + q] * e[2] + W[12 + q]); }
      }
    }
  }
  for (const d of M.values()) d.tg = Float32Array.from(d.tg);
  return M;
}
/** Hai hình cùng số tam giác và mọi đỉnh của `a` nằm cách một đỉnh của `b` không quá `lech` m? */
export function trungHinh(a, b, lech) {
  if (a.length !== b.length) return false;
  const o = new Map(), O = 0.25, khoa = (x, z) => `${x},${z}`;
  for (let i = 0; i < b.length; i += 3) { const k = khoa(Math.round(b[i] / O), Math.round(b[i + 2] / O)); if (!o.has(k)) o.set(k, []); o.get(k).push(i); }
  for (let i = 0; i < a.length; i += 3) {
    const x = Math.round(a[i] / O), z = Math.round(a[i + 2] / O);
    let co = false;
    for (let u = -1; u <= 1 && !co; u++) for (let v = -1; v <= 1 && !co; v++) co = (o.get(khoa(x + u, z + v)) ?? []).some(j => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]) <= lech);
    if (!co) return false;
  }
  return true;
}

const chiDoc = true, minhHoa = true;
/** Cột tra cứu của một mạng: sửa ở kho thì đổi theo trong ô (`hang`) và hồ sơ trên trang (`hoSo`). `nhan`, `nhanChon`: chữ hiện trong trang quản lý. */
const cotMang = coBoMon => [
  { ten: 'khoa', nhan: 'Mã', kieu: 'chu', chiDoc }, ...(coBoMon ? [{ ten: 'boMon', nhan: 'Bộ môn', kieu: 'chu', chiDoc }] : []), { ten: 'loai', nhan: 'Loại', kieu: 'chu', chiDoc, nhanChon: TEN_LOAI },
  { ten: 'ten', nhan: 'Tên', kieu: 'chu', hang: 'ten_loai', hoSo: ['muc.t'] },
  { ten: 'trangThai', nhan: 'Thi công', kieu: 'chu', chon: ['da-lam', 'dang-lam', 'chua-lam'], nhanChon: { 'da-lam': 'Đã làm', 'dang-lam': 'Đang làm', 'chua-lam': 'Chưa làm' }, batBuoc: true, hang: 'trang_thai', hoSo: ['muc.s'] },
  { ten: 'dn', nhan: 'Đường kính (mm)', kieu: 'so', hang: 'dn', duongKinh: true, hoSo: ['chiTiet.dn'] },
  { ten: 'vatLieu', nhan: 'Vật liệu', kieu: 'chu', hang: 'vat_lieu', hoSo: ['chiTiet.vatLieu'] },
  { ten: 'daiM', nhan: 'Dài (m)', kieu: 'so', chiDoc },
  { ten: 'tinhTrang', nhan: 'Tình trạng', kieu: 'chu', chon: ['tot', 'can-kiem-tra', 'qua-han', 'chua-lap'], nhanChon: { tot: 'Tốt', 'can-kiem-tra': 'Cần kiểm tra', 'qua-han': 'Quá hạn', 'chua-lap': 'Chưa lắp' }, hoSo: ['muc.tt', 'chiTiet.hoSo.tinhTrang'], minhHoa },
  { ten: 'ngayLapDat', nhan: 'Ngày lắp', kieu: 'chu', hoSo: ['muc.n', 'chiTiet.hoSo.ngayLap'], minhHoa },
  { ten: 'hanBaoTri', nhan: 'Hạn bảo trì', kieu: 'chu', hoSo: ['muc.h', 'chiTiet.hoSo.hanKeTiep'], minhHoa },
];
const phanMang = ma => [
  { ma: `ngam-${ma}`, trangThai: 'da-lam', khi: { trangThai: ['da-lam'] }, vatLieu: { ten: 'ngam', haiMat: true } },
  { ma: `qh-${ma}`, trangThai: 'quy-hoach', vatLieu: { ten: 'ngam-qh', haiMat: true } },
];

/**
 * Đọc bản dựng `<dataRoot>/tiles/<duAn>/<ban>` → { cauHinh: cấu hình dự án, lop: [{ cauHinh, ds, tomTat }] }. `ban` bỏ trống: bản đang dùng.
 */
export async function docBanDung(dataRoot, duAn, ban) {
  const dir = path.join(dataRoot, 'tiles', duAn), ten = ban ?? `v${(await docJson(path.join(dir, 'hien-hanh.json'))).rev}`, goc = path.join(dir, ten), meta = await docJson(path.join(goc, 'meta.json'));
  if (meta.dang !== 2) throw new Error(`bản ${ten} chưa qua bước tối ưu: chạy npm run tiles:toi-uu trước`);
  const tho = path.join(dir, meta.tho);
  if (!await fs.stat(tho).then(s => s.isDirectory(), () => false)) throw new Error(`thiếu ô thô ${meta.tho} trên máy này, cần nó để tách từng đối tượng`);
  const caoDoGoc = meta.caoDoGoc ?? 0, he = heToaDo({ goc: meta.goc, phang: true });
  const { lop: danhMuc } = await docJson(path.join(goc, 'lop.json'));
  const cauHinh = { ten: danhMuc.ten ?? duAn, goc: meta.goc, doCao: (meta.caoDo?.geoidN ?? 0) + (meta.caoDo?.sanNen ?? 0), phang: true, caoDoGoc, khu: [...he.toXY(meta.vung.tay, meta.vung.nam), ...he.toXY(meta.vung.dong, meta.vung.bac)], nguon: { ban: ten, tho: meta.tho } };
  const doiTuong = async ma => (await docJson(path.join(goc, 'doi-tuong', `${ma}.geojson`)).catch(e => { if (e.code === 'ENOENT') return { features: [] }; throw e; })).features;
  const lop = [];

  for (const { ma, nhan, mau } of BO_MON) {
    const phan = phanMang(ma), tep = BO_MON_LOP[ma], hinh = await tachDoiTuong(tho, phan.map(p => p.ma), 'ma');
    const ct = Object.assign({}, ...await Promise.all(tep.map(b => docJson(path.join(goc, 'tai-san', `chi-tiet-${b}.json`)).catch(() => ({}))))), ds = [], tomTat = { ong: 0, hinhSan: 0, chiHoSo: 0 };
    const hoSo = new Map((await doiTuong(ma)).map(f => [f.id, f]));
    for (const [maDt, { hang, lop: lopTile, tg }] of hinh) {
      const khoa = `ifc:${maDt}`, f = hoSo.get(khoa), c = ct[khoa] ?? {};
      const truc = Array.isArray(c.truc) ? c.truc.map(d => d.map(([x, y, z]) => [x, y, Math.round((z - caoDoGoc) * 1000) / 1000])) : null;
      let h = truc && ong(truc, c.banKinh ?? (c.dn > 0 ? c.dn / 2000 : 0));
      if (h && trungHinh(tamGiac(h), tg, LECH_ONG)) tomTat.ong++; else { h = luoi(tg); tomTat.hinhSan++; }
      ds.push({ khoa, phan: phan.findIndex(p => p.ma === lopTile), ...h, ...doHinh(h, tg), truc, hang, tt: f?.properties ?? null, hinh: f?.geometry ?? null });
      hoSo.delete(khoa);
    }
    for (const [khoa, f] of hoSo) { // trụ cứu hoả, cột đèn…: hồ sơ thuộc mạng này, hình nằm ở lớp thiết bị hoặc cây và đèn
      const [x, y] = f.geometry ? he.toXY(...f.geometry.coordinates.flat(3).slice(0, 2)) : [0, 0];
      ds.push({ khoa, phan: -1, x, y, x0: x, y0: y, x1: x, y1: y, cao: 0, co: 0, nang: 0, kieu: 'khong', dang: Buffer.alloc(0), tt: f.properties, hinh: f.geometry });
      tomTat.chiHoSo++;
    }
    if (!hinh.size) continue;
    lop.push({ ds, tomTat, cauHinh: { ma, ten: nhan, nhom: 'ngam', mau, phan, bang: { ten: HA_TANG_FEATURES.name, cot: { ...HA_TANG_FEATURES.types }, khoa: { cot: 'ma', dau: 'ifc:' } }, cotTen: 'ten', cot: cotMang(tep.length > 1), cotCaoDay: 'cao_do_day', hoSo: [...tep] } });
  }

  const lo = await tachDoiTuong(tho, ['lo'], 'ma_lo'), hoSoLo = new Map((await doiTuong('lo')).map(f => [f.id, f]));
  if (lo.size) lop.push({
    tomTat: { hinhSan: lo.size },
    ds: Array.from(lo, ([khoa, { hang, mau, tg }]) => { const h = luoi(tg), f = hoSoLo.get(khoa); return { khoa, phan: 0, ...h, ...doHinh(h, tg), mau, hang, tt: f?.properties ?? { khoa }, hinh: f?.geometry ?? null }; }),
    cauHinh: {
      ma: 'lo', ten: 'Lô đất', nhom: 'mat-bang', phan: [{ ma: 'lo', trangThai: 'da-lam', vatLieu: { ten: 'lo', doNham: 1 } }],
      bang: { ten: 'lo', cot: { ma_lo: 'STRING', loai_dat: 'STRING', mat_do: 'FLOAT32', tang_cao: 'INT32' }, khoa: { cot: 'ma_lo', dau: '' } },
      cot: [{ ten: 'khoa', nhan: 'Mã lô', kieu: 'chu', chiDoc }, { ten: 'loai', nhan: 'Loại đất', kieu: 'chu', hang: 'loai_dat' }, { ten: 'dienTichM2', nhan: 'Diện tích (m²)', kieu: 'so', chiDoc }, { ten: 'matDo', nhan: 'Mật độ', kieu: 'so', hang: 'mat_do' }, { ten: 'tangCao', nhan: 'Tầng cao', kieu: 'so', hang: 'tang_cao' }],
    },
  });
  return { cauHinh, lop };
}
