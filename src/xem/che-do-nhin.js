// Bốn chế độ nhìn của trang xem (3D / 2D / Ngầm / Mặt cắt): cấu hình cảnh, lớp tile hạ tầng cần nạp, thẻ thông tin đối tượng
// hạ tầng (bảng thuộc tính `ha_tang` của lớp ngam-*, qh-*, thiet-bi). Thuần JS: không THREE, không DOM — test trong Node.
import { fmtSo } from './dashboard/logic.js';

export const CHE_DO_NHIN = Object.freeze(['3d', '2d', 'ngam', 'mat-cat']);

/** 7 bộ môn hạ tầng (mã = tên lớp tile sau tiền tố `ngam-` / `qh-`), thứ tự và màu theo bối cảnh chung của đợt 1. */
export const BO_MON = Object.freeze([
  { ma: 'thoat-mua', nhan: 'Thoát nước mưa', mau: '#2BB3B1' },
  { ma: 'cap-nuoc', nhan: 'Cấp nước', mau: '#3B82F6' },
  { ma: 'tai-su-dung', nhan: 'Nước tái sử dụng', mau: '#8B5CF6' },
  { ma: 'thoat-thai', nhan: 'Thoát nước thải', mau: '#8B5E3C' },
  { ma: 'dien-trung-the', nhan: 'Điện trung thế', mau: '#E5484D' },
  { ma: 'dien-ha-the', nhan: 'Điện hạ thế & chiếu sáng', mau: '#F59E0B' },
  { ma: 'thong-tin', nhan: 'Thông tin liên lạc', mau: '#F97316' },
].map(Object.freeze));

// matDatMo: độ đục mặt đất (1 = đục); hienNha / hienCay: hiện nhà / cây (false ở Ngầm: nhà và cây che ống; cây không phải hạ tầng ngầm); trucGiao: camera trực giao nhìn thẳng xuống; gocNghiengToiDa: góc cực lớn nhất của camera
// (rad, 0 = thẳng xuống; > π/2 = được xuống dưới mặt đất); hienNgam: nạp lớp ngam-*; catPhang: mặt phẳng cắt; bong: đổ bóng (false ở Ngầm: mặt đất mờ 25 % + nhà ẩn nên bóng không mang thông tin, mà tốn ~1/3 khung hình).
const CAU_HINH = {
  '3d': { matDatMo: 1, hienNha: true, hienCay: true, trucGiao: false, gocNghiengToiDa: 1.38, hienNgam: false, catPhang: false, bong: true },
  '2d': { matDatMo: 1, hienNha: true, hienCay: true, trucGiao: true, gocNghiengToiDa: 0, hienNgam: false, catPhang: false, bong: true },
  ngam: { matDatMo: 0.25, hienNha: false, hienCay: false, trucGiao: false, gocNghiengToiDa: 1.75, hienNgam: true, catPhang: false, bong: false },
  'mat-cat': { matDatMo: 1, hienNha: true, hienCay: true, trucGiao: false, gocNghiengToiDa: 1.38, hienNgam: true, catPhang: true, bong: true },
};

/** Cấu hình cảnh của chế độ nhìn (đối tượng mới mỗi lần gọi); giá trị lạ → như '3d'. */
export function cauHinhCanh(cheDoNhin) {
  return { ...(Object.hasOwn(CAU_HINH, cheDoNhin) ? CAU_HINH[cheDoNhin] : CAU_HINH['3d']) };
}

/**
 * Tên các lớp tile hạ tầng cần có trong cảnh. Chế độ có lớp ngầm: `ngam-<mã>` cho mỗi bộ môn bật trong `lopNgam` và có trong
 * `haTang.boMon`, thêm `qh-<mã>` khi `quyHoach` và có trong `haTang.quyHoach`. `qh-thiet-bi` (thiết bị nổi quy hoạch) khi
 * `quyHoach`, ở mọi chế độ. (`thiet-bi` đã làm thuộc tileset tat-ca, không nằm ở đây.) `haTang` thiếu → [].
 */
export function lopCanTai({ cheDoNhin, lopNgam, quyHoach } = {}, haTang) {
  if (!haTang || typeof haTang !== 'object') return [];
  const coNgam = cauHinhCanh(cheDoNhin).hienNgam;
  const bat = BO_MON.map(b => b.ma).filter(ma => lopNgam?.[ma] === true);
  const co = ds => (Array.isArray(ds) ? new Set(ds) : new Set());
  const daLam = co(haTang.boMon), qh = co(haTang.quyHoach);
  const out = [];
  if (coNgam) {
    for (const ma of bat) if (daLam.has(ma)) out.push(`ngam-${ma}`);
    if (quyHoach) for (const ma of bat) if (qh.has(ma)) out.push(`qh-${ma}`);
  }
  if (quyHoach) out.push('qh-thiet-bi');
  return out;
}

/**
 * Có phải bỏ chọn sau khi đồng bộ lớp ngầm không. `doiTuongChon` = trạng thái chọn HIỆN HÀNH của cầu nối ({ cls, row, lop } | null;
 * chọn lô / nhà đặt nó về null nên lô đang chọn không bao giờ bị bỏ ở đây); `lopConLai` = các lớp ngầm còn trong cảnh (mảng | Set).
 * true khi đối tượng hạ tầng đang chọn thuộc một lớp vừa bị gỡ. Lớp `tat-ca` (thiết bị `thiet-bi`) không bao giờ bị gỡ.
 */
export function phaiBoChon(doiTuongChon, lopConLai) {
  const lop = doiTuongChon?.cls === 'ha_tang' ? doiTuongChon.lop : null;
  if (typeof lop !== 'string' || lop === '' || lop === 'tat-ca') return false;
  const con = lopConLai instanceof Set ? lopConLai : new Set(Array.isArray(lopConLai) ? lopConLai : []);
  return !con.has(lop);
}

export const TEN_LOAI = {
  ong: 'Ống', co: 'Co nối', cong: 'Cống', 'ong-luon': 'Ống luồn cáp',
  van: 'Van', 'ho-ga': 'Hố ga', 'cua-xa': 'Cửa xả', 'tru-cuu-hoa': 'Trụ cứu hoả', 'hop-tuoi': 'Hộp vòi tưới', 'tram-bom': 'Trạm bơm',
  rmu: 'Tủ RMU', tba: 'Trạm biến áp', 'tu-dien': 'Tủ điện', cot: 'Cột', khac: 'Thiết bị',
  den: 'Cột đèn', cay: 'Cây xanh', kenh: 'Kênh', ho: 'Hồ điều hoà',
};
const LOAI_TRUC = new Set(['ong', 'co', 'cong', 'ong-luon']);
const TRANG_THAI = { 'da-lam': 'Đã thi công', 'dang-lam': 'Đang thi công', 'chua-lam': 'Theo quy hoạch' };
const NHAN_BO_MON = { ...Object.fromEntries(BO_MON.map(b => [b.ma, b.nhan])), 'chieu-sang': 'Chiếu sáng' };
const THIEU = '—';
const so = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const chu = v => (v == null || v === '' ? null : String(v));
const fmt2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cao độ có dấu: '+1,10 m', '−3,39 m' (dấu trừ Unicode). */
function caoDo(v) {
  if (v == null || v <= -9999) return THIEU;
  const r = Math.round(v * 100) / 100;
  return `${r < 0 ? '−' : '+'}${fmt2.format(Math.abs(r))} m`;
}

/**
 * Thẻ thông tin một hàng `ha_tang`: { tieuDe: '<tên loại> · <ten_loai>', dong: [[nhãn, giá trị]] }. Giá trị thiếu theo quy ước bộ
 * dựng (dn −1, vat_lieu '', cao_do_day −9999, chieu_dai −1, null) → '—'. Dòng Chiều dài chỉ có ở loại có trục (ống, co, cống, ống luồn).
 */
export function hangDoiTuong(row) {
  const r = row ?? {};
  const loai = chu(r.loai);
  const tenLoai = loai == null ? null : TEN_LOAI[loai] ?? loai;
  const tieuDe = [tenLoai, chu(r.ten_loai)].filter(Boolean).join(' · ') || 'Đối tượng hạ tầng';
  const dn = so(r.dn), dai = so(r.chieu_dai), bm = chu(r.bo_mon), tt = chu(r.trang_thai);
  const dong = [
    ['Bộ môn', bm == null ? THIEU : NHAN_BO_MON[bm] ?? bm],
    ['Đường kính', dn != null && dn > 0 ? `DN ${Math.round(dn)}` : THIEU],
    ['Vật liệu', chu(r.vat_lieu) ?? THIEU],
    ['Cao độ đáy', caoDo(so(r.cao_do_day))],
  ];
  if (LOAI_TRUC.has(loai)) dong.push(['Chiều dài', dai != null && dai >= 0 ? `${fmtSo(dai, 1)} m` : THIEU]);
  dong.push(['Trạng thái', tt == null ? THIEU : TRANG_THAI[tt] ?? tt], ['Mã IFC', chu(r.ma) ?? THIEU]);
  return { tieuDe, dong };
}
