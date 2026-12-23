// Bộ dùng lớp cho trang web: bật / tắt một lớp bằng một lời gọi. Việc tìm bản đang dùng, tải theo gói, đổi mức xa / gần, đặt đúng toạ độ
// và biên dịch shader trước đều nằm ở đây. Trang chính (src/xem/main.js) và trang mẫu (src/vi-du/lop.js) cùng dùng.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LRUCache, DEFAULT_LRU_CACHE } from '3d-tiles-renderer/core';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { GLTFExtensionsPlugin } from '3d-tiles-renderer/three/plugins';
import { makeEllipsoidProjection } from '../saban/proj.js';
import { enuToEcefMatrix, sceneFromGoc, heightOf, placeGroup } from '../xem/frame.js';
import { moNguon } from './nguon.js';
import { thayNetXa, boNetXa, chinhMatPhu } from './net-xa.js';
import { chonTai, ToSang } from './chon.js';

/**
 * Chuẩn 3D Tiles: `transform` nhân luôn sai số hình học của tile và mọi tile con với hệ số phóng lớn nhất. Bộ nạp 0.5.4 chưa làm, nên mô hình phóng to hay thu nhỏ khi đặt
 * sẽ đổi mức chi tiết sai lúc. Gắn vào bước đọc tile của bộ nạp.
 */
const heSo = new WeakMap();
export function nhanSaiSo(tile, cha) {
  const m = tile.transform, s = (heSo.get(cha) ?? 1) * (m ? Math.max(...[0, 4, 8].map(i => Math.hypot(m[i], m[i + 1], m[i + 2]))) : 1);
  heSo.set(tile, s);
  if (Math.abs(s - 1) > 1e-6) tile.geometricError *= s;
}

const TRAN_DEM_BYTE = 0.7 * 2 ** 30; // bộ nhớ đệm chung các lớp (ngoài `lo`)

export class KhoLop {
  /** `nguon`: moNguon(). */
  constructor(nguon) {
    this.nguon = nguon;
    this.ban = nguon.meta.rev;
    /** Lớp tile đang nạp: tên → TilesRenderer. */
    this.tiles = {};
    this.maTran = sceneFromGoc(nguon.meta.goc, heightOf(nguon.meta.caoDo));
    this._chieu = makeEllipsoidProjection(nguon.meta.goc.lat, nguon.meta.goc.lon);
    this._danhMuc = { lop: nguon.meta.kho?.them ?? [] }; // đủ dùng cho các lớp thêm; moKhoLop() nạp danh mục đầy đủ
  }

  /**
   * Gắn vào cảnh three.js. `camera`: camera hoặc hàm trả camera đang vẽ. `truocKhiTai(tên)`: chờ (Promise) trước khi tải một tệp.
   * `bienDich(vật)`: thay cách biên dịch shader mặc định.
   */
  gan({ canh, camera, renderer, truocKhiTai, bienDich }) {
    Object.assign(this, { canh, renderer, _camera: camera, _truocKhiTai: truocKhiTai });
    this._bienDich = bienDich ?? (vat => renderer.compileAsync(vat, this.camera, canh).catch(() => {}));
    return this;
  }
  get camera() { return typeof this._camera === 'function' ? this._camera() : this._camera; }

  // ---------------- cách dùng thường ngày ----------------
  /** Các lớp có trong bản đang dùng: [{ ma, ten, nhom, mau, soDoiTuong, tile, cot, hop }]. */
  danhSach({ nhom } = {}) { return (this._danhMuc?.lop ?? []).filter(l => !nhom || l.nhom === nhom); }
  /** Hiện lớp `ma` (mã trong danh mục, hoặc tên lớp tile). `quyHoach`: thêm phần đang làm và chưa làm. */
  bat(ma, { quyHoach = false } = {}) {
    for (const ten of this._tile(ma, quyHoach)) {
      if (this.tiles[ten]) continue;
      this.tiles[ten] = this.tao(ten);
      this.canh.add(this.tiles[ten].group);
    }
    return this;
  }
  tat(ma) {
    for (const ten of this._tile(ma, true)) this.go(ten);
    return this;
  }
  dangBat(ma) { return this._tile(ma, true).some(t => this.tiles[t]); }
  /** Gọi mỗi khung hình, trước khi vẽ. */
  capNhat() {
    const camera = this.camera;
    for (const t of Object.values(this.tiles)) {
      if (!t) continue;
      if (!t.hasCamera(camera)) { // đổi camera (phối cảnh ↔ trực giao): bộ nạp chỉ tính theo camera đang vẽ
        for (const c of [...t.cameras]) t.deleteCamera(c);
        t.setCamera(camera);
      }
      t.setResolutionFromRenderer(camera, this.renderer);
      t.update();
    }
  }
  /** Tra đối tượng, xem nguon.js. */
  tim(ma, dieuKien) { return this.nguon.tim(ma, dieuKien); }
  xem(ma, khoa) { return this.nguon.xem(ma, khoa); }
  /** Đối tượng tại điểm (x, y) trên màn hình, đơn vị −1…1 như three.js → { lop, khoa, hang, diem } | null. Chỉ các lớp trong kho; nhìn từ xa thì chưa có vật để chọn. */
  chonTai(x, y) { const tia = new THREE.Raycaster(); tia.setFromCamera(new THREE.Vector2(x, y), this.camera); return chonTai(this, tia); }
  /** Tô sáng một đối tượng; bỏ trống `khoa` để thôi. `hinh`: trường `hinh` của kho.xem(), có thì nhìn từ xa cũng thấy. */
  toSang(ma, khoa = null, hinh = null) { (this._toSang ??= new ToSang(this)).dat(ma, khoa, hinh); return this; }
  /** Kinh độ, vĩ độ (độ), độ cao so với mặt đất của cảnh (m) → vị trí trong cảnh. */
  viTri(lon, lat, cao = 0) {
    // dự án cỡ thành phố: mặt đất cong, đặt đúng theo ellipsoid; khu nhỏ: cảnh là mặt phẳng chung với các lớp nền
    if (this.nguon.meta.kho && !this.nguon.meta.kho.phang) return new THREE.Vector3().setFromMatrixPosition(enuToEcefMatrix(lon, lat, heightOf(this.nguon.meta.caoDo) + cao)).applyMatrix4(this.maTran);
    const [x, y] = this._chieu.toXY(lon, lat);
    return new THREE.Vector3(x, cao, -y);
  }
  /** Tâm và bán kính cả khu, để đặt camera ban đầu. */
  khu() {
    const v = this.nguon.meta.vung, a = this.viTri(v.tay, v.nam), b = this.viTri(v.dong, v.bac);
    return { tam: a.clone().add(b).multiplyScalar(0.5), banKinh: a.distanceTo(b) / 2 };
  }
  huy() { this._toSang?.dat(null, null); for (const ten of Object.keys(this.tiles)) this.go(ten); }

  // ---------------- dùng bên trong ----------------
  _tile(ma, quyHoach) {
    const l = this._danhMuc?.lop.find(x => x.ma === ma);
    if (l) return l.tile.filter(t => quyHoach || t.trangThai === 'da-lam').map(t => t.ma);
    if (this.nguon.meta.layers?.[ma]) return [ma];
    throw new Error(`không có lớp "${ma}"`);
  }
  go(ten) {
    const t = this.tiles[ten];
    if (t) { this.canh.remove(t.group); queueMicrotask(() => t.dispose()); } // không huỷ giữa sự kiện của bộ nạp
    delete this.tiles[ten];
  }
  /** Bộ nạp của một lớp tile, đã đặt đúng chỗ trong cảnh, chưa thêm vào cảnh. */
  tao(ten, { metadata = true } = {}) {
    const t = new TilesRenderer(this.nguon.diaChi(ten));
    // Một ô công trình có thể rộng hơn cả màn hình khi đến gần. Three.js
    // kiểm tra thêm từng mesh trong ô cho cả lượt vẽ màu và lượt vẽ bóng.
    t.autoDisableRendererCulling = false;
    t.registerPlugin({ name: 'LOP_TAI', fetchData: (url, opts) => this._tai(ten, url, opts) });
    t.registerPlugin({ name: 'NHAN_SAI_SO', preprocessNode: (tile, thuMuc, cha) => nhanSaiSo(tile, cha) });
    // autoDispose: false — không có DRACO/KTX2 (bản 0.5.4 gọi dispose() trên loader null khi gỡ plugin)
    t.registerPlugin(new GLTFExtensionsPlugin({ meshoptDecoder: MeshoptDecoder, metadata, rtc: false, autoDispose: false }));
    t.errorTarget = 1;
    // Lớp có mức nhìn xa, khi lại gần: chỉ tải các ô trong tầm nhìn. Mặc định bộ nạp lấy mọi ô con của ô gốc, tức là cả khu.
    if (this.nguon.trongKho(ten) || /^(ngam|qh)-/.test(ten)) t.loadSiblings = t.loadAncestors = false;
    // Bộ nhớ đệm LRU: mặc định MỘT cái dùng chung mọi lớp, trần 0,4 GB; v43 (17 công trình lấp lô) dùng ~445 MB → vượt, lớp `lo` (nạp cuối)
    // bị từ chối ("stats.refused") → mất viền + chọn lô, không báo lỗi. Nên: các lớp khác dùng bộ nhớ chung nâng lên 0,7 GB (đang dùng ~445 MB
    // của 0,7 GB); riêng `lo` (~0,3 MB) có bộ nhớ đệm RIÊNG nên không bao giờ bị lớp khác chiếm chỗ.
    if (ten === 'lo') {
      t.lruCache = new LRUCache();
      t.lruCache.unloadPriorityCallback = DEFAULT_LRU_CACHE.unloadPriorityCallback;
    } else t.lruCache.maxBytesSize = TRAN_DEM_BYTE;
    t.setCamera(this.camera);
    t.setResolutionFromRenderer(this.camera, this.renderer);
    placeGroup(t.group, this.maTran);
    t.group.name = `_3dtiles-${ten}`;
    t.addEventListener('load-model', ({ scene, tile }) => {
      if (tile?.extras?.khoa != null) scene.userData.khoaVat = tile.extras.khoa; // lớp mô hình: cả tệp hình là một vật, nhiều vật dùng chung tệp nên khoá nằm ở mục lục
      thayNetXa(scene, { quyHoach: ten.startsWith('qh-') });
      chinhMatPhu(scene, this.renderer);
      this._toSang?.them(ten, scene);
      queueMicrotask(() => this._bienDich(scene)); // sau khi trang gắn xong vật liệu của mình (cùng sự kiện này)
    });
    t.addEventListener('dispose-model', ({ scene }) => boNetXa(scene));
    return t;
  }
  /** Tệp mà bộ nạp của lớp tile `lop` hỏi: lấy từ gói nếu có, không thì tải rời. Lỗi HTTP ném Error không kèm đường dẫn. */
  async _tai(lop, url, opts) {
    const cuaKho = this.nguon.trongKho(lop), p = new URL(url, location.href).pathname, goc = new URL(`${cuaKho ? this.nguon.day : this.nguon.goc}/`, location.href).pathname;
    const ten = p.startsWith(goc) ? decodeURIComponent(p.slice(goc.length)) : null;
    await this._truocKhiTai?.(ten);
    const data = ten && await this.nguon.goi.lay(ten, opts?.signal, cuaKho ? lop : undefined);
    if (data) return new Response(data, ten.endsWith('.json') ? { headers: { 'Content-Type': 'application/json' } } : undefined);
    const r = await this.nguon.tai(url, { ...opts, credentials: 'omit' });
    if (!r.ok) throw new Error(`tile: máy chủ trả ${r.status}`);
    return r;
  }
}

/**
 * Cách dùng ngắn nhất:
 *   const kho = await moKhoLop({ canh, camera, renderer });
 *   kho.bat('cap-nuoc');
 *   … mỗi khung hình: kho.capNhat(); renderer.render(canh, camera);
 */
export async function moKhoLop({ canh, camera, renderer, ...nguon } = {}) {
  const kho = new KhoLop(await moNguon(nguon));
  kho._danhMuc = await kho.nguon.danhMuc();
  return kho.gan({ canh, camera, renderer });
}
