import Panel from './Panel.jsx';
import Toggle from './Toggle.jsx';
import { MUC_DO } from '../logic.js';

const THAT = [
  { ma: 'lo', ten: 'Ranh lô', mau: MUC_DO['canh-bao'] },
  { ma: 'nha', ten: 'Nhà xưởng', mau: '#7D838B' },
  { ma: 'xe', ten: 'Xe chạy', mau: MUC_DO['theo-doi'] },
];
const MO = [
  { ten: 'Cảnh báo trên bản đồ', mau: MUC_DO['canh-bao'] },
  { ten: 'Camera & trạm quan trắc', mau: MUC_DO.tot },
  { ten: 'Mạng ngầm', mau: '#8E949C' },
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

/** Lớp hiển thị: 3 lớp thật điều khiển cảnh 3D qua `batLop`; 3 lớp chưa có dữ liệu bị mờ. `lopLo === false` → Ranh lô mờ. */
export default function LayerToggles({ lopBat, lopLo = true, onBat, style, className }) {
  return (
    <Panel tieuDe="Lớp hiển thị" phu="Bộ lọc: Vận hành" style={style} className={`db-lopds${className ? ` ${className}` : ''}`}>
      {THAT.map((l) => (
        <Dong key={l.ma} ten={l.ten} mau={l.mau} mo={l.ma === 'lo' && lopLo === false} bat={lopBat?.[l.ma] !== false} onChange={(b) => onBat?.(l.ma, b)} />
      ))}
      {MO.map((l) => <Dong key={l.ten} ten={l.ten} mau={l.mau} bat={false} mo />)}
    </Panel>
  );
}
