/** Công tắc 26×14. `mo` (mờ) → vô hiệu. `nhan` là tên đọc cho trình đọc màn hình. */
export default function Toggle({ bat, onChange, nhan, mau = '#5BA3F5', mo = false }) {
  return (
    <button
      type="button"
      className="db-tg"
      aria-label={nhan ? `Bật/tắt ${nhan}` : 'Bật/tắt'}
      aria-pressed={!!bat}
      disabled={mo}
      style={{ background: bat ? mau : 'rgba(255,255,255,0.16)' }}
      onClick={() => onChange?.(!bat)}
    >
      <span className="db-tg__nut" style={{ left: bat ? 14 : 2 }} />
    </button>
  );
}
