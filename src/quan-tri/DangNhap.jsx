import { useState } from 'react';
import { goi } from './goi.js';
import { bao, Hop, O } from './Chung.jsx';

export function DangNhap({ xong }) {
  const [ten, setTen] = useState(''), [mk, setMk] = useState(''), [loi, setLoi] = useState(null), [ban, setBan] = useState(false);
  const gui = async e => {
    e.preventDefault(); setBan(true); setLoi(null);
    try { xong(await goi('/api/dang-nhap', { ten: ten.trim(), matKhau: mk })); } catch (x) { setLoi(x.message); setBan(false); }
  };
  return (
    <form className="dang-nhap" onSubmit={gui}>
      <h1>Máy chủ 3D</h1>
      <p className="mo">Trang quản lý dữ liệu. Đăng nhập để tiếp tục.</p>
      <O nhan="Tên"><input name="ten" autoComplete="username" value={ten} onChange={e => setTen(e.target.value)} required autoFocus /></O>
      <O nhan="Mật khẩu"><input name="mat-khau" type="password" autoComplete="current-password" value={mk} onChange={e => setMk(e.target.value)} required /></O>
      {loi && <p className="loi" role="alert">{loi}</p>}
      <button type="submit" className="nut chinh" disabled={ban}>{ban ? 'Đang kiểm tra…' : 'Đăng nhập'}</button>
    </form>
  );
}

export function DoiMatKhau({ dong }) {
  const [cu, setCu] = useState(''), [moi, setMoi] = useState(''), [loi, setLoi] = useState(null);
  const gui = async e => { e.preventDefault(); try { await goi('/api/mat-khau', { cu, moi }); bao('Đã đổi mật khẩu. Các máy khác đang đăng nhập bằng tên này sẽ bị thoát.'); dong(); } catch (x) { setLoi(x.message); } };
  return (
    <Hop ten="Đổi mật khẩu" dong={dong}>
      <form onSubmit={gui} className="cot-o">
        <O nhan="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" value={cu} onChange={e => setCu(e.target.value)} required autoFocus /></O>
        <O nhan="Mật khẩu mới" ghi="Từ 10 ký tự"><input type="password" autoComplete="new-password" minLength={10} value={moi} onChange={e => setMoi(e.target.value)} required /></O>
        {loi && <p className="loi" role="alert">{loi}</p>}
        <div className="chan"><button type="button" className="nut" onClick={dong}>Thôi</button><button type="submit" className="nut chinh">Đổi</button></div>
      </form>
    </Hop>
  );
}
