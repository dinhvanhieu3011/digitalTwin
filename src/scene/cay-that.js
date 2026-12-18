import * as THREE from 'three';

// 144 tam giác khép kín cho các cụm lá, dành 56 tam giác cho thân phân nhánh.
// Mỗi đỉnh lấy giao điểm ngoài cùng của tia từ tâm với các chùm lá.
export function tanGan(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox;
  const kep = g.attributes.position.count === 120; // tán hai tầng của GLB
  const obj = new THREE.BufferGeometry();
  const positions = [], normals = [], colors = [], indices = [], ids = new Map();
  const sphere = new THREE.DodecahedronGeometry(1, 1);
  const p = sphere.attributes.position;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  // Cành mọc so le theo góc vàng. Tán hai tầng có đỉnh lệch về nhánh chính.
  const buds = Array.from({ length: 13 }, (_, i) => {
    const a = i*2.39996 + (kep ? .83 : .18);
    const y = .97 - i*.153, d = Math.sqrt(1-y*y);
    const c = new THREE.Vector3(d*Math.cos(a),y,d*Math.sin(a));
    c.multiplyScalar(.62+.075*Math.sin(i*5.1));
    const r = .43+.055*Math.cos(i*1.35);
    return { c, bias: r*r-c.lengthSq() };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = (Math.round(v.x*1e4)*32768 + Math.round(v.y*1e4))*32768 + Math.round(v.z*1e4);
    if (ids.has(key)) { indices.push(ids.get(key)); continue; }
    indices.push(ids.size);
    ids.set(key, ids.size);
    let bud, r = .63;
    for (const {c, bias} of buds) {
      const dot = c.dot(v), delta = dot*dot+bias;
      if (delta <= 0) continue;
      const t = dot+Math.sqrt(delta);
      if (t > r) { r = t; bud = c; }
    }
    const jitter = Math.sin(27*v.x+39*v.y-21*v.z);
    r += .05*jitter;
    const lift = Math.max(v.y, 0), tip = Math.max(0,r-.63);
    const width = r * (1 - (kep ? .29 : .12)*lift);
    positions.push(v.x*width + lift*(kep ? .32 : -.12), v.y*r, v.z*width + .12*lift);
    // Pháp tuyến hướng ra từ mỗi chùm. Ngọn sáng vàng hơn, gầm tán và
    // chỗ lõm giữa hai nhánh ngả về sắc lam.
    n.copy(v).multiplyScalar(r);
    if (bud) n.addScaledVector(bud,-.77);
    n.y += .085;
    n.normalize();
    normals.push(n.x, n.y, n.z);
    const light = Math.max(.4, .58 + .32*v.y + 1.13*tip + .08*jitter);
    colors.push(light*(1.22 + .17*v.y), light, light*(1.05 - .22*v.y));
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

// 64 KiB dùng chung giữa các vật liệu, chỉ sinh khi biên dịch tán gần.
// Vẽ lá nhọn hai đầu, nổi gân giữa, độ sáng thay đổi theo từng lá. Quấn
// cả lá vượt biên để không lộ đường ghép. Mipmap lọc đốm sáng khi lia máy.
let la;
function vanLa() {
  if (la) return la;
  const data = new Uint8Array(256*256);
  let seed = 27183;
  const rnd = () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
  for (let i=0; i<1520; i++) {
    const x = Math.floor(256*rnd()), y = Math.floor(256*rnd());
    const a = rnd()*Math.PI, c = Math.cos(a), s = Math.sin(a);
    const len = 3.5+3*rnd(), w = len*(.32+.28*rnd()), tone = 90+136*rnd();
    for (let v=-7; v<=7; v++) for (let u=-7; u<=7; u++) {
      const d = (u*c+v*s)/len, k = (v*c-u*s)/w;
      if (Math.abs(k)+d*d >= 1) continue;
      data[((y+v)&255)*256+((x+u)&255)] = Math.min(255,tone*(.95+.14*k+.20*(Math.abs(k)<.19)));
    }
  }
  la = new THREE.DataTexture(data,256,256,THREE.RedFormat);
  la.wrapS = la.wrapT = THREE.RepeatWrapping;
  la.magFilter = THREE.LinearFilter;
  la.minFilter = THREE.LinearMipmapLinearFilter;
  la.generateMipmaps = true;
  la.needsUpdate = true;
  return la;
}

function sacLa(m) {
  if (!m?.userData?.tongMau || m.userData.sacLa) return;
  m.userData.sacLa = true;
  const truoc = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, renderer) => {
    truoc.call(m, sh, renderer);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        float laTint = fract(dot(instanceMatrix[3].xz, vec2(.3477, .7243)));
        vColor.rgb *= mix(vec3(.66,.80,1.07), vec3(1.43,1.12,.75), laTint);
      #endif`);
    // Tán xa chỉ có màu bản sao, bỏ cả đoạn tính chi tiết lá khi dịch shader.
    if (!sh.uniforms.uTmLoang || !m.vertexColors) return;
    sh.uniforms.uVanLa = { value: vanLa() };
    sh.vertexShader = 'varying vec3 vLaN;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>',
      '#include <defaultnormal_vertex>\nvLaN = normalize(transformedNormal);');
    sh.fragmentShader = 'uniform sampler2D uVanLa; varying vec3 vLaN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 laW = fwidth(vTmW);
        float laPx = min(max(max(laW.x,laW.y),laW.z),length(vViewPosition)*.0013);
        if (laPx < .56) {
          vec2 laP = (vTmW.xz + vec2(.77,-.57)*vTmW.y)*2.04;
          float laN = tmNoise(laP) - .5;
          float laTone = laN * (1.-smoothstep(.12,.56,laPx));
          if (laPx < .22) {
            // Hai lớp nghiêng khác hướng tránh vân kéo dài trên mặt đứng.
            vec2 laQ = vec2(dot(vTmW,vec3(.65,-.72,-.41)), dot(vTmW,vec3(.42,-.18,.88)));
            float laLod = log2(max(1.,laPx*62.));
            float laChi = textureLod(uVanLa,laP*.127,laLod).r*.62
                        + textureLod(uVanLa,laQ*.41,laLod+.4).r*.38;
            float laGan = 1.-smoothstep(.06,.22,laPx);
            laTone += laGan * (laChi-.43)*1.48;
            // Chỉ làm thưa mép tán. Alpha-to-coverage giữ biên nhỏ ổn định
            // trên MSAA, không đổi thứ tự vẽ hay bật pha trộn trong suốt.
            float laGoc = abs(dot(normalize(vLaN),normalize(vViewPosition)));
            float laPhu = smoothstep(.29,.54,laChi+.18*laN+.69*laGoc);
            diffuseColor.a *= mix(1.,laPhu,laGan);
            ${renderer?.getContext?.().getContextAttributes()?.antialias ? '' : 'if (diffuseColor.a < .5) discard; diffuseColor.a = 1.;'}
          }
          diffuseColor.rgb *= max(vec3(.24),1. + laTone * vec3(1.15,.89,.65));
        }
      }`);
  };
  m.customProgramCacheKey = () => key + '|tan-la';
  m.needsUpdate = true;
}

// Các ô khác nhau dùng cùng tán lượng tử. Chỉ tạo khi cần nhìn gần,
// không đổi thứ tự bản sao, màu gốc hay instanceMatrix của cây IFC.
const kho = new Map();
function dangKyCay(mesh, soCay, laTan) {
  const g = mesh.geometry, m = mesh.material;
  if (laTan) sacLa(m);
  let mau, key;
  soCay.dangKy(mesh, gan => {
    if (gan && !mau) {
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      key = [laTan, g.attributes.position.count, min.x, min.y, min.z, max.x, max.y, max.z].join();
      mau = kho.get(key);
      if (!mau) kho.set(key, mau = { geo: laTan ? tanGan(g) : thanGan(g), dung: 0 });
      mau.dung++;
    }
    const geo = gan ? mau.geo : g;
    if (mesh.geometry !== geo) {
      mesh.geometry = geo;
      mesh.boundingBox = mesh.boundingSphere = null;
    }
    if (m.vertexColors !== gan) {
      m.vertexColors = gan;
      m.alphaToCoverage = laTan && gan;
      m.needsUpdate = true;
    }
  }, () => {
    if (mau && --mau.dung === 0) { kho.delete(key); mau.geo.dispose(); }
  });
}

export function dangKyTan(mesh, soCay) {
  dangKyCay(mesh, soCay, true);
}

export function dangKyThan(mesh, soCay) {
  dangKyCay(mesh, soCay, false);
}

// Đáy bám chân cũ, thu nhỏ thân dần về phía ngọn. Cành dưới mọc từ
// thân chính, vươn ra rồi hất lên trong tán. Không tách mesh theo cành.
export function thanGan(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox, c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const r = Math.min(size.x,size.z)*.5;
  const xyz=[], rgb=[], index=[];
  function canh(cacVong, n) {
    const tam = cacVong.map(([x,y,z])=>new THREE.Vector3(c.x+x*size.y,box.min.y+y*size.y,c.z+z*size.y));
    const axis = tam[2].clone().sub(tam[0]).normalize();
    const u = new THREE.Vector3(0,0,1).cross(axis).normalize(), v = axis.clone().cross(u);
    for (let i=0;i<3;i++) {
      const offset = xyz.length/3, banKinh = r*cacVong[i][3];
      for (let k=0;k<n;k++) {
        const a = k*2*Math.PI/n, b = 1.44 + .22*Math.cos(k*2.4) - i*.16;
        const p = tam[i].clone().addScaledVector(u,banKinh*Math.cos(a)).addScaledVector(v,banKinh*Math.sin(a));
        if (!i && cacVong[0][1]===0) p.y=box.min.y;
        xyz.push(p.x,p.y,p.z);
        rgb.push(b,b*1.04,b*1.14);
        if (i>0) {
          const a = offset+k, b = offset+(k+1)%n;
          index.push(a-n,b-n,a, a,b-n,b);
        }
      }
    }
  }
  canh([[0,0,0,.86],[.012,.48,-.004,.55],[-.02,1.28,.03,.23]],5);
  for (let j=0;j<3;j++) {
    const a=j*2.39996;
    canh([[.006,.47+.083*j,0,.39],[.2*Math.cos(a),.76+.07*j,.2*Math.sin(a),.27],
      [.43*Math.cos(a+.23),1.34+.07*j,.43*Math.sin(a+.23),.095]],3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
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
