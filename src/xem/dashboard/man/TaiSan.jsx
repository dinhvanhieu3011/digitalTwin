import { useMemo, useSyncExternalStore } from 'react';
import KpiBar from '../components/KpiBar.jsx';
import Panel from '../components/Panel.jsx';
import CayTaiSan from '../components/CayTaiSan.jsx';
import DsBaoTri from '../components/DsBaoTri.jsx';
import TheTaiSan from '../components/TheTaiSan.jsx';
import { khoaCua } from '../../tai-san.js';
import { thongKeTaiSan, ngayVN } from '../tai-san.js';

/** Màn Tài sản & Bảo trì (toạ độ theo mẫu 11-TaiSan, bỏ cột công cụ trái). Bản dựng chưa có danh mục → chỉ thông báo dựng lại tile. */
export default function TaiSan({ cauNoi }) {
  const tt = useSyncExternalStore(cauNoi.subscribe, cauNoi.get);
  const ds = tt.taiSan ? cauNoi.lenh.danhMucTaiSan() : null; // tham chiếu ổn định (kho tạo một lần)
  const homNay = tt.taiSan?.homNay ?? null;
  const theoKhoa = useMemo(() => { const m = new Map((ds ?? []).map((x) => [x.k, x])); return (k) => m.get(k) ?? null; }, [ds]);
  const tk = useMemo(() => (ds ? thongKeTaiSan(ds, homNay) : null), [ds, homNay]);
  const bay = (k) => { Promise.resolve(cauNoi.lenh.bayToiTaiSan(k)).catch(() => {}); };
  const khoaChon = khoaCua(tt.doiTuongChon);

  const items = tk ? [
    { nhan: 'Tổng tài sản', giaTri: tk.tong, phu: 'IFC + bảng công trình' },
    { nhan: '% đã lắp', giaTri: Math.round(tk.tyLeLap * 100), donVi: '%', thanh: tk.tyLeLap, phu: 'IFC' },
    { nhan: 'Sắp đến hạn 30 ngày', giaTri: tk.sapHan30, donVi: 'việc', mucDo: 'canh-bao', phu: 'minh hoạ' },
    { nhan: 'Quá hạn', giaTri: tk.quaHan, donVi: 'việc', mucDo: tk.quaHan > 0 ? 'khan' : undefined, phu: 'minh hoạ' },
    { nhan: 'Cây xanh', giaTri: tk.cay, phu: `${tk.catTiaThangNay} lượt cắt tỉa tháng này · minh hoạ` },
    { nhan: 'Tuyến ống / cáp', giaTri: tk.kmTuyen, donVi: 'km', phu: 'IFC' },
  ] : [];

  return (
    <>
      <KpiBar icon="tai-san" tieuDe="Tài sản & Bảo trì" phu={homNay ? `GIS → BIM → thiết bị · tính đến ${ngayVN(homNay)}` : 'GIS → BIM → thiết bị'} items={items} style={{ left: 16, top: 64, width: 2052, height: 80 }} />
      <CayTaiSan ds={ds} theoKhoa={theoKhoa} khoaChon={khoaChon} onBay={bay} style={{ left: 16, top: 156, width: 352, bottom: 16 }} />
      {ds ? (
        <TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} cheDoNhin={tt.cheDoNhin} kieu="panel" style={{ right: 16, top: 64, width: 420, height: 1000 }} />
      ) : null}
      {!ds || !(khoaChon || tt.doiTuongChon?.cls === 'ha_tang') ? (
        <Panel tieuDe="Thông tin tài sản" className="db-ts-rong" style={{ right: 16, top: 64, width: 420, height: 1000 }}>
          <div className="db-ts-trong">{ds ? 'Bấm một đối tượng trên bản đồ hoặc trong cây tài sản' : 'Bản dựng chưa có danh mục tài sản — dựng lại tile'}</div>
        </Panel>
      ) : null}
      <DsBaoTri ds={ds} homNay={homNay} khoaChon={khoaChon} onBay={bay} style={{ left: 384, bottom: 16, width: 1676, height: 178 }} />
    </>
  );
}
