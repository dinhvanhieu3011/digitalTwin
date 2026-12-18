import {pointInPolygon} from '../../geo.js';

// Các ngưỡng không cách đều vì phần lớn mạng đường tập trung sát mốc 2,10 m.
export const bacCao = [[-Infinity,'#558bff'],[205,'#32c7e0'],[215,'#52d7ac'],[240,'#bfd978'],
  [300,'#ffd26b'],[400,'#f58a59'],[480,'#f26d80']];
export const bacNuoc = [[-Infinity,'#394d5b'],[1,'#8de3d6'],[10,'#44c6e8'],[30,'#3698ff'],[60,'#7869f5'],[100,'#ad79ef']];
export const mauTrong = '#263845';
export const met = cm => cm == null ? 'Chưa có số liệu' : (cm/100).toFixed(2).replace('.',',')+' m';

// Không gán cao độ 0 cho khoảng trống. Mực nước cùng mốc Z, không phải lượng mưa.
export function chenh(cao, muc) {
  return cao == null || muc == null ? null : muc-cao;
}

export function mau(cao, muc) {
  if (cao == null) return mauTrong;
  const ds = muc == null ? bacCao : bacNuoc, v = muc == null ? cao : muc-cao;
  for (let i=ds.length-1; i>=0; i--) if (v >= ds[i][0]) return ds[i][1];
}

// Tâm của tam giác lớn nhất luôn nằm trong phần có số liệu, kể cả lô lõm.
export function dacTrung(o, lop, dungDiem) {
  const {ds} = o;
  let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity, max=0, x, z;
  for (let i=0; i<ds.length; i+=6) {
    const a=ds[i], b=ds[i+1], c=ds[i+2], d=ds[i+3], e=ds[i+4], f=ds[i+5];
    x0=Math.min(x0,a,c,e); x1=Math.max(x1,a,c,e);
    z0=Math.min(z0,b,d,f); z1=Math.max(z1,b,d,f);
    const s = (c-a)*(f-b)-(d-b)*(e-a);
    if (s>max) {
      const u=(a+c+e)/3, v=(b+d+f)/3;
      if (dungDiem && !dungDiem(u,v)) continue;
      max=s; x=u; z=v;
    }
  }
  return {...o, lop, x,z,x0,x1,z0,z1};
}

export function phanTich(data) {
  const lo = data.lo.map(o => dacTrung(o,'lo')).sort((a,b)=>a.ma.localeCompare(b.ma,'vi',{numeric:true}));
  const duong = data.duong.map(o => dacTrung(o,'duong'));
  const ga = data.ga.map(o => ({...o,lop:'ga'}));
  const ds = [...lo,...duong];
  const x0=Math.min(...ds.map(o=>o.x0)), x1=Math.max(...ds.map(o=>o.x1));
  const z0=Math.min(...ds.map(o=>o.z0)), z1=Math.max(...ds.map(o=>o.z1));
  const nhua=duong.filter(o=>o.cao!=null).sort((a,b)=>a.cao-b.cao);
  const moc=[nhua[0],nhua.at(-1)];
  const cao=[...nhua,...lo,...ga].map(o=>o.cao).filter(Number.isFinite);
  const banDo={...data, lo,duong,ga,moc, rong:x1-x0,dai:z1-z0, x:(x1+x0)/2,z:(z1+z0)/2,
    min:Math.floor(Math.min(...cao)/10)*10, max:Math.ceil(Math.max(...cao)/10)*10+10};
  // Một số lô quy hoạch chồng lên đường hoặc kênh. Đặt nhãn và điểm bay
  // ở phần lô nhìn thấy. Không so nước ở điểm thuộc lớp khác.
  banDo.lo=lo.map(o=>{
    const dung=(x,z)=>traCaoDo(banDo,x,z,true,0).ma===o.ma;
    if (dung(o.x,o.z)) return o;
    const khac=dacTrung(o,'lo',dung);
    return khac.x==null ? {...o,biChe:true} : khac;
  });
  return banDo;
}

export function trong(o,x,z) {
  if (x<o.x0 || x>o.x1 || z<o.z0 || z>o.z1) return false;
  const r=o.ds;
  for (let i=0; i<r.length; i+=6) {
    const a=r[i], b=r[i+1], c=r[i+2], d=r[i+3], e=r[i+4], f=r[i+5];
    if ((c-a)*(z-b)>=(d-b)*(x-a) && (e-c)*(z-d)>=(f-d)*(x-c) && (a-e)*(z-f)>=(b-f)*(x-e)) return true;
  }
  return false;
}

export function traCaoDo(data,x,z,hienLo,banKinhGa) {
  let gan, r2=banKinhGa**2;
  if (banKinhGa>0) for (const o of data.ga) {
    const d=(o.x-x)**2+(o.z-z)**2;
    if (d<r2) { gan=o; r2=d; }
  }
  if (gan) return gan;
  // Kiểm tra theo thứ tự vẽ ngược. Không nội suy qua khoảng trống hoặc kênh.
  for (let i=data.duong.length-1;i>=0;i--) {
    const o=data.duong[i];
    if (trong(o,x,z)) return {...o,x,z};
  }
  if (data.nuoc.some(poly=>pointInPolygon(x,z,poly))) return {lop:'nuoc',cao:null,x,z};
  if (hienLo) for (let i=data.lo.length-1;i>=0;i--) {
    const o=data.lo[i];
    if (trong(o,x,z)) return {...o,x,z,biChe:false};
  }
  return {lop:'trong',cao:null,x,z};
}
