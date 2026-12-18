// Dẫn xuất hiển thị của Sông Khoai v53. Tọa độ GLB theo mét [Đông, cao, −Bắc].
// Đọc toàn bộ một lần khi build để nối mép nước và kiểm tra cả ô láng giềng.
import pc from 'polygon-clipping';
import { prune } from '@gltf-transform/functions';
import { ShapeUtils, Vector2 } from 'three';
import { getIO, ghiLaiMat } from './gltf-out.mjs';
import { boVia } from './bo-via.mjs';

// Truy vấn đúng tam giác và nội suy cao độ ở chân trụ, kể cả hè dốc.
function luoi() {
  const ds = new Map();
  const o = x => Math.floor(x / 24);
  const key = (i,j) => i*1e6+j;
  return {
    them([x,h,z], [x1,h1,z1], [x2,h2,z2], ten) {
      const a=x1-x, b=z1-z, c=x2-x, d=z2-z, det=a*d-b*c;
      if (Math.abs(det)<1e-8) return;
      const t={x,h,z,a,b,c,d,det,u:h1-h,v:h2-h,ten};
      for (let i=o(Math.min(x,x1,x2)); i<=o(Math.max(x,x1,x2)); i++) {
        for (let j=o(Math.min(z,z1,z2)); j<=o(Math.max(z,z1,z2)); j++) {
          const k=key(i,j);
          if (!ds.has(k)) ds.set(k,[]);
          ds.get(k).push(t);
        }
      }
    },
    tai(x,z,muc) {
      const list=ds.get(key(o(x),o(z)));
      if (!list) return;
      for (const t of list) {
        const u=((x-t.x)*t.d-(z-t.z)*t.c)/t.det;
        if (u<0 || u>1) continue;
        const v=((z-t.z)*t.a-(x-t.x)*t.b)/t.det;
        if (v<0 || u+v>1) continue;
        const h=muc ? (1-u-v)*muc(t.x,t.h,t.z)+u*muc(t.x+t.a,t.h+t.u,t.z+t.b)+v*muc(t.x+t.c,t.h+t.v,t.z+t.d)
          : t.h+t.u*u+t.v*v;
        return { h, ten:t.ten };
      }
    },
  };
}

// Bản v53 chỉ có node phẳng, không có biến đổi cha. GLB đã lượng tử hóa
// quanh tâm hộp bao, giữ lại đúng chỉ số bản sao để tra cứu hồ sơ khi bấm.
function docTru(node, p) {
  const ins=node.getExtension('EXT_mesh_gpu_instancing');
  const t=ins.getAttribute('TRANSLATION'), q=ins.getAttribute('ROTATION'), s=ins.getAttribute('SCALE');
  const pos=p.getAttribute('POSITION');
  let min=Infinity, sum=0, count=0;
  for (let i=0; i<pos.getCount(); i++) {
    const [x,h]=pos.getElement(i,[]);
    if (h<min) { min=h; sum=0; count=0; }
    if (h===min) { sum+=x; count++; }
  }
  return Array.from({length:t.getCount()},(_,i)=>{
    const [cx,cy,cz]=t.getElement(i,[]), [,a,,b]=q.getElement(i,[]), [sx,sy]=s.getElement(i,[]);
    const yaw=2*Math.atan2(a,b), lech=sum/count*sx;
    return {cx,cz,x:cx+lech*Math.cos(yaw),z:cz-lech*Math.sin(yaw),h:cy+min*sy,yaw,lech};
  });
}

const cm = n => Math.round(n*100);
const cach = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
function phapTuyen(a,b) {
  const d=cach(a,b);
  return [(a[1]-b[1])/d,(b[0]-a[0])/d];
}

// Các cung bo góc chồng lên ô lân cận có thể tạo vết khía hình kim:
// hai đầu cách nhau ~1 m nhưng đường vòng 5 m. Nối qua miệng vết lõm
// nhỏ và khép các khe hẹp giữa những mặt nước gần như trùng nhau.
const dienTich = r => r.reduce((s,[x,z],i)=>i ? s+(r[i-1][0]*z-r[i-1][1]*x)/2 : s,0);
export function lienMach(polys) {
  return polys.map(([r,...lo])=>{
    const ngoai=[];
    for (let i=0;i<r.length;i++) {
      ngoai.push(r[i]);
      let dai=0, cuoi=i+1;
      for (let j=i+1;j<r.length && j<=i+12;j++) {
        dai+=cach(r[j-1],r[j]);
        if (dai>9) break;
        const mieng=cach(r[i],r[j]);
        if (mieng<3.5 && dai>mieng*1.8 && dienTich([...r.slice(i,j+1),r[i]])<-.02) cuoi=j;
      }
      i=cuoi-1;
    }
    return [ngoai.length>=4 ? ngoai : r,...lo.filter(r=>{
      const s=Math.abs(dienTich(r)), chuVi=r.reduce((d,p,i)=>i ? d+cach(p,r[i-1]) : 0,0);
      return s>=12 && 2*s>chuVi;
    })];
  });
}

// Phân tam giác phần mới lấp khe vào đúng ô nước lân cận. Không sinh
// mặt phẳng thứ hai chồng lên mặt cũ, giữ nguyên chỉ số đỉnh đã có.
export function kheNuoc(nuoc, goc, oNuoc) {
  const va=new Map();
  for (const poly of pc.difference(nuoc,goc)) {
    const ring=poly[0];
    if (Math.abs(dienTich(ring))<.001) continue;
    let ten;
    for (let i=1;!ten && i<ring.length;i++) {
      const a=ring[i-1], b=ring[i], [dx,dz]=phapTuyen(a,b);
      ten=oNuoc((a[0]+b[0])/2-dx*.04,(a[1]+b[1])/2-dz*.04);
    }
    if (!ten) continue;
    const pts=poly.map(r=>r.slice(0,-1).map(p=>new Vector2(...p)));
    const faces=ShapeUtils.triangulateShape(pts[0],pts.slice(1)), flat=pts.flat();
    if (!va.has(ten)) va.set(ten,[]);
    for (const face of faces) for (const i of face.reverse()) va.get(ten).push(flat[i]);
  }
  return va;
}

export async function goiDuong(files,pho,ke,va,ven) {
  const io=await getIO(), out=[], via=boVia(pho);
  for (const [ten,buf] of files) {
    const doc=await io.readBinary(buf), root=doc.getRoot(), tin=pho.tinHieu.get(ten);
    for (const n of root.listNodes()) {
      const p=n.getMesh()?.listPrimitives()[0], name=p?.getMaterial()?.getName();
      if (name==='nuoc') {
        n.setExtras({...n.getExtras(),ke:ke.get(ten)??[],ven:ven?.get(ten)});
        if (!va.has(ten)) continue;
        const them=va.get(ten), pos=p.getAttribute('POSITION'), nor=p.getAttribute('NORMAL'), ix=p.getIndices();
        const start=pos.getCount();
        const noi=(a,values)=>a.setArray(new (a.getArray().constructor)([...a.getArray(),...values]));
        noi(pos,them.flatMap(v=>[v.x,.03,v.y]));
        const up=Array.from(nor.getArray().subarray(0,3));
        noi(nor,them.flatMap(()=>up));
        noi(ix,them.map((_,i)=>start+i));
      } else if (name==='duong-ht') {
        if (via.has(ten)) n.setExtras({...n.getExtras(),boVia:via.get(ten)});
        const pos=p.getAttribute('POSITION');
        for (let i=0;i<pos.getCount();i++) {
          const xyz=pos.getElement(i,[]);
          xyz[1]=pho.muc(...xyz);
          pos.setElement(i,xyz);
        }
      } else if (name==='tin-hieu' && tin) n.dispose();
    }
    if (tin) {
      // Không tải/giải mã lại 6 mesh mẫu cũ khi đã có vị trí trụ mới.
      root.listScenes()[0].setExtras({truTinHieu:tin.viTri});
      await doc.transform(prune({keepAttributes:true}));
    }
    out.push([ten,await ghiLaiMat(doc)]);
  }
  return out;
}

// Hợp của tất cả tam giác trước khi dựng kè. Vành ngoài ngược chiều kim
// đồng hồ, vành đảo cùng chiều, nên pháp tuyến trái luôn hướng vào nước.
export function lapBo(nuoc, oNuoc, cao, ghi) {
  for (const ring of nuoc.flat()) {
    const area=ring.reduce((s,[x,z],i)=>i ? s+ring[i-1][0]*z-ring[i-1][1]*x : s,0);
    if (Math.abs(area)<24) continue; // lỗ rất nhỏ do chồng tam giác
    const ds=[];
    for (let i=1;i<ring.length;i++) {
      const a=ring[i-1], b=ring[i], n=Math.ceil(cach(a,b)/48);
      for (let k=0;k<n;k++) {
        const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n];
        if (!ds.length || cach(ds.at(-1),p)>.035) ds.push(p);
      }
    }
    if (ds.length>1 && cach(ds.at(-1),ds[0])<.035) ds.pop();
    if (ds.length<3) continue;
    const N=ds.length;
    const dinh=ds.map(([x,z],i)=>{
      const u=phapTuyen(ds[(i+N-1)%N],ds[i]), v=phapTuyen(ds[i],ds[(i+1)%N]);
      // Giao hai mái kè, giới hạn mũi nhọn và thu chân ở đoạn hẹp.
      const t=Math.max(.75,1+u[0]*v[0]+u[1]*v[1]);
      let dx=(u[0]+v[0])/t, dz=(u[1]+v[1])/t;
      let k=1;
      while (k>.15 && !oNuoc(x+dx*5.4*k,z+dz*5.4*k)) k*=.5;
      const h=Math.max(0,cao(x,z),cao(x-dx*.45,z-dz*.45));
      return [cm(x),cm(z),cm(dx*k),cm(dz*k),cm(h)];
    });
    let s=0;
    for (let i=0;i<N;i++) {
      const j=(i+1)%N, a=ds[i], b=ds[j], [dx,dz]=phapTuyen(a,b);
      // Chỉ một ô sở hữu mỗi đoạn. Tích lũy chiều dài qua biên ô cho vân đá.
      const tim=d=>oNuoc((a[0]+b[0])/2+dx*d,(a[1]+b[1])/2+dz*d);
      const tile=tim(.03)??tim(1)??tim(3);
      if (tile) ghi(tile, [...dinh[i],...dinh[j],cm(s)]);
      s+=cach(a,b);
    }
  }
}

export function taoPho() {
  const nhua=luoi(), he=luoi(), mat=luoi(), xanh=luoi();
  const tg=[], tinHieu=new Map(), cay=[], den=[], mepDuong=[];
  // Các ô mặt đường 20 m có cao độ trung bình riêng. Đồng nhất đỉnh
  // chung để hết khe hở sát chân cột, không nối qua tầng cầu khác mức.
  const caoDo=new Map(), khoa=(x,z)=>cm(x)*1e6+cm(z);
  function muc(x,h,z) {
    const d=caoDo.get(khoa(x,z));
    return d && d.max-d.min<.32 && d.min!==d.max ? Math.round((d.min+d.max)*500)/1000 : h;
  }
  const cao=(x,z)=>he.tai(x,z,muc)?.h ?? nhua.tai(x,z,muc)?.h ?? xanh.tai(x,z)?.h ?? 0;
  function docO(ten,root) {
    for (const [id,node] of root.listNodes().entries()) {
      const p=node.getMesh()?.listPrimitives()[0], matName=p?.getMaterial()?.getName();
      if (matName==='tin-hieu' && !tinHieu.has(ten)) {
        tinHieu.set(ten,{ds:docTru(node,p)});
      } else if (matName==='den') {
        den.push({ten,id,ds:docTru(node,p)});
      } else if (matName==='cay' && node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('_COLOR')) {
        const ins=node.getExtension('EXT_mesh_gpu_instancing');
        const t=ins.getAttribute('TRANSLATION'), scale=ins.getAttribute('SCALE');
        for (let i=0;i<t.getCount();i++) {
          const [x,,z]=t.getElement(i,[]), [sx,,sz]=scale.getElement(i,[]);
          cay.push({x,z,r:Math.max(sx,sz)});
        }
      } else if (['nuoc','duong-ht','mang-xanh'].includes(matName)) {
        const ix=p.getIndices(), pos=p.getAttribute('POSITION'), c=p.getAttribute('COLOR_0');
        const lay=i=>pos.getElement(ix.getScalar(i),[]);
        for (let i=0;i<ix.getCount();i+=3) {
          const tri=[lay(i),lay(i+1),lay(i+2)];
          if (matName==='nuoc') {
            tg.push([tri.map(([x,,z])=>[x,z])]);
            mat.them(...tri,ten);
          } else if (matName==='mang-xanh') xanh.them(...tri);
          else {
            const viaHe=c.getElement(ix.getScalar(i),[])[0]>.4;
            (viaHe ? he : nhua).them(...tri);
            if (!viaHe) mepDuong.push([ten,tri]);
            for (const [x,h,z] of tri) {
              const k=khoa(x,z), d=caoDo.get(k);
              if (!d) caoDo.set(k,{min:h,max:h});
              else { d.min=Math.min(d.min,h); d.max=Math.max(d.max,h); }
            }
          }
        }
      }
    }
  }
  async function docLop(files) {
    const io=await getIO();
    for (const [ten,buf] of files) docO(ten,(await io.readBinary(buf)).getRoot());
  }
  return {docO,docLop,cao,muc,mat,nhua,he,den,cay,tinHieu,mepDuong,hop:()=>pc.union(...tg)};
}

// Các vị trí ở đây chỉ dùng cho cảnh trình diễn. Không ghi đè tâm hộp
// của IFC trong danh mục. Kiểm tra cả bốn góc đế và khoảng lùi sát mép.
export function datTru(pho, thietBi=[]) {
  const {nhua,mat,he,cao,den,cay,tinHieu}=pho;
  const trong=(x,z)=>!nhua.tai(x,z) && !mat.tai(x,z);
  const le=(x,z)=>trong(x,z) && trong(x-.46,z-.46) && trong(x+.46,z+.46)
    && trong(x+.46,z-.46) && trong(x-.46,z+.46);
  const xa=(list,x,z,d)=>list.every(p=>(x-p.x)**2+(z-p.z)**2>=d*d);
  const che=(gan,x,z)=>gan.reduce((s,c)=>Math.max(s,c.r-Math.hypot(x-c.x,z-c.z)),0);
  const cot=[];
  for (const o of den) {
    o.doi=o.ds.map(p=>{
      const {x,z,yaw}=p, a=Math.cos(yaw), b=-Math.sin(yaw);
      const gan=cay.filter(c=>Math.abs(c.x-x)<11 && Math.abs(c.z-z)<11);
      const vat=thietBi.filter(c=>Math.abs(c.x-x)<7 && Math.abs(c.z-z)<7);
      let dx=0, dz=0, dao=false, best=Infinity;
      if (!le(x,z) || che(gan,x,z)>.1 || !xa(vat,x,z,1.5)) {
        // Dịch tối thiểu dọc vỉa hè đến khoảng trống giữa hai thân cây.
        // Không đưa cột ở tim đường sang vỉa hè cách hồ sơ hàng chục mét.
        for (let j=-12;j<=12;j++) for (let i=-12;i<=4;i++) {
          const d=(i*.35)**2+(j*.35)**2;
          if (d>=best || d>4.3**2) continue;
          const u=cm(.35*(i*a-j*b)), v=cm(.35*(i*b+j*a));
          const X=x+u/100, Z=z+v/100;
          if (!le(X,Z) || !xa(gan,X,Z,1.2) || !xa(vat,X,Z,1.2)) continue;
          const score=d+12*che(gan,X,Z)**2 + (nhua.tai(X+2*a,Z+2*b) ? 0 : 5);
          if (score<best) { best=score; dx=u; dz=v; }
        }
        dao=!Number.isFinite(best) && !!nhua.tai(x,z);
      }
      const X=x+dx/100, Z=z+dz/100, y=cao(X,Z);
      cot.push({x:X,z:Z});
      const delta=[dx,cm(y-p.h+(dao ? .22 : 0)),dz];
      // Trụ giữa hai chiều đường lớn có đảo bảo vệ theo trục vuông góc cần.
      if (dao) delta.push(cm(X),cm(y),cm(Z),Math.round(yaw*10000));
      return delta;
    });
  }
  const daDat=[];
  for (const o of tinHieu.values()) {
    o.viTri=[];
    for (const {x,z,yaw} of o.ds) {
      const a=Math.cos(yaw), b=-Math.sin(yaw);
      const gan=[...cay,...cot,...daDat,...thietBi].filter(p=>Math.abs(p.x-x)<44 && Math.abs(p.z-z)<44);
      let best=Infinity, chon;
      // Yaw của trụ cũ bị trừ π/2 khi dựng GLB. Xét hai phía của nút,
      // chỉ nhận khi đèn và đoạn xe tiếp cận đều nằm trên làn nhựa.
      for (let j=-22;j<=22;j++) for (let i=-24;i<=24;i++) {
        const d=j*j+i*i;
        if (d>25**2 || d>=best) continue;
        const X=cm(x+i*a-j*b)/100, Z=cm(z+i*b+j*a)/100;
        if (!le(X,Z) || !xa(gan,X,Z,2.5) || !xa(daDat,X,Z,10)) continue;
        for (const side of [1,-1]) {
          const duong=(u,v)=>nhua.tai(X-side*(u*a+v*b),Z-side*(u*b-v*a));
          if (!duong(1.85,0) || !duong(3.78,0) || !duong(3.78,4) || !duong(3.78,8)) continue;
          const score=d+(side===1?0:60)+(he.tai(X,Z)?0:45)+(xa(gan,X,Z,4.7)?0:25);
          if (score<best) {
            const theta=yaw+side*Math.PI/2;
            best=score;
            chon=[X,cm(cao(X,Z))/100,Z,Math.round(theta*1e5)/1e5];
          }
        }
      }
      if (chon) {
        daDat.push({x:chon[0],z:chon[2],chon,best,o});
      }
    }
  }
  // Hai trụ mô phỏng nằm hai bên đường cũ có thể cùng dồn về một lề
  // sau khi khoét hào. Chỉ giữ một trụ cho cùng làn và cùng hướng tới.
  const giu=[];
  for (const p of daDat.sort((a,b)=>a.best-b.best)) {
    const theta=p.chon[3];
    if (giu.some(q=>Math.cos(q.chon[3]-theta)>.985 && Math.hypot(q.x-p.x,q.z-p.z)<32 &&
      Math.abs((q.x-p.x)*Math.sin(theta)+(q.z-p.z)*Math.cos(theta))<6)) continue;
    p.o.viTri.push(p.chon);
    giu.push(p);
  }
}
