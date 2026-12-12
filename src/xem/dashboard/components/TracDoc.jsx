import { useMemo } from 'react';
import Panel from './Panel.jsx';
import Chart from './Chart.jsx';
import { BO_MON } from '../../che-do-nhin.js';
import { GOI_Y_TRAC_DOC, noiDungTracDoc, tieuDeTracDoc, tuyChonTracDoc } from './trac-doc.js';

/** Bảng trắc dọc dọc mặt cắt: thay bảng dưới của màn khi chế độ nhìn là Mặt cắt. Tiêu đề nêu mạng đang vẽ (bộ môn có tuyến dài nhất). */
export default function TracDoc({ matCat, style, className }) {
  const nd = noiDungTracDoc(matCat);
  const bm = BO_MON.find((b) => b.ma === matCat?.boMon);
  const opt = useMemo(
    () => (nd.kieu === 'bieu-do' ? tuyChonTracDoc(matCat.tracDoc, bm?.mau ?? '#5BA3F5', bm?.nhan ?? '') : null),
    [nd.kieu, matCat?.tracDoc, bm],
  );
  const coBieu = nd.kieu === 'bieu-do' && opt;
  return (
    <Panel tieuDe={coBieu ? tieuDeTracDoc(matCat) : 'Trắc dọc'} style={style} className={`db-td${className ? ` ${className}` : ''}`}>
      {coBieu ? (
        <>
          <div className="db-td__goi-y">{GOI_Y_TRAC_DOC}</div>
          <div className="db-td__bieu"><Chart option={opt} /></div>
        </>
      ) : (
        <div className="db-td__chu" role="status">{nd.kieu === 'bieu-do' ? 'Không có tuyến ống gần mặt cắt' : nd.chu}</div>
      )}
    </Panel>
  );
}
