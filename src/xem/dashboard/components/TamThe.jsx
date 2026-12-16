import { useEffect, useRef, useState } from 'react';
import { khoaChon, tabTuChon } from '../khung.js';

const NGUONG_KEO = 28; // px — kéo tay cầm lên / xuống quá ngưỡng này thì mở / thu gọn tấm thẻ

/**
 * Tab + trạng thái mở của tấm thẻ (kiểu bảng dọc k820) theo lựa chọn: chọn MỚI (khoá khác lần trước — khung.js khoaChon) → tab
 * "Thông tin" và mở tấm thẻ nếu đang thu gọn; bỏ chọn → giữ tab. Cùng đối tượng, tham chiếu mới (bay tới, nạp lại) → không đổi.
 * → { tab, setTab, mo, setMo }.
 */
export function useTabTheoChon(doiTuongChon, loChon, macDinh = 'chi-so') {
  const [tab, setTab] = useState(() => tabTuChon(doiTuongChon, loChon, macDinh));
  const [mo, setMo] = useState(true);
  const truoc = useRef(khoaChon(doiTuongChon, loChon));
  useEffect(() => {
    const k = khoaChon(doiTuongChon, loChon);
    if (k === truoc.current) return;
    truoc.current = k;
    setTab((t) => tabTuChon(doiTuongChon, loChon, t));
    if (k) setMo(true);
  }, [doiTuongChon, loChon]);
  return { tab, setTab, mo, setMo };
}

/**
 * Tấm thẻ có tab (khung bảng dọc k820): đè phần dưới cảnh (~45 % khung, bo-tri.js `the`); thanh tab trên cùng (nút ≥ 40 px), nội dung
 * tab cuộn bên trong. Tay cầm bên phải thanh tab (chạm, hoặc kéo xuống / lên) thu gọn tấm thẻ còn thanh tab (`theGap`, 56 px) / mở lại;
 * chạm một tab khi đang thu gọn → mở tab đó. `tabs`: [{ ma, nhan, noiDung, cot, title }] — `cot: 2` xếp các panel thành hai cột; tab có
 * `noiDung` rỗng (null) bị ẩn. Nội dung tab dựng từ lần mở đầu rồi giữ (ẩn) khi sang tab khác → lọc, cuộn, biểu đồ không dựng lại.
 * Không đăng ký vào ngan.js: chạm cảnh vẫn chọn đối tượng như thường, tấm thẻ đứng yên.
 */
export default function TamThe({ tabs: dsTab, tab, onTab, mo = true, onDoi, style, styleGap }) {
  const tabs = dsTab.filter((t) => t.noiDung);
  const hien = tabs.some((t) => t.ma === tab) ? tab : tabs[0]?.ma;
  const daMo = useRef(new Set());
  if (mo && hien) daMo.current.add(hien);
  const keo = useRef(null); // { y, id } lúc đặt ngón / chuột lên thanh tab
  const vuaKeo = useRef(false);

  const chonTab = (ma) => {
    onTab?.(ma);
    if (!mo) onDoi?.(true);
  };
  // nhả ngón / chuột có thể ở ngoài thanh tab (kéo xuống quá thanh) → nghe pointerup trên window trong lúc kéo
  const len = useRef(null);
  len.current = (e) => {
    const k = keo.current;
    if (!k || k.id !== e.pointerId) return;
    keo.current = null;
    const dy = e.clientY - k.y;
    if (dy > NGUONG_KEO && mo) { vuaKeo.current = true; onDoi?.(false); } else if (dy < -NGUONG_KEO && !mo) { vuaKeo.current = true; onDoi?.(true); }
  };
  useEffect(() => {
    const f = (e) => len.current(e);
    const huy = () => { keo.current = null; };
    window.addEventListener('pointerup', f);
    window.addEventListener('pointercancel', huy);
    return () => { window.removeEventListener('pointerup', f); window.removeEventListener('pointercancel', huy); };
  }, []);
  const xuong = (e) => { if (e.isPrimary) { keo.current = { y: e.clientY, id: e.pointerId }; vuaKeo.current = false; } };
  // một lần kéo kết thúc trên nút tab không tính là chạm tab
  const chanBam = (e) => { if (vuaKeo.current) { vuaKeo.current = false; e.stopPropagation(); e.preventDefault(); } };

  return (
    <section className={`db-the${mo ? ' is-mo' : ''}`} data-mo={mo ? '1' : '0'} style={mo ? style : (styleGap ?? style)} aria-label="Bảng thông tin">
      <span className="db-the__vach" aria-hidden="true" />
      <div className="db-the__dau" onPointerDown={xuong} onClickCapture={chanBam}>
        <div className="db-the__tabs" role="tablist" aria-label="Nội dung">
          {tabs.map((t) => (
            <button key={t.ma} type="button" role="tab" id={`db-the-tab-${t.ma}`} aria-controls={`db-the-nd-${t.ma}`}
              title={t.title} aria-selected={t.ma === hien} className={`db-the__tab${t.ma === hien ? ' is-act' : ''}`} onClick={() => chonTab(t.ma)}>
              {t.nhan}
            </button>
          ))}
        </div>
        <button type="button" className="db-the__keo" aria-expanded={mo} aria-label={mo ? 'Thu gọn bảng thông tin' : 'Mở bảng thông tin'}
          title={mo ? 'Thu gọn' : 'Mở'} onClick={() => onDoi?.(!mo)}>
          {/* phần tử khác nhau (không chỉ đổi chữ) → MutationObserver của main.js đo lại vùng che nhãn khi thu gọn / mở */}
          {mo ? <span key="thu" aria-hidden="true">▾</span> : <span key="mo" aria-hidden="true">▴</span>}
        </button>
      </div>
      <div className="db-the__than" hidden={!mo}>
        {tabs.map((t) => (daMo.current.has(t.ma) ? (
          <div key={t.ma} role="tabpanel" id={`db-the-nd-${t.ma}`} aria-labelledby={`db-the-tab-${t.ma}`} hidden={t.ma !== hien}
            className={`db-the__nd${t.cot === 2 ? ' db-the__nd--hai' : ''}`}>
            {t.noiDung}
          </div>
        ) : null))}
      </div>
    </section>
  );
}
