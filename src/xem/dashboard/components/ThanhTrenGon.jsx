import { useEffect, useRef, useState } from 'react';
import { PHAN_HE } from '../logic.js';

/** Menu thả: [mo, datMo, ref gốc]; bấm / chạm ngoài gốc hoặc Esc → đóng (Esc chỉ đóng menu: preventDefault, main.js bỏ qua). */
function useMenuTha() {
  const [mo, setMo] = useState(false);
  const goc = useRef(null);
  useEffect(() => {
    if (!mo) return undefined;
    const ngoai = (e) => { if (!goc.current?.contains(e.target)) setMo(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); setMo(false); } };
    document.addEventListener('pointerdown', ngoai);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);
  return [mo, setMo, goc];
}

/**
 * Thanh trên gọn (khung kiểu bảng): biểu trưng + tên rút gọn, nút "☰ Phân hệ" (menu: phân hệ đã làm bấm được, còn lại mờ như ở k2520),
 * nút ⚙ mở công cụ cảnh (`congCu`: Nền, Giờ, Toàn cảnh). Không có đồng hồ. `laMan(m)`: phân hệ có màn.
 */
export default function ThanhTrenGon({ logo, ten, phanHe, laMan, onChon, congCu, trinhDien }) {
  const [moPh, setMoPh, gocPh] = useMenuTha();
  const [moCc, setMoCc, gocCc] = useMenuTha();
  return (
    <>
      <div className="db-brand db-brand--gon">
        {logo}
        <span className="db-brand__ten">{ten}</span>
      </div>
      <div className="db-top__sep" />
      <div className="db-gon__menu" ref={gocPh}>
        <button type="button" className={`db-nav__m db-gon__ph${moPh ? ' is-mo' : ''}`} aria-expanded={moPh} aria-haspopup="true" onClick={() => setMoPh((v) => !v)}>
          <span aria-hidden="true">☰</span> Phân hệ
        </button>
        {moPh ? (
          <nav className="db-nav__menu db-gon__ds" aria-label="Phân hệ">
            {PHAN_HE.map((m) => {
              if (!laMan(m)) return <span key={m.ma} className="db-nav__m is-off" aria-disabled="true" title="Chưa làm">{m.nhan}</span>;
              const act = m.ma === phanHe;
              return (
                <button key={m.ma} type="button" className={`db-nav__m${act ? ' is-act' : ''}`} aria-current={act ? 'page' : undefined}
                  onClick={() => { onChon(m.ma); setMoPh(false); }}>{m.nhan}</button>
              );
            })}
            <span className="db-nav__m is-off" aria-disabled="true" title="Chưa có trong đợt này">Báo cáo</span>
          </nav>
        ) : null}
      </div>
      {trinhDien}
      <span className="db-top__co" />
      <div className="db-gon__menu" ref={gocCc}>
        <button type="button" className={`db-btn db-gon__cc${moCc ? ' is-mo' : ''}`} aria-expanded={moCc} aria-haspopup="true" aria-label="Công cụ cảnh"
          title="Công cụ cảnh: nền, giờ, toàn cảnh" onClick={() => setMoCc((v) => !v)}>⚙</button>
        {moCc ? <div className="db-gon__pop" role="group" aria-label="Công cụ cảnh">{congCu}</div> : null}
      </div>
    </>
  );
}
