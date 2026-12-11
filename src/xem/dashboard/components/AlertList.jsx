import { useState } from 'react';
import Panel from './Panel.jsx';
import Icon from './Icon.jsx';
import Seg from './Seg.jsx';
import { MUC_DO } from '../logic.js';
import { demTheoMucDo, locCanhBao, caTrucCua } from '../tong-quan.js';

const NHAN = { khan: 'Khẩn', 'canh-bao': 'Cảnh báo', 'theo-doi': 'Theo dõi' };

function The({ c, moRong: muonMo }) {
  const moRong = muonMo && Array.isArray(c.tinHieu);
  const mau = MUC_DO[c.mucDo] ?? MUC_DO['theo-doi'];
  return (
    <div className="db-cb" style={moRong ? { background: `${mau}12`, borderColor: `${mau}59` } : undefined}>
      <div className="db-cb__dau">
        <span className="db-cb__nhan" style={{ color: mau, borderColor: `${mau}55`, background: `${mau}22` }}>
          <span className="db-cham" style={{ background: mau }} />{NHAN[c.mucDo] ?? c.mucDo}
        </span>
        <span className="db-cb__ph">{c.phanHe}</span>
        <span className="db-cb__co" />
        <span className="db-cb__ph">{c.gio}</span>
      </div>
      <span className="db-cb__td">{c.tieuDe}</span>
      {c.moTa ? <span className="db-cb__mt">{c.moTa}</span> : null}
      {moRong ? (
        <>
          <div className="db-cb__th">
            {c.tinHieu.map((t, i) => (
              <span className="db-cb__t" key={i}>
                <span style={{ color: MUC_DO[t.mucDo] ?? MUC_DO['theo-doi'], display: 'flex' }}><Icon ten={t.icon} size={13} /></span>
                <span>{t.text}</span>
              </span>
            ))}
          </div>
          <div className="db-cb__nut">
            <button type="button" className="db-nut db-nut--chinh is-mo" disabled>Mở trong {c.phanHe}</button>
            <button type="button" className="db-nut is-mo" disabled aria-label="Định vị trên bản đồ"><Icon ten="dinh-vi" size={15} /></button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Cảnh báo tích hợp: lọc theo mức; thẻ đầu của danh sách đã lọc mở rộng (tín hiệu + nút mờ); chân "Ca trực" nếu dữ liệu có. */
export default function AlertList({ ds = [], style, className }) {
  const [loc, setLoc] = useState('tat-ca');
  const dem = demTheoMucDo(ds);
  const hien = locCanhBao(ds, loc);
  const ca = caTrucCua(ds);
  const muc = [
    { gia: 'tat-ca', nhan: `Tất cả ${dem['tat-ca']}` },
    { gia: 'khan', nhan: `Khẩn ${dem.khan}` },
    { gia: 'canh-bao', nhan: `Cảnh báo ${dem['canh-bao']}` },
    { gia: 'theo-doi', nhan: `Theo dõi ${dem['theo-doi']}` },
  ];
  return (
    <Panel tieuDe="Cảnh báo tích hợp" phu={`${dem['tat-ca']} đang mở · sắp theo mức ảnh hưởng`} style={style} className={`db-cbl${className ? ` ${className}` : ''}`}>
      <Seg muc={muc} gia={loc} onChange={setLoc} nhan="Lọc cảnh báo" />
      <div className="db-cbl__ds">
        {hien.length ? hien.map((c, i) => <The key={`${c.gio}-${c.tieuDe}`} c={c} moRong={i === 0} />) : <div className="db-cbl__trong">Không có cảnh báo</div>}
      </div>
      {ca ? <div className="db-cbl__ca">{ca}</div> : null}
    </Panel>
  );
}
