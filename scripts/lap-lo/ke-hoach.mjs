// Kế hoạch lấp lô xây dựng trống (hàm thuần — không đọc/ghi tệp). CLI: lap-lo-trong.mjs.
//   keHoachLapLo(canh, thuVien, { hienTrang }) → [{ ma, loId, tries, hienTrang, quyTac }]; lô không có mẫu nào trong thư viện: { ma, loId, tries: [], hienTrang, lyDo } (không quyTac)
//   ganVaoDuLieu({ congTrinh, thuVien }, ketQua) → { congTrinh', thuVien' } (chỉ thêm; không đụng mục cũ)
import { createHash } from 'node:crypto';
import { factoryClassesFor, FACTORY_TEMPLATES, assetByName, fittedName } from './fit-template-lib.mjs';

/** 17 lô trống đã xem ảnh vệ tinh (2026-12-14): da-san-lap = đất đã san lấp, trống; chua-gpmb = đầm nuôi / làng / rừng. */
export const HIEN_TRANG = {
  'CN-L-03': 'da-san-lap', 'CN-L-04': 'da-san-lap', 'CN-M-03': 'da-san-lap', 'CN-M-07': 'da-san-lap',
  'CN-S-09': 'da-san-lap', 'CN-S-10': 'da-san-lap', 'CN-S-11': 'da-san-lap', 'CN-S-12': 'da-san-lap',
  'CN-XL-01': 'chua-gpmb', 'CN-XL-02': 'chua-gpmb', 'CN-XL-03': 'chua-gpmb', 'CN-XL-04': 'chua-gpmb', 'CN-L-01': 'chua-gpmb',
  'HT-03': 'chua-gpmb', 'HT-05': 'chua-gpmb', 'CC-02': 'chua-gpmb', 'CC-03': 'chua-gpmb',
};
/** Lô đặc biệt → mẫu (tên thư viện). null: để trống — CC-02/03 chủ dự án báo "Nhà điều hành Amata" sai (2026-12-15), chờ chọn mẫu khu dịch vụ. */
export const MAU_DAC_BIET = {
  'HT-03': 'Trạm bơm nước thô', 'HT-05': 'Trạm cấp nước sạch', 'CC-02': null, 'CC-03': null,
};
const CHO_CHU_DU_AN = 'để trống — chờ chủ dự án chọn mẫu khu dịch vụ (Nhà điều hành Amata bị báo sai 2026-12-15)';

const DAT_XD_MAC_DINH = ['DAT_SX_Congnghiep_HT', 'DAT_Dichvu_HT', 'DAT_HTKT_Hatangkhac_HT'];

/** Lô đã có chỗ đặt: thuocTinh.lo === mã hoặc `lo` chứa id lô. */
export const coChoDat = (lot, congTrinh) => (congTrinh || []).some(c => c?.thuocTinh?.lo === lot.ma || (Array.isArray(c?.lo) && c.lo.includes(lot.id)));

/** quyTac theo mẫu thật sự dùng: xưởng → "khop-lo:<hạng>", còn lại → "lo-dac-biet:<mã>". */
export function quyTacOf(ma, mauGoc) {
  if (ma in MAU_DAC_BIET) return `lo-dac-biet:${ma}`;
  const h = /Xưởng mẫu (\w+)/.exec(mauGoc || '')?.[1];
  return h ? `khop-lo:${h}` : `lo-dac-biet:${ma}`;
}

export function keHoachLapLo(canh, thuVien, { hienTrang = HIEN_TRANG } = {}) {
  const xd = new Set(canh.duAn?.loXayDung?.length ? canh.duAn.loXayDung : DAT_XD_MAC_DINH);
  const out = [];
  for (const l of canh.lo || []) {
    if (!xd.has(l.chiTieu?.phanLop) || coChoDat(l, canh.congTrinh)) continue;
    const ma = String(l.ma ?? '');
    const ht = hienTrang[ma] ? { hienTrang: hienTrang[ma] } : {};
    if (MAU_DAC_BIET[ma] === null) { out.push({ ma, loId: l.id, tries: [], ...ht, lyDo: CHO_CHU_DU_AN }); continue; }
    const ten = MAU_DAC_BIET[ma] ? [MAU_DAC_BIET[ma]] : factoryClassesFor(ma).map(c => FACTORY_TEMPLATES[c]);
    const tries = ten.filter(t => assetByName(thuVien, t));
    // không có mẫu nào trong thư viện: vẫn trả về (tries rỗng + lyDo) để CLI báo, không bỏ lô im lặng
    if (!tries.length) { out.push({ ma, loId: l.id, tries: [], ...ht, lyDo: `thiếu mẫu trong thư viện: ${ten.join(', ') || 'không có mẫu nào cho lô này'}` }); continue; }
    out.push({ ma, loId: l.id, tries, ...ht, quyTac: quyTacOf(ma, tries[0]) });
  }
  return out.sort((a, b) => (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
}

const hex8 = s => createHash('sha1').update(s).digest('hex').slice(0, 8);

/**
 * Thêm mẫu + chỗ đặt cho từng kết quả khớp. ketQua[i] = { ma, loId, quyTac, hienTrang?, mauGoc, anh, sha, bytes, bbox, nodes, tris,
 * lon, lat, z, xoayMau, tiLeMau, cayMoi, boNha?, boCay?, day, ngayNhap }. Lô đã có chỗ đặt → bỏ qua (chạy lại không nhân đôi).
 * Thuần; rev của tệp có thêm mục tăng 1.
 */
export function ganVaoDuLieu({ congTrinh, thuVien }, ketQua) {
  const ct = congTrinh.ct.slice(), mh = thuVien.mh.slice();
  const mhIds = new Set(mh.map(a => a.id)), ctIds = new Set(ct.map(c => c.id));
  let nCt = 0, nMh = 0;
  for (const k of ketQua) {
    if (coChoDat({ id: k.loId, ma: k.ma }, ct)) continue;
    const ten = fittedName(k.mauGoc, k.ma);
    let a = mh.find(m => m.file === `${k.sha}.glb`);
    if (!a) {
      const id = 'mh-' + k.sha.slice(0, 8);
      if (mhIds.has(id)) throw new Error(`trùng id mẫu ${id} (${k.ma})`);
      a = { id, ten, loai: 'cong-trinh', file: `${k.sha}.glb`, anh: k.anh, bbox: k.bbox, heSo: 1, dungLuong: { goc: k.bytes, toiUu: k.bytes }, nodes: k.nodes, tris: k.tris, ngayNhap: k.ngayNhap, ghiChu: '' };
      mh.push(a); mhIds.add(id); nMh++;
    }
    const id = 'ct-' + hex8(`${k.ma}|${a.id}`);
    if (ctIds.has(id)) throw new Error(`trùng id chỗ đặt ${id} (${k.ma})`);
    ct.push({
      id, moHinh: a.id, ten, trangThai: 'da-dat', lon: k.lon, lat: k.lat, z: k.z, xoay: 0, tiLe: 1, lo: [k.loId],
      thuocTinh: {
        nguon: 'demo-tu-dong', quyTac: k.quyTac, thayLo: true, lo: k.ma, mau_goc: k.mauGoc, xoay_mau: k.xoayMau, tiLe_mau: k.tiLeMau,
        ...(k.boNha !== undefined ? { bo_nha: k.boNha } : {}), ...(k.boCay !== undefined ? { bo_cay: k.boCay } : {}),
        cay_moi: k.cayMoi, day: k.day, ...(k.hienTrang ? { hienTrang: k.hienTrang } : {}),
      },
      ngayTao: k.ngayNhap, ngaySua: k.ngayNhap,
    });
    ctIds.add(id); nCt++;
  }
  return {
    congTrinh: nCt ? { ...congTrinh, rev: (congTrinh.rev || 0) + 1, ct } : congTrinh,
    thuVien: nMh ? { ...thuVien, rev: (thuVien.rev || 0) + 1, mh } : thuVien,
  };
}
