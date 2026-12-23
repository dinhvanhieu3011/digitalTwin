import { useEffect, useState } from 'react';
import { goi } from './goi.js';
import { giaTriHien, nhanCot, vn } from './dinh-dang.js';
import { TEN_LOAI } from '../xem/che-do-nhin.js';
import { Canh } from './Canh.jsx';
import { DungLop } from './muc/DungLop.jsx';

const MOI_TRANG = 50;
const NHAN = { khoa: 'Mã', ten: 'Tên', loai: 'Loại', caoM: 'Cao (m)', trangThai: 'Thi công', tinhTrang: 'Tình trạng', ngayLapDat: 'Ngày lắp', hanBaoTri: 'Hạn bảo trì' };
const GIA_TRI = { loai: { ...TEN_LOAI, 'cong-trinh': 'Công trình' }, trangThai: { 'da-lam': 'Đã làm', 'dang-lam': 'Đang làm', 'chua-lam': 'Chưa làm' }, tinhTrang: { tot: 'Tốt', 'can-kiem-tra': 'Cần kiểm tra', 'qua-han': 'Quá hạn', 'chua-lap': 'Chưa lắp' } };
/** Lớp nền lấy từ bản dựng: xem hình, tra bảng, lấy địa chỉ. Muốn đổi thì dựng bản mới từ thiết kế. */
export function TrangNen({ duAn, tt, l, chung }) {
  const [tu, setTu] = useState(0), [r, setR] = useState(null), [bay, setBay] = useState(null), [loi, setLoi] = useState(null);
  useEffect(() => { let bo = false; goi(`/dung/ogc/${duAn}/collections/${l.ma}/items?limit=${MOI_TRANG}&offset=${tu}`).then(x => { if (!bo) setR(x); }, e => setLoi(e.message)); return () => { bo = true; }; }, [duAn, l.ma, tu]);
  const cot = l.cot.filter(c => c.ten !== 'hoSo').map(c => ({ ...c, nhan: NHAN[c.ten], nhanChon: GIA_TRI[c.ten] })).sort((a, b) => (b.ten === 'ten') - (a.ten === 'ten')), toi = d => { const c = d.geometry?.coordinates?.flat(4); if (c) setBay({ ll: c.slice(0, 2), cao: 0, co: 60, lan: Date.now() }); };
  return (
    <>
      <div className="dau"><h1>{l.ten}</h1><span className="mo">Lớp nền của bản dựng v{tt.nen.rev}, chỉ xem</span></div>
      <Canh duAn={duAn} lop={l.ma} ban={tt.nen.rev} so={0} coNhap={false} coDung ngam={false} o={[]} vat={null} khiBam={() => {}} bayToi={bay} />
      <div className="noi">
        <p className="mo">Lớp này dựng từ hồ sơ thiết kế cùng cả khu, nên muốn đổi thì phải dựng bản mới. Các lớp khác trong danh sách sửa được ngay tại đây.</p>
        {loi && <p className="loi" role="alert">{loi}</p>}
        {r && <><div className="cuon"><table className="bang"><thead><tr>{cot.map(c => <th key={c.ten}>{nhanCot(c)}{c.minhHoa && <small> minh hoạ</small>}</th>)}</tr></thead><tbody>{r.features.map(d => <tr key={d.id} onClick={() => toi(d)}>{cot.map(c => <td key={c.ten}>{giaTriHien(c, d.properties[c.ten])}</td>)}</tr>)}</tbody></table></div>
          {r.numberMatched > MOI_TRANG && <div className="trang-so"><button type="button" className="nut" disabled={!tu} onClick={() => setTu(tu - MOI_TRANG)}>Trang trước</button><span className="mo">{vn(tu + 1)} đến {vn(Math.min(tu + MOI_TRANG, r.numberMatched))} trong {vn(r.numberMatched)}</span><button type="button" className="nut" disabled={tu + MOI_TRANG >= r.numberMatched} onClick={() => setTu(tu + MOI_TRANG)}>Trang sau</button></div>}</>}
        <DungLop l={{ ma: l.ma, tile: l.tile.map(t => t.ma) }} t={{ dangDung: 1 }} duAn={duAn} chung={chung} />
      </div>
    </>
  );
}
