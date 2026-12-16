// Hồ sơ tài sản trong bản dựng (spec hồ sơ tài sản §6b.2, §6b.7): danh mục rút gọn `<bản>/tai-san/danh-muc.json` (một tệp cho
// trình duyệt: mã, bộ môn, loại, toạ độ, trạng thái, hạn bảo trì), chi tiết theo bộ môn `<bản>/tai-san/chi-tiet-<bộ môn>.json`
// (thông số IFC + hồ sơ minh hoạ, nạp lười) và GLB BIM của từng khoá loại nén meshopt `<bản>/bim/*.glb`.
// Nguồn: file trung gian hạ tầng (docHaTang), bảng công trình đặc biệt (lô), `data/du-an/<id>/bim/` (scripts/ifc/xuat_bim.py).
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO, Logger, PropertyType } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, dedup, meshopt, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { FILE_HA_TANG } from './ha-tang-doc.mjs';
import { sinhHoSo, docChuKy } from './ho-so.mjs';
import { lotToLocal } from '../../src/saban/lots.js';

/** Bộ môn → tệp IFC gốc (= scripts/ifc/ha_tang.py BO_MON + mặt nước của scripts/ifc/mat_nuoc.py). */
export const NGUON_BO_MON = Object.freeze({
  'thoat-mua': '03_ThoatNuocMua.ifc',
  'cap-nuoc': '04_CapNuoc.ifc',
  'tai-su-dung': '05_CapNuocTaiSuDung.ifc',
  'thoat-thai': '06_ThoatNuocThai.ifc',
  'dien-trung-the': '07_CapDienTrungThe.ifc',
  'dien-ha-the': '08_CapDienHaThe.ifc',
  'chieu-sang': '09_ChieuSang.ifc',
  'thong-tin': '10_ThongTinLienLac.ifc',
  'cay-xanh': '02_CayXanh.ifc',
  'mat-nuoc': '04_HoDieuHoa_Kenh.ifc',
});

/** Loại tài sản tuyến (đếm theo km, không toạ độ điểm). */
const LOAI_TUYEN = new Set(['ong', 'ong-luon', 'cong']);
/** Không vào danh mục: phụ kiện (cút / tê), bụi cây. */
const LOAI_BO = new Set(['co', 'bui']);
const BO_MON_LO = 'cong-trinh';

const r2 = x => Math.round(x * 100) / 100;
const so = v => typeof v === 'number' && Number.isFinite(v);
const coGiaTri = v => v !== undefined && v !== null;
const soSanh = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Gán `o[k] = v` khi v có giá trị (trường vắng không ghi — danh mục gọn). */
const gan = (o, k, v) => { if (coGiaTri(v)) o[k] = v; return o; };
const soDoan = ma => { const i = ma.indexOf('#'); const n = i < 0 ? 0 : Number(ma.slice(i + 1)); return Number.isFinite(n) ? n : 0; };

/**
 * Điểm giữa (theo chiều dài) của tuyến gồm các đoạn `doan[].truc` ([[x, y, z], …]) → [x, y] (0,01 m) | null. Dùng để bay tới tuyến
 * (danh sách bảo trì); KHÔNG phải `v` (tuyến không phải tài sản điểm, không vào KPI "Tổng tài sản").
 */
export function diemGiuaTuyen(doan) {
  const canh = [];
  let tong = 0;
  for (const o of doan) {
    const t = Array.isArray(o?.truc) ? o.truc : [];
    for (let i = 1; i < t.length; i++) {
      const p = t[i - 1], q = t[i];
      if (!so(p?.[0]) || !so(p?.[1]) || !so(q?.[0]) || !so(q?.[1])) continue;
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      canh.push([p, q, L]);
      tong += L;
    }
  }
  if (!canh.length) return null;
  let con = tong / 2;
  for (const [p, q, L] of canh) {
    if (con <= L || L === tong) {
      const t = L > 0 ? Math.min(1, con / L) : 0;
      return [r2(p[0] + (q[0] - p[0]) * t), r2(p[1] + (q[1] - p[1]) * t)];
    }
    con -= L;
  }
  const [, q] = canh[canh.length - 1];
  return [r2(q[0]), r2(q[1])];
}

/** Khoảng cách 2D từ (x, y) tới trục [[x, y, …], …]; trục hỏng → Infinity. */
function cachTruc(truc, x, y) {
  let d = Infinity;
  const t = Array.isArray(truc) ? truc : [];
  for (let i = 1; i < t.length; i++) {
    const p = t[i - 1], q = t[i];
    if (!so(p?.[0]) || !so(p?.[1]) || !so(q?.[0]) || !so(q?.[1])) continue;
    const dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy;
    const k = L2 > 0 ? Math.min(1, Math.max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / L2)) : 0;
    d = Math.min(d, Math.hypot(p[0] + dx * k - x, p[1] + dy * k - y));
  }
  return d;
}

/** zMat (mặt đất thật, scripts/ifc/xuat_ha_tang.py: tại trung điểm đoạn) của đoạn chứa / gần điểm giữa `g` nhất; không đoạn nào có → null. */
function zMatTuyen(doan, g) {
  let tot = null, dTot = Infinity;
  for (const x of doan) {
    if (!so(x.zMat)) continue;
    const d = Array.isArray(g) ? cachTruc(x.truc, g[0], g[1]) : 0;
    if (tot == null || d < dTot) { tot = x.zMat; dTot = d; }
  }
  return tot;
}

/** Ba trường hồ sơ đưa vào mục danh mục (ngày lập, hạn kế tiếp, tình trạng). */
function ganHoSo(muc, hoSo) {
  gan(muc, 'n', hoSo.ngayLap);
  gan(muc, 'h', hoSo.hanKeTiep);
  gan(muc, 'tt', hoSo.tinhTrang);
}

/** Trạng thái của lô công trình đặc biệt: hiện trạng → đã làm; chưa GPMB → chưa làm; còn lại (minh hoạ) → đang làm. */
const trangThaiLo = c => (c.nguon === 'hien-trang' ? 'da-lam' : c.hienTrang === 'chua-gpmb' ? 'chua-lam' : 'dang-lam');

/**
 * Danh mục tài sản + chi tiết theo bộ môn (hàm thuần; cùng đầu vào → cùng JSON).
 * haTang: docHaTang; bimDm: Map<khoá loại, tên tệp GLB đã ghi vào bản dựng> (nenBim().tep) | null; phanTuDm: Map<k, { tep, goc }>
 * GLB phần tử cống đã ghi (nenBim().phanTu) | null → mục `bim` = 'phan-tu/<tệp>', chiTiet `bimGoc` = goc (tâm đáy hộp bao, toạ độ
 * cục bộ [Đông, Bắc, cao độ IFC]); bang: bảng công trình đặc biệt; canh: { lo, thuVien, congTrinh }; proj: phép chiếu mét;
 * homNay 'YYYY-MM-DD'; chuKy: docChuKy.
 * → { danhMuc: { phienBan, homNay, nguon, taiSan: Muc[] }, chiTiet: { [bộ môn | 'cong-trinh']: { [k]: object } } }.
 */
export function lapDanhMuc({ haTang, bimDm = null, phanTuDm = null, bang = null, canh = null, proj, homNay, chuKy }) {
  const taiSan = [];
  const chiTiet = {};
  const hoSoCua = o => sinhHoSo(o, { homNay, chuKy });

  for (const boMon of FILE_HA_TANG) {
    const ds = haTang?.[boMon]?.doiTuong;
    if (!Array.isArray(ds)) continue;
    const nguon = NGUON_BO_MON[boMon];
    // gộp đoạn `<mã>#n` về mã gốc; mỗi nhóm giữ thứ tự đoạn tăng dần (đoạn đầu cho loại, trạng thái, thông số)
    const nhom = new Map();
    for (const o of ds) {
      if (!o || LOAI_BO.has(o.loai)) continue;
      const tuyen = LOAI_TUYEN.has(o.loai);
      if (!tuyen && !Array.isArray(o.vt)) continue;
      const k = 'ifc:' + o.ma.split('#')[0];
      if (!nhom.has(k)) nhom.set(k, []);
      nhom.get(k).push(o);
    }
    const muc = [];
    const ct = {};
    for (const [k, doan] of nhom) {
      doan.sort((a, b) => soDoan(a.ma) - soDoan(b.ma));
      const o = doan[0];
      const tuyen = LOAI_TUYEN.has(o.loai);
      const m = { k, b: boMon, l: o.loai };
      gan(m, 't', o.tenLoai);
      gan(m, 'kl', o.khoaLoai);
      if (!tuyen) m.v = [r2(o.vt[0]), r2(o.vt[1]), r2(o.vt[2])];
      gan(m, 's', o.trangThai);
      const hoSo = hoSoCua({ khoa: k, boMon, loai: o.loai, tenLoai: o.tenLoai, trangThai: o.trangThai });
      ganHoSo(m, hoSo);
      if (tuyen) {
        const d = doan.reduce((s, x) => s + (so(x.dai) ? x.dai : 0), 0);
        m.d = r2(d);
        gan(m, 'g', diemGiuaTuyen(doan));
      }
      if (!tuyen && o.khoaLoai != null) gan(m, 'bim', bimDm?.get(o.khoaLoai));
      const pt = tuyen ? phanTuDm?.get(k) : null; // cống theo hình IFC thật (GLB riêng phần tử)
      if (pt) m.bim = 'phan-tu/' + pt.tep;
      if (boMon === 'mat-nuoc') {
        // vanh = vành ngoài phần lớn nhất; vanhPhu = vành các phần còn lại (kênh nhiều phần rời, vd. Kênh 8)
        const vanh = r => r.map(p => [r2(p[0]), r2(p[1])]);
        if (Array.isArray(o.vanh)) m.vanh = vanh(o.vanh);
        const phu = Array.isArray(o.vanhPhu) ? o.vanhPhu.filter(r => Array.isArray(r) && r.length >= 3).map(vanh) : [];
        if (phu.length) m.vanhPhu = phu;
        gan(m, 'ten', o.ten);
      }
      muc.push(m);

      const c = {};
      gan(c, 'lop', o.lop);
      gan(c, 'thongSo', o.thongSo);
      c.hoSo = hoSo;
      if (!tuyen) { gan(c, 'kt', o.kt); gan(c, 'xoay', o.xoay); gan(c, 'zMat', o.zMat); }
      gan(c, 'dn', o.dn);
      gan(c, 'vatLieu', o.vatLieu);
      if (tuyen) {
        const day = doan.map(x => x.caoDoDay).filter(so);
        if (day.length) c.caoDoDay = Math.min(...day);
        // trục thật từng đoạn (dấu chọn nhìn xuyên của trang xem): chỉ trong chi tiết, danh mục giữ gọn
        const coTruc = doan.filter(x => Array.isArray(x.truc) && x.truc.length >= 2 && x.truc.every(p => Array.isArray(p) && so(p[0]) && so(p[1]) && so(p[2])));
        if (coTruc.length) c.truc = coTruc.map(x => x.truc.map(p => [r2(p[0]), r2(p[1]), r2(p[2])]));
        const bk = coTruc.map(x => x.banKinh).filter(v => so(v) && v > 0);
        if (bk.length) c.banKinh = r2(Math.max(...bk));
        gan(c, 'zMat', zMatTuyen(doan, m.g));
        if (pt) c.bimGoc = pt.goc;
      }
      if (boMon === 'mat-nuoc') { gan(c, 'dienTich', o.dienTich); gan(c, 'chuVi', o.chuVi); gan(c, 'caoDo', o.caoDo); }
      gan(c, 'nguon', nguon);
      ct[k] = c;
    }
    if (!muc.length) continue;
    muc.sort((a, b) => soSanh(a.k, b.k));
    taiSan.push(...muc);
    chiTiet[boMon] = Object.fromEntries(muc.map(m => [m.k, ct[m.k]]));
  }

  // lô công trình đặc biệt có mẫu trong thư viện: hồ sơ theo mã lô, khung BIM mở GLB công trình của thư viện
  const thuVien = new Map((canh?.thuVien ?? []).map(a => [a?.id, a]));
  const lo = new Map();
  for (const l of canh?.lo ?? []) if (l?.ma != null && !lo.has(String(l.ma))) lo.set(String(l.ma), l);
  const mucLo = [];
  const ctLo = {};
  const daCo = new Set();
  for (const c of bang?.congTrinh ?? []) {
    if (!c?.moHinh || daCo.has(c.ma)) continue;
    const mau = thuVien.get(c.moHinh);
    const l = lo.get(String(c.ma));
    if (!mau?.file || !l) continue;
    daCo.add(c.ma);
    const k = 'lo:' + c.ma;
    const [x, y] = lotToLocal(l, proj).center;
    const s = trangThaiLo(c);
    const m = { k, b: BO_MON_LO };
    gan(m, 'l', c.congNang);
    gan(m, 't', c.ten);
    m.v = [r2(x), r2(y), 0];
    m.s = s;
    const hoSo = hoSoCua({ khoa: k, boMon: BO_MON_LO, loai: c.congNang, tenLoai: c.ten, trangThai: s, congNang: c.congNang });
    ganHoSo(m, hoSo);
    m.bim = '/mo-hinh/' + mau.file;
    gan(m, 'ten', c.ten);
    const cd = (canh?.congTrinh ?? []).filter(p => p?.thuocTinh?.lo === c.ma && typeof p.id === 'string').map(p => p.id);
    if (cd.length) m.cd = cd;
    mucLo.push(m);
    ctLo[k] = { hoSo };
  }
  if (mucLo.length) {
    mucLo.sort((a, b) => soSanh(a.k, b.k));
    taiSan.push(...mucLo);
    chiTiet[BO_MON_LO] = Object.fromEntries(mucLo.map(m => [m.k, ctLo[m.k]]));
  }

  return { danhMuc: { phienBan: 1, homNay, nguon: NGUON_BO_MON, taiSan }, chiTiet };
}

// ── GLB BIM ──
let ioPromise = null;
function getIO() {
  ioPromise ??= (async () => {
    await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
    const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
      .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
    io.setLogger(new Logger(Logger.Verbosity.SILENT));
    return io;
  })();
  return ioPromise;
}

/** Nấc giản lược khi GLB nén còn quá `toiDaTep` (1 = không giản lược). */
const NAC_GIAN_LUOC = [1, 0.5, 0.25, 0.1];
/** Tên tệp GLB hợp lệ (một đoạn, không thư mục). */
const TEN_GLB = /^[A-Za-z0-9][A-Za-z0-9._-]*\.glb$/;
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * Mọi tam giác có ba pháp tuyến đỉnh trùng nhau (pháp tuyến phẳng — GLB thô của xuat_bim.py: ba đỉnh riêng mỗi tam giác)?
 * Khi đó bỏ NORMAL không đổi hình: three.js GLTFLoader tự bật flatShading khi thiếu pháp tuyến, và weld hàn được đỉnh trùng.
 */
function phapTuyenPhang(prim) {
  const n = prim.getAttribute('NORMAL');
  if (!n || prim.getMode() !== 4) return false;
  const idx = prim.getIndices();
  const dem = idx ? idx.getCount() : n.getCount();
  const at = i => (idx ? idx.getScalar(i) : i);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  const gan2 = (p, q) => Math.abs(p[0] - q[0]) < 1e-4 && Math.abs(p[1] - q[1]) < 1e-4 && Math.abs(p[2] - q[2]) < 1e-4;
  for (let i = 0; i + 2 < dem; i += 3) {
    n.getElement(at(i), a); n.getElement(at(i + 1), b); n.getElement(at(i + 2), c);
    if (!gan2(a, b) || !gan2(a, c)) return false;
  }
  return true;
}

/** Đọc + làm gọn một GLB (bỏ pháp tuyến phẳng, màu sRGB → tuyến tính, hai mặt, dedup, weld, [giản lược], meshopt) → Buffer. */
async function nenMot(io, raw, ratio) {
  const doc = await io.readBinary(raw);
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const root = doc.getRoot();
  for (const mat of root.listMaterials()) {
    const [r, g, b, a] = mat.getBaseColorFactor();
    mat.setBaseColorFactor([srgbToLinear(r), srgbToLinear(g), srgbToLinear(b), a]).setDoubleSided(true);
  }
  let macDinh = null;
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    if (phapTuyenPhang(prim)) prim.setAttribute('NORMAL', null);
    if (!prim.getMaterial()) prim.setMaterial(macDinh ??= doc.createMaterial('mac-dinh').setDoubleSided(true));
  }
  // dedup chỉ accessor: gộp vật liệu / mesh giống nhau sẽ làm các bộ phận dùng chung vật liệu (khung BIM tô sáng từng bộ phận)
  const buoc = [dedup({ propertyTypes: [PropertyType.ACCESSOR] }), weld()];
  if (ratio < 1) buoc.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }));
  buoc.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await doc.transform(...buoc);
  return Buffer.from(await io.writeBinary(doc));
}

/** Trần tổng dung lượng `bim/` của bản dựng (spec §6b.7). */
export const TOI_DA_TONG_BIM = 60 * 2 ** 20;
/** Lỗi tổng `bim/` vượt trần — nêu trần thật (mặc định: 'vượt 60 MB'). */
export const loiVuotTong = (bytes, toiDa) => new Error(`bim: tổng ${(bytes / 2 ** 20).toFixed(1)} MB vượt ${Number((toiDa / 2 ** 20).toPrecision(3))} MB`);

/** Thư mục con (nguồn và bản dựng) của GLB phần tử cống — = scripts/ifc/xuat_bim.py THU_MUC_PHAN_TU. */
export const THU_MUC_PHAN_TU = 'phan-tu';
const goc3 = g => Array.isArray(g) && g.length === 3 && g.every(so);

/**
 * Nén GLB BIM thô `<srcDir>/<tep>` của mọi khoá loại trong `bimDm.loai` vào `<outDir>/<tep>` (giữ tên node — danh sách bộ phận), và
 * GLB phần tử cống `bimDm.phanTu` (`<srcDir>/phan-tu/<tep>` → `<outDir>/phan-tu/<tep>`, cần `goc` 3 số).
 * GLB nén còn > toiDaTep → giản lược nấc 0,5 → 0,25 → 0,1 (từ bản gốc); vẫn quá, tệp nguồn thiếu / hỏng, tên tệp lạ → bỏ, ghi `loi`.
 * Tổng (cả phần tử) > toiDaTong → ném Error. → { tep: Map<khoá, tên tệp>, phanTu: Map<k, { tep, goc }>, bytes, loi: [{ khoa, loi }] }.
 */
export async function nenBim({ srcDir, outDir, bimDm, toiDaTep = 2 * 2 ** 20, toiDaTong = TOI_DA_TONG_BIM }) {
  const io = await getIO();
  const tep = new Map(), phanTu = new Map();
  const loi = [];
  let bytes = 0;
  async function mot(khoa, ten, con) {
    if (typeof ten !== 'string' || !TEN_GLB.test(ten)) { loi.push({ khoa, loi: `tên tệp không hợp lệ: ${ten}` }); return false; }
    let raw;
    try { raw = await fs.readFile(path.join(srcDir, ...con, ten)); } catch (e) { loi.push({ khoa, loi: `không đọc được ${ten} (${e.code ?? e.message})` }); return false; }
    let buf = null, coCuoi = 0;
    try {
      for (const ratio of NAC_GIAN_LUOC) {
        const b = await nenMot(io, raw, ratio);
        coCuoi = b.length;
        if (b.length <= toiDaTep) { buf = b; break; }
      }
    } catch (e) { loi.push({ khoa, loi: `GLB hỏng: ${e.message}` }); return false; }
    if (!buf) { loi.push({ khoa, loi: `quá ${toiDaTep} byte sau giản lược 0,1 (${coCuoi} byte)` }); return false; }
    bytes += buf.length;
    if (bytes > toiDaTong) throw loiVuotTong(bytes, toiDaTong);
    await fs.mkdir(path.join(outDir, ...con), { recursive: true });
    await fs.writeFile(path.join(outDir, ...con, ten), buf);
    return true;
  }
  const loai = bimDm?.loai && typeof bimDm.loai === 'object' ? bimDm.loai : {};
  for (const khoa of Object.keys(loai).sort(soSanh)) {
    if (await mot(khoa, loai[khoa]?.tep, [])) tep.set(khoa, loai[khoa].tep);
  }
  const pt = bimDm?.phanTu && typeof bimDm.phanTu === 'object' && !Array.isArray(bimDm.phanTu) ? bimDm.phanTu : {};
  for (const k of Object.keys(pt).sort(soSanh)) {
    const d = pt[k];
    if (!goc3(d?.goc)) { loi.push({ khoa: k, loi: 'thiếu goc [x, y, z]' }); continue; }
    if (await mot(k, d.tep, [THU_MUC_PHAN_TU])) phanTu.set(k, { tep: d.tep, goc: d.goc });
  }
  return { tep, phanTu, bytes, loi };
}

/** Độ lệch giờ Việt Nam so với UTC (ICT, không có giờ mùa hè). */
const LECH_VN_MS = 7 * 3600 * 1000;
/** Thời điểm ISO → ngày 'YYYY-MM-DD' theo giờ Việt Nam (dựng lúc 00:00–07:00 ICT vẫn là hôm nay, không phải hôm qua UTC). */
export const ngayVietNam = iso => new Date(Date.parse(iso) + LECH_VN_MS).toISOString().slice(0, 10);

/** JSON tuỳ chọn của dự án: không có → null; không phải JSON → Error nêu tên tệp. */
async function docJsonTuyChon(file, ten) {
  let text;
  try { text = await fs.readFile(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`${ten}: không đọc được (${e.code ?? e.message})`); }
  try { return JSON.parse(text); } catch (e) { throw new Error(`${ten}: không phải JSON hợp lệ (${e.message})`); }
}

/**
 * Đọc `data/du-an/<duAn>/bim/danh-muc.json` (scripts/ifc/xuat_bim.py). Không có → null; không phải JSON / thiếu `loai` → Error.
 * publish.mjs đọc một lần, dùng chung cho lớp ngầm (hình cống hộp) và dungTaiSan.
 */
export async function docBimDm(dataRoot, duAn) {
  const bimDm = await docJsonTuyChon(path.join(dataRoot, 'du-an', duAn, 'bim', 'danh-muc.json'), 'bim/danh-muc.json');
  if (bimDm !== null && (typeof bimDm !== 'object' || Array.isArray(bimDm) || typeof bimDm.loai !== 'object' || bimDm.loai === null || Array.isArray(bimDm.loai))) {
    throw new Error('bim/danh-muc.json: cần { loai: { <khoá loại>: { tep } } }');
  }
  return bimDm;
}

/**
 * Ghi hồ sơ tài sản vào bản dựng `outDir`: tai-san/danh-muc.json, tai-san/chi-tiet-<bộ môn>.json, bim/*.glb (khi dự án có
 * bim/danh-muc.json). Không có `haTang` → null, không ghi gì. `homNay` = ngày dựng theo giờ Việt Nam (ngayVietNam(ngayDung)).
 * `bimDm`: danh mục đã đọc (docBimDm; null = không có); bỏ trống (undefined) → tự đọc.
 * → meta.taiSan = { homNay, diem, tuyen, kmTuyen, lo, bim: { tep, bytes, loi } }.
 */
export async function dungTaiSan({ dataRoot, duAn, outDir, haTang, bang, canh, proj, ngayDung, bimDm, log = () => {} }) {
  if (!haTang) return null;
  const dir = path.join(dataRoot, 'du-an', duAn);
  const homNay = ngayVietNam(ngayDung);
  const chuKy = docChuKy(await docJsonTuyChon(path.join(dir, 'chu-ky-bao-tri.json'), 'chu-ky-bao-tri.json'));
  if (bimDm === undefined) bimDm = await docBimDm(dataRoot, duAn);
  const bim = bimDm ? await nenBim({ srcDir: path.join(dir, 'bim'), outDir: path.join(outDir, 'bim'), bimDm }) : { tep: new Map(), phanTu: new Map(), bytes: 0, loi: [] };
  for (const l of bim.loi) log(`bim: bỏ ${l.khoa} — ${l.loi}`);

  const { danhMuc, chiTiet } = lapDanhMuc({ haTang, bimDm: bim.tep, phanTuDm: bim.phanTu, bang, canh, proj, homNay, chuKy });
  await fs.mkdir(path.join(outDir, 'tai-san'), { recursive: true });
  await fs.writeFile(path.join(outDir, 'tai-san', 'danh-muc.json'), JSON.stringify(danhMuc));
  for (const [boMon, ct] of Object.entries(chiTiet)) {
    await fs.writeFile(path.join(outDir, 'tai-san', `chi-tiet-${boMon}.json`), JSON.stringify(ct));
  }

  let diem = 0, tuyen = 0, lo = 0, m = 0;
  for (const x of danhMuc.taiSan) {
    if (x.b === BO_MON_LO) lo++;
    else if (LOAI_TUYEN.has(x.l)) { tuyen++; m += x.d ?? 0; }
    else diem++;
  }
  const meta = { homNay, diem, tuyen, kmTuyen: Math.round(m / 100) / 10, lo, bim: { tep: bim.tep.size, bytes: bim.bytes, loi: bim.loi } };
  log(`tài sản: ${diem} điểm, ${tuyen} tuyến, ${lo} công trình; BIM ${bim.tep.size} tệp${bim.phanTu.size ? ` + ${bim.phanTu.size} phần tử cống` : ''}, ${(bim.bytes / 2 ** 20).toFixed(1)} MB`);
  return meta;
}
