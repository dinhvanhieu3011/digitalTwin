// Hàm thuần của màn Tổng quan — không DOM, không React.
import { layDuLieu } from './du-lieu.js';
import { MUC_DO } from './logic.js';

export const MAU_CAM = MUC_DO['canh-bao'];
export const MAU_XANH_COT = 'rgba(91, 163, 245, 0.35)';
const SO_O = 96; // 24 giờ × 4 ô/giờ
const MUC_LOC = ['khan', 'canh-bao', 'theo-doi'];

/** KPI của Tổng quan: 2 chỉ số đầu của đất đai (lấp đầy, đất trống) + 5 chỉ số tổng quan. */
export function ghepKpiTongQuan() {
  return [...layDuLieu('dat-dai-kpi').slice(0, 2), ...layDuLieu('tong-quan-kpi')];
}

/** Số cảnh báo theo mức: { 'tat-ca', khan, 'canh-bao', 'theo-doi' }. */
export function demTheoMucDo(ds) {
  const r = { 'tat-ca': 0, khan: 0, 'canh-bao': 0, 'theo-doi': 0 };
  for (const c of ds ?? []) {
    r['tat-ca']++;
    if (MUC_LOC.includes(c.mucDo)) r[c.mucDo]++;
  }
  return r;
}

/** Lọc theo mức; 'tat-ca' hoặc giá trị lạ → toàn bộ (bản sao). */
export function locCanhBao(ds, loc) {
  const l = ds ?? [];
  return MUC_LOC.includes(loc) ? l.filter((c) => c.mucDo === loc) : [...l];
}

/** Ca trực: trường `caTruc` của một cảnh báo nào đó (dữ liệu hiện chưa có → null, giao diện ẩn). */
export function caTrucCua(ds) {
  return (ds ?? []).find((c) => c?.caTruc)?.caTruc ?? null;
}

const hhmm = (v) => `${String(Math.round(v)).padStart(2, '0')}:00`;

/**
 * Option ECharts của dòng thời gian 24 giờ. Trục category ẩn (96 ô) cho cột; trục value 0–24 (nhãn mỗi 3 giờ) cho nhãn và markLine
 * (đặt trên chuỗi line rỗng gắn với trục value). Ô sau `gioHienTai` là null (không vẽ). Ô có sự kiện canh-bao/khan tô cam.
 */
export function optionDongThoiGian(d) {
  const luu = d?.luuLuong ?? [];
  const gio = d?.gioHienTai;
  const hetCo = gio == null ? SO_O - 1 : Math.min(SO_O - 1, Math.floor(gio * 4));
  const cam = new Set();
  for (const e of d?.suKien ?? []) if (e.mucDo === 'canh-bao' || e.mucDo === 'khan') cam.add(Math.min(SO_O - 1, Math.floor(e.gio * 4)));
  const cot = Array.from({ length: SO_O }, (_, i) => {
    const v = luu[i];
    if (i > hetCo || v == null) return null;
    return { value: v, itemStyle: { color: cam.has(i) ? MAU_CAM : MAU_XANH_COT } };
  });
  const chu = '#8E949C';
  return {
    animation: false,
    grid: { left: 28, right: 28, top: 6, bottom: 22 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'none' }, confine: true, formatter: (p) => {
      const a = Array.isArray(p) ? p.find((x) => x.seriesType === 'bar') : p;
      if (!a || a.value == null) return '';
      const g = a.dataIndex / 4;
      return `${String(Math.floor(g)).padStart(2, '0')}:${String((a.dataIndex % 4) * 15).padStart(2, '0')} · ${a.value} m³/h`;
    } },
    xAxis: [
      { type: 'category', data: Array.from({ length: SO_O }, (_, i) => i), show: false },
      { type: 'value', position: 'bottom', min: 0, max: 24, interval: 3, axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } }, axisTick: { show: false },
        splitLine: { show: false }, axisLabel: { color: chu, fontSize: 11, formatter: hhmm } },
    ],
    yAxis: { type: 'value', show: false },
    series: [
      { type: 'bar', xAxisIndex: 0, data: cot, barCategoryGap: '12%', itemStyle: { borderRadius: [1, 1, 0, 0] } },
      { type: 'line', xAxisIndex: 1, data: [], silent: true,
        markLine: { symbol: 'none', silent: true, label: { show: false }, lineStyle: { color: '#E8E9EB', width: 1, type: 'dashed' },
          data: gio == null ? [] : [{ xAxis: gio }] } },
    ],
  };
}
