import { MAT_BANG } from '../dat-dai.js';

/** Bộ lọc danh sách lô chưa xây: diện tích, mặt bằng. `loc` là state của DatDai, `dispatch` là locReducer. */
export default function LandFilters({ loc, dispatch }) {
  return (
    <div className="db-lf">
      <div className="db-lf__td">Lọc lô chưa xây</div>
      <div className="db-lf__ha">
        <input className="db-lf__in" inputMode="decimal" placeholder="Từ" aria-label="Diện tích tối thiểu (ha)" defaultValue={loc.haMin ?? ''} onChange={(e) => dispatch({ loai: 'ha-min', gia: e.target.value })} />
        <span className="db-lf__dv">–</span>
        <input className="db-lf__in" inputMode="decimal" placeholder="Đến" aria-label="Diện tích tối đa (ha)" defaultValue={loc.haMax ?? ''} onChange={(e) => dispatch({ loai: 'ha-max', gia: e.target.value })} />
        <span className="db-lf__dv">ha</span>
      </div>
      {Object.entries(MAT_BANG).map(([khoa, nhan]) => (
        <label className="db-lf__cb" key={khoa}>
          <input type="checkbox" checked={loc.matBang.includes(khoa)} onChange={(e) => dispatch({ loai: 'mat-bang', khoa, bat: e.target.checked })} />
          <span>{nhan}</span>
        </label>
      ))}
    </div>
  );
}
