import { useMemo, useState } from 'react';
import Panel from './Panel.jsx';
import Chart from './Chart.jsx';
import Seg from './Seg.jsx';
import { optionDongThoiGian } from '../tong-quan.js';

const pad = (n) => String(n).padStart(2, '0');
const gioChu = (g) => `${pad(Math.floor(g))}:${pad(Math.floor((g % 1) * 60))}`;

/** Dòng thời gian vận hành 24 giờ (cột 15 phút). 7 ngày / 30 ngày chưa có dữ liệu → mờ. */
export default function Timeline({ du, style, className }) {
  const [khoang, setKhoang] = useState('24h');
  const option = useMemo(() => optionDongThoiGian(du), [du]);
  return (
    <Panel style={style} className={`db-tl${className ? ` ${className}` : ''}`}>
      <div className="db-tl__dau">
        <span className="db-panel__td">Dòng thời gian vận hành</span>
        <span className="db-tl__ngay">{du?.ngay} · giờ hiện tại {du?.gioHienTai != null ? gioChu(du.gioHienTai) : '—'}</span>
        <span className="db-cb__co" />
        <span className="db-panel__phu">Lưu lượng nước toàn KCN + sự kiện các phân hệ</span>
        <Seg nhan="Khoảng thời gian" gia={khoang} onChange={setKhoang}
          muc={[{ gia: '24h', nhan: '24 giờ' }, { gia: '7n', nhan: '7 ngày', mo: true }, { gia: '30n', nhan: '30 ngày', mo: true }]} />
      </div>
      <Chart option={option} className="db-tl__bieu" />
    </Panel>
  );
}
