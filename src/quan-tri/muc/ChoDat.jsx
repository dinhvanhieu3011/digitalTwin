import { useMemo } from 'react';
import { makeEllipsoidProjection } from '../../saban/proj.js';
import { vn } from '../dinh-dang.js';
import { O, ONhapSo } from '../Chung.jsx';

const tron = (v, k) => Math.round(v * k) / k;
export const KIEU_CAO = { dat: 'Nằm trên mặt đất', 'cach-dat': 'Cách mặt đất một khoảng', moc: 'Theo cao độ quốc gia' };
/** Phần khác nhau giữa chỗ đặt mới và chỗ đang lưu: chỉ gửi chừng này lên máy chủ. Đổi kiểu độ cao thì luôn kèm số, kể cả khi trùng số cũ. */
export function datDoi(moi, cu) { const ra = Object.fromEntries(Object.entries(moi).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(cu[k]))); return ra.kieuCao ? { ...ra, soCao: moi.soCao } : ra; }

/**
 * Chỗ đặt của một mô hình: gõ số ở đây, hoặc kéo và bấm trên hình; hai bên luôn khớp nhau. `dat`: { ll, huong, tiLe, lat, kieuCao, soCao } đang đặt, `cu`: chỗ đang lưu, `doi(phần đổi)`,
 * `bam`, `setBam`: đang chờ bấm một điểm trên hình, `mat`: { cao, caoDo } của mặt đất ở chỗ đang đặt | undefined khi chưa biết.
 */
export function ChoDat({ dat, mat, cu, doi, bam, setBam }) {
  const pr = useMemo(() => makeEllipsoidProjection(cu.ll[1], cu.ll[0]), [cu.ll]), [dong, bac] = pr.toXY(...dat.ll).map(v => tron(v, 100));
  const doiMet = (i, v) => { if (v != null) doi({ ll: pr.toLL(...[dong, bac].map((x, k) => (k === i ? v : x))).map(x => tron(x, 1e8)) }); };
  const doiDo = (i, v) => { if (v != null) doi({ ll: dat.ll.map((x, k) => (k === i ? v : x)) }); };
  /** Đổi cách ghi độ cao mà vật đứng yên: số được tính lại theo cách ghi mới. Riêng "nằm trên mặt đất" thì vật hạ xuống đất. */
  const doiKieu = kieuCao => { const g = mat?.caoDo ?? 0, chan = dat.kieuCao === 'moc' ? dat.soCao : g + (dat.kieuCao === 'cach-dat' ? dat.soCao : 0); doi({ kieuCao, soCao: kieuCao === 'moc' ? tron(chan, 100) : kieuCao === 'cach-dat' ? tron(chan - g, 100) : 0 }); };
  return (
    <fieldset className="dich cho-dat"><legend>Chỗ đặt</legend>
      <p className="mo">Trên hình: kéo mũi tên để dời, kéo vòng tròn để xoay (giữ Shift: từng 15 độ). Hoặc gõ số.</p>
      <button type="button" className="nut" aria-pressed={bam} onClick={() => setBam(!bam)}>{bam ? 'Thôi, không bấm nữa' : 'Bấm chọn chỗ trên hình'}</button>
      <div className="luoi">
        <O nhan="Dời sang Đông (m)" ghi="So với chỗ đang lưu"><ONhapSo gia={dong} doi={v => doiMet(0, v)} /></O>
        <O nhan="Dời lên Bắc (m)" ghi="Số âm: xuống Nam"><ONhapSo gia={bac} doi={v => doiMet(1, v)} /></O>
        <O nhan="Kinh độ"><ONhapSo gia={tron(dat.ll[0], 1e7)} doi={v => doiDo(0, v)} /></O>
        <O nhan="Vĩ độ"><ONhapSo gia={tron(dat.ll[1], 1e7)} doi={v => doiDo(1, v)} /></O>
        <O nhan="Độ cao" ghi={mat && `Mặt đất ở đây cao ${vn(mat.caoDo)} m`}><select value={dat.kieuCao} onChange={e => doiKieu(e.target.value)}>{Object.entries(KIEU_CAO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></O>
        {dat.kieuCao !== 'dat' && <O nhan={dat.kieuCao === 'moc' ? 'Cao độ chân (m)' : 'Cách mặt đất (m)'} ghi={dat.kieuCao === 'moc' ? null : 'Số âm: chìm xuống'}><ONhapSo gia={dat.soCao} doi={v => v != null && doi({ soCao: v })} /></O>}
        <O nhan="Hướng (độ)" ghi="0 là Bắc, 90 là Đông"><ONhapSo gia={dat.huong} doi={v => v != null && doi({ huong: ((v % 360) + 360) % 360 })} /></O>
        <O nhan="Phóng to (lần)"><ONhapSo gia={dat.tiLe} doi={v => v > 0 && doi({ tiLe: v })} /></O>
      </div>
      <button type="button" className="nut" onClick={() => doi({ lat: (dat.lat + 90) % 360 })}>Lật 90°{dat.lat ? ` (đang lật ${dat.lat}°)` : ''}</button>
      <span className="mo">Dùng khi mô hình nằm nghiêng hoặc lộn ngược.</span>
    </fieldset>
  );
}
