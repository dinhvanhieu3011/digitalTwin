import Panel from './Panel.jsx';
import { BO_MON, hangDoiTuong } from '../../che-do-nhin.js';

const MAU_BO_MON = { ...Object.fromEntries(BO_MON.map((b) => [b.ma, b.mau])), 'chieu-sang': '#F59E0B' };

/** Thông tin đối tượng hạ tầng đang chọn (ống, hố ga, van, thiết bị…). Hiện khi `doiTuongChon.cls === 'ha_tang'`; ✕ bỏ chọn. */
export default function DoiTuongInfo({ doiTuongChon, onDong, style, className }) {
  if (doiTuongChon?.cls !== 'ha_tang') return null;
  const { tieuDe, dong } = hangDoiTuong(doiTuongChon.row);
  const mau = MAU_BO_MON[doiTuongChon.row?.bo_mon] ?? '#8E949C';
  return (
    <Panel style={style} className={`db-dt${className ? ` ${className}` : ''}`} tieuDe="Đối tượng hạ tầng">
      <div className="db-dt__dau">
        <span className="db-dt__cham" style={{ background: mau }} />
        <span className="db-dt__ten">{tieuDe}</span>
        <button type="button" className="db-dt__dong" aria-label="Đóng thông tin đối tượng" title="Bỏ chọn" onClick={() => onDong?.()}>✕</button>
      </div>
      {dong.map(([nhan, gia]) => (
        <div className="db-li__d" key={nhan}>
          <span className="db-li__nhan">{nhan}</span>
          <span className="db-li__gt db-dt__gt">{gia}</span>
        </div>
      ))}
    </Panel>
  );
}
