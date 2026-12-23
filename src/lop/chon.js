// Bấm vào hình 3D để biết đó là đối tượng nào, và tô sáng một đối tượng theo khoá. Dùng cho lớp trong kho: mỗi ô mang sẵn khoá của từng đối tượng
// (danh mục lớp, `khoaO`: khoá = `dau` + giá trị cột `cot` của bảng ghi trong ô). Lớp mô hình 3D: mỗi tệp hình là một vật, khoá ở `userData.khoaVat` (kho-lop.js).
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { featureOf, featureTriangles, rowsOf } from '../xem/features.js';

const khoaCua = (l, hang) => (hang?.[l.khoaO.cot] ? l.khoaO.dau + hang[l.khoaO.cot] : null);

/** Khoá của vật chứa mesh `o` trong lớp mô hình | null. */
const khoaVat = o => { for (; o; o = o.parent) if (o.userData.khoaVat != null) return o.userData.khoaVat; return null; };
/** Đối tượng đầu tiên tia chạm vào, trong các lớp đang bật (và qua `loc`: mục danh mục → có xét không) → { lop: mã lớp, khoa, hang, diem: vị trí chạm, xa: khoảng cách } | null. */
export function chonTai(kho, tia, loc = () => true) {
  const theoTile = new Map((kho._danhMuc?.lop ?? []).filter(l => l.khoaO && loc(l)).flatMap(l => l.tile.map(t => [t.ma, l]))), nhom = [...theoTile].flatMap(([ten, l]) => (kho.tiles[ten]?.group.visible ? [[kho.tiles[ten].group, l]] : []));
  let gan = null;
  for (const [g, l] of nhom) for (const hit of tia.intersectObject(g, true)) {
    if (gan && hit.distance >= gan.xa) break;
    const f = l.moHinh ? null : featureOf(hit), khoa = l.moHinh ? khoaVat(hit.object) : f && khoaCua(l, f.row);
    if (khoa) { gan = { xa: hit.distance, lop: l.ma, khoa, hang: f?.row ?? null, diem: hit.point.clone() }; break; }
  }
  return gan;
}

/** Lớp phủ tô sáng một đối tượng; ô tải sau cũng được tô, vì đối tượng có thể nằm trong ô chưa tải. Có hình GeoJSON thì vẽ thêm nét viền, nhìn từ xa vẫn thấy chỗ của nó. */
export class ToSang {
  constructor(kho, mau = '#ffb300') {
    this.kho = kho;
    this.vatLieu = new THREE.MeshBasicMaterial({ color: mau, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.netVl = new LineMaterial({ color: mau, linewidth: 4, depthTest: false, depthWrite: false, transparent: true });
    this.chamVl = new THREE.PointsMaterial({ color: mau, size: 14, sizeAttenuation: false, depthTest: false, transparent: true });
    this.voVl = new THREE.MeshBasicMaterial({ color: mau, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); // mô hình: phủ màu nhạt, vẫn thấy chi tiết
    this.phu = [];
    this.chon = null;
  }
  /** `khoa` null: bỏ tô. `hinh`: GeoJSON của đối tượng, không bắt buộc. */
  dat(ma, khoa, hinh = null) {
    this._bo();
    this.chon = khoa == null ? null : { ma, khoa, l: this.kho._danhMuc.lop.find(l => l.ma === ma) };
    if (khoa != null && hinh && !this.chon.l?.moHinh) this._net(hinh); // mô hình đã có khung bao quanh
    if (!this.chon?.l?.khoaO) return;
    for (const t of this.chon.l.tile) this.kho.tiles[t.ma]?.forEachLoadedModel(scene => this.them(t.ma, scene));
  }
  /** Gọi khi một ô của lớp tile `ten` vừa tải. */
  them(ten, scene) {
    if (!this.chon?.l?.khoaO || !this.chon.l.tile.some(t => t.ma === ten)) return;
    if (this.chon.l.moHinh) { if (scene.userData.khoaVat === this.chon.khoa) this._vo(scene); return; }
    scene.traverse(o => {
      if (!o.isMesh || o.userData.toSang) return;
      const id = rowsOf(o)?.findIndex(h => khoaCua(this.chon.l, h) === this.chon.khoa) ?? -1;
      if (id < 0) return;
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(featureTriangles(o.geometry, id), 3)), m = new THREE.Mesh(g, this.vatLieu);
      m.userData.toSang = true; m.raycast = () => {}; m.renderOrder = 10;
      this._gan(o, m);
    });
  }
  /** Gắn lớp phủ vào hình của ô: sau khi duyệt xong cây, và tự tính chỗ đứng, vì nhóm của bộ nạp chỉ tính lại các vật bên trong khi cả nhóm dời đi. */
  _gan(cha, m) { this.phu.push(m); queueMicrotask(() => { if (this.phu.includes(m)) { cha.add(m); m.updateMatrixWorld(true); } }); }
  /** Tô một mô hình: lớp phủ nhạt theo đúng hình, và khung quanh vật để thấy được từ xa. */
  _vo(scene) {
    const ds = []; scene.traverse(o => { if (o.isMesh && !o.userData.toSang) ds.push(o); });
    scene.updateWorldMatrix(true, true);
    const hop = new THREE.Box3(), nguoc = scene.matrixWorld.clone().invert(), t = new THREE.Matrix4(), b = new THREE.Box3();
    for (const o of ds) {
      const m = new THREE.Mesh(o.geometry, this.voVl);
      Object.assign(m.userData, { toSang: true, hinhChung: true }); m.raycast = () => {}; m.renderOrder = 9;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      hop.union(b.copy(o.geometry.boundingBox).applyMatrix4(t.multiplyMatrices(nguoc, o.matrixWorld)));
      this._gan(o, m);
    }
    if (hop.isEmpty()) return;
    const canh = new THREE.EdgesGeometry(new THREE.BoxGeometry(...hop.getSize(new THREE.Vector3()).toArray())), k = new LineSegments2(new LineSegmentsGeometry().fromEdgesGeometry(canh), this.netVl);
    k.position.copy(hop.getCenter(new THREE.Vector3())); k.userData.toSang = true; k.raycast = () => {}; k.renderOrder = 11; k.frustumCulled = false; canh.dispose();
    this._gan(scene, k);
  }
  _net({ type, coordinates }) {
    const day = type === 'Point' ? [[coordinates]] : /^(MultiPoint|LineString)$/.test(type) ? [coordinates] : type === 'MultiPolygon' ? coordinates.flat() : coordinates, dinh = d => d.map(([a, b]) => this.kho.viTri(a, b, 0.5).toArray()), xyz = [];
    let m;
    if (type.endsWith('Point')) m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(day.flatMap(dinh).flat()), 3)), this.chamVl);
    else { for (const d of day.map(dinh)) for (let i = 0; i + 1 < d.length; i++) xyz.push(...d[i], ...d[i + 1]); m = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), this.netVl); }
    Object.assign(m, { raycast: () => {}, renderOrder: 11, frustumCulled: false });
    this.phu.push(m); this.kho.canh.add(m);
  }
  _bo() { for (const m of this.phu) { m.removeFromParent(); if (!m.userData.hinhChung) m.geometry.dispose(); } this.phu = []; }
}
