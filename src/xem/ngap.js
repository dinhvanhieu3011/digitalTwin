// Số nguyên cm theo mốc IFC, trục X hướng Đông và Z hướng Nam (mét).
// Các mặt đã được cắt rời khi build, gồm cả chỗ khuyết số liệu.
import {dacTrung, trong} from './dashboard/cao-do.js';

export function doSau(cao,muc) {
  return Number.isFinite(cao) && Number.isFinite(muc) ? Math.max(0,muc-cao) : null;
}

function dienTich(ds) {
  let s=0;
  for (let i=0;i<ds.length;i+=6) {
    s+=((ds[i+2]-ds[i])*(ds[i+5]-ds[i+1])-(ds[i+4]-ds[i])*(ds[i+3]-ds[i+1]))/2;
  }
  return s;
}

export function kichBanNgap(data) {
  const goc=Math.round(data.caoDoGoc*100);
  const kenh=dacTrung({ds:data.kenh,cao:null},'nuoc');
  const mat=[...data.duong.map(o=>dacTrung(o,'duong')),...data.lo.map(o=>dacTrung(o,'lo'))];
  const ds=mat.filter(o=>Number.isInteger(o.cao)).sort((a,b)=>a.cao-b.cao);
  const thieu=mat.filter(o=>!Number.isInteger(o.cao));
  const nhua=ds.filter(o=>o.lop==='duong');
  if (!nhua.length || !Number.isFinite(goc)) throw new Error('Thiếu cao độ đường');
  const congNghiep=o=>o.lop==='lo' && o.ma.startsWith('CN-');
  const lo=ds.filter(congNghiep);
  const min=Math.floor(ds[0].cao/10)*10;
  const max=Math.ceil(ds.at(-1).cao/10)*10+10;
  // Bảng chỉ số cuối vùng ướt ở từng cm. Mặt bằng mực nước còn khô.
  const bang=[];
  let dinh=kenh.ds.length/2, soLo=0, duong=0, i=0;
  for (let muc=min;muc<=max;muc++) {
    while (i<ds.length && ds[i].cao<muc) {
      const o=ds[i++];
      dinh+=o.ds.length/2;
      if (congNghiep(o)) soLo++;
      if (o.lop==='duong') duong+=dienTich(o.ds);
    }
    bang.push({muc,dinh,soLo,duong});
  }
  const tai=muc=>bang[Math.max(min,Math.min(max,Math.round(muc)))-min];
  return {min,max,goc,ds,thieu,kenh,lo,thap:nhua[0],cao:nhua.at(-1),tai};
}

// Chiếu tia tới cao độ mặt đất khi khô, tới mặt nước khi ướt. Đọc mặt
// bằng dưới nhà xưởng, không dùng độ cao mái hoặc giao với cây và trụ.
export function traNgap(kb,muc,ray) {
  const {origin:a,direction:d}=ray;
  if (d.y>=-1e-6) return null;
  function chieu(cm) {
    const t=((cm-kb.goc)/100-a.y)/d.y;
    return t>=0 ? {x:a.x+t*d.x,z:a.z+t*d.z} : null;
  }
  const nuoc=chieu(muc);
  if (!nuoc) return null;
  let cao, p;
  for (let i=kb.ds.length-1;i>=0;i--) {
    const o=kb.ds[i];
    if (o.cao!==cao) { cao=o.cao; p=cao>muc ? chieu(cao) : nuoc; }
    if (p && trong(o,p.x,p.z)) return {...p,cao,ma:o.ma,lop:o.lop};
  }
  if (trong(kb.kenh,nuoc.x,nuoc.z)) return {...nuoc,cao:null,lop:'nuoc'};
  const nen=chieu(kb.goc) ?? nuoc;
  const o=kb.thieu.find(o=>trong(o,nen.x,nen.z));
  return {...nen,cao:null,lop:o?.lop ?? 'trong',ma:o?.ma};
}
