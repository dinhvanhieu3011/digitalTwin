// Khung 3D của trang quản lý: một lớp trên nền mờ, dùng đúng bộ dùng lớp mà trang công khai dùng (src/lop/), nên thấy gì ở đây thì người xem thấy vậy.
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { moKhoLop } from '../lop/index.js';
import { GOC, taiCoPhien } from './goi.js';

const NEN = ['mat-phang', 'duong-nuoc'], MAU_NEN = '#1f3a4a', TOI = new THREE.Color(0.13, 0.2, 0.24);
const SU_KIEN = ['needs-render', 'needs-update', 'load-model', 'dispose-model', 'tile-visibility-change', 'load-error'];

export class Canh3D {
  /** `khiBam(khoá | null)`: người dùng bấm vào hình; `khiTai({ so, byte })`: tổng đã tải của lớp đang xem. */
  constructor(canvas, { khiBam, khiTai }) {
    Object.assign(this, { canvas, khiBam, khiTai, luot: 0, kho: null, khoNen: null, can: true, hienNen: true, bay: null });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.canh = new THREE.Scene();
    this.canh.background = new THREE.Color(MAU_NEN);
    const nang = new THREE.DirectionalLight('#fff6e8', 2.2);
    nang.position.set(-1, 2, 1.2);
    this.canh.add(nang, new THREE.HemisphereLight('#ffffff', '#7d8b92', 1.7));
    // Lớp ngầm: vẽ nền tối trước, xoá chiều sâu, rồi mới vẽ lớp. Ống nằm dưới mặt đất vẫn hiện đủ màu mà nền không phải trong suốt.
    this.xoaSau = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    Object.assign(this.xoaSau, { frustumCulled: false, renderOrder: -5, visible: false, onBeforeRender: r => r.clearDepth(), raycast: () => {} });
    this.canh.add(this.xoaSau);
    this.camera = new THREE.PerspectiveCamera(34, 2, 1, 40000);
    this.camera.position.set(0, 3000, 3000);
    this.dk = Object.assign(new MapControls(this.camera, canvas), { enableDamping: true, dampingFactor: 0.12, maxPolarAngle: 1.5, minDistance: 8, maxDistance: 80000, zoomToCursor: true });
    this.dk.addEventListener('change', () => { this.can = true; });
    this.dk.addEventListener('start', () => { this.bay = null; });
    let xuong = null;
    this.go = [[canvas, 'pointerdown', e => { xuong = [e.clientX, e.clientY, e.button]; }], [canvas, 'pointerup', e => { if (xuong?.[2] === 0 && Math.hypot(e.clientX - xuong[0], e.clientY - xuong[1]) < 5) this._bam(e); xuong = null; }]];
    for (const [o, t, f] of this.go) o.addEventListener(t, f);
    this.coGian = new ResizeObserver(() => { this.can = true; });
    this.coGian.observe(canvas);
    this.renderer.setAnimationLoop(() => this._khung());
  }

  /** Lớp `ma` của dự án, lấy từ địa chỉ `may` (GOC: bản nháp, GOC + '/dung': bản đang công bố). Đổi bản của cùng một lớp thì giữ nguyên góc nhìn, hình cũ ở lại tới khi có hình mới. */
  async hien({ duAn, ma, may = GOC, ngam = false }) {
    const luot = ++this.luot, cu = this.kho, dem = { so: 0, byte: 0 }, moiLop = !cu || this.dang?.ma !== ma || this.dang?.duAn !== duAn;
    const tai = async (u, o) => {
      const r = await taiCoPhien(u, o);
      if (/\/(lop|goi|v\d+)\//.test(u) && !u.endsWith('/lop.json') && luot === this.luot) { dem.so++; dem.byte += Number(r.headers.get('content-length')) || 0; this.khiTai({ ...dem }); }
      return r;
    };
    this.khiTai({ ...dem });
    const kho = await moKhoLop({ canh: this.canh, camera: () => this.camera, renderer: this.renderer, duAn, may, tai });
    if (luot !== this.luot) return null;
    const coLop = kho.danhSach().some(l => l.ma === ma);
    this.dang = { duAn, ma, may };
    this.kho = kho;
    await this._nen(duAn, kho, ngam);
    if (luot !== this.luot) return null;
    if (coLop) {
      kho.bat(ma, { quyHoach: true });
      for (const t of Object.values(kho.tiles)) { this._nghe(t); t.addEventListener('load-model', ({ scene }) => scene.traverse(o => { if (o.material?.name === 'ngam-qh') Object.assign(o.material, { transparent: true, opacity: 0.5, depthWrite: false }); })); }
      if (this.chon) kho.toSang(ma, this.chon.khoa, this.chon.hinh);
    }
    const boCu = () => { if (cu) { cu.huy(); this.can = true; } };
    if (moiLop) { boCu(); this.nhinXa(false); } else this._khiCoHinh(kho, boCu);
    this.can = true;
    return coLop;
  }
  /** Chờ mức hình đầu tiên của lớp mới rồi mới bỏ hình cũ, để đổi bản không bị chớp. */
  _khiCoHinh(kho, f) {
    const t0 = performance.now(), xem = () => { const ds = Object.values(kho.tiles); if (performance.now() - t0 > 4000 || ds.every(t => t.rootLoadingState < 0 || (t.rootLoadingState === 4 && t.loadProgress === 1)) || this.kho !== kho) f(); else setTimeout(xem, 60); };
    xem();
  }
  /** Lớp nền của dự án: đường, mặt nước, mảng xanh; đang xem lớp ngầm thì nền tối đi và luôn nằm dưới lớp. Dự án không có lớp nền: một mặt đất trơn. */
  async _nen(duAn, kho, ngam) {
    if (this.nenCua !== duAn) {
      this.nenCua = duAn;
      this.khoNen?.huy(); this.khoNen = null;
      if (this.dat) { this.canh.remove(this.dat); this.dat.geometry.dispose(); this.dat.material.dispose(); this.dat = null; }
      const n = await moKhoLop({ canh: this.canh, camera: () => this.camera, renderer: this.renderer, duAn, may: GOC, tai: taiCoPhien });
      if (this.nenCua !== duAn) return;
      this.khoNen = n;
      const co = n.danhSach().filter(l => NEN.includes(l.ma) && !n.nguon.trongKho(l.ma));
      for (const { ma } of co) n.bat(ma);
      for (const t of Object.values(n.tiles)) { this._nghe(t); t.addEventListener('load-model', ({ scene }) => this._toi1(scene)); }
      if (!co.length) this.canh.add(this.dat = this._matDat(n));
    }
    this.nenToi = this.xoaSau.visible = ngam;
    for (const t of Object.values(this.khoNen?.tiles ?? {})) t.forEachLoadedModel(s => this._toi1(s));
    if (this.dat) this._toi1(this.dat);
  }
  _toi1(vat) {
    vat.traverse(o => {
      if (!o.material) return;
      const m = o.material, goc = m.userData.mauGoc ??= m.color.clone();
      m.color.copy(goc); if (this.nenToi) m.color.multiply(TOI);
      if (m.transparent) { m.transparent = false; m.needsUpdate = true; }
      o.renderOrder = this.nenToi ? -10 : 0;
    });
  }
  _matDat(kho, n = 60) {
    const { tay, nam, dong, bac } = kho.nguon.meta.vung, { kx, ky } = kho._chieu, canh = 3 * Math.max((dong - tay) * kx, (bac - nam) * ky, 400), g = new THREE.PlaneGeometry(1, 1, n, n), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = kho.viTri((tay + dong) / 2 + p.getX(i) * canh / kx, (nam + bac) / 2 + p.getY(i) * canh / ky, -0.4); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#4f6b5c', roughness: 1 }));
  }
  _nghe(t) { for (const s of SU_KIEN) t.addEventListener(s, () => { this.can = true; }); }

  datNen(hien) { this.hienNen = hien; this.can = true; }
  /** Đối tượng đang chọn { khoa, hinh }: tô sáng, `null` thì bỏ. */
  datChon(vat) { this.chon = vat; if (this.dang) this.kho?.toSang(this.dang.ma, vat?.khoa, vat?.hinh); this.can = true; }

  // ---------------- góc nhìn ----------------
  _toi(tam, xa, nghieng, em) {
    const den = new THREE.Vector3(tam.x, tam.y + xa * Math.sin(nghieng), tam.z + xa * Math.cos(nghieng));
    this.dk.maxDistance = Math.max(8000, xa * 3);
    if (!em) { this.dk.target.copy(tam); this.camera.position.copy(den); this.bay = null; this.dk.update(); this.can = true; return; }
    this.bay = { t0: performance.now(), tam0: this.dk.target.clone(), vt0: this.camera.position.clone(), tam: tam.clone(), vt: den };
  }
  /** Cả lớp: khung bao của lớp nếu gọn, còn lớp trải khắp khu (mạng ngầm có vài đoạn vươn ra ngoài) thì lấy khung của dự án. */
  nhinXa(em = true) {
    if (!this.kho) return;
    const l = this.kho.danhSach().find(x => x.ma === this.dang.ma), v = this.kho.nguon.meta.vung, k = [v.tay, v.nam, v.dong, v.bac], h = l?.hop && this.kho.nguon.meta.kho?.phang && (l.hop[2] - l.hop[0]) > 0.4 * (k[2] - k[0]) ? k : l?.hop ?? k;
    const goc = [[0, 1], [0, 3], [2, 1], [2, 3]].map(([i, j]) => this.kho.viTri(h[i], h[j])), tam = this.kho.viTri((h[0] + h[2]) / 2, (h[1] + h[3]) / 2), P = 50 * Math.PI / 180;
    this._toi(tam, this._vuaKhung(goc, tam, P), P, em);
  }
  /** Khoảng cách gần nhất để mọi điểm nằm gọn trong khung hình. */
  _vuaKhung(diem, tam, P) {
    const cam = new THREE.PerspectiveCamera(34, this.canvas.clientWidth / this.canvas.clientHeight || 2, 1, 1e6), q = new THREE.Vector3();
    for (let xa = 120; ; xa *= 1.05) {
      cam.position.set(tam.x, tam.y + xa * Math.sin(P), tam.z + xa * Math.cos(P)); cam.lookAt(tam); cam.updateMatrixWorld();
      if (xa > 2e5 || diem.every(d => { q.copy(d).project(cam); return Math.abs(q.x) < 0.96 && Math.abs(q.y) < 0.9 && q.z < 1; })) return xa;
    }
  }
  /** Lại gần một điểm (kinh, vĩ độ, độ cao); `co`: cỡ của vật (m), để vừa khung. */
  nhinGan([lon, lat], cao = 0, co = 0) { if (this.kho) this._toi(this.kho.viTri(lon, lat, Math.max(0, cao) / 2), Math.min(4000, Math.max(70, co * 2.6)), 0.75, true); }
  /** Một đối tượng nằm giữa ô đông nhất, để "Lại gần" luôn thấy vật thật. `o`: [{ hop: [x0, y0, x1, y1] m, so }] → { ll, co: cỡ m } | null */
  async choDong(o) {
    const kho = this.kho, to = [...o].sort((a, b) => b.so - a.so)[0];
    if (!kho || !to) return null;
    const { doiTuong } = await kho.tim(this.dang.ma, { khung: [...kho._chieu.toLL(to.hop[0], to.hop[1]), ...kho._chieu.toLL(to.hop[2], to.hop[3])], toiDa: 40 });
    const g = doiTuong[doiTuong.length >> 1]?.hinh, c = g?.coordinates?.flat(4);
    if (!c) return null;
    const x = c.filter((_, i) => i % 2 === 0), y = c.filter((_, i) => i % 2 === 1), giua = v => (Math.min(...v) + Math.max(...v)) / 2, rong = v => Math.max(...v) - Math.min(...v);
    return { ll: [giua(x), giua(y)], co: Math.min(g.type.endsWith('Polygon') ? 1500 : 110, Math.max(26, 1.6 * Math.max(rong(x) * kho._chieu.kx, rong(y) * kho._chieu.ky))) }; // ống dài cả cây số: chỉ cần thấy một đoạn
  }

  _bam(e) {
    if (!this.kho) return;
    const r = this.canvas.getBoundingClientRect(), c = this.kho.chonTai((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    this.khiBam(c?.lop === this.dang.ma ? c.khoa : null);
  }
  _khung() {
    const { clientWidth: w, clientHeight: h } = this.canvas, pr = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    if (this.canvas.width !== Math.floor(w * pr) || this.canvas.height !== Math.floor(h * pr)) { this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.can = true; }
    if (this.bay) {
      const t = Math.min(1, (performance.now() - this.bay.t0) / 700), e = t * t * (3 - 2 * t);
      this.dk.target.lerpVectors(this.bay.tam0, this.bay.tam, e); this.camera.position.lerpVectors(this.bay.vt0, this.bay.vt, e);
      this.can = true;
      if (t === 1) this.bay = null;
    }
    this.dk.update();
    const xa = this.camera.position.distanceTo(this.dk.target);
    this.camera.near = Math.max(0.5, xa / 60); this.camera.far = Math.max(20000, xa * 12);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    for (const t of Object.values(this.khoNen?.tiles ?? {})) t.group.visible = this.hienNen;
    if (this.dat) this.dat.visible = this.hienNen;
    this.khoNen?.capNhat(); this.kho?.capNhat();
    if (!this.can) return;
    this.can = false;
    this.renderer.render(this.canh, this.camera);
  }
  huy() {
    this.luot++;
    this.renderer.setAnimationLoop(null);
    this.coGian.disconnect();
    for (const [o, t, f] of this.go) o.removeEventListener(t, f);
    this.dk.dispose(); this.kho?.huy(); this.khoNen?.huy();
    this.renderer.dispose();
  }
}
