// Hàm thuần của Dashboard trang xem — không DOM, không React.

export const TRANG_THAI = {
  'da-thue': { ten: 'Đã cho thuê', mau: '#5BA3F5' },
  trong: { ten: 'Còn trống', mau: '#7CC4A0' },
  'giu-cho': { ten: 'Giữ chỗ', mau: '#F2A93B' },
  'ha-tang': { ten: 'Hạ tầng kỹ thuật', mau: '#7D838B' },
};

export const MUC_DO = { tot: '#7CC4A0', 'canh-bao': '#F2A93B', 'theo-doi': '#5BA3F5', khan: '#E5675A' };

export const NGUONG_RONG = 1600;
export const duRong = (w) => w >= NGUONG_RONG;

const CHE_DO = ['sa-ban', 'dashboard'];
const PHAN_HE = ['tong-quan', 'dat-dai'];

/** Số theo vi-VN, tối đa `toiDa` chữ số thập phân; null/NaN → '—'. */
export function fmtSo(v, toiDa = 1) {
  if (v == null || typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: toiDa }).format(v);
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

/** Chế độ + phân hệ từ query string; giá trị lạ → mặc định (sa-ban / tong-quan). */
export function docCheDo(search) {
  const q = new URLSearchParams(search ?? '');
  const cd = q.get('che-do'), ph = q.get('phan-he');
  return { cheDo: CHE_DO.includes(cd) ? cd : 'sa-ban', phanHe: PHAN_HE.includes(ph) ? ph : 'tong-quan' };
}
