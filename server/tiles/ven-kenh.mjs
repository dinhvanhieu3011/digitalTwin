// Lý trình và mặt cắt của kè đã nằm trong gói nước. Chỉ ghi thêm bề rộng
// trồng được (cm), dấu dương ở bờ sát đường và vị trí cửa xả đã thi công.
export function duLieuVenKe(ke, pho, taiSan) {
  const ketQua=new Map(), doan=[];
  for (const [ten,ds] of ke) {
    const ven={le:[], xa:[]};
    ketQua.set(ten,ven);
    for (let i=0;i<ds.length;i+=11) {
      const x=ds[i]/100, z=ds[i+1]/100, dx=ds[i+5]/100-x, dz=ds[i+6]/100-z;
      const dai=Math.hypot(dx,dz);
      if (dai<.1) { ven.le.push(0); continue; }
      const nx=dz/dai, nz=-dx/dai; // từ mép nước về phía đất
      const diem=(t,d)=>[x+t*dx+nx*d,z+t*dz+nz*d];
      const ganDuong=[.12,.5,.88].some(t=>[.3,1.5,3.5,6].some(d=>pho.nhua.tai(...diem(t,d))));
      let rong=1;
      // Lấy bề rộng nhỏ nhất dọc mảnh, chừa cả khoảng trống cho bó vỉa.
      for (const d of [.45,.7,.95,1.2,1.5,1.85]) {
        const trong=[.03,.18,.34,.5,.66,.82,.97].every(t=>{
          const [u,v]=diem(t,d), h=((1-t)*ds[i+4]+t*ds[i+9])/100;
          return !pho.mat.tai(u,v) && !pho.nhua.tai(u,v) && !pho.he.tai(u,v) && Math.abs(pho.cao(u,v)-h)<.17;
        });
        if (!trong) break;
        rong=Math.round(d*100);
      }
      ven.le.push(ganDuong ? rong : -rong);
      if (dai>3) doan.push({x,z,dx,dz,dai,ven,k:i/11});
    }
  }
  for (const m of taiSan) {
    if (m.l!=='cua-xa' || m.t!=='CuaXa_D1000' || m.s!=='da-lam' || !m.v) continue;
    const [x,y]=m.v;
    let gan=null, min=2.4;
    for (const r of doan) {
      const u=x-r.x, v=-y-r.z;
      const t=(u*r.dx+v*r.dz)/(r.dai*r.dai);
      if (Math.min(t,1-t)*r.dai<1.4) continue;
      const d=Math.abs(u*r.dz-v*r.dx)/r.dai;
      if (d<min) { gan={r,t}; min=d; }
    }
    if (gan) gan.r.ven.xa.push([gan.r.k,Math.round(gan.t*10000)]);
  }
  return ketQua;
}
