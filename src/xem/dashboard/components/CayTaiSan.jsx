import { useMemo, useState } from 'react';
import Panel from './Panel.jsx';
import Seg from './Seg.jsx';
import Icon from './Icon.jsx';
import LocBoMon from './LocBoMon.jsx';
import { TINH_TRANG_CHIP, boMonChonHieuLuc, cayDanhMuc, nhanLoai } from '../tai-san.js';
import { fmtSo } from '../logic.js';

const TOI_DA = 200; // số đối tượng lá tối đa hiện trong một nhánh loại
const TRANG_THAI = [
  { gia: 'tat-ca', nhan: 'Tất cả' }, { gia: 'da-lam', nhan: 'Đã lắp' },
  { gia: 'dang-lam', nhan: 'Đang làm' }, { gia: 'chua-lam', nhan: 'Chưa' },
];
const CHAM_TRANG_THAI = { 'da-lam': '#7CC4A0', 'dang-lam': '#F2A93B', 'chua-lam': '#7D838B' };
const NHAN_TRANG_THAI = { 'da-lam': 'Đã lắp (IFC)', 'dang-lam': 'Đang làm (IFC)', 'chua-lam': 'Chưa lắp (IFC)' };

/**
 * Cây tài sản: bộ môn → loại → đối tượng (số đếm thật từ IFC). Bấm đối tượng lá → `onBay(k)`. `ds` null = bản dựng chưa có danh mục.
 * Bộ lọc bộ môn là nút thả (LocBoMon). `cheDoNhin` 'ngam': bỏ nhóm cây xanh / kênh hồ / công trình khỏi cây và bộ lọc (lựa chọn đã nhớ
 * của các nhóm đó chỉ bị bỏ qua, về 3D vẫn còn).
 */
export default function CayTaiSan({ ds, theoKhoa, khoaChon = null, onBay, cheDoNhin = null, style }) {
  const [boMon, setBoMon] = useState(() => new Set());
  const [trangThai, setTrangThai] = useState('tat-ca');
  const [mo, setMo] = useState(() => new Set());
  const chon = useMemo(() => boMonChonHieuLuc(boMon, cheDoNhin), [boMon, cheDoNhin]);
  const cay = useMemo(() => (ds ? cayDanhMuc(ds, { boMon, trangThai, cheDoNhin }) : []), [ds, boMon, trangThai, cheDoNhin]);
  const tong = useMemo(() => cay.reduce((a, n) => a + n.so, 0), [cay]);

  const batBoMon = (b) => setBoMon((s) => { const r = new Set(s); if (r.has(b)) r.delete(b); else r.add(b); return r; });
  const xoaBoMon = () => setBoMon(new Set());
  const batNhanh = (id) => setMo((s) => { const r = new Set(s); if (r.has(id)) r.delete(id); else r.add(id); return r; });

  return (
    <Panel tieuDe="Cây tài sản" phu={ds ? `${fmtSo(tong, 0)} đối tượng` : null} className="db-ts-cay" style={style}>
      {!ds ? <div className="db-ts-trong">Bản dựng chưa có danh mục tài sản — dựng lại tile</div> : (
        <>
          <LocBoMon ds={ds} cheDoNhin={cheDoNhin} chon={chon} onBat={batBoMon} onXoa={xoaBoMon} />
          <div className="db-ts-seg"><Seg nhan="Trạng thái thi công" muc={TRANG_THAI} gia={trangThai} onChange={setTrangThai} /></div>
          <div className="db-ts-cay__ds">
            {cay.length === 0 ? <div className="db-ts-trong">Không có đối tượng nào khớp bộ lọc</div> : cay.map((n) => {
              const moB = mo.has(n.b);
              return (
                <div key={n.b}>
                  <button type="button" className="db-tn" aria-expanded={moB} onClick={() => batNhanh(n.b)}>
                    <span className={`db-tn__mt${moB ? ' is-mo' : ''}`}><Icon ten="mui-ten-phai" size={12} /></span>
                    <span className="db-tn__ten">{n.nhan}</span>
                    <span className="db-tn__so">{fmtSo(n.so, 0)}</span>
                  </button>
                  {moB ? n.loai.map((lo) => {
                    const id = `${n.b}|${lo.l}`;
                    const moL = mo.has(id);
                    return (
                      <div key={id}>
                        <button type="button" className="db-tn db-tn--2" aria-expanded={moL} onClick={() => batNhanh(id)}>
                          <span className={`db-tn__mt${moL ? ' is-mo' : ''}`}><Icon ten="mui-ten-phai" size={12} /></span>
                          <span className="db-tn__ten">{lo.nhan}</span>
                          <span className="db-tn__so">{fmtSo(lo.so, 0)}</span>
                        </button>
                        {moL ? (
                          <>
                            {lo.ma.slice(0, TOI_DA).map((k) => {
                              const m = theoKhoa(k);
                              if (!m) return null;
                              return (
                                <button type="button" key={k} className={`db-tn db-tn--la${k === khoaChon ? ' is-chon' : ''}`} onClick={() => onBay?.(k)}>
                                  <span className="db-tn__cham" style={{ background: CHAM_TRANG_THAI[m.s] ?? '#7D838B' }} title={NHAN_TRANG_THAI[m.s] ?? undefined} />
                                  <span className="db-tn__ten">{m.ten ?? m.t ?? nhanLoai(m)}</span>
                                  <span className="db-tn__ma">{m.k.startsWith('lo:') ? m.k.slice(3) : m.k.slice(m.k.indexOf(':') + 1, m.k.indexOf(':') + 9)}</span>
                                  {m.tt && m.tt !== 'tot' && TINH_TRANG_CHIP[m.tt] ? <span className="db-tn__tt" style={{ background: TINH_TRANG_CHIP[m.tt].mau }} title={`${TINH_TRANG_CHIP[m.tt].nhan} · minh hoạ`} /> : null}
                                </button>
                              );
                            })}
                            {lo.ma.length > TOI_DA ? <div className="db-tn__them">và {fmtSo(lo.ma.length - TOI_DA, 0)} nữa — dùng danh sách bảo trì</div> : null}
                          </>
                        ) : null}
                      </div>
                    );
                  }) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Panel>
  );
}
