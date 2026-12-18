import * as THREE from 'three';

// Hai mẫu tán của lớp cay-den v53. Một lõi nối xuống thân, hai vành cành
// lệch pha và một ngọn. Mỗi tán vẫn là một mesh, 300 tam giác thay vì 320.
export function tanGan(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox;
  const kep = g.attributes.position.count === 120; // tán hai tầng của GLB
  const obj = new THREE.BufferGeometry();
  const positions = [], normals = [], colors = [];
  const la = new THREE.IcosahedronGeometry(1, 0);
  const loi = new THREE.IcosahedronGeometry(1, 1);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), rot = new THREE.Euler();
  function cum(mau, x, y, z, rx, ry, rz, k) {
    const p = mau.attributes.position;
    rot.set(.37 * k, 2.4 * k, .75 * k);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyEuler(rot);
      // Các mặt chung đỉnh nhận cùng độ lệch, tránh lỗ trên cụm lá.
      const gon = Math.sin(11 * v.x + 6 * v.y + k) * Math.cos(8 * v.z - 3 * v.x);
      const r = 1 + .17 * gon;
      const X = x + v.x * r * rx, Y = y + v.y * r * ry, Z = z + v.z * r * rz;
      positions.push(X, Y, Z);
      n.set(v.x + .48 * X, v.y + .6 * Y + .32, v.z + .48 * Z).normalize();
      normals.push(n.x, n.y, n.z);
      // Cụm dưới tán và phía khuất trong lõi tối hơn, chồi trên ngả vàng.
      const sang = Math.max(.38, .86 + .3 * Y + .19 * v.y + .18 * gon + .1 * Math.sin(k));
      colors.push(sang * (1.08 + .22 * Y), sang, sang * (.94 - .18 * Y));
    }
  }
  cum(loi, 0, -.22, 0, .72, .8, .71, 0);
  for (let i = 0; i < 10; i++) {
    const tren = i >= 6;
    const a = i * (tren ? Math.PI / 2 : Math.PI / 3) + (tren ? .42 : 0);
    const d = (tren ? .4 : .59) + .09 * Math.sin(13 * a);
    const y = (tren ? .31 : -.27) + .15 * Math.sin(i * 2.7);
    const r = (tren ? .54 : .51) + .09 * Math.cos(i * 1.7);
    cum(la, d * Math.cos(a) + (kep && tren ? .22 : 0), y, d * Math.sin(a), r, r * 1.14, r, i + 1);
  }
  cum(la, kep ? .33 : -.09, kep ? .8 : .56, .09, .48, .54, .48, 11);
  la.dispose();
  loi.dispose();
  obj.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  obj.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  obj.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  obj.computeBoundingBox();
  const s = box.getSize(new THREE.Vector3()).divide(obj.boundingBox.getSize(new THREE.Vector3()));
  const c = box.getCenter(new THREE.Vector3());
  return obj.center().scale(s.x, s.y, s.z).translate(c.x, c.y, c.z);
}

// Dùng lại trường nhiễu thế giới của tong-mau.js. Chỉ lấy mẫu bổ sung khi
// lá đủ lớn trong hình. Không cần ảnh alpha, cắt fragment hay thêm lượt vẽ.
function sacLa(m) {
  if (!m?.userData?.tongMau || m.userData.sacLa) return;
  m.userData.sacLa = true;
  const truoc = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, renderer) => {
    truoc.call(m, sh, renderer);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        float laTint = fract(dot(instanceMatrix[3].xz, vec2(.3477, .7243)));
        vColor.rgb *= mix(vec3(.76,.83,.97), vec3(1.34,1.08,.77), laTint);
      #endif`);
    if (!sh.uniforms.uTmLoang) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 laV = vTmW * 7.5;
        vec3 laW = fwidth(laV);
        float laFade = 1. - smoothstep(.3,1.55,max(max(laW.x,laW.y),laW.z));
        if (laFade > .0) {
          // Hướng chiếu thứ hai vuông góc hướng thứ nhất để không kéo sọc dọc hông tán.
          vec2 laP = laV.xz + vec2(.77,-.57)*laV.y;
          vec2 laQ = vec2(dot(laV,vec3(.56,-.72,-.41)),dot(laV,vec3(.62,.72,-.32))) * 1.61;
          float laN = mix(tmNoise(laP),tmNoise(laQ),.47);
          float laTone = smoothstep(.27,.73,laN) - .5;
          diffuseColor.rgb *= 1. + laFade * laTone * vec3(.82,.67,.52);
        }
      }`);
  };
  m.customProgramCacheKey = () => key + '|tan-la';
  m.needsUpdate = true;
}

// Các ô khác nhau dùng cùng tán lượng tử. Chỉ tạo khi cần nhìn gần,
// không đổi thứ tự bản sao, màu gốc hay instanceMatrix của cây IFC.
const kho = new Map();
export function dangKyTan(mesh, soCay) {
  const g = mesh.geometry, m = mesh.material;
  sacLa(m);
  let mau, key;
  soCay.dangKy(mesh, gan => {
    if (gan && !mau) {
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      key = [g.attributes.position.count, min.x, min.y, min.z, max.x, max.y, max.z].join();
      mau = kho.get(key);
      if (!mau) kho.set(key, mau = { geo: tanGan(g), dung: 0 });
      mau.dung++;
    }
    mesh.geometry = gan ? mau.geo : g;
    if (m.vertexColors !== gan) { m.vertexColors = gan; m.needsUpdate = true; }
  }, () => {
    if (mau && --mau.dung === 0) { kho.delete(key); mau.geo.dispose(); }
  });
}

// Chỉ lọc cặp thân và tán của cây trang trí do bộ đóng gói đánh dấu.
// Tạo chỉ mục riêng, giữ nguyên các mảng vị trí và mã đối tượng nguồn.
export function locCayTrangTri(mesh) {
  const bo = mesh.userData.boCayTrenDuong;
  const g = mesh.geometry, ix = g.index;
  if (!Array.isArray(bo) || !bo.length || !ix || ix.count % 60 || g.userData.daLocCay) return;
  const skip = new Set(bo);
  const data = ix.array.filter((_, i) => !skip.has(Math.floor(i/60)));
  g.setIndex(new THREE.BufferAttribute(data, 1));
  g.userData.daLocCay = true;
}

// Tán cây sân xưởng gộp sẵn trong GLB. Các mặt có đỉnh trùng nhau nhưng
// pháp tuyến riêng. Làm mềm trong một tán, giữ nguyên chỉ mục và mã chọn.
export function lamMemTan(mesh) {
  const g = mesh.geometry, m = mesh.material;
  const p = g.attributes.position, n = g.attributes.normal;
  if (!p || !n || g.hasAttribute('color') || !m?.isMeshStandardMaterial) return;
  const id = new Uint32Array(p.count), tong = new Float32Array(p.count * 3);
  const idx = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // POSITION v53 là short chuẩn hoá. Ghép ba số 16 bit thành một khoá.
    const k = p.normalized ? (Math.round(x*32767)*65536 + Math.round(y*32767))*65536 + Math.round(z*32767) : x+','+y+','+z;
    let j = idx.get(k);
    if (j === undefined) { j = idx.size * 3; idx.set(k, j); }
    id[i] = j;
    tong[j] += n.getX(i); tong[j+1] += n.getY(i); tong[j+2] += n.getZ(i);
  }
  const normal = new THREE.Int8BufferAttribute(new Int8Array(p.count * 3), 3, true);
  const color = new THREE.Uint8BufferAttribute(new Uint8Array(p.count * 3), 3, true);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromArray(tong, id[i]).normalize();
    const l = .67 + .26 * v.y + .065 * Math.sin(id[i] * 2.3);
    color.setXYZ(i, Math.min(1, l * (1 + .17 * v.y)), l, l * (.92 - .14 * v.y));
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('normal', normal);
  g.setAttribute('color', color);
  if (!m.vertexColors) {
    m.color.multiplyScalar(1.48);
    m.vertexColors = true;
    m.flatShading = false;
    m.needsUpdate = true;
  }
  sacLa(m);
}
