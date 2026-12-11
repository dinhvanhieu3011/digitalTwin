import { useEffect, useState, useSyncExternalStore } from 'react';
import TongQuan from './man/TongQuan.jsx';
import DatDai from './man/DatDai.jsx';

const RONG = 2520, CAO = 1080;

/** Trạng thái cầu nối dưới dạng hook (cau-noi.js không import React). */
export function useCauNoi(cauNoi) {
  return useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
}

// 11 phân hệ theo mẫu KCN_Digital_Twin_HTML (01…11); mới có hai màn đầu.
const MUC = [
  { ma: 'tong-quan', nhan: 'Tổng quan' },
  { ma: 'dat-dai', nhan: 'Đất đai & Quy hoạch' },
  { ma: 'khach-hang', nhan: 'Khách hàng & Hợp đồng' },
  { ma: 'cap-dien', nhan: 'Cấp điện' },
  { ma: 'cap-nuoc', nhan: 'Cấp nước' },
  { ma: 'thoat-nuoc', nhan: 'Thoát nước' },
  { ma: 'xlnt', nhan: 'Xử lý nước thải' },
  { ma: 'moi-truong', nhan: 'Môi trường' },
  { ma: 'an-ninh', nhan: 'An ninh & CCTV' },
  { ma: 'giao-thong', nhan: 'Giao thông & Logistics' },
  { ma: 'tai-san', nhan: 'Tài sản & Bảo trì' },
];
const LAM_DUOC = new Set(['tong-quan', 'dat-dai']);

function ModuleNav({ phanHe, onChon }) {
  return (
    <nav className="db-nav" aria-label="Phân hệ">
      {MUC.map((m) => {
        const duoc = LAM_DUOC.has(m.ma);
        const act = duoc && m.ma === phanHe;
        return duoc ? (
          <button key={m.ma} type="button" className={`db-nav__m${act ? ' is-act' : ''}`} aria-current={act ? 'page' : undefined} onClick={() => onChon(m.ma)}>{m.nhan}</button>
        ) : (
          <span key={m.ma} className="db-nav__m is-off" aria-disabled="true" title="Chưa làm">{m.nhan}</span>
        );
      })}
    </nav>
  );
}

const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const hai = (n) => String(n).padStart(2, '0');
function DongHo() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="db-clock">
      <span className="db-clock__g">{`${hai(now.getHours())}:${hai(now.getMinutes())}:${hai(now.getSeconds())}`}</span>
      <span className="db-clock__n">{`${THU[now.getDay()]}, ${hai(now.getDate())}/${hai(now.getMonth() + 1)}/${now.getFullYear()}`}</span>
    </div>
  );
}

function tyLe() {
  return Math.min(window.innerWidth / RONG, window.innerHeight / CAO);
}

export default function App({ cauNoi }) {
  const tt = useCauNoi(cauNoi);
  const [s, setS] = useState(tyLe);
  useEffect(() => {
    const f = () => setS(tyLe());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  return (
    <div className="db-khung" style={{ width: RONG, height: CAO, transform: `translate(-50%, -50%) scale(${s})` }}>
      <header className="db-top">
        <div className="db-brand">
          <svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true"><rect x="1" y="1" width="26" height="26" rx="7" fill="#1E2227" stroke="rgba(255,255,255,0.12)" /><path d="M7 18 14 21.5 21 18M7 14 14 17.5 21 14 14 10.5 7 14Z" fill="none" stroke="#5BA3F5" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="19.5" cy="8.5" r="2" fill="#F2A93B" /></svg>
          <span className="db-brand__t">
            <span className="db-brand__ten">{tt.ten}</span>
            <span className="db-brand__phu">{tt.phu}</span>
          </span>
        </div>
        <div className="db-top__sep" />
        <ModuleNav phanHe={tt.phanHe} onChon={(phanHe) => cauNoi.set({ phanHe })} />
        <span className="db-top__co" />
        <DongHo />
        <button type="button" className="db-btn" onClick={() => cauNoi.lenh.doiCheDo('sa-ban')}>Sa bàn</button>
      </header>
      {/* Sa bàn: không dựng màn nào → hàm dọn của màn (vd. DatDai trả màu lô) chạy ngay. */}
      {tt.cheDo === 'sa-ban' ? null : tt.phanHe === 'dat-dai' ? <DatDai cauNoi={cauNoi} /> : <TongQuan cauNoi={cauNoi} />}
      <div className="db-minh-hoa">Dữ liệu minh họa</div>
    </div>
  );
}
