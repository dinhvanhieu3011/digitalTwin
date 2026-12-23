import { useMemo } from 'react';
import Chart from './Chart.jsx';
import { fmtSo } from '../logic.js';

const ha = (v) => `${fmtSo(v, 2)} ha`;

/** Quỹ đất theo loại: vòng tròn, tổng ha ở giữa, mỗi loại một dòng `tên · số lô · ha` bên dưới. */
export default function LandMix({ quyDat }) {
  const option = useMemo(() => ({
    animation: false,
    tooltip: { trigger: 'item', confine: true, formatter: (p) => `${p.name}: ${ha(p.value)} (${fmtSo(p.percent)}%)` },
    series: [{
      type: 'pie', radius: ['62%', '88%'], center: ['50%', '50%'], startAngle: 90, avoidLabelOverlap: false,
      label: { show: false }, labelLine: { show: false },
      itemStyle: { borderColor: '#16181B', borderWidth: 2 },
      data: quyDat.nhom.map((n) => ({ name: n.ten, value: n.ha, itemStyle: { color: n.mau } })),
    }],
  }), [quyDat]);
  return (
    <div className="db-lm">
      <div className="db-lm__bieu">
        <Chart option={option} />
        <div className="db-lm__giua"><span className="db-lm__t">Tổng</span><span className="db-lm__so">{fmtSo(quyDat.tongHa)}</span><span className="db-lm__t">ha</span></div>
      </div>
      {quyDat.nhom.map((n) => (
        <div className="db-lm__d" key={n.ma}>
          <span className="db-lm__o" style={{ background: n.mau }} />
          <span className="db-lm__ten">{n.ten}</span>
          <span className="db-lm__lo">{n.soLo} lô</span>
          <span className="db-lm__ha">{ha(n.ha)}</span>
        </div>
      ))}
    </div>
  );
}
