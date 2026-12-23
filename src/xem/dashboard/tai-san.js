// Hàm thuần của màn Tài sản & Bảo trì: thống kê KPI, cây danh mục. Không DOM, không React.
import { BO_MON, TEN_LOAI } from '../che-do-nhin.js';
import { NHAN_BO_MON_TS, NHAN_CONG_NANG } from '../tai-san.js';

/** Loại không tính vào chỉ số tài sản (cây có số riêng). */
export const KHONG_KPI = new Set(['cay']);

/** Thứ tự bộ môn trong cây: 7 bộ môn hạ tầng rồi chiếu sáng, cây xanh, kênh / hồ, công trình. */
export const THU_TU_BO_MON = Object.freeze([...BO_MON.map(b => b.ma), 'chieu-sang', 'cay-xanh', 'mat-nuoc', 'cong-trinh']);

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

/** Số liệu KPI: `tong` = mục điểm (có `v`) không thuộc KHONG_KPI, `daLap` trong số đó đã làm; tuyến (không có `v`) chỉ tính chiều dài. */
export function thongKeTaiSan(ds) {
  const r = { tong: 0, daLap: 0, tyLeLap: 0, cay: 0, kmTuyen: 0 };
  let met = 0;
  for (const m of ds ?? []) {
    if (KHONG_KPI.has(m.l)) r.cay++;
    else if (Array.isArray(m.v)) { r.tong++; if (m.s === 'da-lam') r.daLap++; }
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
