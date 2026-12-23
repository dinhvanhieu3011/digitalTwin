// Cao độ mặt đất của cảnh tại một điểm (spec mục 19.1): lấy từ bản đồ cao độ của bản dựng đang dùng (server/tiles/cao-do.mjs): đường, rồi lô; chỗ không có số thì
// lấy chỗ gần nhất quanh đó. Đồng bộ, vì mỗi đỉnh của mỗi đối tượng đều hỏi.
import fs from 'node:fs';
import path from 'node:path';

const O = 40;                      // cạnh ô tra (m)
const VONG = [5, 10, 20, 40];      // tìm quanh chỗ trống (m)

/** `data`: goi/cao-do.json { caoDoGoc, duong, lo: [{ cao: cm | null, ds: [x, z = −Bắc, …] × 3 đỉnh }] } | null → (x Đông, y Bắc) → mét so với mốc 0 của cảnh. */
export function taoMatDat(data) {
  if (!data) return () => 0;
  const luoi = new Map();
  for (const nhom of [data.duong, data.lo]) for (const { cao, ds } of nhom ?? []) {
    if (!Number.isFinite(cao)) continue;
    const h = Math.round(cao - data.caoDoGoc * 100) / 100;
    for (let i = 0; i + 5 < ds.length; i += 6) {
      const t = [ds[i], -ds[i + 1], ds[i + 2], -ds[i + 3], ds[i + 4], -ds[i + 5], h], X = [t[0], t[2], t[4]], Y = [t[1], t[3], t[5]];
      for (let a = Math.floor(Math.min(...X) / O); a <= Math.floor(Math.max(...X) / O); a++) for (let b = Math.floor(Math.min(...Y) / O); b <= Math.floor(Math.max(...Y) / O); b++) { const k = `${a},${b}`; (luoi.get(k) ?? luoi.set(k, []).get(k)).push(t); }
    }
  }
  /** Tam giác đầu tiên chứa điểm: đường được đưa vào trước lô nên thắng. */
  const tai = (x, y) => {
    for (const [a, b, c, d, e, f, h] of luoi.get(`${Math.floor(x / O)},${Math.floor(y / O)}`) ?? []) {
      const p = (c - a) * (y - b) - (d - b) * (x - a), q = (e - c) * (y - d) - (f - d) * (x - c), r = (a - e) * (y - f) - (b - f) * (x - e);
      if ((p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0)) return h;
    }
    return null;
  };
  return (x, y) => {
    const h = tai(x, y);
    if (h !== null) return h;
    for (const R of VONG) { const ds = []; for (let k = 0; k < 8; k++) { const v = tai(x + R * Math.cos(k * Math.PI / 4), y + R * Math.sin(k * Math.PI / 4)); if (v !== null) ds.push(v); } if (ds.length) return Math.round(100 * ds.reduce((s, v) => s + v, 0) / ds.length) / 100; }
    return 0;
  };
}

const nho = new Map(); // tệp → { dau, f }: kéo một mô hình trên hình là hỏi mười lần mỗi giây, không đọc lại tệp mỗi lần
const khongCo = e => { if (e.code === 'ENOENT') return null; throw e; };
function tuTep(tep) {
  let st; try { st = fs.statSync(tep); } catch (e) { khongCo(e); return () => 0; }
  const dau = `${st.mtimeMs}-${st.size}`, cu = nho.get(tep);
  if (cu?.dau === dau) return cu.f;
  const f = taoMatDat(JSON.parse(fs.readFileSync(tep, 'utf8')));
  nho.delete(tep); nho.set(tep, { dau, f });
  if (nho.size > 4) nho.delete(nho.keys().next().value);
  return f;
}
/** Mặt đất của dự án `duAn`, đọc tệp ở lần hỏi đầu tiên. Dự án không có bản dựng hoặc bản dựng cũ không có bản đồ cao độ → luôn 0. */
export function matDatCua(dataRoot, duAn) {
  const goc = path.join(dataRoot, 'tiles', duAn);
  let f = null;
  const mo = () => { let r; try { r = JSON.parse(fs.readFileSync(path.join(goc, 'hien-hanh.json'), 'utf8')); } catch (e) { r = khongCo(e); } return r ? tuTep(path.join(goc, `v${r.rev}`, 'goi', 'cao-do.json')) : () => 0; };
  return (x, y) => (f ??= mo())(x, y);
}
