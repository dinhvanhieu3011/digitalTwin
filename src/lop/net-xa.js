// Mức nhìn xa của lớp ngầm (server/tiles/muc-xa.mjs): đoạn thẳng 1 px của glTF thành nét rộng cố định trên màn hình, thấy được từ toàn cảnh.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const TEN = 'ngam-xa';

/** Chấm tròn cỡ cố định trên màn hình, có viền sáng để nổi trên mọi nền. */
function vatLieuCham(mau, quyHoach) {
  const m = new THREE.PointsMaterial({ color: mau, size: 9 * Math.min(2, globalThis.devicePixelRatio || 1), sizeAttenuation: false, transparent: true, opacity: quyHoach ? 0.6 : 1, depthWrite: false });
  m.name = TEN;
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float xaTam = length(gl_PointCoord - 0.5) * 2.0;
    if (xaTam > 1.0) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.62, 0.78, xaTam));`); };
  return m;
}

/** Thay mọi đoạn thẳng và điểm 'ngam-xa' trong mô hình vừa nạp. Nét, chấm không bấm chọn được: lại gần mới chọn vật thật. */
export function thayNetXa(scene, { quyHoach = false } = {}) {
  const cu = [], v = new THREE.Vector3();
  scene.traverse(o => {
    if (o.material?.name !== TEN) return;
    if (o.isLineSegments) cu.push(o);
    else if (o.isPoints && !o.userData.netXa) {
      const cuVl = o.material;
      Object.assign(o, { material: vatLieuCham(cuVl.color, quyHoach), renderOrder: 3, raycast: () => {} });
      o.userData.netXa = true;
      cuVl.dispose();
    }
  });
  for (const o of cu) {
    const p = o.geometry.getAttribute('position'), xyz = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).toArray(xyz, i * 3);
    const mat = new LineMaterial({ color: o.material.color, linewidth: quyHoach ? 1.5 : 2.5, transparent: true, opacity: quyHoach ? 0.6 : 1, depthWrite: false });
    mat.name = TEN;
    const net = new LineSegments2(new LineSegmentsGeometry().setPositions(xyz), mat);
    net.name = 'Tuyến ngầm (nhìn xa)';
    net.userData.netXa = true;
    net.raycast = () => {};
    net.renderOrder = 2; // trên viền lô: từ xa hai thứ trùng chỗ, tuyến ngầm mới là thứ cần thấy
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

/** Ảnh nhìn từ trên (server/kho/xa.mjs) và lớp vùng phẳng ('them-mat'): nằm sát mặt đất nên đẩy lên trước khi so chiều sâu; ảnh thì lọc nghiêng cho rõ khi nhìn chéo. */
export function chinhMatPhu(scene, renderer) {
  scene.traverse(o => {
    if (o.material?.name === 'them-mat') { Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false }); o.renderOrder = 1; return; }
    if (o.material?.name !== 'anh-xa') return;
    Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    if (o.material.map && renderer?.capabilities) o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    o.raycast = () => {}; // bấm chọn thì lại gần, chọn vật thật
  });
}
