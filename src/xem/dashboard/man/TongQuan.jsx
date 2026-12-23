import { useState, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import StatusList from '../components/StatusList.jsx';
import AlertList from '../components/AlertList.jsx';
import Timeline from '../components/Timeline.jsx';
import TracDoc from '../components/TracDoc.jsx';
import LayerToggles from '../components/LayerToggles.jsx';
import TheTaiSan from '../components/TheTaiSan.jsx';
import NganKeo, { useNganTheoChon } from '../components/NganKeo.jsx';
import DaiDuoi from '../components/DaiDuoi.jsx';
import TamThe, { useTabTheoChon } from '../components/TamThe.jsx';
import { layDuLieu } from '../du-lieu.js';
import { ghepKpiTongQuan } from '../tong-quan.js';
import { boTri, hopDaiDuoi, kieuHop } from '../bo-tri.js';
import { KHUNG } from '../khung.js';
import { khoaCua } from '../../tai-san.js';
import { tomTatTracDoc } from '../components/trac-doc.js';

// Dữ liệu tĩnh: tính một lần ở mức module để tham chiếu ổn định (Timeline useMemo theo `du`).
const KPI = ghepKpiTongQuan();
const HE_THONG = layDuLieu('trang-thai-he-thong');
const CANH_BAO = layDuLieu('canh-bao');
const DONG_THOI_GIAN = layDuLieu('dong-thoi-gian');

/**
 * Màn Tổng quan: 5 khối đặt tuyệt đối trong khung (toạ độ theo khung ở bo-tri.js; k2520 theo mẫu 01-TongQuan, đã bỏ cột công cụ trái).
 * Khung bảng ngang (k1180): cột trái (Trạng thái + Lớp hiển thị) → ngăn kéo trái; Cảnh báo / thẻ tài sản → ngăn kéo phải (tự mở khi
 * chọn); Dòng thời gian / Trắc dọc → dải dưới gập. Khung bảng dọc (k820): tấm thẻ có tab — Chỉ số / Danh sách (Trạng thái + Lớp hiển
 * thị) / Thông tin (Cảnh báo hoặc thẻ tài sản; tự chuyển khi chọn) / Dưới (Dòng thời gian hoặc Trắc dọc).
 */
export default function TongQuan({ cauNoi, khung }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const B = boTri('tong-quan', khung);
  const [moTrai, setMoTrai] = useState(false);
  const [moPhai, setMoPhai] = useNganTheoChon(tt.doiTuongChon, tt.loChon);
  const [moDuoi, setMoDuoi] = useState(false);
  const doc = useTabTheoChon(tt.doiTuongChon, tt.loChon);
  const matCat = tt.cheDoNhin === 'mat-cat';
  const kpi = <KpiBar icon="tong-quan" tieuDe="Tổng quan KCN" phu="Hôm nay" items={KPI} style={kieuHop(B.kpi)} />;
  const lop = (st) => (
    <LayerToggles lopBat={tt.lopBat} lopThem={tt.lopThem} lopLo={tt.lopLo} onBat={(ma, b) => cauNoi.lenh.batLop(ma, b)} style={st}
      ngam={{ lopNgam: tt.lopNgam, quyHoach: tt.quyHoach, haTang: tt.haTang, onBatLop: (ma, b) => cauNoi.lenh.batLopNgam(ma, b), onBatQuyHoach: (b) => cauNoi.lenh.batQuyHoach(b) }} />
  );

  if (KHUNG[khung]?.kieu === 'bang-doc') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <TamThe tab={doc.tab} onTab={doc.setTab} mo={doc.mo} onDoi={doc.setMo} style={B.the} styleGap={B.theGap} tabs={[
        { ma: 'chi-so', nhan: 'Chỉ số', noiDung: kpi },
        { ma: 'danh-sach', nhan: 'Danh sách', cot: 2, noiDung: <><StatusList ds={HE_THONG} />{lop()}</> },
        { ma: 'thong-tin', nhan: 'Thông tin', noiDung: coThe
          ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
          : <AlertList ds={CANH_BAO} /> },
        { ma: 'duoi', nhan: 'Dưới', title: matCat ? 'Trắc dọc' : 'Dòng thời gian vận hành',
          noiDung: matCat ? <TracDoc matCat={tt.matCat} /> : <Timeline du={DONG_THOI_GIAN} /> },
      ]} />
    );
  }

  if (KHUNG[khung]?.kieu === 'bang-ngang') {
    const coThe = !!khoaCua(tt.doiTuongChon) || tt.doiTuongChon?.cls === 'ha_tang';
    return (
      <>
        {kpi}
        <NganKeo ben="trai" tieuDe="Lớp & danh mục" mo={moTrai} onDoi={setMoTrai} style={B.nganTrai}>
          <StatusList ds={HE_THONG} />
          {lop()}
        </NganKeo>
        <NganKeo ben="phai" tieuDe={coThe ? 'Thông tin tài sản' : 'Cảnh báo'} mo={moPhai} onDoi={setMoPhai} dongNgoai={false} style={B.nganPhai}>
          {coThe
            ? <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" />
            : <AlertList ds={CANH_BAO} />}
        </NganKeo>
        <DaiDuoi tieuDe={matCat ? 'Trắc dọc' : 'Dòng thời gian vận hành'} phu={matCat ? tomTatTracDoc(tt.matCat) : DONG_THOI_GIAN?.ngay}
          mo={moDuoi} onDoi={setMoDuoi} style={kieuHop(hopDaiDuoi(B, { mo: moDuoi, trai: moTrai, phai: moPhai }))}>
          {matCat ? <TracDoc matCat={tt.matCat} /> : <Timeline du={DONG_THOI_GIAN} />}
        </DaiDuoi>
      </>
    );
  }

  return (
    <>
      {kpi}
      <StatusList ds={HE_THONG} className="db-tq-trai" style={B.trai} />
      {lop(B.lop)}
      <AlertList ds={CANH_BAO} style={B.phai} />
      {matCat
        ? <TracDoc matCat={tt.matCat} style={kieuHop(B.duoiMatCat)} />
        : <Timeline du={DONG_THOI_GIAN} style={kieuHop(B.duoi)} />}
    </>
  );
}
