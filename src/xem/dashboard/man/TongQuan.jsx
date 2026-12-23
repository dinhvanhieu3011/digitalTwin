import { useState, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import HaTang from '../components/HaTang.jsx';
import NguonSoLieu from '../components/NguonSoLieu.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LayerToggles from '../components/LayerToggles.jsx';
import TheTaiSan from '../components/TheTaiSan.jsx';
import NganKeo, { useNganTheoChon } from '../components/NganKeo.jsx';
import DaiDuoi from '../components/DaiDuoi.jsx';
import TamThe, { useTabTheoChon } from '../components/TamThe.jsx';
import { dsHaTang, kpiTongQuan } from '../tong-quan.js';
import { boTri, hopDaiDuoi, kieuHop } from '../bo-tri.js';
import { KHUNG } from '../khung.js';
import { khoaCua } from '../../tai-san.js';
import { tomTatTracDoc } from '../components/trac-doc.js';

// Dữ liệu tĩnh: tính một lần ở mức module.
const KPI = kpiTongQuan();
const HA_TANG = dsHaTang();

/**
 * Màn Tổng quan: chỉ số theo quy hoạch và thiết kế, các mạng hạ tầng, nguồn số liệu; toạ độ theo khung ở bo-tri.js. Chưa có số vận hành nên không có cảnh báo hay
 * dòng thời gian. Khung bảng ngang (k1180): Hạ tầng + Lớp hiển thị → ngăn kéo trái; Nguồn số liệu / thẻ tài sản → ngăn kéo phải (tự mở khi chọn); Trắc dọc → dải dưới gập.
 * Khung bảng dọc (k820): tấm thẻ có tab — Chỉ số / Danh sách (Hạ tầng + Lớp hiển thị) / Thông tin (Nguồn số liệu hoặc thẻ tài sản; tự chuyển khi chọn) / Dưới (Trắc dọc).
 */
export default function TongQuan({ cauNoi, khung }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const B = boTri('tong-quan', khung);
  const [moTrai, setMoTrai] = useState(false);
  const [moPhai, setMoPhai] = useNganTheoChon(tt.doiTuongChon, tt.loChon);
  const [moDuoi, setMoDuoi] = useState(false);
  const doc = useTabTheoChon(tt.doiTuongChon, tt.loChon);
  const matCat = tt.cheDoNhin === 'mat-cat';
  const kpi = <KpiBar icon="tong-quan" tieuDe="Tổng quan KCN" phu="Quy hoạch và thiết kế" items={KPI} style={kieuHop(B.kpi)} />;
  const lop = (st) => (
    <LayerToggles lopBat={tt.lopBat} lopThem={tt.lopThem} lopLo={tt.lopLo} onBat={(ma, b) => cauNoi.lenh.batLop(ma, b)} style={st}
      ngam={{ lopNgam: tt.lopNgam, quyHoach: tt.quyHoach, haTang: tt.haTang, onBatLop: (ma, b) => cauNoi.lenh.batLopNgam(ma, b), onBatQuyHoach: (b) => cauNoi.lenh.batQuyHoach(b) }} />
  );

  if (KHUNG[khung]?.kieu === 'bang-doc') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <TamThe tab={doc.tab} onTab={doc.setTab} mo={doc.mo} onDoi={doc.setMo} style={B.the} styleGap={B.theGap} tabs={[
        { ma: 'chi-so', nhan: 'Chỉ số', noiDung: kpi },
        { ma: 'danh-sach', nhan: 'Danh sách', cot: 2, noiDung: <><HaTang ds={HA_TANG} />{lop()}</> },
        { ma: 'thong-tin', nhan: 'Thông tin', noiDung: coThe
          ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
          : <NguonSoLieu /> },
        { ma: 'duoi', nhan: 'Trắc dọc', noiDung: matCat ? <TracDoc matCat={tt.matCat} /> : null },
      ]} />
    );
  }

  if (KHUNG[khung]?.kieu === 'bang-ngang') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <>
        {kpi}
        <NganKeo ben="trai" tieuDe="Lớp & danh mục" mo={moTrai} onDoi={setMoTrai} style={B.nganTrai}>
          <HaTang ds={HA_TANG} />
          {lop()}
        </NganKeo>
        <NganKeo ben="phai" tieuDe={coThe ? 'Thông tin tài sản' : 'Nguồn số liệu'} mo={moPhai} onDoi={setMoPhai} dongNgoai={false} style={B.nganPhai}>
          {coThe
            ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
            : <NguonSoLieu />}
        </NganKeo>
        {matCat ? (
          <DaiDuoi tieuDe="Trắc dọc" phu={tomTatTracDoc(tt.matCat)} mo={moDuoi} onDoi={setMoDuoi} style={kieuHop(hopDaiDuoi(B, { mo: moDuoi, trai: moTrai, phai: moPhai }))}>
            <TracDoc matCat={tt.matCat} />
          </DaiDuoi>
        ) : null}
      </>
    );
  }

  return (
    <>
      {kpi}
      <HaTang ds={HA_TANG} className="db-tq-trai" style={B.trai} />
      {lop(B.lop)}
      <NguonSoLieu style={{ ...B.phai, height: undefined, maxHeight: B.phai.height }} />
      {matCat ? <TracDoc matCat={tt.matCat} style={kieuHop(B.duoiMatCat)} /> : null}
    </>
  );
}
