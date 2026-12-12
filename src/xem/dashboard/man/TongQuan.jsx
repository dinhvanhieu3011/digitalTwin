import { useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import StatusList from '../components/StatusList.jsx';
import AlertList from '../components/AlertList.jsx';
import Timeline from '../components/Timeline.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LayerToggles from '../components/LayerToggles.jsx';
import { layDuLieu } from '../du-lieu.js';
import { ghepKpiTongQuan } from '../tong-quan.js';

// Dữ liệu tĩnh: tính một lần ở mức module để tham chiếu ổn định (Timeline useMemo theo `du`).
const KPI = ghepKpiTongQuan();
const HE_THONG = layDuLieu('trang-thai-he-thong');
const CANH_BAO = layDuLieu('canh-bao');
const DONG_THOI_GIAN = layDuLieu('dong-thoi-gian');

/** Màn Tổng quan: 5 khối đặt tuyệt đối trong khung 2520×1080 (toạ độ theo mẫu 01-TongQuan, đã bỏ cột công cụ trái). */
export default function TongQuan({ cauNoi }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  return (
    <>
      <KpiBar icon="tong-quan" tieuDe="Tổng quan KCN" phu="Hôm nay" items={KPI} style={{ left: 16, top: 64, width: 2052, height: 80 }} />
      <StatusList ds={HE_THONG} style={{ left: 16, top: 156, width: 352 }} />
      <LayerToggles lopBat={tt.lopBat} lopLo={tt.lopLo} onBat={(ma, b) => cauNoi.lenh.batLop(ma, b)} style={{ left: 16, bottom: 16, width: 352, maxHeight: 296 }}
        ngam={{ lopNgam: tt.lopNgam, quyHoach: tt.quyHoach, haTang: tt.haTang, onBatLop: (ma, b) => cauNoi.lenh.batLopNgam(ma, b), onBatQuyHoach: (b) => cauNoi.lenh.batQuyHoach(b) }} />
      <AlertList ds={CANH_BAO} style={{ right: 16, top: 64, width: 420, height: 1000 }} />
      {tt.cheDoNhin === 'mat-cat'
        ? <TracDoc matCat={tt.matCat} style={{ left: 384, bottom: 16, width: 1676, height: 280 }} />
        : <Timeline du={DONG_THOI_GIAN} style={{ left: 384, bottom: 16, width: 1676, height: 128 }} />}
    </>
  );
}
