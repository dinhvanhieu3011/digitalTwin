import useMenuTha from './useMenuTha.js';

/**
 * Nút "Tiện ích ▾" trên thanh trên: menu thả gom các công cụ cảnh mở toàn màn (Cao độ, Ngập 3D, Trình diễn).
 * `muc`: [{ ma, nhan, ten?, mo?, bieu, lam }] — `ten` là tên truy cập (mặc định = nhan); mục không dùng được thì không truyền vào.
 * Không có mục nào → không hiện nút.
 */
export default function TienIch({ muc }) {
  const [mo, setMo, goc] = useMenuTha();
  if (!muc.length) return null;
  return (
    <div className="db-ti" ref={goc}>
      <button type="button" className={`db-btn db-ti__nut${mo ? ' is-mo' : ''}`} aria-expanded={mo} aria-haspopup="true" aria-label="Tiện ích"
        title="Tiện ích: cao độ, ngập, trình diễn" onClick={() => setMo((v) => !v)}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <rect x="1" y="1" width="6" height="6" rx="1.5" /><rect x="9" y="1" width="6" height="6" rx="1.5" />
          <rect x="1" y="9" width="6" height="6" rx="1.5" /><rect x="9" y="9" width="6" height="6" rx="1.5" />
        </svg>
        <span>Tiện ích</span> <span aria-hidden="true">▾</span>
      </button>
      {mo ? (
        <div className="db-ti__menu" role="group" aria-label="Tiện ích">
          {muc.map((m) => (
            <button key={m.ma} type="button" className={`db-ti__m db-ti__m--${m.ma}`} aria-label={m.ten ?? m.nhan} title={m.mo}
              onClick={() => { setMo(false); m.lam(); }}>
              {m.bieu}<span>{m.nhan}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
