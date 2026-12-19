import { useEffect, useRef } from 'react';
import { PHAN_HE } from '../logic.js';
import useMenuTha from './useMenuTha.js';

/** Nút ⚙ mở công cụ cảnh (children: Nền, Giờ, Toàn cảnh) trong menu thả. Dùng cho thanh gọn và khung rộng nhỏ (k1920 / k1440). */
export function NutCongCu({ children }) {
  const [mo, setMo, goc] = useMenuTha();
  return (
    <div className="db-gon__menu" ref={goc}>
      <button type="button" className={`db-btn db-gon__cc${mo ? ' is-mo' : ''}`} aria-expanded={mo} aria-haspopup="true" aria-label="Công cụ cảnh"
        title="Công cụ cảnh: nền, giờ, toàn cảnh" onClick={() => setMo((v) => !v)}>⚙</button>
      {mo ? <div className="db-gon__pop" role="group" aria-label="Công cụ cảnh">{children}</div> : null}
    </div>
  );
}

/**
 * Thanh trên gọn (khung kiểu bảng): biểu trưng + tên rút gọn, dải phân hệ đủ 11 mục + Báo cáo, tên ngắn (phân hệ đã làm bấm được, còn lại mờ;
 * hết chỗ thì vuốt ngang), `tienIch` (nút Tiện ích ▾), nút ⚙ mở công cụ cảnh (`congCu`: Nền, Giờ, Toàn cảnh). Không có đồng hồ.
 * `laMan(m)`: phân hệ có màn.
 */
export default function ThanhTrenGon({ logo, ten, phanHe, laMan, onChon, congCu, tienIch }) {
  const dai = useRef(null);
  // phân hệ đang mở luôn nằm trong phần thấy được của dải
  useEffect(() => {
    dai.current?.querySelector('.is-act')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [phanHe]);
  return (
    <>
      <div className="db-brand db-brand--gon">
        {logo}
        <span className="db-brand__ten">{ten}</span>
      </div>
      <div className="db-top__sep" />
      <nav className="db-nav db-nav--cuon" aria-label="Phân hệ" ref={dai}>
        {PHAN_HE.map((m) => {
          const nhan = m.ngan ?? m.nhan;
          if (!laMan(m)) return <span key={m.ma} className="db-nav__m is-off" aria-disabled="true" title={`${m.nhan} · chưa làm`}>{nhan}</span>;
          const act = m.ma === phanHe;
          return (
            <button key={m.ma} type="button" className={`db-nav__m${act ? ' is-act' : ''}`} aria-current={act ? 'page' : undefined}
              aria-label={nhan === m.nhan ? undefined : m.nhan} title={nhan === m.nhan ? undefined : m.nhan} onClick={() => onChon(m.ma)}>{nhan}</button>
          );
        })}
        <span className="db-nav__m is-off" aria-disabled="true" title="Chưa có trong đợt này">Báo cáo</span>
      </nav>
      {tienIch}
      <NutCongCu>{congCu}</NutCongCu>
    </>
  );
}
