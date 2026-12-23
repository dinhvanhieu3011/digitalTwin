import { useEffect, useState } from 'react';
import { goi } from '../goi.js';
import { dungLuong, ngayGio, tenBan, tenSua, vn } from '../dinh-dang.js';
import { HoiLai } from '../Chung.jsx';

export function LichSu({ l, t, goc, chung, chay, dangLam }) {
  const [r, setR] = useState(null), [hoi, setHoi] = useState(null), [xoa, setXoa] = useState(false);
  useEffect(() => { goi(`${goc}/ban`).then(setR, () => {}); }, [goc, t.moi, t.dangDung, t.luc]);
  if (!r) return null;
  const pa = m => (m === 'mo-hinh' ? 'Mô hình nhiều mức' : chung.phuongAn.find(p => p.ma === m)?.ten ?? m);
  return (
    <>
      <div className="cuon"><table>
        <thead><tr><th>Bản</th><th>Lúc</th><th>Người</th><th>Thay đổi</th><th>Phương án</th><th className="so">Đối tượng</th><th className="so">Dung lượng</th><th><span className="an">Việc</span></th></tr></thead>
        <tbody>{r.ban.map(b => <tr key={b.ban}><td>{b.ban}{b.dangDung ? <span className="xong"> đang dùng</span> : b.dangSua ? <span className="cho"> nháp</span> : null}</td><td>{ngayGio(b.luc)}</td><td>{b.nguoi ?? '—'}</td><td>{tenBan(b)}</td><td>{pa(b.phuongAn)}</td><td className="so">{vn(b.soDoiTuong)}</td><td className="so">{dungLuong(b.br)}</td>
          <td className="nut-dong">{b.daCongBo && !b.dangDung && <button type="button" className="nut" disabled={dangLam} onClick={() => setHoi(b.ban)}>Quay lại</button>}</td></tr>)}</tbody>
      </table></div>
      <p className="mo">Quay lại được các bản đã từng công bố. Mỗi lớp có lịch sử riêng, quay lại một lớp không ảnh hưởng lớp khác.</p>
      <h3>Sửa từng đối tượng</h3>
      {r.sua.length ? <div className="cuon"><table><thead><tr><th>Lúc</th><th>Người</th><th>Đối tượng</th><th>Thay đổi</th></tr></thead><tbody>{r.sua.map((s, i) => <tr key={i}><td>{ngayGio(s.luc)}</td><td>{s.nguoi ?? '—'}</td><td>{s.khoa}</td><td>{tenSua(s, l.cot)}{s.bo && <span className="mo"> (đã bỏ khi quay lại bản cũ)</span>}</td></tr>)}</tbody></table></div> : <p className="mo">Chưa sửa đối tượng nào.</p>}
      <h3>Gỡ lớp</h3>
      <p className="mo">Gỡ khỏi trang thì người xem không thấy nữa, dữ liệu vẫn ở đây. Xoá thì lớp rời khỏi danh sách và mất hẳn sau 30 ngày.</p>
      <div className="chan trai">{t.dangDung != null && <button type="button" className="nut" disabled={dangLam} onClick={() => setXoa('go')}>Gỡ khỏi trang</button>}<button type="button" className="nut nguy" disabled={dangLam} onClick={() => setXoa('xoa')}>Xoá lớp</button></div>
      {hoi && <HoiLai ten={`Quay lại bản ${hoi}?`} noi={`Người xem sẽ thấy bản ${hoi} ngay.${t.nhap ? ' Bản nháp chưa công bố sẽ bị bỏ.' : ''}`} nut="Quay lại" dong={() => setHoi(null)} lam={() => chay('quay-lai', { ban: hoi, boNhap: true }, `Lớp đang dùng lại bản ${hoi}`)} />}
      {xoa && <HoiLai ten={xoa === 'go' ? `Gỡ ${t.ten} khỏi trang?` : `Xoá lớp ${t.ten}?`} noi={xoa === 'go' ? 'Người xem không thấy lớp này nữa. Công bố lại lúc nào cũng được.' : `${vn(t.soDoiTuong)} đối tượng cùng lịch sử của lớp sẽ rời khỏi danh sách.${t.dangDung != null ? ' Người xem cũng không thấy lớp này nữa.' : ''}`} nut={xoa === 'go' ? 'Gỡ' : 'Xoá lớp'} dong={() => setXoa(false)} lam={() => chay('go', { xoa: xoa === 'xoa' }, xoa === 'go' ? 'Đã gỡ khỏi trang' : `Đã xoá lớp ${t.ten}`)} />}
    </>
  );
}
