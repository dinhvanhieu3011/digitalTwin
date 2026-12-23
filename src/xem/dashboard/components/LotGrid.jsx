import Panel from './Panel.jsx';
import { fmtSo } from '../logic.js';
import { MAT_BANG } from '../dat-dai.js';

/** Danh sách lô chưa xây: thẻ ngang cuộn được; thẻ đang chọn viền #5BA3F5. `onChon(ma)` do DatDai quyết định (chọn + bay tới). */
export default function LotGrid({ ds = [], maChon = null, onChon, style, className }) {
  return (
    <Panel tieuDe="Lô chưa xây" phu={`${ds.length} lô · xem trên ảnh vệ tinh`} style={style} className={`db-lg${className ? ` ${className}` : ''}`}>
      {ds.length === 0 ? <div className="db-lg__trong">Không có lô nào khớp bộ lọc</div> : (
        <div className="db-lg__ds">
          {ds.map((l) => (
            <button type="button" key={l.ma} className={`db-lt${l.ma === maChon ? ' is-chon' : ''}`} data-ma={l.ma} aria-pressed={l.ma === maChon} onClick={() => onChon?.(l.ma)}>
              <span className="db-lt__dau"><span className="db-lt__ma">{l.ma}</span><span className="db-lt__ha">{fmtSo(l.ha, 2)} ha</span></span>
              <span className={`db-lt__mt${l.matBang === 'da-san-lap' ? ' is-san' : ''}`}>{MAT_BANG[l.matBang]}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}
