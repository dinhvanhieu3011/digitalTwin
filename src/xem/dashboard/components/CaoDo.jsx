import {useEffect, useMemo, useState} from 'react';
import {phanTich, met, chenh} from '../cao-do.js';
import LuoiCaoDo from './LuoiCaoDo.jsx';
import './cao-do.css';

export default function CaoDo({url,toLL,toiCanh,moNgap}) {
  const [data,setData]=useState(null);
  const [lan,thuLai]=useState(0);
  useEffect(()=>{
    const ac=new AbortController();
    setData(null);
    fetch(url,{signal:ac.signal}).then(res=>{
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    }).then(phanTich).then(o=>{if (!ac.signal.aborted) setData(o);})
      .catch(()=>{if (!ac.signal.aborted) setData(false);});
    return ()=>ac.abort();
  },[url,lan]);
  if (data===false) return <p role="alert">Không tải được dữ liệu cao độ. <button onClick={()=>thuLai(lan+1)}>Thử lại</button></p>;
  if (!data) return <p role="status">Đang tải cao độ đường và lô đất…</p>;
  return <BanDo data={data} toLL={toLL} toiCanh={toiCanh} moNgap={moNgap} />;
}

const ten={duong:'Mặt đường IFC',lo:'Lô đất',ga:'Mặt hố ga thoát mưa',nuoc:'Kênh, hồ',trong:'Ngoài lớp dữ liệu'};
const tienDo={'da-lam':'Đã thi công','dang-lam':'Đang thi công','chua-lam':'Chưa thi công'};
function Diem({toLL,chon,muc,toiCanh}) {
  const {x,z,lop,cao,ma,tt}=chon;
  const [lon,lat]=toLL(x,-z);
  const h=chon.biChe ? null : chenh(cao,muc);
  return <div className="cd-diem" aria-live="polite">
    <div className="cd-hang"><b>{ma ? 'Lô '+ma : ten[lop]}</b>
      {toiCanh && !chon.biChe && <button onClick={()=>toiCanh(x,z)}>Xem 3D ↗</button>}
    </div>
    <strong>{met(cao)}</strong>
    {h!=null && <span className="cd-lech">{h===0 ? 'Bằng mực nước' : (h>0?'Thấp hơn ':'Cao hơn ')+Math.abs(h)+' cm'}</span>}
    <div>{lop==='lo' ? chon.loai+(cao==null?'':' · Nội suy') :
      lop==='ga' ? 'Hồ sơ IFC · '+(tienDo[tt] ?? 'Chưa rõ tiến độ') :
      lop==='nuoc' ? 'Chưa có mực nước quan trắc' : lop==='duong' ? 'Trung bình mảnh thiết kế' : ''}</div>
    {chon.biChe ? <div>Điểm đại diện bị lớp khác che. Chưa so mực nước tại đây.</div> :
      <div className="cd-toado">{lat.toFixed(6)}° B &nbsp; {lon.toFixed(6)}° Đ</div>}
  </div>;
}

function BanDo({data,toLL,toiCanh,moNgap}) {
  const [chon,datChon]=useState(data.moc[0]), [den,datDen]=useState(null);
  const [nuoc,batNuoc]=useState(false), [muc,datMuc]=useState(Math.round(data.caoDoGoc*100));
  const [hienLo,batLo]=useState(true), [hienGa,batGa]=useState(false);
  const [tim,datTim]=useState('');
  const [tang,datTang]=useState(true);
  const ds=useMemo(()=>data.lo.filter(o=>!o.biChe && o.cao!=null && o.ma.startsWith('CN-'))
    .sort((a,b)=>tang ? a.cao-b.cao : b.cao-a.cao),[data,tang]);
  const duoi=nuoc ? ds.filter(o=>o.cao<muc) : ds;
  const diem=nuoc ? muc : null;
  function toi(o) {
    datChon(o);
    datDen({x:o.x,z:o.z});
  }
  function timLo(ma) {
    datTim(ma);
    const o=data.lo.find(l=>l.ma.toLocaleLowerCase()===ma.trim().toLocaleLowerCase());
    if (o) { batLo(true); toi(o); }
  }
  return <div className="cd-than">
    <LuoiCaoDo data={data} muc={diem} hienLo={hienLo} hienGa={hienGa} chon={chon} datChon={datChon} den={den}/>
    <aside>
      <div className="cd-chedo">
        <button aria-pressed={!nuoc} onClick={()=>batNuoc(false)}>Cao độ</button>
        <button aria-pressed={nuoc} onClick={()=>batNuoc(true)}>So mực nước</button>
      </div>
      {nuoc && <section className="cd-nuoc">
        <div className="cd-hang"><label htmlFor="cd-muc">Mực nước giả định</label><output>{met(muc)}</output></div>
        <input type="range" id="cd-muc" value={muc} min={data.min} max={data.max}
          step={1} aria-valuetext={met(muc)} onChange={e=>datMuc(+e.target.value)} />
        <div className="cd-hang"><span>{met(data.min)}</span><span>{met(data.max)}</span></div>
        <div><b>{duoi.length}/{ds.length}</b> lô công nghiệp nội suy và <b>{data.ga.filter(o=>o.cao<muc).length}/{data.ga.length}</b> mặt hố ga thấp hơn mốc.</div>
        <p>So sánh tĩnh cùng mốc IFC. Chưa xét dòng chảy, bờ chắn hay thoát nước. Chưa thể kết luận có ngập.</p>
        {moNgap && <button onClick={()=>moNgap(muc,chon && ['lo','duong'].includes(chon.lop) && !chon.biChe ? chon : null)}>
          Mô phỏng ngập 3D ở {met(muc)} ↗
        </button>}
      </section>}
      <div className="cd-moc">
        {data.moc.map((o,i)=><button key={i} onClick={()=>toi(o)}>
          {i?'Đường cao nhất':'Đường thấp nhất'}<strong>{met(o.cao)} <small>↗</small></strong>
        </button>)}
      </div>
      <div className="cd-lop">
        <label><input type="checkbox" checked={hienLo} onChange={e=>{
          batLo(e.target.checked);
          if (chon?.lop==='lo') datChon(null);
        }}/>Lô nội suy</label>
        <label><input type="checkbox" checked={hienGa} onChange={e=>{
          batGa(e.target.checked);
          if (chon?.lop==='ga') datChon(null);
        }}/>Hố ga mưa</label>
      </div>
      <input className="cd-tim" type="search" list="cd-ma" placeholder="Tìm theo mã lô" aria-label="Tìm theo mã lô" value={tim}
        onChange={e=>timLo(e.target.value)} onKeyDown={e=>{if(e.key==='Enter') timLo(tim);}} />
      <datalist id="cd-ma">{data.lo.map(o=><option key={o.ma} value={o.ma}>{met(o.cao)}</option>)}</datalist>
      {tim && !data.lo.some(l=>l.ma.toLowerCase().includes(tim.trim().toLowerCase())) && <span>Không có mã lô phù hợp.</span>}
      {chon && <Diem toLL={toLL} chon={chon} muc={diem} toiCanh={toiCanh}/>}
      <div className="cd-goiy">Chạm bản đồ để tra cao độ. Phóng to rồi kéo để xem chi tiết.</div>
      <section className="cd-bang">
        <div className="cd-hang"><b>{nuoc?'Lô CN dưới mốc':'Lô công nghiệp'} ({duoi.length})</b>
          <button onClick={()=>datTang(!tang)}>{tang?'Thấp trước ↑':'Cao trước ↓'}</button>
        </div>
        <div className="cd-ds">{duoi.map(o=><button key={o.ma} aria-pressed={chon?.ma===o.ma} onClick={()=>timLo(o.ma)}>
          <span>{o.ma}</span><span>{met(o.cao)}</span>{nuoc && <span>Thấp hơn {muc-o.cao} cm</span>}
        </button>)}</div>
      </section>
      <details>
        <summary>Nguồn và giới hạn · v{data.rev}</summary>
        <p>Đường lấy trung bình cao độ thiết kế từng mảnh IFC. Mặt hố ga lấy từ hồ sơ thoát mưa, gồm cả hạng mục chưa thi công.</p>
        <p>Lô đất {data.nguonLo}. Mỗi lô dùng một giá trị ước tính. Bảng chỉ thống kê đất công nghiệp và kho bãi. Bỏ trống vùng thiếu số liệu hoặc không phân biệt được với độ cao mặc định.</p>
        <p>Chưa có địa hình khảo sát liên tục. Độ trũng của kênh trên cảnh 3D chỉ để minh họa. Các giá trị làm tròn đến cm.</p>
      </details>
    </aside>
  </div>;
}
