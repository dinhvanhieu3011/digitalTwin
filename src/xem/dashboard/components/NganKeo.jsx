import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nganPhaiTuMo, khoaChon, nganPhaiSauDoiChon } from '../khung.js';
import { dangKyNganMo } from '../ngan.js';

const THOI_GIAN_DONG = 240; // ms — dự phòng khi không có animationend (giảm chuyển động); animation db-ngan-ra-* 180 ms

/**
 * Trạng thái mở của ngăn kéo phải theo lựa chọn (kiểu bảng ngang): chọn đối tượng / lô KHÁC (khoá khung.js khoaChon khác lần trước)
 * → mở; bỏ chọn → đóng; cùng lựa chọn, tham chiếu mới (bay tới, nạp lại) → giữ. Giữa hai lần đổi người dùng mở / đóng tay được. → [mo, datMo].
 */
export function useNganTheoChon(doiTuongChon, loChon) {
  const [mo, setMo] = useState(() => nganPhaiTuMo(doiTuongChon, loChon));
  const truoc = useRef(khoaChon(doiTuongChon, loChon));
  useEffect(() => {
    const { khoa, mo: moi } = nganPhaiSauDoiChon(truoc.current, doiTuongChon, loChon);
    truoc.current = khoa;
    if (moi != null) setMo(moi);
  }, [doiTuongChon, loChon]);
  return [mo, setMo];
}

/**
 * Ngăn kéo (khung bảng ngang k1180): đóng → chỉ còn tay cầm dọc ở mép khung (rộng 40 px); mở → tấm đè lên cảnh tại `style`
 * (bo-tri.js nganTrai / nganPhai), trượt vào 180 ms (chỉ transform của lớp trong; hộp ngoài đứng yên nên `doOChan` đo đúng ngay).
 * Đóng hẳn → hộp ngoài `hidden` (không chặn nhãn, không nhận chạm); tay cầm hiện lại cùng lúc đó (thêm / bớt phần tử con → main.js
 * đo lại vùng che nhãn sau khi ngăn đã ẩn). Khi mở, ngăn đăng ký vào ngan.js → main.js đóng nó khi bấm Esc; `dongNgoai` (ngăn trái)
 * thì cả khi CHẠM lên cảnh (một ngón, dời ≤ 4 px; lần chạm đó không chọn đối tượng). Ngăn phải `dongNgoai={false}` (spec §5): chạm cảnh
 * chọn thẳng đối tượng khác, ngăn chỉ đóng bằng ‹, Esc hoặc bỏ chọn. Kéo / chụm trên cảnh vẫn xoay / lia / thu phóng, ngăn giữ nguyên.
 * Con dựng từ lần mở đầu và giữ khi đóng (trạng thái lọc, cây mở… không mất).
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
    if (!mo) return undefined;
    return dangKyNganMo(() => onDoi?.(false), { cham: dongNgoai });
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
