import * as THREE from 'three';

// Đế đảo cho đèn giữa hai chiều xe. Các mặt dùng chung một lần vẽ mỗi ô.
function daoTru(ds, mats) {
  const xyz=[], rgb=[];
  const top=new THREE.Color(0xaba99d), vang=new THREE.Color(0xf4b939), den=new THREE.Color(0x383c40);
  for (const [,,,x,y,z,yaw] of ds) {
    const a=Math.cos(yaw/1e4), b=Math.sin(yaw/1e4);
    const p=(u,h,v)=>[x/100+u*a+v*b,y/100+h,z/100+v*a-u*b];
    const tam=p(0,.22,0);
    for (let i=0;i<20;i++) {
      const mep=(j,k,h)=>{
        const t=Math.PI*j/10;
        return p(.77*k*Math.cos(t),h,3.2*k*Math.sin(t));
      };
      const A=mep(i,1,-.12), B=mep(i+1,1,-.12), C=mep(i,.93,.22), D=mep(i+1,.93,.22);
      xyz.push(...tam,...D,...C,...A,...C,...B,...B,...C,...D);
      for (let v=0;v<9;v++) (v<3 ? top : i%2 ? vang : den).toArray(rgb,rgb.length);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  mats.daoTru ??= new THREE.MeshStandardMaterial({name:'mat_dao_tru',vertexColors:true,roughness:.87});
  const dao=new THREE.Mesh(g,mats.daoTru);
  dao.receiveShadow=true;
  dao.userData.xemOwned=true;
  dao.raycast=()=>{};
  return dao;
}

export function canTru(mesh, mats) {
  const ds=mesh.userData.dichTru;
  if (!Array.isArray(ds) || ds.length!==mesh.count || mesh.userData.tamGoc) return;
  const m=new THREE.Matrix4();
  mesh.userData.tamGoc=ds.map(([dx,dy,dz],i)=>{
    mesh.getMatrixAt(i,m);
    const [x,y,z]=m.elements.slice(12);
    mesh.setMatrixAt(i,m.setPosition(x+dx/100,y+dy/100,z+dz/100));
    return [x,-z];
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.boundingBox=mesh.boundingSphere=null;
  const dao=ds.filter(d=>d.length===7);
  if (dao.length) mesh.parent.add(daoTru(dao,mats));
}

// GLB có thể đã lượng tử hoá và dời gốc về tâm hộp. Đo lại chân trụ
// và đầu cần theo lampGeometry, dùng bề ngang chụp đèn 30 cm làm thước.
function doTru(g) {
  const { position: p, aLamp } = g.attributes;
  if (!p || !aLamp) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  let trai = Infinity, phai = -Infinity, dau = Infinity, cuoi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    if (p.getY(i) === min.y) {
      trai = Math.min(trai, x);
      phai = Math.max(phai, x);
    }
    if (aLamp.getX(i)) {
      dau = Math.min(dau, x);
      cuoi = Math.max(cuoi, x);
    }
  }
  const tiLe = .30 / (max.z - min.z);
  const x = (trai + phai) / 2, z = (min.z + max.z) / 2;
  const cao = (max.y - min.y) * tiLe, dai = (cuoi - x) * tiLe - .31;
  if (!(cao > 3 && cao < 30 && dai > .4 && dai < 6)) return null;
  return { x, y: min.y, z, tiLe, cao, dai, kep: dau < x };
}

// Tâm tra cứu IFC và chân cột hiển thị không trùng nhau (cần một bên,
// phần móng chôn, dịch dọc lề). Vòng chọn dùng chân thật cả khi tìm
// trong danh mục, còn tọa độ của hồ sơ và khung BIM giữ nguyên.
export function chanTru(v, caoDoGoc) {
  let best=3**2, result=v;
  for (const [mesh,lo] of loTru) {
    const ds=mesh.userData.tamGoc;
    if (!ds) continue;
    for (let i=0;i<ds.length;i++) {
      const d=(ds[i][0]-v[0])**2+(ds[i][1]-v[1])**2;
      if (d>=best) continue;
      const kt=doTru(lo.goc);
      if (!kt) continue;
      const m=new THREE.Matrix4();
      mesh.getMatrixAt(i,m);
      const p=new THREE.Vector3(kt.x,kt.y,kt.z).applyMatrix4(m);
      result=[p.x,-p.z,caoDoGoc+p.y];
      best=d;
    }
  }
  return result;
}

// Uốn các tiết diện ống theo tiếp tuyến của một cung parabol.
function canCong(dai, nang) {
  const g = new THREE.CylinderGeometry(.038, .052, 1, 6, 4, true);
  const { position: p, normal: n } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5;
    const dx = dai * (.5 + t), dy = 2 * nang * (1 - t);
    const l = Math.hypot(dx, dy), c = dy / l, s = dx / l;
    const x = p.getX(i), nx = n.getX(i), ny = n.getY(i);
    p.setXY(i, dai * t * (.5 + .5*t) + c*x, -nang * (1-t)**2 - s*x);
    n.setXY(i, c*nx + s*ny, c*ny - s*nx);
  }
  return g;
}

// Chỉ một hình có chỉ mục, một vật liệu và một lượt vẽ cho cả lô.
function dungTru({ x, y, z, tiLe, cao, dai, kep }) {
  const viTri = [], phapTuyen = [], mau = [], sang = [], chiMuc = [];
  function them(g, hex, den = 0) {
    const c = new THREE.Color(hex), batDau = sang.length;
    const { position: p, normal: n } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      viTri.push(x + p.getX(i)/tiLe, y + p.getY(i)/tiLe, z + p.getZ(i)/tiLe);
      phapTuyen.push(n.getX(i), n.getY(i), n.getZ(i));
      mau.push(c.r, c.g, c.b);
      sang.push(den);
    }
    for (const i of g.index.array) chiMuc.push(batDau + i);
    g.dispose();
  }

  const thep = '#929fa8', toi = '#3f4a55';
  const nang = Math.min(.9, dai * .56), dinh = cao - .097 - nang;
  // Bệ bê tông, bản mã, bốn đai ốc và cổ chân trụ.
  them(new THREE.BoxGeometry(.52, .13, .52).translate(0, .065, 0), '#b7b5ad');
  them(new THREE.BoxGeometry(.41, .032, .41).translate(0, .146, 0), toi);
  for (const u of [-.16, .16]) for (const v of [-.16, .16]) {
    them(new THREE.CylinderGeometry(.027, .027, .038, 6).translate(u, .181, v), thep);
  }
  them(new THREE.CylinderGeometry(.12, .165, .21, 8, 1, true).translate(0, .267, 0), '#5a6771');
  them(new THREE.CylinderGeometry(.062, .122, dinh - .3, 10, 1, true).translate(0, (dinh + .3)/2, 0), thep);
  // Cửa đấu dây có gờ và khoá, nằm ở mặt bên trụ.
  them(new THREE.BoxGeometry(.133, .47, .045).translate(0, .91, .102), toi);
  them(new THREE.BoxGeometry(.115, .437, .012).translate(0, .91, .126), '#7a8894');
  them(new THREE.BoxGeometry(.032, .039, .012).translate(0, 1.08, .137), toi);
  them(new THREE.CylinderGeometry(.075, .078, .19, 8).translate(0, dinh - .015, 0), '#53616b');
  for (const goc of (kep ? [0, Math.PI] : [0])) {
    them(canCong(dai - .205, nang).translate(0, cao - .097, 0).rotateY(goc), thep);
    // Vỏ vát, kính tán quang hơi nhô ra dưới mép. Chỉ kính phát sáng khi bật đèn.
    const chup = (tren, duoi, h, rong, y) =>
      new THREE.CylinderGeometry(tren, duoi, h, 8, 1, false, Math.PI/8)
        .scale(.332, 1, rong).translate(dai, cao - y, 0).rotateY(goc);
    them(chup(.74, 1, .118, .162, .059), toi);
    them(chup(1.01, .84, .066, .169, .151), '#eee8d6', 1);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(chiMuc);
  g.setAttribute('position', new THREE.Float32BufferAttribute(viTri, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(phapTuyen, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(mau, 3));
  g.setAttribute('aLamp', new THREE.Uint8BufferAttribute(sang, 1));
  return g;
}

// v53 có ba mẫu dùng chung giữa các tile. Chỉ dựng lần đầu đi tới gần.
const loTru = new Map(), mauTru = new Map();
function layMau(g) {
  const kt = doTru(g);
  if (!kt) return null;
  const key = JSON.stringify(kt);
  if (!mauTru.has(key)) mauTru.set(key, { key, g: dungTru(kt), soLo: 0 });
  const mau = mauTru.get(key);
  mau.soLo++;
  return mau;
}

function doiHinh(mesh, g) {
  if (mesh.geometry === g) return false;
  mesh.geometry = g;
  mesh.boundingBox = mesh.boundingSphere = null;
  return true;
}

function boTru({ target: mesh }) {
  mesh.removeEventListener('dispose', boTru);
  const { goc, mau } = loTru.get(mesh);
  doiHinh(mesh, goc);
  loTru.delete(mesh);
  if (mau && --mau.soLo === 0) {
    mau.g.dispose();
    mauTru.delete(mau.key);
  }
}

export function dangKyTru(mesh) {
  if (!mesh.isInstancedMesh || !mesh.count || loTru.has(mesh)) return;
  loTru.set(mesh, { goc: mesh.geometry });
  mesh.addEventListener('dispose', boTru);
}

const cau = new THREE.Sphere();
let dangGan = false;
export function capNhatTru({ camera, controls, sun }) {
  const gan = camera.isPerspectiveCamera && camera.position.distanceToSquared(controls.target) < 750**2;
  if (!gan && !dangGan) return;
  dangGan = gan;
  for (const [mesh, lo] of loTru) {
    let can = false;
    if (gan) {
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      cau.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      // Hai ngưỡng tránh đổi qua lại khi kéo camera sát ranh.
      const tam = mesh.geometry === lo.goc ? 170 : 225;
      can = cau.center.distanceToSquared(camera.position) < (cau.radius + tam)**2;
    }
    if (can && lo.mau === undefined) lo.mau = layMau(lo.goc);
    if (doiHinh(mesh, can && lo.mau ? lo.mau.g : lo.goc) && mesh.castShadow) sun.shadow.needsUpdate = true;
  }
}
