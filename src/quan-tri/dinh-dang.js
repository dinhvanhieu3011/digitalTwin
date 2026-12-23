// Cách viết số, dung lượng, giờ và các tên gọi dùng chung trong trang quản lý. Thuần, không DOM.
export const vn = n => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
/** Byte → '5 KB', '1,4 MB', '57 GB'. */
export function dungLuong(b) {
  if (b == null) return '—';
  if (b < 1048576) return `${vn(Math.max(b ? 1 : 0, Math.round(b / 1024)))} KB`;
  const [v, d] = b < 1073741824 ? [b / 1048576, 'MB'] : [b / 1073741824, 'GB'];
  return `${v.toLocaleString('vi-VN', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${d}`;
}
export function ngayGio(iso, homNay = new Date()) {
  if (!iso) return '—';
  const d = new Date(iso), gio = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === homNay.toDateString() ? `hôm nay ${gio}` : `${d.toLocaleDateString('vi-VN')} ${gio}`;
}
export const khongDau = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export const TEN_NHOM = { ngam: 'Mạng ngầm', 'mat-bang': 'Mặt bằng', them: 'Lớp thêm' };
export const TEN_LOAI_HINH = { diem: 'điểm', duong: 'đường', vung: 'vùng' };
/** 'Tìm thấy 16 điểm và 3 đường' */
export const tomTatHinh = l => { const ds = Object.entries(l).filter(([, n]) => n).map(([k, n]) => `${vn(n)} ${TEN_LOAI_HINH[k]}`); return ds.length > 1 ? `${ds.slice(0, -1).join(', ')} và ${ds.at(-1)}` : ds[0] ?? 'không có hình nào'; };
export const nhanCot = c => c.nhan ?? c.ten;
/** Giá trị hiện trong bảng. */
export const giaTriHien = (c, v) => (v == null || v === '' ? '—' : c.nhanChon?.[v] ?? (c.kieu === 'so' ? vn(v) : String(v)));

/** Trạng thái một lớp → [chữ, lớp màu]. `viec`: việc đang chờ hoặc đang chạy của lớp. */
export function trangThaiLop(t, viec = null) {
  if (viec) return [viec.trangThai === 'chay' ? 'Đang xử lý' : 'Đang chờ xử lý', 'cho'];
  if (t.canXuLy) return ['Cần xử lý lại', 'cho'];
  if (t.nhap) return [t.dangDung ? 'Có bản nháp, chưa công bố' : 'Bản nháp, chưa công bố', 'cho'];
  return ['Đang dùng', 'xong'];
}
/** Việc của một bản trong lịch sử, viết cho người đọc. */
export const tenBan = b => (b.viec === 'them' ? 'Thêm mô hình' : b.viec === 'sua' ? (b.sua === 1 ? 'Sửa 1 đối tượng' : `Sửa ${vn(b.sua)} đối tượng`) : 'Xử lý cả lớp');
/** Một dòng nhật ký sửa → chữ. `cot`: bảng cột của lớp. */
export function tenSua(s, cot) {
  if (s.xoa) return 'Xoá';
  if (s.them) return 'Thêm vào lớp';
  const c = new Map(cot.map(x => [x.ten, x]));
  return s.doi.map(([k, a, b]) => (k === 'dich' ? `dời tới (${(b ?? [0, 0, 0]).map(v => vn(v)).join(', ')}) m` : `${c.has(k) ? nhanCot(c.get(k)) : k}: ${giaTriHien(c.get(k) ?? {}, a)} → ${giaTriHien(c.get(k) ?? {}, b)}`)).join('; ') || 'Không đổi gì';
}
