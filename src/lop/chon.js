// Bấm vào hình 3D để biết đó là đối tượng nào, và tô sáng một đối tượng theo khoá. Dùng cho lớp trong kho: mỗi ô mang sẵn khoá của từng đối tượng
// (danh mục lớp, `khoaO`: khoá = `dau` + giá trị cột `cot` của bảng ghi trong ô).
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { featureOf, featureTriangles, rowsOf } from '../xem/features.js';

const khoaCua = (l, hang) => (hang?.[l.khoaO.cot] ? l.khoaO.dau + hang[l.khoaO.cot] : null);

/** Đối tượng đầu tiên tia chạm vào, trong các lớp đang bật → { lop: mã lớp, khoa, hang, diem: vị trí chạm, xa: khoảng cách } | null. */
export function chonTai(kho, tia) {
  const theoTile = new Map((kho._danhMuc?.lop ?? []).filter(l => l.khoaO).flatMap(l => l.tile.map(t => [t.ma, l]))), nhom = [...theoTile].flatMap(([ten, l]) => (kho.tiles[ten]?.group.visible ? [[kho.tiles[ten].group, l]] : []));
  let gan = null;
  for (const [g, l] of nhom) for (const hit of tia.intersectObject(g, true)) {
    if (gan && hit.distance >= gan.xa) break;
    const f = featureOf(hit), khoa = f && khoaCua(l, f.row);
    if (khoa) { gan = { xa: hit.distance, lop: l.ma, khoa, hang: f.row, diem: hit.point.clone() }; break; }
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
    this.phu = [];
    this.chon = null;
  }
  /** `khoa` null: bỏ tô. `hinh`: GeoJSON của đối tượng, không bắt buộc. */
  dat(ma, khoa, hinh = null) {
    this._bo();
    if (khoa != null && hinh) this._net(hinh);
    this.chon = khoa == null ? null : { ma, khoa, l: this.kho._danhMuc.lop.find(l => l.ma === ma) };
    if (!this.chon?.l?.khoaO) return;
    for (const t of this.chon.l.tile) this.kho.tiles[t.ma]?.forEachLoadedModel(scene => this.them(t.ma, scene));
  }
  /** Gọi khi một ô của lớp tile `ten` vừa tải. */
  them(ten, scene) {
    if (!this.chon?.l?.khoaO || !this.chon.l.tile.some(t => t.ma === ten)) return;
    scene.traverse(o => {
      if (!o.isMesh || o.userData.toSang) return;
      const id = rowsOf(o)?.findIndex(h => khoaCua(this.chon.l, h) === this.chon.khoa) ?? -1;
      if (id < 0) return;
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(featureTriangles(o.geometry, id), 3)), m = new THREE.Mesh(g, this.vatLieu);
      m.userData.toSang = true; m.raycast = () => {}; m.renderOrder = 10;
      queueMicrotask(() => { if (o.parent && this.phu.includes(m)) o.add(m); }); // không thêm vào cây đang duyệt
      this.phu.push(m);
    });
  }
  _net({ type, coordinates }) {
    const day = type === 'Point' ? [[coordinates]] : /^(MultiPoint|LineString)$/.test(type) ? [coordinates] : type === 'MultiPolygon' ? coordinates.flat() : coordinates, dinh = d => d.map(([a, b]) => this.kho.viTri(a, b, 0.5).toArray()), xyz = [];
    let m;
    if (type.endsWith('Point')) m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(day.flatMap(dinh).flat()), 3)), this.chamVl);
    else { for (const d of day.map(dinh)) for (let i = 0; i + 1 < d.length; i++) xyz.push(...d[i], ...d[i + 1]); m = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), this.netVl); }
    Object.assign(m, { raycast: () => {}, renderOrder: 11, frustumCulled: false });
    this.phu.push(m); this.kho.canh.add(m);
  }
  _bo() { for (const m of this.phu) { m.removeFromParent(); m.geometry.dispose(); } this.phu = []; }
}
