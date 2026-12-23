import { useCallback, useEffect, useMemo, useState } from 'react';
import { goi, khiHetPhien, ngheXong, theoDoi, useViec } from './goi.js';
import { Bao, bao } from './Chung.jsx';
import { DangNhap, DoiMatKhau } from './DangNhap.jsx';
import { DsLop } from './DsLop.jsx';
import { TrangLop } from './TrangLop.jsx';
import { TrangNen } from './TrangNen.jsx';
import { MayChu } from './MayChu.jsx';
import { ThemDuLieu } from './ThemDuLieu.jsx';

/** '#/songkhoai/cap-nuoc/phuong-an' → [dự án, lớp, mục]; '#/may-chu' → trang máy chủ. */
const docDiaChi = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
export const di = (...ds) => { location.hash = `/${ds.filter(Boolean).map(encodeURIComponent).join('/')}`; };

export function App() {
  const [toi, setToi] = useState(undefined);
  useEffect(() => { khiHetPhien(() => setToi(null)); goi('/api/toi').then(setToi, () => setToi(null)); }, []);
  if (toi === undefined) return null;
  return <>{toi ? <TrangChinh toi={toi} thoat={() => goi('/api/thoat', {}).finally(() => setToi(null))} /> : <DangNhap xong={setToi} />}<Bao /></>;
}

function TrangChinh({ toi, thoat }) {
  const [dc, setDc] = useState(docDiaChi), [chung, setChung] = useState(null), [dsDuAn, setDsDuAn] = useState(null), [tt, setTt] = useState(null), [them, setThem] = useState(null), [moVat, setMoVat] = useState(null), [matKhau, setMatKhau] = useState(false), [loi, setLoi] = useState(null);
  const viec = useViec();
  useEffect(() => { const f = () => setDc(docDiaChi()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(theoDoi, []);
  const napDuAn = useCallback(() => goi('/api/du-an').then(ds => { setDsDuAn(ds); return ds; }), []);
  useEffect(() => { Promise.all([goi('/api/chung').then(setChung), napDuAn()]).catch(e => setLoi(e.message)); }, [napDuAn]);

  const mayChu = dc[0] === 'may-chu', nho = localStorage.getItem('quan-tri.du-an'), duAn = dsDuAn?.find(d => d.ma === (mayChu ? nho : dc[0]))?.ma ?? dsDuAn?.find(d => d.ma === nho)?.ma ?? dsDuAn?.[0]?.ma ?? null, lop = mayChu ? null : dc[1], muc = dc[2] || 'du-lieu';
  useEffect(() => { if (duAn) localStorage.setItem('quan-tri.du-an', duAn); }, [duAn]);
  const napLai = useCallback(() => (duAn ? goi(`/api/du-an/${duAn}`).then(setTt, e => setLoi(e.message)) : setTt(null)), [duAn]);
  useEffect(() => { setTt(null); napLai(); }, [napLai]);
  useEffect(() => ngheXong(v => { // việc nào xong cũng có thể đổi danh sách lớp
    if (v.loai === 'doc-thu') return;
    if (v.duAn === duAn) napLai();
    if (['tao-du-an', 'go', 'nap-tep', 'nap-mo-hinh'].includes(v.loai)) napDuAn();
    if (v.trangThai === 'hong') bao(`${v.moTa}: ${v.loi}`, true); else if (['nap-tep', 'nap-mo-hinh'].includes(v.loai) && v.trangThai === 'xong') bao(`${v.moTa}: xong`);
  }), [duAn, napLai, napDuAn]);

  const lopDung = tt?.lop.find(l => l.ma === lop) ?? null, lopNen = lopDung ? null : tt?.nen?.lop.find(l => l.ma === lop) ?? null;
  useEffect(() => { // chưa chọn lớp nào, hoặc lớp vừa bị xoá: mở lớp đầu tiên của danh sách
    if (mayChu || !tt || tt.ma !== duAn || lopDung || lopNen) return;
    const ma = tt.lop[0]?.ma;
    if (ma) history.replaceState(null, '', `#/${duAn}/${ma}`); else if (dc[0] !== duAn || lop) history.replaceState(null, '', `#/${duAn}`);
    if (ma || lop) setDc(docDiaChi());
  }, [mayChu, tt, duAn, lopDung, lopNen, lop, dc]);
  useEffect(() => { // thả tệp vào chỗ nào của trang cũng được
    const giu = e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }, tha = e => { if (e.dataTransfer?.files.length) { e.preventDefault(); setThem(cu => cu ?? { tepDau: e.dataTransfer.files[0] }); } };
    addEventListener('dragover', giu); addEventListener('drop', tha);
    return () => { removeEventListener('dragover', giu); removeEventListener('drop', tha); };
  }, []);
  const dangLam = useMemo(() => viec.filter(v => v.trangThai === 'cho' || v.trangThai === 'chay'), [viec]), chay = dangLam.find(v => v.trangThai === 'chay' && v.loai !== 'doc-thu');

  return (
    <div className="khung">
      <header className="tren">
        <b>Máy chủ 3D</b>
        {dsDuAn?.length > 1 ? <select aria-label="Dự án" value={duAn} onChange={e => di(e.target.value)}>{dsDuAn.map(d => <option key={d.ma} value={d.ma}>{d.ten}</option>)}</select> : <span className="mo">{dsDuAn?.[0]?.ten}</span>}
        <nav aria-label="Trang"><button type="button" aria-current={mayChu ? undefined : 'page'} onClick={() => di(duAn, tt?.lop[0]?.ma)}>Lớp</button><button type="button" aria-current={mayChu ? 'page' : undefined} onClick={() => di('may-chu')}>Máy chủ</button></nav>
        <span className="day" />
        {chay && <span className="dang-lam" role="status"><i />{chay.moTa}{dangLam.length > 1 ? `, còn ${dangLam.length - 1} việc chờ` : ''}</span>}
        <details className="nguoi"><summary>{toi.ten}</summary><div><button type="button" onClick={() => setMatKhau(true)}>Đổi mật khẩu</button><button type="button" onClick={thoat}>Thoát</button></div></details>
      </header>
      <DsLop ds={tt?.lop ?? []} nen={tt?.nen?.lop ?? []} dang={lop} duAn={duAn} viec={dangLam} them={() => setThem({})} coDuAn={!!dsDuAn?.length} />
      <main>
        {loi && <p className="loi" role="alert">{loi}</p>}
        {mayChu ? <MayChu chung={chung} setChung={setChung} duAn={duAn} tt={tt} viec={viec} />
          : dsDuAn && !dsDuAn.length ? <div className="trong"><h1>Chưa có dự án nào</h1><p>Bấm Thêm dữ liệu rồi thả một tệp vào: dự án mới được tạo ngay từ tệp đó.</p></div>
            : lopNen && chung ? <TrangNen key={`${duAn}/${lop}`} duAn={duAn} tt={tt} l={lopNen} chung={chung} /> : tt && !tt.lop.length ? <div className="trong"><h1>{tt.ten} chưa có lớp nào</h1><p>Bấm Thêm dữ liệu để đưa lớp đầu tiên vào.</p></div>
              : lopDung && chung && tt.ma === duAn && <TrangLop key={`${duAn}/${lop}`} duAn={duAn} tt={tt} lop={lop} muc={muc} chung={chung} viec={dangLam} them={setThem} moVat={moVat?.lop === lop && moVat.duAn === duAn ? moVat : null} />}
      </main>
      {them && chung && <ThemDuLieu {...them} chung={chung} duAn={duAn} dsDuAn={dsDuAn ?? []} lopMoHinh={tt?.lop.filter(l => l.moHinh) ?? []} dong={() => setThem(null)} xong={async (d, l, vat) => { setThem(null); await napDuAn(); if (d === duAn) await napLai(); di(d, l); if (vat) setMoVat({ duAn: d, lop: l, ...vat }); }} />}
      {matKhau && <DoiMatKhau dong={() => setMatKhau(false)} />}
    </div>
  );
}
