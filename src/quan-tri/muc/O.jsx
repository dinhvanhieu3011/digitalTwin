import { useEffect, useMemo, useState } from 'react';
import { goi } from '../goi.js';
import { dungLuong, vn } from '../dinh-dang.js';

const DAM = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#1b64be', '#0f4a96']; // một màu, nhạt tới đậm
const nhoRanh = new Map();
/** Ranh các lô của dự án (mét), để biết ô nằm chỗ nào trong khu. */
export function useRanh(duAn) {
  const [r, setR] = useState(nhoRanh.get(duAn) ?? null);
  useEffect(() => { if (!duAn) return setR(null); if (nhoRanh.has(duAn)) return setR(nhoRanh.get(duAn)); let bo = false; goi(`/api/du-an/${duAn}/ranh`).then(x => { nhoRanh.set(duAn, x); if (!bo) setR(x); }, () => {}); return () => { bo = true; }; }, [duAn]);
  return r;
}
export const duongRanh = r => (r ?? []).map(v => { let s = ''; for (let i = 0; i < v.length; i += 2) s += `${i ? 'L' : 'M'}${v[i]} ${-v[i + 1]}`; return `${s}z`; }).join('');

/** Bản đồ các ô của lớp: ô càng đậm càng nặng. */
export function OvaDungLuong({ l, duAn }) {
  const ranh = useRanh(duAn), [xem, setXem] = useState(null), o = l.ban?.o ?? [], xa = l.ban?.xa ?? [], d = useMemo(() => duongRanh(ranh), [ranh]);
  if (!o.length) return <p className="mo">Lớp chưa có ô nào.</p>;
  const lon = Math.max(...o.map(x => x.br)), tong = o.reduce((s, x) => s + x.br, 0), tongXa = xa.reduce((s, x) => s + x.br, 0), h = [Infinity, Infinity, -Infinity, -Infinity];
  const gop = ([a, b, c, e]) => { h[0] = Math.min(h[0], a); h[1] = Math.min(h[1], b); h[2] = Math.max(h[2], c); h[3] = Math.max(h[3], e); };
  for (const x of o) gop(x.hop);
  for (const v of ranh ?? []) for (let i = 0; i < v.length; i += 2) gop([v[i], v[i + 1], v[i], v[i + 1]]);
  const w = h[2] - h[0], le = w * 0.01, mau = b => DAM[Math.min(5, Math.floor(6 * Math.sqrt(b / lon)))], xep = [...o].sort((a, b) => (b.hop[2] - b.hop[0]) - (a.hop[2] - a.hop[0]));
  return (
    <div className="hai">
      <div>
        <svg viewBox={`${h[0] - le} ${-h[3] - le} ${w + 2 * le} ${h[3] - h[1] + 2 * le}`} role="img" aria-label={`Bản đồ ${o.length} ô của lớp ${l.ten}, ô càng đậm càng nặng`} style={{ maxHeight: 460 }}>
          <path d={d} fill="#e6ecee" />
          {xep.map((x, i) => <rect key={i} x={x.hop[0]} y={-x.hop[3]} width={Math.max(x.hop[2] - x.hop[0], w * 0.004)} height={Math.max(x.hop[3] - x.hop[1], w * 0.004)} fill={mau(x.br)} fillOpacity={0.6} stroke="#fff" strokeWidth={1} vectorEffect="non-scaling-stroke" onPointerEnter={() => setXem(x)} onPointerLeave={() => setXem(null)} />)}
          <path d={d} fill="none" stroke="#16242b" strokeOpacity={0.28} strokeWidth={0.7} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        </svg>
        <p className="mo" role="status">{xem ? `Ô này: ${vn(xem.so)} đối tượng, tải ${dungLuong(xem.br)}` : 'Ô càng đậm càng nặng. Rê chuột lên một ô để xem.'}</p>
      </div>
      <dl><dt>Số ô</dt><dd>{vn(o.length)}</dd>{xa.length > 0 && <><dt>Mức nhìn từ xa</dt><dd>{dungLuong(tongXa)}</dd></>}<dt>Tải nếu xem hết chi tiết</dt><dd>{dungLuong(tong)}</dd><dt>Ô nặng nhất</dt><dd className={lon > 1048576 ? 'cho' : ''}>{dungLuong(lon)}</dd><dt>Trần mỗi ô</dt><dd>1 MB</dd></dl>
    </div>
  );
}
