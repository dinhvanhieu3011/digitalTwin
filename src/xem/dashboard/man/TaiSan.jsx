import { useMemo, useState, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import Panel from '../components/Panel.jsx';
import CayTaiSan from '../components/CayTaiSan.jsx';
import DsBaoTri from '../components/DsBaoTri.jsx';
import TheTaiSan from '../components/TheTaiSan.jsx';
import NganKeo, { useNganTheoChon } from '../components/NganKeo.jsx';
import DaiDuoi from '../components/DaiDuoi.jsx';
import TamThe, { useTabTheoChon } from '../components/TamThe.jsx';
import { KHUNG } from '../khung.js';
import { khoaCua } from '../../tai-san.js';
import { thongKeTaiSan, ngayVN } from '../tai-san.js';
import { boTri, hopDaiDuoi, kieuHop } from '../bo-tri.js';

// Chỉ hiện lối tắt có hồ sơ trong bản đang mở. Chọn từ đây dùng cùng lệnh với cây tài sản.
function KhamPha({ theoKhoa, onBay, onChieu }) {
  const ds = ['lo:CC-01', 'lo:HT-01', 'lo:HT-08', 'lo:HT-07'].map(theoKhoa).filter(Boolean);
  return (
    <div className="db-kp">
      <button type="button" className="db-kp__anh" onClick={onChieu}>
        <strong>Khám phá Sông Khoai</strong>
        <span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path fill="currentColor" d="M3 1 15 8 3 15Z"/></svg>Bắt đầu trình diễn</span>
      </button>
      {ds.length ? <>
        <h3>Công trình nổi bật</h3>
        <p>Chọn công trình để đến vị trí trên bản đồ và xem hồ sơ.</p>
        {ds.map(m => <button type="button" key={m.k} className="db-kp__muc" onClick={() => onBay(m.k)}>
          <span><small>{m.k.slice(3)}</small>{m.ten || m.t}</span>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M5 12h14m-6-6 6 6-6 6"/>
          </svg>
        </button>)}
      </> : null}
      <p className="db-kp__goiy">Bạn cũng có thể chọn trực tiếp trên bản đồ hoặc trong cây tài sản bên trái.</p>
    </div>
  );
}

/**
 * Màn Tài sản & Bảo trì (toạ độ theo khung ở bo-tri.js; k2520 theo mẫu 11-TaiSan, bỏ cột công cụ trái). Bản dựng chưa có danh mục → chỉ
 * thông báo dựng lại tile. Khung bảng ngang (k1180): Cây tài sản → ngăn kéo trái; thẻ tài sản → ngăn kéo phải (tự mở khi chọn); Lịch
 * bảo trì → dải dưới gập. Khung bảng dọc (k820): tấm thẻ có tab — Chỉ số (ẩn khi chưa có danh mục) / Danh sách (Cây tài sản) /
 * Thông tin (thẻ tài sản; tự chuyển khi chọn) / Dưới (Lịch bảo trì).
 */
export default function TaiSan({ cauNoi, khung }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const B = boTri('tai-san', khung);
  const ds = tt.taiSan ? cauNoi.lenh.danhMucTaiSan() : null; // tham chiếu ổn định (kho tạo một lần)
  const homNay = tt.taiSan?.homNay ?? null;
  const theoKhoa = useMemo(() => { const m = new Map((ds ?? []).map((x) => [x.k, x])); return (k) => m.get(k) ?? null; }, [ds]);
  const tk = useMemo(() => (ds ? thongKeTaiSan(ds, homNay) : null), [ds, homNay]);
  const bay = (k) => { Promise.resolve(cauNoi.lenh.bayToiTaiSan(k)).catch(() => {}); };
  const khoaChon = khoaCua(tt.doiTuongChon);
  const [moTrai, setMoTrai] = useState(false);
  const [moPhai, setMoPhai] = useNganTheoChon(tt.doiTuongChon, tt.loChon);
  const [moDuoi, setMoDuoi] = useState(false);
  const doc = useTabTheoChon(tt.doiTuongChon, tt.loChon);

  const items = tk ? [
    { nhan: 'Tổng tài sản', giaTri: tk.tong, phu: 'IFC + bảng công trình' },
    { nhan: '% đã lắp', giaTri: Math.round(tk.tyLeLap * 100), donVi: '%', thanh: tk.tyLeLap, phu: 'IFC' },
    { nhan: 'Sắp đến hạn 30 ngày', giaTri: tk.sapHan30, donVi: 'việc', mucDo: 'canh-bao', phu: 'minh hoạ' },
    { nhan: 'Quá hạn', giaTri: tk.quaHan, donVi: 'việc', mucDo: tk.quaHan > 0 ? 'khan' : undefined, phu: 'minh hoạ' },
    { nhan: 'Cây xanh', giaTri: tk.cay, phu: `${tk.catTiaThangNay} lượt cắt tỉa tháng này · minh hoạ` },
    { nhan: 'Tuyến ống / cáp', giaTri: tk.kmTuyen, donVi: 'km', phu: 'IFC' },
  ] : [];

  const coThe = !!ds && !!(khoaChon || tt.doiTuongChon?.cls === 'ha_tang');
  const kpi = <KpiBar className="db-kpi--ts" icon="tai-san" tieuDe="Tài sản & Bảo trì" phu={homNay ? `Tính đến ${ngayVN(homNay)}` : 'GIS → BIM → thiết bị'} items={items} style={kieuHop(B.kpi)} />;
  const cay = (st) => <CayTaiSan ds={ds} theoKhoa={theoKhoa} khoaChon={khoaChon} onBay={bay} cheDoNhin={tt.cheDoNhin} style={st} />;
  const the = (st) => (ds ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" style={st} /> : null);
  const rong = (st) => (!coThe ? (
    <Panel tieuDe="Thông tin tài sản" className="db-ts-rong" style={st}>
      {ds && tt.coTrinhDien && tt.cheDoNhin === '3d' && KHUNG[khung]?.kieu === 'rong'
        ? <KhamPha theoKhoa={theoKhoa} onBay={bay} onChieu={() => cauNoi.lenh.trinhDien('truc')} />
        : <div className="db-ts-trong">{ds ? 'Bấm một đối tượng trên bản đồ hoặc trong cây tài sản' : 'Bản dựng chưa có danh mục tài sản — dựng lại tile'}</div>}
    </Panel>
  ) : null);
  const baoTri = (st) => <DsBaoTri ds={ds} homNay={homNay} khoaChon={khoaChon} onBay={bay} style={st} />;

  if (KHUNG[khung]?.kieu === 'bang-doc') {
    return (
      <TamThe tab={doc.tab} onTab={doc.setTab} mo={doc.mo} onDoi={doc.setMo} style={B.the} styleGap={B.theGap} tabs={[
        { ma: 'chi-so', nhan: 'Chỉ số', noiDung: items.length ? kpi : null },
        { ma: 'danh-sach', nhan: 'Danh sách', noiDung: cay() },
        { ma: 'thong-tin', nhan: 'Thông tin', noiDung: <>{the()}{rong()}</> },
        { ma: 'duoi', nhan: 'Dưới', title: 'Lịch bảo trì', noiDung: baoTri() },
      ]} />
    );
  }

  if (KHUNG[khung]?.kieu === 'bang-ngang') {
    return (
      <>
        {kpi}
        <NganKeo ben="trai" tieuDe="Lớp & danh mục" mo={moTrai} onDoi={setMoTrai} style={B.nganTrai}>{cay()}</NganKeo>
        <NganKeo ben="phai" tieuDe="Thông tin tài sản" mo={moPhai} onDoi={setMoPhai} dongNgoai={false} style={B.nganPhai}>
          {the()}
          {rong()}
        </NganKeo>
        <DaiDuoi tieuDe="Lịch bảo trì" phu={tk ? `${tk.quaHan} quá hạn · ${tk.sapHan30} sắp đến hạn 30 ngày · minh hoạ` : null}
          mo={moDuoi} onDoi={setMoDuoi} style={kieuHop(hopDaiDuoi(B, { mo: moDuoi, trai: moTrai, phai: moPhai }))}>
          {baoTri()}
        </DaiDuoi>
      </>
    );
  }

  return (
    <>
      {kpi}
      {cay(B.trai)}
      {the(B.phai)}
      {rong(B.phai)}
      {baoTri(kieuHop(B.duoi))}
    </>
  );
}
