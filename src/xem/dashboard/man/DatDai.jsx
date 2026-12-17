import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import Panel from '../components/Panel.jsx';
import LandMix from '../components/LandMix.jsx';
import LandFilters from '../components/LandFilters.jsx';
import LotInfo from '../components/LotInfo.jsx';
import LopNgam from '../components/LopNgam.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LotGrid from '../components/LotGrid.jsx';
import TheTaiSan from '../components/TheTaiSan.jsx';
import NganKeo, { useNganTheoChon } from '../components/NganKeo.jsx';
import DaiDuoi from '../components/DaiDuoi.jsx';
import TamThe, { useTabTheoChon } from '../components/TamThe.jsx';
import { tomTatTracDoc } from '../components/trac-doc.js';
import { KHUNG } from '../khung.js';
import { khoaCua } from '../../tai-san.js';
import { layDuLieu } from '../du-lieu.js';
import { bangMauLo, locLoTrong } from '../logic.js';
import { LOC_MAC_DINH, locReducer, thamSoLoc, sapLoTrong } from '../dat-dai.js';
import { boTri, hopDaiDuoi, kieuHop } from '../bo-tri.js';

// Dữ liệu tĩnh: tính một lần ở mức module (tham chiếu ổn định cho useMemo của con).
const KPI = layDuLieu('dat-dai-kpi');
const QUY_DAT = layDuLieu('quy-dat');
const LO_TRONG = sapLoTrong(layDuLieu('lo-trong'));
const BANG_MAU = bangMauLo(layDuLieu('thong-tin-lo'));

/**
 * Màn Đất đai & Quy hoạch (toạ độ theo khung ở bo-tri.js; k2520 theo mẫu 02-DatDai, đã bỏ cột công cụ trái). Gắn → tô màu lô theo trạng
 * thái; gỡ → trả màu gốc. Khung bảng ngang (k1180): Quỹ đất + Mạng ngầm → ngăn kéo trái; Thông tin lô / thẻ tài sản → ngăn kéo phải
 * (tự mở khi chọn); Lô trống / Trắc dọc → dải dưới gập. Khung bảng dọc (k820): tấm thẻ có tab — Chỉ số / Danh sách (Mạng ngầm +
 * Quỹ đất) / Thông tin (lô hoặc thẻ tài sản; tự chuyển khi chọn) / Dưới (Lô trống hoặc Trắc dọc).
 */
export default function DatDai({ cauNoi, khung }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const B = boTri('dat-dai', khung);
  const [loc, dispatch] = useReducer(locReducer, LOC_MAC_DINH);
  const [moTrai, setMoTrai] = useState(false);
  const [moPhai, setMoPhai] = useNganTheoChon(tt.doiTuongChon, tt.loChon);
  const [moDuoi, setMoDuoi] = useState(false);
  const doc = useTabTheoChon(tt.doiTuongChon, tt.loChon);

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

  const matCat = tt.cheDoNhin === 'mat-cat';
  const kpi = <KpiBar icon="dat-dai" tieuDe="Đất đai & Quy hoạch" phu="Khu công nghiệp" items={KPI} style={kieuHop(B.kpi)} />;
  const quyDat = (st, lop) => (
    <Panel tieuDe="Quỹ đất" phu="theo trạng thái" className={lop} style={st}>
      <LandMix quyDat={QUY_DAT} />
      <LandFilters loc={loc} dispatch={dispatch} />
    </Panel>
  );
  const lopNgam = (st) => <LopNgam kieu="panel" lopNgam={tt.lopNgam} quyHoach={tt.quyHoach} haTang={tt.haTang} onBatLop={(ma, b) => cauNoi.lenh.batLopNgam(ma, b)} onBatQuyHoach={(b) => cauNoi.lenh.batQuyHoach(b)} style={st} />;
  const loGrid = (st) => <LotGrid ds={ds} maChon={tt.loChon?.ma ?? null} onChon={chon} style={st} />;

  if (KHUNG[khung]?.kieu === 'bang-doc') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <TamThe tab={doc.tab} onTab={doc.setTab} mo={doc.mo} onDoi={doc.setMo} style={B.the} styleGap={B.theGap} tabs={[
        { ma: 'chi-so', nhan: 'Chỉ số', noiDung: kpi },
        { ma: 'danh-sach', nhan: 'Danh sách', noiDung: <>{lopNgam()}{quyDat(undefined, 'db-dd-quy')}</> },
        { ma: 'thong-tin', nhan: 'Thông tin', noiDung: coThe
          ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
          : <LotInfo loChon={tt.loChon} lopLo={tt.lopLo} hienTrangLo={tt.hienTrangLo} /> },
        { ma: 'duoi', nhan: 'Dưới', title: matCat ? 'Trắc dọc' : 'Lô trống sẵn sàng cho thuê',
          noiDung: matCat ? <TracDoc matCat={tt.matCat} /> : loGrid() },
      ]} />
    );
  }

  if (KHUNG[khung]?.kieu === 'bang-ngang') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <>
        {kpi}
        <NganKeo ben="trai" tieuDe="Lớp & danh mục" mo={moTrai} onDoi={setMoTrai} style={B.nganTrai}>
          {lopNgam()}
          {quyDat()}
        </NganKeo>
        <NganKeo ben="phai" tieuDe={coThe ? 'Thông tin tài sản' : 'Thông tin lô đất'} mo={moPhai} onDoi={setMoPhai} dongNgoai={false} style={B.nganPhai}>
          {coThe
            ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
            : <LotInfo loChon={tt.loChon} lopLo={tt.lopLo} hienTrangLo={tt.hienTrangLo} />}
        </NganKeo>
        <DaiDuoi tieuDe={matCat ? 'Trắc dọc' : 'Lô trống sẵn sàng cho thuê'} phu={matCat ? tomTatTracDoc(tt.matCat) : `${ds.length} lô · sắp theo mức sẵn sàng hạ tầng`}
          mo={moDuoi} onDoi={setMoDuoi} style={kieuHop(hopDaiDuoi(B, { mo: moDuoi, trai: moTrai, phai: moPhai }))}>
          {matCat ? <TracDoc matCat={tt.matCat} /> : loGrid()}
        </DaiDuoi>
      </>
    );
  }

  return (
    <>
      {kpi}
      {quyDat(B.trai, 'db-dd-trai')}
      <LotInfo loChon={tt.loChon} lopLo={tt.lopLo} hienTrangLo={tt.hienTrangLo} style={B.phai} />
      {lopNgam(B.lopNgam)}
      {matCat
        ? <TracDoc matCat={tt.matCat} style={kieuHop(B.duoiMatCat)} />
        : loGrid(kieuHop(B.duoi))}
    </>
  );
}
