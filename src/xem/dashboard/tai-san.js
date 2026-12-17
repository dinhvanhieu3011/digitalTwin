// Hàm thuần của màn Tài sản & Bảo trì: thống kê KPI, cây danh mục, danh sách sắp đến hạn / mới lắp. Không DOM, không React.
import { BO_MON, TEN_LOAI } from '../che-do-nhin.js';
import { NHAN_BO_MON_TS, NHAN_CONG_NANG } from '../tai-san.js';

/** Loại không tính vào chỉ số tài sản (cây có số riêng). */
export const KHONG_KPI = new Set(['cay']);

/** Thứ tự bộ môn trong cây: 7 bộ môn hạ tầng rồi chiếu sáng, cây xanh, kênh / hồ, công trình. */
export const THU_TU_BO_MON = Object.freeze([...BO_MON.map(b => b.ma), 'chieu-sang', 'cay-xanh', 'mat-nuoc', 'cong-trinh']);

/** Chip tình trạng: nhãn + màu. */
export const TINH_TRANG_CHIP = Object.freeze({
  tot: { nhan: 'Tốt', mau: '#7CC4A0' },
  'can-kiem-tra': { nhan: 'Cần kiểm tra', mau: '#F2A93B' },
  'qua-han': { nhan: 'Quá hạn', mau: '#E5675A' },
  'chua-lap': { nhan: 'Chưa lắp', mau: '#8E949C' },
});

const NGAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** 'YYYY-MM-DD' → 'dd/mm/yyyy'; không đúng dạng → '—'. */
export function ngayVN(s) {
  const m = typeof s === 'string' ? NGAY_RE.exec(s) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}

/** Ngày 'YYYY-MM-DD' cộng `n` ngày (UTC, không lệch múi giờ). */
function congNgay(s, n) {
  const m = NGAY_RE.exec(s);
  if (!m) return s;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
  return d.toISOString().slice(0, 10);
}

const coNgay = v => typeof v === 'string' && NGAY_RE.test(v);
const laCay = m => KHONG_KPI.has(m.l);

/** Nhãn loại của mục: công trình (lô) theo chức năng, còn lại theo `TEN_LOAI`. */
export function nhanLoai(m) {
  if (m.b === 'cong-trinh') return NHAN_CONG_NANG[m.l] ?? m.l ?? 'Công trình';
  return TEN_LOAI[m.l] ?? m.l ?? 'Tài sản';
}

/** Tên ngắn của mục: loại + tên loại (`t`) nếu có; công trình / mặt nước ưu tiên `ten`. */
export function tenMuc(m) {
  if (m.b === 'cong-trinh') return m.ten || nhanLoai(m);
  if (m.b === 'mat-nuoc') return m.ten || [nhanLoai(m), m.t].filter(Boolean).join(' · ');
  return [nhanLoai(m), m.t].filter(Boolean).join(' · ');
}

/** Mã ngắn: 8 ký tự đầu của mã sau 'ifc:'; lô → mã lô. */
export function maNgan(m) {
  const k = String(m.k ?? '');
  const i = k.indexOf(':');
  const ma = i < 0 ? k : k.slice(i + 1);
  return k.startsWith('lo:') ? ma : ma.slice(0, 8);
}

/**
 * Số liệu KPI. `tong` = mục điểm (có `v`) không thuộc KHONG_KPI; tuyến (không có `v`) không vào `tong`.
 * `sapHan30` / `quaHan` đếm mọi mục không phải cây (khớp danh sách bảo trì).
 */
export function thongKeTaiSan(ds, homNay) {
  const han = coNgay(homNay) ? congNgay(homNay, 30) : null;
  const thang = coNgay(homNay) ? homNay.slice(0, 7) : null;
  const r = { tong: 0, daLap: 0, tyLeLap: 0, sapHan30: 0, quaHan: 0, cay: 0, catTiaThangNay: 0, kmTuyen: 0 };
  let met = 0;
  for (const m of ds ?? []) {
    if (m.l === 'cay') {
      r.cay++;
      if (thang && coNgay(m.h) && m.h.slice(0, 7) === thang) r.catTiaThangNay++;
    } else {
      if (Array.isArray(m.v)) { r.tong++; if (m.s === 'da-lam') r.daLap++; }
      if (m.tt === 'qua-han') r.quaHan++;
      if (han && coNgay(m.h) && m.h.slice(0, 10) >= homNay && m.h.slice(0, 10) <= han) r.sapHan30++;
    }
    if (typeof m.d === 'number' && Number.isFinite(m.d)) met += m.d;
  }
  r.tyLeLap = r.tong ? r.daLap / r.tong : 0;
  r.kmTuyen = Math.round(met / 100) / 10;
  return r;
}

/** Nhóm ẩn ở Ngầm: không phải hạ tầng ngầm (cây, kênh / hồ, công trình trên mặt đất). */
const NHOM_NOI = new Set(['cay-xanh', 'mat-nuoc', 'cong-trinh']);

/** Nhóm (bộ môn) hiện trong cây / bộ lọc theo chế độ nhìn: Ngầm → 7 bộ môn hạ tầng + chiếu sáng; còn lại → đủ 11 nhóm. Mảng mới mỗi lần. */
export function boMonHienTheoCheDo(cheDoNhin) {
  return cheDoNhin === 'ngam' ? THU_TU_BO_MON.filter(b => !NHOM_NOI.has(b)) : [...THU_TU_BO_MON];
}

/** Lựa chọn bộ môn hiệu lực: bỏ nhóm đang ẩn theo chế độ nhìn. Set mới; rỗng = mọi nhóm (Set gốc không bị sửa nên quay lại 3D vẫn còn nguyên). */
export function boMonChonHieuLuc(boMon, cheDoNhin) {
  const hien = new Set(boMonHienTheoCheDo(cheDoNhin));
  return new Set([...(boMon ?? [])].filter(b => hien.has(b)));
}

/** Số mục theo từng nhóm đang hiện (mọi trạng thái thi công): { [bộ môn]: số } theo thứ tự nhóm. */
export function demBoMon(ds, cheDoNhin) {
  const r = Object.fromEntries(boMonHienTheoCheDo(cheDoNhin).map(b => [b, 0]));
  for (const m of ds ?? []) if (Object.hasOwn(r, m.b)) r[m.b]++;
  return r;
}

/** Nhãn nút thả bộ lọc bộ môn: không chọn → 'Tất cả bộ môn'; một → tên; nhiều → 'n bộ môn'. */
export function nhanNutBoMon(boMon) {
  const n = boMon?.size ?? 0;
  if (n === 0) return 'Tất cả bộ môn';
  return n === 1 ? NHAN_BO_MON_TS[[...boMon][0]] ?? [...boMon][0] : `${n} bộ môn`;
}

/**
 * Cây danh mục: bộ môn → loại, số đếm thật. `loc = { boMon: Set | null, trangThai, cheDoNhin }`; Set rỗng / null = mọi bộ môn.
 * Ở Ngầm (`cheDoNhin === 'ngam'`) bỏ nhóm cây xanh / kênh, hồ / công trình và bỏ chúng khỏi lựa chọn bộ môn.
 * Nhánh rỗng bị bỏ. Loại giảm dần theo `so`, đồng số theo mã loại. `ma` = khoá các mục của loại (theo thứ tự danh mục).
 */
export function cayDanhMuc(ds, loc = {}) {
  const { boMon = null, trangThai = 'tat-ca', cheDoNhin = null } = loc;
  const hien = new Set(boMonHienTheoCheDo(cheDoNhin));
  const chon = boMonChonHieuLuc(boMon, cheDoNhin);
  const loBo = chon.size > 0 ? chon : null;
  const theoBo = new Map(THU_TU_BO_MON.filter(b => hien.has(b)).map(b => [b, new Map()]));
  for (const m of ds ?? []) {
    const nhom = theoBo.get(m.b);
    if (!nhom) continue;
    if (loBo && !loBo.has(m.b)) continue;
    if (trangThai !== 'tat-ca' && m.s !== trangThai) continue;
    const l = m.l ?? '';
    let o = nhom.get(l);
    if (!o) { o = { l, t: m.t ?? null, kl: m.kl ?? null, nhan: nhanLoai(m), so: 0, ma: [] }; nhom.set(l, o); }
    o.so++;
    o.ma.push(m.k);
  }
  const out = [];
  for (const b of THU_TU_BO_MON) {
    if (!theoBo.has(b)) continue;
    const loai = [...theoBo.get(b).values()].sort((x, y) => y.so - x.so || (x.l < y.l ? -1 : x.l > y.l ? 1 : 0));
    if (!loai.length) continue;
    out.push({ b, nhan: NHAN_BO_MON_TS[b] ?? b, so: loai.reduce((a, l) => a + l.so, 0), loai });
  }
  return out;
}

const sosanh = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Mục không phải cây: quá hạn hoặc hạn ≤ homNay + 30 ngày. Quá hạn trước, rồi hạn tăng dần, rồi khoá. */
export function dsSapHan(ds, homNay, n = 50) {
  const han = coNgay(homNay) ? congNgay(homNay, 30) : null;
  const ra = [];
  for (const m of ds ?? []) {
    if (laCay(m)) continue;
    const qua = m.tt === 'qua-han';
    if (qua || (han && coNgay(m.h) && m.h.slice(0, 10) <= han)) ra.push(m);
  }
  ra.sort((a, b) => {
    const qa = a.tt === 'qua-han' ? 0 : 1, qb = b.tt === 'qua-han' ? 0 : 1;
    if (qa !== qb) return qa - qb;
    const ha = coNgay(a.h) ? a.h : '9999', hb = coNgay(b.h) ? b.h : '9999';
    return sosanh(ha, hb) || sosanh(a.k, b.k);
  });
  return ra.slice(0, n);
}

/** Mục có ngày lắp (trừ cây — spec §6b.2; ống luồn cáp vẫn là tài sản), mới nhất trước, rồi khoá. */
export function dsMoiLap(ds, n = 50) {
  const ra = (ds ?? []).filter(m => !laCay(m) && coNgay(m.n));
  ra.sort((a, b) => sosanh(b.n, a.n) || sosanh(a.k, b.k));
  return ra.slice(0, n);
}
