import { useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import StatusList from '../components/StatusList.jsx';
import AlertList from '../components/AlertList.jsx';
import Timeline from '../components/Timeline.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LayerToggles from '../components/LayerToggles.jsx';
import { layDuLieu } from '../du-lieu.js';
import { ghepKpiTongQuan } from '../tong-quan.js';
import { boTri } from '../bo-tri.js';

// Dữ liệu tĩnh: tính một lần ở mức module để tham chiếu ổn định (Timeline useMemo theo `du`).
const KPI = ghepKpiTongQuan();
const HE_THONG = layDuLieu('trang-thai-he-thong');
const CANH_BAO = layDuLieu('canh-bao');
const DONG_THOI_GIAN = layDuLieu('dong-thoi-gian');

/** Màn Tổng quan: 5 khối đặt tuyệt đối trong khung (toạ độ theo khung ở bo-tri.js; k2520 theo mẫu 01-TongQuan, đã bỏ cột công cụ trái). */
export default function TongQuan({ cauNoi, khung }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const B = boTri('tong-quan', khung);
  return (
    <>
      <KpiBar icon="tong-quan" tieuDe="Tổng quan KCN" phu="Hôm nay" items={KPI} style={B.kpi} />
      <StatusList ds={HE_THONG} className="db-tq-trai" style={B.trai} />
      <LayerToggles lopBat={tt.lopBat} lopLo={tt.lopLo} onBat={(ma, b) => cauNoi.lenh.batLop(ma, b)} style={B.lop}
        ngam={{ lopNgam: tt.lopNgam, quyHoach: tt.quyHoach, haTang: tt.haTang, onBatLop: (ma, b) => cauNoi.lenh.batLopNgam(ma, b), onBatQuyHoach: (b) => cauNoi.lenh.batQuyHoach(b) }} />
      <AlertList ds={CANH_BAO} style={B.phai} />
      {tt.cheDoNhin === 'mat-cat'
        ? <TracDoc matCat={tt.matCat} style={B.duoiMatCat} />
        : <Timeline du={DONG_THOI_GIAN} style={B.duoi} />}
    </>
  );
}
