import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Vector3} from 'three';
import {bacNuoc,met} from '../cao-do.js';
import {doSau,kichBanNgap,traNgap} from '../../ngap.js';
import {taoMatNgap} from '../../../scene/ngap.js';
import './ngap.css';

export default function Ngap({cauNoi,tt}) {
  const [kb,datKB]=useState(null), [lan,thuLai]=useState(0);
  useEffect(()=>{
    const ac=new AbortController();
    datKB(null);
    fetch(tt.ngapUrl,{signal:ac.signal}).then(r=>{
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }).then(data=>{ if (!ac.signal.aborted) datKB(kichBanNgap(data)); })
      .catch(()=>{ if (!ac.signal.aborted) datKB(false); });
    return ()=>ac.abort();
  },[tt.ngapUrl,lan]);
  if (!kb) return <div className="ng-cho" role="status">
    {kb===false ? <>Không tải được dữ liệu ngập. <button onClick={()=>thuLai(lan+1)}>Thử lại</button></>
      : 'Đang tải mặt đường và cao độ lô…'}
    <button onClick={cauNoi.lenh.dongNgap}>Thoát</button>
  </div>;
  return <DieuKhien kb={kb} cauNoi={cauNoi} tt={tt}/>;
}

function ten(o) {
  return o.ma ? 'Lô '+o.ma : o.lop==='duong' ? 'Mặt đường' : o.lop==='nuoc' ? 'Kênh, hồ' : 'Ngoài vùng dữ liệu';
}
function ketQua(o,muc) {
  const sau=doSau(o.cao,muc);
  if (sau==null) return o.lop==='nuoc' ? 'Chưa có cao độ đáy' : 'Thiếu cao độ';
  return sau>0 ? 'Sâu '+sau+' cm' : o.cao===muc ? 'Ngang mặt nước' : 'Còn '+(o.cao-muc)+' cm tới mặt đất';
}

function toi(stage,o) {
  const lo=o.lop==='lo';
  stage.flyTo({x:o.x,y:-o.z,dist:lo ? 610 : 124,pitch:lo ? 41 : 50,azimuth:-24,
    ms:matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1050});
}

// Ghim theo đúng camera sau mỗi lần vẽ. Không gọi setState khi xoay cảnh.
function ganCanh(cauNoi,kb,ghim,hienTai,datDiem) {
  const v=new Vector3();
  let px,py;
  const stage=cauNoi.lenh.ganNgap({
    cham(ray) {
      const o=traNgap(kb,hienTai.current.muc,ray);
      if (o) datDiem(o);
    },
    chieu() {
      const el=ghim.current;
      if (!el) return;
      // Ở góc toàn khu, tăng độ chính xác bộ đệm chiều sâu để tránh nước
      // nhấp nháy xuyên mái. Chỉ thay mặt cắt gần khi đổi khoảng độ cao.
      const cam=stage.camera;
      const gan=Math.max(near,Math.min(64,Math.floor(cam.position.y/55)));
      if (cam.near!==gan) { cam.near=gan; cam.updateProjectionMatrix(); }
      const {diem:o,muc}=hienTai.current;
      const y=o.lop==='nuoc' ? muc : o.cao==null ? kb.goc : Math.max(muc,o.cao);
      v.set(o.x,(y-kb.goc)/100,o.z).project(stage.camera);
      const x=Math.round((v.x+1)*innerWidth/2), z=Math.round((1-v.y)*innerHeight/2);
      const an=v.z>1 || v.z< -1 || Math.abs(v.x)>1 || Math.abs(v.y)>1;
      if (an!==el.hidden) el.hidden=an;
      if (an || (x===px && z===py)) return;
      px=x; py=z;
      el.style.transform='translate3d('+x+'px,'+z+'px,0)';
      el.style.setProperty('--dich',Math.max(80-x,Math.min(0,innerWidth-x-80))+'px');
    },
  });
  const near=stage.camera.near;
  const mat=taoMatNgap(stage.scene,kb,hienTai.current.muc);
  return {stage,mat,huy(){
    stage.camera.near=near;
    stage.camera.updateProjectionMatrix();
    mat.huy();
  }};
}

function DieuKhien({kb,cauNoi,tt}) {
  const {lenh}=cauNoi;
  const [muc,datMuc]=useState(()=>kb.tai(tt.ngap.muc).muc);
  const [diem,datDiem]=useState(tt.ngap.diem ?? kb.thap);
  const [dang,datDang]=useState(false);
  const ghim=useRef(),canh=useRef(),hienTai=useRef();
  const thongKe=kb.tai(muc), sau=doSau(diem.cao,muc);
  const [lon,lat]=tt.caoDoLL(diem.x,-diem.z);
  const dsLo=useMemo(()=>kb.lo.map((o,i)=><option key={o.ma} value={i}>{o.ma} · {met(o.cao)}</option>),[kb]);
  useLayoutEffect(()=>{
    hienTai.current={diem,muc};
    canh.current?.mat.datMuc(muc);
  },[diem,muc]);
  useLayoutEffect(()=>{
    canh.current=ganCanh(cauNoi,kb,ghim,hienTai,datDiem);
    if (tt.ngap.diem) toi(canh.current.stage,tt.ngap.diem);
    return ()=>{
      lenh.ganNgap(null);
      canh.current.huy();
      canh.current=null;
    };
  },[cauNoi,lenh,kb,tt.ngap]);
  useEffect(()=>{
    if (!dang) return;
    const id=setInterval(()=>{
      if (document.hidden) return;
      const h=hienTai.current.muc+1;
      datMuc(Math.min(h,kb.max));
      if (h>=kb.max) datDang(false);
    },100);
    return ()=>clearInterval(id);
  },[dang,kb]);
  function doi(h) {
    datDang(false);
    datMuc(kb.tai(h).muc);
  }
  function den(o) {
    datDiem(o);
    toi(canh.current.stage,o);
  }
  function phat() {
    if (!dang && muc===kb.max) datMuc(kb.min);
    datDang(!dang);
  }
  const tyLe=100*(muc-kb.min)/(kb.max-kb.min);
  return <section className="ng-3d" aria-label="Mô phỏng ngập 3D">
    <header className="ng-dau">
      <div className="ng-tua">
        <svg viewBox="0 0 32 32" width="32" height="32" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <path d="M3 17q4-4 9 0t9 0t8 0M3 24q4-4 9 0t9 0t8 0M16 14V3m-5 5 5-5 5 5"/>
        </svg>
        <div><strong>Ngập 3D</strong><small>Sông Khoai · So mực nước tĩnh</small></div>
      </div>
      <div className="ng-tong">
        <div><b>{thongKe.soLo}<small> / {kb.lo.length}</small></b><span>Lô công nghiệp dưới mốc</span></div>
        <div><b>{Math.round(thongKe.duong).toLocaleString('vi-VN')} m²</b><span>Mặt đường dưới mốc</span></div>
      </div>
      <button className="ng-dong" onClick={lenh.dongNgap} title="Thoát mô phỏng (Esc)">Thoát <b>×</b></button>
    </header>
    <div className="ng-ghim" ref={ghim} hidden>
      <span><b>{ten(diem)}</b>{sau===0 ? 'Chưa ngập' : ketQua(diem,muc)}</span>
    </div>
    <div className="ng-bang">
      <div className="ng-goc">
        <button onClick={()=>lenh.veToanCanh()}>Toàn khu</button>
        <button onClick={()=>den(kb.thap)}>Đường thấp nhất</button>
        <select aria-label="Đến lô công nghiệp" value={kb.lo.findIndex(o=>o.ma===diem.ma)}
          onChange={e=>{const o=kb.lo[+e.target.value]; if(o) den(o);}}>
          <option value={-1} disabled>Chọn lô theo cao độ</option>{dsLo}
        </select>
        <button aria-pressed={!!tt.anNhaNgap} onClick={()=>cauNoi.set({anNhaNgap:!tt.anNhaNgap})}>
          {tt.anNhaNgap?'Hiện xưởng':'Ẩn xưởng'}
        </button>
      </div>
      <div className="ng-card">
        <div className="ng-thanh">
          <label htmlFor="ng-muc">Mực nước IFC <output>{met(muc)}</output></label>
          <div className="ng-truot">
            <button aria-label="Hạ 1 cm" disabled={muc===kb.min} onClick={()=>doi(muc-1)}>−</button>
            <input id="ng-muc" type="range" min={kb.min} max={kb.max} step={1} value={muc} aria-valuetext={met(muc)}
              style={{'--nuoc':tyLe+'%'}} onChange={e=>doi(+e.target.value)} onPointerDown={()=>datDang(false)}/>
            <button aria-label="Nâng 1 cm" disabled={muc===kb.max} onClick={()=>doi(muc+1)}>+</button>
          </div>
          <button className="ng-phat" onClick={phat} aria-pressed={dang}>
            <span aria-hidden="true">{dang?'Ⅱ':'▶'}</span>{dang?'Tạm dừng':'Tự dâng'}
          </button>
          <button className="ng-dau-lai" title="Đặt lại mực nước và đến đoạn đường thấp nhất" onClick={()=>{doi(kb.min);den(kb.thap);}}>
            <span aria-hidden="true">↺</span> Từ đầu
          </button>
        </div>
        <div className="ng-mau" aria-label="Chú giải độ sâu">
          <b>Độ sâu (cm)</b>
          {bacNuoc.slice(1).map(([v,c],i)=><span key={v}><i style={{background:c}}/>{i===4?'≥ 100':v+'–'+(bacNuoc[i+2][0]-1)}</span>)}
          <span><i style={{background:'#32747d'}}/>Kênh, hồ</span>
        </div>
        <div className="ng-diem" aria-live="off">
          <button onClick={()=>den(diem)} title={'Định vị · '+lat.toFixed(6)+'° B, '+lon.toFixed(6)+'° Đ'}>{ten(diem)} ↗</button>
          <span>{diem.cao!=null && (diem.lop==='lo'?'Nội suy ':'IFC ')+met(diem.cao)}</span>
          <strong>{ketQua(diem,muc)}</strong>
          <span className="ng-goiy">Bấm vào cảnh để đo</span>
        </div>
        <small className="ng-note">Đường theo thiết kế IFC, lô nội suy. Vùng thiếu cao độ để trống. Chưa xét dòng chảy và thoát nước.</small>
      </div>
    </div>
  </section>;
}
