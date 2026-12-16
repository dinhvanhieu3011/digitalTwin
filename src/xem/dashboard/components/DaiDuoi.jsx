import { useRef } from 'react';

/**
 * Dải dưới (khung bảng ngang k1180): gập → thanh cao 44 px (tiêu đề + một dòng tóm tắt), chạm để mở; mở → panel con (Timeline / LotGrid /
 * DsBaoTri / TracDoc) cao 40 % khung, đè lên cảnh, nút ▾ để gập. `style` do màn chọn theo `mo` (bo-tri.js duoi / duoiGap).
 * Con dựng từ lần mở đầu rồi giữ khi gập (chỉ ẩn) → tab / cuộn / biểu đồ không dựng lại.
 */
export default function DaiDuoi({ tieuDe, phu, mo, onDoi, style, children }) {
  const daMo = useRef(false); // con dựng từ lần mở đầu (biểu đồ không init trong hộp ẩn), rồi giữ
  if (mo) daMo.current = true;
  return (
    <section className={`db-dai${mo ? ' is-mo' : ''}`} data-mo={mo ? '1' : '0'} style={style} aria-label={tieuDe}>
      {!mo ? (
        <button type="button" className="db-dai__gap" aria-expanded="false" onClick={() => onDoi?.(true)}>
          <span className="db-dai__td">{tieuDe}</span>
          {phu ? <span className="db-dai__phu">{phu}</span> : <span className="db-dai__phu" />}
          <span className="db-dai__mui">Mở <span aria-hidden="true">▴</span></span>
        </button>
      ) : null}
      <div className="db-dai__than" hidden={!mo}>
        {daMo.current ? children : null}
        <button type="button" className="db-dai__dong" aria-label={`Thu gọn ${tieuDe}`} title="Thu gọn" onClick={() => onDoi?.(false)}>▾</button>
      </div>
    </section>
  );
}
