import { useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import Panel from '../components/Panel.jsx';
import LandMix from '../components/LandMix.jsx';
import LandFilters from '../components/LandFilters.jsx';
import LotInfo from '../components/LotInfo.jsx';
import LopNgam from '../components/LopNgam.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LotGrid from '../components/LotGrid.jsx';
import { layDuLieu } from '../du-lieu.js';
import { bangMauLo, locLoTrong } from '../logic.js';
import { LOC_MAC_DINH, locReducer, thamSoLoc, sapLoTrong } from '../dat-dai.js';

// Dữ liệu tĩnh: tính một lần ở mức module (tham chiếu ổn định cho useMemo của con).
const KPI = layDuLieu('dat-dai-kpi');
const QUY_DAT = layDuLieu('quy-dat');
const LO_TRONG = sapLoTrong(layDuLieu('lo-trong'));
const BANG_MAU = bangMauLo(layDuLieu('thong-tin-lo'));

/** Màn Đất đai & Quy hoạch (toạ độ theo mẫu 02-DatDai, đã bỏ cột công cụ trái). Gắn → tô màu lô theo trạng thái; gỡ → trả màu gốc. */
export default function DatDai({ cauNoi }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const [loc, dispatch] = useReducer(locReducer, LOC_MAC_DINH);

  useEffect(() => {
    // Lớp lô là lõi của màn này (tô màu + chọn lô); màn không có công tắc lớp → ép bật, ghi đè lựa chọn "Ranh lô" ở Tổng quan.
    // Không khôi phục khi gỡ (tránh tranh với công tắc ở Tổng quan). lopLo=false: main.js đã bỏ lớp lô, batLop không ném.
    cauNoi.lenh.batLop('lo', true);
    cauNoi.lenh.toMauLo(BANG_MAU);
    return () => { cauNoi.lenh.toMauLo(null); };
  }, [cauNoi]);

  const ds = useMemo(() => locLoTrong(LO_TRONG, thamSoLoc(loc)), [loc]);

  const chon = (ma) => {
    cauNoi.lenh.chonLo(ma);
    if (cauNoi.get().lopLo === false) return; // không có quyền lớp lô: chỉ chọn trong danh sách, không bay
    Promise.resolve(cauNoi.lenh.bayToiLo(ma)).catch(() => {}); // false đã được main.js báo toast
  };

  return (
    <>
      <KpiBar icon="dat-dai" tieuDe="Đất đai & Quy hoạch" phu="Khu công nghiệp" items={KPI} style={{ left: 16, top: 64, width: 2052, height: 80 }} />
      <Panel tieuDe="Quỹ đất" phu="theo trạng thái" className="db-dd-trai" style={{ left: 16, top: 156, width: 352, bottom: 16 }}>
        <LandMix quyDat={QUY_DAT} />
        <LandFilters loc={loc} dispatch={dispatch} />
      </Panel>
      <LotInfo loChon={tt.loChon} lopLo={tt.lopLo} hienTrangLo={tt.hienTrangLo} style={{ right: 16, top: 64, width: 420, height: 1000 }} />
      <LopNgam kieu="panel" lopNgam={tt.lopNgam} quyHoach={tt.quyHoach} haTang={tt.haTang} onBatLop={(ma, b) => cauNoi.lenh.batLopNgam(ma, b)} onBatQuyHoach={(b) => cauNoi.lenh.batQuyHoach(b)} style={{ left: 384, top: 156, width: 300 }} />
      {tt.cheDoNhin === 'mat-cat'
        ? <TracDoc matCat={tt.matCat} style={{ left: 384, bottom: 16, width: 1676, height: 280 }} />
        : <LotGrid ds={ds} maChon={tt.loChon?.ma ?? null} onChon={chon} style={{ left: 384, bottom: 16, width: 1676, height: 168 }} />}
    </>
  );
}
