// Mặt cắt đứng + trắc dọc tuyến ống gần mặt cắt. Hàm thuần (matPhang, viecBamMatCat, tuyenGan, tracDoc, locTheoQuyHoach) không đụng cảnh;
// taoMatCat là phần gắn cảnh: hai điểm bấm, mặt phẳng cắt của renderer, đoạn vẽ trên mặt đất, bộ nhớ đệm đồ thị mạng, tính lại trắc dọc.
//
// Hệ toạ độ: đồ thị mạng (mang-<bộ môn>.json) ở mét cục bộ x Đông, y Bắc, z cao độ thật. Cảnh: x Đông, y = z − caoDoGoc, z cảnh = −Bắc.
// matPhang nhận điểm MẶT BẰNG CỦA CẢNH [x, zCảnh]; tuyenGan / tracDoc làm việc hoàn toàn trong hệ đồ thị (điểm [x, yBắc]) và
// trả cao độ thật; taoMatCat đổi [x, zCảnh] → [x, −zCảnh] trước khi gọi chúng.
import * as THREE from 'three';
import { BO_MON, cauHinhCanh } from './che-do-nhin.js';

const KHOANG_TOI_THIEU = 1;     // m: hai điểm gần hơn thì không có mặt cắt
const GOC_TOI_DA = 30;          // độ: cạnh lệch hướng ab quá mức này bị loại
const BAN_KINH_ONG_MAC_DINH = 0.15; // m: nửa chiều cao ống khi không biết dn (zDinh = zDay + 0,3)
const NUT_BO_QUA = new Set(['noi', 'cuoi']); // nút đường ống thuần: không phải thiết bị, không vào `nut` của trắc dọc

const huu = v => typeof v === 'number' && Number.isFinite(v);

/**
 * Mặt phẳng đứng qua hai điểm mặt bằng của cảnh a, b (`[x, zCảnh]`): `{ normal: [x, y, z], constant }` theo phương trình
 * `normal·p + constant = 0` của THREE.Plane (pháp tuyến đơn vị, y = 0); `|ab| < 1 m` hoặc không phải số → null. Chưa chọn phía:
 * phần bị cắt bỏ là phía gần camera, người gọi lật dấu theo vị trí camera.
 */
export function matPhang(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || ![a[0], a[1], b[0], b[1]].every(huu)) return null;
  const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz);
  if (!(d >= KHOANG_TOI_THIEU)) return null;
  const nx = -dz / d, nz = dx / d;
  return { normal: [nx, 0, nz], constant: -(nx * a[0] + nz * a[1]) + 0 };
}

/**
 * Ở chế độ Mặt cắt, một lần bấm làm gì: `'chon'` (chọn đối tượng hạ tầng: tia trúng lớp ngầm / thiết bị quy hoạch — `ngam` — hoặc
 * thiết bị nổi, `cls === 'ha_tang'`), `'bo-qua'` (trúng nhà — `laNha` của mesh gần nhất, gần hơn mặt lô), `'diem'` (mọi chỗ khác: mặt
 * đất, mặt lô, và cả mesh không phải nhà của mô hình công trình như sân, cỏ, đường nội bộ `khop_lo_*` dù chúng mang bảng `cong_trinh`).
 * Không bao giờ chọn lô ở chế độ này.
 */
export function viecBamMatCat({ cls = null, laNha = false, ngam = false } = {}) {
  if (ngam || cls === 'ha_tang') return 'chon';
  if (laNha) return 'bo-qua';
  return 'diem';
}

/** Mạng chỉ gồm các cạnh `da-lam` khi chưa bật Quy hoạch (lớp ngam-* = đã làm; cạnh không có trạng thái cũng bỏ); bật thì giữ hết. Nút dùng chung. */
export function locTheoQuyHoach(mang, quyHoach) {
  if (quyHoach || !Array.isArray(mang?.canh)) return mang;
  return { ...mang, canh: mang.canh.filter(c => c.trangThai === 'da-lam') };
}

function bangNut(mang) {
  const m = new Map();
  if (Array.isArray(mang?.nut)) for (const n of mang.nut) if (n && n.id != null) m.set(n.id, n);
  return m;
}

/**
 * MỘT tuyến ống đơn dọc đoạn ab (a, b = `[x, yBắc]` của đồ thị). Ứng viên: cạnh có trung điểm cách đoạn ab ≤ `banKinh` và lệch hướng
 * ≤ 30°. Mỗi ứng viên được định hướng theo chiều ab (từ nút có hình chiếu nhỏ sang lớn; sau lọc 30° hình chiếu luôn tăng thực sự dọc
 * cạnh nên đồ thị có hướng không có chu trình, kể cả khi đồ thị gốc có vòng). Tuyến = đường đi liền (mỗi cạnh nối vào cạnh trước ở một
 * nút chung) có tổng `dai` lớn nhất trong mọi ứng viên — tức là thành phần liên thông (giữa các ứng viên) cho đường dài nhất, và trong
 * thành phần đó chỉ MỘT đường: cạnh song song, nhánh rẽ, nửa kia của vòng bị bỏ. Hoà → cạnh id nhỏ hơn / nút gần đầu a hơn (xác định).
 * → `{ canh: id cạnh theo thứ tự dọc ab, dai: tổng dài các cạnh giữ }` | null. Các cạnh giữ không chồng hình chiếu lên ab (chỉ chạm nhau ở
 * nút chung) và liền nhau nên không có khoảng hở: lý trình cuối của tracDoc = `dai`. Không ném với đồ thị rỗng / hỏng; O(E log E).
 */
export function tuyenGan(mang, a, b, { banKinh = 15 } = {}) {
  if (!Array.isArray(mang?.canh) || !Array.isArray(a) || !Array.isArray(b) || ![a[0], a[1], b[0], b[1]].every(huu)) return null;
  const abx = b[0] - a[0], aby = b[1] - a[1], L2 = abx * abx + aby * aby, L = Math.sqrt(L2);
  if (!(L > 0)) return null;
  const cosToiThieu = Math.cos(GOC_TOI_DA * Math.PI / 180);
  const nut = bangNut(mang);
  const chieu = n => ((n.x - a[0]) * abx + (n.y - a[1]) * aby) / L; // m dọc ab tính từ a
  const uv = []; // ứng viên đã định hướng: { id, tu, den (id nút), p (chiều của nút tu), dai, ord }
  mang.canh.forEach((c, i) => {
    const na = nut.get(c?.a), nb = nut.get(c?.b);
    if (!na || !nb || ![na.x, na.y, nb.x, nb.y].every(huu)) return;
    const ex = nb.x - na.x, ey = nb.y - na.y, le = Math.hypot(ex, ey);
    if (!(le > 1e-9)) return;
    if (Math.abs(ex * abx + ey * aby) / (le * L) < cosToiThieu) return;
    const mx = (na.x + nb.x) / 2, my = (na.y + nb.y) / 2;
    const t = ((mx - a[0]) * abx + (my - a[1]) * aby) / L2, tk = Math.min(1, Math.max(0, t));
    if (Math.hypot(mx - (a[0] + tk * abx), my - (a[1] + tk * aby)) > banKinh) return;
    const pa = chieu(na), pb = chieu(nb);
    if (!(Math.abs(pb - pa) > 1e-9)) return;
    const xuoi = pb > pa;
    uv.push({ id: c.id ?? i, tu: xuoi ? c.a : c.b, den: xuoi ? c.b : c.a, p: xuoi ? pa : pb, dai: huu(c.dai) && c.dai > 0 ? c.dai : le, ord: i });
  });
  if (!uv.length) return null;
  // quy hoạch động theo chiều ab: tot[nút] = đường đi dài nhất kết thúc ở nút; xét cạnh theo (p của nút đầu, id) nên mọi cạnh vào
  // một nút đã xét xong trước khi nút đó làm nút đầu của cạnh khác (p nút đích > p nút đầu)
  uv.sort((u, v) => u.p - v.p || u.id - v.id || u.ord - v.ord);
  const tot = new Map(); // nút → { dai, qua: ứng viên đi vào | null }
  const dai = n => tot.get(n)?.dai ?? 0;
  let cuoi = null;
  for (const u of uv) {
    const moi = dai(u.tu) + u.dai, cu = tot.get(u.den);
    if (!cu || moi > cu.dai + 1e-9) tot.set(u.den, { dai: moi, qua: u });
    if (!tot.has(u.tu)) tot.set(u.tu, { dai: 0, qua: null });
    const t = tot.get(u.den);
    if (!cuoi || t.dai > tot.get(cuoi).dai + 1e-9) cuoi = u.den;
  }
  const canh = [];
  for (let n = cuoi, t = tot.get(n); t?.qua; n = t.qua.tu, t = tot.get(n)) canh.push(t.qua.id);
  canh.reverse();
  return canh.length ? { canh, dai: tot.get(cuoi).dai } : null;
}

/**
 * Trắc dọc của `tuyen` (kết quả tuyenGan) trên `mang`: `{ diem, nut, matDat }`. Mỗi cạnh hai điểm `{ s, zDay, zDinh, dn }` (s = lý trình
 * m, cộng dồn `dai` từ 0; cạnh được đặt theo chiều ab nên lưu ngược a↔b vẫn cho s tăng); cao độ thật (m): trục = zA / zB, `zDay` = trục −
 * dn/2000, `zDinh` = trục + dn/2000 (dn null: trục ∓ 0,15 → cao 0,3 m). `nut` = nút thiết bị (không phải `noi` / `cuoi`) ở đầu cạnh trên
 * tuyến, mỗi nút một lần, theo lý trình. Mặt đất: mỗi điểm có thêm `zMat` = cao độ mặt đất thật của nút ở đầu cạnh đó (`zMat` của nút
 * trong đồ thị; trong lòng cạnh coi như tuyến tính giữa hai đầu) khi nút có số; đồ thị cũ không có `zMat` → điểm không có trường này và
 * bản vẽ dùng `matDat` = caoDoGoc (hằng số). `huong` = `[a, b]` của đồ thị (tuỳ chọn): chiều lý trình; thiếu thì lấy chiều từ trung
 * điểm cạnh đầu tới trung điểm cạnh cuối (một cạnh: a → b).
 */
export function tracDoc(mang, tuyen, caoDoGoc, huong = null) {
  const kq = { diem: [], nut: [], matDat: caoDoGoc };
  if (!Array.isArray(tuyen?.canh) || !tuyen.canh.length || !Array.isArray(mang?.canh)) return kq;
  const nut = bangNut(mang);
  const canh = new Map();
  mang.canh.forEach((c, i) => canh.set(c?.id ?? i, c));
  const cs = tuyen.canh.map(id => canh.get(id)).filter(c => c && nut.get(c.a) && nut.get(c.b));
  if (!cs.length) return kq;
  const trungDiem = c => { const p = nut.get(c.a), q = nut.get(c.b); return [(p.x + q.x) / 2, (p.y + q.y) / 2]; };
  let h = null;
  if (Array.isArray(huong?.[0]) && Array.isArray(huong?.[1])) h = [huong[1][0] - huong[0][0], huong[1][1] - huong[0][1]];
  else if (cs.length > 1) { const p = trungDiem(cs[0]), q = trungDiem(cs[cs.length - 1]); h = [q[0] - p[0], q[1] - p[1]]; }
  const daThem = new Set();
  const themNut = (id, s) => {
    const n = nut.get(id);
    if (daThem.has(id) || !n || !n.loai || NUT_BO_QUA.has(n.loai)) return;
    daThem.add(id);
    kq.nut.push({ s, loai: n.loai, ma: n.ma ?? null, z: n.z });
  };
  let s = 0;
  for (const c of cs) {
    const p = nut.get(c.a), q = nut.get(c.b);
    const nguoc = h ? (q.x - p.x) * h[0] + (q.y - p.y) * h[1] < 0 : false;
    const [dau, cuoi, zDau, zCuoi] = nguoc ? [c.b, c.a, c.zB, c.zA] : [c.a, c.b, c.zA, c.zB];
    const dn = huu(c.dn) && c.dn > 0 ? c.dn : null;
    const r = dn == null ? BAN_KINH_ONG_MAC_DINH : dn / 2000;
    const dai = huu(c.dai) && c.dai >= 0 ? c.dai : Math.hypot(q.x - p.x, q.y - p.y);
    for (const [ss, z, id] of [[s, zDau, dau], [s + dai, zCuoi, cuoi]]) {
      const d = { s: ss, zDay: z - r, zDinh: z + r, dn };
      const zMat = nut.get(id)?.zMat;
      if (huu(zMat)) d.zMat = zMat;
      kq.diem.push(d);
    }
    themNut(dau, s);
    s += dai;
    themNut(cuoi, s);
  }
  return kq;
}

// ---------------------------------------------------------------------------------------------------------------------
// Phần gắn cảnh
// ---------------------------------------------------------------------------------------------------------------------
const THONG_BAO_GAN = 'Hai điểm quá gần nhau';
const THONG_BAO_KHONG_TUYEN = 'Không có tuyến ống gần mặt cắt';
const DICH_VACH = 0.05;   // m: đoạn vẽ dịch về phía được giữ lại để nó không nằm đúng trên mặt cắt (bị cắt một nửa)
const CAO_VACH = 12;      // m: chiều cao vạch dựng ở hai đầu đoạn

/**
 * stage: { renderer, scene, camera }; cauNoi: cầu nối (đọc lopNgam, quyHoach, haTang; ghi matCat); layMang(boMon) → Promise<đồ thị>
 * (ném / từ chối khi không tải được: coi như không có đồ thị, không nhớ lỗi); caoDoGoc: cao độ IFC của mặt đất tile (m).
 * → { bam(điểm), dongBo(cheDoHieuLuc, state?), xoa(), biCat(điểm), get dangCat }.
 */
export function taoMatCat({ stage, cauNoi, layMang, caoDoGoc = 0 }) {
  const dem = new Map();   // bộ môn → Promise<đồ thị>
  let a = null, b = null, mp = null, khoa = null, token = 0, vach = null;

  function mang(ma) {
    if (!dem.has(ma)) {
      const p = Promise.resolve().then(() => layMang(ma)).then(m => {
        if (!Array.isArray(m?.nut) || !Array.isArray(m?.canh)) throw new Error('đồ thị sai dạng');
        return m;
      });
      dem.set(ma, p);
      p.catch(() => { if (dem.get(ma) === p) dem.delete(ma); });
    }
    return dem.get(ma).catch(() => null);
  }

  /** Bộ môn đang bật VÀ có đồ thị trong bản dựng, theo thứ tự BO_MON. */
  function boMonBat(t) {
    const co = new Set(Array.isArray(t.haTang?.mang) ? t.haTang.mang : []);
    return BO_MON.map(x => x.ma).filter(ma => t.lopNgam?.[ma] === true && co.has(ma));
  }
  const khoaMang = t => JSON.stringify([boMonBat(t), !!t.quyHoach]);

  function boVach() {
    if (!vach) return;
    stage.scene.remove(vach);
    vach.geometry.dispose();
    vach.material.dispose();
    vach = null;
  }
  /** Vẽ đoạn ab (hoặc chỉ vạch dựng ở a) trên mặt đất; y theo điểm bấm. */
  function veVach() {
    boVach();
    if (!a) return;
    const d = mp ? mp.normal.toArray().map(v => v * DICH_VACH) : [0, 0, 0];
    const diem = (p) => [p[0] + d[0], p[2] + d[1], p[1] + d[2]];
    const ps = [];
    const dung = p => { ps.push(p[0] + d[0], p[2] - 0.5, p[1] + d[2], p[0] + d[0], p[2] + CAO_VACH, p[1] + d[2]); };
    dung(a);
    if (b) { dung(b); ps.push(...diem(a), ...diem(b)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3));
    const m = new THREE.LineBasicMaterial({ color: '#ffd23f', depthTest: false, depthWrite: false, transparent: true });
    vach = new THREE.LineSegments(g, m);
    vach.name = '_mat-cat';
    vach.renderOrder = 20;
    vach.frustumCulled = false;
    vach.raycast = () => {};
    stage.scene.add(vach);
  }
  function datCat(p) { stage.renderer.clippingPlanes = p ? [p] : []; }

  function dat(patch) { // a, b trong trạng thái = điểm mặt bằng của cảnh [x, zCảnh] (bỏ cao độ bấm); dangTinh: đang tính trắc dọc
    cauNoi.set({ matCat: { a: a && [a[0], a[1]], b: b && [b[0], b[1]], boMon: null, tracDoc: null, thongBao: null, dangTinh: false, ...patch } });
  }

  async function tinh() {
    const tok = ++token;
    const t = cauNoi.get();
    khoa = khoaMang(t);
    const cu = t.matCat; // tính lại: giữ kết quả cũ tới khi có kết quả mới, chỉ bật cờ
    dat({ boMon: cu?.boMon ?? null, tracDoc: cu?.tracDoc ?? null, thongBao: cu?.thongBao ?? null, dangTinh: true });
    const A = [a[0], -a[1]], B = [b[0], -b[1]];
    const ds = boMonBat(t);
    const mangs = await Promise.all(ds.map(mang));
    if (tok !== token || !a || !b) return; // đã bấm lại / rời chế độ
    let tot = null;
    ds.forEach((ma, i) => {
      if (!mangs[i]) return;
      const m = locTheoQuyHoach(mangs[i], t.quyHoach);
      const tuyen = tuyenGan(m, A, B);
      if (tuyen && (!tot || tuyen.dai > tot.tuyen.dai)) tot = { ma, m, tuyen };
    });
    if (!tot) { dat({ thongBao: THONG_BAO_KHONG_TUYEN }); return; }
    dat({ boMon: tot.ma, tracDoc: tracDoc(tot.m, tot.tuyen, caoDoGoc, [A, B]) });
  }

  function xoa() {
    token++;
    a = b = mp = khoa = null;
    datCat(null);
    boVach();
    cauNoi.set({ matCat: null });
  }

  /** Lần bấm lên mặt đất / mặt lô: `[x, zCảnh, yCảnh?]` hoặc `{ x, y?, z }` (điểm cảnh). Hai lần đặt a, b; lần ba bắt đầu lại. */
  function bam(p) {
    const v = Array.isArray(p) ? p : p && typeof p === 'object' ? [p.x, p.z, p.y] : null;
    if (!v || !huu(v[0]) || !huu(v[1])) return;
    const diem = [v[0], v[1], huu(v[2]) ? v[2] : 0.3];
    if (!a || b) { // điểm thứ nhất, hoặc bắt đầu lại
      token++;
      a = diem; b = null; mp = null; khoa = null;
      datCat(null);
      veVach();
      dat({});
      return;
    }
    const m = matPhang([a[0], a[1]], [diem[0], diem[1]]);
    if (!m) { // quá gần: giữ a, bỏ b
      token++;
      datCat(null);
      veVach();
      dat({ thongBao: THONG_BAO_GAN });
      return;
    }
    b = diem;
    const plane = new THREE.Plane(new THREE.Vector3(...m.normal), m.constant);
    if (plane.distanceToPoint(stage.camera.position) > 0) plane.negate(); // phần bỏ đi = phía chứa camera lúc đặt điểm thứ hai
    mp = plane;
    datCat(plane);
    veVach();
    tinh(); // đặt matCat { a, b, dangTinh: true } ngay, kết quả sau khi đồ thị về
  }

  /** Đồng bộ theo chế độ nhìn hiệu lực + trạng thái cầu nối: rời Mặt cắt → xoá hết; bộ môn bật / Quy hoạch đổi → tính lại. */
  function dongBo(cheDoHieuLuc, state = cauNoi.get()) {
    if (!cauHinhCanh(cheDoHieuLuc).catPhang) { if (a || mp || vach || cauNoi.get().matCat || stage.renderer.clippingPlanes.length) xoa(); return; }
    if (a && b && mp && khoaMang(state) !== khoa) tinh();
  }

  /** Điểm cảnh (THREE.Vector3) nằm ở phần đã bị cắt bỏ → true (tia bấm bỏ qua nó). */
  function biCat(p) { return !!mp && !!p && stage.renderer.clippingPlanes.length > 0 && mp.distanceToPoint(p) < 0; }

  return { bam, dongBo, xoa, biCat, get dangCat() { return !!mp; } };
}
