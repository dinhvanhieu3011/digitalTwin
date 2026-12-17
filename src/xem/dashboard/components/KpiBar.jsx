import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { fmtSo, MUC_DO, doiLanNgang } from '../logic.js';

const kep = (v) => Math.max(0, Math.min(1, v));

/**
 * Thanh KPI ngang: khối tiêu đề phân hệ + các chỉ số (giá trị lớn, đơn vị, dòng phụ, thanh tiến độ 3 px). `phai` là vùng bên phải.
 * Các ô nằm trong dải `.db-kpi__ds`: thanh hẹp (khung nhỏ) → dải cuộn ngang, khối tiêu đề luôn thấy. Thanh cuộn của dải ẩn (k1920 / k1440)
 * → lăn chuột dọc trên dải cuộn ngang (logic.js doiLanNgang; chỉ khi dải tràn, lăn dọc trội; bàn di / vuốt / Shift + lăn như thường).
 */
export default function KpiBar({ icon, tieuDe, phu, items = [], phai, className = '', style }) {
  const ds = useRef(null);
  useEffect(() => {
    const e = ds.current;
    if (!e) return undefined;
    const lan = (ev) => {
      const x = doiLanNgang(e, ev);
      if (x == null) return;
      ev.preventDefault();
      e.scrollLeft = x;
    };
    e.addEventListener('wheel', lan, { passive: false }); // passive: false → chặn được cuộn trang khi đã đổi sang cuộn ngang
    return () => e.removeEventListener('wheel', lan);
  }, []);
  return (
    <section className={`db-kpi${className ? ` ${className}` : ''}`} style={style} aria-label="Tiêu đề phân hệ và chỉ số">
      <div className="db-kpi__dau">
        <span className="db-kpi__bieu"><Icon ten={icon} size={22} /></span>
        <div className="db-kpi__ten">
          <span className="db-kpi__td">{tieuDe}</span>
          {phu ? <span className="db-kpi__ph">{phu}</span> : null}
        </div>
      </div>
      <div className="db-kpi__ds" ref={ds}>
        {items.map((k, i) => {
          const mau = MUC_DO[k.mucDo];
          return (
            <div className="db-kpi__o" key={`${k.nhan}-${i}`}>
              <span className="db-kpi__nhan">{k.nhan}</span>
              <span className="db-kpi__gt">
                <span className="db-kpi__so">{typeof k.giaTri === 'number' ? fmtSo(k.giaTri) : (k.giaTri ?? '—')}</span>
                {k.donVi ? <span className="db-kpi__dv">{k.donVi}</span> : null}
              </span>
              {k.phu ? <span className="db-kpi__phu" style={mau ? { color: mau } : undefined}>{k.phu}</span> : null}
              {typeof k.thanh === 'number' && Number.isFinite(k.thanh) ? (
                <div className="db-kpi__thanh"><div style={{ width: `${(kep(k.thanh) * 100).toFixed(1)}%`, background: mau ?? MUC_DO['theo-doi'] }} /></div>
              ) : null}
            </div>
          );
        })}
      </div>
      {phai ? <><span className="db-kpi__co" /><div className="db-kpi__phai">{phai}</div></> : null}
    </section>
  );
}
