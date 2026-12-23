// Hàm thuần của màn Đất đai — không DOM, không React.
import { layDuLieu } from './du-lieu.js';
import { fmtSo } from './logic.js';

/** Nhóm đất trên biểu đồ và bản đồ. `loai`: loại đất trong quy hoạch. Mặt nước không phủ màu lên cảnh: đã vẽ thành nước. */
export const NHOM_DAT = Object.freeze([
  { ma: 'cong-nghiep', ten: 'Công nghiệp, kho bãi', mau: '#5BA3F5', loai: ['Đất sản xuất công nghiệp, kho bãi'] },
  { ma: 'cay-xanh', ten: 'Cây xanh', mau: '#7CC4A0', loai: ['Đất cây xanh sử dụng công cộng', 'Đất cây xanh chuyên dụng'] },
  { ma: 'mat-nuoc', ten: 'Kênh, hồ', mau: '#2F8F9D', loai: ['Hồ nước', 'Sông, kênh'] },
  { ma: 'ha-tang', ten: 'Hạ tầng kỹ thuật', mau: '#F2A93B', loai: ['Đất hạ tầng kỹ thuật'] },
  { ma: 'dich-vu', ten: 'Dịch vụ', mau: '#B794F4', loai: ['Đất dịch vụ'] },
]);
const NHOM_THEO_LOAI = new Map(NHOM_DAT.flatMap((n) => n.loai.map((l) => [l, n])));
const QH = layDuLieu('quy-hoach'), CO_CONG_TRINH = new Set(QH.coCongTrinh);

/** Lô theo mã → { ma, loai, ha, nhom } | null. */
export function loTheoMa(ma) {
  if (!Object.hasOwn(QH.lo, ma)) return null;
  const [i, ha] = QH.lo[ma], loai = QH.loai[i];
  return { ma, loai, ha, nhom: NHOM_THEO_LOAI.get(loai)?.ma ?? null };
}
const MOI_LO = Object.keys(QH.lo).map(loTheoMa);

/** Quỹ đất theo loại: { tongHa, soLo, nhom: [{ ma, ten, mau, soLo, ha }] }. */
export function quyDat() {
  const nhom = NHOM_DAT.map(({ ma, ten, mau }) => { const ds = MOI_LO.filter((l) => l.nhom === ma); return { ma, ten, mau, soLo: ds.length, ha: ds.reduce((s, l) => s + l.ha, 0) }; });
  return { soLo: MOI_LO.length, tongHa: nhom.reduce((s, n) => s + n.ha, 0), nhom };
}

/** Màu phủ lên từng lô của bản đồ: { ma: '#hex' }. */
export const bangMauLo = () => Object.fromEntries(MOI_LO.filter((l) => l.nhom && l.nhom !== 'mat-nuoc').map((l) => [l.ma, NHOM_DAT.find((n) => n.ma === l.nhom).mau]));

export const MAT_BANG = Object.freeze({ 'da-san-lap': 'Đã san lấp', 'chua-gpmb': 'Chưa giải phóng mặt bằng' });

/** Lô chưa xây (xem trên ảnh vệ tinh khi dựng): đã san lấp trước, rồi diện tích giảm dần. `hienTrang`: { mã lô: 'da-san-lap' | 'chua-gpmb' } của bản dựng. */
export function dsChuaXay(hienTrang) {
  return Object.entries(hienTrang ?? {}).filter(([ma, tt]) => Object.hasOwn(MAT_BANG, tt) && loTheoMa(ma)).map(([ma, matBang]) => ({ ...loTheoMa(ma), matBang }))
    .sort((a, b) => (a.matBang === b.matBang ? b.ha - a.ha || a.ma.localeCompare(b.ma) : a.matBang === 'da-san-lap' ? -1 : 1));
}

/** Chỉ số đầu màn. Chưa có danh sách lô chưa xây (bản dựng cũ) thì bỏ chỉ số đó. */
export function kpiDatDai(hienTrang) {
  const q = quyDat(), chuaXay = dsChuaXay(hienTrang);
  const cua = (ma) => { const n = q.nhom.find((x) => x.ma === ma); return { nhan: n.ten, giaTri: n.ha, donVi: 'ha', phu: `${n.soLo} lô` }; };
  return [
    { nhan: 'Tổng diện tích các lô', giaTri: q.tongHa, donVi: 'ha', phu: `${q.soLo} lô theo quy hoạch` }, ...NHOM_DAT.map((n) => cua(n.ma)),
    ...(chuaXay.length ? [{ nhan: 'Lô chưa xây', giaTri: chuaXay.length, donVi: 'lô', phu: 'xem trên ảnh vệ tinh' }] : []),
  ];
}

export const LOC_MAC_DINH = Object.freeze({ haMin: null, haMax: null, matBang: [] });

/** Chuỗi ô số → số ha ≥ 0 (dấu thập phân . hoặc ,) | null khi rỗng / không hợp lệ (0x10, 1e2, -3, "5 ha" … đều không hợp lệ). */
function docHa(s) {
  const t = String(s ?? '').trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(',', '.'));
}

/** Reducer bộ lọc: { loai: 'ha-min'|'ha-max'|'mat-bang'|'dat-lai', … }. Hành động lạ → trả nguyên state. */
export function locReducer(s, a) {
  switch (a?.loai) {
    case 'ha-min': return { ...s, haMin: docHa(a.gia) };
    case 'ha-max': return { ...s, haMax: docHa(a.gia) };
    case 'mat-bang': {
      if (!Object.hasOwn(MAT_BANG, a.khoa) || !!a.bat === s.matBang.includes(a.khoa)) return s;
      return { ...s, matBang: a.bat ? [...s.matBang, a.khoa] : s.matBang.filter((k) => k !== a.khoa) };
    }
    case 'dat-lai': return { ...LOC_MAC_DINH, matBang: [] };
    default: return s;
  }
}
/** Lọc lô theo diện tích (đóng hai đầu) và mặt bằng; không chọn mặt bằng nào = mọi mặt bằng. */
export function locLo(ds, { haMin, haMax, matBang }) {
  return ds.filter((l) => l.ha >= (haMin ?? 0) && l.ha <= (haMax ?? Infinity) && (!matBang.length || matBang.includes(l.matBang)));
}

const thieu = (v) => v === -1 || v === '' || v == null || (typeof v === 'number' && Number.isNaN(v));
const so = (v, n = 1) => (thieu(v) ? '—' : typeof v === 'number' ? fmtSo(v, n) : String(v));

/**
 * Nội dung bảng thông tin lô: { tieuDe, phu, nhom: [{ ten, nguon, dong: [{ nhan, gia }] }], ghiChu }.
 * `hang`: hàng thuộc tính của lô trong cảnh 3D (có thể null); `hienTrang`: mặt bằng của lô chưa xây, xem trên ảnh vệ tinh.
 */
export function dongThongTinLo(ma, hang, hienTrang) {
  const l = loTheoMa(ma), nhom = [];
  if (hang) nhom.push({ ten: 'Chỉ tiêu quy hoạch', nguon: 'quy hoạch', dong: [
    { nhan: 'Loại đất', gia: so(hang.loai_dat) },
    { nhan: 'Mật độ XD', gia: thieu(hang.mat_do) ? '—' : `${so(hang.mat_do)} %` },
    { nhan: 'Tầng cao', gia: so(hang.tang_cao) },
  ] });
  if (l && ['cong-nghiep', 'ha-tang', 'dich-vu'].includes(l.nhom)) {
    const chuaXay = Object.hasOwn(MAT_BANG, hienTrang), co = !chuaXay && CO_CONG_TRINH.has(ma);
    nhom.push({ ten: 'Hiện trạng', nguon: chuaXay || co ? 'ảnh vệ tinh' : null, dong: [
      { nhan: 'Công trình', gia: chuaXay ? 'Chưa xây' : co ? 'Đã có' : 'Chưa có dữ liệu' },
      ...(chuaXay ? [{ nhan: 'Mặt bằng', gia: MAT_BANG[hienTrang] }] : []),
    ] });
  }
  return { tieuDe: `Lô ${ma}`, phu: l ? `${fmtSo(l.ha, 2)} ha` : null, nhom, ghiChu: hang ? null : 'Chưa nạp dữ liệu quy hoạch của lô này' };
}
