import Panel from './Panel.jsx';
import Icon from './Icon.jsx';
import Sparkline from './Sparkline.jsx';
import { MUC_DO } from '../logic.js';

/** Trạng thái các phân hệ: mỗi dòng biểu tượng + chấm mức độ + 2 dòng chữ + sparkline cùng màu. */
export default function StatusList({ ds = [], style, className }) {
  return (
    <Panel tieuDe="Trạng thái hệ thống" phu={`${ds.length} phân hệ · minh họa`} style={style} className={className}>
      {ds.map((h) => {
        const mau = MUC_DO[h.mucDo] ?? MUC_DO['theo-doi'];
        return (
          <div className="db-tt" key={h.ma}>
            <span className="db-tt__bieu" style={{ color: mau }}><Icon ten={h.icon} size={16} /></span>
            <span className="db-tt__chu">
              <span className="db-tt__ten">{h.ten}<span className="db-cham" style={{ background: mau }} /></span>
              <span className="db-tt__d1">{h.dong1}</span>
              <span className="db-tt__d2">{h.dong2}</span>
            </span>
            <Sparkline values={Array.isArray(h.chuoi) ? h.chuoi : []} mau={mau} nhan={`Xu hướng ${h.ten}`} />
          </div>
        );
      })}
    </Panel>
  );
}
