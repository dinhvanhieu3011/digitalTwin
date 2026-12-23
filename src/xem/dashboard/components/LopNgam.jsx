import { useState } from 'react';
import Panel from './Panel.jsx';
import Toggle from './Toggle.jsx';
import { BO_MON } from '../../che-do-nhin.js';

function Dong({ ten, mau, bat, onChange, mo }) {
  return (
    <div className={`db-lop${mo ? ' is-mo' : ''}`} title={mo ? 'Bản dựng không có bộ môn này' : undefined}>
      <span className="db-lop__o" style={{ background: mau }} />
      <span className="db-lop__ten">{ten}</span>
      <Toggle bat={bat} onChange={onChange} nhan={ten} mo={mo} />
    </div>
  );
}

function Ruot({ lopNgam, quyHoach, haTang, them, lopBat, onBat, onBatLop, onBatQuyHoach }) {
  const co = new Set([...(haTang?.boMon ?? []), ...(haTang?.quyHoach ?? [])]);
  const coQuyHoach = (haTang?.quyHoach?.length ?? 0) > 0;
  return (
    <>
      {BO_MON.map((b) => (
        <Dong key={b.ma} ten={b.nhan} mau={b.mau} mo={!co.has(b.ma)} bat={lopNgam?.[b.ma] === true} onChange={(bat) => onBatLop?.(b.ma, bat)} />
      ))}
      {them.map((l) => <Dong key={`them-${l.ma}`} ten={l.ten} mau={l.mau} bat={lopBat?.[l.ma] === true} onChange={(b) => onBat?.(l.ma, b)} />)}
      <div className="db-lop db-lop--qh">
        <span className="db-lop__ten">Hiện phần theo quy hoạch</span>
        <Toggle bat={quyHoach === true} onChange={(bat) => onBatQuyHoach?.(bat)} nhan="Hiện phần theo quy hoạch" mo={!coQuyHoach} />
      </div>
    </>
  );
}

/**
 * Mạng ngầm: 7 bộ môn (ô màu + nhãn + công tắc), các lớp ngầm thêm từ trang quản lý (`lopThem` có `ngam`, bật tắt qua `lopBat` / `onBat` như mọi lớp thêm), và công tắc
 * "Hiện phần theo quy hoạch". Bộ môn không có trong bản dựng thì mờ.
 * Bật một bộ môn chỉ thêm lớp, không đổi chế độ nhìn (việc đó là của cầu nối).
 * Thu gọn được (mặc định gọn: chỉ dòng "Mạng ngầm · n/7 bật"; có lớp thêm thì tính cả). `kieu`: 'nhung' = mục trong panel khác (Lớp hiển thị); 'panel' = panel riêng.
 */
export default function LopNgam({ kieu = 'nhung', lopNgam, quyHoach, haTang, lopThem = [], lopBat, onBat, onBatLop, onBatQuyHoach, style, className }) {
  const [mo, setMo] = useState(false);
  const them = lopThem.filter((l) => l.ngam);
  const ruot = <Ruot lopNgam={lopNgam} quyHoach={quyHoach} haTang={haTang} them={them} lopBat={lopBat} onBat={onBat} onBatLop={onBatLop} onBatQuyHoach={onBatQuyHoach} />;
  const bat = BO_MON.filter((b) => lopNgam?.[b.ma] === true).length + them.filter((l) => lopBat?.[l.ma] === true).length;
  const gap = (
    <button type="button" className="db-ln__gap" aria-expanded={mo} aria-label={mo ? 'Thu gọn mạng ngầm' : 'Mở mạng ngầm'} onClick={() => setMo((v) => !v)}>
      {kieu === 'nhung' ? <span className="db-ln__td">Mạng ngầm</span> : null}
      <span className="db-ln__dem">{bat}/{BO_MON.length + them.length} bật</span>
      <span className="db-ln__mui" aria-hidden="true">{mo ? '▾' : '▸'}</span>
    </button>
  );
  if (kieu === 'nhung') {
    return (
      <div className={`db-ln db-ln--nhung${className ? ` ${className}` : ''}`} style={style}>
        {gap}
        {mo ? ruot : null}
      </div>
    );
  }
  return (
    <Panel tieuDe="Mạng ngầm" style={style} className={`db-ln db-ln--panel${mo ? ' is-mo' : ''}${className ? ` ${className}` : ''}`}>
      {gap}
      {mo ? ruot : null}
    </Panel>
  );
}
