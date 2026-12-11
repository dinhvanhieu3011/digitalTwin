import { diemSparkline } from '../logic.js';

/** Đường xu hướng nhỏ: polyline + chấm ở điểm cuối + đường chuẩn giữa. Giá trị null bị bỏ. */
export default function Sparkline({ values = [], w = 64, h = 34, mau = '#5BA3F5', nhan = 'Xu hướng' }) {
  const diem = diemSparkline(values, w, h);
  const cuoi = diem ? diem.split(' ').pop().split(',') : null;
  return (
    <svg className="db-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={nhan}>
      <line x1="4" x2={w - 4} y1={h / 2} y2={h / 2} stroke="rgba(255,255,255,0.1)" />
      {diem ? <polyline points={diem} fill="none" stroke={mau} strokeWidth="1.6" /> : null}
      {cuoi ? <circle cx={cuoi[0]} cy={cuoi[1]} r="3.2" fill={mau} stroke="#16181b" strokeWidth="1.5" /> : null}
    </svg>
  );
}
