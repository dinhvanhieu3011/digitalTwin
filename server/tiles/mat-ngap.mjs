// Cắt một lần khi build theo đúng thứ tự ưu tiên của traCaoDo. Mặt không
// có Z vẫn che mặt bên dưới, nhưng không được tô ngập hoặc tính diện tích.
import pc from 'polygon-clipping';
import {ShapeUtils, Vector2} from 'three';

const det = (a,b,p) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
// Giữ giao điểm đủ chính xác cho những dải mảnh nằm dọc mép kênh.
const toaDo = x => Math.round(x*1e6)/1e6;
function tamGiac(poly, them) {
  const rings=poly.map(r=>r.map(([x,z])=>new Vector2(x,z)));
  const ix=ShapeUtils.triangulateShape(rings[0],rings.slice(1));
  const v=rings.flat().map(p=>[toaDo(p.x),toaDo(p.y)]);
  for (const [i,j,k] of ix) {
    const a=v[i], b=v[j], c=v[k], d=det(a,b,c);
    if (Math.abs(d)>1e-6) them(d>0 ? [a,b,c] : [a,c,b]);
  }
}

// Hai tam giác cùng chiều. Bỏ cạnh chung trước khi đưa vào phép trừ.
function tach(a,b) {
  for (let i=0;i<3;i++) {
    const p=a[i], q=a[(i+1)%3];
    if (b.every(t=>det(p,q,t)<=1e-7)) return true;
  }
  return false;
}

function luoi() {
  const bang=new Map();
  function duyet(t,fn) {
    const [a,b,c]=t;
    const dau=k=>Math.floor(Math.min(a[k],b[k],c[k])/50);
    const cuoi=k=>Math.floor(Math.max(a[k],b[k],c[k])/50);
    const x1=cuoi(0), z1=cuoi(1);
    for (let x=dau(0);x<=x1;x++) for (let z=dau(1);z<=z1;z++) {
      const k=x*1e6+z;
      if (!bang.has(k)) bang.set(k,[]);
      fn(bang.get(k));
    }
  }
  return (t,ds)=>{
    const gan=new Set();
    duyet(t,o=>{
      for (const r of o) gan.add(r);
      o.push(t);
    });
    const che=[];
    for (const r of gan) if (!tach(t,r) && !tach(r,t)) che.push([r]);
    if (!che.length) { ds.push(...t[0],...t[1],...t[2]); return; }
    for (const p of pc.difference([t],...che)) {
      tamGiac(p,([a,b,c])=>ds.push(...a,...b,...c));
    }
  };
}

export function matNgap(data) {
  const cat=luoi();
  function lop(list) {
    const out=[];
    for (let i=list.length-1;i>=0;i--) {
      const {ds:r,cao,ma}=list[i], ds=[];
      for (let j=0;j<r.length;j+=6) cat([[r[j],r[j+1]],[r[j+2],r[j+3]],[r[j+4],r[j+5]]],ds);
      if (ds.length) out.push({ma,cao,ds});
    }
    return out.reverse();
  }
  const duong=lop(data.duong), kenh=[];
  for (const poly of data.nuoc) tamGiac(poly,t=>cat(t,kenh));
  const lo=lop([...data.lo].sort((a,b)=>a.ma.localeCompare(b.ma,'vi',{numeric:true})));
  return {rev:data.rev,caoDoGoc:data.caoDoGoc,duong,kenh,lo};
}
