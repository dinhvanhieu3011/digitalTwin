import { useCallback, useEffect, useState } from 'react';
import { goi, lam } from './goi.js';
import { trangThaiLop } from './dinh-dang.js';
import { bao, HoiLai } from './Chung.jsx';
import { Canh } from './Canh.jsx';
import { di } from './App.jsx';
import { DuLieu } from './muc/DuLieu.jsx';
import { PhuongAn } from './muc/PhuongAn.jsx';
import { HienThi } from './muc/HienThi.jsx';
import { OvaDungLuong } from './muc/O.jsx';
import { LichSu } from './muc/LichSu.jsx';
import { DungLop } from './muc/DungLop.jsx';

const MUC = { 'du-lieu': ['Dữ liệu', DuLieu], 'phuong-an': ['Phương án', PhuongAn], 'hien-thi': ['Cách hiển thị', HienThi], o: ['Ô và dung lượng', OvaDungLuong], 'lich-su': ['Lịch sử', LichSu], dung: ['Dùng lớp', DungLop] };

/** Một lớp: hình 3D và sáu mục. `tt`: tình trạng cả dự án (nạp lại sau mỗi việc), `viec`: các việc chưa xong. */
export function TrangLop({ duAn, tt, lop, muc, chung, viec, thay }) {
  const t = tt.lop.find(l => l.ma === lop), goc = `/api/du-an/${duAn}/lop/${lop}`;
  const [l, setL] = useState(null), [loi, setLoi] = useState(null), [chon, setChon] = useState(null), [vat, setVat] = useState(null), [bay, setBay] = useState(null), [hoi, setHoi] = useState(null);
  const dau = JSON.stringify([t.moi, t.dangDung, t.canXuLy, t.ten, t.tuDong, t.luc]);
  const nap = useCallback(() => goi(goc).then(x => { setL(x); setLoi(null); }, e => setLoi(e.message)), [goc]);
  useEffect(() => { nap(); }, [nap, dau]);
  useEffect(() => { // đối tượng đang chọn, từ bảng hay từ hình 3D: đọc đủ thuộc tính và hình
    if (!chon) { setVat(null); return; }
    let bo = false;
    goi(`${goc}/dong/${encodeURIComponent(chon)}`).then(d => { if (!bo) setVat(d); }, () => { if (!bo) { setChon(null); setVat(null); } });
    return () => { bo = true; };
  }, [goc, chon, t.moi, t.canXuLy]);
  /** Gửi việc của lớp, báo kết quả; hỏng thì App đã báo lỗi từ kênh sự kiện, ở đây chỉ trả null. */
  const chay = useCallback(async (viec, than, noi) => {
    try {
      const r = await lam(viec.startsWith('/') ? viec : `${goc}/${viec}`, than), cb = r.ketQua?.congBo;
      if (!than.xoa) await nap();
      bao(cb?.so ? `${noi}, đã công bố` : cb?.cho ? `${noi}. Chờ bạn xem lại trước khi công bố: ${cb.cho.join('; ')}` : noi);
      return r.ketQua ?? {};
    } catch (e) { if (!e.viec) bao(e.message, true); return null; }
  }, [goc, nap]);
  const dangLam = viec.find(v => v.lop === lop && v.duAn === duAn && v.loai !== 'doc-thu') ?? null, [chu, mau] = trangThaiLop(t, dangLam);
  const M = MUC[muc]?.[1] ?? DuLieu, congBo = () => chay(`/api/du-an/${duAn}/cong-bo`, { lop: [lop] }, 'Người xem đã thấy bản mới');
  /** Hỏi máy chủ ngay lúc bấm: bản nháp vừa đổi xong mà chi tiết lớp chưa kịp tải lại thì không được bỏ qua phần cảnh báo. */
  const xinCongBo = async () => { try { const x = await goi(goc); setL(x); if (x.phanh.length) setHoi(x.phanh); else congBo(); } catch (e) { bao(e.message, true); } };
  if (loi) return <p className="loi" role="alert">{loi}</p>;
  return (
    <>
      <div className="dau">
        <h1>{t.ten}</h1>
        <span className={mau} role="status">{chu}{!dangLam && t.moi ? `, bản ${t.moi}` : ''}</span>
        <div className="cuoi">
          {l?.cachVe && <button type="button" className="nut" onClick={() => thay(l)}>Thay dữ liệu</button>}
          {t.canXuLy ? <button type="button" className="nut chinh" disabled={!!dangLam} onClick={() => chay('xu-ly', {}, 'Đã xử lý xong')}>Xử lý lớp</button>
            : t.nhap && <button type="button" className="nut chinh" disabled={!!dangLam} onClick={xinCongBo}>Công bố</button>}
        </div>
      </div>
      <Canh duAn={duAn} lop={lop} ban={t.moi} so={tt.so} coNhap={t.nhap} coDung={t.dangDung != null} ngam={t.nhom === 'ngam'} o={l?.ban?.o ?? []} vat={vat} khiBam={setChon} bayToi={bay} />
      <div className="tab" role="tablist">{Object.entries(MUC).map(([k, [ten]]) => <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={k === muc} onClick={() => di(duAn, lop, k)}>{ten}</button>)}</div>
      <div className="noi" role="tabpanel" aria-labelledby={`tab-${muc}`}>{l && <M key={muc === 'du-lieu' ? muc : `${muc}-${l.ban?.ban}`} l={l} t={t} goc={goc} duAn={duAn} chung={chung} chay={chay} dangLam={!!dangLam} chon={chon} setChon={setChon} vat={vat} bay={d => setBay({ ll: d.ll, cao: d.viTri[2], co: d.co, lan: Date.now() })} />}</div>
      {hoi && <HoiLai ten={`Công bố ${t.ten}?`} noi={`Bản nháp này khác nhiều so với bản đang dùng: ${hoi.join('; ')}.`} nut="Vẫn công bố" dong={() => setHoi(null)} lam={congBo} />}
    </>
  );
}
