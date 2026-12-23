// Tệp tải lên + lựa chọn của người dùng → lớp trong kho. Hình gốc (GeoJSON, kinh vĩ độ) giữ trong kho nên sau này đổi cách vẽ không cần tệp nữa.
import { cacLop, docHienHanh, docLop, napLop } from '../kho/lop.mjs';
import { voiKho, khongDau } from '../kho/tra-dong.mjs';
import { danhDauCot, kiemCachVe, vatLieuCua, veHinh } from '../kho/ve-hinh.mjs';
import { docThu, giaTri, hinhGon, moTep } from './doc-tep.mjs';
import { layHe } from './he-toa-do.mjs';

/** Tên lớp → mã dùng trong địa chỉ, chưa có trong `daCo`: 'Camera an ninh' → 'camera-an-ninh'. */
export function maTuTen(ten, daCo = []) {
  const goc = khongDau(ten).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || 'lop', co = new Set(daCo);
  let ma = goc;
  for (let k = 2; co.has(ma); k++) ma = `${goc}-${k}`;
  return ma;
}
/** Giá trị cột mã → khoá: dùng được làm một đoạn địa chỉ. */
export const khoaTu = v => { const s = String(v).trim().replace(/[\\/\u0000-\u001f]+/g, '-').slice(0, 200); return s === '.' || s === '..' ? `_${s}` : s; };

/** Cách vẽ gợi ý theo loại hình và tên cột của tệp: cột số tầng hoặc chiều cao → khối, cột đường kính → ống đúng cỡ, cột cao độ hoặc Z → đặt đúng độ cao. */
export function cachVeGoiY({ goiY, cot }) {
  const ten = cot.map(c => c.ten);
  return kiemCachVe({ vung: goiY.cao ? { kieu: 'khoi', cao: 6, cotCao: goiY.cao.cot, heSo: goiY.cao.heSo } : {}, duong: goiY.duongKinh ? { cotDuongKinh: goiY.duongKinh } : {}, diem: goiY.gieng ? { kieu: 'gieng', cao: 1.5, ...goiY.gieng } : goiY.cao?.heSo === 1 ? { cotCao: goiY.cao.cot } : {}, ...(goiY.doCao ? { doCao: goiY.doCao } : {}) }, ten);
}

/** Cách vẽ cũ dùng cho tệp mới: bỏ những phần dựa vào cột không còn trong tệp (`ten`: các cột đang có). */
export function giuCot(cv, ten) {
  const ra = Object.fromEntries(Object.entries(cv).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([c, v]) => !c.startsWith('cot') || ten.includes(v)))]));
  if (ra.doCao?.nguon === 'cot' && !ra.doCao.cot) delete ra.doCao;
  return ra;
}

/**
 * Nạp tệp thành lớp mới, hoặc thay dữ liệu của lớp đã có (`thay`). `chon`: { ma, ten, mau, cachVe, cotKhoa | null: tự đánh số, cotTen | null, boLoi: bỏ qua dòng lỗi,
 * he, daoTruc, trong, cotX, cotY, cotHinh, ngam }. Có dòng lỗi mà không `boLoi` → Error nêu dòng, không ghi gì. → { ma, so, boQua }
 */
export async function napTep(da, tep, chon, { thay = false, tenTep = null, nguoi = null, log = () => {} } = {}) {
  const cu = thay ? await docLop(da, chon.ma) : null, { trong, cotX, cotY, cotHinh } = chon, { lon, lat } = da.cauHinh.goc;
  if (cu && !cu.cachVe) throw new Error(`lớp ${chon.ma} lấy từ bản dựng, chưa thay dữ liệu bằng tệp được`);
  const thu = docThu(tep, { tam: [lon, lat], he: chon.he, daoTruc: chon.daoTruc, trong, cotX, cotY, cotHinh });
  if (thu.nhieu) throw new Error(`tệp zip có ${thu.nhieu.length} lớp, phải chọn một: ${thu.nhieu.join(', ')}`);
  if (thu.thieuToaDo) throw new Error('chưa biết cột nào là toạ độ');
  if (!thu.tong) throw new Error(`tệp không có đối tượng nào dùng được${thu.loi.ds[0] ? ` (${thu.donVi} ${thu.loi.ds[0].so}: ${thu.loi.ds[0].loi})` : ''}`);
  if (thu.he.hong) throw new Error(`${thu.he.hong} đối tượng nằm ngoài Trái đất với hệ toạ độ này, chọn lại hệ toạ độ`);
  const bao = ds => `${ds.slice(0, 5).map(l => `${thu.donVi} ${l.so}: ${l.loi}`).join('; ')}${ds.length > 5 ? '…' : ''}`;
  if (thu.loi.so && !chon.boLoi) throw new Error(`${thu.loi.so} dòng lỗi. ${bao(thu.loi.ds)}`);
  log(`đọc được ${thu.tong} đối tượng, hệ toạ độ ${layHe(thu.he.ma).ten}`);

  const ten = thu.cot.map(c => c.ten), kiemCot = (c, y) => { if (c != null && !ten.includes(c)) throw new Error(`${y}: tệp không có cột "${c}"`); return c ?? null; };
  const cotKhoa = kiemCot(chon.cotKhoa === undefined ? (cu ? cu.nguon.cotKhoa : thu.goiY.khoa) : chon.cotKhoa, 'cột mã'), cotTen = kiemCot(chon.cotTen === undefined ? (cu ? (ten.includes(cu.cotTen) ? cu.cotTen : null) : thu.goiY.ten) : chon.cotTen, 'cột tên');
  const loaiHinh = Object.entries(thu.loaiHinh).flatMap(([k, n]) => (n ? [k] : []));
  // thay dữ liệu: giữ cách vẽ cũ, bỏ phần dựa vào cột không còn trong tệp mới
  const cachVe = kiemCachVe(chon.cachVe ?? (cu ? giuCot(cu.cachVe, ten) : cachVeGoiY(thu)), ten);
  const cot = danhDauCot(thu.cot.map(c => ({ ten: c.ten, kieu: c.kieu, ...(c.ten === cotKhoa ? { chiDoc: true } : {}) })), cachVe, loaiHinh);
  const cauHinh = {
    ma: chon.ma, ten: cu?.ten ?? String(chon.ten ?? '').trim(), nhom: cu?.nhom ?? 'them', mau: chon.mau ?? cu?.mau ?? '#e5484d', loaiHinh, cachVe, cotTen: cotTen ?? undefined, cot, ngam: (chon.ngam ?? cu?.ngam) === true || undefined,
    phan: [{ ma: chon.ma, trangThai: 'da-lam', vatLieu: vatLieuCua(cachVe, loaiHinh) }],
    bang: { ten: 'dt', cot: { khoa: 'STRING', ...(cotTen ? { ten: 'STRING' } : {}) }, ...(cotTen ? { tu: { ten: cotTen } } : {}), khoa: { cot: 'khoa', dau: '' } },
    nguon: { tep: tenTep, kieu: thu.kieu, he: thu.he.ma, cotKhoa, ...(thu.coCao ? { coCao: true } : {}), luc: new Date().toISOString(), nguoi },
  };
  if (!cauHinh.ten || cauHinh.ten.length > 120) throw new Error('tên lớp phải có từ 1 đến 120 ký tự');
  if (!/^#[0-9a-f]{6}$/i.test(cauHinh.mau)) throw new Error('màu phải có dạng #rrggbb');

  const doiHe = layHe(thu.he.ma).doi, doi = thu.he.daoTruc ? (a, b) => doiHe(b, a) : doiHe, tenTheoGoc = new Map(thu.cot.map(c => [c.goc ?? c.ten, c])), loi = [], N = moTep(tep, { trong, cotX, cotY, cotHinh });
  const ds = (function* () {
    for (const d of N.doc()) {
      if (d.loi) { loi.push(d); continue; } // đã báo lúc đọc thử
      let o;
      try {
        const tt = {};
        for (const [k, v] of Object.entries(d.tt)) { const c = tenTheoGoc.get(k), x = giaTri(v, c.kieu, N.phay); if (x !== null) tt[c.ten] = x; }
        const hinh = hinhGon(d.geometry, doi, { z: thu.coCao }), khoa = cotKhoa ? khoaTu(tt[cotKhoa] ?? '') : `${chon.ma}-${d.so}`;
        if (!khoa) throw new Error(`cột mã "${cotKhoa}" để trống`);
        o = { khoa, phan: 0, tt, hinh, ...veHinh(hinh, tt, cachVe, da.he) };
      } catch (e) { loi.push({ so: d.so, loi: e.message }); if (loi.length > 1000 || !chon.boLoi) throw new Error(`${thu.donVi} ${d.so}: ${e.message}`); continue; }
      yield o;
    }
  })();
  const { so } = await napLop(da, cauHinh, ds, { nhatKy: cu ? await voiKho(da, chon.ma, k => k.nhatKy()) : [] });
  log(`ghi ${so} đối tượng vào kho${loi.length ? `, bỏ qua ${loi.length} dòng lỗi` : ''}`);
  return { ma: chon.ma, so, boQua: loi.slice(0, 50) };
}

/** Mọi mã không được đặt cho lớp mới: lớp đang có trong kho, lớp nền và các lớp tile của bản dựng. */
export async function maDaDung(da, meta = null) {
  const H = await docHienHanh(da);
  return [...new Set([...await cacLop(da), ...Object.keys(meta?.layers ?? {}), ...Object.keys(H?.tile ?? {})])];
}
