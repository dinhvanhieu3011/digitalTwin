import Panel from './Panel.jsx';
import Icon from './Icon.jsx';
import { dongThongTinLo } from '../dat-dai.js';

const MAU = { tot: '#7CC4A0', cam: '#F2A93B' };

/** Thông tin lô đang chọn: phần thật (3D) + phần minh họa (nếu có). `lopLo === false` → băng báo không có quyền. */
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
              <div className="db-li__nt">{g.ten}{g.minhHoa ? <span className="db-li__mh">minh họa</span> : null}</div>
              {g.dong.map((d) => (
                <div className="db-li__d" key={d.nhan}>
                  <span className="db-li__nhan">{d.nhan}</span>
                  <span className="db-li__gt" style={d.mau ? { color: MAU[d.mau] } : undefined}>{d.gia}</span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
      <div className="db-li__co" />
      <div className="db-li__nut">
        <button type="button" className="db-nut db-nut--chinh" disabled aria-disabled="true" title="Chưa làm"><Icon ten="khach-hang" size={15} />Tạo báo giá</button>
        <button type="button" className="db-nut" disabled aria-disabled="true" title="Chưa làm"><Icon ten="khoa" size={15} />Giữ chỗ</button>
      </div>
    </Panel>
  );
}
