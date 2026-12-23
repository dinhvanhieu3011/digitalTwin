import { useEffect, useState } from 'react';
import Panel from './Panel.jsx';
import { BO_MON } from '../../che-do-nhin.js';
import { khoaCua, bimCua, noiDungThe, laNgam } from '../../tai-san.js';
import { layDuLieu } from '../du-lieu.js';

const MAU_BO_MON = {
  ...Object.fromEntries(BO_MON.map((b) => [b.ma, b.mau])),
  'chieu-sang': '#F59E0B', 'cay-xanh': '#4CAF6A', 'mat-nuoc': '#2BB3B1', 'cong-trinh': '#5BA3F5',
};
const NGAY_RE = /^\d{2}\/\d{2}\/\d{4}$/; // dòng lịch sử bảo trì của noiDungThe: [ngày, việc]

/**
 * Thẻ tài sản của đối tượng đang chọn (cột đèn, cây, kênh / hồ, công trình lớn, thiết bị / ống hạ tầng). `kieu 'noi'`: panel nổi cạnh
 * bảng phải; `'panel'`: nhúng trong màn Tài sản (vị trí theo `style`). Hiện khi đối tượng có khoá hồ sơ (hoặc là hàng hạ tầng).
 * Bản dựng chưa có hồ sơ tài sản (chiTietTaiSan → null): thẻ dựng từ hàng thuộc tính của tile, nút BIM tắt.
 * Đối tượng ngầm (tuyến; điểm chìm dưới mặt đất — laNgam) khi chưa ở chế độ Ngầm: thêm nút "Xem dưới đất".
 */
export default function TheTaiSan(props) {
  return props.doiTuongChon?.cls === 'lop-them' ? <TheLopThem {...props} /> : <The {...props} />;
}

/** Thẻ của một vật thuộc lớp thêm từ trang quản lý: mọi cột của tệp gốc, đúng tên người dùng đặt. */
function TheLopThem({ cauNoi, doiTuongChon: { lop, khoa, row }, kieu = 'noi', style }) {
  const [kq, setKq] = useState(null), k = `${lop}/${khoa}`, d = kq?.k === k ? kq.d : null;
  useEffect(() => {
    let huy = false;
    cauNoi.lenh.xemLopThem(lop, khoa).then((x) => { if (!huy) setKq({ k, d: x }); }, () => { if (!huy) setKq({ k, d: null }); });
    return () => { huy = true; };
  }, [cauNoi, lop, khoa, k]);
  return (
    <Panel style={style} className={`db-ts db-ts--${kieu === 'panel' ? 'panel' : 'noi'}`} tieuDe="Thông tin đối tượng">
      <div className="db-ts__dau">
        <span className="db-ts__cham" style={{ background: d?.mau ?? '#8E949C' }} />
        <span className="db-ts__chu"><span className="db-ts__ten">{d?.ten ?? row?.ten ?? khoa}</span>{d ? <span className="db-ts__phu">{d.lop}</span> : null}</span>
        <button type="button" className="db-ts__dong" aria-label="Đóng thông tin đối tượng" title="Bỏ chọn" onClick={() => cauNoi.lenh.chonDoiTuong(null)}>✕</button>
      </div>
      {kq?.k !== k ? <div className="db-ts__tai">Đang tải…</div> : d ? (
        <div className="db-ts__than"><div className="db-ts__nhom">{d.dong.map(([nhan, gia]) => (
          <div className="db-li__d" key={nhan}><span className="db-li__nhan">{nhan}</span><span className="db-li__gt db-ts__gt">{gia}</span></div>
        ))}</div></div>
      ) : <div className="db-ts__tai">Chưa đọc được thông tin.</div>}
    </Panel>
  );
}

function The({ cauNoi, doiTuongChon, cheDoNhin = '3d', kieu = 'noi', style }) {
  const k = khoaCua(doiTuongChon);
  const hien = !!k || doiTuongChon?.cls === 'ha_tang';
  const xy = doiTuongChon?.xy;
  const [kq, setKq] = useState(null); // { k, hs } — hs: kết quả chiTietTaiSan (null = bản dựng cũ / không có hồ sơ)
  useEffect(() => {
    if (!k) return undefined;
    let huy = false;
    Promise.resolve(cauNoi.lenh.chiTietTaiSan(k, xy)).then((hs) => { if (!huy) setKq({ k, hs: hs ?? null }); }, () => { if (!huy) setKq({ k, hs: null }); });
    return () => { huy = true; };
  }, [cauNoi, k, xy]);
  if (!hien) return null;
  const dangTai = !!k && kq?.k !== k;
  const hs = !dangTai && k ? kq.hs : null;
  const the = hs
    ? noiDungThe({ muc: hs.muc, chiTiet: hs.chiTiet, row: doiTuongChon.row, lonLat: hs.lonLat, nguonTep: hs.nguonTep, xy, ketNoi: hs.ketNoi, quanTrac: layDuLieu('quan-trac-nuoc-thai') })
    : noiDungThe({ muc: null, row: doiTuongChon.row });
  const bim = hs ? hs.bim : bimCua(null);
  const mau = MAU_BO_MON[hs?.muc?.b ?? doiTuongChon.row?.bo_mon] ?? '#8E949C';
  const duoiDat = !!hs && cheDoNhin !== 'ngam' && laNgam(hs.muc, hs.chiTiet);
  const lop = `db-ts db-ts--${kieu === 'panel' ? 'panel' : 'noi'}`;
  return (
    <Panel style={style} className={lop} tieuDe="Thông tin tài sản">
      <div className="db-ts__dau">
        <span className="db-ts__cham" style={{ background: mau }} />
        <span className="db-ts__chu">
          <span className="db-ts__ten">{dangTai ? 'Thông tin tài sản' : the.tieuDe}</span>
          {!dangTai && the.phu ? <span className="db-ts__phu">{the.phu}</span> : null}
        </span>
        <button type="button" className="db-ts__dong" aria-label="Đóng thông tin tài sản" title="Bỏ chọn" onClick={() => cauNoi.lenh.chonDoiTuong(null)}>✕</button>
      </div>
      {dangTai ? (
        <div className="db-ts__tai">Đang tải…</div>
      ) : (
        <div className="db-ts__than">
          {the.nhom.map((g) => {
            const thuong = g.dong.filter(([nhan]) => !NGAY_RE.test(nhan));
            const lichSu = g.dong.filter(([nhan]) => NGAY_RE.test(nhan));
            return (
              <div className="db-ts__nhom" key={g.ten}>
                <div className="db-ts__nt">
                  <span className="db-ts__ntt">{g.ten}</span>
                  {g.nguon ? <span className={`db-ts__nguon${g.minhHoa ? ' db-ts__nguon--mh' : ''}`}>{g.nguon}</span> : null}
                </div>
                {g.khoa ? g.dong.map(([nhan, gia], i) => (
                  <button type="button" className="db-ts__noi" key={g.khoa[i]} title="Bay tới tài sản này"
                    onClick={() => { Promise.resolve(cauNoi.lenh.bayToiTaiSan(g.khoa[i])).catch(() => {}); }}>
                    <span className="db-li__nhan">{nhan}</span>
                    <span className="db-li__gt db-ts__gt">{gia}</span>
                  </button>
                )) : thuong.map(([nhan, gia], i) => (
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
          })}
        </div>
      )}
      <div className="db-ts__nut">
        <button
          type="button"
          className="db-nut db-nut--chinh db-ts__bim"
          disabled={dangTai || bim.kieu === 'khong'}
          title={bim.kieu === 'khong' ? bim.lyDo : 'Xem mô hình BIM 360°'}
          onClick={() => { if (k) cauNoi.lenh.moBim(k); }}
        >
          Xem mô hình BIM
        </button>
        {duoiDat ? (
          <button type="button" className="db-nut db-ts__ngam" title="Sang chế độ Ngầm, bật lớp hạ tầng của bộ môn, nhìn chếch thấp tới đối tượng" onClick={() => { Promise.resolve(cauNoi.lenh.xemDuoiDat(k)).catch(() => {}); }}>
            Xem dưới đất
          </button>
        ) : null}
      </div>
    </Panel>
  );
}
