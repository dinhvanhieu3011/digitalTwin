// Đặt một mô hình vào chỗ trên khung 3D: kéo mũi tên (Đông, Bắc, lên xuống), xoay bằng vòng tròn, hoặc bấm một điểm trên mặt đất. Hình đang kéo là bản nạp riêng, dùng đúng phép đặt của
// máy chủ (server/kho/dat-mo-hinh.mjs), nên thả ở đâu thì lưu xong nằm đúng ở đó.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { maTranCanh } from '../../server/kho/dat-mo-hinh.mjs';

const D2R = Math.PI / 180, tron = (v, k) => Math.round(v * k) / k;
/** Cao độ trong cảnh của chân mô hình. `dat`: { kieuCao, soCao }, `matDat`: mặt đất tại chỗ đó, `caoDoGoc`: mốc 0 của cảnh theo cao độ quốc gia. */
export const caoChan = ({ kieuCao, soCao }, matDat, caoDoGoc) => (kieuCao === 'moc' ? soCao - caoDoGoc : matDat + (kieuCao === 'cach-dat' ? soCao : 0));

export class DatCho {
  /** `c`: Canh3D. `khiDoi(phần đổi của chỗ đặt)`: người dùng vừa kéo, xoay hoặc bấm; kèm `mat`: { cao, caoDo } của mặt đất ở chỗ mới. `hoiDat(ll)`: → Promise { cao, caoDo }. */
  constructor(c, { khoa, hop, url, tai, dat, khiDoi, hoiDat }) {
    Object.assign(this, { c, khoa, hop, khiDoi, hoiDat, dat, matDat: null, caoDoGoc: 0, lanHoi: 0 });
    this.neo = new THREE.Group(); // các tay cầm gắn vào đây: tâm đáy, xoay theo hướng
    this.bu = new THREE.Group();  // đang kéo ngang thì tay cầm giữ nguyên độ cao, còn hình lên xuống theo mặt đất: phần chênh nằm ở đây
    this.than = new THREE.Group(); this.than.matrixAutoUpdate = false;
    this.neo.add(this.bu.add(this.than)); c.canh.add(this.neo);
    this.keo = this._cong('translate', 0.85); this.xoay = this._cong('rotate', 1.25);
    Object.assign(this.xoay, { showX: false, showZ: false, showE: false });
    this.nghe = e => { this.tro = e; }; for (const s of ['pointerdown', 'pointermove']) c.canvas.addEventListener(s, this.nghe, true);
    this.xoay.addEventListener('dragging-changed', e => { this.tuDau = e.value ? { tro: this._huongTro(), huong: this.dat.huong } : null; });
    // hai bộ tay cầm chồng nhau ở đầu mũi tên: mũi tên được ưu tiên, kẻo một lần kéo vừa dời vừa xoay
    const uuTien = () => { if (this.xoay.dragging) return; this.xoay.enabled = !this.keo.axis; if (this.keo.axis) this.xoay.axis = null; };
    this.keo.addEventListener('axis-changed', uuTien); this.xoay.addEventListener('dragging-changed', uuTien);
    this.an = ({ scene }) => { if (this.daNap && scene.userData.khoaVat === khoa) scene.visible = false; }; // có hình để kéo rồi thì hình đang lưu ẩn đi
    this.theoKho();
    this.doi(dat);
    this._nap(url, tai).catch(() => {}); // không tải được hình thì vẫn đặt được bằng khung
  }
  /** Ẩn hình đang lưu của vật trong bản đang hiện; gọi lại khi trang nạp bản khác. */
  theoKho() { this.kho = this.c.kho; for (const t of Object.values(this.kho?.tiles ?? {})) t.addEventListener('load-model', this.an); this._anHet(); }
  _anHet() { for (const t of Object.values(this.kho?.tiles ?? {})) t.forEachLoadedModel(scene => this.an({ scene })); }
  _cong(kieu, co) {
    const k = new TransformControls(this.c.camera, this.c.canvas);
    k.setMode(kieu); k.setSpace('world'); k.setSize(co); k.attach(this.neo);
    k.addEventListener('dragging-changed', e => { this.dangKeo = e.value; this.c.dk.enabled = !e.value; if (!e.value) this._hoi(true); });
    k.addEventListener('change', () => { this.c.can = true; });
    k.addEventListener('objectChange', () => (kieu === 'rotate' ? this._daXoay() : this._daKeo()));
    this.c.canh.add(k.getHelper());
    return k;
  }
  /** Con trỏ đang ở trên một tay cầm: cú bấm này không phải để chọn vật khác. */
  get dangCam() { return !!(this.dangKeo || this.keo.axis || this.xoay.axis); }

  async _nap(url, tai) {
    const r = await tai(url); if (!r.ok) return;
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await r.arrayBuffer(), '');
    if (this.xong) return;
    scene.traverse(o => { if (o.isMesh) o.raycast = () => {}; });
    this.than.add(scene);
    const s = [0, 1, 2].map(i => this.hop[i + 3] - this.hop[i]), khung = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...s)), new THREE.LineBasicMaterial({ color: '#ffb300', depthTest: false, transparent: true, opacity: 0.9 }));
    khung.position.set(...[0, 1, 2].map(i => (this.hop[i] + this.hop[i + 3]) / 2)); khung.renderOrder = 8; khung.raycast = () => {};
    this.than.add(khung);
    this.daNap = true; this._anHet();
    this.c.can = true;
  }
  /** Đưa hình tới chỗ đặt `dat` { ll, huong, tiLe, lat, kieuCao, soCao } (người dùng gõ số, hoặc nơi khác đổi). */
  doi(dat) {
    const doiCho = !this.dat || dat.ll[0] !== this.llDaHoi?.[0] || dat.ll[1] !== this.llDaHoi?.[1];
    this.dat = dat;
    this.than.matrix.fromArray(maTranCanh(this.hop, { huong: 0, tiLe: dat.tiLe, lat: dat.lat })); this.than.matrixWorldNeedsUpdate = true;
    if (!this.dangKeo) { this.neo.rotation.set(0, -dat.huong * D2R, 0); this._dung(); }
    if (doiCho) this._hoi();
    this.c.can = true;
  }
  _dung() {
    const p = this.c.kho.viTri(...this.dat.ll, caoChan(this.dat, this.matDat ?? 0, this.caoDoGoc));
    if (this.dangKeo) this.bu.position.y = p.y - this.neo.position.y; else { this.neo.position.copy(p); this.bu.position.y = 0; }
  }
  /** Hỏi cao độ mặt đất ở chỗ mới: mỗi lúc một câu, kéo nhanh thì chỉ hỏi chỗ sau cùng. */
  _hoi(ngay = false) {
    if (this.dangHoi) { this.hoiNua = true; return; }
    if (!ngay && performance.now() - this.lanHoi < 60) { clearTimeout(this.hen); this.hen = setTimeout(() => this._hoi(true), 60); return; }
    const ll = this.dat.ll; this.dangHoi = true; this.lanHoi = performance.now();
    this.hoiDat(ll).then(r => { this.llDaHoi = ll; this.matDat = r.cao; this.caoDoGoc = r.caoDo - r.cao; if (!this.xong) this.khiDoi({ mat: r }); }, () => {}).then(() => {
      this.dangHoi = false; if (this.xong) return;
      if (!(this.dangKeo && this.keo.axis === 'Y')) this._dung();
      this.c.can = true;
      if (this.hoiNua) { this.hoiNua = false; this._hoi(); }
    });
  }
  /** Vị trí trong cảnh → [kinh, vĩ]. Mặt đất cong: dò ngược vài bước cho khớp phép đặt. */
  _ll(p) { const { _chieu: c } = this.c.kho; let x = p.x, y = -p.z; for (let i = 0; i < 4; i++) { const q = this.c.kho.viTri(...c.toLL(x, y), p.y); x += p.x - q.x; y -= p.z - q.z; } return c.toLL(x, y).map(v => tron(v, 1e8)); }
  _daKeo() {
    const p = this.neo.position, ra = {};
    if (this.keo.axis === 'Y') { // kéo lên xuống: đang nằm trên mặt đất thì chuyển thành cách mặt đất
      const chan = p.y - this.c.kho.viTri(...this.dat.ll, 0).y;
      Object.assign(ra, this.dat.kieuCao === 'moc' ? { soCao: tron(chan + this.caoDoGoc, 100) } : { kieuCao: 'cach-dat', soCao: tron(chan - (this.matDat ?? 0), 100) });
    } else { ra.ll = this._ll(p); }
    this.dat = { ...this.dat, ...ra };
    if (ra.ll) this._hoi();
    this.khiDoi(ra);
  }
  /** Hướng từ tâm mô hình tới chỗ con trỏ trên mặt phẳng chân (độ, theo la bàn) | null khi nhìn quá ngang. */
  _huongTro() { const p = this.c.tiaTu(this.tro).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.neo.position.y), new THREE.Vector3()); return p && Math.atan2(p.x - this.neo.position.x, this.neo.position.z - p.z) / D2R; }
  /** Xoay theo đúng góc con trỏ đi quanh tâm, từng độ một (giữ Shift: từng 15 độ). Bộ tay cầm tự tính thì kéo vài chục điểm đã quay một phần tư vòng. */
  _daXoay() {
    const t = this._huongTro(), d = this.tuDau;
    if (t === null || !d || d.tro === null) return;
    const buoc = this.tro.shiftKey ? 15 : 1, h = ((Math.round((d.huong + t - d.tro) / buoc) * buoc) % 360 + 360) % 360;
    this.neo.rotation.set(0, -h * D2R, 0);
    if (h !== this.dat.huong) { this.dat = { ...this.dat, huong: h }; this.khiDoi({ huong: h }); }
  }
  /** Bấm một điểm trên hình: chân mô hình tới đó. */
  bam(diem) { const ll = this._ll(diem); this.doi({ ...this.dat, ll }); this.khiDoi({ ll }); }
  /** Cỡ của vật (m), để đưa ống kính lại gần vừa khung. */
  get co() { return Math.max(this.hop[3] - this.hop[0], this.hop[4] - this.hop[1], this.hop[5] - this.hop[2]) * this.dat.tiLe; }
  /** Đang lưu: cất các tay cầm, hình đứng yên ở chỗ mới. */
  khoaLai() { for (const k of [this.keo, this.xoay]) { k.enabled = false; k.getHelper().visible = false; } this.c.dk.enabled = true; this.c.can = true; }
  huy() {
    this.xong = true; clearTimeout(this.hen);
    for (const s of ['pointerdown', 'pointermove']) this.c.canvas.removeEventListener(s, this.nghe, true);
    for (const k of [this.keo, this.xoay]) { k.detach(); this.c.canh.remove(k.getHelper()); k.dispose(); }
    this.c.canh.remove(this.neo);
    this.neo.traverse(o => { if (o.geometry) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } });
    for (const t of Object.values(this.kho?.tiles ?? {})) { t.removeEventListener('load-model', this.an); t.forEachLoadedModel(s => { if (s.userData.khoaVat === this.khoa) s.visible = true; }); }
    this.c.dk.enabled = true; this.c.can = true;
  }
}
