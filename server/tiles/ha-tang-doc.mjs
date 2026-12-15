// Đọc + kiểm các file trung gian hạ tầng ngầm `data/du-an/<id>/ifc/ha-tang/<bộ môn>.json` (scripts/ifc/xuat_ha_tang.py ghi ra).
// Chỉ dùng built-in của Node: io.mjs (máy chủ) import danh sách file từ đây mà không kéo three / gltf-transform vào tiến trình chính.
import fs from 'node:fs/promises';
import path from 'node:path';

/** Lớp tile (mã bộ môn) → các file trung gian cấp vào lớp đó. Điện hạ thế và chiếu sáng gộp một lớp. */
export const BO_MON_LOP = Object.freeze({
  'thoat-mua': ['thoat-mua'],
  'cap-nuoc': ['cap-nuoc'],
  'tai-su-dung': ['tai-su-dung'],
  'thoat-thai': ['thoat-thai'],
  'dien-trung-the': ['dien-trung-the'],
  'dien-ha-the': ['dien-ha-the', 'chieu-sang'],
  'thong-tin': ['thong-tin'],
});

/** Màu bộ môn (đỉnh của hình ngầm). Khoá = mã lớp tile. */
export const MAU_BO_MON = Object.freeze({
  'thoat-mua': '#2BB3B1',
  'cap-nuoc': '#3B82F6',
  'tai-su-dung': '#8B5CF6',
  'thoat-thai': '#8B5E3C',
  'dien-trung-the': '#E5484D',
  'dien-ha-the': '#F59E0B',
  'thong-tin': '#F97316',
});

/** File trung gian theo thứ tự cố định: 8 file bộ môn (kể cả chiếu sáng) + cây xanh (Task 4 dùng, lớp ngầm bỏ qua) + mặt nước (hồ sơ tài sản, lớp ngầm bỏ qua). */
export const FILE_HA_TANG = Object.freeze([...Object.values(BO_MON_LOP).flat(), 'cay-xanh', 'mat-nuoc']);
/** Bộ môn có đồ thị mạng `mang-<bộ môn>.json` (4 mạng nước + điện trung thế). */
export const MANG_BO_MON = Object.freeze(['thoat-mua', 'cap-nuoc', 'tai-su-dung', 'thoat-thai', 'dien-trung-the']);

const hh = v => Number.isFinite(v);
const diem = p => Array.isArray(p) && p.length >= 3 && hh(p[0]) && hh(p[1]) && hh(p[2]);

/**
 * Đối tượng dùng được? Cần `ma`, `loai` chuỗi không rỗng; có `truc` thì ≥ 2 điểm hữu hạn, không thì `vt` hữu hạn và `kt` dương
 * (hộp bao âm / 0 là dữ liệu hỏng, không vẽ được); `xoay` nếu có phải hữu hạn.
 */
export function kiemDoiTuong(o) {
  if (!o || typeof o !== 'object') return false;
  if (typeof o.ma !== 'string' || !o.ma || typeof o.loai !== 'string' || !o.loai) return false;
  if (o.truc != null) return Array.isArray(o.truc) && o.truc.length >= 2 && diem(o.truc[0]) && diem(o.truc[1]);
  return diem(o.vt) && Array.isArray(o.kt) && o.kt.length >= 3 && [0, 1, 2].every(k => hh(o.kt[k]) && o.kt[k] > 0) && (o.xoay == null || hh(o.xoay));
}

/**
 * Đọc mọi file trung gian có mặt của dự án. Thư mục `ifc/ha-tang` không có → null (bộ dựng chạy như trước).
 * → { [file]: { doiTuong: object[], boQua: number } } — `boQua` đếm đối tượng hỏng (xem kiemDoiTuong), không đưa vào `doiTuong`.
 * File không phải JSON, hoặc thiếu mảng `doiTuong` → Error tiếng Việt nêu tên file.
 */
export async function docHaTang(dataRoot, duAn) {
  const dir = path.join(dataRoot, 'du-an', duAn, 'ifc', 'ha-tang');
  const st = await fs.stat(dir).catch(e => { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; });
  if (!st?.isDirectory()) return null;
  const out = {};
  for (const ten of FILE_HA_TANG) {
    const file = `${ten}.json`;
    let text;
    try { text = await fs.readFile(path.join(dir, file), 'utf8'); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error(`hạ tầng ngầm: ${file} không phải JSON hợp lệ (${e.message})`); }
    if (!Array.isArray(j?.doiTuong)) throw new Error(`hạ tầng ngầm: ${file} thiếu mảng "doiTuong"`);
    const doiTuong = j.doiTuong.filter(kiemDoiTuong);
    out[ten] = { doiTuong, boQua: j.doiTuong.length - doiTuong.length };
  }
  return out;
}
