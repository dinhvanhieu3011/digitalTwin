import * as T from 'three';
import { MUC_KENH } from './ke-kenh.js';

// Các mẫu chung có trục X dọc kè, +Z hướng ra nước. Mỗi loại một
// InstancedMesh cho cả vùng nhìn gần, không nhân bản vật liệu theo ô.
function mau() {
  const pos=[], rgb=[], index=[], color=new T.Color();
  function them(g,mau,x,y,z) {
    const start=pos.length/3;
    g.translate(x,y,z);
    pos.push(...g.attributes.position.array);
    color.set(mau);
    for (let i=0;i<g.attributes.position.count;i++) color.toArray(rgb,rgb.length);
    for (const i of g.index.array) index.push(start+i);
    g.dispose();
  }
  function hop(x,y,z,w,h,d,c) {
    them(new T.BoxGeometry(w,h,d),c,x,y,z);
  }
  function xong() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }
  return {them,hop,xong};
}

function lanCan() {
  const {them,hop,xong}=mau();
  hop(-.487,.036,0,.056,.072,.185,0x535e61);
  hop(-.487,.54,0,.026,1.04,.073,0x566871);
  hop(-.487,.901,.04,.027,.139,.018,0xf5bb51);
  hop(0,.52,0,1,.047,.048,0x869499);
  them(new T.CylinderGeometry(.045,.045,1,6,1,true).rotateZ(Math.PI/2),0xb0bdc1,0,1.06,0);
  return xong();
}

// Ngoài 135 m chỉ cần bóng dáng hai thanh ngang và cột. Dùng hai mặt
// phẳng giao nhau để vẫn đọc được tay vịn khi nhìn từ trên cao.
function lanCanXa() {
  const {them,xong}=mau();
  them(new T.PlaneGeometry(1,.09),0xb0bdc1,0,1.06,0);
  them(new T.PlaneGeometry(1,.09).rotateX(-Math.PI/2),0xb0bdc1,0,1.06,0);
  them(new T.PlaneGeometry(1,.05),0x869499,0,.52,0);
  them(new T.PlaneGeometry(.026,1.06),0x566871,-.487,.53,0);
  them(new T.PlaneGeometry(.073,1.06).rotateY(Math.PI/2),0x566871,-.487,.53,0);
  return xong();
}

function cuaXa() {
  const {them,hop,xong}=mau();
  // Đầu cống D1000, hai tường cánh, cổ ống, song chắn và bóng trong lòng.
  const beTong=0x92938a;
  hop(0,.47,-.53,2.06,1.54,1.03,beTong);
  hop(0,1.23,-.56,2.17,.14,1.21,0xb9b8aa);
  for (const side of [-1,1]) {
    const canh=new T.BoxGeometry(.19,1.42,1.47);
    const p=canh.attributes.position;
    for (let i=0;i<p.count;i++) if (p.getZ(i)>0 && p.getY(i)>0) p.setY(i,p.getY(i)-.86);
    them(canh.rotateY(side*.28),beTong,side*1.08,.43,.45);
  }
  them(new T.RingGeometry(.5,.63,20),0x777c78,0,.50,.07);
  them(new T.CylinderGeometry(.63,.63,.12,20,1,true).rotateX(Math.PI/2),0x666f6f,0,.5,.01);
  them(new T.CircleGeometry(.502,20),0x142324,0,.5,.05);
  for (let i=-3;i<=3;i++) hop(i*.13,.5,.09,.028,2*Math.sqrt(.25-(i*.13)**2),.036,0x495557);
  return xong();
}

// Cụm cỏ lác và cỏ viền. Tạo lá cong có gốc sẫm và đầu ngọn bắt sáng,
// dùng hạt giống cố định để các cụm không thay hình khi dỡ rồi nạp lại.
function co(bo) {
  const p=[], indices=[], rgb=[];
  const c=new T.Color();
  const rand=i=>{const v=Math.sin(i*73.73+2)*13767.3;return v-Math.floor(v);};
  for (let i=0;i<(bo?22:34);i++) {
    const x=rand(5*i)-.5, z=(rand(5*i+1)-.5)*.73;
    const a=rand(5*i+2)*Math.PI*2, u=Math.cos(a), v=Math.sin(a);
    const h=(.45+.55*rand(5*i+3))*(bo ? .42 : .87);
    const w=bo ? .030 : .021, n=p.length/3, bend=h*(.28+rand(5*i+4)*.45);
    for (const t of [0,.56,1]) {
      const dx=x+bend*t*t*u, dz=z+bend*t*t*v, y=h*t-.09;
      const r=w*(1-t*t);
      p.push(dx-v*r,y,dz+u*r);
      if (t<1) p.push(dx+v*r,y,dz-u*r);
      c.set(t===0 ? 0x334128 : t<1 ? 0x648138 : i%7 ? 0x9eb74a : 0xd6c181);
      c.toArray(rgb,rgb.length);
      if (t<1) c.toArray(rgb,rgb.length);
    }
    indices.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const cacO=new Map(), truoc=new T.Vector3(), m=new T.Matrix4();
let dirty=true, nhom;
export function doiVenKenh() { dirty=true; }

export function dangKyBo(mesh,ds,ven) {
  if (!mesh || !ven || ven.le.length*11!==ds.length || cacO.has(mesh)) return;
  cacO.set(mesh,{ds,ven});
  dirty=true;
  mesh.geometry.addEventListener('dispose',function bo() {
    mesh.geometry.removeEventListener('dispose',bo);
    cacO.delete(mesh);
    dirty=true;
  });
}

function taoNhom(scene) {
  const g=new T.Group();
  g.name='Cảnh quan ven kênh';
  const kimLoai=new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.19});
  const cay=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95});
  function lo(geo,mat,n) {
    const o=new T.InstancedMesh(geo,mat,n);
    o.instanceMatrix.setUsage(T.DynamicDrawUsage);
    o.count=0;
    o.raycast=()=>{};
    o.receiveShadow=true;
    g.add(o);
    return o;
  }
  scene.add(g);
  return {g,rao:lo(lanCan(),kimLoai,384),raoXa:lo(lanCanXa(),cay,1024),xa:lo(cuaXa(),kimLoai,64),
    coBo:lo(co(true),cay,470),lac:lo(co(false),cay,240)};
}

// Chỉ duyệt lại các đoạn ở gần khi máy quay đã dịch đủ xa hoặc đổi ô.
// Mỗi phần dùng lại một vùng đệm ma trận, không phát sinh mesh khi bay.
export function capNhatVenKenh(stage, hien) {
  const {camera,scene}=stage;
  const cam=camera.position;
  if (!hien || !cacO.size || !camera.isPerspectiveCamera || cam.y>420) {
    if (nhom) nhom.g.visible=false;
    dirty=true;
    return;
  }
  if (!dirty && truoc.distanceToSquared(cam)<18**2) return;
  dirty=false;
  truoc.copy(cam);
  const gan=[];
  for (const [mesh,{ds,ven}] of cacO) {
    let cha=mesh;
    while (cha && cha!==scene && cha.visible) cha=cha.parent;
    if (cha!==scene) continue;
    for (let i=0;i<ds.length;i+=11) {
      const x=(ds[i]+ds[i+5])/200, z=(ds[i+1]+ds[i+6])/200;
      const d=(x-cam.x)**2+(z-cam.z)**2+cam.y**2;
      if (d<520**2) gan.push({ds,ven,i,d});
    }
  }
  if (!gan.length) {
    if (nhom) nhom.g.visible=false;
    return;
  }
  if (!nhom || nhom.g.parent!==scene) nhom=taoNhom(scene);
  const {g,rao,raoXa,xa,coBo,lac}=nhom;
  g.visible=true;
  for (const o of g.children) o.count=0;
  gan.sort((a,b)=>a.d-b.d);
  for (const {ds,ven,i,d} of gan) {
    const [x,z,nx,nz,h,X,Z,Nx,Nz,H,s]=ds.slice(i,i+11).map(v=>v/100);
    const dx=X-x, dz=Z-z, dai=Math.hypot(dx,dz);
    const k=i/11, le=ven.le[k];
    if (!le || dai<.14) continue;
    const u=dx/dai, v=dz/dai;
    const dat=(lo,t,r,y,w,sy,sz)=>{
      if (lo.count>=lo.instanceMatrix.count) return;
      const px=x+dx*t+r*(nx+(Nx-nx)*t), pz=z+dz*t+r*(nz+(Nz-nz)*t);
      const rail=lo===rao || lo===raoXa;
      // Tính cả độ xiên của mối nối và thay đổi cao độ để tay vịn liền nhau.
      m.set((rail ? (dx+r*(Nx-nx))/dai : u)*w,0,-v*sz,px,
        rail ? (H-h)*w/dai : 0,sy,0,y,
        (rail ? (dz+r*(Nz-nz))/dai : v)*w,0,u*sz,pz,0,0,0,1);
      lo.setMatrixAt(lo.count++,m);
    };
    if (le>0) {
      const panels=Math.max(1,Math.round(dai/3));
      for (let j=0;j<panels;j++) {
        const t=(j+.5)/panels;
        dat(d<135**2 && rao.count<rao.instanceMatrix.count ? rao : raoXa,t,.168,h+(H-h)*t+.309,dai/panels,1,1);
      }
    }
    if (d>265**2) continue;
    const xaO=ven.xa.filter(a=>a[0]===k);
    for (const [,p] of xaO) dat(xa,p/10000,2.39,MUC_KENH-.12,1,1,1);
    if (d>157**2) continue;
    const width=Math.abs(le)/100;
    for (let j=0;j<dai-1;j+=1.35) {
      const t=(j+.6)/dai, q=s+j;
      if (width>=.7 && Math.sin(.31*q)+Math.sin(q*.59)>.05) {
        dat(coBo,t,-.45*width,h+(H-h)*t,1.39,.76+.24*Math.sin(q*5),.42*width);
      }
      if (Math.sin(q*.22)+Math.sin(q*.67)>.96 && nx*Nx+nz*Nz>.88 &&
          !xaO.some(([,p])=>Math.abs(t-p/10000)*dai<2.4)) {
        const scale=.76+.24*Math.cos(q*2.8);
        dat(lac,t,2.68+.13*Math.sin(q),MUC_KENH,1.53,scale,.58);
      }
    }
  }
  for (const o of g.children) {
    o.visible=o.count>0;
    if (!o.count) continue;
    o.instanceMatrix.needsUpdate=true;
    o.computeBoundingSphere();
  }
}
