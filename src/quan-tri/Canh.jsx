import { useEffect, useRef, useState } from 'react';
import { Canh3D } from './canh3d.js';
import { dungLuong } from './dinh-dang.js';
import { GOC } from './goi.js';
import { Seg } from './Chung.jsx';

/** Khung 3D của lớp đang mở. `ban`: số bản nháp mới nhất, `so`: số lần công bố (đổi thì nạp lại hình); `vat`: đối tượng đang chọn { khoa, hinh } | null; `bayToi`: { ll, cao, co, lan } | null */
export function Canh({ duAn, lop, ban, so, coNhap, coDung, ngam, o, vat, khiBam, bayToi }) {
  const cv = useRef(null), canh = useRef(null), bam = useRef(khiBam);
  const [nhin, setNhin] = useState('xa'), [xem, setXem] = useState('nhap'), [nen, setNen] = useState(true), [to, setTo] = useState(false), [tai, setTai] = useState({ so: 0, byte: 0 }), [loi, setLoi] = useState(null), [cho, setCho] = useState(true);
  bam.current = khiBam;
  useEffect(() => {
    try { canh.current = new Canh3D(cv.current, { khiBam: k => bam.current(k), khiTai: setTai }); } catch { setLoi('Trình duyệt này không mở được hình 3D (cần WebGL 2).'); return; }
    window.canhQuanTri = canh.current; // kiểm thử trình duyệt đọc trạng thái hình qua đây
    return () => { canh.current.huy(); canh.current = null; };
  }, []);
  const banXem = coNhap && xem === 'dung' ? 'dung' : 'nhap';
  useEffect(() => { setNhin('xa'); setXem('nhap'); }, [duAn, lop]);
  useEffect(() => {
    if (!canh.current) return;
    let bo = false;
    setCho(true); setLoi(null);
    canh.current.hien({ duAn, ma: lop, may: `${GOC}${banXem === 'dung' ? '/dung' : ''}`, ngam }).then(co => { if (bo || co === null) return; setCho(false); if (!co) setLoi('Lớp chưa có hình: cần xử lý xong một lần.'); }, e => { if (!bo) { setCho(false); setLoi(`Chưa tải được hình: ${e.message}`); } });
    return () => { bo = true; };
  }, [duAn, lop, ban, so, banXem, ngam]);
  useEffect(() => { canh.current?.datChon(vat); }, [vat]);
  useEffect(() => { canh.current?.datNen(nen); }, [nen]);
  useEffect(() => { if (bayToi) { canh.current?.nhinGan(bayToi.ll, bayToi.cao, bayToi.co); setNhin(null); } }, [bayToi]);
  const doiNhin = async v => {
    setNhin(v);
    if (v === 'xa') canh.current?.nhinXa();
    else { const d = await canh.current?.choDong(o).catch(() => null); if (d) canh.current?.nhinGan(d.ll, 0, d.co); }
  };
  return (
    <div className={`canh${to ? ' to' : ''}`}>
      <canvas ref={cv} aria-label="Hình 3D của lớp. Kéo để di chuyển, giữ chuột phải để xoay, cuộn để lại gần, bấm vào vật để chọn." />
      {(loi || cho) && <div className="canh-bao" role="status">{loi ?? 'Đang tải hình…'}</div>}
      <div className="canh-tren">
        {coNhap && coDung && <Seg toi nhan="Bản đang xem" gia={banXem} doi={setXem} ds={[['nhap', 'Bản nháp'], ['dung', 'Đang dùng']]} />}
        <span className="day" />
        <button type="button" className="canh-nut" aria-pressed={nen} onClick={() => setNen(!nen)}>Nền</button>
        <button type="button" className="canh-nut" aria-pressed={to} onClick={() => setTo(!to)}>{to ? 'Thu nhỏ' : 'Phóng to'}</button>
      </div>
      <div className="canh-duoi">
        <Seg toi nhan="Khoảng cách nhìn" gia={nhin} doi={doiNhin} ds={[['xa', 'Nhìn từ xa'], ['gan', 'Lại gần']]} />
        <span className="day" />
        <span className="tai">Đã tải {dungLuong(tai.byte)} trong {tai.so} yêu cầu</span>
      </div>
    </div>
  );
}
