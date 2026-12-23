import { useEffect, useState } from 'react';
import { goi, lam } from './goi.js';
import { dungLuong, ngayGio, vn } from './dinh-dang.js';
import { bao, Cong } from './Chung.jsx';

const TT = { cho: ['Chờ', 'mo'], chay: ['Đang chạy', 'cho'], xong: ['Xong', 'xong'], hong: ['Hỏng', 'hong'], huy: ['Đã huỷ', 'mo'] };
const lau = v => (v.batDau && v.ketThuc ? `${((new Date(v.ketThuc) - new Date(v.batDau)) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây` : '');

/** Trang Máy chủ: hàng đợi, các bản nháp đang chờ, mặc định cho lớp mới, dọn dẹp, sức khoẻ của máy. */
export function MayChu({ chung, setChung, duAn, tt, viec }) {
  const [m, setM] = useState(null), [ban, setBan] = useState(null), ds = viec.filter(v => v.loai !== 'doc-thu'), nhap = tt?.lop.filter(l => l.nhap && !l.canXuLy) ?? [];
  useEffect(() => { const f = () => goi('/api/may').then(setM, () => {}); f(); const h = setInterval(f, 10e3); return () => clearInterval(h); }, []);
  const doiMacDinh = o => goi('/api/cai-dat', o).then(x => setChung(c => ({ ...c, macDinh: x })), e => bao(e.message, true));
  const chay = async (ten, dia, than, noi) => { setBan(ten); try { bao(noi((await lam(dia, than)).ketQua)); } catch (e) { if (!e.viec) bao(e.message, true); } setBan(null); };
  const dangChay = ds.some(v => v.trangThai === 'chay');
  return (
    <>
      <div className="dau"><h1>Máy chủ</h1><span className={dangChay ? 'cho' : 'xong'}>{dangChay ? 'Đang xử lý' : 'Đang rảnh'}</span></div>
      <div className="hai">
        <div>
          <h3>Hàng đợi xử lý</h3>
          {ds.length ? <div className="cuon"><table><thead><tr><th>Việc</th><th>Người</th><th>Lúc</th><th>Mất</th><th>Kết quả</th><th><span className="an">Huỷ</span></th></tr></thead><tbody>{ds.slice(0, 25).map(v => <tr key={v.id}>
            <td>{v.nhatKy.length || v.loi ? <details><summary>{v.moTa}</summary><pre className="nhat-ky">{[...v.nhatKy, v.loi].filter(Boolean).join('\n')}</pre></details> : v.moTa}</td><td>{v.nguoi ?? '—'}</td><td>{ngayGio(v.taoLuc)}</td><td>{lau(v)}</td><td className={TT[v.trangThai][1]}>{TT[v.trangThai][0]}</td>
            <td className="nut-dong">{(v.trangThai === 'cho' || v.trangThai === 'chay') && <button type="button" className="nut" onClick={() => goi(`/api/viec/${v.id}/huy`, {}).catch(e => bao(e.message, true))}>Huỷ</button>}</td></tr>)}</tbody></table></div> : <p className="mo">Chưa có việc nào kể từ khi máy chủ khởi động.</p>}
          {tt && <><h3>Bản nháp đang chờ của {tt.ten}</h3>
            {nhap.length ? <><p>{nhap.map(l => l.ten).join(', ')}.</p><button type="button" className="nut chinh" disabled={!!ban} onClick={() => chay('cb', `/api/du-an/${duAn}/cong-bo`, { lop: nhap.map(l => l.ma) }, r => `Đã công bố ${r.lop.length} lớp`)}>{ban === 'cb' ? 'Đang công bố…' : nhap.length === 1 ? 'Công bố' : `Công bố cả ${nhap.length} lớp`}</button></> : <p className="mo">Không có. Người xem đang thấy bản mới nhất của mọi lớp.</p>}</>}
          <h3>Mặc định cho lớp mới</h3>
          <Cong checked={chung?.macDinh.congBo ?? false} onChange={e => doiMacDinh({ congBo: e.target.checked })}>Tự công bố khi xử lý xong</Cong>
          <p className="mo">Từng lớp đặt khác được, ở mục Phương án.</p>
          {duAn && <><h3>Dọn tệp cũ</h3><p className="mo">Mỗi lớp giữ 5 bản công bố gần nhất, các tệp không bản nào dùng nữa thì xoá.</p><button type="button" className="nut" disabled={!!ban} onClick={() => chay('don', `/api/du-an/${duAn}/don`, {}, r => (r.tep ? `Đã xoá ${vn(r.tep)} tệp, lấy lại ${dungLuong(r.bytes)}` : 'Không có tệp nào cần dọn'))}>{ban === 'don' ? 'Đang dọn…' : 'Dọn ngay'}</button></>}
        </div>
        {m && <dl><dt>Ổ đĩa còn trống</dt><dd className={m.diaTrong < 5 * 2 ** 30 ? 'cho' : ''}>{dungLuong(m.diaTrong)}</dd><dt>RAM còn trống</dt><dd className={m.ramTrong < 2 ** 30 ? 'cho' : ''}>{dungLuong(m.ramTrong)} trên {dungLuong(m.ramTong)}</dd><dt>Trang quản lý đang dùng</dt><dd>{dungLuong(m.ramMayChu)}</dd><dt>Số lõi</dt><dd>{m.loi}</dd><dt>Chạy từ</dt><dd>{ngayGio(m.tuLuc)}</dd><dt>Node</dt><dd>{m.node}</dd></dl>}
      </div>
    </>
  );
}
