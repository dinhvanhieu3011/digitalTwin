// Lớp 3D Tiles hạ tầng ngầm từ file trung gian (ha-tang-doc.mjs): `ngam-<bộ môn>` (đã thi công), `qh-<bộ môn>` (đang làm + chưa làm,
// viewer vẽ mờ), `thiet-bi` / `qh-thiet-bi` (thiết bị nổi trên mặt đất). Hình DỰNG LẠI, không dùng lưới IFC (≈ 30 triệu tam giác):
// ống / co / cống = hình trụ 8 cạnh theo trục + bán kính, thiết bị = hộp bao theo vt / kt / xoay. Riêng cống hộp (loại 'cong', tên loại
// không có cỡ DN) có GLB phần tử (bim/phan-tu, `hinhCong` = hinh-cong-ifc.mjs napHinhCong): vẽ hình IFC thật đã tối giản thay mọi trụ.
// Mỗi đối tượng một mã đối tượng (`fIndex` → _FEATURE_ID_0) và một hàng bảng thuộc tính `ha_tang`; các đoạn của một đối tượng
// (`ma#1`, `ma#2` và các đoạn cắt ≤ 50 m) dùng chung một hàng theo mã gốc. Toạ độ cảnh: x = Đông, y = z − caoDoGoc, z = −Bắc.
import path from 'node:path';
import * as THREE from 'three';
import { writeLayer } from './layer-tiles.mjs';
import { BO_MON_LOP, MAU_BO_MON } from './ha-tang-doc.mjs';

/** Thiết bị nổi trên mặt đất → lớp `thiet-bi` / `qh-thiet-bi` thay vì lớp ngầm của bộ môn. */
export const LOAI_NOI = new Set(['tru-cuu-hoa', 'hop-tuoi', 'tram-bom', 'rmu', 'tba', 'tu-dien', 'cot']);
/** Không thuộc các lớp này (cây, bụi, đèn: layer-cay-den-ifc.mjs). */
export const LOAI_BO = new Set(['den', 'cay', 'bui']);

/** Trục dài hơn mức này bị cắt thành các đoạn ≤ mức này: không đối tượng nào trải nhiều ô, hộp bao lá không phình theo cống dài 600 m. */
export const DOAN_TOI_DA = 50;
/** Bán kính tối thiểu (m): ống luồn 36 mm vẫn nhìn thấy được. */
export const BAN_KINH_MIN = 0.03;
/** Trạm bơm có cạnh ngang lớn hơn mức này là khối nhà trạm (≈ 100 × 54 × 35 m) — thuộc mô hình GLB của lô, không vẽ ở đây.
 *  Cùng ngưỡng CANH_THIET_BI_TOI_DA ở scripts/ifc/mang.py: thiết bị lớn hơn không nối vào đồ thị mạng. */
export const TRAM_BOM_LON = 20;
const CANH = 8;
const TAM_GIAC_TRU = 4 * CANH; // 2 × CANH mặt bên + 2 × CANH tam giác nắp
const TAM_GIAC_KHOI = 12;
const THIEU_DN = -1, THIEU_CAO_DO = -9999, THIEU_DAI = -1;

/** Bảng thuộc tính `ha_tang` (một hàng mỗi đối tượng gốc). Giá trị thiếu: dn −1, vat_lieu '', cao_do_day −9999, chieu_dai −1. */
export const HA_TANG_FEATURES = {
  name: 'ha_tang', ids: 'fIndex',
  types: { ma: 'STRING', bo_mon: 'STRING', loai: 'STRING', ten_loai: 'STRING', dn: 'INT32', vat_lieu: 'STRING', cao_do_day: 'FLOAT32', chieu_dai: 'FLOAT32', trang_thai: 'STRING' },
  rowsOf: o => o.userData.haTang ?? null,
  row: r => ({ ma: r.ma, bo_mon: r.boMon, loai: r.loai, ten_loai: r.tenLoai, dn: r.dn, vat_lieu: r.vatLieu, cao_do_day: r.caoDoDay, chieu_dai: r.chieuDai, trang_thai: r.trangThai }),
};

/**
 * Hình trụ kín hai đầu từ `a` tới `b` (toạ độ cảnh) → Float32Array tam giác không index (`4 × canh` tam giác, mặt ngoài quay ra ngoài).
 * Đỉnh vòng đúng cách trục `r`; tâm nắp nằm trên trục. `r` tối thiểu BAN_KINH_MIN. `a ≈ b` (< 1 mm) → trụ đứng cao `2r` tâm tại `a`.
 * Trục thẳng đứng: vector phụ đổi sang trục x (không chia cho 0).
 */
export function hinhTru(a, b, r, canh = CANH) {
  r = Math.max(r, BAN_KINH_MIN);
  let p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
  if (p.distanceTo(q) < 1e-3) { const c = p.clone(); p = c.clone().add(new THREE.Vector3(0, -r, 0)); q = c.add(new THREE.Vector3(0, r, 0)); }
  const d = q.clone().sub(p).normalize();
  const phu = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(d, phu).normalize();
  const v = new THREE.Vector3().crossVectors(d, u); // (u, v, d) thuận tay phải
  const vong = (c, k) => {
    const t = (2 * Math.PI * k) / canh;
    return c.clone().addScaledVector(u, r * Math.cos(t)).addScaledVector(v, r * Math.sin(t));
  };
  const out = new Float32Array(canh * 4 * 9);
  let n = 0;
  const tri = (x, y, z) => { for (const w of [x, y, z]) { out[n++] = w.x; out[n++] = w.y; out[n++] = w.z; } };
  for (let k = 0; k < canh; k++) {
    const a0 = vong(p, k), a1 = vong(p, k + 1), b0 = vong(q, k), b1 = vong(q, k + 1);
    tri(a0, a1, b1); tri(a0, b1, b0);   // mặt bên
    tri(p, a1, a0);                      // nắp đầu a (pháp tuyến −d)
    tri(q, b0, b1);                      // nắp đầu b (pháp tuyến +d)
  }
  return out;
}

/**
 * Hộp của thiết bị: tâm mặt đáy `vt`, kích thước `kt` (theo trục riêng, trước khi xoay), `xoay` rad quanh trục đứng (0 = trục x riêng
 * trùng hướng Đông, dương ngược chiều kim đồng hồ nhìn từ trên). → Float32Array 12 tam giác (toạ độ cảnh, đáy ở z − caoDoGoc).
 * Hố ga tròn vẫn là hộp (hộp bao đúng kích thước).
 */
export function hinhKhoi(o, caoDoGoc) {
  const [vx, vy, vz] = o.vt, [dx, dy, dz] = o.kt;
  const c = Math.cos(o.xoay ?? 0), s = Math.sin(o.xoay ?? 0);
  // đỉnh (i, j, k) ∈ {0,1}³ trong hệ ENU → cảnh; phép (E, N, z) → (E, z − caoDoGoc, −N) là phép xoay thuận (det +1) nên chiều mặt giữ nguyên
  const dinh = (i, j, k) => {
    const lx = (i - 0.5) * dx, ly = (j - 0.5) * dy;
    return [vx + lx * c - ly * s, vz + k * dz - caoDoGoc, -(vy + lx * s + ly * c)];
  };
  const P = {};
  for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) P[`${i}${j}${k}`] = dinh(i, j, k);
  // mỗi mặt: 4 đỉnh theo chiều ngược kim đồng hồ nhìn từ ngoài (hệ ENU z lên)
  const mat = [
    ['000', '010', '110', '100'], // đáy (−z)
    ['001', '101', '111', '011'], // đỉnh (+z)
    ['000', '100', '101', '001'], // −y
    ['110', '010', '011', '111'], // +y
    ['100', '110', '111', '101'], // +x
    ['010', '000', '001', '011'], // −x
  ];
  const out = new Float32Array(12 * 9);
  let n = 0;
  for (const [a, b, c2, d] of mat) for (const t of [[a, b, c2], [a, c2, d]]) for (const key of t) { out.set(P[key], n); n += 3; }
  return out;
}

const hh = v => typeof v === 'number' && Number.isFinite(v);
const goc = ma => String(ma).split('#')[0];
/** Cỡ DN trong tên loại ('HDPE_DN225', 'Cong:D1000') — cùng mẫu scripts/ifc/ha_tang.py doc_dn. */
const CO_DN = /(?:DN|D)\s*(\d{2,4})/;
/** Cống hộp (= scripts/ifc/xuat_bim.py la_cong_phan_tu): loại 'cong' mà tên loại không có cỡ DN — CongNgang_*, Than_Cong*, … */
export const laCongHop = o => o?.loai === 'cong' && !CO_DN.test(String(o.tenLoai ?? '').normalize('NFC'));
const dem = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** Một đối tượng → các đơn vị dựng (đoạn trụ ≤ DOAN_TOI_DA m, hoặc một hộp). Neo = trung điểm đoạn (Đông, Bắc). */
function donVi(o, mau, hang) {
  if (Array.isArray(o.truc)) {
    const r = Math.max(BAN_KINH_MIN, hh(o.banKinh) && o.banKinh > 0 ? o.banKinh : (hh(o.dn) && o.dn > 0 ? o.dn / 2000 : 0));
    const us = [];
    for (let i = 0; i + 1 < o.truc.length; i++) {
      const A = o.truc[i], B = o.truc[i + 1];
      const n = Math.max(1, Math.ceil(dem(A, B) / DOAN_TOI_DA - 1e-9));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const a = [0, 1, 2].map(m => A[m] + (B[m] - A[m]) * t0), b = [0, 1, 2].map(m => A[m] + (B[m] - A[m]) * t1);
        us.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, kieu: 'tru', a, b, r, mau, hang, tamGiac: TAM_GIAC_TRU });
      }
    }
    return us;
  }
  return [{ x: o.vt[0], y: o.vt[1], kieu: 'khoi', o, mau, hang, tamGiac: TAM_GIAC_KHOI }];
}

/** Nguồn 'whole' của một lớp: đơn vị chia vào ô theo neo; mỗi ô dựng một mesh `fIndex` + `userData.haTang` (hàng theo mã gốc). */
function nguon(units, mat, caoDoGoc) {
  const mauTho = new THREE.Color();
  return {
    name: 'Hạ tầng ngầm', kind: 'whole', units,
    build(us) {
      const pos = [], mau = [], fid = [], rows = [], idx = new Map();
      for (const u of us) {
        let k = idx.get(u.hang);
        if (k === undefined) { k = rows.length; idx.set(u.hang, k); rows.push(u.hang); }
        let t;
        if (u.kieu === 'ifc') t = u.t;
        else if (u.kieu === 'tru') {
          const cs = p => [p[0], p[2] - caoDoGoc, -p[1]];
          t = hinhTru(cs(u.a), cs(u.b), u.r);
        } else t = hinhKhoi(u.o, caoDoGoc);
        mauTho.set(u.mau);
        for (let i = 0; i < t.length; i += 3) { pos.push(t[i], t[i + 1], t[i + 2]); mau.push(mauTho.r, mauTho.g, mauTho.b); fid.push(k); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(mau, 3));
      g.setAttribute('fIndex', new THREE.Float32BufferAttribute(fid, 1));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.name = 'Hạ tầng ngầm';
      m.userData.haTang = rows;
      return [m];
    },
  };
}

const vatLieu = name => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  m.name = name;
  return m;
};

/**
 * Dựng các lớp hạ tầng ngầm của `haTang` (docHaTang) vào `outDir/<lớp>/`. Lớp không có đối tượng: không thư mục, không khoá.
 * Phân lớp: loại trong LOAI_BO bỏ; LOAI_NOI → thiet-bi; còn lại ngam-<bộ môn>. `trangThai` 'da-lam' → lớp chính, khác → `qh-` (đang làm,
 * chưa làm). Mỗi lớp lấy hộp bao các neo của chính nó làm `bounds` (đối tượng ngầm không cắt theo ranh khu).
 * `boQua`: trạm bơm là khối nhà (cạnh ngang > TRAM_BOM_LON) + đối tượng hỏng đã bị docHaTang bỏ. Trục dài cắt ≤ DOAN_TOI_DA m.
 * `hinhCong`: Map<GlobalId, { tamGiac (Float32Array cảnh), x, y (neo, Đông / Bắc), soTamGiac }> (napHinhCong) | null — cống hộp (laCongHop)
 * có hình: mọi đoạn `#n` của mã đó bỏ trụ, một đơn vị hình IFC (lớp của đoạn gặp đầu tiên) cùng hàng bảng; không có → trụ như cũ.
 * → { layers: { [lớp]: LayerInfo }, stats: { doiTuong (số hàng bảng), tamGiac, boQua, hinhIfc (số cống vẽ theo hình IFC), theoLop: { [lớp]: tamGiac } } }
 */
export async function buildHaTangLayers(haTang, { outDir, caoDoGoc = 0, hinhCong = null } = {}) {
  if (!outDir) throw new TypeError('buildHaTangLayers: thiếu outDir');
  const theoLop = new Map(); // lớp → { units, hangs: Map<mã gốc, hàng> }
  let boQua = 0;
  const daVeIfc = new Set(); // mã gốc cống hộp đã có đơn vị hình IFC
  const lop = ten => { if (!theoLop.has(ten)) theoLop.set(ten, { units: [], hangs: new Map() }); return theoLop.get(ten); };
  for (const [ma, files] of Object.entries(BO_MON_LOP)) {
    for (const f of files) {
      const d = haTang?.[f];
      if (!d) continue;
      boQua += d.boQua ?? 0;
      for (const o of d.doiTuong) {
        if (LOAI_BO.has(o.loai)) continue;
        if (o.loai === 'tram-bom' && Array.isArray(o.kt) && (o.kt[0] > TRAM_BOM_LON || o.kt[1] > TRAM_BOM_LON)) { boQua++; continue; }
        const noi = LOAI_NOI.has(o.loai);
        const daLam = o.trangThai === 'da-lam';
        const L = lop(noi ? (daLam ? 'thiet-bi' : 'qh-thiet-bi') : (daLam ? `ngam-${ma}` : `qh-${ma}`));
        const g = goc(o.ma);
        let h = L.hangs.get(g);
        if (!h) {
          h = { ma: g, boMon: ma, loai: o.loai, tenLoai: String(o.tenLoai ?? ''), dn: THIEU_DN, vatLieu: '', caoDoDay: THIEU_CAO_DO, chieuDai: THIEU_DAI, trangThai: String(o.trangThai ?? '') };
          L.hangs.set(g, h);
        }
        // một hàng gộp các đoạn của mã gốc: dn / vật liệu lấy giá trị đầu tiên có, cao độ đáy thấp nhất, chiều dài cộng dồn
        if (h.dn === THIEU_DN && hh(o.dn)) h.dn = Math.round(o.dn);
        if (!h.vatLieu && typeof o.vatLieu === 'string') h.vatLieu = o.vatLieu;
        if (hh(o.caoDoDay)) h.caoDoDay = h.caoDoDay === THIEU_CAO_DO ? o.caoDoDay : Math.min(h.caoDoDay, o.caoDoDay);
        if (Array.isArray(o.truc) && hh(o.dai)) h.chieuDai = (h.chieuDai === THIEU_DAI ? 0 : h.chieuDai) + o.dai;
        const hinh = laCongHop(o) ? hinhCong?.get(g) : null;
        if (!hinh) L.units.push(...donVi(o, MAU_BO_MON[ma], h));
        else if (!daVeIfc.has(g)) {
          daVeIfc.add(g);
          L.units.push({ x: hinh.x, y: hinh.y, kieu: 'ifc', t: hinh.tamGiac, mau: MAU_BO_MON[ma], hang: h, tamGiac: hinh.soTamGiac });
        }
      }
    }
  }
  const mats = { ngam: vatLieu('ngam'), 'ngam-qh': vatLieu('ngam-qh') };
  const thuTu = [...Object.keys(BO_MON_LOP).map(m => `ngam-${m}`), ...Object.keys(BO_MON_LOP).map(m => `qh-${m}`), 'thiet-bi', 'qh-thiet-bi'];
  const layers = {};
  const stats = { doiTuong: 0, tamGiac: 0, boQua, hinhIfc: daVeIfc.size, theoLop: {} };
  for (const ten of thuTu) {
    const L = theoLop.get(ten);
    if (!L?.units.length) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const u of L.units) { x0 = Math.min(x0, u.x); x1 = Math.max(x1, u.x); y0 = Math.min(y0, u.y); y1 = Math.max(y1, u.y); }
    const info = await writeLayer([nguon(L.units, ten.startsWith('qh-') ? mats['ngam-qh'] : mats.ngam, caoDoGoc)], {
      bounds: { min: [x0, y0], max: [x1, y1] }, dir: path.join(outDir, ten), features: HA_TANG_FEATURES,
    });
    if (!info) continue;
    layers[ten] = info;
    const tg = L.units.reduce((s, u) => s + u.tamGiac, 0);
    stats.theoLop[ten] = tg;
    stats.tamGiac += tg;
    stats.doiTuong += L.hangs.size;
  }
  return { layers, stats };
}
