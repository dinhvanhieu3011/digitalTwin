import { useEffect, useRef } from 'react';
import { canhDaHien } from '../../san-sang.js';

// Mỗi biểu đồ dựng ở một nhịp riêng: dồn chung một lượt thì trang đứng 0,1–0,25 s.
let hang = Promise.resolve();
const toiLuot = () => (hang = hang.then(() => new Promise(r => setTimeout(r, 30))));

/**
 * Biểu đồ ECharts (canvas). `init` một lần, `setOption(option, true)` khi option đổi, resize theo khung, dispose khi gỡ. Thư viện và lần vẽ
 * đầu chờ cảnh 3D hiện xong: dựng các biểu đồ tốn khoảng 0,25 s CPU ngay lúc cảnh đang cần nhất. Khung biểu đồ giữ chỗ sẵn nên không xô lệch.
 */
export default function Chart({ option, style, className = '' }) {
  const ref = useRef(null);
  const chart = useRef(null);
  const opt = useRef(option);
  opt.current = option;

  useEffect(() => {
    let bo = false, ro = null;
    canhDaHien.then(() => import('../bieu-do.js')).then(m => toiLuot().then(() => m)).then(({ init }) => {
      if (bo) return;
      const c = init(ref.current, null, { renderer: 'canvas' });
      chart.current = c;
      if (opt.current) c.setOption(opt.current, true);
      ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => c.resize()) : null;
      ro?.observe(ref.current);
    }).catch(() => {}); // mất mạng giữa chừng: phần còn lại của bảng điều khiển vẫn dùng được
    return () => {
      bo = true;
      ro?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (chart.current && option) chart.current.setOption(option, true);
  }, [option]);

  return <div ref={ref} className={`db-chart${className ? ` ${className}` : ''}`} style={style} />;
}
