// Kho tài sản phía trình duyệt: danh mục `tai-san/danh-muc.json` (chỉ mục ngang, tra nhanh theo khoá / điểm bấm) + chi tiết nạp trễ
// theo bộ môn (`chi-tiet-<b>.json`) + nội dung thẻ thông tin. Thuần JS: không THREE, không DOM — test trong Node.
import { BO_MON, TEN_LOAI, hangDoiTuong } from './che-do-nhin.js';
import { fmtSo } from './dashboard/logic.js';
import { pointInRing } from '../geo.js';
import { nhomQuanTrac } from './quan-trac-nuoc-thai.js';

/** Nhãn bộ môn của hồ sơ tài sản (7 bộ môn hạ tầng + chiếu sáng, cây xanh, kênh / hồ, công trình hạ tầng). */
export const NHAN_BO_MON_TS = Object.freeze({
  ...Object.fromEntries(BO_MON.map(b => [b.ma, b.nhan])),
  'chieu-sang': 'Chiếu sáng', 'cay-xanh': 'Cây xanh', 'mat-nuoc': 'Kênh, hồ', 'cong-trinh': 'Công trình hạ tầng',
});

export const NHAN_CONG_NANG = {
  xlnt: 'Xử lý nước thải', dien: 'Điện', 'cap-nuoc': 'Cấp nước', 'ho-dieu-hoa': 'Hồ điều hoà',
  'dieu-hanh': 'Điều hành', 'dich-vu': 'Dịch vụ', 'the-thao': 'Thể thao', khac: 'Khác',
};
const TRANG_THAI_THI_CONG = { 'da-lam': 'Đã thi công', 'dang-lam': 'Đang thi công', 'chua-lam': 'Theo quy hoạch' };
const TINH_TRANG = { tot: 'Tốt', 'can-kiem-tra': 'Cần kiểm tra', 'qua-han': 'Quá hạn', 'chua-lap': 'Chưa lắp' };
const LOAI_TUYEN = new Set(['ong', 'co', 'cong', 'ong-luon']);
const LOAI_CO_CHIEU_SAU = new Set(['ho-ga', 'cua-xa']);
const O = 10; // cạnh ô lưới (m); bán kính tìm tối đa = O để chỉ cần duyệt 3×3 ô

/** Số hữu hạn hoặc null. */
const so = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const chu = v => (v == null || v === '' ? null : String(v));
const fmt2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt6 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
const fmt0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** Cao độ có dấu: '+1,10 m', '−3,39 m'; thiếu / -9999 → null. */
function caoDo(v) {
  const n = so(v);
  if (n == null || n <= -9999) return null;
  const r = Math.round(n * 100) / 100;
  return `${r < 0 ? '−' : '+'}${fmt2.format(Math.abs(r))} m`;
}

/** Toạ độ cục bộ (m, 2 số lẻ), số âm dùng dấu trừ '−' như cao độ: '−1.260,72'. */
function toaDo(v) {
  const r = Math.round(v * 100) / 100;
  return `${r < 0 ? '−' : ''}${fmt2.format(Math.abs(r))}`;
}

/** 'YYYY-MM-DD' → 'dd/mm/yyyy'; không đúng dạng → null. */
function ngayVN(s) {
  const m = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
}

/** Các vành của mục mặt nước: `vanh` (phần lớn nhất) + `vanhPhu` (phần rời còn lại); vành < 3 đỉnh bị bỏ. */
export function cacVanh(m) {
  const ds = [m?.vanh, ...(Array.isArray(m?.vanhPhu) ? m.vanhPhu : [])];
  return ds.filter(r => Array.isArray(r) && r.length >= 3);
}

function areaRing(ring) {
  let a = 0;
  for (let i = 0, n = ring.length, j = n - 1; i < n; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a) / 2;
}

/**
 * Một điểm chắc chắn nằm trong vành `ring`: tâm hộp bao nếu nằm trong; không thì quét các đường ngang (giữa, ¼, ¾, …) và lấy
 * trung điểm của khoảng cắt rộng nhất (vành lõm, chữ L, kênh cong). → [x, y].
 */
function diemTrongVanh(ring) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const tam = [(x0 + x1) / 2, (y0 + y1) / 2];
  if (pointInRing(tam[0], tam[1], ring)) return tam;
  let tot = null, rongTot = -1;
  for (const t of [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875]) {
    const y = y0 + (y1 - y0) * t;
    const xs = [];
    for (let i = 0, n = ring.length, j = n - 1; i < n; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i];
      if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      if (xs[k + 1] - xs[k] > rongTot) { rongTot = xs[k + 1] - xs[k]; tot = [(xs[k] + xs[k + 1]) / 2, y]; }
    }
  }
  return tot ?? [ring[0][0], ring[0][1]];
}

/**
 * Điểm camera bay tới của mục: mặt nước → điểm nằm trong vành có diện tích lớn nhất (kênh nhiều phần: tâm hộp bao chung `v` có
 * thể rơi ra đất trống); điểm → `v`; tuyến → điểm giữa `g`. → [x, y] (Đông, Bắc) | null.
 */
export function diemBay(muc) {
  if (!muc) return null;
  if (muc.b === 'mat-nuoc') {
    const vanh = cacVanh(muc);
    if (vanh.length) return diemTrongVanh(vanh.reduce((a, r) => (areaRing(r) > areaRing(a) ? r : a)));
  }
  const v = Array.isArray(muc.v) ? muc.v : muc.g;
  return Array.isArray(v) && so(v[0]) != null && so(v[1]) != null ? [v[0], v[1]] : null;
}

// ---- đối tượng ngầm: dấu chọn nhìn xuyên, cọc + nhãn độ sâu ----
/** Đỉnh hộp thấp hơn mặt đất quá mức này (m) mới coi là điểm ngầm (hố ga nắp ngang mặt đất vẫn là nổi). */
export const NGUONG_NGAM = 0.3;
const tuyenCua = muc => !!muc && (muc.d != null || LOAI_TUYEN.has(muc.l));
const hopLe = ct => Array.isArray(ct?.truc) ? ct.truc.filter(t => Array.isArray(t) && t.length >= 2 && t.every(p => Array.isArray(p) && p.slice(0, 3).every(v => so(v) != null))) : [];

/** Đỉnh hộp (cao độ IFC) của mục điểm: v[2] + kt[2] | null. */
function dinhHop(muc, ct) {
  const z = Array.isArray(muc?.v) ? so(muc.v[2]) : null;
  const h = Array.isArray(ct?.kt) ? so(ct.kt[2]) : null;
  return z != null && h != null && h >= 0 ? z + h : null;
}

/**
 * Mục có nằm dưới đất không: tuyến (ống, cống, ống luồn) luôn ngầm; điểm ngầm khi có `zMat` và đỉnh hộp `v[2] + kt[2]` thấp hơn
 * `zMat − 0,3` (hố ga chìm, cửa xả, van ngầm). Lô, mặt nước, đèn, cây, chưa có chi tiết → false (giữ dấu chọn cũ).
 */
export function laNgam(muc, chiTiet) {
  if (!muc || muc.k?.startsWith('lo:') || muc.b === 'mat-nuoc') return false;
  if (tuyenCua(muc)) return true;
  const mat = so(chiTiet?.zMat), dinh = dinhHop(muc, chiTiet);
  return mat != null && mat > -9999 && dinh != null && dinh < mat - NGUONG_NGAM;
}

/** Mặt đất + đỉnh (cao độ IFC) của đối tượng ngầm; tuyến: mặt đất = zMat | caoDoGoc, đỉnh = đáy + 2 × bán kính. */
function matVaDinh(muc, ct, caoDoGoc) {
  if (!laNgam(muc, ct)) return null;
  if (!tuyenCua(muc)) return { mat: ct.zMat, dinh: dinhHop(muc, ct) };
  const mat = so(ct?.zMat) ?? so(caoDoGoc);
  const r = so(ct?.banKinh);
  if (mat == null || r == null || r < 0) return null;
  let day = so(ct?.caoDoDay);
  if (day == null || day <= -9999) {
    const zs = hopLe(ct).flat().map(p => p[2]);
    if (!zs.length) return null;
    day = Math.min(...zs) - r;
  }
  return { mat, dinh: day + 2 * r };
}

/** Độ sâu (m) = mặt đất − đỉnh đối tượng ngầm (≥ 0); không ngầm / thiếu số liệu → null. `caoDoGoc` = mặt đất khi tuyến không có zMat. */
export function doSau(muc, chiTiet, caoDoGoc = null) {
  const m = matVaDinh(muc, chiTiet, caoDoGoc);
  return m ? Math.max(0, m.mat - m.dinh) : null;
}

/** Điểm gần (x, y) nhất trên các đoạn trục → [x, y] | null. */
function ganNhatTrenTruc(truc, x, y) {
  let tot = null, dTot = Infinity;
  for (const t of truc) for (let i = 1; i < t.length; i++) {
    const [ax, ay] = t[i - 1], [bx, by] = t[i];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const k = L2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
    const px = ax + dx * k, py = ay + dy * k, d = Math.hypot(px - x, py - y);
    if (d < dTot) { dTot = d; tot = [px, py]; }
  }
  return tot;
}

/**
 * Cọc đứng của đối tượng ngầm: { x, y (Đông, Bắc), zMat (đầu trên, mặt đất), zDinh (đầu dưới, đỉnh đối tượng; = zMat − doSau) } cao độ
 * IFC | null. Điểm: tại v; tuyến: điểm trên trục gần `g` nhất (cọc chạm đúng ống, kể cả khi g rơi giữa các đoạn rời).
 */
export function cocNgam(muc, chiTiet, caoDoGoc = null) {
  const m = matVaDinh(muc, chiTiet, caoDoGoc);
  if (!m) return null;
  let xy;
  if (tuyenCua(muc)) {
    const truc = hopLe(chiTiet);
    if (!truc.length) return null;
    const g = Array.isArray(muc.g) && so(muc.g[0]) != null && so(muc.g[1]) != null ? muc.g : truc[0][0];
    xy = ganNhatTrenTruc(truc, g[0], g[1]);
  } else xy = [muc.v[0], muc.v[1]];
  if (!xy) return null;
  return { x: xy[0], y: xy[1], zMat: m.mat, zDinh: Math.min(m.mat, m.dinh) };
}

const fmt1 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Nhãn độ sâu 'sâu 0,4 m' | null. */
export const nhanSau = d => (so(d) == null ? null : `sâu ${fmt1.format(d)} m`);

// ---- kết nối của tuyến: tài sản điểm / mặt nước ở hai đầu (suy từ hình học IFC, IFC không có quan hệ nối giữa cống và hố ga) ----
/** Hai đầu mút trùng nhau khi cách ≤ mức này (m): khe giữa các đoạn `#n` của cùng một tuyến. */
export const NGUONG_TRUNG_DAU = 0.3;
/** Loại tài sản điểm có thể là đầu nối của tuyến. */
export const LOAI_DAU_NOI = Object.freeze(['ho-ga', 'cua-xa', 'tram-bom', 'van', 'tru-cuu-hoa']);
/** Bán kính bắt đầu nối = max(kt[0], kt[1]) / 2 + mức này (m); thiết bị chưa có kt → BAN_KINH_KHONG_KT. */
const LE_DAU_NOI = 1.0, BAN_KINH_KHONG_KT = 3;

/**
 * Đầu mút của tuyến (chiTiet.truc: mỗi đoạn một mảng đỉnh): đỉnh đầu / cuối của từng đoạn mà không trùng (≤ 0,3 m, mặt bằng) đầu mút
 * của đoạn khác cùng tuyến. → [[x, y, z], …] theo thứ tự đoạn.
 */
export function dauTuyen(chiTiet) {
  const doan = hopLe(chiTiet);
  const dau = doan.flatMap((t, i) => [{ p: t[0], i }, { p: t[t.length - 1], i }]);
  return dau.filter(a => !dau.some(b => b.i !== a.i && Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) <= NGUONG_TRUNG_DAU)).map(a => a.p.slice(0, 3));
}

/**
 * Tài sản nối vào hai đầu tuyến `muc`: với mỗi đầu mút (dauTuyen), tài sản điểm cùng bộ môn loại LOAI_DAU_NOI gần nhất có tâm trong
 * bán kính max(kt[0], kt[1]) / 2 + 1 m (kt từ chi tiết đã nạp; chưa có → 3 m); không có thì kênh / hồ chứa đầu mút (cống ngang đường
 * nối kênh với hồ). Không trùng. → Muc[].
 */
export function ketNoi(kho, muc, chiTiet) {
  if (!kho || !muc) return [];
  const ra = [];
  for (const [x, y] of dauTuyen(chiTiet)) {
    const m = kho.dauNoiGan(x, y, muc.b) ?? kho.timMatNuoc(x, y);
    if (m && m.k !== muc.k && !ra.includes(m)) ra.push(m);
  }
  return ra;
}

/** Bộ môn danh mục → mã lớp ngầm (BO_MON của che-do-nhin.js): chiếu sáng nằm trong lớp điện hạ thế; không có lớp → null. */
export function lopNgamCua(b) {
  const ma = b === 'chieu-sang' ? 'dien-ha-the' : b;
  return BO_MON.some(x => x.ma === ma) ? ma : null;
}

/**
 * Kho tài sản. `danhMuc` = nội dung danh-muc.json; `layChiTiet(boMon)` → object { [khoá]: chiTiet } của bộ môn (bất đồng bộ).
 */
export function taoKhoTaiSan(danhMuc, { layChiTiet } = {}) {
  const ds = Array.isArray(danhMuc?.taiSan) ? danhMuc.taiSan : [];
  const nguon = danhMuc?.nguon ?? {};
  const theoKhoa = new Map(), theoCho = new Map(), luoi = new Map(), matNuoc = [];
  for (const m of ds) {
    if (typeof m?.k !== 'string') continue;
    theoKhoa.set(m.k, m);
    if (Array.isArray(m.cd)) for (const id of m.cd) theoCho.set(id, m);
    if (Array.isArray(m.v) && so(m.v[0]) != null && so(m.v[1]) != null) {
      const key = `${Math.floor(m.v[0] / O)},${Math.floor(m.v[1] / O)}`;
      const o = luoi.get(key);
      if (o) o.push(m); else luoi.set(key, [m]);
    }
    if (m.b === 'mat-nuoc') {
      const vanh = cacVanh(m);
      if (vanh.length) matNuoc.push({ m, vanh, dt: vanh.reduce((t, r) => t + areaRing(r), 0) });
    }
  }
  const dem = new Map(); // bộ môn → Promise<object | null>
  const daNap = new Map(); // bộ môn → object chi tiết đã về (tra đồng bộ: kt của đầu nối)

  function nap(b) {
    let p = dem.get(b);
    if (!p) {
      p = Promise.resolve().then(() => layChiTiet(b)).then(o => { daNap.set(b, o ?? {}); return o ?? {}; }, () => { dem.delete(b); return null; });
      dem.set(b, p);
    }
    return p;
  }
  const DAU_NOI = new Set(LOAI_DAU_NOI);
  const TIM_XA = 30; // m: bán kính quét lưới khi tìm đầu nối (trạm bơm lớn); từng mục còn kiểm bán kính riêng

  return {
    homNay: danhMuc?.homNay ?? null,
    ds,
    theoKhoa: k => theoKhoa.get(k) ?? null,
    theoChoDat: id => theoCho.get(id) ?? null,
    nguonTep: b => nguon[b] ?? null,
    /** Mục điểm gần (x, y) nhất trong `banKinh` m (tối đa 10 m), thuộc `loais`; hoà → `k` nhỏ hơn. */
    timGan(x, y, loais, banKinh = 3) {
      const bk = Math.min(Math.max(banKinh, 0), O);
      const loai = new Set(loais ?? []);
      const ix = Math.floor(x / O), iy = Math.floor(y / O);
      let tot = null, dTot = Infinity;
      for (let i = ix - 1; i <= ix + 1; i++) for (let j = iy - 1; j <= iy + 1; j++) {
        for (const m of luoi.get(`${i},${j}`) ?? []) {
          if (!loai.has(m.l)) continue;
          const d = Math.hypot(m.v[0] - x, m.v[1] - y);
          if (d > bk) continue;
          if (d < dTot || (d === dTot && m.k < tot.k)) { tot = m; dTot = d; }
        }
      }
      return tot;
    },
    /**
     * Đầu nối của tuyến tại (x, y): mục điểm bộ môn `b`, loại LOAI_DAU_NOI, cách ≤ max(kt[0], kt[1]) / 2 + 1 m (kt của chi tiết đã nạp;
     * chưa có → 3 m); gần nhất, hoà → `k` nhỏ hơn. → Muc | null.
     */
    dauNoiGan(x, y, b) {
      const ct = daNap.get(b) ?? {};
      const n = Math.ceil(TIM_XA / O), ix = Math.floor(x / O), iy = Math.floor(y / O);
      let tot = null, dTot = Infinity;
      for (let i = ix - n; i <= ix + n; i++) for (let j = iy - n; j <= iy + n; j++) {
        for (const m of luoi.get(`${i},${j}`) ?? []) {
          if (m.b !== b || !DAU_NOI.has(m.l)) continue;
          const kt = ct[m.k]?.kt;
          const bk = Array.isArray(kt) && so(kt[0]) != null && so(kt[1]) != null ? Math.max(kt[0], kt[1]) / 2 + LE_DAU_NOI : BAN_KINH_KHONG_KT;
          const d = Math.hypot(m.v[0] - x, m.v[1] - y);
          if (d > Math.min(bk, TIM_XA)) continue;
          if (d < dTot || (d === dTot && m.k < tot.k)) { tot = m; dTot = d; }
        }
      }
      return tot;
    },
    /** Mặt nước chứa điểm (xét mọi phần rời: vanh + vanhPhu); nhiều mục → tổng diện tích nhỏ nhất. */
    timMatNuoc(x, y) {
      let tot = null;
      for (const e of matNuoc) if (e.vanh.some(r => pointInRing(x, y, r)) && (!tot || e.dt < tot.dt)) tot = e;
      return tot ? tot.m : null;
    },
    /** Chi tiết của một mục (nạp `chi-tiet-<bộ môn>` một lần); lỗi / không có → null. */
    async chiTiet(k) {
      const m = theoKhoa.get(k);
      if (!m?.b) return null;
      const o = await nap(m.b);
      return o?.[k] ?? null;
    },
  };
}

/** Khoá tài sản của đối tượng đang chọn: `khoa` nếu có; hàng hạ tầng → 'ifc:<GlobalId>' (bỏ hậu tố '#n' của mã). */
export function khoaCua(doiTuongChon) {
  if (!doiTuongChon) return null;
  if (typeof doiTuongChon.khoa === 'string' && doiTuongChon.khoa !== '') return doiTuongChon.khoa;
  if (doiTuongChon.cls === 'ha_tang') {
    const ma = chu(doiTuongChon.row?.ma);
    if (ma != null) return `ifc:${ma.split('#')[0]}`;
  }
  return null;
}

/**
 * Cách dựng mô hình BIM của mục: GLB riêng, ống sinh theo tuyến (cần `chiTiet.dn`), cây, hoặc không có. GLB mặt nước là chính phần tử
 * (không phải mẫu đại diện của loại) → `coGian: false`: khung BIM không co giãn theo `kt`, thước theo hộp bao GLB (như lô).
 */
export function bimCua(muc, base, chiTiet) {
  if (!muc) return { kieu: 'khong', lyDo: 'Bản dựng chưa có hồ sơ tài sản' };
  const bim = chu(muc.bim);
  if (bim != null) {
    const nguon = { kieu: 'glb', url: bim.startsWith('/mo-hinh/') ? bim : `${base}/bim/${bim}` };
    if (muc.b === 'mat-nuoc' || bim.startsWith('phan-tu/')) nguon.coGian = false; // mặt nước, cống theo hình IFC: GLB là chính phần tử
    return nguon;
  }
  if (muc.d != null || LOAI_TUYEN.has(muc.l)) return { kieu: 'ong', dn: so(chiTiet?.dn), dai: so(muc.d) };
  if (muc.l === 'cay') return { kieu: 'cay' };
  return { kieu: 'khong', lyDo: 'Chưa có mô hình BIM cho loại này' };
}

const them = (dong, nhan, gt) => { if (gt != null && gt !== '') dong.push([nhan, gt]); };

/**
 * Nội dung thẻ thông tin. `xy` (tuỳ chọn) = toạ độ cục bộ điểm bấm, dùng khi mục không phải điểm (tuyến, lô, mặt nước). `ketNoi`
 * (tuỳ chọn, Muc[] của ketNoi) → nhóm "Kết nối": dòng [tên loại, 'tên · mã ngắn'], `khoa` song song từng dòng (bấm → bay tới).
 * `quanTrac` (tuỳ chọn, nội dung quan-trac-nuoc-thai.json) → lô công năng xlnt có trạm trong đó: thêm hai nhóm quan trắc nước thải cuối thẻ.
 * → { tieuDe, phu, nhom: [{ ten, nguon, minhHoa, dong: [[nhãn, giá trị]], khoa? }] }; giá trị thiếu → bỏ dòng.
 */
export function noiDungThe({ muc, chiTiet, row, lonLat, nguonTep, xy, ketNoi: dsNoi, quanTrac } = {}) {
  if (!muc) {
    const h = hangDoiTuong(row);
    return { tieuDe: h.tieuDe, phu: null, nhom: [{ ten: 'Thông số', nguon: null, minhHoa: false, dong: h.dong }] };
  }
  const ct = chiTiet ?? {};
  const lo = muc.k.startsWith('lo:');
  const matNuoc = muc.b === 'mat-nuoc';
  const ma = muc.k.slice(muc.k.indexOf(':') + 1);
  const tenLoai = TEN_LOAI[muc.l] ?? muc.l ?? null;
  const tieuDe = lo ? (chu(muc.ten) ?? 'Công trình hạ tầng')
    : [tenLoai, chu(matNuoc ? muc.ten ?? muc.t : muc.t)].filter(Boolean).join(' · ') || 'Tài sản';
  const phu = lo ? ma : ma.slice(0, 8);
  const nguonNhom = lo ? 'Bảng công trình hạ tầng' : (nguonTep ? `IFC · ${nguonTep}` : 'IFC');
  const tuyen = muc.d != null || LOAI_TUYEN.has(muc.l);

  // Nhóm 1: thông số
  const ts = [];
  them(ts, 'Bộ môn', NHAN_BO_MON_TS[muc.b] ?? chu(muc.b));
  if (lo) them(ts, 'Loại', `Công trình hạ tầng · ${NHAN_CONG_NANG[muc.l] ?? muc.l}`);
  else {
    them(ts, 'Loại', tenLoai);
    if (!matNuoc) them(ts, 'Tên loại', chu(muc.t));
    them(ts, 'Mã IFC', ma);
    them(ts, 'Lớp IFC', chu(ct.lop));
  }
  const kt = Array.isArray(ct.kt) ? ct.kt.map(so) : [];
  if (kt.length === 3 && kt.every(v => v != null && v >= 0)) them(ts, 'Kích thước', `${kt.map(v => fmt2.format(v)).join(' × ')} m`);
  const dn = so(ct.dn);
  if (dn != null && dn > 0) them(ts, 'Đường kính', `DN ${Math.round(dn)}`);
  const cl = Array.isArray(ct.thongSo?.chatLieu) ? ct.thongSo.chatLieu.filter(Boolean) : [];
  if (cl.length) them(ts, 'Chất liệu', cl.join(', '));
  else them(ts, 'Chất liệu', chu(ct.vatLieu));
  them(ts, 'Hãng sản xuất', chu(ct.thongSo?.hangSX));
  them(ts, 'Năm sản xuất', ct.thongSo?.namSX != null ? String(ct.thongSo.namSX) : null);
  const d = so(muc.d);
  if (tuyen && d != null && d >= 0) them(ts, 'Chiều dài', `${fmtSo(d, 1)} m`);
  if (matNuoc) {
    const dt = so(ct.dienTich), cv = so(ct.chuVi);
    if (dt != null && dt >= 0) them(ts, 'Diện tích', `${fmt0.format(dt)} m²`);
    if (cv != null && cv >= 0) them(ts, 'Chu vi', `${fmtSo(cv, 1)} m`);
    them(ts, 'Cao độ mặt nước', caoDo(ct.caoDo));
  }
  them(ts, 'Trạng thái thi công', TRANG_THAI_THI_CONG[muc.s] ?? null);

  // Nhóm 2: vị trí & cao độ
  const vt = [];
  const p = Array.isArray(muc.v) && so(muc.v[0]) != null && so(muc.v[1]) != null ? muc.v : xy;
  if (Array.isArray(p) && so(p[0]) != null && so(p[1]) != null) them(vt, 'Toạ độ cục bộ', `${toaDo(p[0])}; ${toaDo(p[1])} m`);
  if (Array.isArray(lonLat) && so(lonLat[0]) != null && so(lonLat[1]) != null) {
    them(vt, 'Kinh độ', fmt6.format(lonLat[0]));
    them(vt, 'Vĩ độ', fmt6.format(lonLat[1]));
  }
  if (!lo) {
    const day = so(ct.caoDoDay) ?? (Array.isArray(muc.v) ? so(muc.v[2]) : null);
    const mat = so(ct.zMat);
    const dayOk = day != null && day > -9999, matOk = mat != null && mat > -9999;
    if (dayOk) them(vt, 'Cao độ đáy', caoDo(day));
    if (matOk) them(vt, 'Cao độ mặt đất', caoDo(mat));
    // tuyến: đỉnh ống (đáy + 2 × bán kính) tới mặt đất, như nhãn độ sâu trên cảnh; thiếu bán kính → đáy tới mặt đất (như hố ga)
    const sauTuyen = tuyen && matOk && so(ct.banKinh) != null ? doSau(muc, ct) : null;
    if (sauTuyen != null) them(vt, 'Chiều sâu', `${fmt2.format(sauTuyen)} m`);
    else if (dayOk && matOk && (tuyen || LOAI_CO_CHIEU_SAU.has(muc.l)) && mat >= day) them(vt, 'Chiều sâu', `${fmt2.format(mat - day)} m`);
  }

  // Nhóm 3: lắp đặt & bảo trì (minh hoạ)
  const bt = [];
  const hs = ct.hoSo ?? {};
  const tinhTrang = chu(hs.tinhTrang) ?? chu(muc.tt);
  const ngayLap = ngayVN(hs.ngayLap ?? muc.n);
  const chuaLap = tinhTrang === 'chua-lap' || muc.s === 'chua-lam';
  them(bt, 'Ngày lắp', ngayLap ?? (chuaLap ? 'Chưa lắp' : null));
  them(bt, 'Đơn vị lắp đặt', chu(hs.donViLap));
  for (const v of Array.isArray(hs.viec) ? hs.viec : []) {
    const t = so(v?.thang);
    if (chu(v?.viec) && t != null) bt.push(['Chu kỳ', `${v.viec} · ${t} tháng`]);
  }
  them(bt, 'Lần bảo trì gần nhất', ngayVN(hs.lanGanNhat));
  them(bt, 'Hạn kế tiếp', ngayVN(hs.hanKeTiep ?? muc.h));
  them(bt, 'Tình trạng', TINH_TRANG[tinhTrang] ?? null);
  const den = hs.den;
  if (den) {
    them(bt, 'Công suất', chu(den.congSuat));
    if (so(den.gioChay) != null) them(bt, 'Giờ chạy', `${fmt0.format(den.gioChay)} giờ`);
    them(bt, 'Lần thay bóng', ngayVN(den.lanThayBong));
  }
  for (const l of Array.isArray(hs.lichSu) ? hs.lichSu : []) {
    const n = ngayVN(l?.ngay), v = chu(l?.viec);
    if (n && v) bt.push([n, v]);
  }

  const nhom = [{ ten: lo ? 'Thông số' : 'Thông số (IFC)', nguon: nguonNhom, minhHoa: false, dong: ts }];
  if (vt.length) nhom.push({ ten: 'Vị trí & cao độ', nguon: nguonNhom, minhHoa: false, dong: vt });
  const noi = Array.isArray(dsNoi) ? dsNoi.filter(m => typeof m?.k === 'string') : [];
  if (noi.length) {
    nhom.push({
      ten: 'Kết nối', nguon: 'suy từ hình học IFC', minhHoa: false,
      dong: noi.map(m => {
        const maN = m.k.slice(m.k.indexOf(':') + 1).slice(0, 8);
        return [TEN_LOAI[m.l] ?? m.l ?? 'Tài sản', [chu(m.b === 'mat-nuoc' ? m.ten ?? m.t : m.t), maN].filter(Boolean).join(' · ')];
      }),
      khoa: noi.map(m => m.k),
    });
  }
  if (bt.length) nhom.push({ ten: 'Lắp đặt & bảo trì', nguon: 'minh hoạ', minhHoa: true, dong: bt });
  if (quanTrac) nhom.push(...nhomQuanTrac(muc, quanTrac));
  return { tieuDe, phu, nhom };
}
