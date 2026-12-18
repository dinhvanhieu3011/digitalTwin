import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PHAN_HE } from './logic.js';
import { KHUNG, kichThuocKhung } from './khung.js';
import Seg from './components/Seg.jsx';
import CheDoNhin from './components/CheDoNhin.jsx';
import TheTaiSan from './components/TheTaiSan.jsx';
import ThanhTrenGon from './components/ThanhTrenGon.jsx';

// Mỗi màn một chunk: chỉ tải khi mở phân hệ đó.
const MAN = {
  'tong-quan': lazy(() => import('./man/TongQuan.jsx')),
  'dat-dai': lazy(() => import('./man/DatDai.jsx')),
  'tai-san': lazy(() => import('./man/TaiSan.jsx')),
};

// Khung BIM 360° (kèm trình xem three riêng): chunk riêng, chỉ tải khi mở lần đầu.
const KhungBim = lazy(() => import('./components/KhungBim.jsx'));
const Ngap = lazy(() => import('./components/Ngap.jsx').catch(() => ({
  default: ({cauNoi}) => <button className="db-cho-ngap" onClick={cauNoi.lenh.dongNgap}>Không tải được mô phỏng · Trở về</button>,
})));
const CaoDo = lazy(() => import('./components/CaoDo.jsx').catch(() => ({
  default: () => <p role="alert">Không tải được công cụ cao độ. Hãy tải lại trang.</p>,
})));

function KhungCaoDo({tt,cauNoi}) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const dong = () => cauNoi.set({moCaoDo:false});
  return <dialog ref={ref} className="cd-khung" aria-label="Bản đồ cao độ" onCancel={dong}
    onKeyDown={e=>{ if (e.key==='Escape') { e.preventDefault(); dong(); } }}>
    <header><strong>Cao độ</strong><span>{tt.ten}</span>
      <button type="button" autoFocus onClick={dong} aria-label="Đóng bản đồ cao độ">×</button>
    </header>
    <Suspense fallback={<p>Đang mở bản đồ…</p>}>
      <CaoDo url={tt.caoDoUrl} toLL={tt.caoDoLL} toiCanh={tt.cheDoNhin === '3d' ? cauNoi.lenh.toiCaoDo : null}
        moNgap={tt.ngapUrl && tt.cheDoNhin==='3d' ? cauNoi.lenh.moNgap : null} />
    </Suspense>
  </dialog>;
}

/** Trạng thái cầu nối dưới dạng hook (cau-noi.js không import React). */
export function useCauNoi(cauNoi) {
  return useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
}

const coMan = (m) => m.coMan && Object.hasOwn(MAN, m.ma);
const LOGO = <svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true"><rect x="1" y="1" width="26" height="26" rx="7" fill="#1E2227" stroke="rgba(255,255,255,0.12)" /><path d="M7 18 14 21.5 21 18M7 14 14 17.5 21 14 14 10.5 7 14Z" fill="none" stroke="#5BA3F5" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="19.5" cy="8.5" r="2" fill="#F2A93B" /></svg>;
/** Tên rút gọn cho thanh trên gọn: bỏ tiền tố "KCN" ("KCN Amata Sông Khoai" → "Amata Sông Khoai"). */
const tenGon = (ten) => String(ten ?? '').replace(/^KCN\s+/i, '');
const MUC_TAT = (m) => <span key={m.ma} className="db-nav__m is-off" aria-disabled="true" title="Chưa làm">{m.nhan}</span>;
const BAO_CAO = <span className="db-nav__m is-off" aria-disabled="true" title="Chưa có trong đợt này">Báo cáo</span>;

/** Nút "Phân hệ khác ▾": danh sách các phân hệ chưa làm (mờ, như trên thanh ở k2520). Bấm ngoài / Esc → đóng. */
function PhanHeKhac({ ds }) {
  const [mo, setMo] = useState(false);
  const goc = useRef(null);
  useEffect(() => {
    if (!mo) return undefined;
    const ngoai = (e) => { if (!goc.current?.contains(e.target)) setMo(false); };
    // Esc chỉ đóng menu: đánh dấu đã dùng (main.js bỏ qua phím đã defaultPrevented — không đóng ngăn kéo / bỏ chọn cùng lúc)
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); setMo(false); } };
    document.addEventListener('pointerdown', ngoai);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);
  return (
    <div className="db-nav__khac" ref={goc}>
      <button type="button" className={`db-nav__m db-nav__nut-khac${mo ? ' is-mo' : ''}`} aria-expanded={mo} aria-haspopup="true" onClick={() => setMo((v) => !v)}>
        Phân hệ khác <span aria-hidden="true">▾</span>
      </button>
      {mo ? <div className="db-nav__menu" role="group" aria-label="Phân hệ khác">{ds.map(MUC_TAT)}{BAO_CAO}</div> : null}
    </div>
  );
}

/** Thanh phân hệ. `gon` (k1920 / k1440): phân hệ chưa làm gom vào "Phân hệ khác ▾"; k2520: đủ 11 mục + Báo cáo trên thanh. */
function ModuleNav({ phanHe, onChon, gon = false }) {
  const nut = (m) => {
    const act = m.ma === phanHe;
    return <button key={m.ma} type="button" className={`db-nav__m${act ? ' is-act' : ''}`} aria-current={act ? 'page' : undefined} onClick={() => onChon(m.ma)}>{m.nhan}</button>;
  };
  if (gon) {
    return (
      <nav className="db-nav" aria-label="Phân hệ">
        {PHAN_HE.filter(coMan).map(nut)}
        <PhanHeKhac ds={PHAN_HE.filter((m) => !coMan(m))} />
      </nav>
    );
  }
  return (
    <nav className="db-nav" aria-label="Phân hệ">
      {PHAN_HE.map((m) => (coMan(m) ? nut(m) : MUC_TAT(m)))}
      {BAO_CAO}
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

const gioChu = (h) => `${hai(Math.floor(h) % 24)}:${hai(Math.round((h % 1) * 60) % 60)}`;
/** Công cụ cảnh 3D trên thanh trên: nền, giờ trong ngày, về toàn cảnh. */
function CongCuCanh({ tt, lenh, trinhDien }) {
  return (
    <div className="db-tools">
      <Seg nhan="Nền" gia={tt.nen} onChange={lenh.datNen} muc={[{ gia: 've-tinh', nhan: 'Vệ tinh' }, { gia: 'so-do', nhan: 'Sơ đồ', mo: !tt.soDoDuoc }]} />
      <label className="db-gio" title="Giờ trong ngày (nắng, đèn đêm)">
        <span>Giờ</span>
        <input type="range" min="0" max="24" step="0.25" value={tt.gio} aria-label="Giờ trong ngày" onChange={(e) => lenh.datGio(Number(e.target.value))} />
        <output>{gioChu(tt.gio)}</output>
      </label>
      <button type="button" className="db-btn" title="Về toàn cảnh" onClick={() => lenh.veToanCanh()}>Toàn cảnh</button>
      {trinhDien}
    </div>
  );
}

function TrinhDien({ tt, lenh }) {
  return (
    <section className="db-show" aria-label="Trình diễn 3D">
      <div className="db-show__brand">{LOGO} {tt.ten}</div>
      <button className="db-show__back" autoFocus onClick={() => lenh.trinhDien(false)} title="Thoát trình diễn (Esc)">Thoát <span aria-hidden="true">×</span></button>
      {tt.trinhDien === 'kenh' && <button className="db-show__fly" onClick={() => lenh.bayDocKenh()}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d={tt.bayDocKenh ? 'M3 3h10v10H3z' : 'M3 1l11 7-11 7z'} />
        </svg>
        {tt.bayDocKenh ? 'Dừng bay' : 'Bay dọc kênh'}
      </button>}
      <nav aria-label="Góc nhìn">
        {[['toan-canh', 'Toàn cảnh'], ['truc', 'Trục chính'], ['xuong', 'Nhà xưởng'], ['kenh', 'Ven kênh'],
          ['ke', 'Bờ kè'], ['nut', 'Nút giao'], ['nuoc', 'Xử lý nước']].map(([k, ten]) =>
          <button key={k} aria-pressed={tt.trinhDien === k} onClick={() => lenh.trinhDien(k)}>{ten}</button>)}
        <button className="db-show__sun" title="Chuyển giữa buổi sáng, chiều và đêm" aria-label={`Đổi ánh sáng, hiện tại ${gioChu(tt.gio)}`}
          onClick={() => lenh.datGio(tt.gio < 12 ? 16.5 : tt.gio < 18 ? 19 : 8.5)}>
          <span aria-hidden="true">{tt.gio >= 18 || tt.gio < 6 ? '☾' : '☀'}</span> {gioChu(tt.gio)}
        </button>
      </nav>
    </section>
  );
}

export default function App({ cauNoi }) {
  const tt = useCauNoi(cauNoi);
  const ma = Object.hasOwn(KHUNG, tt.khung) ? tt.khung : 'k2520';
  const K = KHUNG[ma];
  const [cuaSo, setCuaSo] = useState(() => [window.innerWidth, window.innerHeight]);
  const Man = MAN[tt.phanHe] ?? MAN['tong-quan'];
  const nutChieu = <>
    {tt.caoDoUrl && <button type="button" className="db-btn db-caodo" title="Bản đồ cao độ và so mực nước"
      aria-label="Cao độ" onClick={() => cauNoi.set({moCaoDo:true})}>
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 19 8 8l3 5 5-10 7 16ZM8 19l3-6m2-4 3 2 3-2" />
      </svg>Cao độ
    </button>}
    {tt.ngapUrl && tt.cheDoNhin==='3d' && <button type="button" className="db-btn db-ngap" title="Mô phỏng ngập 3D"
      onClick={()=>cauNoi.lenh.moNgap()}>
      <svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true">
        <path d="M1 10q3-3 6 0t6 0t6 0M1 15q3-3 6 0t6 0t6 0M10 8V1m-3 3 3-3 3 3"/>
      </svg>Ngập 3D
    </button>}
    {tt.coTrinhDien && tt.cheDoNhin === '3d' ? (
    <button type="button" className="db-btn db-chieu" title="Trình diễn 3D" aria-label="Trình diễn 3D" onClick={() => cauNoi.lenh.trinhDien('truc')}>
      <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 2H2v5m11-5h5v5M2 13v5h5m6 0h5v-5" stroke="currentColor" strokeWidth="1.6" fill="none"/><path d="M8 6v8l6-4z" fill="currentColor"/></svg>
      <span>Trình diễn</span>
    </button>
    ) : null}
  </>;
  useEffect(() => {
    const f = () => setCuaSo([window.innerWidth, window.innerHeight]);
    window.addEventListener('resize', f);
    window.addEventListener('orientationchange', f);
    return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', f); };
  }, []);
  // khung ngang: giữ cao thiết kế, giãn rộng cho kín cửa sổ (mép trái / phải khung = mép cửa sổ); khung dọc: căn giữa như cũ
  const { s, wf, dw } = kichThuocKhung(ma, cuaSo[0], cuaSo[1]);
  const giua = K.kieu === 'bang-doc';
  const kieuKhung = giua
    ? { width: K.w, height: K.h, transform: `translate(-50%, -50%) scale(${s})` }
    : { width: wf, height: K.h, left: 0, transformOrigin: '0 50%', transform: `translateY(-50%) scale(${s})`, '--db-dw': `${dw}px` };

  return (
    <>
    {tt.trinhDien ? <TrinhDien tt={tt} lenh={cauNoi.lenh} /> : null}
    {tt.ngap && <Suspense fallback={<button className="db-cho-ngap" onClick={cauNoi.lenh.dongNgap}>Đang mở mô phỏng · Hủy</button>}>
      <Ngap cauNoi={cauNoi} tt={tt}/>
    </Suspense>}
    {tt.moCaoDo && <KhungCaoDo tt={tt} cauNoi={cauNoi} />}
    <div hidden={!!(tt.trinhDien || tt.ngap)} className={`db-khung db-khung--${K.kieu} db-khung--${ma}`} style={kieuKhung}>
      <header className="db-top">
        {K.kieu !== 'rong' ? (
          <ThanhTrenGon logo={LOGO} ten={tenGon(tt.ten)} phanHe={tt.phanHe} laMan={coMan} onChon={(phanHe) => cauNoi.set({ phanHe })}
            trinhDien={nutChieu} congCu={<CongCuCanh tt={tt} lenh={cauNoi.lenh} />} />
        ) : (
          <>
            <div className="db-brand">
              {LOGO}
              <span className="db-brand__t">
                <span className="db-brand__ten">{tt.ten}</span>
                <span className="db-brand__phu">{tt.phu}</span>
              </span>
            </div>
            <div className="db-top__sep" />
            <ModuleNav phanHe={tt.phanHe} onChon={(phanHe) => cauNoi.set({ phanHe })} gon={ma !== 'k2520'} />
            <span className="db-top__co" />
            <CongCuCanh tt={tt} lenh={cauNoi.lenh} trinhDien={nutChieu} />
            {ma !== 'k1440' ? <DongHo /> : null}
          </>
        )}
      </header>
      <Suspense fallback={null}><Man cauNoi={cauNoi} khung={ma} /></Suspense>
      <CheDoNhin cheDoNhin={tt.cheDoNhin} haTang={tt.haTang} onChon={(ma) => cauNoi.lenh.datCheDoNhin(ma)} />
      {/* thẻ nổi chỉ ở kiểu rộng: bảng ngang đặt thẻ trong ngăn kéo phải, bảng dọc trong tab "Thông tin" của tấm thẻ */}
      {tt.phanHe !== 'tai-san' && K.kieu === 'rong' ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="noi" /> : null}
      <div className="db-minh-hoa">Dữ liệu minh hoạ</div>
      {tt.bimMo ? <Suspense fallback={null}><KhungBim key={tt.bimMo.k} cauNoi={cauNoi} k={tt.bimMo.k} /></Suspense> : null}
    </div>
    </>
  );
}
