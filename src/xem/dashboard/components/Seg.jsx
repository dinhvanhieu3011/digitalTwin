/** Nhóm nút chọn một: `muc` = [{ gia, nhan, mo?, title? }], `gia` là giá trị đang chọn. `mo` (mờ) → nút vô hiệu, ra khỏi thứ tự Tab. */
export default function Seg({ muc = [], gia, onChange, nhan }) {
  return (
    <div className="db-seg" role="group" aria-label={nhan}>
      {muc.map((m) => (
        <button key={m.gia} type="button" className="db-seg__n" aria-pressed={m.gia === gia} disabled={!!m.mo} title={m.title} aria-disabled={m.mo ? true : undefined} tabIndex={m.mo ? -1 : undefined} onClick={() => { if (!m.mo) onChange?.(m.gia); }}>
          {m.nhan}
        </button>
      ))}
    </div>
  );
}
