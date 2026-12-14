// Hàm thuần của màn Đất đai — không DOM, không React.
import { layDuLieu, thongTinLo } from './du-lieu.js';
import { TRANG_THAI, fmtSo } from './logic.js';

export const LOC_MAC_DINH = Object.freeze({ haMin: null, haMax: null, sanSang: [], toMau: 'trang-thai' });
const KHOA_SAN_SANG = ['dien', 'nuoc', 'nuocThai'];
const TO_MAU_DUOC = ['trang-thai']; // Giá thuê / Thời hạn: mờ (chưa làm)

/** Chuỗi ô số → số ha ≥ 0 (dấu thập phân . hoặc ,) | null khi rỗng / không hợp lệ (0x10, 1e2, -3, "5 ha" … đều không hợp lệ). */
function docHa(s) {
  const t = String(s ?? '').trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(',', '.'));
}

/** Reducer bộ lọc: { loai: 'ha-min'|'ha-max'|'san-sang'|'to-mau'|'dat-lai', … }. Hành động lạ → trả nguyên state. */
export function locReducer(s, a) {
  switch (a?.loai) {
    case 'ha-min': return { ...s, haMin: docHa(a.gia) };
    case 'ha-max': return { ...s, haMax: docHa(a.gia) };
    case 'san-sang': {
      if (!KHOA_SAN_SANG.includes(a.khoa)) return s;
      const co = s.sanSang.includes(a.khoa);
      if (!!a.bat === co) return s;
      return { ...s, sanSang: a.bat ? [...s.sanSang, a.khoa] : s.sanSang.filter((k) => k !== a.khoa) };
    }
    case 'to-mau': return TO_MAU_DUOC.includes(a.gia) ? { ...s, toMau: a.gia } : s;
    case 'dat-lai': return { ...LOC_MAC_DINH, sanSang: [] };
    default: return s;
  }
}

/** State bộ lọc → tham số của locLoTrong. */
export function thamSoLoc(s) {
  return { haMin: s.haMin ?? 0, haMax: s.haMax ?? Infinity, sanSang: s.sanSang };
}

const so = (v, n = 1) => (typeof v === 'number' ? fmtSo(v, n) : v == null || v === '' ? '—' : String(v));
const MAT_BANG = { 'da-san-lap': 'đã san lấp', 'chua-gpmb': 'chưa giải phóng mặt bằng' };
const sanSangDong = (b) => (b === true ? { gia: 'Sẵn sàng', mau: 'tot' } : b === false ? { gia: 'Cần điều chỉnh', mau: 'cam' } : { gia: '—', mau: null });

/**
 * Nội dung bảng thông tin lô: { tieuDe, phu, nhom: [{ ten, minhHoa, dong: [{ nhan, gia, mau? }] }], ghiChu }.
 * Phần thật = hàng 3D (`hang`, có thể null); phần minh họa = thong-tin-lo.json (chỉ khi lô có trong đó).
 * `hienTrang` ('da-san-lap' | 'chua-gpmb', từ <bản>/hien-trang-lo.json): lô được lấp bằng công trình minh hoạ → thêm nhóm "Hiện trạng".
 */
export function dongThongTinLo(ma, hang, hienTrang) {
  const r = thongTinLo(ma, hang);
  const m = r.minhHoa;
  const ha = m?.ha ?? layDuLieu('lo-trong').find((l) => l.ma === ma)?.ha;
  const phu = [typeof ha === 'number' ? `${fmtSo(ha, 2)} ha` : null, m ? (TRANG_THAI[m.trangThai]?.ten ?? null) : null].filter(Boolean).join(' · ') || null;
  const nhom = [];
  if (r.that) {
    nhom.push({ ten: 'Chỉ tiêu quy hoạch', minhHoa: false, dong: [
      { nhan: 'Loại đất', gia: so(r.that.loaiDat) },
      { nhan: 'Mật độ XD', gia: r.that.matDo == null ? '—' : `${so(r.that.matDo)} %` },
      { nhan: 'Tầng cao', gia: so(r.that.tangCao) },
    ] });
  }
  if (m) {
    nhom.push({ ten: 'Thương mại', minhHoa: true, dong: [
      { nhan: 'Kích thước', gia: so(m.kichThuoc) },
      { nhan: 'Giá thuê niêm yết', gia: m.gia == null ? '—' : `${so(m.gia, 2)} USD/m²` },
      { nhan: 'Phí quản lý', gia: m.phiQuanLy == null ? '—' : `${so(m.phiQuanLy, 2)} USD/m²/năm` },
      { nhan: 'Thời hạn còn lại', gia: m.han ? `đến ${m.han}` : '—' },
      { nhan: 'Khách quan tâm', gia: so(m.khachQuanTam, 0) },
    ] });
    nhom.push({ ten: 'Sẵn sàng đấu nối hạ tầng', minhHoa: true, dong: [
      ['Điện', 'dien'], ['Cấp nước', 'nuoc'], ['Thoát nước thải', 'nuocThai'], ['Viễn thông', 'vienThong'],
    ].map(([nhan, k]) => ({ nhan, ...sanSangDong(m.sanSang?.[k]) })) });
  }
  if (Object.hasOwn(MAT_BANG, hienTrang)) {
    nhom.push({ ten: 'Hiện trạng', minhHoa: false, dong: [
      { nhan: 'Công trình', gia: 'minh hoạ theo quy hoạch' },
      { nhan: 'Mặt bằng', gia: MAT_BANG[hienTrang] },
    ] });
  }
  return { tieuDe: `Lô ${ma}`, phu, nhom, ghiChu: r.that ? null : 'Chưa nạp dữ liệu quy hoạch của lô này' };
}

const SAN_SANG_THE = [['dien', 'Điện'], ['nuoc', 'Nước'], ['nuocThai', 'Nước thải']];

/** Thẻ lô trống: { ma, ha, mota, sanSang: [{ khoa, nhan, san }] }. */
export function theLoTrong(l) {
  const ks = l.kichThuoc ? String(l.kichThuoc) : null;
  const gia = typeof l.gia === 'number' ? `${fmtSo(l.gia, 2)} USD/m²` : null;
  return {
    ma: l.ma,
    ha: typeof l.ha === 'number' ? `${fmtSo(l.ha, 2)} ha` : '—',
    mota: [ks, gia].filter(Boolean).join(' · ') || '—',
    sanSang: SAN_SANG_THE.map(([khoa, nhan]) => ({ khoa, nhan, san: l.sanSang?.[khoa] === true })),
  };
}

/** Lô sẵn sàng hạ tầng nhiều hơn xếp trước (ổn định); không đổi mảng gốc. */
export function sapLoTrong(ds) {
  const diem = (l) => KHOA_SAN_SANG.filter((k) => l.sanSang?.[k] === true).length;
  return ds.map((l, i) => [l, i]).sort((a, b) => diem(b[0]) - diem(a[0]) || a[1] - b[1]).map(([l]) => l);
}

/** 4 dòng quỹ đất: tên · số lô · ha. */
export function dongQuyDat(quyDat) {
  return quyDat.nhom.map((g) => ({
    trangThai: g.trangThai,
    ten: TRANG_THAI[g.trangThai]?.ten ?? g.trangThai,
    mau: TRANG_THAI[g.trangThai]?.mau ?? '#7D838B',
    soLo: `${fmtSo(g.soLo, 0)} lô`,
    ha: `${fmtSo(g.ha, 2)} ha`,
  }));
}
