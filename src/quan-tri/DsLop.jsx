import { useState } from 'react';
import { khongDau, TEN_NHOM, trangThaiLop, vn } from './dinh-dang.js';
import { di } from './App.jsx';

/** Danh sách lớp theo nhóm; lớp có nháp, đang xử lý hoặc cần xử lý lại thì ghi rõ dưới tên. `nen`: lớp nền của bản dựng, chỉ xem. */
export function DsLop({ ds, nen, dang, duAn, viec, them, coDuAn }) {
  const [tim, setTim] = useState(''), q = khongDau(tim).trim(), khop = ds.filter(l => khongDau(l.ten).includes(q)), khopNen = nen.filter(l => khongDau(l.ten).includes(q)), thuoc = l => (l.ngam ? 'ngam' : l.nhom ?? 'them'), nhom = [...new Set([...Object.keys(TEN_NHOM), ...khop.map(thuoc)])];
  return (
    <aside className="ben" aria-label="Danh sách lớp">
      <button type="button" className="nut chinh" onClick={them}>Thêm dữ liệu</button>
      <input className="tim" type="search" placeholder="Tìm lớp" aria-label="Tìm lớp" value={tim} onChange={e => setTim(e.target.value)} />
      {nhom.map(n => {
        const cua = khop.filter(l => thuoc(l) === n);
        return cua.length > 0 && <section key={n}><h3>{TEN_NHOM[n] ?? n}</h3>{cua.map(l => {
          const [chu, mau] = trangThaiLop(l, viec.find(v => v.lop === l.ma && v.duAn === duAn && v.loai !== 'doc-thu'));
          return <button key={l.ma} type="button" className="dong" aria-current={l.ma === dang ? 'true' : undefined} onClick={() => di(duAn, l.ma)}><i style={{ '--m': l.mau ?? '#7a9cc6' }} /><span>{l.ten}</span><small>{vn(l.soDoiTuong)}</small>{mau !== 'xong' && <em className={mau}>{chu}</em>}</button>;
        })}</section>;
      })}
      {khopNen.length > 0 && <section><h3>Nền, chỉ xem</h3>{khopNen.map(l => <button key={l.ma} type="button" className="dong" aria-current={l.ma === dang ? 'true' : undefined} onClick={() => di(duAn, l.ma)}><i style={{ '--m': l.mau ?? '#8b98a3' }} /><span>{l.ten}</span><small>{vn(l.soDoiTuong)}</small></button>)}</section>}
      {coDuAn && ds.length > 0 && !khop.length && !khopNen.length && <p className="mo">Không có lớp nào khớp.</p>}
    </aside>
  );
}
