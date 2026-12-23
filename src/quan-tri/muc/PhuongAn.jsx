import { useState } from 'react';
import { dungLuong } from '../dinh-dang.js';
import { Cong, O, ONhapSo, Seg } from '../Chung.jsx';

const TAM = { xa: 'Nhìn toàn khu', vua: 'Tầm vừa', gan: 'Lại gần' };
const SO = { doiNetM: ['Đổi từ nét sang hình thật khi gần hơn (m)', 'luoi+net'], canhM: ['Cạnh ô lớn nhất (m)', 'luoi'], tranKB: ['Trần mỗi ô trước khi nén (KB)', 'luoi'], pxTach: ['Hiện vật khi cao hơn (điểm ảnh)', 'to-truoc'], tranSo: ['Số vật nhiều nhất mỗi ô', 'to-truoc'] };

/** Chọn phương án: để máy chủ chọn hoặc tự chọn, bảng so sánh ở ba tầm nhìn, công tắc tự động, các số nâng cao. */
export function PhuongAn({ l, t, chung, chay, dangLam }) {
  const cham = l.ban?.cham, dang = l.ban?.phuongAn, tay = !l.tuDong.phuongAn;
  const [cachTay, setCachTay] = useState(tay), [chon, setChon] = useState(dang), [so, setSo] = useState({});
  if (!cham) return <p>Lớp chưa được xử lý lần nào.</p>;
  const pa = m => chung.phuongAn.find(p => p.ma === m), bang = [...cham.bang].sort((a, b) => chung.phuongAn.indexOf(pa(a.ma)) - chung.phuongAn.indexOf(pa(b.ma)));
  const thamSo = { ...chung.thamSo, ...l.thamSo, ...so }, doiSo = Object.keys(so).some(k => so[k] !== (l.thamSo[k] ?? chung.thamSo[k])), hopSo = Object.keys(SO).filter(k => (chon ?? dang).startsWith(SO[k][1]));
  const veTuDong = async v => { setCachTay(v); if (!v && tay) { setChon(cham.chon); await chay('dat', { phuongAn: 'tu-dong' }, 'Đã trả về phương án máy chủ chọn'); } };
  return (
    <>
      <Seg nhan="Cách chọn phương án" gia={cachTay} doi={veTuDong} ds={[[false, 'Để máy chủ chọn'], [true, 'Tự chọn']]} />
      <p>{cachTay ? 'Chọn một phương án bên dưới. Máy chủ dựng bản nháp để xem trước, chưa đổi gì với người xem.' : <>{cham.canhBao ? <span className="cho">Nên xem lại. </span> : 'Máy chủ chọn '}{cham.lyDo}</>}</p>
      <div className="cuon"><table className="pa">
        <thead><tr><th><span className="an">Chọn</span></th><th>Phương án</th>{Object.entries(TAM).map(([k, n]) => <th key={k}>{n}</th>)}</tr></thead>
        <tbody>{bang.map(b => <tr key={b.ma} className={b.ma === (cachTay ? chon : dang) ? 'dang' : ''}>
          <td><input type="radio" name="pa" id={`pa-${b.ma}`} checked={b.ma === (cachTay ? chon : dang)} disabled={!cachTay || dangLam} onChange={() => setChon(b.ma)} /></td>
          <td><label htmlFor={`pa-${b.ma}`}><b>{pa(b.ma).ten}</b>{b.ma === cham.chon && <span className="xong"> máy chủ chọn</span>}{b.ma === dang && <span className="mo"> đang dùng cho bản này</span>}<br /><span className="mo">{pa(b.ma).moTa}</span></label></td>
          {Object.keys(TAM).map(k => <td key={k} className="so-do">{dungLuong(b.tam[k].kb * 1024)}<br /><span className={b.tam[k].thay < 50 ? 'cho' : 'mo'}>{b.tam[k].thay < 50 ? 'chỉ ' : ''}thấy {b.tam[k].thay}%</span></td>)}
        </tr>)}</tbody>
      </table></div>
      {cachTay && (chon !== dang || !tay || doiSo) && <p><button type="button" className="nut chinh" disabled={dangLam} onClick={async () => { if (await chay('dat', { phuongAn: chon, ...(doiSo ? { thamSo: so } : {}) }, `Đã dựng bản nháp với phương án ${pa(chon).ten}`)) setSo({}); }}>Dựng bản nháp với phương án này</button></p>}
      <p className="mo nho">Dung lượng là ước tính, không kể phần nền. "Thấy" là phần của lớp hiện rõ trên màn hình ở tầm nhìn đó.</p>
      <h3>Tự động đến đâu</h3>
      <Cong checked={l.tuDong.congBo} disabled={dangLam} onChange={e => chay('dat', { tuDong: { congBo: e.target.checked } }, 'Đã lưu')}>Tự công bố khi xử lý xong <span className="mo">(vẫn chờ bạn nếu mất nhiều đối tượng, đổi phương án hoặc có ô quá nặng)</span></Cong>
      {hopSo.length > 0 && <details className="nang-cao"><summary>Số liệu nâng cao</summary><div className="luoi">{hopSo.map(k => <O key={k} nhan={SO[k][0]} ghi={`Mặc định ${chung.thamSo[k].toLocaleString('vi-VN')}`}><ONhapSo gia={thamSo[k]} doi={v => v > 0 && setSo(s => ({ ...s, [k]: v }))} /></O>)}</div>
        {doiSo && !cachTay && <button type="button" className="nut chinh" disabled={dangLam} onClick={async () => { if (await chay('dat', { thamSo: so }, 'Đã dựng bản nháp với số mới')) setSo({}); }}>Dựng bản nháp với số mới</button>}</details>}
      {t.canXuLy && <p className="cho">Bảng này tính cho dữ liệu cũ. Bấm Xử lý lớp để tính lại.</p>}
    </>
  );
}
