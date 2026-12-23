// Các mảnh nhỏ dùng chung: nút chọn một trong vài, ô nhập, thông báo nổi, hộp thoại.
import { useEffect, useRef, useState } from 'react';

/** Chọn một trong vài mục. `ds`: [[giá trị, chữ], …]; `toi`: kiểu nền tối, đặt trên hình 3D. */
export function Seg({ nhan, gia, doi, ds, toi = false }) {
  return <div className={`gat${toi ? '' : ' sang'}`} role="group" aria-label={nhan}>{ds.map(([k, t]) => <button key={k} type="button" aria-pressed={gia === k} onClick={() => doi(k)}>{t}</button>)}</div>;
}
/** Nhãn + ô nhập xếp dọc. */
export function O({ nhan, ghi, children }) { return <label className="o"><span>{nhan}</span>{children}{ghi && <small>{ghi}</small>}</label>; }
/** Ô nhập số: rỗng → null; nhận cả dấu phẩy thập phân. */
export function ONhapSo({ gia, doi, ...k }) {
  const [chu, setChu] = useState(gia == null ? '' : String(gia).replace('.', ','));
  useEffect(() => { setChu(c => (Number(c.replace(',', '.')) === gia && c !== '' ? c : gia == null ? '' : String(gia).replace('.', ','))); }, [gia]);
  const doc = c => { const s = c.trim().replace(',', '.'); return s === '' ? null : Number.isFinite(Number(s)) ? Number(s) : undefined; };
  return <input inputMode="decimal" value={chu} aria-invalid={doc(chu) === undefined || undefined} onChange={e => { setChu(e.target.value); const v = doc(e.target.value); if (v !== undefined) doi(v); }} {...k} />;
}
export function Cong({ children, ...k }) { return <label className="bat"><input type="checkbox" {...k} /><span>{children}</span></label>; }

const nghe = new Set();
/** Thông báo nổi ở đáy trang; `hong`: lỗi, ở lại tới khi người dùng đóng. */
export const bao = (chu, hong = false) => { for (const f of nghe) f({ chu, hong, id: Math.random() }); };
export function Bao() {
  const [b, setB] = useState(null);
  useEffect(() => { nghe.add(setB); return () => nghe.delete(setB); }, []);
  useEffect(() => { if (b && !b.hong) { const h = setTimeout(() => setB(null), 4500); return () => clearTimeout(h); } }, [b]);
  if (!b) return null;
  return <div id="bao" className={b.hong ? 'hong' : ''} role={b.hong ? 'alert' : 'status'}><span>{b.chu}</span><button type="button" onClick={() => setB(null)} aria-label="Đóng thông báo">✕</button></div>;
}

/** Hộp thoại; bấm Esc hoặc nút Đóng thì gọi `dong`. `khoa`: đang làm dở, chưa cho đóng. */
export function Hop({ ten, dong, khoa = false, children, rong = false }) {
  const r = useRef(null);
  useEffect(() => { const d = r.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={r} className={rong ? 'rong' : ''} aria-label={ten} onCancel={e => { e.preventDefault(); if (!khoa) dong(); }}><div className="hop"><h2>{ten}</h2>{children}</div></dialog>;
}
/** Hỏi lại trước việc khó lấy lại. */
export function HoiLai({ ten, noi, nut, dong, lam }) {
  return <Hop ten={ten} dong={dong}><p>{noi}</p><div className="chan"><button type="button" className="nut" onClick={dong} autoFocus>Thôi</button><button type="button" className="nut nguy" onClick={() => { dong(); lam(); }}>{nut}</button></div></Hop>;
}
