// Mức nhìn xa của lớp ngầm (server/tiles/muc-xa.mjs): đoạn thẳng 1 px của glTF thành nét rộng cố định trên màn hình, thấy được từ toàn cảnh.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const TEN = 'ngam-xa';

/** Thay mọi đoạn thẳng 'ngam-xa' trong mô hình vừa nạp. Nét không bấm chọn được: lại gần mới chọn ống thật. */
export function thayNetXa(scene, { quyHoach = false } = {}) {
  const cu = [], v = new THREE.Vector3();
  scene.traverse(o => { if (o.isLineSegments && o.material?.name === TEN) cu.push(o); });
  for (const o of cu) {
    const p = o.geometry.getAttribute('position'), xyz = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).toArray(xyz, i * 3);
    const mat = new LineMaterial({ color: o.material.color, linewidth: quyHoach ? 1.5 : 2.5, transparent: true, opacity: quyHoach ? 0.6 : 1, depthWrite: false });
    mat.name = TEN;
    const net = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), mat);
    net.name = 'Tuyến ngầm (nhìn xa)';
    net.userData.netXa = true;
    net.raycast = () => {};
    net.position.copy(o.position); net.quaternion.copy(o.quaternion); net.scale.copy(o.scale);
    o.parent.add(net);
    o.parent.remove(o);
    net.updateMatrixWorld(true);
    o.geometry.dispose();
    o.material.dispose();
  }
  return cu.length;
}

export function boNetXa(scene) {
  scene.traverse(o => { if (o.userData.netXa) { o.geometry.dispose(); o.material.dispose(); } });
}
