// Đọc tệp OBJ (và MTL) thành mảng số, từng khúc một nên tệp vài trăm MB không phải nạp thành một chuỗi. Toạ độ giữ số thực 64 bit tới khi đưa về tâm: tệp xuất từ
// Civil 3D, Revit có toạ độ VN-2000 cỡ hàng triệu mét, đổi thẳng sang 32 bit thì lệch cả chục phân.
import * as THREE from 'three';

class Mang { // mảng số tự lớn
  constructor(Kieu, n = 4096) { this.a = new Kieu(n); this.n = 0; }
  them(...v) { if (this.n + v.length > this.a.length) { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; }
}
/** Các dòng của tệp kèm số dòng; dòng kết thúc bằng '\' nối với dòng sau. */
function* cacDong(khuc) {
  const g = new TextDecoder('utf-8');
  let du = '', so = 0, noi = null;
  const tach = function* (ds) { for (const d of ds) { so++; const s = d.endsWith('\r') ? d.slice(0, -1) : d; if (s.endsWith('\\')) { noi = noi ?? { so, chu: '' }; noi.chu += `${s.slice(0, -1)} `; continue; } if (noi) { yield { so: noi.so, chu: noi.chu + s }; noi = null; } else yield { so, chu: s }; } };
  for (const b of khuc) { const ds = (du + g.decode(b, { stream: true })).split('\n'); du = ds.pop(); if (du.length > 1 << 24) throw new Error('tệp OBJ hỏng: có dòng dài hơn 16 MB'); yield* tach(ds); }
  yield* tach([du + g.decode()]);
}

/**
 * `khuc`: iterable các Buffer. `toiDa`: số tam giác nhiều nhất.
 * → { mtl: [tên tệp MTL], hop: [x0, y0, z0, x1, y1, z1] như trong tệp, tam: tâm hộp, soTamGiac, phan: [{ vatLieu, viTri: Float32Array (so với `tam`), uv, phapTuyen, mau, chiSo }] }
 */
export function docObj(khuc, { toiDa = 2e6 } = {}) {
  const V = new Mang(Float64Array), T = new Mang(Float32Array), N = new Mang(Float32Array), C = new Mang(Float32Array), hop = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], mtl = [], nhom = new Map();
  let vl = null, soTg = 0;
  const lay = ten => nhom.get(ten) ?? nhom.set(ten, { goc: new Mang(Int32Array), coT: true, coN: true }).get(ten);
  /** Tam giác của một mặt nhiều cạnh: lồi thì xoè quạt, lõm thì chiếu lên mặt phẳng của nó rồi chia. */
  const chia = g => {
    const n = g.length, P = i => new THREE.Vector3().fromArray(V.a, g[i][0] * 3), p = Array.from({ length: n }, (_, i) => P(i)), ph = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; ph.x += (a.y - b.y) * (a.z + b.z); ph.y += (a.z - b.z) * (a.x + b.x); ph.z += (a.x - b.x) * (a.y + b.y); }
    const loi = p.every((a, i) => { const b = p[(i + 1) % n], c = p[(i + 2) % n]; return b.clone().sub(a).cross(c.clone().sub(b)).dot(ph) >= -1e-9 * ph.lengthSq(); });
    if (loi) return Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);
    const [x, y, z] = [Math.abs(ph.x), Math.abs(ph.y), Math.abs(ph.z)], bo = x > y && x > z ? 'x' : y > z ? 'y' : 'z', [a, b] = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] }[bo], tg = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[a], q[b])), []);
    return ph[bo] < 0 === THREE.ShapeUtils.area(p.map(q => new THREE.Vector2(q[a], q[b]))) > 0 ? tg.map(([i, j, k]) => [i, k, j]) : tg;
  };
  for (const { so, chu } of cacDong(khuc)) {
    const c = chu.trimStart(), k = c.charCodeAt(0);
    if (k === 118) { // v, vt, vn
      const t = c.split(/\s+/), s = t.slice(1).filter(Boolean).map(Number), it = t[0] === 'vt' ? 1 : 3;
      if (!['v', 'vt', 'vn'].includes(t[0])) continue;
      if (s.length < it || !s.slice(0, it).every(Number.isFinite)) throw new Error(`dòng ${so}: toạ độ không phải là số`);
      if (t[0] === 'vt') T.them(s[0], s[1] ?? 0); else if (t[0] === 'vn') N.them(s[0], s[1], s[2]); else {
        V.them(s[0], s[1], s[2]);
        if (s.length >= 6) { while (C.n < V.n - 3) C.them(1, 1, 1); C.them(s[3], s[4], s[5]); }
      }
    } else if (k === 102 && /^f\s/.test(c)) {
      const g = c.slice(2).trim().split(/\s+/).map(m => m.split('/').map((x, i) => { if (!x) return -1; const v = parseInt(x, 10), co = [V.n / 3, T.n / 2, N.n / 3][i], j = v < 0 ? co + v : v - 1; if (!(j >= 0 && j < co)) throw new Error(`dòng ${so}: mặt dùng ${['đỉnh', 'toạ độ ảnh', 'pháp tuyến'][i]} số ${v}, tệp mới có ${co} ${['đỉnh', 'toạ độ ảnh', 'pháp tuyến'][i]}`); return j; }));
      if (g.length < 3) continue;
      const n = lay(vl);
      for (const tg of g.length === 3 ? [[0, 1, 2]] : chia(g)) { if (++soTg > toiDa) throw new Error(`mô hình quá ${toiDa.toLocaleString('vi-VN')} tam giác: hãy giảm chi tiết trước khi tải lên`); for (const i of tg) { const [v, t = -1, m = -1] = g[i]; n.goc.them(v, t, m); if (t < 0) n.coT = false; if (m < 0) n.coN = false; } }
    } else if (/^usemtl\s/.test(c)) vl = c.slice(7).trim();
    else if (/^mtllib\s/.test(c)) mtl.push(c.slice(7).trim());
  }
  if (!soTg) throw new Error('tệp OBJ không có mặt nào');
  // tệp hay có đỉnh thừa không mặt nào dùng (điểm gốc 0, 0, 0 chẳng hạn): hộp bao chỉ tính đỉnh đã dùng
  for (const { goc } of nhom.values()) for (let i = 0; i < goc.n; i += 3) for (let q = 0, v = goc.a[i] * 3; q < 3; q++) { const x = V.a[v + q]; if (x < hop[q]) hop[q] = x; if (x > hop[q + 3]) hop[q + 3] = x; }
  const tam = [0, 1, 2].map(i => (hop[i] + hop[i + 3]) / 2), coMau = C.n > 0;
  if (coMau) while (C.n < V.n) C.them(1, 1, 1);
  const phan = [...nhom].map(([vatLieu, { goc, coT, coN }]) => { // gộp các góc giống nhau thành một đỉnh, bằng bảng băm trên mảng số
    const n = goc.n / 3, bang = new Int32Array(1 << Math.ceil(Math.log2(n * 2 + 16))).fill(-1), M = bang.length - 1, chiSo = new Uint32Array(n), dinh = new Int32Array(n);
    let co = 0;
    for (let i = 0; i < n; i++) {
      const v = goc.a[i * 3], t = coT ? goc.a[i * 3 + 1] : -1, m = coN ? goc.a[i * 3 + 2] : -1;
      let h = (Math.imul(v, 73856093) ^ Math.imul(t + 1, 19349663) ^ Math.imul(m + 1, 83492791)) & M;
      for (; ; h = (h + 1) & M) { const j = bang[h]; if (j < 0) { bang[h] = co; dinh[co] = i; chiSo[i] = co++; break; } const e = dinh[j] * 3; if (goc.a[e] === v && (!coT || goc.a[e + 1] === t) && (!coN || goc.a[e + 2] === m)) { chiSo[i] = j; break; } }
    }
    const viTri = new Float32Array(co * 3), uv = coT ? new Float32Array(co * 2) : null, phapTuyen = coN ? new Float32Array(co * 3) : null, mau = coMau ? new Float32Array(co * 3) : null;
    for (let j = 0; j < co; j++) {
      const e = dinh[j] * 3, v = goc.a[e];
      for (let q = 0; q < 3; q++) { viTri[j * 3 + q] = V.a[v * 3 + q] - tam[q]; if (mau) mau[j * 3 + q] = C.a[v * 3 + q]; if (phapTuyen) phapTuyen[j * 3 + q] = N.a[goc.a[e + 2] * 3 + q]; }
      if (uv) { uv[j * 2] = T.a[goc.a[e + 1] * 2]; uv[j * 2 + 1] = 1 - T.a[goc.a[e + 1] * 2 + 1]; } // OBJ tính ảnh từ dưới lên, glTF từ trên xuống
    }
    return { vatLieu, viTri, uv, phapTuyen, mau: mau?.some(v => v !== 1) ? mau : null, chiSo };
  });
  return { mtl, hop, tam, soTamGiac: soTg, phan };
}

/** Nội dung MTL → Map tên → { mau: [r, g, b] sRGB, doDuc, phat, nham, anh: tên tệp | null }. Có cả `d` và `Tr` thì tin `d`: nhiều phần mềm ghi ngược `Tr`. */
export function docMtl(chu) {
  const M = new Map(); let m = null, coD = false;
  for (const dong of chu.split(/\r?\n/)) {
    const [k0, ...t] = dong.trim().split(/\s+/), k = k0.toLowerCase(), so = t.map(Number);
    if (k === 'newmtl') { coD = false; M.set(t.join(' '), m = { mau: [0.8, 0.8, 0.8], doDuc: 1, phat: [0, 0, 0], nham: 0.85, anh: null }); }
    else if (!m) continue;
    else if (k === 'kd' && so.slice(0, 3).every(Number.isFinite)) m.mau = so.slice(0, 3);
    else if (k === 'ke' && so.slice(0, 3).every(Number.isFinite)) m.phat = so.slice(0, 3);
    else if (k === 'd' && Number.isFinite(so.at(-1))) { m.doDuc = so.at(-1); coD = true; }
    else if (k === 'tr' && Number.isFinite(so[0]) && !coD) m.doDuc = 1 - so[0];
    else if (k === 'ns' && so[0] >= 0) m.nham = Math.min(0.95, Math.max(0.25, Math.sqrt(2 / (so[0] + 2))));
    else if (k === 'map_kd') { // bỏ các tuỳ chọn đứng trước tên tệp: -s 1 1 1, -o 0 0 0, -clamp on
      let s = dong.trim().slice(6).trim(); for (let x; (x = /^-(?:blendu|blendv|cc|clamp|imfchan|texres|bm|boost|mm|o|s|t)((?:\s+(?:on|off|[-+]?[\d.]+(?:e[-+]?\d+)?|[rgbmlz](?=\s)))+)\s+/i.exec(s));) s = s.slice(x[0].length); m.anh = s.replaceAll('\\', '/') || null; }
  }
  return M;
}
