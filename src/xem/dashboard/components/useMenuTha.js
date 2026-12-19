import { useEffect, useRef, useState } from 'react';

/** Menu thả: [mo, datMo, ref gốc]; bấm / chạm ngoài gốc hoặc Esc → đóng (Esc chỉ đóng menu: preventDefault, main.js bỏ qua). */
export default function useMenuTha() {
  const [mo, setMo] = useState(false);
  const goc = useRef(null);
  useEffect(() => {
    if (!mo) return undefined;
    const ngoai = (e) => { if (!goc.current?.contains(e.target)) setMo(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); setMo(false); } };
    document.addEventListener('pointerdown', ngoai);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);
  return [mo, setMo, goc];
}
