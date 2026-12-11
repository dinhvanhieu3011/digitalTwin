import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './dashboard.css';

/** Gắn Dashboard React vào `el` (chỉ gọi khi chế độ Dashboard bật lần đầu). */
export function moDashboard(el, cauNoi) {
  createRoot(el).render(<App cauNoi={cauNoi} />);
}
