import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nganPhaiTuMo } from '../khung.js';

const THOI_GIAN_DONG = 240; // ms — dự phòng khi không có animationend (giảm chuyển động); animation db-ngan-ra-* 180 ms

/**
 * Trạng thái mở của ngăn kéo phải theo lựa chọn (kiểu bảng ngang): chọn đối tượng / lô (khác lần trước) → mở; bỏ chọn → đóng.
 * Giữa hai lần đổi lựa chọn người dùng mở / đóng tay được. → [mo, datMo].
 */
export function useNganTheoChon(doiTuongChon, loChon) {
  const [mo, setMo] = useState(() => nganPhaiTuMo(doiTuongChon, loChon));
  const truoc = useRef([doiTuongChon, loChon]);
  useEffect(() => {
    const [d, l] = truoc.current;
    if (d === doiTuongChon && l === loChon) return;
    truoc.current = [doiTuongChon, loChon];
    setMo(nganPhaiTuMo(doiTuongChon, loChon));
  }, [doiTuongChon, loChon]);
  return [mo, setMo];
}

/**
 * Ngăn kéo (khung bảng ngang k1180): đóng → chỉ còn tay cầm dọc ở mép khung (rộng 40 px); mở → tấm đè lên cảnh tại `style`
 * (bo-tri.js nganTrai / nganPhai), trượt vào 180 ms (chỉ transform của lớp trong; hộp ngoài đứng yên nên `doOChan` đo đúng ngay).
 * Đóng hẳn → hộp ngoài `hidden` (không chặn nhãn, không nhận chạm); tay cầm hiện lại cùng lúc đó (thêm / bớt phần tử con → main.js
 * đo lại vùng che nhãn sau khi ngăn đã ẩn). `dongNgoai`: chạm lên cảnh 3D khi đang mở → đóng ngăn và NUỐT
 * lần chạm đó (không chọn / không xoay cảnh). Con dựng từ lần mở đầu và giữ khi đóng (trạng thái lọc, cây mở… không mất).
 */
export default function NganKeo({ ben = 'trai', tieuDe, mo, onDoi, dongNgoai = true, style, children }) {
  const [dangDong, setDangDong] = useState(false);
  const moTruoc = useRef(mo);
  const daMo = useRef(false); // con chỉ dựng từ lần mở đầu (biểu đồ không init trong hộp ẩn), rồi giữ
  if (mo) daMo.current = true;
  useLayoutEffect(() => {
    const vuaDong = moTruoc.current && !mo;
    moTruoc.current = mo;
    if (!vuaDong) { setDangDong(false); return undefined; }
    setDangDong(true);
    const id = setTimeout(() => setDangDong(false), THOI_GIAN_DONG);
    return () => clearTimeout(id);
  }, [mo]);

  useEffect(() => {
    if (!mo || !dongNgoai) return undefined;
    const ngoai = (e) => {
      if (!(e.target instanceof Element) || !e.target.closest('.xm-stage')) return; // chỉ chạm trên cảnh
      e.stopPropagation(); // pha bắt ở window: canvas không nhận pointerdown → không chọn, không xoay
      onDoi?.(false);
    };
    window.addEventListener('pointerdown', ngoai, true);
    return () => window.removeEventListener('pointerdown', ngoai, true);
  }, [mo, dongNgoai, onDoi]);

  const hien = mo || dangDong;
  return (
    <>
      {!mo && !dangDong ? (
        <button type="button" className={`db-ngan-tay db-ngan-tay--${ben}`} aria-expanded="false" title={`Mở ${tieuDe}`} onClick={() => onDoi?.(true)}>
          <span className="db-ngan-tay__bieu" aria-hidden="true">{ben === 'trai' ? '☰' : '‹'}</span>
          <span className="db-ngan-tay__chu">{tieuDe}</span>
        </button>
      ) : null}
      <section className={`db-ngan db-ngan--${ben}${dangDong ? ' is-dong' : ''}`} data-mo={hien ? '1' : '0'} hidden={!hien} style={style} aria-label={tieuDe}
        onAnimationEnd={(e) => { if (dangDong && e.target === e.currentTarget.firstChild) setDangDong(false); }}>
        <div className="db-ngan__than">
          <div className="db-ngan__dau">
            <span className="db-ngan__td">{tieuDe}</span>
            <button type="button" className="db-ngan__dong" aria-label={`Đóng ${tieuDe}`} title="Đóng" onClick={() => onDoi?.(false)}>
              {ben === 'trai' ? '‹' : '›'}
            </button>
          </div>
          <div className="db-ngan__ds">{daMo.current ? children : null}</div>
        </div>
      </section>
    </>
  );
}
