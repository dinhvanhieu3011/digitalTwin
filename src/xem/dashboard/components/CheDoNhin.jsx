import Seg from './Seg.jsx';

const KHONG_CO = 'Bản dựng chưa có hạ tầng ngầm';

/** Bản dựng có hạ tầng ngầm: `meta.json.haTang` có ít nhất một bộ môn (đã làm hoặc quy hoạch). */
export function coHaTang(haTang) {
  return !!haTang && ((haTang.boMon?.length ?? 0) > 0 || (haTang.quyHoach?.length ?? 0) > 0);
}

/** Bốn nút chế độ nhìn 2D | 3D | Ngầm | Mặt cắt. Ngầm và Mặt cắt mờ khi bản dựng không có hạ tầng ngầm. Đặt ở App.jsx: mọi màn đều có. */
export default function CheDoNhin({ cheDoNhin, haTang, onChon, className = '', style }) {
  const mo = !coHaTang(haTang);
  return (
    <div className={`db-cdn${className ? ` ${className}` : ''}`} style={style}>
      <Seg
        nhan="Chế độ nhìn"
        gia={cheDoNhin}
        onChange={onChon}
        muc={[
          { gia: '2d', nhan: '2D' },
          { gia: '3d', nhan: '3D' },
          { gia: 'ngam', nhan: 'Ngầm', mo, title: mo ? KHONG_CO : undefined },
          { gia: 'mat-cat', nhan: 'Mặt cắt', mo, title: mo ? KHONG_CO : undefined },
        ]}
      />
    </div>
  );
}
