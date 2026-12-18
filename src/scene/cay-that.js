import * as THREE from 'three';

// Một vỏ kín có các chùm lá nhô ra. 92 đỉnh dùng chung, 180 tam giác,
// không còn các mặt chồng bên trong lõi ở lượt vẽ cảnh và lượt vẽ bóng.
export function tanGan(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox;
  const kep = g.attributes.position.count === 120; // tán hai tầng của GLB
  const obj = new THREE.BufferGeometry();
  const positions = [], normals = [], colors = [], indices = [], ids = new Map();
  const sphere = new THREE.IcosahedronGeometry(1, 2);
  const p = sphere.attributes.position;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  // Phân cành theo góc vàng. Mỗi dáng cây có nhánh chính lệch về một phía,
  // mỗi bản sao trong GLB đã có hướng xoay và tỉ lệ riêng.
  const buds = Array.from({ length: 15 }, (_, i) => {
    const a = i*2.39996 + (kep ? .38 : 0);
    const y = .96 - i*.124, d = Math.sqrt(1-y*y);
    return new THREE.Vector3(d*Math.cos(a),y,d*Math.sin(a));
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = (Math.round(v.x*1e4)*32768 + Math.round(v.y*1e4))*32768 + Math.round(v.z*1e4);
    if (ids.has(key)) { indices.push(ids.get(key)); continue; }
    indices.push(ids.size);
    ids.set(key, ids.size);
    let bud = buds[0];
    for (const b of buds) if (b.dot(v) > bud.dot(v)) bud = b;
    const tip = Math.exp(-6.5 * v.distanceToSquared(bud));
    const jitter = Math.sin(27*v.x+39*v.y-21*v.z);
    const r = .79 + .34*tip + .055*jitter;
    const lift = Math.max(v.y, 0);
    const width = r * (1 - (kep ? .26 : .11)*lift);
    positions.push(v.x*width + lift*(kep ? .37 : -.09), v.y*r, v.z*width + .09*lift);
    // Pháp tuyến hướng ra từ mỗi chùm. Ngọn sáng vàng hơn, gầm tán và
    // chỗ lõm giữa hai nhánh ngả về sắc lam.
    n.copy(v).addScaledVector(bud, -.66);
    n.y += .13;
    n.normalize();
    normals.push(n.x, n.y, n.z);
    const light = Math.max(.37, .72 + .33*v.y + .48*tip + .095*jitter);
    colors.push(light*(1.17 + .16*v.y), light, light*(.96 - .17*v.y));
  }
  sphere.dispose();
  obj.setIndex(indices);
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
    // Tán xa chỉ có màu bản sao, bỏ cả đoạn tính chi tiết lá khi dịch shader.
    if (!sh.uniforms.uTmLoang || !m.vertexColors) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 laW = fwidth(vTmW);
        float laPx = max(max(laW.x,laW.y),laW.z);
        if (laPx < .56) {
          // Hai hướng chiếu khác nhau cho cụm lá 40 cm và đốm nắng 12 cm.
          // Chi tiết nhỏ mờ trước khi bị nhấp nháy lúc lia máy.
          vec2 laP = (vTmW.xz + vec2(.77,-.57)*vTmW.y)*3.6;
          float laN = (tmNoise(laP) - .5)*.78;
          if (laPx < .18) {
            vec2 laQ = vec2(dot(vTmW,vec3(.56,-.72,-.41)), dot(vTmW,vec3(.62,.72,-.32)))*8.4;
            laN += (tmNoise(laQ)-.5) * (1.-smoothstep(.04,.18,laPx));
          }
          float laTone = (smoothstep(-.31,.31,laN)-.5) * (1.-smoothstep(.12,.56,laPx));
          diffuseColor.rgb *= 1. + laTone * vec3(.81,.72,.53);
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
