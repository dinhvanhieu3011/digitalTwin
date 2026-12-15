// Sửa mô hình công trình sai / thiếu (chủ dự án, 2026-12-15) — hàm THUẦN (không đọc/ghi tệp). CLI: dung-lo-anh.mjs.
//   - 4 lô đặc biệt đã có GLB khớp lô trong thư viện (mẫu thật của chủ dự án): đổi moHinh của chỗ đặt hiện có sang mẫu đó;
//   - CC-02, CC-03 (Đất dịch vụ): bỏ chỗ đặt "Nhà điều hành Amata" (chủ dự án báo sai) — chờ chủ dự án chọn mẫu khu dịch vụ;
//   - bảng công trình đặc biệt: theo dõi moHinh (giữ ten / congNang / nguon chủ dự án sửa tay).

/** Lô đặc biệt → id mẫu GLB khớp lô đã có trong data/mo-hinh/thu-vien.json (tên mẫu kết thúc bằng " — <mã>"). */
export const MAU_SAN_CO = { 'HT-01': 'mh-776ef9ca', 'HT-06': 'mh-6fb479b2', 'HT-02': 'mh-e0ec0ba2', 'CC-01': 'mh-dc085b5a' };
/** Lô bỏ mô hình (để trống tới khi chủ dự án chọn). */
export const LO_BO_MO_HINH = ['CC-02', 'CC-03'];

/** Mẫu sẵn có cho lô đặc biệt `ma` (kiểm có trong thư viện và tên đúng lô) → mục thư viện; sai → ném. */
export function chonMauSanCo(ma, thuVien) {
  const id = MAU_SAN_CO[ma];
  if (!id) throw new Error(`lô ${ma}: không có mẫu sẵn có`);
  const a = (thuVien || []).find(m => m.id === id);
  if (!a) throw new Error(`lô ${ma}: mẫu ${id} thiếu trong thư viện`);
  if (!String(a.ten).endsWith(` — ${ma}`)) throw new Error(`lô ${ma}: tên mẫu ${id} "${a.ten}" không phải của lô này`);
  return a;
}

/** Cao độ đặt theo bbox mẫu: min(0, bbox.min[1] làm tròn cm) (như lap-lo-trong / dung-lo của tinymap). */
export function zTuBbox(bbox) {
  const y = Number(bbox?.min?.[1]);
  const z = Math.min(0, Math.round((Number.isFinite(y) ? y : 0) * 100) / 100);
  return z === 0 ? 0 : z;
}

const cuaLo = ma => c => c?.thuocTinh?.lo === ma;

/**
 * Thay mẫu của chỗ đặt DUY NHẤT của lô `ma`: { moHinh, z, thuocTinh?, ngaySua? } — giữ id, ten, lon, lat, xoay, tiLe, lo.
 * → { ct (mảng mới), id }. Lô không có / có nhiều chỗ đặt → ném (không đoán).
 */
export function thayMoHinh(ct, ma, { moHinh, z, thuocTinh, ngaySua }) {
  const ds = ct.filter(cuaLo(ma));
  if (!ds.length) throw new Error(`lô ${ma}: không có chỗ đặt`);
  if (ds.length > 1) throw new Error(`lô ${ma}: ${ds.length} chỗ đặt — không biết thay chỗ nào`);
  const id = ds[0].id;
  const out = ct.map(c => (c.id !== id ? c : {
    ...c, moHinh, z, ...(thuocTinh ? { thuocTinh: { ...thuocTinh } } : {}), ...(ngaySua ? { ngaySua } : {}),
  }));
  return { ct: out, id };
}

/** Bỏ mọi chỗ đặt của các lô `dsMa` → { ct (mảng mới), daXoa (mục đã bỏ, nguyên văn) }. */
export function xoaChoDatLo(ct, dsMa) {
  const bo = new Set(dsMa);
  const daXoa = ct.filter(c => bo.has(c?.thuocTinh?.lo));
  return { ct: ct.filter(c => !bo.has(c?.thuocTinh?.lo)), daXoa };
}

/**
 * Bảng công trình đặc biệt: đặt moHinh theo `doi` ({ mã: id | null }); moHinh null → bỏ hienTrang (lô không còn công trình minh hoạ).
 * Giữ ten / congNang / nguon và mọi dòng khác. → { bang (mới), doi: [mã đã đổi] }.
 */
export function suaBangDacBiet(bang, doi) {
  const daDoi = [];
  const congTrinh = bang.congTrinh.map(c => {
    if (!Object.hasOwn(doi, c.ma)) return c;
    const moHinh = doi[c.ma];
    const { hienTrang, ...con } = c;
    const out = moHinh === null ? { ...con, moHinh: null } : { ...c, moHinh };
    if (JSON.stringify(out) !== JSON.stringify(c)) daDoi.push(c.ma);
    return out;
  });
  return { bang: { ...bang, congTrinh }, doi: daDoi };
}

// ---- Khu dịch vụ CC-02, CC-03 (chủ dự án, 2026-12-15: "tạo ra GLB nào đó rồi đặt ở đấy") ----
import { createHash } from 'node:crypto';

/** Lô dịch vụ có GLB thiết kế (spec scripts/lap-lo/lo-anh/spec/<MÃ>.json, kiểu thiết kế — không khoanh ảnh). */
export const LO_DICH_VU = ['CC-02', 'CC-03'];
const hex8 = s => createHash('sha1').update(s).digest('hex').slice(0, 8);

/**
 * Thêm chỗ đặt cho lô dịch vụ (lô chưa có chỗ đặt). ketQua[i] = { ma, loId, moHinh, ten, lon, lat, z, mauGoc, ngay }.
 * Lô đã có chỗ đặt → ném (không nhân đôi). Id tất định `ct-` + 8 hex. → { ct (mảng mới), them: [id] }.
 */
export function themChoDatDichVu(ct, ketQua) {
  const out = ct.slice(), ids = new Set(ct.map(c => c.id)), them = [];
  for (const k of ketQua) {
    if (out.some(c => c?.thuocTinh?.lo === k.ma || (Array.isArray(c?.lo) && c.lo.includes(k.loId)))) throw new Error(`lô ${k.ma}: đã có chỗ đặt`);
    const id = 'ct-' + hex8(`dich-vu|${k.ma}|${k.moHinh}`);
    if (ids.has(id)) throw new Error(`trùng id chỗ đặt ${id} (${k.ma})`);
    out.push({
      id, moHinh: k.moHinh, ten: k.ten, trangThai: 'da-dat', lon: k.lon, lat: k.lat, z: k.z, xoay: 0, tiLe: 1, lo: [k.loId],
      thuocTinh: { nguon: 'demo-tu-dong', quyTac: `dich-vu:${k.ma}`, thayLo: true, lo: k.ma, hienTrang: 'chua-gpmb', mau_goc: k.mauGoc },
      ngayTao: k.ngay, ngaySua: k.ngay,
    });
    ids.add(id); them.push(id);
  }
  return { ct: out, them };
}

/** Bảng công trình đặc biệt: đặt moHinh + hienTrang 'chua-gpmb' theo `doi` ({ mã: id }); giữ ten / congNang / nguon. → { bang, doi: [mã đã đổi] }. */
export function suaBangDichVu(bang, doi) {
  const daDoi = [];
  const congTrinh = bang.congTrinh.map(c => {
    if (!Object.hasOwn(doi, c.ma)) return c;
    const out = { ...c, moHinh: doi[c.ma], hienTrang: 'chua-gpmb' };
    if (JSON.stringify(out) !== JSON.stringify(c)) daDoi.push(c.ma);
    return out;
  });
  return { bang: { ...bang, congTrinh }, doi: daDoi };
}
