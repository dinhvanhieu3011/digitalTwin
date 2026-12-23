import Panel from './Panel.jsx';
import { dongThongTinLo } from '../dat-dai.js';

/** Thông tin lô đang chọn. `lopLo === false` → băng báo không có lớp lô. */
export default function LotInfo({ loChon, lopLo = true, hienTrangLo, style, className }) {
  const r = loChon ? dongThongTinLo(loChon.ma, loChon.hang, hienTrangLo?.[loChon.ma]) : null;
  return (
    <Panel tieuDe="Thông tin lô đất" style={style} className={`db-li${className ? ` ${className}` : ''}`}>
      {lopLo === false ? <div className="db-li__quyen" role="alert">Bản dựng không có lớp lô đất</div> : null}
      {!r ? (
        <div className="db-li__trong">Bấm một lô trên bản đồ hoặc trong danh sách</div>
      ) : (
        <>
          <div className="db-li__ten">{r.tieuDe}</div>
          {r.phu ? <div className="db-li__phu">{r.phu}</div> : null}
          {r.ghiChu ? <div className="db-li__ghi">{r.ghiChu}</div> : null}
          {r.nhom.map((g) => (
            <div className="db-li__nhom" key={g.ten}>
              <div className="db-li__nt">{g.ten}{g.nguon ? <span className="db-li__mh">{g.nguon}</span> : null}</div>
              {g.dong.map((d) => (
                <div className="db-li__d" key={d.nhan}>
                  <span className="db-li__nhan">{d.nhan}</span>
                  <span className="db-li__gt">{d.gia}</span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}
