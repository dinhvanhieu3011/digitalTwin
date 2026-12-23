// Hàm thuần của Dashboard trang xem — không DOM, không React.

export const MUC_DO = { tot: '#7CC4A0', 'canh-bao': '#F2A93B', 'theo-doi': '#5BA3F5', khan: '#E5675A' };

/** 11 phân hệ theo thứ tự bộ mẫu sample_html (01…11). `coMan`: đã có màn hình; các đợt sau bật từng mục ở đây. `ngan`: tên ngắn trên thanh khung nhỏ (thiếu = nhan). */
export const PHAN_HE = Object.freeze([
  { ma: 'tong-quan', nhan: 'Tổng quan', coMan: true },
  { ma: 'dat-dai', nhan: 'Đất đai & Quy hoạch', ngan: 'Đất đai', coMan: true },
  { ma: 'khach-hang', nhan: 'Khách hàng & Hợp đồng', ngan: 'Khách hàng', coMan: false },
  { ma: 'cap-dien', nhan: 'Cấp điện', coMan: false },
  { ma: 'cap-nuoc', nhan: 'Cấp nước', coMan: false },
  { ma: 'thoat-nuoc', nhan: 'Thoát nước', coMan: false },
  { ma: 'xlnt', nhan: 'Xử lý nước thải', ngan: 'Nước thải', coMan: false },
  { ma: 'moi-truong', nhan: 'Môi trường', coMan: false },
  { ma: 'an-ninh', nhan: 'An ninh & CCTV', ngan: 'An ninh', coMan: false },
  { ma: 'giao-thong', nhan: 'Giao thông & Logistics', ngan: 'Giao thông', coMan: false },
  { ma: 'tai-san', nhan: 'Tài sản & Bảo trì', ngan: 'Tài sản', coMan: true },
].map(Object.freeze));

/** Số theo vi-VN, tối đa `toiDa` chữ số thập phân; null/NaN → '—'. */
export function fmtSo(v, toiDa = 1) {
  if (v == null || typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: toiDa }).format(v);
}

/**
 * Lăn chuột dọc trên dải tràn ngang (thanh chỉ số k1920 / k1440, thanh cuộn ẩn) → scrollLeft mới; null = để trình duyệt xử lý như thường:
 * dải không tràn, lăn ngang trội (bàn di / vuốt đã cuộn ngang sẵn), giữ Shift (trình duyệt tự cuộn ngang) / Ctrl (thu phóng), hoặc đã tới mép.
 * `dai` = { scrollLeft, scrollWidth, clientWidth }; `e` = { deltaX, deltaY, deltaMode, shiftKey, ctrlKey }.
 */
export function doiLanNgang(dai, e) {
  const tran = (dai?.scrollWidth ?? 0) - (dai?.clientWidth ?? 0);
  if (tran <= 1 || !e || e.shiftKey || e.ctrlKey) return null;
  const dy = e.deltaY ?? 0;
  if (!dy || Math.abs(dy) <= Math.abs(e.deltaX ?? 0)) return null;
  const moi = Math.max(0, Math.min(tran, dai.scrollLeft + dy * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? dai.clientWidth : 1)));
  return Math.abs(moi - dai.scrollLeft) < 0.5 ? null : moi;
}

/** Mã phân hệ từ query string (`?phan-he=`); giá trị lạ hoặc màn chưa làm → 'tong-quan'. */
export function docPhanHe(search) {
  const ph = new URLSearchParams(search ?? '').get('phan-he');
  return PHAN_HE.some((p) => p.coMan && p.ma === ph) ? ph : 'tong-quan';
}
