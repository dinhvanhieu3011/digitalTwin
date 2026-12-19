// Hàm thuần của Dashboard trang xem — không DOM, không React.

export const TRANG_THAI = {
  'da-thue': { ten: 'Đã cho thuê', mau: '#5BA3F5' },
  trong: { ten: 'Còn trống', mau: '#7CC4A0' },
  'giu-cho': { ten: 'Giữ chỗ', mau: '#F2A93B' },
  'ha-tang': { ten: 'Hạ tầng kỹ thuật', mau: '#7D838B' },
};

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

/** Màu theo trạng thái của từng lô: { ma: '#hex' } (trạng thái lạ bị bỏ). */
export function bangMauLo(thongTin) {
  const r = {};
  for (const [ma, t] of Object.entries(thongTin ?? {})) {
    const m = TRANG_THAI[t?.trangThai]?.mau;
    if (m) r[ma] = m;
  }
  return r;
}

/** Lọc lô trống theo diện tích (ha, đóng hai đầu) và các hạng mục hạ tầng bắt buộc sẵn sàng. */
export function locLoTrong(ds, { haMin = 0, haMax = Infinity, sanSang = [] } = {}) {
  return ds.filter((l) => l.ha >= haMin && l.ha <= haMax && sanSang.every((k) => l.sanSang?.[k] === true));
}

/** Điểm polyline "x,y x,y …"; `null` bị bỏ nhưng giữ vị trí x theo chỉ số. Giá trị lớn → y nhỏ (ở trên). */
export function diemSparkline(values, w, h, pad = 4) {
  const co = values.filter((v) => v != null && Number.isFinite(v));
  if (!co.length) return '';
  const lo = Math.min(...co), hi = Math.max(...co), n = values.length;
  const out = [];
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) return;
    const x = n < 2 ? w / 2 : pad + (i * (w - 2 * pad)) / (n - 1);
    const y = hi === lo ? h / 2 : pad + (1 - (v - lo) / (hi - lo)) * (h - 2 * pad);
    out.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  return out.join(' ');
}

/** Mã phân hệ từ query string (`?phan-he=`); giá trị lạ hoặc màn chưa làm → 'tong-quan'. */
export function docPhanHe(search) {
  const ph = new URLSearchParams(search ?? '').get('phan-he');
  return PHAN_HE.some((p) => p.coMan && p.ma === ph) ? ph : 'tong-quan';
}
