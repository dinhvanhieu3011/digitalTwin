// Dựng ba mức chi tiết của một mô hình 3D (spec mục 19.4). Mọi mức cùng một hệ: mét, Y hướng lên, −Z là mặt trước, gốc ở tâm đáy.
//   gần   đủ chi tiết: tới 800 nghìn tam giác, ảnh tới 4.096 điểm (tổng 16,7 triệu điểm)
//   vừa   dùng khi vật chiếm dưới 280 điểm màn hình: rút bớt tam giác mà mắt không thấy, ảnh tới 512 điểm
//   xa    dùng khi vật chiếm dưới 45 điểm màn hình: tới 1.500 tam giác, một lần vẽ, không ảnh, màu của ảnh chuyển vào đỉnh
import sharp from 'sharp';
import * as THREE from 'three';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const GAN = 8e5, VUA = 2e4, XA = 1500, PX_GAN = [4096, 1 << 24], PX_VUA = [512, 1 << 20]; // [cạnh ảnh, tổng số điểm]
const LAP = 10497;

// ---------------- gộp mọi phần thành một lưới chung ----------------
/** Mặt có cong không: phần diện tích có pháp tuyến ở đỉnh lệch khỏi mặt phẳng hơn 5 độ. Toàn mặt phẳng thì không ghi pháp tuyến: nhẹ hơn, trình xem tự tính theo từng mặt. */
function matCong(phan) {
  let S = 0, cong = 0;
  for (const { viTri: p, phapTuyen: n, chiSo: I } of phan) for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2];
    const x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2, s = Math.hypot(x, y, z);
    if (!(s > 0)) continue;
    S += s;
    if (n) for (const k of [a, b, c]) if (Math.abs(x * n[k] + y * n[k + 1] + z * n[k + 2]) < 0.9962 * s) { cong += s; break; }
  }
  return S > 0 && cong / S > 0.03;
}
/** Mỗi cách vẽ một nhóm: vật liệu không ảnh chỉ khác nhau ở màu thì vào chung nhóm, màu chuyển vào đỉnh. */
const cachVe = v => JSON.stringify([v.anh, v.alpha, v.alpha === 'BLEND' ? Math.round(v.mau[3] * 20) / 20 : 1, v.alpha === 'MASK' ? v.nguong : 0, v.haiMat, v.phat.map(x => Math.round(x * 50) / 50), v.nham < 0.4, v.anh == null ? 0 : v.lap]);
/**
 * → { V: mảng đỉnh xen kẽ, k: số ô mỗi đỉnh, n, I, oN, oU: ô bắt đầu của pháp tuyến, toạ độ ảnh | −1, nhom: [vật liệu của nhóm] }. Mỗi đỉnh: 0–2 vị trí (đã lật, đổi cỡ, đưa về gốc),
 * 3 nhóm, 4–6 màu tuyến tính, rồi pháp tuyến, toạ độ ảnh nếu có. Đỉnh giống hệt nhau thì gộp.
 */
function gopLuoi({ phan, vatLieu, hop }, { tiLe, lat }) {
  const cong = matCong(phan), coAnh = phan.some(p => p.uv && vatLieu[p.vl].anh != null), oN = cong ? 7 : -1, oU = coAnh ? (cong ? 10 : 7) : -1, k = 7 + (cong ? 3 : 0) + (coAnh ? 2 : 0);
  const [c, s] = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[lat] ?? [1, 0], xoay = (x, y, z) => [x, y * c - z * s, y * s + z * c];
  const goc8 = [0, 1, 2, 3, 4, 5, 6, 7].map(i => xoay(hop[i & 1 ? 3 : 0], hop[i & 2 ? 4 : 1], hop[i & 4 ? 5 : 2])), min = q => Math.min(...goc8.map(p => p[q])), max = q => Math.max(...goc8.map(p => p[q]));
  const g0 = [(min(0) + max(0)) / 2, min(1), (min(2) + max(2)) / 2], rong = [0, 1, 2].map(q => (max(q) - min(q)) * tiLe);
  const n = phan.reduce((t, p) => t + p.viTri.length / 3, 0), V = new Float32Array(n * k), I = new Uint32Array(phan.reduce((t, p) => t + p.chiSo.length, 0)), nhom = new Map(), tam = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  let o = 0, i0 = 0;
  for (const p of phan) {
    const v = vatLieu[p.vl], kh = cachVe(v), so = p.viTri.length / 3;
    if (!nhom.has(kh)) nhom.set(kh, { so: nhom.size, v });
    const g = nhom.get(kh).so, [r, gr, b] = v.mau;
    for (let i = 0; i < so; i++) {
      const d = (o + i) * k, [x, y, z] = xoay(p.viTri[3 * i], p.viTri[3 * i + 1], p.viTri[3 * i + 2]);
      V[d] = (x - g0[0]) * tiLe + 0; V[d + 1] = (y - g0[1]) * tiLe + 0; V[d + 2] = (z - g0[2]) * tiLe + 0; V[d + 3] = g; // + 0: −0 thành 0 để so được từng bit
      V[d + 4] = r * (p.mau ? p.mau[3 * i] : 1); V[d + 5] = gr * (p.mau ? p.mau[3 * i + 1] : 1); V[d + 6] = b * (p.mau ? p.mau[3 * i + 2] : 1);
      if (cong && p.phapTuyen) { const [nx, ny, nz] = xoay(p.phapTuyen[3 * i], p.phapTuyen[3 * i + 1], p.phapTuyen[3 * i + 2]); V[d + oN] = nx + 0; V[d + oN + 1] = ny + 0; V[d + oN + 2] = nz + 0; }
      if (coAnh && p.uv && v.anh != null) { V[d + oU] = p.uv[2 * i] + 0; V[d + oU + 1] = p.uv[2 * i + 1] + 0; }
    }
    for (let i = 0; i < p.chiSo.length; i++) I[i0 + i] = o + p.chiSo[i];
    if (cong && !p.phapTuyen) for (let i = 0; i < p.chiSo.length; i += 3) { // phần không kèm pháp tuyến nằm cạnh phần có: lấy theo mặt
      const [a, b2, c2] = [0, 1, 2].map(q => (o + p.chiSo[i + q]) * k);
      e1.set(V[b2] - V[a], V[b2 + 1] - V[a + 1], V[b2 + 2] - V[a + 2]).cross(e2.set(V[c2] - V[a], V[c2 + 1] - V[a + 1], V[c2 + 2] - V[a + 2]));
      for (const d of [a, b2, c2]) { V[d + oN] += e1.x; V[d + oN + 1] += e1.y; V[d + oN + 2] += e1.z; }
    }
    if (cong && !p.phapTuyen) for (let i = 0; i < so; i++) { const d = (o + i) * k + oN; tam.fromArray(V, d).normalize(); if (!(tam.lengthSq() > 0)) tam.set(0, 1, 0); tam.toArray(V, d); }
    o += so; i0 += p.chiSo.length;
    p.viTri = p.phapTuyen = p.uv = p.mau = p.chiSo = null; // chép xong thì bỏ bản cũ: mô hình vài triệu tam giác, giữ cả hai tốn gấp đôi bộ nhớ
  }
  return { ...hanDinh({ V, k, n, I }), oN, oU, nhom: [...nhom.values()].map(x => x.v), hop: [-rong[0] / 2, 0, -rong[2] / 2, rong[0] / 2, rong[1], rong[2] / 2] };
}
/** Gộp các đỉnh giống hệt nhau, bỏ tam giác dẹt thành đường. */
function hanDinh({ V, k, n, I }) {
  const U = new Uint32Array(V.buffer, V.byteOffset, V.length), M = (1 << Math.ceil(Math.log2(n * 1.4 + 16))) - 1, bang = new Int32Array(M + 1).fill(-1), doi = new Uint32Array(n);
  let co = 0; // đỉnh giữ lại dồn lên đầu mảng ngay tại chỗ
  for (let i = 0; i < n; i++) {
    const a = i * k; let h = 0;
    for (let q = 0; q < k; q++) { h = Math.imul(h ^ U[a + q], 0x5bd1e995); h ^= h >>> 13; }
    for (h &= M; ; h = (h + 1) & M) {
      const j = bang[h];
      if (j < 0) { bang[h] = co; if (co !== i) U.copyWithin(co * k, a, a + k); doi[i] = co++; break; }
      let q = 0; for (const b = j * k; q < k && U[b + q] === U[a + q]; q++);
      if (q === k) { doi[i] = j; break; }
    }
  }
  let m = 0; const J = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i += 3) { const a = doi[I[i]], b = doi[I[i + 1]], c = doi[I[i + 2]]; if (a !== b && b !== c && a !== c) { J[m] = a; J[m + 1] = b; J[m + 2] = c; m += 3; } }
  return { V: V.slice(0, co * k), k, n: co, I: J.slice(0, m) };
}

// ---------------- rút gọn ----------------
/** Rút tới khoảng `dich` tam giác, dừng sớm khi hình lệch quá `saiSo` (phần của cạnh dài nhất). → { L, I, lech (m) } */
function rutGon(L, dich, saiSo, co = []) {
  const { V, k, I, oN, oU } = L, W = new Array(k).fill(0);
  W[4] = W[5] = W[6] = 0.5;
  if (oN > 0) W[oN] = W[oN + 1] = W[oN + 2] = 0.4;
  if (oU > 0) { let m = 1; for (let i = oU; i < V.length; i += k) m = Math.max(m, Math.abs(V[i]), Math.abs(V[i + 1])); W[oU] = W[oU + 1] = 0.5 / m; }
  const [J, e] = MeshoptSimplifier.simplifyWithAttributes(I, V, k, V, k, W, null, Math.min(I.length, Math.round(dich) * 3), saiSo, ['Prune', ...co]);
  return { L, I: J, lech: e * MeshoptSimplifier.getScale(V, k) };
}

/** Rải điểm trên các tam giác, cách nhau không quá một ô (cạnh ô = 1/e): gọi f(x, y, z theo ô, diện tích của điểm, số thứ tự tam giác). Gốc ô ở góc dưới của hộp vuông cạnh `N` ô. */
function raiDiem({ V, k }, I, e, N, f) {
  const P = new Float64Array(9);
  for (let i = 0; i < I.length; i += 3) {
    for (let q = 0; q < 3; q++) { const d = I[i + q] * k; P[3 * q] = V[d] * e + N / 2; P[3 * q + 1] = V[d + 1] * e; P[3 * q + 2] = V[d + 2] * e + N / 2; }
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[6] - P[0], vy = P[7] - P[1], vz = P[8] - P[2];
    const n = Math.min(2 * N, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz))))), S = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / (n * (n + 1));
    for (let a = 0; a < n; a++) for (let b = 0; b < n - a; b++) { const p = (a + 1 / 3) / n, q = (b + 1 / 3) / n; f(P[0] + ux * p + vx * q, P[1] + uy * p + vy * q, P[2] + uz * p + vz * q, S, i); }
  }
}
const O_BONG = 40, kep = (v, N) => (v < 0 ? 0 : v >= N ? N - 1 : v | 0);
/** Bóng của các tam giác trên ba mặt phẳng, mỗi mặt 40 × 40 ô: để biết rút gọn có làm mất hình dáng không. */
function bong(L, I, D) {
  const N = O_BONG, B = new Uint8Array(3 * N * N);
  raiDiem(L, I, N / D, N, (x, y, z) => { const a = kep(x, N), b = kep(y, N), c = kep(z, N); B[b * N + a] = B[N * N + b * N + c] = B[2 * N * N + c * N + a] = 1; });
  return B;
}
/**
 * Rút mạnh thì đỉnh còn lại mang màu của một chỗ bé xíu rồi loang ra cả tam giác to. Tô lại: mỗi tam giác một màu, trung bình màu của lưới gốc `goc` quanh chỗ đó.
 */
function toLai({ L, I, lech }, goc, D) {
  const { V, k } = L, bang = [48, 12].map(N => { const M = new Float64Array(N ** 3 * 4); raiDiem(goc, goc.I, N / D, N, (x, y, z, w, i) => { const o = 4 * (kep(x, N) + N * (kep(y, N) + N * kep(z, N))); w += 1e-9; M[o + 3] += w; for (let q = 0; q < 3; q++) M[o + q] += w * (goc.V[goc.I[i] * goc.k + 4 + q] + goc.V[goc.I[i + 1] * goc.k + 4 + q] + goc.V[goc.I[i + 2] * goc.k + 4 + q]) / 3; }); return [N, M]; });
  const W = new Float32Array(I.length * 7), J = Uint32Array.from(I, (_, i) => i), C = new Float64Array(I.length / 3 * 4);
  for (const [N, M] of bang) { // chỗ không có hình gốc trong ô nhỏ thì hỏi ô to
    const T = new Float64Array(C.length);
    raiDiem(L, I, N / D, N, (x, y, z, w, i) => { const o = 4 * (kep(x, N) + N * (kep(y, N) + N * kep(z, N))), t = i / 3 * 4; if (M[o + 3] > 0) { for (let q = 0; q < 3; q++) T[t + q] += M[o + q] / M[o + 3]; T[t + 3]++; } });
    for (let t = 0; t < C.length; t += 4) if (!C[t + 3] && T[t + 3]) for (let q = 0; q < 4; q++) C[t + q] = T[t + q];
  }
  for (let i = 0; i < I.length; i++) { const d = I[i] * k, t = Math.floor(i / 3) * 4; for (let q = 0; q < 3; q++) { W[i * 7 + q] = V[d + q]; W[i * 7 + 4 + q] = C[t + 3] ? C[t + q] / C[t + 3] : V[I[Math.floor(i / 3) * 3] * k + 4 + q]; } }
  const h = hanDinh({ V: W, k: 7, n: I.length, I: J });
  return { L: { ...L, ...h, oN: -1, oU: -1 }, I: h.I, lech };
}
const dienTich = ({ V, k }, I) => { let s = 0; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * k, I[i + 1] * k, I[i + 2] * k], x1 = V[b] - V[a], y1 = V[b + 1] - V[a + 1], z1 = V[b + 2] - V[a + 2], x2 = V[c] - V[a], y2 = V[c + 1] - V[a + 1], z2 = V[c + 2] - V[a + 2]; s += Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) / 2; } return s; };
/** Hai bóng giống nhau tới đâu, 0–1: phần chung trên phần gộp. */
const giongBong = (a, b) => { let chung = 0, gop = 0; for (let i = 0; i < a.length; i++) { chung += a[i] & b[i]; gop += a[i] | b[i]; } return gop ? chung / gop : 1; };
/** Gom đỉnh theo ô lưới: dùng khi vật dày đặc mảnh rời, không rút theo cạnh được. Chỉ cho lưới màu, vì toạ độ ảnh không còn đúng. */
function gomO(L, dich, saiSo) { const [J, e] = MeshoptSimplifier.simplifySloppy(L.I, L.V, L.k, null, Math.min(L.I.length, dich * 3), saiSo); return { L, I: J, lech: e * MeshoptSimplifier.getScale(L.V, L.k) }; }
/**
 * Lá cây, lan can, hàng trăm vật nhỏ: rút theo sai số thì mảnh nào cũng "nhỏ hơn sai số" nên biến mất hết. Bù lại bằng cách giữ một phần các mảnh đã mất, chọn rải đều,
 * phóng to quanh tâm từng mảnh để tổng diện tích như cũ.
 */
function buManh(L, r, dich) {
  const { V, k, n, I } = L, chung = MeshoptSimplifier.generatePositionRemap(V, k), cha = Uint32Array.from(chung), M = new Map(), con = new Set();
  const tim = i => { while (cha[i] !== i) i = cha[i] = cha[cha[i]]; return i; }, bam = i => Math.imul(i ^ (i >>> 15), 0x2c1b3c6d) >>> 0;
  for (let i = 0; i < I.length; i += 3) { const a = tim(I[i]); cha[tim(I[i + 1])] = a; cha[tim(I[i + 2])] = a; } // chung cạnh hoặc chung chỗ là một mảnh
  for (const i of r.I) con.add(tim(i));
  let S = 0, so = r.I.length / 3, Sc = 0;
  for (let i = 0; i < I.length; i += 3) {
    const g = tim(I[i]); if (con.has(g)) continue;
    let m = M.get(g); if (!m) M.set(g, m = { tg: [], S: 0, t: [0, 0, 0] });
    const [a, b, c] = [I[i] * k, I[i + 1] * k, I[i + 2] * k], u = [0, 1, 2].map(q => V[b + q] - V[a + q]), w = [0, 1, 2].map(q => V[c + q] - V[a + q]), s = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) + 1e-12;
    m.tg.push(i); m.S += s; S += s; for (let q = 0; q < 3; q++) m.t[q] += s * (V[a + q] + V[b + q] + V[c + q]) / 3;
  }
  const chon = [];
  for (const [, m] of [...M].sort((a, b) => bam(a[0]) - bam(b[0]))) if (so + m.tg.length <= dich) { so += m.tg.length; Sc += m.S; chon.push(m); }
  if (!chon.length) return r;
  const s = Math.min(6, Math.sqrt(S / Sc)), W = V.slice(), xong = new Uint8Array(n), J = new Uint32Array(so * 3); let j = r.I.length;
  J.set(r.I);
  for (const m of chon) for (const i of m.tg) for (let q = 0; q < 3; q++) { const d = I[i + q]; J[j++] = d; if (!xong[d]) { xong[d] = 1; for (let h = 0; h < 3; h++) { const t = m.t[h] / m.S; W[d * k + h] = t + (V[d * k + h] - t) * s; } } }
  return { L: { ...L, V: W }, I: J, lech: r.lech };
}

// ---------------- ảnh ----------------
/** Cạnh ảnh của mỗi mức: không quá `[canh, tong]` = [cạnh dài nhất, tổng số điểm của mọi ảnh]; ảnh nhỏ giữ nguyên, ảnh to chịu phần cắt. */
function coAnh(ds, [canh, tong]) {
  const co = ds.map(a => { const t = Math.min(1, canh / Math.max(a.w, a.h)); return a.w * a.h * t * t; }), thuTu = co.map((_, i) => i).sort((a, b) => co[a] - co[b]);
  let con = tong;
  thuTu.forEach((i, j) => { co[i] = Math.min(co[i], con / (thuTu.length - j)); con -= co[i]; });
  return ds.map((a, i) => { const t = Math.min(1, Math.sqrt(co[i] / (a.w * a.h))); return [Math.max(1, Math.round(a.w * t)), Math.max(1, Math.round(a.h * t))]; });
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** Màu của ảnh thu còn 64 × 64 điểm, tuyến tính, đã nhân độ đặc: đủ để lấy màu trung bình của một tam giác. */
async function anhNho({ buf }) {
  const b = await sharp(buf).resize(64, 64, { fit: 'fill' }).ensureAlpha().toColourspace('srgb').raw().toBuffer(), px = new Float32Array(64 * 64 * 4), tb = [0, 0, 0, 0];
  for (let i = 0; i < px.length; i += 4) { const a = b[i + 3] / 255; for (let q = 0; q < 3; q++) tb[q] += px[i + q] = LIN[b[i + q]] * a; tb[3] += px[i + 3] = a; }
  return { px, tb };
}
const MAU7 = [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7], [0.45, 0.45, 0.1], [0.45, 0.1, 0.45], [0.1, 0.45, 0.45]];
/** Lưới chỉ còn vị trí và màu: màu của ảnh chuyển vào đỉnh (trung bình các tam giác quanh đỉnh, tính theo diện tích). */
async function luoiMau(L, anh) {
  const { V, k, n, I, oU, nhom } = L, theoAnh = new Map(), M = new Float64Array(n * 4);
  for (const { anh: i } of nhom) if (i != null && oU > 0 && !theoAnh.has(i)) theoAnh.set(i, await anhNho(anh[i])); // lần lượt, mỗi ảnh một lần
  const nho = nhom.map(v => theoAnh.get(v.anh) ?? null);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * k, b = I[i + 1] * k, c = I[i + 2] * k, g = nho[V[a + 3]], x1 = V[b] - V[a], y1 = V[b + 1] - V[a + 1], z1 = V[b + 2] - V[a + 2], x2 = V[c] - V[a], y2 = V[c + 1] - V[a + 1], z2 = V[c + 2] - V[a + 2];
    if (!g) continue;
    const S = Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) + 1e-12, u = [V[a + oU], V[b + oU], V[c + oU]], v = [V[a + oU + 1], V[b + oU + 1], V[c + oU + 1]], m = [0, 0, 0, 0];
    if (Math.max(...u) - Math.min(...u) > 0.9 || Math.max(...v) - Math.min(...v) > 0.9) for (let q = 0; q < 4; q++) m[q] = g.tb[q]; // ảnh lặp trên mặt: màu trung bình của cả ảnh
    else for (const [p, q, r] of MAU7) { const x = u[0] * p + u[1] * q + u[2] * r, y = v[0] * p + v[1] * q + v[2] * r, d = 4 * (Math.min(63, Math.floor((y - Math.floor(y)) * 64)) * 64 + Math.min(63, Math.floor((x - Math.floor(x)) * 64))); for (let h = 0; h < 4; h++) m[h] += g.px[d + h]; }
    if (!(m[3] > 1e-6)) continue;
    for (const d of [I[i] * 4, I[i + 1] * 4, I[i + 2] * 4]) { for (let q = 0; q < 3; q++) M[d + q] += S * m[q] / m[3]; M[d + 3] += S; }
  }
  const W = new Float32Array(n * 7), bac = v => Math.min(1, Math.round(Math.sqrt(Math.max(0, v)) * 24) / 24) ** 2; // 25 bậc mỗi màu: đỉnh cùng chỗ, gần cùng màu thì gộp được
  for (let i = 0; i < n; i++) { const a = i * k, b = i * 7, m = i * 4, w = M[m + 3]; W[b] = V[a]; W[b + 1] = V[a + 1]; W[b + 2] = V[a + 2]; for (let q = 0; q < 3; q++) W[b + 4 + q] = bac(V[a + 4 + q] * (w > 0 ? M[m + q] / w : 1)); }
  return { ...hanDinh({ V: W, k: 7, n, I }), oN: -1, oU: -1, nhom: [{ ten: 'xa', alpha: 'OPAQUE', anh: null, haiMat: nhom.some(v => v.haiMat || v.alpha !== 'OPAQUE'), nham: 0.85, phat: [0, 0, 0], mau: [1, 1, 1, 1] }] };
}

// ---------------- ghi GLB ----------------
let ioChung = null;
const moIO = () => ioChung ??= MeshoptEncoder.ready.then(() => new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression, EXTTextureWebP]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }));
/** Lưới (với danh sách tam giác `I`) → GLB: mỗi nhóm một lần vẽ. `px`: cỡ ảnh của mức | null: không ảnh. */
async function ghiGlb(L, I, anh, px, D) {
  const { V, k, n, oN, oU, nhom } = L, doc = new Document(), dem = doc.createBuffer(), mesh = doc.createMesh('mo-hinh'), mang = (a, kieu) => doc.createAccessor().setArray(a).setType(kieu).setBuffer(dem);
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  doc.getRoot().setDefaultScene(doc.createScene().addChild(doc.createNode('mo-hinh').setMesh(mesh)));
  const theo = nhom.map(() => []), dung = new Map();
  for (let i = 0; i < I.length; i += 3) theo[V[I[i] * k + 3]].push(i);
  const dungAnh = px ? [...new Set(nhom.flatMap((v, g) => (theo[g].length && v.anh != null && oU > 0 ? [v.anh] : [])))] : [], co = px && coAnh(dungAnh.map(i => anh[i]), px), moi = new Int32Array(n).fill(-1);
  if (dungAnh.length) doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const [j, i] of dungAnh.entries()) { // lần lượt: ảnh 8.192 điểm mở ra chiếm 200 MB
    const duc = nhom.every(v => v.anh !== i || v.alpha === 'OPAQUE'), s = sharp(anh[i].buf).resize(...co[j], { fit: 'fill' }).toColourspace('srgb');
    dung.set(i, doc.createTexture(anh[i].ten).setMimeType('image/webp').setImage(new Uint8Array(await (duc ? s.removeAlpha() : s).webp({ quality: 80, alphaQuality: 80, effort: 4 }).toBuffer())));
  }
  for (const [g, ds] of theo.entries()) {
    if (!ds.length) continue;
    const v = nhom[g], giu = [], J = new Uint32Array(ds.length * 3);
    ds.forEach((i, t) => { for (let q = 0; q < 3; q++) { const d = I[i + q]; if (moi[d] < 0) { moi[d] = giu.length; giu.push(d); } J[3 * t + q] = moi[d]; } });
    const lay = (o, so) => { const a = new Float32Array(giu.length * so); for (let i = 0; i < giu.length; i++) for (let q = 0; q < so; q++) a[i * so + q] = V[giu[i] * k + o + q]; return a; }, C = lay(4, 3), T = dung.get(v.anh);
    let motMau = true; for (let i = 3; motMau && i < C.length; i++) motMau = C[i] === C[i % 3];
    // tên cố định: trang công khai thay vật liệu theo tên ('nuoc', 'cay', 'kinh'…), tên trong tệp của người dùng mà trùng thì mô hình bị đổi hình thức
    const m = doc.createMaterial('mo-hinh').setBaseColorFactor([...(motMau ? C.subarray(0, 3) : [1, 1, 1]), v.alpha === 'BLEND' ? v.mau[3] : 1]).setMetallicFactor(0).setRoughnessFactor(v.nham).setEmissiveFactor(v.phat.map(x => Math.min(1, x))).setDoubleSided(v.haiMat).setAlphaMode(v.alpha);
    if (v.alpha === 'MASK') m.setAlphaCutoff(v.nguong);
    const p = doc.createPrimitive().setMaterial(m).setIndices(mang(giu.length < 65535 ? Uint16Array.from(J) : J, 'SCALAR')).setAttribute('POSITION', mang(lay(0, 3), 'VEC3'));
    if (oN > 0) p.setAttribute('NORMAL', mang(lay(oN, 3), 'VEC3'));
    if (!motMau) p.setAttribute('COLOR_0', mang(C.map(x => Math.min(1, x)), 'VEC3'));
    if (T) { p.setAttribute('TEXCOORD_0', mang(lay(oU, 2), 'VEC2')); m.setBaseColorTexture(T); m.getBaseColorTextureInfo().setWrapS(v.lap[0]).setWrapT(v.lap[1]).setMagFilter(9729).setMinFilter(9987); }
    mesh.addPrimitive(p);
    for (const d of giu) moi[d] = -1;
  }
  // bước lượng tử của vị trí: cạnh dài nhất / 2^bit, giữ dưới 5 mm
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: D > 80 ? 16 : 14, quantizeColor: 16, quantizeTexcoord: 14, quantizationVolume: 'mesh' }));
  return Buffer.from(await (await moIO()).writeBinary(doc));
}

/**
 * Dựng các mức. `hinh`: xem docMoHinh (server/quan-tri/doc-mo-hinh.mjs), dùng xong thì rỗng; `tiLe`, `lat`: đơn vị và trục đứng của tệp, đổi hẳn ở đây.
 * → { hop: [x0, y0, z0, x1, y1, z1] m, tamGiac, muc: [{ buf, saiSo (m, 0 ở mức gần nhất), tamGiac }] xa → gần }
 */
export async function dungMuc(hinh, { tiLe = 1, lat = 0, log = () => {} } = {}) {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const L = gopLuoi(hinh, { tiLe, lat }), T = L.I.length / 3, D = Math.max(L.hop[3] - L.hop[0], L.hop[4], L.hop[5] - L.hop[2]), diem = L.oU < 0 ? 0 : [...new Set(L.nhom.flatMap(v => (v.anh == null ? [] : [v.anh])))].reduce((s, i) => s + hinh.anh[i].w * hinh.anh[i].h, 0), muc = [], { anh } = hinh;
  if (!T) throw new Error('mô hình chỉ có các mặt dẹt, không có gì để vẽ');
  let gan = L.I;
  if (T > GAN) { gan = rutGon(L, GAN, 0.002).I; if (gan.length > GAN * 3.6) gan = rutGon(L, GAN, 0.01, ['Permissive']).I; log(`rút từ ${T.toLocaleString('vi-VN')} xuống ${(gan.length / 3).toLocaleString('vi-VN')} tam giác`); }
  const nG = { ...L, I: gan }, tg = gan.length / 3, B = tg > XA ? bong(nG, gan, D) : null, giong = r => giongBong(B, bong(r.L, r.I, D));
  let mau = null; // lưới màu: chỉ còn vị trí và màu
  if (tg > XA || diem > 65536) {
    mau = await luoiMau(nG, anh);
    let r = { L: mau, I: mau.I, lech: 0 };
    if (mau.I.length / 3 > XA) {
      let nhat = -Infinity, dau;
      for (const thu of [() => dau = rutGon(mau, XA, 1 / 45), () => toLai(rutGon(mau, XA, 0.05, ['Permissive']), mau, D), () => buManh(mau, dau, XA), () => toLai(gomO(mau, XA, 0.05), mau, D), () => toLai(gomO(mau, XA, 0.12), mau, D)]) {
        const q = thu(), g = giong(q), so = q.I.length / 3, diemSo = Math.min(g, 0.75) - Math.max(0, so / XA - 1.2) * 0.1; // giữ dáng trước, rồi mới tới nhẹ
        if (diemSo > nhat) { nhat = diemSo; r = q; }
        if (g >= 0.75 && so <= XA * 1.2) break;
      }
    }
    if (r.I.length) muc.push({ buf: await ghiGlb(r.L, r.I, anh, null, D), saiSo: Math.max(D / 45, r.lech), tamGiac: r.I.length / 3 });
  }
  if (tg > 3e4 || diem > 393216) {
    let r = tg > 3000 ? rutGon(nG, Math.min(VUA, tg / 2), tg > 2e5 ? 1 / 280 : 1 / 600) : { L: nG, I: gan, lech: 0 };
    const S = dienTich(nG, gan), giu = x => giong(x) >= 0.8 && dienTich(x.L, x.I) > 0.4 * S;
    if (tg > 6e4 && (r.I.length > 1.8e5 || !giu(r))) { // còn nặng hoặc mất dáng
      let q; for (const thu of [() => q = rutGon(nG, VUA, 0.012), () => buManh(nG, q, 1.5 * VUA), () => toLai(rutGon(mau, VUA, 0.012, ['Permissive']), mau, D), () => toLai(gomO(mau, 1.5 * VUA, 0.012), mau, D)]) { const x = thu(); if (x.I.length <= 1.8e5 && giu(x)) { r = x; break; } }
    }
    if (r.I.length < 0.7 * gan.length || diem > 393216) muc.push({ buf: await ghiGlb(r.L, r.I, anh, PX_VUA, D), saiSo: Math.min(Math.max(D / 280, r.lech), 0.8 * (muc[0]?.saiSo ?? Infinity)), tamGiac: r.I.length / 3 });
  }
  muc.push({ buf: await ghiGlb(nG, gan, anh, PX_GAN, D), saiSo: 0, tamGiac: tg });
  log(`${muc.length} mức chi tiết: ${muc.map(m => `${m.tamGiac.toLocaleString('vi-VN')} tam giác, ${Math.round(m.buf.length / 1024).toLocaleString('vi-VN')} KB`).join(' · ')}`);
  return { hop: L.hop, tamGiac: T, muc };
}
