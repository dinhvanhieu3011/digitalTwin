import Seg from './Seg.jsx';

const SAN_SANG = [['dien', 'Điện'], ['nuoc', 'Nước'], ['nuocThai', 'Nước thải']];
const TO_MAU = [
  { gia: 'trang-thai', nhan: 'Trạng thái' },
  { gia: 'gia-thue', nhan: 'Giá thuê', mo: true },
  { gia: 'thoi-han', nhan: 'Thời hạn', mo: true },
];

/** Bộ lọc lô trống (diện tích, hạ tầng sẵn sàng) + chọn kiểu tô màu bản đồ. `loc` là state của DatDai, `dispatch` là locReducer. */
export default function LandFilters({ loc, dispatch }) {
  return (
    <div className="db-lf">
      <div className="db-lf__td">Diện tích lô</div>
      <div className="db-lf__ha">
        <input className="db-lf__in" inputMode="decimal" placeholder="Từ" aria-label="Diện tích tối thiểu (ha)" defaultValue={loc.haMin ?? ''} onChange={(e) => dispatch({ loai: 'ha-min', gia: e.target.value })} />
        <span className="db-lf__dv">–</span>
        <input className="db-lf__in" inputMode="decimal" placeholder="Đến" aria-label="Diện tích tối đa (ha)" defaultValue={loc.haMax ?? ''} onChange={(e) => dispatch({ loai: 'ha-max', gia: e.target.value })} />
        <span className="db-lf__dv">ha</span>
      </div>
      <div className="db-lf__td">Sẵn sàng hạ tầng</div>
      {SAN_SANG.map(([khoa, nhan]) => (
        <label className="db-lf__cb" key={khoa}>
          <input type="checkbox" checked={loc.sanSang.includes(khoa)} onChange={(e) => dispatch({ loai: 'san-sang', khoa, bat: e.target.checked })} />
          <span>{nhan}</span>
        </label>
      ))}
      <div className="db-lf__td db-lf__td--cach">Tô màu bản đồ theo</div>
      <Seg nhan="Tô màu bản đồ theo" muc={TO_MAU} gia={loc.toMau} onChange={(gia) => dispatch({ loai: 'to-mau', gia })} />
    </div>
  );
}
