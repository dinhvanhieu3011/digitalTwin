// Hồ sơ lắp đặt & bảo trì MINH HOẠ cho mỗi tài sản (spec §6): hàm thuần, hạt giống cố định theo khoá đối tượng — cùng đầu vào
// cho cùng kết quả ở mọi lần dựng. Ngày là chuỗi 'YYYY-MM-DD', tính theo UTC. Không I/O.
import { hashSeed, rng } from '../../src/geo.js';

const NGAY_MS = 86400000;

function sao(v) { return JSON.parse(JSON.stringify(v)); }
function dongBang(o) {
  for (const v of Object.values(o)) { if (Array.isArray(v)) for (const m of v) Object.freeze(m); Object.freeze(v); }
  return Object.freeze(o);
}

/** Chu kỳ bảo trì mặc định theo nhóm: việc đầu tiên là việc chính (tính hạn kế tiếp); `thangMoc` = mốc cố định hằng năm. */
export const CHU_KY_MAC_DINH = dongBang({
  'den': [{ viec: 'Kiểm tra, vệ sinh chụp đèn', thang: 6 }, { viec: 'Thay bóng LED', thang: 60 }],
  'dien': [{ viec: 'Kiểm tra định kỳ', thang: 6 }, { viec: 'Đo cách điện', thang: 12 }],
  'van': [{ viec: 'Vận hành thử', thang: 6 }, { viec: 'Thay gioăng', thang: 36 }],
  'ho-ga': [{ viec: 'Nạo vét trước mùa mưa', thang: 12, thangMoc: 4 }],
  'tram-bom': [{ viec: 'Bảo dưỡng bơm', thang: 3 }],
  'cay': [{ viec: 'Cắt tỉa', thang: 6 }],
  'mat-nuoc': [{ viec: 'Vớt rác', thang: 1 }, { viec: 'Nạo vét', thang: 12 }],
  'khac': [{ viec: 'Kiểm tra', thang: 12 }],
});

const DON_VI_DIEN = ['Điện lực Thái Bình', 'Công ty CP Xây lắp điện PCC1'];
const DON_VI_NUOC = ['Công ty CP Cấp thoát nước Thái Bình', 'Tổng công ty Viwaseen'];
const DON_VI_CAY = ['Công ty Công viên cây xanh Thái Bình'];
const DON_VI_KHAC = ['Ban QLDA KCN Sông Khoai'];
const DON_VI = {
  'den': DON_VI_DIEN, 'dien': DON_VI_DIEN,
  'van': DON_VI_NUOC, 'ho-ga': DON_VI_NUOC, 'tram-bom': DON_VI_NUOC, 'mat-nuoc': DON_VI_NUOC,
  'cay': DON_VI_CAY, 'khac': DON_VI_KHAC,
};

/** Khoá nhóm bảo trì của một đối tượng: bộ môn + loại (+ công năng nếu là tài sản của lô). */
export function nhomBaoTri({ boMon, loai, congNang } = {}) {
  if (loai === 'tram-bom') return 'tram-bom'; // trước luật bộ môn mặt nước: "Trạm bơm số 3" (04_HoDieuHoa_Kenh.ifc) theo lịch trạm bơm
  if (boMon === 'mat-nuoc') return 'mat-nuoc';
  if (loai === 'den') return 'den';
  if (loai === 'tu-dien' || loai === 'tba' || loai === 'rmu') return 'dien';
  if (loai === 'van' || loai === 'tru-cuu-hoa') return 'van';
  if ((loai === 'ho-ga' || loai === 'cua-xa') && (boMon === 'thoat-mua' || boMon === 'thoat-thai')) return 'ho-ga';
  if (loai === 'cay') return 'cay';
  if (congNang === 'dien') return 'dien';
  if (congNang === 'xlnt' || congNang === 'cap-nuoc') return 'tram-bom';
  if (congNang === 'ho-dieu-hoa') return 'mat-nuoc';
  return 'khac';
}

/** Gộp `chu-ky-bao-tri.json` (đối tượng đã parse, hoặc null) lên bảng mặc định; mục sai dạng → Error nêu tệp và khoá. */
export function docChuKy(file) {
  const bang = sao(CHU_KY_MAC_DINH);
  if (file == null) return bang;
  if (typeof file !== 'object' || Array.isArray(file)) throw new Error('chu-ky-bao-tri.json: nội dung phải là đối tượng {nhóm: [{viec, thang}]}');
  for (const [khoa, mang] of Object.entries(file)) {
    const loi = (ly) => new Error(`chu-ky-bao-tri.json: khoá "${khoa}" ${ly}`);
    if (!Array.isArray(mang) || mang.length === 0) throw loi('phải là mảng không rỗng các {viec, thang}');
    bang[khoa] = mang.map((m, i) => {
      if (!m || typeof m !== 'object' || typeof m.viec !== 'string' || !m.viec.trim()) throw loi(`mục ${i}: "viec" phải là chuỗi không rỗng`);
      if (typeof m.thang !== 'number' || !Number.isFinite(m.thang) || m.thang <= 0) throw loi(`mục ${i}: "thang" phải là số > 0`);
      const out = { viec: m.viec, thang: m.thang };
      if (m.thangMoc != null) {
        if (!Number.isInteger(m.thangMoc) || m.thangMoc < 1 || m.thangMoc > 12) throw loi(`mục ${i}: "thangMoc" phải là số nguyên 1..12`);
        out.thangMoc = m.thangMoc;
      }
      return out;
    });
  }
  return bang;
}

// ── Ngày UTC 'YYYY-MM-DD' ──
const toMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const toStr = (ms) => new Date(ms).toISOString().slice(0, 10);
const cachNgay = (a, b) => Math.round((toMs(b) - toMs(a)) / NGAY_MS);
const congNgay = (s, n) => toStr(toMs(s) + n * NGAY_MS);
/** Cộng `n` tháng, kẹp ngày cuối tháng (2025-01-31 + 1 tháng = 2025-02-28). */
function congThang(s, n) {
  const t = +s.slice(5, 7) - 1 + n;
  const y = +s.slice(0, 4) + Math.floor(t / 12);
  const m = ((t % 12) + 12) % 12;
  const cuoiThang = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toStr(Date.UTC(y, m, Math.min(+s.slice(8, 10), cuoiThang)));
}
/** Ngày đều trong [a, b]: a + floor(r() × (số ngày a..b + 1)). */
const ngayDeu = (r, a, b) => congNgay(a, Math.floor(r() * (cachNgay(a, b) + 1)));

/**
 * Chuỗi mốc của việc chính từ `ngayLap`, trả `{ da: các mốc ≤ homNay, tiep: mốc đầu tiên > homNay }`.
 * Mốc k = ngayLap + k × thang tháng (tính từ gốc, không trôi ngày do kẹp cuối tháng). Có `thangMoc`: gốc là ngày 01 của
 * tháng `thangMoc` đầu tiên NGAY SAU ngayLap (đúng ngày 01/thangMoc của ngayLap thì lấy năm sau), rồi cách nhau `thang` tháng.
 */
function chuoiMoc(ngayLap, viecChinh, homNay) {
  let goc = ngayLap;
  let k = 1;
  if (viecChinh.thangMoc) {
    const nam = +ngayLap.slice(0, 4);
    const m = String(viecChinh.thangMoc).padStart(2, '0');
    goc = `${nam}-${m}-01`;
    if (goc <= ngayLap) goc = `${nam + 1}-${m}-01`;
    k = 0;
  }
  const da = [];
  for (; k < 100000; k++) {
    const moc = congThang(goc, k * viecChinh.thang);
    if (moc > homNay) return { da, tiep: moc };
    da.push(moc);
  }
  throw new Error('chu-ky-bao-tri.json: chu kỳ quá ngắn');
}

const CONG_SUAT_DEN = { CotDen: 'LED 150 W', Cot2Den: 'LED 250 W', Dien3Den: 'LED 250 W' };

/**
 * Hồ sơ minh hoạ của một tài sản. Thứ tự gọi r() cố định (mỗi bước có chữ số trong thân hàm):
 * ngayLap → donViLap → "bỏ mốc cuối" (luôn tiêu thụ 1 lần, kể cả khi chưa có mốc nào) → "cần kiểm tra" (chỉ khi chưa quá hạn)
 * → số ngày nghiệm thu → (đèn) có thay bóng → (có thì) ngày thay bóng.
 * `chuKy` = bảng từ docChuKy; `homNay` 'YYYY-MM-DD'.
 */
export function sinhHoSo({ khoa, boMon, loai, tenLoai, trangThai, congNang }, { homNay, chuKy }) {
  const hoSo = { ngayLap: null, donViLap: null, viec: [], lanGanNhat: null, hanKeTiep: null, tinhTrang: 'chua-lap', lichSu: [] };
  const nhom = nhomBaoTri({ boMon, loai, congNang });
  const viecs = chuKy?.[nhom] ?? CHU_KY_MAC_DINH[nhom];
  hoSo.viec = viecs.map(({ viec, thang }) => ({ viec, thang }));
  if (trangThai === 'chua-lam') return hoSo;

  const r = rng(hashSeed(khoa));
  // 1. ngày lập
  const ngayLap = trangThai === 'dang-lam' ? ngayDeu(r, '2026-01-01', homNay) : ngayDeu(r, '2024-01-01', '2025-12-31');
  hoSo.ngayLap = ngayLap;
  // 2. đơn vị lập
  const dsDonVi = DON_VI[nhom];
  hoSo.donViLap = dsDonVi[Math.floor(r() * dsDonVi.length)];
  // 3. mốc việc chính
  const { da, tiep } = chuoiMoc(ngayLap, viecs[0], homNay);
  const boMocCuoi = r() < 0.06 && da.length >= 1;
  let mocDaLam = da;
  if (boMocCuoi) {
    mocDaLam = da.slice(0, -1);
    hoSo.hanKeTiep = da[da.length - 1];
  } else hoSo.hanKeTiep = tiep;
  hoSo.lanGanNhat = mocDaLam.length ? mocDaLam[mocDaLam.length - 1] : null;
  // 4. tình trạng
  if (hoSo.hanKeTiep < homNay) hoSo.tinhTrang = 'qua-han';
  else hoSo.tinhTrang = r() < 0.08 ? 'can-kiem-tra' : 'tot';
  // 5. lịch sử: Lắp đặt, Nghiệm thu (+7…20 ngày), tối đa 3 mốc gần nhất đã làm (sau nghiệm thu)
  const ngayNT = congNgay(ngayLap, 7 + Math.floor(r() * 14));
  const ngayNghiemThu = ngayNT > homNay ? homNay : ngayNT; // hồ sơ đang thi công chưa thể nghiệm thu sau hôm nay
  const them = [];
  // 6. đèn
  let thayBong = null;
  if (loai === 'den') {
    const gioChay = Math.round(cachNgay(ngayLap, homNay) * 11.5);
    let lanThayBong = null;
    if (r() < 0.15 && ngayNghiemThu < homNay) {
      // sau nghiệm thu (bóng thay khi đã vận hành) để lịch sử vẫn tăng dần với hai dòng đầu cố định
      lanThayBong = ngayDeu(r, congNgay(ngayNghiemThu, 1), homNay);
      thayBong = { ngay: lanThayBong, viec: 'Thay bóng LED' };
    }
    hoSo.den = { congSuat: CONG_SUAT_DEN[tenLoai] ?? 'LED 150 W', gioChay, lanThayBong };
  }
  // tối đa 3 mốc gần nhất; có dòng thay bóng thì còn 2 mốc để tổng ≤ 5 dòng. Sắp tăng dần theo ngày (sắp ổn định: Lắp đặt đứng đầu).
  const mocGanNhat = mocDaLam.filter((n) => n > ngayNghiemThu).slice(-(thayBong ? 2 : 3)).map((ngay) => ({ ngay, viec: viecs[0].viec }));
  them.push(...mocGanNhat);
  if (thayBong) them.push(thayBong);
  hoSo.lichSu = [{ ngay: ngayLap, viec: 'Lắp đặt' }, { ngay: ngayNghiemThu, viec: 'Nghiệm thu, bàn giao' }, ...them]
    .sort((a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : 0));
  return hoSo;
}
