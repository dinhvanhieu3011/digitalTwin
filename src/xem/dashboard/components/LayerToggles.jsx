import Panel from './Panel.jsx';
import Toggle from './Toggle.jsx';
import LopNgam from './LopNgam.jsx';
import { MUC_DO } from '../logic.js';

const THAT = [
  { ma: 'lo', ten: 'Ranh lô', mau: MUC_DO['canh-bao'] },
  { ma: 'nha', ten: 'Nhà xưởng', mau: '#7D838B' },
  { ma: 'nhan', ten: 'Nhãn', mau: '#F2B134' },
];
const MO = [
  { ten: 'Cảnh báo trên bản đồ', mau: MUC_DO['canh-bao'] },
  { ten: 'Camera & trạm quan trắc', mau: MUC_DO.tot },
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
 * Lớp hiển thị: 3 lớp thật và các lớp thêm từ trang quản lý (`lopThem`) điều khiển cảnh 3D qua `batLop`; 2 lớp chưa có dữ liệu bị mờ; Mạng ngầm (LopNgam) điều khiển 7 bộ môn.
 * `lopLo === false` → Ranh lô mờ. Thiếu `ngam` → không vẽ phần mạng ngầm.
 */
export default function LayerToggles({ lopBat, lopThem = [], lopLo = true, onBat, ngam, style, className }) {
  return (
    <Panel tieuDe="Lớp hiển thị" phu="Bộ lọc: Vận hành" style={style} className={`db-lopds${className ? ` ${className}` : ''}`}>
      {THAT.map((l) => (
        <Dong key={l.ma} ten={l.ten} mau={l.mau} mo={l.ma === 'lo' && lopLo === false} bat={lopBat?.[l.ma] !== false} onChange={(b) => onBat?.(l.ma, b)} />
      ))}
      {lopThem.map((l) => <Dong key={l.ma} ten={l.ten} mau={l.mau} bat={lopBat?.[l.ma] === true} onChange={(b) => onBat?.(l.ma, b)} />)}
      {MO.map((l) => <Dong key={l.ten} ten={l.ten} mau={l.mau} bat={false} mo />)}
      {ngam ? <LopNgam kieu="nhung" {...ngam} /> : null}
    </Panel>
  );
}
