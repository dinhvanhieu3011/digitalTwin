import { useMemo, useState } from 'react';
import Panel from './Panel.jsx';
import Seg from './Seg.jsx';
import { NHAN_BO_MON_TS } from '../../tai-san.js';
import { TINH_TRANG_CHIP, dsSapHan, dsMoiLap, ngayVN, tenMuc, maNgan } from '../tai-san.js';
import { fmtSo } from '../logic.js';

const HIEN = 50; // số dòng hiện tối đa

const TAB = [{ gia: 'sap-han', nhan: 'Sắp đến hạn bảo trì' }, { gia: 'moi-lap', nhan: 'Mới lắp' }];

/**
 * Danh sách bảo trì: tab "Sắp đến hạn" (quá hạn trước) / "Mới lắp". Dòng bấm → `onBay(k)`. `ds` null = bản dựng chưa có danh mục.
 * Ngày lắp / hạn / tình trạng là hồ sơ minh hoạ → tiêu đề phụ ghi "minh hoạ".
 */
export default function DsBaoTri({ ds, homNay, khoaChon = null, onBay, style }) {
  const [tab, setTab] = useState('sap-han');
  const sapHan = useMemo(() => (ds ? dsSapHan(ds, homNay, Infinity) : []), [ds, homNay]); // đủ danh sách: đếm tổng thật, hiện HIEN dòng đầu
  const moiLap = useMemo(() => (ds ? dsMoiLap(ds, Infinity) : []), [ds]);
  const coHan = tab === 'sap-han';
  const tat = coHan ? sapHan : moiLap;
  const dong = useMemo(() => tat.slice(0, HIEN), [tat]);
  const tong = `${fmtSo(tat.length, 0)} tài sản${tat.length > HIEN ? ` · hiện ${HIEN} đầu` : ''}`;
  return (
    <Panel tieuDe="Lịch bảo trì" phu={ds ? `${tong} · ${coHan ? 'quá hạn trước, hạn trong 30 ngày' : 'mới lắp nhất trước'} · minh hoạ` : null} className="db-bt" style={style}>
      {ds ? <div className="db-bt__tab"><Seg nhan="Danh sách" muc={TAB} gia={tab} onChange={setTab} /></div> : null}
      {!ds ? <div className="db-ts-trong">Bản dựng chưa có danh mục tài sản — dựng lại tile</div> : (
        <div className="db-bt__bang" role="table">
          <div className="db-bt__h" role="row">
            <span>Tài sản</span><span>Bộ môn</span><span>{coHan ? 'Hạn' : 'Ngày lắp'}</span><span>Tình trạng</span>
          </div>
          <div className="db-bt__ds">
            {dong.length === 0 ? <div className="db-ts-trong">Không có tài sản nào</div> : dong.map((m) => {
              const tt = TINH_TRANG_CHIP[m.tt];
              return (
                <button type="button" key={m.k} role="row" className={`db-bt__d${m.k === khoaChon ? ' is-chon' : ''}`} onClick={() => onBay?.(m.k)}>
                  <span className="db-bt__ten">{tenMuc(m)}<span className="db-bt__ma">{maNgan(m)}</span></span>
                  <span>{NHAN_BO_MON_TS[m.b] ?? m.b}</span>
                  <span className="db-bt__ngay">{ngayVN(coHan ? m.h : m.n)}</span>
                  <span>{tt ? <span className="db-bt__chip" style={{ color: tt.mau, borderColor: `${tt.mau}55`, background: `${tt.mau}22` }}>{tt.nhan}</span> : '—'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}
