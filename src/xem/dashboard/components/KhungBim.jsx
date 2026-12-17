import { useEffect, useRef, useState } from 'react';
import { noiDungThe } from '../../tai-san.js';
import { layDuLieu } from '../du-lieu.js';
import { dongPset, ktHienThi } from '../../bim/bim-logic.js';

const NGAY_RE = /^\d{2}\/\d{2}\/\d{4}$/; // dòng lịch sử bảo trì của noiDungThe: [ngày, việc]
const dataTep = (bim) => (bim?.kieu === 'glb' ? bim.url : bim?.kieu ?? '');

function NutBat({ nhan, bat, onClick, children }) {
  return (
    <button type="button" className={`db-bim__nut${bat ? ' is-bat' : ''}`} aria-pressed={bat} aria-label={nhan} title={nhan} onClick={onClick}>
      {children ?? nhan}
    </button>
  );
}

function Nhom({ g }) {
  const thuong = g.dong.filter(([nhan]) => !NGAY_RE.test(nhan));
  const lichSu = g.dong.filter(([nhan]) => NGAY_RE.test(nhan));
  return (
    <div className="db-bim__nhom">
      <div className="db-ts__nt">
        <span className="db-ts__ntt">{g.ten}</span>
        {g.nguon ? <span className={`db-ts__nguon${g.minhHoa ? ' db-ts__nguon--mh' : ''}`}>{g.nguon}</span> : null}
      </div>
      {thuong.map(([nhan, gia], i) => (
        <div className="db-li__d" key={i}>
          <span className="db-li__nhan">{nhan}</span>
          <span className="db-li__gt db-ts__gt">{gia}</span>
        </div>
      ))}
      {lichSu.length ? (
        <div className="db-ts__ls">
          <div className="db-ts__lst">Lịch sử</div>
          {lichSu.map(([ngay, viec], i) => (
            <div className="db-ts__lsd" key={i}>
              <span className="db-ts__lsn">{ngay}</span>
              <span className="db-ts__lsv">{viec}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Khung BIM 360° của tài sản `k`: phủ toàn khung Dashboard. Trái: vùng vẽ (trình xem khung-bim.js nạp động, chunk riêng) + thanh nút +
 * danh sách bộ phận; phải: thông số đầy đủ (nhóm của thẻ + mọi Pset IFC). Đóng: ✕ / Esc (main.js) / đổi đối tượng chọn.
 */
export default function KhungBim({ cauNoi, k }) {
  const vungRef = useRef(null);
  const xemRef = useRef(null);
  const [hs, setHs] = useState(null); // { k, v } — v: kết quả chiTietTaiSan (null = không có hồ sơ)
  const [boPhan, setBoPhan] = useState([]);
  const [trangThai, setTrangThai] = useState('dang-tai'); // 'dang-tai' | 'san-sang' | 'loi'
  const [loi, setLoi] = useState('');
  const [chon, setChon] = useState(null);
  const [khungDay, setKhungDay] = useState(false);
  const [cat, setCat] = useState(false);
  const [ti, setTi] = useState(0.5);
  const [tuXoay, setTuXoay] = useState(true);

  // hồ sơ (dùng chung bộ đệm của kho: thẻ đã nạp → trả ngay)
  useEffect(() => {
    let huy = false;
    setHs(null);
    Promise.resolve(cauNoi.lenh.chiTietTaiSan(k, cauNoi.get().doiTuongChon?.xy)).then((v) => { if (!huy) setHs({ k, v: v ?? null }); }, () => { if (!huy) setHs({ k, v: null }); });
    return () => { huy = true; };
  }, [cauNoi, k]);

  const ho = hs?.k === k ? hs.v : null;
  const bim = ho?.bim ?? null;
  const tep = dataTep(bim);

  // trình xem: dựng khi có hồ sơ, huỷ khi đóng / đổi tài sản
  useEffect(() => {
    if (!hs || hs.k !== k) return undefined;
    if (!bim || bim.kieu === 'khong') { setTrangThai('loi'); setLoi(bim?.lyDo ?? 'Không có mô hình BIM'); return undefined; }
    let huy = false;
    setTrangThai('dang-tai'); setLoi(''); setBoPhan([]); setChon(null); setKhungDay(false); setCat(false); setTi(0.5); setTuXoay(true);
    import('../../bim/khung-bim.js').then(({ taoKhungBim }) => {
      if (huy || !vungRef.current) return;
      const xem = taoKhungBim({ host: vungRef.current });
      xemRef.current = xem;
      const ct = ho.chiTiet;
      return xem.mo({ nguon: bim, kt: Array.isArray(ct?.kt) ? ct.kt : undefined, dn: bim.dn ?? ct?.dn, dai: bim.dai ?? ho.muc?.d }).then((kq) => {
        if (huy) return;
        setBoPhan(kq.boPhan ?? []);
        setTrangThai('san-sang');
      });
    }).catch((e) => {
      if (huy) return;
      setTrangThai('loi');
      setLoi(`Không tải được mô hình BIM${e?.message ? `: ${e.message}` : ''}`);
    });
    return () => {
      huy = true;
      xemRef.current?.huy();
      xemRef.current = null;
    };
  }, [hs, k]); // eslint-disable-line react-hooks/exhaustive-deps

  const xem = () => xemRef.current;
  const bamBoPhan = (uuid) => { const m = chon === uuid ? null : uuid; setChon(m); xem()?.chonBoPhan(m); };
  const batKhungDay = () => { const b = !khungDay; setKhungDay(b); xem()?.datKhungDay(b); };
  const batCat = () => { const b = !cat; setCat(b); xem()?.datCat(b ? ti : null); };
  const doiTi = (v) => { setTi(v); if (cat) xem()?.datCat(v); };
  const batTuXoay = () => { const b = !tuXoay; setTuXoay(b); xem()?.datTuXoay(b); };

  const the = ho
    ? noiDungThe({ muc: ho.muc, chiTiet: ho.chiTiet, row: cauNoi.get().doiTuongChon?.row, lonLat: ho.lonLat, nguonTep: ho.nguonTep, xy: cauNoi.get().doiTuongChon?.xy, quanTrac: layDuLieu('quan-trac-nuoc-thai') })
    : null;
  const pset = dongPset(ho?.chiTiet?.thongSo?.pset);
  const nguonIfc = ho?.nguonTep ? `IFC · ${ho.nguonTep}` : 'IFC';
  const kt = ktHienThi(ho?.chiTiet?.kt);
  const dong = () => cauNoi.lenh.dongBim();

  return (
    <div className="db-bim" role="dialog" aria-modal="true" aria-label="Mô hình BIM 360°">
      <div className="db-bim__trai">
        <div className="db-bim__vung" ref={vungRef} data-tep={tep}>
          {trangThai === 'dang-tai' ? <div className="db-bim__tb">Đang tải mô hình…</div> : null}
          {trangThai === 'loi' ? <div className="db-bim__tb db-bim__tb--loi" role="alert">{loi}</div> : null}
        </div>
        <div className="db-bim__thanh" role="toolbar" aria-label="Công cụ xem mô hình">
          <button type="button" className="db-bim__nut" aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn" onClick={() => xem()?.datLaiGoc()}>Đặt lại góc nhìn</button>
          <NutBat nhan="Khung dây" bat={khungDay} onClick={batKhungDay} />
          <NutBat nhan="Cắt lớp" bat={cat} onClick={batCat} />
          <input
            type="range" className="db-bim__ti" min="0" max="1" step="0.01" value={ti} disabled={!cat}
            aria-label="Độ cao mặt cắt (0 = đáy, 1 = đỉnh)" onChange={(e) => doiTi(Number(e.target.value))}
          />
          <NutBat nhan="Tự xoay" bat={tuXoay} onClick={batTuXoay} />
          <span className="db-bim__co" />
          <button type="button" className="db-bim__nut db-bim__dong" aria-label="Đóng khung BIM" title="Đóng (Esc)" onClick={dong}>✕</button>
        </div>
        {boPhan.length ? (
          <div className="db-bim__bp" role="group" aria-label="Bộ phận">
            <div className="db-bim__bpt">Bộ phận</div>
            <div className="db-bim__bpds">
              {boPhan.map((b) => (
                <button key={b.uuid} type="button" className={`db-bim__bpn${chon === b.uuid ? ' is-bat' : ''}`} aria-pressed={chon === b.uuid} onClick={() => bamBoPhan(b.uuid)}>
                  {b.ten}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <aside className="db-bim__phai" aria-label="Thông số tài sản">
        <div className="db-bim__dau">
          <div className="db-ts__chu">
            <span className="db-bim__ten">{the?.tieuDe ?? 'Mô hình BIM'}</span>
            {the?.phu ? <span className="db-ts__phu">{the.phu}</span> : null}
          </div>
        </div>
        {kt ? <div className="db-bim__kt"><span>Kích thước (thước)</span><b>{kt}</b></div> : null}
        <div className="db-bim__than">
          {the ? the.nhom.map((g) => <Nhom key={g.ten} g={g} />) : <div className="db-ts__tai">Đang tải…</div>}
          {pset.length ? (
            <div className="db-bim__nhom">
              <div className="db-ts__nt">
                <span className="db-ts__ntt">Mọi thuộc tính IFC</span>
                <span className="db-ts__nguon">{nguonIfc}</span>
              </div>
              {pset.map((p) => (
                <div className="db-bim__pset" key={p.ten}>
                  <div className="db-bim__psett">{p.ten}</div>
                  {p.dong.map(([nhan, gia], i) => (
                    <div className="db-li__d" key={i}>
                      <span className="db-li__nhan">{nhan}</span>
                      <span className="db-li__gt db-ts__gt">{gia}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
