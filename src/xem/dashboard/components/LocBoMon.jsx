import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { NHAN_BO_MON_TS } from '../../tai-san.js';
import { boMonHienTheoCheDo, demBoMon, nhanNutBoMon } from '../tai-san.js';
import { fmtSo } from '../logic.js';

/**
 * Bộ lọc bộ môn dạng nút thả chọn nhiều (thay dải chip): nhãn nút = 'Tất cả bộ môn' | tên | 'n bộ môn'. `chon` = Set hiệu lực (đã bỏ nhóm
 * ẩn theo chế độ nhìn), `onBat(b)` bật / tắt một nhóm, `onXoa()` về tất cả. Đóng khi bấm / chạm ngoài hoặc Esc (Esc chỉ đóng danh sách:
 * preventDefault, main.js bỏ qua). Danh sách nằm trong panel (position tuyệt đối), chiều cao tối đa = chỗ còn lại của panel → không bị cắt.
 */
export default function LocBoMon({ ds, cheDoNhin, chon, onBat, onXoa }) {
  const [mo, setMo] = useState(false);
  const [toiDa, setToiDa] = useState(null);
  const goc = useRef(null), nut = useRef(null);
  const dem = demBoMon(ds, cheDoNhin);

  useEffect(() => {
    if (!mo) return undefined;
    const ngoai = (e) => { if (!goc.current?.contains(e.target)) setMo(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); setMo(false); nut.current?.focus(); } };
    document.addEventListener('pointerdown', ngoai);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);

  // chỗ còn lại dưới nút trong panel (panel cắt phần tràn) → danh sách cuộn bên trong thay vì bị cắt
  useLayoutEffect(() => {
    if (!mo) { setToiDa(null); return; }
    const p = goc.current?.closest('.db-panel')?.getBoundingClientRect(), n = nut.current?.getBoundingClientRect();
    if (p && n) setToiDa(Math.max(120, Math.floor(p.bottom - n.bottom - 4 - 14)));
  }, [mo, cheDoNhin]);

  return (
    <div className="db-ts-bm" ref={goc}>
      <button ref={nut} type="button" className={`db-ts-bm__nut${chon.size > 0 ? ' co-chon' : ''}${mo ? ' is-mo' : ''}`}
        aria-haspopup="listbox" aria-expanded={mo} aria-label={`Lọc theo bộ môn: ${nhanNutBoMon(chon)}`} onClick={() => setMo((v) => !v)}>
        <span className="db-ts-bm__nhan">{nhanNutBoMon(chon)}</span>
        <span className={`db-ts-bm__mt${mo ? ' is-mo' : ''}`}><Icon ten="mui-ten-xuong" size={14} /></span>
      </button>
      {mo ? (
        <div className="db-ts-bm__ds" role="listbox" aria-multiselectable="true" aria-label="Bộ môn" style={toiDa ? { maxHeight: toiDa } : undefined}>
          <button type="button" role="option" aria-selected={chon.size === 0} className={`db-ts-bm__o db-ts-bm__o--tat${chon.size === 0 ? ' is-chon' : ''}`} onClick={onXoa}>
            <span className="db-ts-bm__hop">{chon.size === 0 ? <Icon ten="tick" size={12} /> : null}</span>
            <span className="db-ts-bm__ten">Tất cả bộ môn</span>
          </button>
          {boMonHienTheoCheDo(cheDoNhin).map((b) => (
            <button key={b} type="button" role="option" aria-selected={chon.has(b)} data-bo-mon={b} className={`db-ts-bm__o${chon.has(b) ? ' is-chon' : ''}`} onClick={() => onBat(b)}>
              <span className="db-ts-bm__hop">{chon.has(b) ? <Icon ten="tick" size={12} /> : null}</span>
              <span className="db-ts-bm__ten">{NHAN_BO_MON_TS[b] ?? b}</span>
              <span className="db-ts-bm__so">{fmtSo(dem[b] ?? 0, 0)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
