// Phần thuần của bảng trắc dọc: nội dung theo thứ tự ưu tiên của trạng thái `matCat` và tuỳ chọn ECharts của biểu đồ.
// Không React, không ECharts: test trong Node (tests/dashboard-trac-doc.test.mjs).
import { BO_MON, TEN_LOAI } from '../../che-do-nhin.js';
import { fmtSo } from '../logic.js';

export const GOI_Y_TRAC_DOC = 'Tắt bớt mạng ở bảng Lớp hiển thị để xem tuyến khác';
const HUONG_DAN = 'Bấm hai điểm trên mặt bằng để đặt mặt cắt';
const DANG_TINH = 'Đang tính trắc dọc…';
const KHONG_TUYEN = 'Không có tuyến ống gần mặt cắt';
const QUA_GAN = 'Hai điểm quá gần nhau';

const huu = v => typeof v === 'number' && Number.isFinite(v);
const diemDung = d => d && huu(d.s) && huu(d.zDay) && huu(d.zDinh);

/**
 * Nội dung bảng trắc dọc từ `tt.matCat`: `{ kieu: 'huong-dan' | 'dang-tinh' | 'thong-bao' | 'bieu-do', chu }`.
 * Thứ tự: chưa đủ hai điểm (trừ khi vừa báo "Hai điểm quá gần nhau" và không đang tính) → hướng dẫn; đang tính → "Đang tính…"
 * (BỎ QUA `thongBao`, nó còn là của lần trước); không có trắc dọc → `thongBao` hoặc câu mặc định; còn lại → biểu đồ.
 */
export function noiDungTracDoc(matCat) {
  const dangTinh = !!matCat?.dangTinh;
  if (!matCat || !matCat.b) {
    if (!dangTinh && matCat?.thongBao === QUA_GAN) return { kieu: 'thong-bao', chu: QUA_GAN };
    return { kieu: 'huong-dan', chu: HUONG_DAN };
  }
  if (dangTinh) return { kieu: 'dang-tinh', chu: DANG_TINH };
  const td = matCat.tracDoc;
  if (!td || !Array.isArray(td.diem) || !td.diem.some(diemDung)) return { kieu: 'thong-bao', chu: (typeof matCat.thongBao === 'string' && matCat.thongBao) || KHONG_TUYEN };
  return { kieu: 'bieu-do', chu: '' };
}

/** "Trắc dọc · <nhãn bộ môn> · dài <n> m"; thiếu phần nào bỏ phần đó. */
export function tieuDeTracDoc(matCat) {
  const ds = (matCat?.tracDoc?.diem ?? []).filter(diemDung);
  if (!ds.length) return 'Trắc dọc';
  const nhan = BO_MON.find(b => b.ma === matCat?.boMon)?.nhan;
  const dai = Math.max(...ds.map(d => d.s));
  return ['Trắc dọc', nhan, `dài ${fmtSo(dai, 1)} m`].filter(Boolean).join(' · ');
}

/** Dòng tóm tắt khi bảng trắc dọc đang gập (dải dưới khung bảng ngang): "<bộ môn> · dài <n> m" hoặc câu hướng dẫn / thông báo. */
export function tomTatTracDoc(matCat) {
  const nd = noiDungTracDoc(matCat);
  return nd.kieu === 'bieu-do' ? tieuDeTracDoc(matCat).replace(/^Trắc dọc( · )?/, '') : nd.chu;
}

const so2 = v => fmtSo(Math.round(v * 100) / 100, 2);
const caoDo = v => `${v < 0 ? '−' : '+'}${so2(Math.abs(v))} m`;
const buoc = 0.5, DEM_TOI_THIEU = 0.3;
const MAU_DAT = '#7CC4A0';

/**
 * Tuỳ chọn ECharts của trắc dọc: dải ống giữa `zDay` và `zDinh` (hai chuỗi đường xếp chồng, chuỗi trên tô màu `mau`), đường mặt đất
 * nét đứt, vạch đứng + nhãn ở mỗi nút thiết bị, chú giải khi rê chuột. `null` khi không có điểm nào dùng được.
 * Mặt đất: điểm có `zMat` (cao độ mặt đất thật tại nút) → chuỗi đường gấp khúc nét đứt "Mặt đất" qua các điểm đó; không điểm nào có
 * (đồ thị cũ) → vạch ngang tại `matDat`. Trục đứng luôn chứa mặt đất.
 */
export function tuyChonTracDoc(tracDoc, mau, nhan) {
  const diem = (tracDoc?.diem ?? []).filter(diemDung);
  if (!diem.length) return null;
  const datDiem = diem.filter(d => huu(d.zMat)).map(d => [d.s, d.zMat]); // mặt đất theo nút
  const matDat = !datDiem.length && huu(tracDoc.matDat) ? tracDoc.matDat : null; // đồ thị cũ: hằng số
  const zDat = datDiem.length ? datDiem.map(p => p[1]) : matDat == null ? [] : [matDat];
  const nut = (tracDoc.nut ?? []).filter(n => n && huu(n.s));
  const sCuoi = Math.max(...diem.map(d => d.s));
  const thapNhat = Math.min(...diem.map(d => d.zDay), ...zDat);
  const caoNhat = Math.max(...diem.map(d => d.zDinh), ...zDat);
  const dem = Math.max(DEM_TOI_THIEU, (caoNhat - thapNhat) * 0.1);
  const yMin = Math.floor((thapNhat - dem) / buoc) * buoc, yMax = Math.ceil((caoNhat + dem) / buoc) * buoc;

  const vach = nut.map(n => ({ xAxis: n.s, name: TEN_LOAI[n.loai] ?? n.loai ?? 'Thiết bị', lineStyle: { color: 'rgba(232,233,235,0.55)', type: 'solid', width: 1 }, label: { show: true, position: 'insideEndTop', formatter: '{b}', color: '#E8E9EB', fontSize: 11, backgroundColor: 'rgba(22,24,27,0.8)', padding: [2, 4], borderRadius: 3 } }));
  const matDatVach = matDat == null ? [] : [{ yAxis: matDat, name: 'Mặt đất', lineStyle: { color: MAU_DAT, type: 'dashed', width: 1.2 }, label: { show: true, position: 'insideStartTop', formatter: '{b}', color: MAU_DAT, fontSize: 11 } }];

  const chung = { type: 'line', symbol: 'none', smooth: false };
  const duongDat = datDiem.length ? [{
    ...chung, name: 'Mặt đất', data: datDiem, z: 3, silent: true, lineStyle: { color: MAU_DAT, type: 'dashed', width: 1.2 }, itemStyle: { color: MAU_DAT },
    // nhãn ở đầu cuối đường (endLabel của LineChart; markPoint cần thêm component không đăng ký trong Chart.jsx)
    endLabel: { show: true, formatter: 'Mặt đất', color: MAU_DAT, fontSize: 11, offset: [-52, -10] },
  }] : [];
  return {
    animation: false,
    grid: { left: 64, right: 24, top: 16, bottom: 44 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: 'rgba(22,24,27,0.95)',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#E8E9EB', fontSize: 12 },
      formatter(params) {
        const p = Array.isArray(params) ? params[0] : params;
        const d = diem[p?.dataIndex];
        if (!d) return '';
        return [
          nhan ? `<b>${nhan}</b>` : null,
          `Lý trình ${so2(d.s)} m`,
          `Cao độ đáy ${caoDo(d.zDay)}`,
          `Cao độ đỉnh ${caoDo(d.zDinh)}`,
          huu(d.zMat) ? `Mặt đất ${caoDo(d.zMat)}` : null,
          `DN ${huu(d.dn) && d.dn > 0 ? Math.round(d.dn) : '—'}`,
        ].filter(Boolean).join('<br/>');
      },
    },
    xAxis: {
      type: 'value', name: 'Lý trình (m)', nameLocation: 'middle', nameGap: 26, min: 0, max: sCuoi,
      nameTextStyle: { color: '#8E949C', fontSize: 11 }, axisLabel: { color: '#A3A8B0', fontSize: 11 },
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.2)' } }, splitLine: { show: false },
    },
    yAxis: {
      type: 'value', name: 'Cao độ (m)', nameLocation: 'middle', nameGap: 44, min: yMin, max: yMax,
      nameTextStyle: { color: '#8E949C', fontSize: 11 }, axisLabel: { color: '#A3A8B0', fontSize: 11 },
      axisLine: { show: true, lineStyle: { color: 'rgba(255,255,255,0.2)' } }, splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    series: [
      { ...chung, name: 'Đáy ống', data: diem.map(d => [d.s, d.zDay]), lineStyle: { color: mau, width: 1.5 }, itemStyle: { color: mau } },
      {
        ...chung, name: 'Đỉnh ống', data: diem.map(d => [d.s, d.zDinh]), lineStyle: { color: mau, width: 1.5 }, itemStyle: { color: mau },
        markLine: { silent: true, symbol: 'none', animation: false, data: [...matDatVach, ...vach] },
      },
      // Dải ống: một đa giác (đỉnh đi tới, đáy đi lùi). Không dùng stack: ECharts xếp chồng theo giá trị x, mà hai cạnh liền nhau chung lý trình ở nút.
      {
        type: 'custom', name: 'Dải ống', silent: true, z: 1, tooltip: { show: false }, data: [[0]],
        renderItem(_, api) {
          const diemVe = [...diem.map(d => api.coord([d.s, d.zDinh])), ...diem.slice().reverse().map(d => api.coord([d.s, d.zDay]))];
          return { type: 'polygon', shape: { points: diemVe }, style: { fill: mau, opacity: 0.55 }, silent: true };
        },
      },
      ...duongDat,
    ],
  };
}
