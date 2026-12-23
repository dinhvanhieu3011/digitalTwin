import Panel from './Panel.jsx';
import Icon from './Icon.jsx';
import { fmtSo } from '../logic.js';

/** Các mạng hạ tầng theo thiết kế: chiều dài, số thiết bị, phần chiều dài đã làm. */
export default function HaTang({ ds = [], style, className }) {
  return (
    <Panel tieuDe="Hạ tầng theo thiết kế" phu={`${ds.length} mạng · IFC`} style={style} className={className}>
      {ds.map((h) => {
        const phan = `${fmtSo(h.daLam * 100, 0)}%`;
        return (
          <div className="db-tt" key={h.ma}>
            <span className="db-tt__bieu"><Icon ten={h.icon} size={16} /></span>
            <span className="db-tt__chu">
              <span className="db-tt__ten">{h.ten}</span>
              <span className="db-tt__d1">{h.dong}</span>
            </span>
            <span className="db-tt__phan" title={`Đã làm khoảng ${phan} chiều dài`}>
              <span className="db-tt__so">{phan}</span>
              <span className="db-tt__thanh"><span style={{ width: phan }} /></span>
            </span>
          </div>
        );
      })}
      <div className="db-tt__ghi">% đã làm: ước tính từ tiến độ đường, chưa có hồ sơ hoàn công.</div>
    </Panel>
  );
}
