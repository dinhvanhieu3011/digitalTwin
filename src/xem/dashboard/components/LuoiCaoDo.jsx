import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {mau, met, traCaoDo, bacCao, bacNuoc} from '../cao-do.js';

const kep = (x,a,b) => Math.min(b,Math.max(a,x));
function duongVe(data) {
  const paths=new Map();
  for (const o of [...data.lo,...data.duong]) {
    const p=new Path2D(), r=o.ds;
    for (let i=0;i<r.length;i+=6) {
      p.moveTo(r[i],r[i+1]); p.lineTo(r[i+2],r[i+3]); p.lineTo(r[i+4],r[i+5]); p.closePath();
    }
    paths.set(o.ds,p);
  }
  const kenh = new Path2D();
  for (const poly of data.nuoc) for (const r of poly) {
    kenh.moveTo(...r[0]);
    for (let j=1;j<r.length;j++) kenh.lineTo(...r[j]);
    kenh.closePath();
  }
  return {paths,kenh};
}

function ve(canvas, data, hinh, v, muc, hienLo, hienGa, chon) {
  const {w,h,k,x,z} = v, dpr=Math.min(devicePixelRatio,2);
  if (canvas.width!==Math.round(w*dpr)) canvas.width=Math.round(w*dpr);
  if (canvas.height!==Math.round(h*dpr)) canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.translate(w/2,h/2); ctx.scale(k,k); ctx.translate(-x,-z);
  const trai=x-w/(2*k), phai=x+w/(2*k), tren=z-h/(2*k), duoi=z+h/(2*k);
  const batDau = (a,d) => Math.ceil(a/d)*d;
  const buoc = [10,20,50,100,200,500,1000,2000].find(n=>n*k>45) ?? 2000;
  ctx.beginPath();
  for (let a=batDau(trai,buoc); a<phai; a+=buoc) { ctx.moveTo(a,tren);ctx.lineTo(a,duoi); }
  for (let b=batDau(tren,buoc); b<duoi; b+=buoc) { ctx.moveTo(trai,b);ctx.lineTo(phai,b); }
  ctx.lineWidth=1/k; ctx.strokeStyle='#83c9ea12';ctx.stroke();
  const {paths,kenh}=hinh;
  const trong = o => o.x1>=trai && o.x0<=phai && o.z1>=tren && o.z0<=duoi;
  ctx.globalAlpha=hienLo ? .73 : .39;
  for (const o of data.lo) if (trong(o)) {
    ctx.fillStyle=mau(hienLo ? o.cao : null,muc);
    ctx.fill(paths.get(o.ds));
  }
  ctx.globalAlpha=1;
  ctx.fillStyle='#12374b';ctx.fill(kenh,'evenodd');
  ctx.strokeStyle='#477991';ctx.lineWidth=.65/k;ctx.stroke(kenh);
  ctx.lineJoin='round';
  ctx.lineWidth=Math.min(2, .65/k);
  for (const o of data.duong) if (trong(o)) {
    ctx.fillStyle=ctx.strokeStyle=mau(o.cao,muc);
    const p=paths.get(o.ds);
    ctx.fill(p); ctx.stroke(p);
  }
  if (chon?.lop==='lo' && hienLo && !chon.biChe) {
    ctx.fillStyle='#ffffff44'; ctx.fill(paths.get(chon.ds));
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const px=a=>w/2+(a-x)*k, py=b=>h/2+(b-z)*k;
  if (hienLo) {
    ctx.font='600 11px system-ui';ctx.textAlign='center';
    const nhan=[];
    for (const o of data.lo) {
      if (o.biChe || !trong(o) || (o.x1-o.x0)*k<86 || (o.z1-o.z0)*k<33 || (k<.95 && !o.ma.startsWith('CN'))) continue;
      const a=px(o.x), b=py(o.z);
      if (nhan.some(([u,v])=>Math.abs(a-u)<83 && Math.abs(b-v)<25)) continue;
      nhan.push([a,b]);
      ctx.fillStyle='#081b2bc9';
      ctx.beginPath();ctx.roundRect(a-38,b-10,76,20,5);ctx.fill();
      ctx.fillStyle='#f5fbff';ctx.fillText(o.ma,a,b+4,68);
    }
  }
  if (hienGa) {
    ctx.lineWidth=1.2;
    for (const o of data.ga) {
      if (o.x<trai || o.z<tren || o.x>phai || o.z>duoi) continue;
      ctx.beginPath(); ctx.arc(px(o.x),py(o.z),kep(1.3+2.6*k,2,5),0,Math.PI*2);
      ctx.fillStyle=mau(o.cao,muc); ctx.fill(); ctx.strokeStyle=k>.55 ? '#f0faff' : '#061426';ctx.stroke();
    }
  }
  // Mốc đường luôn dùng cao độ gốc, kể cả khi thang màu chuyển sang độ chênh.
  ctx.font='bold 12px system-ui'; ctx.textAlign='center';
  for (const [i,o] of data.moc.entries()) {
    const a=px(o.x), b=py(o.z);
    if (a<0 || a>w || b<0 || b>h) continue;
    const dx=kep(a,49,w-49),dy=b<68 ? b+34 : b-34;
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(dx,dy);ctx.strokeStyle='#e7f3ff';ctx.lineWidth=1.3;ctx.stroke();
    ctx.fillStyle='#071729';ctx.beginPath();ctx.roundRect(dx-46,dy-13,92,26,7);ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff';ctx.fillText((i?'Cao  ':'Thấp  ')+met(o.cao),dx,dy+4);
    ctx.beginPath();ctx.arc(a,b,5,0,Math.PI*2);ctx.fillStyle=mau(o.cao,null);ctx.fill();ctx.stroke();
  }
  if (chon) {
    const a=px(chon.x), b=py(chon.z);
    ctx.beginPath();ctx.arc(a,b,10,0,Math.PI*2);
    ctx.lineWidth=5;ctx.strokeStyle='#09192b';ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(a,b,2,0,Math.PI*2);ctx.fill();
  }
  ctx.font='11px system-ui';ctx.textAlign='left';ctx.fillStyle='#d1dfed';ctx.strokeStyle='#d1dfed';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(17,h-18);ctx.lineTo(17,h-13);ctx.lineTo(17+buoc*k,h-13);ctx.lineTo(17+buoc*k,h-18);ctx.stroke();
  ctx.fillText(buoc+' m',17,h-23);
}

export default function LuoiCaoDo({data, muc, hienLo, hienGa, chon, datChon, den}) {
  const ref=useRef(null), tro=useRef(new Map()), keo=useRef(false);
  const [size,setSize]=useState({w:1,h:1});
  const [cam,setCam]=useState({x:data.x,z:data.z,zoom:1});
  const hinh=useMemo(()=>duongVe(data),[data]);
  useLayoutEffect(()=>{
    const r=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));
    r.observe(ref.current);
    return ()=>r.disconnect();
  },[]);
  useEffect(()=>{
    if (den) setCam({x:den.x,z:den.z,zoom:5});
  },[den]);
  const {w,h}=size, fit=Math.max(.001,Math.min(w/(data.rong*1.12),h/(data.dai*1.19)));
  const k=fit*cam.zoom;
  useLayoutEffect(()=>{
    ve(ref.current,data,hinh,{w,h,k,...cam},muc,hienLo,hienGa,chon);
  },[w,h,k,cam,data,hinh,muc,hienLo,hienGa,chon]);
  const diem=e=>{
    const r=ref.current.getBoundingClientRect();
    return [e.clientX-r.left-w/2,e.clientY-r.top-h/2];
  };
  function dich(factor,a=0,b=0,u=a,v=b) {
    setCam(c=>{
      const zoom=kep(c.zoom*factor,1,96);
      if (zoom===1) return {x:data.x,z:data.z,zoom};
      const x=c.x+(a/c.zoom-u/zoom)/fit, z=c.z+(b/c.zoom-v/zoom)/fit;
      return {x:kep(x,data.x-data.rong/2,data.x+data.rong/2),z:kep(z,data.z-data.dai/2,data.z+data.dai/2),zoom};
    });
  }
  function bat(e) {
    if (e.button!==0) return;
    ref.current.setPointerCapture(e.pointerId);
    const p=diem(e);
    tro.current.set(e.pointerId,{p,dau:p});
    keo.current=tro.current.size>1;
  }
  function di(e) {
    const t=tro.current.get(e.pointerId);
    if (!t) return;
    const [u,v]=diem(e), [a,b]=t.p;
    if (!keo.current && Math.hypot(u-t.dau[0],v-t.dau[1])<4) return;
    keo.current=true;
    const khac=[...tro.current.values()].find(o=>o!==t);
    if (khac) {
      const [x,z]=khac.p;
      dich(Math.hypot(u-x,v-z)/Math.max(1,Math.hypot(a-x,b-z)),(a+x)/2,(b+z)/2,(u+x)/2,(v+z)/2);
    } else dich(1,a,b,u,v);
    t.p=[u,v];
  }
  function nha(e) {
    if (!tro.current.delete(e.pointerId) || keo.current) return;
    const [a,b]=diem(e), x=cam.x+a/k, z=cam.z+b/k;
    const moc=data.moc.find(o=>Math.hypot(x-o.x,z-o.z)*k<10);
    datChon(moc ?? traCaoDo(data,x,z,hienLo,hienGa ? 7/k : 0));
  }
  return <section className="cd-map">
    <div className="cd-nen">
      <canvas ref={ref} aria-label="Bản đồ cao độ Sông Khoai" onWheel={e=>dich(Math.exp(-kep(e.deltaY,-240,240)*.002),...diem(e))}
        onPointerDown={bat} onPointerMove={di} onPointerUp={nha}
        onLostPointerCapture={e=>tro.current.delete(e.pointerId)} />
      <span className="cd-bac" aria-label="Hướng Bắc">B<svg viewBox="0 0 20 24" fill="currentColor"><path d="M10 0 1 23l9-5Z"/><path opacity=".45" d="M10 0 19 23l-9-5Z"/></svg></span>
      <div className="cd-zoom">
        <button onClick={()=>dich(1.65)} aria-label="Phóng to">+</button>
        <button onClick={()=>dich(1/1.65)} aria-label="Thu nhỏ">−</button>
        <button onClick={()=>dich(0)} aria-label="Xem toàn khu" title="Xem toàn khu">⛶</button>
      </div>
    </div>
    <footer>
      <div className="cd-scale">{(muc==null ? bacCao : bacNuoc).map(([tu,c],i)=><span key={c} style={{borderColor:c}}>
        {i===0 ? (muc==null ? '< 2,05' : '≥ mốc') : (muc==null ? '≥ '+met(tu).slice(0,-2) : '≥ '+tu)}
      </span>)}</div>
      <div className="cd-chuthich"><b>{muc==null?'Cao độ IFC (m)':'Thấp hơn mực nước (cm)'}</b>
        <span><i/>Kênh, hồ</span><span><i/>Thiếu dữ liệu</span>
      </div>
    </footer>
  </section>;
}
