// Trang Digital Twin (chỉ đọc): 3D Tiles đã dựng + Stage (ánh sáng theo giờ, trời, sương) + ảnh vệ tinh (imagery.js)
// + lớp Dashboard React phủ lên trên. Không gọi API ghi nào.
//   /?du-an=<id, mặc định songkhoai>[&phan-he=<mã phân hệ>][&nen=ve-tinh|so-do]
// Tile được đặt về hệ cục bộ của cảnh (frame.js) nên dùng chung camera, Stage, imagery. Ba bộ nạp TilesRenderer: `tat-ca`
// (đường-nước, nhà, cây-đèn, công trình, thiết bị hạ tầng nổi), `lo` (viền lô + bấm chọn lô), `mat-phang` (chỉ nền Sơ đồ); lớp hạ
// tầng ngầm `ngam-*` / `qh-*` / `qh-thiet-bi` nạp / gỡ theo chế độ nhìn (ngam.js). Mỗi tile nạp xong: adoptScene gắn lại vật liệu
// vá shader dùng chung (cửa sổ, vạch đường, sóng nước, đèn đêm, hạ tầng).
import '../font/inter.css';
import './xem.css';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; // bộ nạp tile đã kéo vào gói: không tăng cỡ
import { chonTai, KhoLop, moNguon, layJson as getJson, KhongThay as NotFound } from '../lop/index.js';
import { apChiTiet, apDanhMuc } from '../../server/kho/ho-so-de.mjs';
import { Stage } from '../scene/stage.js';
import { U } from '../scene/materials.js';
import { GIO_MAC_DINH } from '../scene/khong-khi.js';
import { PROVIDERS, resolveProvider } from '../scene/basemap.js';
import { createImagery } from '../saban/imagery.js';
import { makeEllipsoidProjection } from '../saban/proj.js';
import { calibrateExposure } from '../saban/exposure.js';
import { sceneFromEcef, enuToEcefMatrix, heightOf, placeGroup } from './frame.js';
import { makeMats, adoptScene, boDangKyCay, ganMoiTruong, openMask } from './adopt.js';
import { lapKe, MUC_KENH } from '../scene/ke-kenh.js';
import { dangKyBo, capNhatVenKenh, doiVenKenh } from '../scene/ven-kenh.js';
import { lapBoVia, capNhatBoVia } from '../scene/bo-via.js';
import { dangKyTru, capNhatTru, canTru, chanTru } from '../scene/tru-den.js';
import { featureOf, boundaryEdges, featureTriangles } from './features.js';
import { taoLo3d, bayToi } from './lo-3d.js';
import { chonNhanHien, nhanTaiDiem, taoLopNhan, uocRongNhan } from './nhan.js';
import { phanLoaiNha, laVatLieuCay } from './nha.js';
import { bboxOfVung, areaRingOf, radiusOf } from './vung.js';
import { taoCauNoi } from './dashboard/cau-noi.js';
import { CHE_DO_NHIN, BO_MON, cauHinhCanh, phaiBoChon } from './che-do-nhin.js';
import { taoNgam } from './ngam.js';
import { taoMatCat, viecBamMatCat } from './mat-cat.js';
import { taoKhoTaiSan, khoaCua, bimCua, cacVanh, diemBay, laNgam, cocNgam, nhanSau, lopNgamCua, ketNoi } from './tai-san.js';
import { viecChon, nhaThuocLo } from './chon-tai-san.js';
import { docPhanHe } from './dashboard/logic.js';
import { chonKhung, KHUNG, kichThuocKhung } from './dashboard/khung.js';
import { BO_TRI, cheDuoiCanh } from './dashboard/bo-tri.js';
import { laCham, dongMoiNgan } from './dashboard/ngan.js';
import { layDuLieu } from './dashboard/du-lieu.js';
import { canhDaHien, baoCanhDaHien } from './san-sang.js';
import { moDashboard } from './dashboard/index.jsx';
import { capNhatPho, doiLopPho } from '../scene/anh-duong.js';
import { moPhanChieu } from '../scene/phan-chieu.js';
import phong from './phong.pmrem';

const $ = id => document.getElementById(id);
const host = $('stage');
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;      // = server/index.mjs ID_RE
const DU_AN_MAC_DINH = 'songkhoai';
const LOP_RE = /\/(duong-nuoc|nha|cay-den|cong-trinh|mat-phang|lo|ngam-[a-z-]+|qh-[a-z-]+|thiet-bi)\/tileset\.json$/;
const EDGE_SODO = '#b4ae9f', HILITE = '#ff7a45', MAU_NOI = '#F2A93B';
// cao độ IFC của mặt đất tile (y cảnh = z IFC − caoDoGoc) đọc từ meta.caoDoGoc; bản dựng cũ (≤ v26) không có trường đó → 2,1
// (= du-an.json ifc.caoDoGoc của Sông Khoai). Dùng cho trắc dọc: mặt đất khi đồ thị không có zMat.
const CAO_DO_GOC_CU = 2.1;
const EDGE_Y = 0.07; // viền lô cao hơn mặt lô (0,15 m) → 0,22 m như trang sửa

/** Bộ dùng lớp (src/lop/): bản đang dùng, gói, bộ nạp tile. Có sau khi đọc meta.json. */
let kho = null;

const xem = {
  ready: false, error: null, nen: null, duAn: null, rev: null,
  stage: null, imagery: null, tiles: {}, areaRing: null,
  /** performance.now() (ms từ lúc điều hướng) của khung hình đầu có ≥ 1 ô nhà đang hiện. */
  firstBuildingFrame: null,
  frame: null, frameCheck: null, picked: null,
  /** Kho hồ sơ tài sản (tai-san.js taoKhoTaiSan) khi bản dựng có tai-san/danh-muc.json; null = bản dựng cũ. */
  taiSan: null,
  /** Số khung hình cảnh đã vẽ (đứng yên khi khung BIM mở — vòng vẽ cảnh tạm dừng). */
  soKhung: 0,
  /** Khung BIM 360°: sanSang() = vật đã hiện trong vùng vẽ. */
  bim: {
    sanSang: () => !!document.querySelector('.db-bim [data-san-sang="1"]'),
    /** Promise<số WebGLRenderer khung BIM đã tạo trong phiên> (dùng chung: mở lại vẫn 1; nạp chunk khung-bim nếu chưa). */
    soRenderer: () => import('./bim/khung-bim.js').then(m => m.soRenderer()),
  },
  stats() {
    const out = {};
    for (const [k, t] of Object.entries(this.tiles)) if (t) out[k] = { ...t.stats, loadProgress: t.loadProgress, visibleTiles: t.visibleTiles.size };
    return out;
  },
};
window.xem = xem;

// ---------------- Dashboard (React dựng sau khi cảnh sẵn sàng; luôn hiện, khung thiết kế chọn theo cỡ cửa sổ — dashboard/khung.js) ----------------
const duAnMau = layDuLieu('du-an');
const cauNoi = taoCauNoi({ phanHe: docPhanHe(location.search), ten: duAnMau.ten, phu: duAnMau.phu });
xem.cauNoi = cauNoi;
let dashboardSanSang = false, dashboardMo = false;
const lopYeuCau = { ...cauNoi.get().lopBat }, lopDaAp = { nha: true };
let lopNhan = null, nhanDs = [], nhanKhoa = null, nhanHienCuoi = []; // lớp nhãn (nhan.js): rỗng khi bản dựng cũ không có nhan.json; nhanHienCuoi = kết quả chonNhanHien gần nhất (kèm hộp chữ) để kiểm bấm / rê
function apDungCheDo() {
  if (dashboardSanSang && !dashboardMo) { dashboardMo = true; moDashboard($('dashboard'), cauNoi); }
  $('dashboard').hidden = !dashboardMo;
  apDungLop();
  apDungMau();
  apDungCheDoNhin();
}
// Tô màu lô (toMauLo của màn Đất đai): `mauYeuCau` = bảng đã yêu cầu, `mauDaAp` = bảng đã áp lên cảnh (tránh dựng lại thừa).
let mauYeuCau = null, mauDaAp = null;
function apDungMau() {
  if (!dashboardSanSang || !lo3d) return; // lo3d (let, khai báo sau) chỉ đọc được khi cảnh đã dựng
  if (mauYeuCau === mauDaAp) return;
  mauDaAp = mauYeuCau;
  lo3d.toMau(mauYeuCau);
}
let urlPhanHe = cauNoi.get().phanHe;
function ghiUrl() { // giữ phan-he trên thanh địa chỉ
  const t = cauNoi.get();
  if (t.phanHe === urlPhanHe) return;
  urlPhanHe = t.phanHe;
  datVungCanh();
  const u = new URL(location.href);
  u.searchParams.set('phan-he', t.phanHe);
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
}
cauNoi.subscribe(() => { ghiUrl(); apDungCheDo(); });
// Đổi khung chỉ khi resize / orientationchange (không mỗi khung hình); chỉ đổi mã khung — lựa chọn, khung BIM, chế độ nhìn giữ nguyên.
function doiKhung() { cauNoi.set({ khung: chonKhung(innerWidth, innerHeight) }); apDungCheDo(); datVungCanh(); }
/**
 * Khung bảng dọc (k820): tấm thẻ mở che cố định phần dưới cảnh → dời tâm hình chiếu lên giữa phần cảnh còn thấy (dưới thanh trên 56,
 * trên đỉnh tấm thẻ mở) để toàn cảnh / bay tới / xoay quanh nằm ở chỗ nhìn được. Tính theo cỡ cửa sổ + bảng bố trí (không đo DOM: React
 * dựng sau), không đổi khi thu gọn tấm thẻ (cảnh không giật). Khung khác → không dời. `vungCanh` = [đỉnh, đáy] px vùng thấy (cho home()).
 */
let vungCanh = null;
function datVungCanh() {
  host.style.removeProperty('--xm-che-trai');
  if (cauNoi.get().ngap) {
    const duoi = Math.min(innerHeight*.44, innerWidth<690 ? 250 : 191);
    const tren = Math.min(innerHeight*.2, innerWidth<690 ? 110 : 80);
    vungCanh = [tren,innerHeight-duoi];
    stage?.setLechTam((duoi-tren)/2);
    host.style.setProperty('--xm-che-duoi', duoi+'px');
    return;
  }
  if (cauNoi.get().trinhDien) {
    vungCanh = null; stage?.setLechTam(0);
    // Dưới 416 px, các nút góc nhìn xuống hai hàng. Giữ nguồn ảnh và
    // phiên bản mô hình ngay phía trên thanh điều khiển.
    host.style.setProperty('--xm-che-duoi', innerWidth <= 415 ? '94px' : 'max(72px, calc(env(safe-area-inset-bottom) + 54px))');
    return;
  }
  const ma = cauNoi.get().khung, K = KHUNG[ma];
  const B = (BO_TRI[cauNoi.get().phanHe] ?? BO_TRI['tong-quan'])[ma];
  if (K?.kieu === 'rong') {
    const { s } = kichThuocKhung(ma, innerWidth, innerHeight);
    host.style.setProperty('--xm-che-trai', `${Math.round((B.trai.left + B.trai.width + 16) * s)}px`);
    host.style.setProperty('--xm-che-duoi', `${Math.round((B.duoi ? B.duoi.bottom + B.duoi.height : 0) * s)}px`);
    vungCanh = null;
    stage?.setLechTam(0);
    return;
  }
  // dòng ghi nguồn ảnh vệ tinh / phiên bản (.xm-credits) nằm trên phần Dashboard che cố định: tấm thẻ (k820), dải dưới gập (k1180)
  const che = Math.round(cheDuoiCanh(ma, innerWidth, innerHeight));
  if (che > 0) host.style.setProperty('--xm-che-duoi', `${che}px`); else host.style.removeProperty('--xm-che-duoi');
  if (!K || K.kieu !== 'bang-doc' || !B?.the) { vungCanh = null; stage?.setLechTam(0); return; }
  const { s } = kichThuocKhung(ma, innerWidth, innerHeight), dinh = innerHeight / 2 - (K.h / 2) * s;
  const theY = K.h - B.the.bottom - B.the.height;
  vungCanh = [dinh + 56 * s, dinh + theY * s];
  stage?.setLechTam(innerHeight / 2 - (vungCanh[0] + vungCanh[1]) / 2);
}
window.addEventListener('resize', doiKhung);
window.addEventListener('orientationchange', doiKhung);
apDungCheDo();

// ---------------- khung trạng thái, băng báo, dòng trạng thái ----------------
function showStatus(msg, { error = false } = {}) {
  $('status-msg').textContent = msg;
  $('status').classList.toggle('is-error', error);
  $('status').setAttribute('role', error ? 'alert' : 'status');
  $('status').hidden = false;
}
let toastTimer = null;
function toast(msg, { error = false } = {}) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('is-error', error);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 6000);
}
const two = n => String(n).padStart(2, '0');
function fmtDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// ---------------- tham số địa chỉ ----------------
function readParams() {
  const q = new URL(location.href).searchParams;
  const nen = q.get('nen');
  return { duAn: q.get('du-an') ?? DU_AN_MAC_DINH, nen: nen === 'so-do' || nen === 've-tinh' ? nen : 've-tinh' };
}

// Chỉ nhường chỗ trong hàng tải ở cấp tileset cây, không giữ nhiều slot GLB cùng lúc.
let nenGoc = false, haKenh = false;
// Bản tile chưa tối ưu: GLB gốc của nền Sơ đồ chưa khoét lòng kênh, sẽ che nước.
// Trả cả các ô đã nạp về cao độ cũ, kể cả khi chuyển từ ảnh vệ tinh.
function dungNenGoc() {
  if (nenGoc) return;
  nenGoc = true;
  haKenh = false;
  xem.tiles['tat-ca']?.forEachLoadedModel(scene => scene.traverse(o => {
    if (o.userData.ke) { o.position.y = 0; o.updateMatrix(); }
    if (o.material?.name === 'mat_ke_kenh') o.visible = false;
  }));
}
/** Trước khi tải một tệp của lớp: cây và đèn nhường đường cho nhà xưởng tới khung hình đầu (tối đa 0,9 s). */
async function truocKhiTai(ten) {
  if (ten === 'cay-den/tileset.json') await Promise.race([canhDaHien, new Promise(r => setTimeout(r, 900))]);
  if (!kho.nguon.toiUu && ten?.startsWith('mat-phang/') && ten.endsWith('.glb')) dungNenGoc();
}

// ---------------- nạp ----------------
const mats = makeMats();
let stage = null, imagery = null, groupMatrix = null, base = '', meta = null, provider = null;
let lotEdgeMat = null, hiFillMat = null, hiNgamMat = null, hiLineMat = null, hiVongMat = null, hilite = null, lo3d = null;
let hiXuyenMat = null, hiXuyenVienMat = null; // dấu chọn nhìn xuyên của đối tượng ngầm (vẽ đè, không bị đất / nhà che)
let hiNoiMat = null, hiNoiVienMat = null; // tài sản nối hai đầu tuyến (vàng, nhạt hơn đối tượng chính)
let caoDoGoc = CAO_DO_GOC_CU, khoTaiSan = null;
let homePts = [];
const pending = { building: false };

function makeTiles(lop, { metadata = true } = {}) {
  const t = kho.tao(lop, { metadata });
  // Giải mã thêm vài GLB nhỏ cùng gói trong RAM mỗi lượt ở toàn cảnh đầu.
  // Các lớp dùng chung hàng giải mã, trả lại mức 10 trước khi xem chi tiết.
  if (lop === 'tat-ca' && xem.canhNhanh) {
    t.parseQueue.maxJobs = 14;
    const restore = () => {
      t.parseQueue.maxJobs = 10;
      t.removeEventListener('tiles-load-end', restore);
    };
    t.addEventListener('tiles-load-end', restore);
  }
  t.addEventListener('tile-visibility-change', ({ scene }) => {
    if (scene.getObjectByProperty('castShadow', true)) stage.sun.shadow.needsUpdate = true;
    if (lop === 'tat-ca' && scene.getObjectByProperty('isInstancedMesh', true)) doiLopPho();
    if (lop === 'tat-ca' && scene.getObjectByProperty('name', 'Kè kênh')) doiVenKenh();
  });
  t.addEventListener('load-model', ({ scene }) => {
    adoptScene(scene, mats, { tongMau: true, soCay: stage.soCay }); // tông màu giống ảnh thật (tong-mau.js), trước khi ngam.js nhớ giá trị gốc; bóng cây theo tầm nhìn
    if (lop === 'tat-ca') {
      // Chỉ thêm mesh sau khi duyệt xong cây đối tượng glTF.
      const cot = [], via = [];
      let nuoc;
      scene.traverse(o => {
        if (o.userData.boVia && o.material?.name === 'duong-ht') via.push(o);
        if (o.isInstancedMesh && o.material?.name === 'den') cot.push(o);
        if (o.userData.ke && o.material?.name === 'nuoc') nuoc = o;
      });
      for (const o of cot) { canTru(o, mats); dangKyTru(o); }
      if (!nenGoc && nuoc) {
        dangKyBo(lapKe(nuoc, mats), nuoc.userData.ke, nuoc.userData.ven);
        haKenh = true;
      }
      for (const o of via) lapBoVia(o, mats);
    }
    ngam?.nhanTile(scene); // mặt đất nạp khi đang ở chế độ Ngầm: nhận độ mờ hiện hành
    if (lop === 'tat-ca' && !lopHieuLuc().nha) apDungNha(scene, false); // tile nạp sau khi đã tắt Nhà xưởng (hoặc đang ở Ngầm)
    if (lop === 'tat-ca' && !cayTheoCheDo) apDungCay(scene, false); // tile nạp khi đang ở Ngầm: ẩn cây
    if (lop === 'lo') { adoptLots(scene); lo3d?.themTile(scene); }
  });
  t.addEventListener('dispose-model', ({ scene }) => {
    if (lop === 'lo') lo3d?.boTile(scene);
    boDangKyCay(scene, stage.soCay);
    scene.traverse(o => {
      if (o.isInstancedMesh) o.dispose(); // instanceMatrix/instanceColor trên GPU
      if (o.userData.xemOwned) o.geometry.dispose();
    });
  });
  t.addEventListener('load-tileset', ({ tileset, url }) => onTileset(tileset, url));
  t.addEventListener('load-error', ({ tile }) => {
    if (tile) return;
    // gốc tileset hỏng: tat-ca là bắt buộc; lớp phụ (lo, mat-phang) chỉ tắt tính năng của nó
    if (lop === 'tat-ca') failLoad(new Error('không nạp được tileset'));
    else degrade([lop], { dispose: true });
  });
  if (lop === 'tat-ca') {
    t.addEventListener('tile-visibility-change', ({ scene, visible }) => {
      if (visible && !lopHieuLuc().nha) apDungNha(scene, false); // tile đệm quay lại vùng nhìn khi Nhà xưởng đang tắt
      if (visible && !cayTheoCheDo) apDungCay(scene, false); // ... và khi đang ở Ngầm (cây ẩn)
      if (!visible || xem.firstBuildingFrame != null) return;
      let has = false;
      scene.traverseVisible(o => { if (o.isMesh && laNha(o)) has = true; });
      if (has) pending.building = true;
    });
    t.addEventListener('tiles-load-end', () => afterFirstFrame());
  }
  if (lop === 'lo') lo3d?.datNhom(t.group);
  stage.scene.add(t.group);
  return t;
}

/** Lô: mặt chỉ để bấm chọn (không vẽ), viền vẽ bằng LineSegments cùng hệ với mặt. */
function adoptLots(scene) {
  const add = [];
  scene.traverse(o => {
    if (!o.isMesh || o.material?.name !== 'lo') return;
    o.visible = false; // Raycaster không xét visible: vẫn bấm được
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(boundaryEdges(o.geometry), 3));
    const line = new THREE.LineSegments(g, lotEdgeMat);
    line.name = '_vien-lo';
    line.renderOrder = 1; // sau mặt đất trong suốt (chế độ Ngầm), trước nét các tuyến ngầm
    line.userData.xemOwned = true;
    line.raycast = () => {};
    line.matrixAutoUpdate = false;
    line.matrix.copy(o.matrix).premultiply(new THREE.Matrix4().makeTranslation(0, EDGE_Y, 0));
    add.push([o.parent, line]);
  });
  for (const [p, l] of add) p.add(l);
}

/** Tileset ngoài vừa nạp: kiểm transform gốc khớp meta (không thì đặt lại nhóm theo transform thật); duong-nuoc → vùng (khung nhìn). */
function onTileset(tileset, url) {
  const lop = LOP_RE.exec(String(url).split('?')[0])?.[1];
  const tr = tileset?.root?.transform;
  if (lop && Array.isArray(tr) && tr.length === 16) {
    const want = enuToEcefMatrix(meta.goc.lon, meta.goc.lat, heightOf(meta.caoDo)).elements;
    const diff = Math.max(...tr.map((v, i) => Math.abs(v - want[i]) / (i >= 12 && i < 15 ? 1e3 : 1)));
    xem.frameCheck = { lop, maxDiff: diff, ok: diff < 1e-6 };
    if (diff >= 1e-6) {
      groupMatrix = kho.maTran = sceneFromEcef(tr);
      xem.frame = groupMatrix.toArray();
      for (const t of Object.values(xem.tiles)) if (t) placeGroup(t.group, groupMatrix);
    }
  }
  if (lop === 'duong-nuoc' && !xem.areaRing) {
    xem.areaRing = areaRingOf(tileset, bboxOfVung(meta.vung, meta.goc));
    stage.setBounds(radiusOf(xem.areaRing));
  }
}

// Lớp hiển thị của Dashboard (batLop). `lopYeuCau` = lựa chọn đã nhớ của người dùng (Dashboard luôn hiện ở mọi khung); lopHieuLuc =
// lựa chọn đó, trừ Nhà xưởng bị ép ẩn ở chế độ nhìn ẩn nhà (Ngầm). `lopDaAp` = trạng thái đã áp lên cảnh: chỉ duyệt tile khi Nhà xưởng đổi.
// Nhà xưởng (nha.js: danh sách trắng theo vật liệu/tên mesh) ẩn từng mesh, không dùng mats.nha.visible: dữ liệu thật dựng nhà bằng
// GLB theo ảnh (vật liệu riêng từng mẫu), không có mesh nào dùng mats.nha. Áp qua MỌI tile đã nạp (forEachLoadedModel, kể cả tile
// đệm đã rời nhóm do LOD), và lại khi tile hiện (tile-visibility-change) hoặc vừa nạp (load-model) — không có đường nào để mesh nhà
// lộ ra khi lớp đang tắt, hay kẹt ẩn khi lớp bật.
let nhaTheoCheDo = true; // false ở chế độ nhìn ẩn nhà (Ngầm): ngam.apDungMatDat → datNha
function lopHieuLuc() {
  if (cauNoi.get().ngap) return {nha:!cauNoi.get().anNhaNgap,lo:false,nhan:false};
  if (cauNoi.get().trinhDien) return { nha: true, lo: false, nhan: false };
  const w = lopYeuCau;
  return nhaTheoCheDo || !w.nha ? w : { ...w, nha: false };
}
function laNha(o) {
  if (o.userData.xemLaNha !== undefined) return o.userData.xemLaNha;
  const ds = (o.parent?.children ?? [o]).filter(m => m.isMesh);
  const kq = phanLoaiNha(ds.map(m => ({ ten: m.name, vatLieu: m.material?.name })));
  ds.forEach((m, k) => { m.userData.xemLaNha = kq[k]; });
  return o.userData.xemLaNha;
}
xem.laNha = laNha; // cho kiểm thử trình duyệt: mesh → có phải nhà
function apDungNha(scene, hien) {
  scene.traverse(o => { if (o.isMesh && laNha(o)) o.visible = hien; });
}
// Cây (tán + thân, ước tính lẫn IFC: mesh dùng vật liệu `cay`) ẩn ở chế độ Ngầm — cùng khuôn với nhà: ẩn từng mesh (ẩn thì không bấm
// được: pick bỏ mesh visible === false), áp lại khi tile nạp / quay lại từ bộ nhớ đệm, trả lại mọi tile đã nạp khi rời Ngầm.
let cayTheoCheDo = true; // false ở chế độ nhìn ẩn cây (Ngầm): ngam.apDungMatDat → datCay
function apDungCay(scene, hien) {
  const nhaTat = !lopHieuLuc().nha; // mesh vừa là cây vừa bị xếp là nhà (nếu có) không được lộ ra khi lớp Nhà xưởng đang tắt
  scene.traverse(o => { if (o.isMesh && laVatLieuCay(o.material?.name)) o.visible = hien && !(nhaTat && laNha(o)); });
}
xem.laCay = o => !!o?.isMesh && laVatLieuCay(o.material?.name); // cho kiểm thử trình duyệt: mesh → có phải cây
function apDungLop() {
  if (!dashboardSanSang) return;
  const w = lopHieuLuc();
  if (xem.tiles.lo) xem.tiles.lo.group.visible = w.lo;
  if (lopDaAp.nha !== w.nha && xem.tiles['tat-ca']) {
    stage.sun.shadow.needsUpdate = true;
    lopDaAp.nha = w.nha;
    xem.tiles['tat-ca'].forEachLoadedModel(sc => apDungNha(sc, w.nha));
  }
  if (lopNhan) { lopNhan.hien(w.nhan); nhanKhoa = null; if (!w.nhan) nhanHienCuoi = []; }
  const k = cauHinhCanh(cauNoi.get().cheDoNhin);
  if (afterDone) for (const l of lopThem) for (const { ma } of l.tile) { // lớp thêm từ trang quản lý: tải sau khung hình đầu, tắt thì gỡ hẳn khỏi bộ nhớ
    if (w[l.ma] === true && (!l.ngam || k.hienNgam)) { // lớp ngầm: chỉ có ở chế độ nhìn thấy dưới đất, như bảy mạng của bản dựng
      if (!xem.tiles[ma] && layerOk(ma)) xem.tiles[ma] = makeTiles(ma);
      if (xem.tiles[ma] && l.moHinh && !l.ngam) xem.tiles[ma].group.visible = k.hienNha; // công trình thêm vào ẩn cùng nhà xưởng để không che ống
    } else if (xem.tiles[ma]) { kho.go(ma); stage.sun.shadow.needsUpdate = true; }
  }
}
// Lớp thêm (server/quan-tri): công bố ở trang quản lý là có mặt trong "Lớp hiển thị", không phải sửa trang này. meta.kho.them: [{ ma, ten, mau, tile, batSan, … }]
let lopThem = [];
function nhanLopThem() {
  lopThem = meta.kho?.them ?? [];
  for (const l of lopThem) { lopYeuCau[l.ma] = l.batSan; for (const t of l.tile) TEN_LOP[t.ma] = l.ten; }
  if (lopThem.length) cauNoi.set({ lopThem, lopBat: { ...lopYeuCau } });
}
cauNoi.dangKyLenh({
  batLop(ten, bat) {
    if (!Object.hasOwn(lopYeuCau, ten)) return;
    lopYeuCau[ten] = !!bat;
    if (!bat && cauNoi.get().doiTuongChon?.cls === 'lop-them' && cauNoi.get().doiTuongChon.lop === ten) boChonDoiTuong();
    apDungLop();
    cauNoi.set({ lopBat: { ...lopYeuCau } });
  },
});

// ---------------- chế độ nhìn (3D / 2D / Ngầm / Mặt cắt) + lớp hạ tầng ngầm ----------------
// Đồng bộ một chiều từ cầu nối. `cheDoDaAp` = khoá trạng thái đã áp (tránh dựng lại thừa khi trạng thái khác đổi).
let ngam = null, matCat = null, cheDoDaAp = null;
function apDungCheDoNhin() {
  if (!stage || !ngam) return;
  const t = cauNoi.get();
  const cd = t.cheDoNhin;
  const khoa = JSON.stringify([cd, t.lopNgam, t.quyHoach]);
  if (khoa === cheDoDaAp) return;
  const doi = cheDoDaAp !== null;
  cheDoDaAp = khoa;
  const k = cauHinhCanh(cd);
  ngam.dongBo(t, meta.haTang);
  apDungLop(); // lớp thêm thuộc nhóm Mạng ngầm vào, ra theo chế độ nhìn
  matCat?.dongBo(cd, t); // rời Mặt cắt: bỏ mặt phẳng cắt, vạch, matCat; bộ môn / Quy hoạch đổi: tính lại trắc dọc
  // vào 2D: đổi camera trước (nhớ hướng, độ nghiêng); ra: đặt giới hạn nghiêng trước để camera phối cảnh trả về đã kẹp
  if (k.trucGiao) { stage.setTopDown(true); stage.setTiltLimit(k.gocNghiengToiDa); } else { stage.setTiltLimit(k.gocNghiengToiDa); stage.setTopDown(false); }
  ngam.apDungMatDat(k.matDatMo, k.hienNha, k.hienCay);
  stage.setBong(k.bong);
  stage.sun.shadow.needsUpdate = true;
  if (doi) stage.giuKhungCu(); // đổi chế độ làm đổi shader của cả cảnh: giữ khung cũ tới khi biên dịch xong, trang không đứng
  // lớp của đối tượng hạ tầng đang chọn vừa bị gỡ → bỏ chọn nó (theo doiTuongChon của cầu nối, không đụng lô đang chọn)
  if (phaiBoChon(cauNoi.get().doiTuongChon, ngam.lopDangCo())) boChonDoiTuong();
  const chon = cauNoi.get().doiTuongChon;
  if (chon?.cls === 'lop-them' && lopThem.some(l => l.ma === chon.lop && !l.tile.some(t => xem.tiles[t.ma]?.group.visible))) boChonDoiTuong();
}
cauNoi.dangKyLenh({
  datCheDoNhin(ma) { if (CHE_DO_NHIN.includes(ma)) cauNoi.set({ cheDoNhin: ma }); },
  batLopNgam(ma, bat) {
    if (!BO_MON.some(b => b.ma === ma)) return;
    cauNoi.set({ lopNgam: { ...cauNoi.get().lopNgam, [ma]: !!bat } });
  },
  batQuyHoach(bat) { cauNoi.set({ quyHoach: !!bat }); },
  chonDoiTuong(v) { if (v == null) boChonDoiTuong(); }, // chỉ bỏ đối tượng hạ tầng, lô đang chọn giữ nguyên
});

/** Sau khung hình đầu có nhà (hoặc khi tat-ca nạp xong): mới tải lớp lô — không tranh băng thông khung đầu. */
let afterDone = false;
function afterFirstFrame() {
  if (afterDone || !meta) return;
  afterDone = true;
  if (!xem.error) $('status').hidden = true;
  baoCanhDaHien();
  if (!xem.tiles.lo && layerOk('lo')) xem.tiles.lo = makeTiles('lo');
  apDungLop();
}

// ---------------- lớp phụ không có trong bản dựng, hoặc gốc lớp hỏng ----------------
// lo, mat-phang không thuộc tat-ca: thiếu thì trang vẫn chạy, chỉ tắt viền + chọn lô (lo) hoặc nền Sơ đồ (mat-phang).
const TEN_LOP = { lo: 'lô đất', 'mat-phang': 'mặt phẳng (nền Sơ đồ)' };
const tenLop = l => TEN_LOP[l] ?? `hạ tầng ${l}`; // lớp thêm: nhanLopThem điền tên
const hauQua = l => (l === 'lo' ? 'tắt viền và chọn lô' : l === 'mat-phang' ? 'tắt nền Sơ đồ' : 'không hiện lớp này');
xem.degraded = [];
const layerOk = lop => !!meta?.layers?.[lop] && !xem.degraded.includes(lop);
function degrade(lops, { dispose = false } = {}) {
  const fresh = lops.filter(l => !xem.degraded.includes(l));
  if (!fresh.length) return;
  xem.degraded.push(...fresh);
  for (const l of fresh) {
    const t = xem.tiles[l];
    if (dispose && t) { stage.scene.remove(t.group); queueMicrotask(() => t.dispose()); }
    if (t !== undefined) xem.tiles[l] = null;
  }
  if (fresh.includes('lo')) {
    clearHilite();
    if (xem.picked?.cls === 'lo') xem.picked = null;
    lo3d?.toMau(null);
    mauYeuCau = null; mauDaAp = null;
    cauNoi.set({ lopLo: false, loChon: null });
  }
  if (fresh.includes('mat-phang')) {
    cauNoi.set({ soDoDuoc: false });
    if (xem.nen === 'so-do') setNen('ve-tinh');
  }
  toast(`Bản dựng không có lớp ${fresh.map(tenLop).join(', ')} — ${fresh.map(hauQua).join(', ')}.`);
}

const LOI_MAY_CHU = {
  'chua-dung-tile': 'Chưa có bản dựng 3D cho dự án này.',
  'thieu-ban-tile': 'Bản dựng 3D đang chỉ tới không còn trên máy chủ.',
};
function failLoad(e) {
  if (xem.error) return;
  const nf = e instanceof NotFound;
  xem.error = nf ? (e.loi ?? 'khong-thay') : (e?.message || 'lỗi');
  baoCanhDaHien(); // không còn cảnh để chờ: bảng điều khiển hiện đủ biểu đồ
  showStatus(nf ? (LOI_MAY_CHU[e.loi] ?? 'Không tìm thấy dự án.') : `Không tải được cảnh 3D: ${e?.message || 'lỗi không rõ'}`, { error: true });
}

// ---------------- giờ trong ngày ----------------
let hour = GIO_MAC_DINH; // 8:30 — nắng xiên (task 10)
function timeAt(h) {
  const d = new Date();
  // giờ Việt Nam = UTC+7 (như noonToday của trang sửa: 05:00 UTC = 12:00)
  return { utcMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0) + (h - 7) * 3600e3, lat: meta.goc.lat, lon: meta.goc.lon, hour: h };
}
function applyHour() {
  if (!stage || !meta) return;
  const { night } = stage.setTime(timeAt(hour));
  ganMoiTruong(mats, stage.scene.environment, night); // phản chiếu của nước theo giờ
  cauNoi.set({ gio: hour });
}
cauNoi.dangKyLenh({ datGio(h) { if (Number.isFinite(h)) { hour = Math.min(24, Math.max(0, h)); applyHour(); } } });

// ---------------- nền: Vệ tinh | Sơ đồ ----------------
let nenWarned = false, nenToken = 0;
function paintNen() { cauNoi.set({ nen: xem.nen }); }
async function setNen(v) {
  if (v !== 've-tinh' && v !== 'so-do') return;
  if (v === 'so-do' && meta && !layerOk('mat-phang')) return; // nút đã mờ (degrade)
  xem.nen = v;
  paintNen();
  if (!stage || !meta) return;
  const tok = ++nenToken;
  const sat = v === 've-tinh';
  lotEdgeMat.color.set(sat ? '#ffffff' : EDGE_SODO);
  lotEdgeMat.transparent = sat;
  lotEdgeMat.opacity = sat ? 0.45 : 1;
  lotEdgeMat.needsUpdate = true;
  stage.setSoDo(!sat); // mặt đất trầm ngoài ranh + sương gần (task 10)
  if (!sat) {
    imagery.clear();
    $('nen-attr').hidden = true;
    if (!xem.tiles['mat-phang']) xem.tiles['mat-phang'] = makeTiles('mat-phang', { metadata: false });
    return;
  }
  if (xem.tiles['mat-phang']) {
    const t = xem.tiles['mat-phang'];
    stage.scene.remove(t.group);
    t.dispose();
    xem.tiles['mat-phang'] = null;
  }
  try { provider ??= await resolveProvider('esri'); } catch { provider = { id: 'esri', ...PROVIDERS.esri }; }
  if (tok !== nenToken) return;
  $('nen-attr').textContent = provider.attribution;
  $('nen-attr').hidden = false;
  imagery.show(provider, makeEllipsoidProjection(meta.goc.lat, meta.goc.lon), bboxOfVung(meta.vung, meta.goc));
}
function onNenError() {
  if (xem.nen !== 've-tinh') return;
  const soDo = layerOk('mat-phang');
  if (!nenWarned) { nenWarned = true; toast(`Không tải được ảnh vệ tinh (mất mạng hoặc máy chủ ảnh từ chối)${soDo ? ' — chuyển về nền Sơ đồ' : ''}.`, { error: true }); }
  if (soDo) setNen('so-do');
}
cauNoi.dangKyLenh({ datNen: v => { setNen(v); } });
xem.setNen = setNen;

// ---------------- toàn cảnh: nhìn chéo theo trục khu công nghiệp ----------------
function home() {
  stage.resetView();
  const cam = stage.camera;
  if (!cam.isPerspectiveCamera || !homePts.length) return;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of homePts) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  // Hai cột cố định trên desktop che cả hai đầu khu. Chiếu đủ bốn góc
  // để giới hạn bề ngang, xoay chéo hơn khi khoảng giữa hai cột hẹp.
  const { khung, trinhDien, ngap } = cauNoi.get();
  const cot = !trinhDien && !ngap && KHUNG[khung].kieu === 'rong' ? BO_TRI['tong-quan'][khung] : null;
  const { s } = kichThuocKhung(khung, innerWidth, innerHeight);
  const le = cot && [2 * (cot.trai.left + cot.trai.width + 16) * s / innerWidth - 1,
    1 - 2 * (cot.phai.right + cot.phai.width + 16) * s / innerWidth];
  const tyLe = cot ? (le[1] - le[0]) * innerWidth / (2 * innerHeight) : Infinity;
  const goc = tyLe < 1 ? 46 : tyLe < 1.4 ? 36 : 24;
  const pitch = (ngap ? 58 : 46) * Math.PI / 180, az = -goc * Math.PI / 180, cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
  const place = d => {
    const hd = d * Math.sin(pitch);
    cam.position.set(cx + hd * Math.sin(az), d * Math.cos(pitch), -cy + hd * Math.cos(az));
    cam.lookAt(cx, 0, -cy);
    cam.updateMatrixWorld();
  };
  const pv = new THREE.Vector3();
  // vùng thấy theo chiều dọc (NDC): cả màn, hoặc phần trên tấm thẻ ở khung bảng dọc (datVungCanh)
  const hh = host.clientHeight || innerHeight;
  const [y0, y1] = vungCanh ? [1 - 2 * vungCanh[1] / hh, 1 - 2 * vungCanh[0] / hh] : [-1, 1];
  const ym = (y0 + y1) / 2, yr = (y1 - y0) / 2 * (ngap ? 1.12 : .92);
  const fits = d => {
    place(d);
    if (cot) for (const x of [bx0, bx1]) for (const y of [by0, by1]) {
      pv.set(x, 0, -y).project(cam);
      if (pv.x < le[0] || pv.x > le[1]) return false;
    }
    for (const [x, y] of homePts) { pv.set(x, 0, -y).project(cam); if (pv.z >= 1 || Math.abs(pv.x) > 0.92 || Math.abs(pv.y - ym) > yr) return false; }
    return true;
  };
  let lo = stage.controls.minDistance, hi = Math.max(lo * 2, stage.controls.maxDistance);
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
  stage.controls.target.set(cx, 0, -cy);
  place(hi);
  stage.controls.update();
}
cauNoi.dangKyLenh({ veToanCanh: () => { if (stage) home(); } });
xem.home = () => home();

// Giữ nguyên camera, lựa chọn và trạng thái bảng khi tạm chuyển sang ngập.
// Chỉ gắn bộ xử lý chọn điểm và ghim sau khi đã tải dữ liệu.
let truocNgap=null, dieuKhienNgap=null;
cauNoi.dangKyLenh({
  moNgap(muc=220,diem=null) {
    const t=cauNoi.get();
    if (!stage || !t.ngapUrl || t.cheDoNhin!=='3d' || t.ngap || t.bimMo || t.trinhDien) return;
    stage._fly?.done();
    truocNgap={tam:stage.controls.target.clone(),mat:stage.camera.position.clone(),dau:hilite?.visible};
    if (hilite) hilite.visible=false;
    cauNoi.set({moCaoDo:false,ngap:{muc,diem},anNhaNgap:false});
    datVungCanh();
    if (!diem && stage.camera.position.distanceTo(stage.controls.target)>4000) home();
  },
  ganNgap(bo) {
    dieuKhienNgap=bo;
    return stage;
  },
  dongNgap() {
    if (!truocNgap) return;
    stage._fly?.done();
    stage.controls.target.copy(truocNgap.tam);
    stage.camera.position.copy(truocNgap.mat);
    stage.controls.update();
    if (hilite) hilite.visible=truocNgap.dau ?? true;
    truocNgap=dieuKhienNgap=null;
    cauNoi.set({ngap:null,anNhaNgap:false});
    const url=new URL(location.href);
    if (url.searchParams.has('ngap')) {
      url.searchParams.delete('ngap');
      history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    }
    datVungCanh();
  },
});

// Góc máy cục bộ của Sông Khoai; không áp các toạ độ mẫu cho dự án khác.
const GOC = {
  truc: { x: -480, y: -565, dist: 890, pitch: 65, azimuth: -68 },
  xuong: { x: -1700, y: -300, dist: 760, pitch: 58, azimuth: -28 },
  kenh: { x: -480, y: -498, dist: 180, pitch: 68, azimuth: -87 },
  nuoc: { x: -1638, y: -747, dist: 238, pitch: 54, azimuth: 12 },
};
let truocKhiChieu = null;
cauNoi.dangKyLenh({
  async bayDocKenh() {
    const tt = cauNoi.get();
    if (!stage || tt.trinhDien !== 'kenh') return;
    if (tt.bayDocKenh) { stage._fly?.done(); return; }
    const end = { x: -315, y: -559, dist: 118, pitch: 78, azimuth: -107 };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await stage.flyTo({ ...end, ms: 1 });
      return;
    }
    // Chỉ bay khi người xem bấm. Kéo bản đồ, đổi góc hoặc Esc đều ngắt
    // chuyến bay, kể cả trong đoạn hạ thấp máy quay đầu tiên.
    cauNoi.set({ bayDocKenh: true });
    try {
      const arrived = await stage.flyTo({ x: -625, y: -445, dist: 140, pitch: 76, azimuth: -109, ms: 1500 });
      if (arrived && cauNoi.get().trinhDien === 'kenh') await stage.flyTo({ ...end, ms: 15500, luot: true });
    } finally {
      cauNoi.set({ bayDocKenh: false });
    }
  },
  trinhDien(goc) {
    if (!stage || cauNoi.get().cheDoNhin !== '3d') return;
    if (!goc) {
      if (!truocKhiChieu) return;
      stage.resetView();
      stage.controls.target.copy(truocKhiChieu.tam);
      stage.camera.position.copy(truocKhiChieu.mat);
      stage.controls.update();
      hour = truocKhiChieu.hour;
      truocKhiChieu = null;
      cauNoi.set({ trinhDien: false });
      applyHour();
      datVungCanh();
      return;
    }
    if (xem.duAn !== DU_AN_MAC_DINH || (goc !== 'toan-canh' && !Object.hasOwn(GOC, goc))) return;
    truocKhiChieu ??= { tam: stage.controls.target.clone(), mat: stage.camera.position.clone(), hour };
    cauNoi.set({ trinhDien: goc });
    datVungCanh();
    if (goc === 'toan-canh') home();
    else stage.flyTo({ ...GOC[goc], ms: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1450 });
  },
});

// ---------------- bấm chọn: nhà / công trình (tat-ca) trước, rồi lô → bảng Thông tin lô (màn Đất đai) ----------------
function clearHilite() {
  boNhanSau();
  kho?.toSang(null);
  if (!hilite) return;
  stage.scene.remove(hilite);
  hilite.traverse(o => o.geometry?.dispose());
  hilite = null;
}
/** Lớp phủ tam giác của đối tượng `id` trên `mesh`. Mặc định cho lô (ma trận qua nhóm lô, nâng trên mặt lô). */
function hiliteMesh(mesh, id, { matran = lo3d.matranThe(mesh), nang = EDGE_Y + 0.05, vatLieu = hiFillMat } = {}) {
  clearHilite();
  const tris = featureTriangles(mesh.geometry, id);
  if (!tris.length) return;
  const fill = new THREE.BufferGeometry();
  fill.setAttribute('position', new THREE.BufferAttribute(tris, 3));
  const line = new THREE.BufferGeometry();
  line.setAttribute('position', new THREE.BufferAttribute(boundaryEdges(fill), 3));
  const g = new THREE.Group();
  g.name = '_lo-chon';
  g.matrixAutoUpdate = false;
  g.matrix.copy(matran).premultiply(new THREE.Matrix4().makeTranslation(0, nang, 0)); // lô: có cả ma trận nhóm khi tile (đang đệm) chưa/không nằm trong nhóm
  const f = new THREE.Mesh(fill, vatLieu); f.renderOrder = 5;
  const l = new THREE.LineSegments(line, hiLineMat); l.renderOrder = 6;
  g.add(f, l);
  stage.scene.add(g);
  hilite = g;
}
// Lựa chọn hiện hành = cầu nối (loChon | doiTuongChon, không bao giờ cả hai); xem.picked chỉ là bản sao cho kiểm thử trình duyệt
// (feature thô của lần bấm), luôn đặt lại ở mọi nơi đổi lựa chọn.
/** Điểm bấm → [x Đông, y Bắc] (hệ cục bộ của cảnh). */
const xyCua = hit => (hit?.point ? [hit.point.x, -hit.point.z] : null);
/** Chọn đối tượng hạ tầng (featureOf cls 'ha_tang') của lớp `lop`: tô sáng + doiTuongChon { cls, row, lop, khoa, xy }; bỏ chọn lô. */
function chonHaTang(hit, f, lop) {
  xem.picked = { ...f, lop };
  hiliteMesh(hit.object, f.id, { matran: hit.object.matrixWorld, nang: 0, vatLieu: hiNgamMat });
  const khoa = khoaCua({ cls: f.cls, row: f.row });
  cauNoi.set({ doiTuongChon: { cls: f.cls, row: f.row, lop, ...(khoa ? { khoa } : {}), xy: xyCua(hit) }, loChon: null });
}
/** Dấu chọn mới (thay dấu cũ qua clearHilite): nhóm `g` thêm vào cảnh, gỡ ở lần clearHilite kế. */
function datDauChon(g) {
  clearHilite();
  g.name = '_tai-san-chon';
  stage.scene.add(g);
  hilite = g;
}
/**
 * Vòng tròn nằm ngang quanh chân cột đèn / gốc cây (Muc v = [x, y, z IFC]). v[2] của cột đèn là đáy hộp bao IFC (phần móng chôn,
 * ~1 m dưới mặt đất) → khi chi tiết về, nâng vòng lên mặt đất `zMat` nếu cao hơn (không để vòng chìm).
 */
function vongTaiSan(v, k) {
  const geo = new THREE.RingGeometry(1.6, 2.2, 48);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, hiVongMat);
  m.renderOrder = 7;
  const z = Number.isFinite(v[2]) ? v[2] : caoDoGoc;
  const g = new THREE.Group();
  g.position.set(v[0], z - caoDoGoc + 0.05, -v[1]);
  g.add(m);
  datDauChon(g);
  if (!k) return;
  khoTaiSan?.chiTiet(k).then(ct => {
    if (hilite !== g) return; // đã đổi / bỏ chọn trước khi chi tiết về
    const muc = khoTaiSan.theoKhoa(k);
    if (laNgam(muc, ct)) { // điểm ngầm (hố ga chìm, cửa xả, van): thay vòng bằng hộp nhìn xuyên + cọc độ sâu
      g.remove(m); m.geometry.dispose();
      g.position.set(0, 0, 0);
      themHopNgam(g, muc, ct);
      themCocNgam(g, muc, ct);
      return;
    }
    if (Number.isFinite(ct?.zMat) && ct.zMat > z) g.position.y = ct.zMat - caoDoGoc + 0.05;
  }, () => {});
}

// ---- đối tượng ngầm: hình nhìn xuyên (depthTest tắt, vẽ sau cùng) + cọc từ mặt đất + nhãn "sâu X,X m" ----
const _len = new THREE.Vector3(0, 1, 0);
/** Toạ độ IFC (Đông, Bắc, cao độ) → điểm cảnh. */
const diemCanh = (x, y, z) => new THREE.Vector3(x, z - caoDoGoc, -y);
/** Trụ nhìn xuyên từ `a` tới `b` (điểm cảnh), bán kính r, kèm viền hai nắp sáng hơn. */
function truXuyen(a, b, r, { vien = true } = {}) {
  const d = b.clone().sub(a), L = d.length();
  if (L < 1e-3) return [];
  const geo = new THREE.CylinderGeometry(r, r, L, 16, 1, false);
  const m = new THREE.Mesh(geo, hiXuyenMat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(_len, d.normalize());
  m.renderOrder = 9;
  m.raycast = () => {};
  const out = [m];
  if (vien) {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), hiXuyenVienMat); // chỉ mép nắp (mặt bên 16 cạnh < 40°)
    l.renderOrder = 10;
    l.raycast = () => {};
    m.add(l);
  }
  return out;
}
/** Tuyến ngầm: mỗi đoạn trục (chiTiet.truc) một chuỗi trụ, bán kính thật (≥ 0,15 m để còn thấy). */
function themTruNgam(g, ct) {
  const r = Math.max(0.15, Number.isFinite(ct?.banKinh) ? ct.banKinh : Number.isFinite(ct?.dn) && ct.dn > 0 ? ct.dn / 2000 : 0);
  for (const t of Array.isArray(ct?.truc) ? ct.truc : []) {
    for (let i = 1; i < t.length; i++) {
      for (const o of truXuyen(diemCanh(...t[i - 1]), diemCanh(...t[i]), r)) { o.name = '_tru'; g.add(o); }
    }
  }
}
/** Điểm ngầm: hộp đúng kt (theo trục riêng), xoay quanh trục đứng, tâm đáy v. Tuỳ chọn: vật liệu / viền / tên / thứ tự vẽ (đầu nối). */
function themHopNgam(g, muc, ct, { vatLieu = hiXuyenMat, vien = hiXuyenVienMat, ten = '_hop', thuTu = 9 } = {}) {
  const [dx, dy, dz] = ct.kt;
  const geo = new THREE.BoxGeometry(Math.max(dx, 0.1), Math.max(dz, 0.1), Math.max(dy, 0.1));
  geo.translate(0, Math.max(dz, 0.1) / 2, 0);
  const m = new THREE.Mesh(geo, vatLieu);
  m.name = ten;
  m.position.copy(diemCanh(muc.v[0], muc.v[1], muc.v[2]));
  m.rotation.y = Number.isFinite(ct.xoay) ? ct.xoay : 0; // (Đông, Bắc) ngược kim đồng hồ = quay +y của cảnh (z = −Bắc)
  m.renderOrder = thuTu;
  m.raycast = () => {};
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), vien);
  l.renderOrder = thuTu + 1;
  l.raycast = () => {};
  m.add(l);
  g.add(m);
}
/** Cọc đứng từ mặt đất xuống đỉnh đối tượng + nhãn độ sâu ở đầu cọc (chấm tròn của nhãn = đầu trên). */
function themCocNgam(g, muc, ct) {
  const c = cocNgam(muc, ct, caoDoGoc);
  if (!c) return;
  const tren = diemCanh(c.x, c.y, c.zMat), duoi = diemCanh(c.x, c.y, c.zDinh);
  for (const o of truXuyen(duoi, tren, 0.08, { vien: false })) { o.name = '_coc'; g.add(o); }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([duoi, tren]), hiXuyenVienMat); // nét 1 px: còn thấy khi nhìn xa
  l.name = '_coc'; l.renderOrder = 10; l.raycast = () => {};
  g.add(l);
  datNhanSau(tren, nhanSau(c.zMat - c.zDinh));
}
// GLB phần tử cống (hình IFC thật, nén meshopt): bộ đệm theo url suốt phiên; dấu chọn dùng bản sao hình học (clearHilite dispose bản sao)
const demGlbPhanTu = new Map();
let boNapGlb = null;
function napGlbPhanTu(url) {
  let p = demGlbPhanTu.get(url);
  if (!p) {
    boNapGlb ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    p = boNapGlb.loadAsync(url);
    p.catch(() => { if (demGlbPhanTu.get(url) === p) demGlbPhanTu.delete(url); });
    demGlbPhanTu.set(url, p);
  }
  return p;
}
/**
 * Hình IFC thật của cống (GLB phần tử) nhìn xuyên: gốc GLB = tâm đáy hộp bao `bimGoc` [Đông, Bắc, cao độ IFC], trục glTF (x Đông, y lên,
 * z = −Bắc) trùng trục cảnh → chỉ tịnh tiến. Mọi mesh: vật liệu nhìn xuyên cam + viền (cạnh gãy ≥ 30°). → Group.
 */
function hinhCongXuyen(gltf, goc) {
  const o = new THREE.Group();
  o.name = '_cong';
  o.position.copy(diemCanh(goc[0], goc[1], goc[2]));
  const nguon = gltf.scene;
  nguon.updateMatrixWorld(true);
  nguon.traverse(m => {
    if (!m.isMesh) return;
    // KHÔNG gộp ma trận node vào hình: GLB nén lượng tử hoá đỉnh (int16 chuẩn hoá, node co giãn ×cạnh) — applyMatrix4 ghi lại vào
    // thuộc tính chuẩn hoá sẽ kẹp về [−1; 1]. Giữ ma trận ở mesh.
    const geo = m.geometry.clone();
    const mesh = new THREE.Mesh(geo, hiXuyenMat);
    mesh.applyMatrix4(m.matrixWorld);
    mesh.name = '_cong';
    mesh.renderOrder = 9;
    mesh.raycast = () => {};
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), hiXuyenVienMat);
    l.renderOrder = 10;
    l.raycast = () => {};
    mesh.add(l);
    o.add(mesh);
  });
  return o;
}
/** Bỏ các trụ tạm (`_tru`) của nhóm dấu chọn. */
function boTru(g) {
  for (const o of g.children.filter(c => c.name === '_tru')) { g.remove(o); o.traverse(x => x.geometry?.dispose()); }
}
/** Tài sản nối hai đầu tuyến: hộp vàng nhìn xuyên đúng kt / xoay (điểm), viền vành (kênh / hồ). Chi tiết của đầu nối nạp trễ. */
function themKetNoi(g, ds) {
  for (const m of ds) {
    if (m.b === 'mat-nuoc') {
      const z = Number.isFinite(m.v?.[2]) ? m.v[2] : caoDoGoc;
      for (const r of cacVanh(m)) {
        const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(r.map(([x, y]) => diemCanh(x, y, z))), hiNoiVienMat);
        l.name = '_noi'; l.renderOrder = 8; l.raycast = () => {};
        g.add(l);
      }
      continue;
    }
    khoTaiSan.chiTiet(m.k).then(ct => {
      if (hilite !== g || !Array.isArray(ct?.kt)) return;
      themHopNgam(g, m, ct, { vatLieu: hiNoiMat, vien: hiNoiVienMat, ten: '_noi', thuTu: 8 });
    }, () => {});
  }
}
/**
 * Tuyến (ống, cống, ống luồn): nhóm rỗng ngay (thay dấu cũ); chi tiết về → trụ theo trục + cọc độ sâu + hộp vàng các tài sản nối hai
 * đầu. Cống có GLB phần tử (`muc.bim` 'phan-tu/…', chi tiết `bimGoc`): trụ chỉ là hình tạm, GLB về thì thay bằng hình IFC thật.
 */
function dauChonTuyen(muc) {
  const g = new THREE.Group();
  datDauChon(g);
  khoTaiSan?.chiTiet(muc.k).then(ct => {
    if (hilite !== g || !ct) return;
    themTruNgam(g, ct);
    themCocNgam(g, muc, ct);
    themKetNoi(g, ketNoi(khoTaiSan, muc, ct));
    const goc = ct.bimGoc;
    if (typeof muc.bim !== 'string' || !muc.bim.startsWith('phan-tu/') || !Array.isArray(goc) || !goc.every(Number.isFinite)) return;
    napGlbPhanTu(`${base}/bim/${muc.bim}`).then(gltf => {
      if (hilite !== g) return; // đổi / bỏ chọn trước khi GLB về
      boTru(g);
      g.add(hinhCongXuyen(gltf, goc));
    }, () => {}); // GLB lỗi: giữ trụ tạm
  }, () => {});
}

// Nhãn độ sâu (một phần tử, kiểu nhãn nổi `.xm-nhan`): chiếu theo camera chỉ khi camera / cỡ khung đổi (đứng yên → không làm gì).
let nhanSauEl = null, nhanSauP = null;
const nhanSauKhoa = new Float64Array(34);
function datNhanSau(p, chu) {
  if (!chu) return;
  if (!nhanSauEl) {
    const lop = document.createElement('div');
    lop.className = 'xm-sau-lop';
    nhanSauEl = document.createElement('div');
    nhanSauEl.className = 'xm-nhan xm-nhan--sau is-an';
    nhanSauEl.style.setProperty('--mau', HILITE);
    const ten = document.createElement('span'); ten.className = 'xm-nhan__ten';
    const que = document.createElement('i'); que.className = 'xm-nhan__que';
    const cham = document.createElement('i'); cham.className = 'xm-nhan__cham';
    nhanSauEl.append(ten, que, cham);
    lop.append(nhanSauEl);
    host.append(lop);
  }
  nhanSauEl.querySelector('.xm-nhan__ten').textContent = chu;
  nhanSauP = p.clone();
  nhanSauKhoa[0] = NaN; // buộc chiếu lại ở khung kế
}
function boNhanSau() {
  if (!nhanSauP) return;
  nhanSauP = null;
  nhanSauEl.classList.add('is-an');
}
function capNhatNhanSau() {
  if (!nhanSauP || !stage) return;
  const cam = stage.camera, w = host.clientWidth, h = host.clientHeight;
  cam.updateMatrixWorld();
  const a = cam.matrixWorld.elements, b = cam.projectionMatrix.elements;
  let doi = nhanSauKhoa[32] !== w || nhanSauKhoa[33] !== h;
  for (let i = 0; i < 16 && !doi; i++) doi = nhanSauKhoa[i] !== a[i] || nhanSauKhoa[16 + i] !== b[i];
  if (!doi) return;
  for (let i = 0; i < 16; i++) { nhanSauKhoa[i] = a[i]; nhanSauKhoa[16 + i] = b[i]; }
  nhanSauKhoa[32] = w; nhanSauKhoa[33] = h;
  const p = _vNhan.copy(nhanSauP).project(cam);
  const hien = p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
  nhanSauEl.classList.toggle('is-an', !hien);
  if (hien) nhanSauEl.style.transform = `translate(${Math.round((p.x + 1) / 2 * w)}px, ${Math.round((1 - p.y) / 2 * h)}px)`;
}
/**
 * Lớp phủ mặt nước theo mọi vành của mục (`vanh` + `vanhPhu` — kênh nhiều phần rời) [[x, y]]; cao độ = chiTiet.caoDo (nạp trễ)
 * hoặc v[2] tới khi chi tiết về.
 */
function phuMatNuoc(muc) {
  const vanh = cacVanh(muc);
  const fill = new THREE.ShapeGeometry(vanh.map(r => new THREE.Shape(r.map(([x, y]) => new THREE.Vector2(x, y)))));
  fill.rotateX(-Math.PI / 2); // (x, y, 0) → (x, 0, −y): y hình = Bắc → z cảnh = −Bắc
  const f = new THREE.Mesh(fill, hiFillMat); f.renderOrder = 5;
  const g = new THREE.Group();
  const datCao = z => { g.position.y = (haKenh ? MUC_KENH : z - caoDoGoc) + 0.05; };
  datCao(Number.isFinite(muc.v?.[2]) ? muc.v[2] : caoDoGoc);
  g.add(f);
  for (const r of vanh) {
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(r.map(([x, y]) => new THREE.Vector3(x, 0, -y))), hiLineMat);
    l.renderOrder = 6;
    g.add(l);
  }
  datDauChon(g);
  khoTaiSan?.chiTiet(muc.k).then(ct => { if (hilite === g && Number.isFinite(ct?.caoDo)) datCao(ct.caoDo); }, () => {});
}
/**
 * Chọn mục tài sản `muc` (tai-san.js). `hit` = giao điểm của lần bấm (nếu có). Dấu chọn: công trình bấm trúng → phủ tam giác của
 * công trình; lô (k 'lo:<mã>') không có hit → phủ lô; mặt nước → phủ theo vành; điểm (đèn, cây, thiết bị) → vòng tròn; còn lại không
 * dấu. doiTuongChon { cls: 'tai-san', lop: 'tat-ca', khoa, xy }; bỏ chọn lô.
 */
function chonTaiSanMuc(muc, hit = null) {
  const f = hit ? featureOf(hit) : null;
  xem.picked = f ? { ...f, lop: 'tat-ca' } : { cls: 'tai-san', khoa: muc.k };
  const v = Array.isArray(muc.v) && Number.isFinite(muc.v[0]) && Number.isFinite(muc.v[1]) ? muc.v : null;
  const lo = muc.k.startsWith('lo:') ? lo3d?.tim(muc.k.slice(3)) : null;
  if (f?.cls === 'cong_trinh') hiliteMesh(hit.object, f.id, { matran: hit.object.matrixWorld, nang: 0, vatLieu: hiNgamMat });
  else if (lo) hiliteMesh(lo.mesh, lo.id);
  else if (muc.b === 'mat-nuoc' && cacVanh(muc).length) phuMatNuoc(muc);
  else if (laNgam(muc, null)) dauChonTuyen(muc); // tuyến: luôn ngầm
  else if (v && !muc.k.startsWith('lo:')) {
    vongTaiSan(muc.l === 'den' ? chanTru(v, caoDoGoc) : v, muc.k);
  }
  else clearHilite();
  const xy = xyCua(hit);
  cauNoi.set({ doiTuongChon: { cls: 'tai-san', lop: 'tat-ca', khoa: muc.k, ...(xy ? { xy } : {}) }, loChon: null });
}
// Đổi / bỏ đối tượng đang chọn khi khung BIM đang mở → đóng khung
let dtTruoc = null;
cauNoi.subscribe(() => {
  const t = cauNoi.get();
  if (t.doiTuongChon === dtTruoc) return;
  const truoc = dtTruoc;
  dtTruoc = t.doiTuongChon;
  if (t.bimMo && khoaCua(t.doiTuongChon) !== khoaCua(truoc)) cauNoi.set({ bimMo: null });
});
// Khung BIM mở → tạm dừng vòng vẽ cảnh (không tranh GPU); đóng bằng mọi đường (✕, Esc, đổi / bỏ chọn) → chạy lại.
// Đổi khung (xoay máy, kéo cỡ cửa sổ) không đóng khung BIM.
cauNoi.subscribe(() => {
  const {bimMo,moCaoDo} = cauNoi.get();
  stage?.tamDung(!!(bimMo || moCaoDo));
});
let chieuLL = null; // phép chiếu mét ↔ kinh / vĩ độ quanh gốc (tạo khi cần)
cauNoi.dangKyLenh({
  /**
   * Hồ sơ của tài sản k: { muc, chiTiet, lonLat, nguonTep, bim, ketNoi } | null (bản dựng cũ / không có khoá). `xy` = điểm bấm khi mục
   * không có v. `ketNoi` = tài sản nối hai đầu tuyến (tai-san.js ketNoi; điểm → []).
   */
  async chiTietTaiSan(k, xy) {
    const muc = khoTaiSan?.theoKhoa(k);
    if (!muc) return null;
    const chiTiet = await khoTaiSan.chiTiet(k).catch(() => null);
    const p = Array.isArray(muc.v) ? muc.v : xy;
    let lonLat = null;
    if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && meta?.goc) {
      chieuLL ??= makeEllipsoidProjection(meta.goc.lat, meta.goc.lon);
      lonLat = chieuLL.toLL(p[0], p[1]);
    }
    return { muc, chiTiet, lonLat, nguonTep: khoTaiSan.nguonTep(muc.b), bim: bimCua(muc, base, chiTiet), ketNoi: ketNoi(khoTaiSan, muc, chiTiet) };
  },
  danhMucTaiSan: () => khoTaiSan?.ds ?? null,
  /**
   * Chọn tài sản k NGAY (thẻ hiện tức thì) rồi bay: điểm → flyTo v; tuyến → flyTo điểm giữa g; không có toạ độ → chỉ chọn. Lô: bay
   * TRƯỚC rồi chọn (giữ như cũ) — dấu chọn lô tô qua lo3d.tim, ô lô của vùng đích có thể chỉ nạp khi camera tới gần. → true khi có mục.
   */
  async bayToiTaiSan(k) {
    const muc = khoTaiSan?.theoKhoa(k);
    if (!muc || !stage) return false;
    if (muc.k.startsWith('lo:')) {
      await cauNoi.lenh.bayToiLo(muc.k.slice(3));
      cauNoi.lenh.chonTaiSan(k);
      return true;
    }
    cauNoi.lenh.chonTaiSan(k);
    const p = diemBay(muc); // mặt nước: điểm trong vành lớn nhất (không phải tâm hộp bao chung)
    if (p) await stage.flyTo({ x: p[0], y: p[1], dist: 60, pitch: 55 });
    return true;
  },
  /**
   * "Xem dưới đất" (thẻ của đối tượng ngầm): sang chế độ Ngầm, bật lớp ngầm của bộ môn, bay chếch thấp tới đối tượng. Giữ lựa chọn
   * (doiTuongChon cls 'tai-san' lop 'tat-ca': phaiBoChon không bỏ). → true khi có mục.
   */
  async xemDuoiDat(k) {
    const muc = khoTaiSan?.theoKhoa(k);
    if (!muc || !stage) return false;
    cauNoi.lenh.datCheDoNhin('ngam');
    const lop = lopNgamCua(muc.b);
    if (lop) cauNoi.lenh.batLopNgam(lop, true);
    const p = diemBay(muc);
    if (p) await stage.flyTo({ x: p[0], y: p[1], dist: 40, pitch: 70 });
    return true;
  },
  chonTaiSan(k) {
    const muc = khoTaiSan?.theoKhoa(k);
    if (muc && stage) chonTaiSanMuc(muc);
  },
  moBim(k) { if (typeof k === 'string' && k !== '') cauNoi.set({ bimMo: { k } }); },
  dongBim() { cauNoi.set({ bimMo: null }); },
  toiCaoDo(x,z) {
    cauNoi.set({moCaoDo:false});
    if (Number.isFinite(x) && Number.isFinite(z)) stage?.flyTo({x,y:-z,dist:180,pitch:49});
  },
});
/** Bỏ chọn đối tượng hạ tầng (nếu đang chọn); lô đang chọn giữ nguyên. */
function boChonDoiTuong() {
  if (!cauNoi.get().doiTuongChon) return;
  xem.picked = null;
  clearHilite();
  cauNoi.set({ doiTuongChon: null });
}
/** Bấm vào vật của một lớp thêm: tô sáng, thẻ bên phải đọc thuộc tính từ máy chủ lớp. */
function chonLopThem({ lop, khoa, hang, diem }) {
  clearHilite();
  xem.picked = { cls: 'lop-them', row: hang };
  kho.toSang(lop, khoa);
  cauNoi.set({ loChon: null, doiTuongChon: { cls: 'lop-them', lop, khoa, row: hang, xy: [diem.x, -diem.z] } });
}
cauNoi.dangKyLenh({
  /** → { lop: tên lớp, mau, ten, dong: [[cột, giá trị], …] } | null */
  async xemLopThem(ma, khoa) {
    const l = lopThem.find(x => x.ma === ma), d = l && await kho.xem(ma, khoa);
    if (!d) return null;
    const { khoa: k, hinh, ...tt } = d, NHAN = { loai: 'Loại', ghiChu: 'Ghi chú', viTri: 'Vị trí', caoDo: 'Cao độ chân (m)' }; // lớp mô hình: tên cột do máy đặt; tên tệp, hướng, cỡ là việc của người quản lý
    return { lop: l.ten, mau: l.mau, ten: String(tt[l.cotTen] ?? k), dong: (l.moHinh ? Object.keys(NHAN).map(c => [c, tt[c]]) : Object.entries(tt)).filter(([c, v]) => c !== l.cotTen && v != null).map(([c, v]) => [l.moHinh ? NHAN[c] : c, typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : String(v)]) };
  },
});
function pick(clientX, clientY) {
  if (!taiSanXong) { napTaiSan().then(() => pick(clientX, clientY)); return; } // danh mục chưa về: chờ rồi mới chọn
  const ray = stage._ray(clientX, clientY);
  if (cauNoi.get().ngap) return dieuKhienNgap?.cham(ray.ray);
  // chế độ có lớp ngầm: tia xét lớp ngầm TRƯỚC mặt đất (mặt đất mờ không che ống)
  const cat = cauHinhCanh(cauNoi.get().cheDoNhin).catPhang; // Mặt cắt: phần đã cắt bỏ không bấm được
  const conLai = h => !(cat && matCat?.biCat(h.point));
  const n0 = ngam?.chamNgam(ray) ?? null, n = n0 && conLai(n0.hit) ? n0 : null;
  const all = xem.tiles['tat-ca'];
  const h1 = all ? ray.intersectObject(all.group, true).find(h => h.object.visible !== false && conLai(h)) : null; // Raycaster không xét visible: bỏ nhà đang ẩn
  const f1 = featureOf(h1);
  const lo = xem.tiles.lo;
  // màn Đất đai & Quy hoạch: chỉ bấm chọn được LÔ (nhà → lô của nó, công trình / cột đèn / cây / đường... → lô nằm dưới điểm bấm); hạ tầng, tài sản bỏ qua
  const chiLo = cauNoi.get().phanHe === 'dat-dai', hienNgam = cauHinhCanh(cauNoi.get().cheDoNhin).hienNgam;
  // lớp thêm thuộc nhóm Mạng ngầm: bấm được qua mặt đất như mạng của bản dựng; hai bên cùng trúng thì lấy cái gần
  const nt = hienNgam && !chiLo && lopThem.some(l => l.ngam) ? chonTai(kho, ray, l => l.ngam) : null;
  if (nt && (!n || nt.xa < n.hit.distance) && conLai({ point: nt.diem })) { chonLopThem(nt); return; }
  if (cat) { // Mặt cắt: chọn hạ tầng / bỏ qua nhà / đặt điểm mặt cắt (cả trên sân, cỏ của mô hình công trình); không chọn lô
    const h2 = lo ? ray.intersectObject(lo.group, true).find(conLai) : null;
    const nha = !!h1 && laNha(h1.object) && (!h2 || h1.distance <= h2.distance + 1);
    const viec = viecBamMatCat({ cls: f1?.cls ?? null, laNha: nha, ngam: !!n });
    if (viec === 'chon') { if (n) chonHaTang(n.hit, n.f, n.lop); else chonHaTang(h1, f1, 'tat-ca'); } else if (viec === 'diem') datDiemCat(ray, h1, h2);
    return;
  }
  if (n && !chiLo && hienNgam) { chonHaTang(n.hit, n.f, n.lop); return; }
  // thiết bị nổi (lớp thiet-bi trong tat-ca): mọi chế độ; cột đèn, cây, kênh / hồ, công trình lớn của lô có hồ sơ tài sản
  const diem = h1?.object.userData.tamGoc?.[h1.instanceId] ?? xyCua(h1);
  const them = !chiLo && lopThem.length ? chonTai(kho, ray, l => !l.ngam) : null;
  if (them && (!h1 || them.xa <= h1.distance + 0.5)) { chonLopThem(them); return; }
  const viec = viecChon({ f1, h1: h1 ? { vatLieu: h1.object.material?.name, diem } : null, kho: khoTaiSan, chiChonLo: chiLo });
  if (viec.kieu === 'ha-tang') { chonHaTang(h1, f1, 'tat-ca'); return; }
  // thiết bị quy hoạch (qh-thiet-bi) nạp ở mọi chế độ khi bật Quy hoạch: chọn được nếu không bị nhà / công trình che
  if (!chiLo && n && !f1 && (!h1 || n.hit.distance <= h1.distance + 1)) { chonHaTang(n.hit, n.f, n.lop); return; }
  if (viec.kieu === 'tai-san') { chonTaiSanMuc(viec.muc, h1); return; }
  if (viec.kieu === 'bo-qua') { boChon(); return; }
  if (chiLo) { // nhà có mã lô → lô đó (giữ phân hệ); còn lại: tia thẳng đứng từ điểm trúng xuống mặt lô, không trúng gì → tia gốc
    const ma = nhaThuocLo(f1);
    if (ma) { xem.picked = f1; cauNoi.lenh.chonLo(ma); cauNoi.set({ phanHe: 'dat-dai', doiTuongChon: null }); return; }
    const tiaXuong = h1 && lo ? new THREE.Raycaster(h1.point.clone().setY(h1.point.y + 1000), new THREE.Vector3(0, -1, 0)) : ray;
    const g2 = lo ? tiaXuong.intersectObject(lo.group, true).find(conLai) : null, g = featureOf(g2);
    if (g && g.cls === 'lo') {
      xem.picked = g;
      hiliteMesh(g2.object, g.id);
      cauNoi.set({ loChon: { ma: g.row.ma_lo, hang: g.row }, phanHe: 'dat-dai', doiTuongChon: null });
      return;
    }
    boChon();
    return;
  }
  if (f1 && f1.cls !== 'lo') {
    xem.picked = f1;
    const ma = f1.row?.ma_lo; // nhà có ma_lo; công trình chỉ có ma_cho_dat → bỏ chọn lô, giữ phân hệ
    if (ma != null && ma !== '') { cauNoi.lenh.chonLo(ma); cauNoi.set({ phanHe: 'dat-dai', doiTuongChon: null }); } else { clearHilite(); cauNoi.set({ loChon: null, doiTuongChon: null }); }
    return;
  }
  const h2 = lo ? ray.intersectObject(lo.group, true).find(conLai) : null;
  const f2 = featureOf(h2);
  if (f2 && (!h1 || h2.distance <= h1.distance + 1)) {
    xem.picked = f2;
    hiliteMesh(h2.object, f2.id);
    cauNoi.set({ loChon: { ma: f2.row.ma_lo, hang: f2.row }, phanHe: 'dat-dai', doiTuongChon: null });
    return;
  }
  boChon();
}
/** Mặt cắt: điểm mặt đất / mặt lô / mesh công trình không phải nhà gần nhất của tia (nhà đã loại ở trên; thiếu → mặt y = 0) → matCat.bam. */
function datDiemCat(ray, h1, h2) {
  const hit = [h1 && !laNha(h1.object) ? h1 : null, h2].filter(Boolean).sort((p, q) => p.distance - q.distance)[0];
  const p = hit?.point ?? ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  if (p) matCat.bam([p.x, p.z, p.y]);
}
function bindPicking() {
  const cv = stage.renderer.domElement;
  // down: điểm xuống của con trỏ chính; nhieuNgon: lần chạm này có thêm ngón (chụm) → không phải chạm (ngón đầu luôn isPrimary)
  let down = null, nhieuNgon = false;
  cv.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { nhieuNgon = true; return; }
    nhieuNgon = false;
    down = e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  cv.addEventListener('pointercancel', e => { if (e.isPrimary) down = null; });
  cv.addEventListener('pointerup', e => {
    if (!e.isPrimary) return;
    const d = down;
    down = null;
    if (cauNoi.get().trinhDien || nhieuNgon || !laCham(d, [e.clientX, e.clientY])) return;
    if (cauNoi.get().ngap) return pick(e.clientX,e.clientY);
    // khung bảng: chạm lên cảnh khi ngăn kéo trái đang mở → chỉ đóng ngăn, lần chạm này không chọn (ngăn phải không đóng khi chạm: chọn thẳng)
    if (dongMoiNgan({ cham: true })) return;
    // lớp nhãn không bắt chuột (cuộn / chụm / kéo tới canvas) → bấm nhãn kiểm ở đây, trước khi bắn tia
    const nh = nhanDuoiChuot(e.clientX, e.clientY);
    if (nh) { bamNhan(nhanDs.find(n => n.id === nh.id)).catch(() => {}); return; }
    pick(e.clientX, e.clientY);
  });
  let troCho = 0;
  cv.addEventListener('pointermove', e => { // rê: con trỏ tay + tô sáng nhãn (rẻ: duyệt vài chục hộp, tối đa một lần mỗi khung)
    if (!lopNhan || e.buttons || troCho) return;
    troCho = requestAnimationFrame(() => {
      troCho = 0;
      const nh = nhanDuoiChuot(e.clientX, e.clientY);
      lopNhan?.tro(nh?.id ?? null);
      cv.style.cursor = nh ? 'pointer' : '';
    });
  });
  cv.addEventListener('pointerleave', () => { lopNhan?.tro(null); cv.style.cursor = ''; });
}
function nhanDuoiChuot(clientX, clientY) {
  if (!lopNhan || !lopHieuLuc().nhan || !nhanHienCuoi.length) return null;
  const g = host.getBoundingClientRect();
  return nhanTaiDiem(nhanHienCuoi, clientX - g.left, clientY - g.top);
}
function boChon() {
  xem.picked = null;
  clearHilite();
  const t = cauNoi.get();
  if (t.loChon || t.doiTuongChon) cauNoi.set({ loChon: null, doiTuongChon: null });
}
// Esc: khung BIM đang mở → chỉ đóng khung (giữ đối tượng đang chọn); có ngăn kéo Dashboard đang mở → chỉ đóng ngăn; không thì bỏ chọn.
// Menu thả của thanh trên đã dùng phím (defaultPrevented: Esc đóng menu) → bỏ qua.
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || cauNoi.get().moCaoDo) return;
  if (cauNoi.get().ngap) { cauNoi.lenh.dongNgap(); return; }
  if (cauNoi.get().trinhDien) { cauNoi.lenh.trinhDien(false); return; }
  if (cauNoi.get().bimMo) cauNoi.lenh.dongBim(); else if (!dongMoiNgan()) boChon(); // BIM → ngăn kéo đang mở → bỏ chọn
});
xem.pick = pick;

// ---------------- vòng khung hình ----------------
let lineAcc = 0;
function tick(dt) {
  stage.camera.updateMatrixWorld();
  // SSE = sai số (m) × chiều cao (px) / (2 tan(fov/2) × distance).
  // Khớp pixel vật lý với CSS: cùng vùng tải chi tiết trên Retina và màn thường.
  // Lớp ngầm, ranh lô, bộ dữ liệu cũ giữ nguyên ngưỡng 1 px. Chế độ ẩn nhà (Ngầm): chi tiết công trình không hiện nên gần như không tải.
  const tatCa = xem.tiles['tat-ca'];
  if (tatCa) tatCa.errorTarget = xem.canhNhanh
    ? stage.renderer.getPixelRatio() * Math.max(1.4, Math.min(3.6, host.clientHeight / 360)) * (nhaTheoCheDo ? 1 : 8) : 1;
  kho.capNhat();
  capNhatTru(stage);
  capNhatBoVia(stage);
  capNhatVenKenh(stage, haKenh && cayTheoCheDo && ngam?.matDatMo === 1);
}
// ---------------- nhãn nổi ----------------
// Bản dựng cũ (≤ v40) không có nhan.json: 404 / hỏng → im lặng, trang chạy như trước. Mỗi khung chỉ so ma trận camera (32 số); đổi
// thì mới chiếu + chọn nhãn + ghi transform (camera đứng yên → không làm gì). Bề rộng hộp chữ đo một lần (canvas) khi nạp; các ô bị
// panel Dashboard che đo khi bố cục đổi (cỡ cửa sổ, phân hệ, panel mở / đóng), KHÔNG đo mỗi khung.
const _vNhan = new THREE.Vector3();
const chieuNhan = (x, y, z) => _vNhan.set(x, y, z).project(stage.camera);
let nhanChan = [], nhanChanKhoa = '', nhanHen = 0;
function doOChan() {
  nhanHen = 0;
  const dash = $('dashboard');
  const ds = [];
  const goc = host.getBoundingClientRect();
  const them = e => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    ds.push({ l: Math.round(r.left - goc.left), t: Math.round(r.top - goc.top), r: Math.round(r.right - goc.left), b: Math.round(r.bottom - goc.top) });
  };
  if (dash && !dash.hidden) for (const e of dash.querySelectorAll('.db-khung > *')) them(e);
  const khoa = JSON.stringify(ds);
  if (khoa === nhanChanKhoa) return;
  nhanChanKhoa = khoa; nhanChan = ds; nhanKhoa = null;
}
function henDoOChan() { if (!nhanHen) nhanHen = setTimeout(doOChan, 120); }
function capNhatNhan() {
  if (!lopNhan || !stage || !lopHieuLuc().nhan) return;
  const cam = stage.camera, w = host.clientWidth, h = host.clientHeight, cd = cauNoi.get().cheDoNhin;
  cam.updateMatrixWorld();
  const khoa = [cam.type, w, h, cd, ...cam.matrixWorld.elements, ...cam.projectionMatrix.elements].join();
  if (khoa === nhanKhoa) return;
  nhanKhoa = khoa;
  nhanHienCuoi = chonNhanHien(nhanDs, { chieu: chieuNhan, kichThuoc: { w, h }, viTriCamera: cam.position, cheDo: cd, chan: nhanChan });
  // Giữ khoảng thở cho công trình, chỉ giới hạn nhãn ở góc xa trên màn hẹp.
  const khung = cauNoi.get().khung;
  if ((khung === 'k1180' || khung === 'k1440') && cd === '3d' && cam.position.distanceTo(stage.controls.target) > 3200) {
    const kept = [];
    // Nới dần khoảng cách tối thiểu nếu các điểm dồn vào nhau trên màn nhỏ.
    for (const r of [Math.min(165, w * .12), 120, 90]) {
      kept.length = 0;
      for (const pin of nhanHienCuoi) {
        if (!kept.some(p => Math.hypot(p.sx - pin.sx, p.sy - pin.sy) < r)) kept.push(pin);
      }
      if (kept.length >= 5) { nhanHienCuoi = kept; break; }
    }
  }
  lopNhan.capNhat(nhanHienCuoi);
}
function doChuNhan() {
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `500 12px ${getComputedStyle(document.body).fontFamily}`;
    const w = ctx.measureText('Trạm biến áp').width;
    return w > 0 ? t => ctx.measureText(t).width : null;
  } catch { return null; }
}
// hien-trang-lo.json (v43+): mặt bằng các lô chưa xây, xem trên ảnh vệ tinh; bản cũ không có → im lặng
async function napHienTrangLo() {
  try {
    const j = await getJson(`${base}/hien-trang-lo.json`);
    if (j && typeof j === 'object' && !Array.isArray(j)) cauNoi.set({ hienTrangLo: j });
  } catch { /* bản dựng cũ */ }
}
async function napNhan() {
  let j;
  try { j = await getJson(`${base}/nhan.json`); } catch { return; }
  const ds = Array.isArray(j?.nhan) ? j.nhan.filter(n => n && typeof n.id === 'string' && typeof n.ten === 'string' && [n.x, n.y, n.z].every(Number.isFinite)) : [];
  if (!ds.length) return;
  const doChu = doChuNhan();
  nhanDs = ds.map(n => ({ ...n, rong: uocRongNhan(n, doChu) }));
  lopNhan = taoLopNhan({ host, nhan: nhanDs });
  // font Inter nạp xong mới đo đúng: đo lại bề rộng hộp chữ, buộc chọn lại nhãn ở khung kế
  document.fonts?.ready?.then(() => {
    const d2 = doChuNhan();
    if (!d2) return;
    for (const n of nhanDs) n.rong = uocRongNhan(n, d2);
    nhanKhoa = null;
  }).catch(() => {});
  window.addEventListener('resize', henDoOChan);
  cauNoi.subscribe(henDoOChan);
  new MutationObserver(henDoOChan).observe($('dashboard'), { childList: true, subtree: true });
  doOChan();
  apDungLop();
}
/**
 * Bấm nhãn. Công trình / lô: bay tới lô rồi chọn lô + sang Đất đai (như bấm lô trên cảnh). Mặt cắt (cảnh không chọn lô) và lớp lô hỏng
 * (`lopLo === false`, không có tâm lô): chỉ bay tới điểm nhãn. Trục / cổng: bay tới điểm nhãn.
 */
async function bamNhan(n) {
  if (!n) return;
  const t = cauNoi.get();
  const chiBay = t.cheDoNhin === 'mat-cat' || t.lopLo === false;
  if ((n.loai === 'cong-trinh' || n.loai === 'lo') && !chiBay) {
    await cauNoi.lenh.bayToiLo(n.ma); // lô chưa nạp xong: bayToi toast, vẫn chọn lô
    cauNoi.lenh.chonLo(n.ma);
    cauNoi.set({ phanHe: 'dat-dai', doiTuongChon: null }); // bảng thông tin lô hiện
  } else {
    await stage.flyTo({ x: n.x, y: -n.z, dist: 600, pitch: 45 });
  }
}
xem.nhan = { ds: () => lopNhan?.soHien() ?? 0, tat: () => !lopHieuLuc().nhan };

// tai-san/danh-muc.json (hồ sơ tài sản, 3,9 MB): tải sau khi cảnh đã hiện để không tranh với màn đầu; cần sớm hơn (mở màn Tài sản, bấm vào
// cảnh) thì tải ngay. Bản dựng cũ không có / hỏng → im lặng, taiSan giữ null, bấm cảnh như cũ.
let dangNapTaiSan = null, taiSanXong = false;
function napTaiSan() {
  // `de`: các đối tượng đã sửa trong kho lớp, đè lên hồ sơ của bản dựng
  return (dangNapTaiSan ??= Promise.all([getJson(`${base}/tai-san/danh-muc.json`), kho.nguon.thayDoi()]).then(([dm, de]) => {
    if (!dm || typeof dm !== 'object' || !Array.isArray(dm.taiSan)) return;
    const layChiTiet = async b => { const o = await getJson(`${base}/tai-san/chi-tiet-${encodeURIComponent(b)}.json`); for (const k of Object.keys(de)) if (Object.hasOwn(o, k)) o[k] = apChiTiet(o[k], de[k]); return o; };
    khoTaiSan = taoKhoTaiSan({ ...dm, taiSan: apDanhMuc(dm.taiSan, de) }, { layChiTiet });
    xem.taiSan = khoTaiSan;
    cauNoi.set({ taiSan: { soMuc: khoTaiSan.ds.length } });
  }).catch(() => {}).finally(() => { taiSanXong = true; }));
}
function henNapTaiSan() {
  if (!meta.taiSan) { taiSanXong = true; return; }
  const canNgay = () => { if (cauNoi.get().phanHe === 'tai-san') napTaiSan(); };
  cauNoi.subscribe(canNgay);
  canNgay();
  canhDaHien.then(() => (window.requestIdleCallback ?? (f => setTimeout(f, 600)))(napTaiSan, { timeout: 3000 }));
}

// Lớp lô bị bộ nhớ đệm từ chối (stats.refused > 0) mà chưa có lô nào nạp: cảnh báo một lần, nêu nguyên nhân (không toast)
let loTuChoiBao = false;
function canhBaoLoTuChoi() {
  const t = xem.tiles.lo;
  if (loTuChoiBao || !t || !lo3d || t.stats.refused <= 0 || lo3d.soLo() > 0) return;
  loTuChoiBao = true;
  console.warn(`lớp lô: ${t.stats.refused} ô bị bộ nhớ đệm LRU từ chối (đầy ${Math.round(t.lruCache.cachedBytes / 2 ** 20)} MB / ${Math.round(t.lruCache.maxBytesSize / 2 ** 20)} MB) — không có viền / chọn lô; nâng maxBytesSize hoặc giảm dung lượng tile`);
}

/** Có ít nhất một nhà vẽ được ngay ở khung này (đã hiện và shader đã biên dịch xong). */
function coNhaDeVe() {
  if (!pending.building) return false;
  let co = false;
  xem.tiles['tat-ca']?.group.traverseVisible(o => { if (!co && o.isMesh && o.layers.mask && laNha(o)) co = true; });
  return co;
}

function onFrame(dt) {
  xem.soKhung++;
  dieuKhienNgap?.chieu();
  if (stage) capNhatPho(stage, U.uNight.value);
  imagery?.update();
  canhBaoLoTuChoi();
  if (xem.firstBuildingFrame == null && coNhaDeVe()) {
    xem.firstBuildingFrame = performance.now();
    pending.building = false;
    afterFirstFrame();
  }
  capNhatNhan();
  capNhatNhanSau();
  lineAcc += dt;
  if (lineAcc > 0.5 && meta) {
    lineAcc = 0;
    const t = xem.tiles['tat-ca'];
    const loading = t && t.loadProgress < 1 ? ` · đang tải ${Math.round(t.loadProgress * 100)} %` : '';
    $('line').textContent = `Bản v${meta.rev} · dựng lúc ${fmtDate(meta.ngayDung)}${loading}`;
  }
}

async function load() {
  const p = readParams();
  xem.nen = p.nen;
  paintNen();
  if (!ID_RE.test(p.duAn) || p.duAn === 'k') { failLoad(new Error('sai mã dự án (?du-an=…)')); return; }
  xem.duAn = p.duAn;
  cauNoi.set({ coTrinhDien: p.duAn === DU_AN_MAC_DINH });
  const environment = moPhanChieu(phong).catch(() => null);
  try {
    kho = new KhoLop(await moNguon({ duAn: p.duAn }));
  } catch (e) {
    failLoad(e);
    return;
  }
  ({ meta, goc: base } = kho.nguon);
  xem.kho = kho;
  xem.tiles = kho.tiles;
  xem.rev = meta.rev;
  nhanLopThem();
  xem.canhNhanh = kho.nguon.toiUu;
  kho.nguon.goi.nap('cong-trinh');

  openMask();
  stage = new Stage(host, { onFrame, environment: await environment });
  // Mô hình tĩnh: không vẽ lại bản đồ bóng 4096² mỗi khung khi camera đứng yên.
  stage.sun.shadow.autoUpdate = false;
  datVungCanh();
  ganMoiTruong(mats, stage.scene.environment); // nước phản chiếu trời (môi trường cảnh yếu để bóng rõ)
  stage.tick = tick;
  // Ảnh chờ còn che kín thì chưa vẽ: để dành CPU cho việc giải mã ô. Ảnh vệ tinh vẫn được gọi tải.
  stage.chuaCanVe = () => {
    if (xem.firstBuildingFrame != null || (coNhaDeVe() && stage.sanBong) || $('status').hidden) return false;
    imagery?.update();
    return true;
  };
  xem.stage = stage;
  if (meta.banDo?.caoDo) {
    chieuLL ??= makeEllipsoidProjection(meta.goc.lat,meta.goc.lon);
    cauNoi.set({caoDoUrl:`${base}/${meta.banDo.caoDo}`, caoDoLL:chieuLL.toLL, ngapUrl:meta.banDo.ngap ? `${base}/${meta.banDo.ngap}` : null});
  }
  kho.gan({ canh: stage.scene, camera: () => stage.camera, renderer: stage.renderer, truocKhiTai, bienDich: vat => stage.bienDichTruoc(vat) });
  imagery = createImagery(stage);
  imagery.onError = () => onNenError();
  xem.imagery = imagery;
  // Không ghi chiều sâu: nhìn từ vài km, bộ đệm chiều sâu chỉ phân biệt được khoảng 4 m nên viền lô sẽ xén nét các tuyến ngầm thành đứt đoạn.
  lotEdgeMat = new THREE.LineBasicMaterial({ color: EDGE_SODO, depthWrite: false });
  hiFillMat = new THREE.MeshBasicMaterial({ color: HILITE, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, side: THREE.DoubleSide });
  hiLineMat = new THREE.LineBasicMaterial({ color: HILITE, depthTest: false, depthWrite: false, transparent: true });
  hiNgamMat = new THREE.MeshBasicMaterial({ color: HILITE, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, side: THREE.DoubleSide });
  hiVongMat = new THREE.MeshBasicMaterial({ color: HILITE, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  hiXuyenMat = new THREE.MeshBasicMaterial({ color: HILITE, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  hiXuyenVienMat = new THREE.LineBasicMaterial({ color: '#ffc2a6', transparent: true, depthTest: false, depthWrite: false });
  hiNoiMat = new THREE.MeshBasicMaterial({ color: MAU_NOI, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
  hiNoiVienMat = new THREE.LineBasicMaterial({ color: MAU_NOI, transparent: true, depthTest: false, depthWrite: false });
  caoDoGoc = Number.isFinite(meta.caoDoGoc) ? meta.caoDoGoc : CAO_DO_GOC_CU;

  // khung: bán kính theo hộp vùng (thay bằng vùng xe chạy khi lớp duong-nuoc nạp), toàn cảnh theo hộp lô
  const bb = bboxOfVung(meta.vung, meta.goc);
  stage.setBounds(radiusOf([[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]]));
  const lb = meta.layers?.lo?.box;
  homePts = lb ? [[lb.min[0], -lb.max[2]], [lb.max[0], -lb.min[2]]] : [[bb[0], bb[1]], [bb[2], bb[3]]];
  home();
  // như trang sửa: mặt ngang trong nắng = đúng albedo — đo LÚC TRƯA (giờ mặc định 8:30 tối và ấm hơn trưa); gọi lại khi đổi bộ đèn
  stage.renderer.toneMapping = THREE.LinearToneMapping;
  xem.canPhoiSang = async () => {
    stage.setTime(timeAt(12));
    const result = calibrateExposure(stage);
    applyHour();
    xem.exposure = await result;
    return xem.exposure;
  };
  xem.canPhoiSang().catch(() => console.warn('Không đo được ánh sáng, dùng độ phơi sáng mặc định.'));

  groupMatrix = kho.maTran;
  xem.frame = groupMatrix.toArray();
  lo3d = taoLo3d({ scene: stage.scene });
  xem.lo3d = lo3d;
  cauNoi.dangKyLenh({
    chonLo(ma) {
      const t = lo3d.tim(ma);
      if (xem.picked?.cls === 'ha_tang' || xem.picked?.cls === 'tai-san') xem.picked = null; // lô thay đối tượng hạ tầng / tài sản (pick nhà → chonLo giữ picked của nhà)
      if (t) { hiliteMesh(t.mesh, t.id); cauNoi.set({ loChon: { ma, hang: t.hang }, doiTuongChon: null }); } else { clearHilite(); cauNoi.set({ loChon: { ma, hang: null }, doiTuongChon: null }); }
    },
    bayToiLo: ma => bayToi({ lo3d, stage, toast }, ma),
    toMauLo(bang) { mauYeuCau = bang && Object.keys(bang).length ? bang : null; apDungMau(); },
  });
  xem.tiles['tat-ca'] = makeTiles('tat-ca');
  const thieu = ['lo', 'mat-phang'].filter(l => !meta.layers?.[l]);
  if (thieu.length) degrade(thieu);
  ngam = taoNgam({
    stage, makeTiles, mats, cauNoi, tiles: xem.tiles, imagery, coLop: layerOk,
    datNha(hien) { if (nhaTheoCheDo !== hien) { nhaTheoCheDo = hien; apDungLop(); } },
    datCay(hien) { if (cayTheoCheDo !== hien) { cayTheoCheDo = hien; doiLopPho(); xem.tiles['tat-ca']?.forEachLoadedModel(sc => apDungCay(sc, hien)); } },
  });
  xem.ngam = ngam;
  matCat = taoMatCat({ stage, cauNoi, layMang: ma => getJson(`${base}/mang/${encodeURIComponent(ma)}.json`), caoDoGoc });
  xem.matCat = matCat;
  if (meta.haTang && typeof meta.haTang === 'object') cauNoi.set({ haTang: meta.haTang });
  setNen(xem.nen === 'so-do' && !layerOk('mat-phang') ? 've-tinh' : xem.nen);
  bindPicking();
  // Nền đất, trời, ảnh vệ tinh: biên dịch shader từ bây giờ, lúc trang còn đang chờ mạng
  stage.dangNap = () => (xem.tiles['tat-ca']?.loadProgress ?? 1) < 1;
  stage.bienDichTruoc(stage.scene);
  imagery.group.addEventListener('childadded', ({ child }) => stage.bienDichTruoc(child));
  // Nhường quyền điều khiển ngay khi người xem tương tác, kể cả khi tile chưa về.
  $('status-msg').textContent = 'Đang tải mô hình khu công nghiệp…';
  const cover = new AbortController();
  const reveal = () => {
    cover.abort();
    if (!xem.error) $('status').hidden = true;
  };
  for (const type of ['pointerdown', 'wheel', 'keydown']) {
    window.addEventListener(type, reveal, { signal: cover.signal, passive: true, capture: true });
  }
  setTimeout(reveal, 4500);
  xem.ready = true;
  napHienTrangLo();
  napNhan(); // không chờ: nhãn hiện khi nhan.json về
  henNapTaiSan();
  dashboardSanSang = true; // React dựng SAU stage + lệnh nạp tat-ca: không chặn khung hình đầu
  apDungCheDo();
  // Ở màn hình dọc, mức chi tiết xa nhất có thể chưa có nhà xưởng.
  // Liên kết đến một mực nước không phụ thuộc tín hiệu vẽ nhà đầu tiên.
  const z=new URLSearchParams(location.search).get('ngap');
  if (z && /^\d+(?:[.,]\d{1,2})?$/.test(z)) cauNoi.lenh.moNgap(Math.round(Number(z.replace(',','.'))*100));
}

load().catch(e => failLoad(e));
