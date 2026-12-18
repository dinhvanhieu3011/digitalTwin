import * as THREE from 'three';
import { patch } from './materials.js';

// Mét, chân trụ ở gốc. Xe đi theo +X, cần vươn theo −Z ra lòng đường.
// Đúc một lần cả trụ và hai cụm đèn, chỉ giữ các thuộc tính dùng khi vẽ.
function mauTru() {
  const pos = [], normal = [], color = [], led = [], index = [];
  const c = new THREE.Color();
  function them(g, mau, x, y, z, sang = false) {
    const start = pos.length / 3;
    g.translate(x, y, z);
    pos.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (const i of g.index.array) index.push(i + start);
    c.set(mau);
    for (let i = 0; i < g.attributes.position.count; i++) {
      color.push(c.r, c.g, c.b);
      led.push(sang ? 1 : 0);
    }
    g.dispose();
  }
  const hop = (x, y, z, w, h, d, mau) => them(new THREE.BoxGeometry(w, h, d), mau, x, y, z);
  const ong = (y, r, h, mau) => them(new THREE.CylinderGeometry(r, r, h, 10), mau, 0, y, 0);
  const kem = 0xa6b1b7, thep = 0x626e77, den = 0x232a30;

  // Bệ bê tông, bản mã neo, thân thép côn, cửa kiểm tra và đai phản quang.
  hop(0, .09, 0, .64, .18, .64, 0xb0afa6);
  hop(0, .205, 0, .46, .05, .46, thep);
  for (const x of [-.17, .17]) for (const z of [-.17, .17]) {
    them(new THREE.CylinderGeometry(.032, .032, .045, 6), kem, x, .252, z);
  }
  them(new THREE.CylinderGeometry(.09, .135, 6.2, 10), kem, 0, 3.33, 0);
  ong(.64, .156, .82, den);
  hop(-.155, .63, 0, .028, .41, .16, thep);
  for (const y of [.93, 1.22]) ong(y, .16, .105, 0xf2c148);
  ong(6.44, .106, .068, thep);
  // Cần cao 6,35 m có thanh chống chéo. Đáy bảng đèn cách nền hơn 4,9 m.
  ong(5.56, .112, .18, thep);
  ong(6.3, .118, .2, thep);
  them(new THREE.CylinderGeometry(.068, .092, 4.12, 10).rotateX(-Math.PI / 2), kem, 0, 6.35, -2.06);
  them(new THREE.CylinderGeometry(.04, .04, Math.hypot(.79, 1.6), 7).rotateX(-Math.atan2(1.6, .79)),
    thep, 0, 5.955, -.8);

  // Cùng hướng nhìn cho cả đèn trên cần và đèn lặp ngang tầm người lái.
  function cumDen(x, y, z, s) {
    hop(x, y, z, .23*s, 1.18*s, .39*s, den);
    hop(x-.11*s, y, z, .034*s, 1.29*s, .49*s, 0xd8d8cc);
    hop(x-.13*s, y, z, .02*s, 1.24*s, .44*s, 0x121820);
    // Chỉ minh hoạ cảnh báo vàng, không mô phỏng pha điều khiển của nút.
    const kinh = [0x531c1c, 0xfa9e17, 0x123932];
    for (let i = 0; i < 3; i++) {
      const cy = y + (1 - i) * .38*s;
      const muChe = new THREE.CylinderGeometry(.162*s, .167*s, .19*s, 9, 1, true, -.33, Math.PI+.66);
      them(muChe.rotateZ(Math.PI/2), den, x-.233*s, cy, z);
      const thauKinh = new THREE.SphereGeometry(.145*s, 12, 2, 0, 2*Math.PI, 0, Math.PI/2);
      them(thauKinh.scale(1, .24, 1).rotateZ(Math.PI/2), kinh[i], x-.143*s, cy, z, i === 1);
    }
  }
  hop(0, 6.22, -3.78, .15, .27, .17, thep);
  cumDen(0, 5.58, -3.78, 1);
  for (const y of [2.53, 3.17]) hop(-.14, y, 0, .19, .06, .08, thep);
  cumDen(-.28, 2.85, 0, .72);

  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('aLed', new THREE.Uint8BufferAttribute(led, 1));
  g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .55, metalness: .28, side: THREE.DoubleSide, // thấy cả mặt dưới mũ che
  });
  m.name = 'tin-hieu';
  patch(m, 'tru-tin-hieu', {
    vertDecl: 'attribute float aLed; varying float vLed;\n',
    vertMain: 'vLed = aLed;\n',
    fragDecl: 'varying float vLed;\n',
    fragEmissive: 'totalEmissiveRadiance += vec3(1., .34, .009) * (1.6 + .6 * uNight) * vLed;\n',
  });
  return { g, m, dung: 0 };
}

const kho = new WeakMap();
const daLap = new WeakSet();

/** Tile cũ thiếu toạ độ đã hiệu chỉnh vẫn dùng đủ các phần của mẫu gốc. */
export function lapTinHieu(scene, mats) {
  if (daLap.has(scene)) return;
  const viTri=scene.userData.truTinHieu;
  if (!Array.isArray(viTri) ||
      !viTri.every(v => Array.isArray(v) && v.length === 4 && v.every(Number.isFinite))) return;
  daLap.add(scene);
  if (!viTri.length) return; // không có vị trí an toàn trong ô
  let mau = kho.get(mats);
  if (!mau) kho.set(mats, mau = mauTru());
  const tru = new THREE.InstancedMesh(mau.g, mau.m, viTri.length);
  const mat = new THREE.Matrix4();
  viTri.forEach(([x, y, z, theta], i) => tru.setMatrixAt(i, mat.makeRotationY(theta).setPosition(x, y, z)));
  tru.name = 'Trụ tín hiệu';
  tru.castShadow = tru.receiveShadow = true;
  tru.raycast = () => {}; // đây là minh hoạ, không có mã tài sản IFC
  tru.computeBoundingSphere();
  scene.add(tru);
  mau.dung++;
  // main.js gọi dispose trên từng InstancedMesh khi dỡ tile.
  function bo() {
    tru.removeEventListener('dispose', bo);
    if (--mau.dung) return;
    kho.delete(mats);
    mau.g.dispose();
    mau.m.dispose();
  }
  tru.addEventListener('dispose', bo);
  return tru;
}
