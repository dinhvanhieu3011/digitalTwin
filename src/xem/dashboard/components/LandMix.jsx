import { useMemo } from 'react';
import Chart from './Chart.jsx';
import { fmtSo } from '../logic.js';
import { dongQuyDat } from '../dat-dai.js';

/** Quỹ đất: donut theo trạng thái (màu TRANG_THAI), tổng ha ở giữa, 4 dòng `tên · số lô · ha` bên dưới. */
export default function LandMix({ quyDat }) {
  const dong = useMemo(() => dongQuyDat(quyDat), [quyDat]);
  const option = useMemo(() => ({
    animation: false,
    tooltip: { trigger: 'item', confine: true, formatter: (p) => `${p.name}: ${p.data.ha} (${fmtSo(p.percent)}%)` },
    series: [{
      type: 'pie', radius: ['62%', '88%'], center: ['50%', '50%'], startAngle: 90, avoidLabelOverlap: false,
      label: { show: false }, labelLine: { show: false },
      itemStyle: { borderColor: '#16181B', borderWidth: 2 },
      data: dong.map((d, i) => ({ name: d.ten, value: quyDat.nhom[i].ha, ha: d.ha, itemStyle: { color: d.mau } })),
    }],
  }), [dong, quyDat]);
  return (
    <div className="db-lm">
      <div className="db-lm__bieu">
        <Chart option={option} />
        <div className="db-lm__giua"><span className="db-lm__t">Tổng</span><span className="db-lm__so">{fmtSo(quyDat.tongHa, 2)}</span><span className="db-lm__t">ha</span></div>
      </div>
      {dong.map((d) => (
        <div className="db-lm__d" key={d.trangThai}>
          <span className="db-lm__o" style={{ background: d.mau }} />
          <span className="db-lm__ten">{d.ten}</span>
          <span className="db-lm__lo">{d.soLo}</span>
          <span className="db-lm__ha">{d.ha}</span>
        </div>
      ))}
    </div>
  );
}
