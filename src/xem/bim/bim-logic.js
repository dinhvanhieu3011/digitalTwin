// Phần thuần của khung BIM 360° (khung-bim.js): co giãn GLB đại diện theo kích thước IFC, chuỗi thước, danh sách bộ phận, thông số
// khung (lưới, camera, bóng) theo cỡ vật, ống minh hoạ, nhóm Pset. Không THREE, không DOM — test trong Node.
import { fmtSo } from '../dashboard/logic.js';

const fmt2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt3 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
const so = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const kep = (v, a, b) => Math.min(b, Math.max(a, v));

/** Tự xoay mặc định (vòng / phút). */
export const SO_VONG_PHUT = 1.2;
/**
 * `OrbitControls.autoRotateSpeed` cho `vongPhut` vòng / phút. Khi gọi `controls.update(dt giây)` góc mỗi khung = 2π/60 · tốc độ · dt
 * → tốc độ = số vòng / phút (một vòng = 60 / vongPhut giây, không phụ thuộc tần số màn hình 60 / 120 Hz).
 */
export const tocDoTuXoay = vongPhut => vongPhut;

/**
 * Hệ số co giãn GLB (glTF, y lên) để hộp bao khớp kích thước IFC (z lên) của đối tượng: sx = x/x, sy = z IFC / y glTF, sz = y IFC / z glTF.
 * Trục thiếu / ≤ 1e-6 → trung bình các hệ số còn lại (không còn → 1); kẹp [0,2; 5].
 */
export function heSoCoGian(ktGlb, ktIfc) {
  const g = Array.isArray(ktGlb) ? ktGlb : [], f = Array.isArray(ktIfc) ? ktIfc : [];
  const chia = (a, b) => {
    const t = so(a), m = so(b);
    return t != null && m != null && t > 1e-6 && m > 1e-6 ? t / m : null;
  };
  const hs = [chia(f[0], g[0]), chia(f[2], g[1]), chia(f[1], g[2])];
  const co = hs.filter(v => v != null);
  const tb = co.length ? co.reduce((a, b) => a + b, 0) / co.length : 1;
  return hs.map(v => kep(v ?? tb, 0.2, 5));
}

/** 'a × b × c m' (2 số lẻ, vi-VN) của kích thước IFC [x, y, z]; sai dạng → null. Cùng chuỗi với dòng "Kích thước" của thẻ. */
export function ktHienThi(ktIfc) {
  if (!Array.isArray(ktIfc) || ktIfc.length !== 3 || !ktIfc.every(v => so(v) != null)) return null;
  return `${ktIfc.map(v => fmt2.format(v)).join(' × ')} m`;
}

const coMesh = o => !!o && (o.isMesh || (Array.isArray(o.children) && o.children.some(coMesh)));

/**
 * Bộ phận của GLB: con trực tiếp của node gốc có mesh (bản thân hoặc cháu), giữ thứ tự. Tên = tên gốc của glTF (userData.name, trước
 * khi GLTFLoader làm sạch) hoặc name; rỗng → 'Phần n'; trùng → hậu tố ' (2)', ' (3)'…
 */
export function cacBoPhan(root) {
  const ds = [], dem = new Map();
  (root?.children ?? []).forEach((c, i) => {
    if (!coMesh(c)) return;
    const goc = String(c.userData?.name ?? c.name ?? '').trim() || `Phần ${i + 1}`;
    const n = (dem.get(goc) ?? 0) + 1;
    dem.set(goc, n);
    ds.push({ ten: n > 1 ? `${goc} (${n})` : goc, uuid: c.uuid });
  });
  return ds;
}

/** Bước lưới "đẹp" (1, 2, 5 × 10ⁿ) ≥ v. */
function buocDep(v) {
  const e = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * e >= v * (1 - 1e-9)) return m * e;
  return 10 * e;
}

/**
 * Thông số khung theo hộp bao (glTF [x, y lên, z], m — 0,3 m tới 130 m): lưới sàn (ô, số ô, cạnh), camera (khoảng cách nhìn
 * vừa khung, near / far), giới hạn quỹ đạo, khung bóng đổ (nửa cạnh, tầm xa, khoảng cách đèn). Cạnh < 0,1 m coi là 0,1 m.
 */
export function thongSoKhung(hop, { fov = 35 } = {}) {
  const kt = [0, 1, 2].map(i => Math.max(0.1, so(hop?.[i]) ?? 0));
  const L = Math.max(...kt);
  const r = 0.5 * Math.hypot(...kt); // bán kính cầu bao
  const o = buocDep(L / 4);
  let soO = Math.max(4, Math.ceil((3 * L) / o - 1e-9));
  if (soO % 2) soO++;
  soO = Math.min(60, soO);
  const khoangCach = (r / Math.sin((fov * Math.PI) / 360)) * 1.45; // lề cho thanh nút trên + bảng bộ phận dưới trái
  const quyDao = { min: r * 1.2, max: khoangCach * 4 };
  return {
    kichThuoc: kt,
    banKinh: r,
    luoi: { o, soO, kichThuoc: o * soO },
    camera: { khoangCach, gan: r * 0.02, xa: quyDao.max * 3 },
    quyDao,
    bong: { nua: L * 1.1, xa: L * 8, khoangDen: L * 3 },
  };
}

/** Ống minh hoạ: bán kính dn/2000 (≥ 0,05 m), dài min(dai, 6) — thiếu → 2 m. */
export function kichThuocOng({ dn, dai } = {}) {
  const d = so(dn), l = so(dai);
  return { banKinh: Math.max(0.05, d != null && d > 0 ? d / 2000 : 0), dai: l != null && l > 0 ? Math.min(l, 6) : 2 };
}

const m2 = v => `${fmt2.format(v)} m`;

/**
 * Hộp bao đã vẽ (glTF [x, y lên, z]) khớp `kt` IFC [x, y, z lên]: mỗi trục lệch ≤ max(2 cm, 1 % trục đó, 0,1 % cạnh lớn nhất) — lượng
 * tử hoá đỉnh GLB (meshopt) sai theo cạnh lớn nhất: kênh dài 3,3 km lệch ~0,2 m mọi trục.
 */
export function hopKhopKt(hop, kt) {
  if (!ktHienThi(kt) || !Array.isArray(hop) || hop.length !== 3 || !hop.every(v => so(v) != null)) return false;
  const ifc = [hop[0], hop[2], hop[1]];
  const lon = Math.max(...kt.map(Math.abs));
  return kt.every((v, i) => Math.abs(ifc[i] - v) <= Math.max(0.02, 0.01 * Math.abs(v), 0.001 * lon));
}

/**
 * Nhãn thước (x, y, z theo trục IFC: x ngang, y sâu, z cao) + chuỗi tổng.
 * - GLB / cây: hộp bao đã vẽ `hop` khớp `kt` (co giãn đúng, hoặc GLB chính là đối tượng như mặt nước) → số `kt` — chuỗi tổng =
 *   ktHienThi(kt), trùng dòng "Kích thước" của thẻ; không kt (công trình lớn) hoặc không khớp (hệ số co giãn bị kẹp [0,2; 5]) → kích
 *   thước thật đã vẽ `hop` (trục IFC), để thước luôn đúng với hình.
 * - Ống: chiều dài thật (như thẻ, fmtSo 1 số lẻ) + DN; hình ống ngắn hơn thật → nhãn dài + tổng ghi '(hình 6 m)'.
 */
export function nhanThuoc({ kieu, kt, hop, dn, dai } = {}) {
  if (kieu === 'ong') {
    const d = so(dn), l = so(dai);
    const dnChu = d != null && d > 0 ? `DN ${Math.round(d)}` : null;
    const daiChu = l != null && l > 0 ? `dài ${fmtSo(l, 1)} m` : null;
    const hinh = kichThuocOng({ dn, dai }).dai;
    const tong = [dnChu, daiChu && (l > hinh ? `${daiChu} (hình ${fmtSo(hinh, 1)} m)` : daiChu)].filter(Boolean).join(' · ');
    const x = daiChu ? (l > hinh ? `${daiChu} (hình ${fmtSo(hinh, 1)} m)` : daiChu) : `dài ${fmtSo(hinh, 1)} m (minh hoạ)`;
    return { x, y: dnChu, z: null, tong: tong || `Ống minh hoạ ${fmtSo(hinh, 1)} m` };
  }
  const ifc = hopKhopKt(hop, kt) ? kt : (Array.isArray(hop) ? [hop[0], hop[2], hop[1]] : null);
  const tong = ktHienThi(ifc);
  if (!tong) return { x: null, y: null, z: null, tong: null };
  return { x: m2(ifc[0]), y: m2(ifc[1]), z: m2(ifc[2]), tong };
}

function giaTri(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'number') return Number.isFinite(v) ? fmt3.format(v) : null;
  if (Array.isArray(v)) { const s = v.map(giaTri).filter(Boolean).join(', '); return s || null; }
  if (typeof v === 'object') { try { return JSON.stringify(v); } catch { return null; } }
  return String(v);
}

/** `chiTiet.thongSo.pset` → [{ ten: tên Pset, dong: [[khoá, giá trị]] }]; giá trị rỗng bị bỏ, Pset rỗng bị bỏ. */
export function dongPset(pset) {
  if (!pset || typeof pset !== 'object') return [];
  const ds = [];
  for (const [ten, kv] of Object.entries(pset)) {
    if (!kv || typeof kv !== 'object') continue;
    const dong = [];
    for (const [k, v] of Object.entries(kv)) { const g = giaTri(v); if (g != null) dong.push([k, g]); }
    if (dong.length) ds.push({ ten, dong });
  }
  return ds;
}
