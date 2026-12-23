import Panel from './Panel.jsx';
import Toggle from './Toggle.jsx';
import LopNgam from './LopNgam.jsx';
import { MUC_DO } from '../logic.js';

const THAT = [
  { ma: 'lo', ten: 'Ranh lô', mau: MUC_DO['canh-bao'] },
  { ma: 'nha', ten: 'Công trình', mau: '#7D838B' },
  { ma: 'nhan', ten: 'Nhãn', mau: '#F2B134' },
];

function Dong({ ten, mau, bat, onChange, mo }) {
  return (
    <div className={`db-lop${mo ? ' is-mo' : ''}`}>
      <span className="db-lop__o" style={{ background: mau }} />
      <span className="db-lop__ten">{ten}</span>
      <Toggle bat={bat} onChange={onChange} nhan={ten} mo={mo} />
    </div>
  );
}

/**
 * Lớp hiển thị: 3 lớp thật và các lớp thêm từ trang quản lý (`lopThem`) điều khiển cảnh 3D qua `batLop`; Mạng ngầm (LopNgam) điều khiển 7 bộ môn
 * và các lớp thêm được đánh dấu là lớp ngầm (`ngam`).
 * `lopLo === false` → Ranh lô mờ. Thiếu `ngam` → không vẽ phần mạng ngầm.
 */
export default function LayerToggles({ lopBat, lopThem = [], lopLo = true, onBat, ngam, style, className }) {
  return (
    <Panel tieuDe="Lớp hiển thị" style={style} className={`db-lopds${className ? ` ${className}` : ''}`}>
      {THAT.map((l) => (
        <Dong key={l.ma} ten={l.ten} mau={l.mau} mo={l.ma === 'lo' && lopLo === false} bat={lopBat?.[l.ma] !== false} onChange={(b) => onBat?.(l.ma, b)} />
      ))}
      {lopThem.filter((l) => !l.ngam).map((l) => <Dong key={l.ma} ten={l.ten} mau={l.mau} bat={lopBat?.[l.ma] === true} onChange={(b) => onBat?.(l.ma, b)} />)}
      {ngam ? <LopNgam kieu="nhung" lopThem={lopThem} lopBat={lopBat} onBat={onBat} {...ngam} /> : null}
    </Panel>
  );
}
