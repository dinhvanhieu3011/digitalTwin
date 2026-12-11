import Panel from './Panel.jsx';
import Icon from './Icon.jsx';
import { theLoTrong } from '../dat-dai.js';

const BIEU = { dien: 'dien', nuoc: 'nuoc', nuocThai: 'thoat-nuoc' };

/** Danh sách lô trống: thẻ ngang cuộn được; thẻ đang chọn viền #5BA3F5. `onChon(ma)` do DatDai quyết định (chọn + bay tới). */
export default function LotGrid({ ds = [], maChon = null, onChon, style, className }) {
  return (
    <Panel tieuDe="Lô trống sẵn sàng cho thuê" phu={`${ds.length} lô · sắp theo mức sẵn sàng hạ tầng`} style={style} className={`db-lg${className ? ` ${className}` : ''}`}>
      {ds.length === 0 ? <div className="db-lg__trong">Không có lô nào khớp bộ lọc</div> : (
        <div className="db-lg__ds">
          {ds.map((l) => {
            const t = theLoTrong(l);
            return (
              <button type="button" key={t.ma} className={`db-lt${t.ma === maChon ? ' is-chon' : ''}`} data-ma={t.ma} aria-pressed={t.ma === maChon} onClick={() => onChon?.(t.ma)}>
                <span className="db-lt__dau"><span className="db-lt__ma">{t.ma}</span><span className="db-lt__ha">{t.ha}</span></span>
                <span className="db-lt__mt">{t.mota}</span>
                <span className="db-lt__ss">
                  {t.sanSang.map((s) => (
                    <span key={s.khoa} className={`db-lt__b${s.san ? ' is-san' : ''}`} title={`${s.nhan}: ${s.san ? 'sẵn sàng' : 'cần điều chỉnh'}`}><Icon ten={BIEU[s.khoa]} size={14} /></span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
