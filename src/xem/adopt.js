// Gắn lại hiệu ứng của trang sửa lên mesh tile (spec 5.6): theo TÊN vật liệu glTF (bộ dựng giữ tên của materials.js), thay vật liệu
// PBR chuẩn bằng bản vá shader DÙNG CHUNG (một vật liệu mỗi tên cho mọi tile → không biên dịch lại chương trình mỗi tile):
// cửa sổ nhà + đèn đêm (aInfo), vạch đường (aRoad), sóng nước (uTime), bóng đèn đêm (aLamp), xe (không còn dùng). Thuần THREE, không DOM.
//
// GLTFLoader (three r186) đặt tên thuộc tính tùy biến glTF bằng chữ thường: `_AINFO` → `_ainfo`, `_AROAD` → `_aroad`; shader của
// materials.js đọc `aInfo`/`aRoad` nên đổi tên ở đây. EXT_mesh_gpu_instancing: GLTFLoader chỉ biến `_COLOR_0` thành instanceColor,
// còn bộ dựng ghi màu bản sao là `_COLOR` → thành thuộc tính bản sao thường của hình; chuyển nó thành instanceColor (như setColorAt
// của trang sửa). Cột đèn: thuộc tính aLamp (1 = bóng đèn) không xuất ra GLB — suy lại từ màu đỉnh (bóng #e8e2d0, cột #5d636b).
import * as THREE from 'three';
import { U, buildingMaterial, roadMaterial, waterMaterial, flatMaterial, lampMaterial, vehicleMaterial, patch } from '../scene/materials.js';
import { apTongMau } from '../scene/tong-mau.js';
import { opXuong } from '../scene/nha-xuong.js';
import { dangKyTan, dangKyThan, lamMemTan, locCayTrangTri } from '../scene/cay-that.js';
import { opDuong } from '../scene/duong-that.js';
import { opBeNuoc } from '../scene/nuoc-that.js';
import { phuMatDat } from '../scene/anh-duong.js';
import { LOP_CAY } from '../scene/khong-khi.js';

/** Tên vật liệu (bộ dựng tile) được thay bằng bản vá shader. 'xe' giữ lại cho tile cũ; trang xem không dùng từ khi bỏ xe chạy. */
export const ADOPTED = Object.freeze(['nha', 'duong', 'cau', 'nuoc', 'mang-xanh', 'den', 'xe', 'duong-noi-bo', 'duong-ht', 'ngam', 'ngam-qh']);
/** Mặt phẳng: nhận bóng, không đổ bóng (như composeStatic: đường, nước, nền, mảng xanh). */
const FLAT = new Set(['duong', 'nuoc', 'mang-xanh', 'nen', 'lo', 'duong-noi-bo', 'duong-ht']);
/** Không đổ bóng: mặt phẳng + hạ tầng quy hoạch (vẽ mờ: bóng đặc của vật mờ trông sai). */
const KHONG_BONG = new Set([...FLAT, 'ngam-qh', 'san-xa', 'grass', 'khop_lo_co', 'khop_lo_duong_noi_bo',
  'khop_lo_san_be_tong', 'concrete_road', 'asphalt', 'them-mat']);
/** Độ đục của hạ tầng quy hoạch (lớp qh-*). */
export const NGAM_QH_MO = 0.35;
const RENAME = { _ainfo: 'aInfo', _aroad: 'aRoad' };
// bóng đèn #e8e2d0 ≈ 0,81 (đỏ, tuyến tính); cột/cần #5d636b ≈ 0,11
const LAMP_BULB_R = 0.45;

/** Một vật liệu cho mỗi tên trong ADOPTED (gọi một lần cho cả trang). */
export function makeMats() {
  const cau = roadMaterial();
  cau.name = 'cau';
  cau.side = THREE.DoubleSide; // như composeStatic: hông/mặt dưới cầu
  // đường nội bộ lô (lớp mat-phang, y 0,03, nền Sơ đồ): trang sửa dùng MeshStandard thường có polygonOffset −2/−2
  // (src/saban/duong-noi-bo-mesh.js:46) để thắng mảng xanh (−1, y 0,012–0,024). glTF không mang polygonOffset → thiếu nó đường bị
  // mảng xanh vẽ đè (D3, task 14). Màu lấy từ vật liệu glTF lần đầu gặp (bộ dựng ghi đúng NOI_BO_COLOR); không import
  // duong-noi-bo-mesh.js để khỏi kéo landuse.js/shpjs vào gói trang xem.
  const noiBo = new THREE.MeshStandardMaterial({ color: '#606264', roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  noiBo.name = 'duong-noi-bo';
  noiBo.userData.colorFromTile = true;
  // lớp giao thông hiện trạng (server/tiles/layer-giao-thong.mjs): mặt phẳng, cùng polygonOffset như đường; vật liệu đường không còn tô màu theo trạng thái
  const duongHt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  duongHt.name = 'duong-ht';
  // hạ tầng (server/tiles/layer-ha-tang.mjs): màu đỉnh theo bộ môn, hai mặt như vật liệu bộ dựng. `ngam` (lớp ngam-*, thiet-bi) đục;
  // `ngam-qh` (lớp qh-*: đang làm + chưa làm) trong suốt, không ghi chiều sâu để thấy được tuyến đã làm phía sau.
  const ngam = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  ngam.name = 'ngam';
  const ngamQh = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: NGAM_QH_MO, depthWrite: false });
  ngamQh.name = 'ngam-qh';
  // Lớp lấy từ kho (server/kho/dung.mjs) không ghi pháp tuyến cho hình toàn mặt phẳng: tệp nhẹ hơn một nửa. flatShading tính lại đúng hướng từng mặt.
  const phang = m => { const p = m.clone(); p.flatShading = true; return p; };
  return {
    nha: buildingMaterial(), duong: roadMaterial(), cau, nuoc: waterMaterial(),
    'mang-xanh': flatMaterial('green'), den: lampMaterial(), xe: vehicleMaterial(), 'duong-noi-bo': noiBo, 'duong-ht': duongHt,
    ngam, 'ngam-qh': ngamQh, 'ngam-phang': phang(ngam), 'ngam-qh-phang': phang(ngamQh),
  };
}

/**
 * Mặt nạ cắt khu (uMask của đường/nước/mảng xanh) mở hoàn toàn: tile đã được cắt hình học theo areaRing lúc dựng, trang xem không
 * có areaRing. Không đặt thì sampler trống → mọi điểm bị discard.
 */
export function openMask() {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  U.uMask.value = t;
  U.uMaskRect.value.set(-1e7, -1e7, 2e7, 2e7);
  return t;
}

function lampAttribute(geometry) {
  const c = geometry.getAttribute('color');
  const a = new Float32Array(geometry.getAttribute('position').count);
  if (c) for (let i = 0; i < a.length; i++) a[i] = c.getX(i) > LAMP_BULB_R ? 1 : 0;
  return new THREE.BufferAttribute(a, 1);
}

/**
 * Một mesh tile (Mesh hoặc InstancedMesh của GLTFLoader). `mats`: { <tên vật liệu>: Material } dùng chung (makeMats(), có thể thêm
 * tên khác). Tên có trong `mats` → thay vật liệu; tên khác → giữ vật liệu glTF (alphaMode BLEND với alpha 1 vẽ như đặc, như glb.js
 * của trang sửa). Đổi `_ainfo/_aroad` → `aInfo/aRoad`, `_COLOR` bản sao → instanceColor, thêm aLamp cho đèn; bật bóng đổ.
 * `tongMau: true` (trang xem): cuối cùng chỉnh tông màu theo tên vật liệu (tong-mau.js, một lần mỗi vật liệu) — TRƯỚC khi ngam.js
 * nhớ giá trị gốc (main.js gọi adoptScene trước ngam.nhanTile), nên khôi phục khi rời Ngầm trả về đúng màu đã chỉnh.
 */
export function adoptMesh(mesh, mats, { tongMau = false, soCay = null } = {}) {
  const g = mesh.geometry;
  for (const [from, to] of Object.entries(RENAME)) {
    const a = g.getAttribute(from);
    if (a) { g.setAttribute(to, a); g.deleteAttribute(from); }
  }
  if (mesh.isInstancedMesh && !mesh.instanceColor) {
    const c = g.getAttribute('_COLOR');
    if (c?.isInstancedBufferAttribute) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(c.array, c.itemSize, c.normalized);
      g.deleteAttribute('_COLOR');
    }
  }
  const name = Array.isArray(mesh.material) ? null : mesh.material?.name ?? '';
  const phang = !g.getAttribute('normal') && name != null && Object.hasOwn(mats, `${name}-phang`) ? mats[`${name}-phang`] : null;
  const shared = phang ?? (name != null && Object.hasOwn(mats, name) ? mats[name] : null);
  if (shared) {
    if (shared.userData.colorFromTile && mesh.material !== shared) {
      // màu/màu đỉnh theo tile đầu tiên (mọi tile cùng một màu của bộ dựng); vật liệu glTF của tile để thư viện tự huỷ khi dỡ
      shared.color.copy(mesh.material.color);
      if (shared.vertexColors !== !!mesh.material.vertexColors) { shared.vertexColors = !!mesh.material.vertexColors; shared.needsUpdate = true; }
      shared.userData.colorFromTile = false;
    }
    if (name === 'den' && !g.getAttribute('aLamp')) g.setAttribute('aLamp', lampAttribute(g));
    mesh.material = shared;
  } else {
    for (const m of [].concat(mesh.material ?? [])) {
      if (m?.transparent && m.opacity >= 1) {
        m.transparent = false; m.depthWrite = true;
        if (m.map || m.alphaMap) m.alphaTest = Math.max(m.alphaTest || 0, 0.5);
        m.needsUpdate = true;
      }
    }
  }
  if (tongMau) {
    for (const m of [].concat(mesh.material ?? [])) apTongMau(m);
    opXuong(mesh);
    opDuong(mesh);
    phuMatDat(mesh.material);
    opBeNuoc(mesh, patch);
    if (name === 'tree_trunk' || name === 'tree_leaf' || name === 'tree_leaf_dark') locCayTrangTri(mesh);
    if (name === 'tree_leaf' || name === 'tree_leaf_dark') lamMemTan(mesh);
  }
  mesh.castShadow = !KHONG_BONG.has(name);
  mesh.receiveShadow = true;
  // cây: đánh dấu lớp LOP_CAY (giữ lớp 0); đổ bóng theo tầm nhìn — đăng ký vào sổ cây của Stage (`soCay`, khong-khi.js taoSoCay):
  // nhận trạng thái hiện hành, Stage đổi castShadow của mọi mesh đã đăng ký kể cả tile đang ẩn
  if (name === 'cay') {
    mesh.layers.enable(LOP_CAY);
    // Thân cây và tán dùng cùng tên vật liệu; chỉ tán có màu theo từng bản sao.
    if (soCay && tongMau && mesh.isInstancedMesh && mesh.instanceColor) {
      dangKyTan(mesh, soCay);
    } else if (soCay && tongMau && mesh.isInstancedMesh) {
      dangKyThan(mesh, soCay);
    } else soCay?.dangKy(mesh);
  }
}

/** Độ phản chiếu trời của mặt nước (envMapIntensity; môi trường cảnh chỉ 0,05 để bóng đổ thấy rõ — khong-khi.js NANG). */
export const NUOC_PHAN_CHIEU = 0.25; // 0,6 làm kênh bạc màu lam nhạt; 0,25: xanh lục–lam có ánh trời

/**
 * Gắn môi trường cảnh (`scene.environment`) làm envMap riêng của mặt nước: three 0.186 chỉ dùng material.envMapIntensity khi
 * material.envMap có giá trị — không thì lấy scene.environmentIntensity (0,05) cho mọi vật liệu. Gọi lại khi môi trường / giờ đổi
 * (`dem`: mức đêm 0–1).
 */
export function ganMoiTruong(mats, env, dem = 0) {
  const m = mats?.nuoc;
  if (!m) return;
  // ban đêm (U.uNight 0–1) phản chiếu giảm còn 15 % — như môi trường cảnh trước đây (0,55 → 0,08)
  m.envMapIntensity = NUOC_PHAN_CHIEU * (1 - 0.85 * Math.max(0, Math.min(1, dem || 0)));
  if (m.envMap === (env ?? null)) return;
  m.envMap = env ?? null;
  m.needsUpdate = true;
}

/** Tile dỡ: bỏ đăng ký mesh cây dưới `root` khỏi sổ cây (không giữ mesh đã huỷ). */
export function boDangKyCay(root, soCay) {
  if (soCay) root.traverse(o => { if (o.isMesh && o.layers.isEnabled(LOP_CAY)) soCay.boDangKy(o); });
}

/** adoptMesh cho mọi mesh dưới `root` (opts như adoptMesh). → số mesh đã đổi sang vật liệu dùng chung. */
export function adoptScene(root, mats, opts = {}) {
  let n = 0;
  root.traverse(o => {
    if (!o.isMesh || o.userData.netXa || o.material?.name === 'anh-xa') return; // mức nhìn xa (src/lop/net-xa.js) có vật liệu riêng
    adoptMesh(o, mats, opts);
    if (Object.values(mats).includes(o.material)) n++;
  });
  return n;
}
