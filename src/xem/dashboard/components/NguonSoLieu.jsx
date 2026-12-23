import Panel from './Panel.jsx';
import { NGUON_SO_LIEU } from '../tong-quan.js';

/** Số liệu trên trang lấy từ đâu: có hồ sơ, còn phải xác nhận, chưa có. */
export default function NguonSoLieu({ style, className }) {
  return (
    <Panel tieuDe="Nguồn số liệu" style={style} className={`db-ng${className ? ` ${className}` : ''}`}>
      {NGUON_SO_LIEU.map((n) => (
        <div className="db-li__nhom" key={n.ma}>
          <div className="db-li__nt"><span className="db-cham" style={{ background: n.mau }} />{n.ten}</div>
          {n.muc.map(([ten, nguon]) => (
            <div className="db-li__d" key={ten}>
              <span className="db-ng__ten">{ten}</span>
              {nguon ? <span className="db-li__nhan db-ng__tu">{nguon}</span> : null}
            </div>
          ))}
        </div>
      ))}
    </Panel>
  );
}
