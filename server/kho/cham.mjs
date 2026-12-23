// Chấm các phương án ở ba tầm nhìn rồi chọn (spec 2026-12-23 mục 5.2). Chấm trên chính cây tile sẽ công bố (dung.mjs cayTile), dung lượng thì ước lượng từ vài
// ô dựng thử, nên một triệu đối tượng cũng chỉ mất vài giây.
import { PHUONG_AN } from './phuong-an.mjs';
import { rai } from './phu.mjs';

const TAN = Math.tan(17 * Math.PI / 180), CAO = 1080, TY_LE = 16 / 9; // camera của trang: 34°, màn 1920 × 1080
const PHU_THAY = 0.15;   // điểm màn hình phủ từ mức này thì coi là thấy
const DU_THAY = 0.9;     // phương án phải thấy ít nhất 90 % so với phương án thấy rõ nhất, ở mọi tầm nhìn
const GAN_BANG = 1.15;   // chênh không quá 15 % thì coi là nhanh ngang nhau
const PX_DIEM = 5;       // vật dạng điểm đứng lẻ (camera, trạm) nhỏ hơn chừng này điểm màn hình thì có vẽ ra cũng khó nhận thấy
const TRONG_SO = { xa: 0.5, vua: 0.25, gan: 0.25 };
export const TEN_TAM = Object.freeze({ xa: 'toàn khu', vua: 'vừa', gan: 'gần' });

/** Ước tính thời gian hiện (s): trễ 30 ms, 50 Mbps, 6 yêu cầu một lượt. Chỉ dùng để xếp hạng. */
export const giay = (yeuCau, kb) => 0.03 * (1 + Math.ceil(yeuCau / 6)) + kb * 8 / 50000 + 0.003 * yeuCau;

/** Ba góc nhìn: cả khu `khu` [x0, y0, x1, y1]; vừa và gần nhìn vào chỗ đông đối tượng nhất. */
export function baTam(khu, dong) {
  const d = Math.max(1.25 * (khu[2] - khu[0]) / (2 * TAN * TY_LE), 0.9 * (khu[3] - khu[1]) * Math.sin(58 * Math.PI / 180) / (2 * TAN), 400);
  const v = (x, y, xa, goc) => {
    const p = goc * Math.PI / 180, W = xa * TAN * TY_LE, H = xa * TAN / Math.sin(p);
    return { d: xa, px: 2 * xa * TAN / CAO, khung: [x - W, y - H, x + W, y + H], mat: [x, y - xa * Math.cos(p), xa * Math.sin(p)] };
  };
  return { xa: v((khu[0] + khu[2]) / 2, (khu[1] + khu[3]) / 2, d, 58), vua: v(...dong, d / 5, 52), gan: v(...dong, Math.min(1400, Math.max(300, d / 25)), 50) };
}
/** Trọng tâm ô 250 m có nhiều đối tượng nhất. */
export function choDong(cacCot) {
  const o = new Map();
  for (const c of cacCot) for (let i = 0; i < c.n; i++) { const k = `${Math.floor(c.x[i] / 250)},${Math.floor(c.y[i] / 250)}`, e = o.get(k); if (e) { e[0]++; e[1] += c.x[i]; e[2] += c.y[i]; } else o.set(k, [1, c.x[i], c.y[i]]); }
  let tot = [0, 0, 0];
  for (const e of o.values()) if (e[0] > tot[0]) tot = e;
  return tot[0] ? [tot[1] / tot[0], tot[2] / tot[0]] : [0, 0];
}

const giao = (h, k) => h[0] <= k[2] && h[2] >= k[0] && h[1] <= k[3] && h[3] >= k[1];
/** Các tile được vẽ khi nhìn bằng `v`, theo đúng luật của 3D Tiles. Cây phải ở hệ phẳng (hộp là `box`). */
function duocVe(goc, v) {
  const ra = [];
  (function di(t) {
    const b = t.boundingVolume.box, h = [b[0] - b[3], b[1] - b[7], b[0] + b[3], b[1] + b[7]], cao = b[2] + b[11], thap = b[2] - b[11];
    if (!giao(h, v.khung)) return;
    const xa = Math.hypot(Math.max(h[0] - v.mat[0], 0, v.mat[0] - h[2]), Math.max(h[1] - v.mat[1], 0, v.mat[1] - h[3]), Math.max(thap - v.mat[2], 0, v.mat[2] - cao));
    const sau = !!t.children?.length && t.geometricError * CAO / (2 * TAN * Math.max(xa, 1e-3)) > 1;
    if (t.content && (t.refine === 'ADD' || !sau)) ra.push(t.content.uri);
    if (sau) t.children.forEach(di);
  })(goc);
  return ra;
}

/**
 * Các mẩu diện tích (ô lưới màn hình, m²) của từng đối tượng trong khung nhìn; dùng chung cho mọi phương án. Đối tượng thứ v: phần `p[v]`, chỉ số `i[v]`, các
 * mẩu từ `tu[v]` tới `tu[v + 1]`. Mảng số chứ không phải mảng object: nhìn cả thành phố là một triệu đối tượng.
 */
function mauTrongKhung(cacCot, v, tamGiac) {
  const [x0, y0, x1, y1] = v.khung, rong = Math.ceil((x1 - x0) / v.px) + 1, tongVat = cacCot.reduce((s, c) => s + c.n, 0);
  const p = new Uint8Array(tongVat), i = new Int32Array(tongVat), tu = new Int32Array(tongVat + 1), hop = new Float32Array(18);
  let o = new Int32Array(1 << 16), dt = new Float32Array(1 << 16), n = 0, so = 0;
  cacCot.forEach((c, q) => {
    for (let k = 0; k < c.n; k++) {
      if (c.x1[k] < x0 || c.x0[k] > x1 || c.y1[k] < y0 || c.y0[k] > y1) continue;
      let t = tamGiac?.(q, k);
      if (!t) { const [a, b, d, e] = [c.x0[k], -c.y0[k], c.x1[k], -c.y1[k]]; hop.set([a, 0, b, d, 0, b, d, 0, e, a, 0, b, d, 0, e, a, 0, e]); t = hop; } // nhiều đối tượng: coi như hộp bao nhìn từ trên
      const dau = n;
      rai(t, v.px, (x, y, m2) => {
        if (x < x0 || x > x1 || y < y0 || y > y1) return;
        if (n === o.length) { const a = new Int32Array(n * 2), b = new Float32Array(n * 2); a.set(o); b.set(dt); o = a; dt = b; }
        o[n] = Math.floor((y - y0) / v.px) * rong + Math.floor((x - x0) / v.px); dt[n++] = m2;
      }, 64);
      if (n > dau) { p[so] = q; i[so] = k; tu[so++] = dau; }
    }
  });
  tu[so] = n;
  return { so, p, i, tu, o, dt, soO: rong * (Math.ceil((y1 - y0) / v.px) + 1) };
}

/** Phần đối tượng nhìn thấy được, tính theo cỡ (0–1). `daTai(phần, chỉ số)`: hình thật đã tải; `net`: đang vẽ đường tim; `anh`: đang có ảnh đủ nét. */
function doThay({ so, p, i, tu, o, dt, soO }, cacCot, px, { daTai, net, anh }) {
  const phu = new Float32Array(soO), m2 = px * px;
  for (let v = 0; v < so; v++) if (anh || daTai(p[v], i[v])) for (let k = tu[v]; k < tu[v + 1]; k++) phu[o[k]] += dt[k] / m2;
  let tong = 0, thay = 0;
  for (let v = 0; v < so; v++) {
    const c = cacCot[p[v]], co = c.co[i[v]];
    tong += co;
    if (net && c.net[i[v]]) { thay += co; continue; }
    if (!anh && !daTai(p[v], i[v])) continue;
    let S = 0, s = 0;
    for (let k = tu[v]; k < tu[v + 1]; k++) { S += dt[k]; if (phu[o[k]] >= PHU_THAY) s += dt[k]; }
    if (S) thay += co * s / S * (c.net[i[v]] === 2 ? Math.min(1, Math.sqrt(S) / px / PX_DIEM) : 1);
  }
  return tong ? thay / tong : 1;
}

/**
 * `phan`: [{ cot: Kho.docCot() }]; `khu`: hộp cả khu; `cay(maPhuongAn)` → [{ goc: cây tile phẳng, gan, kb: Map uri → KB, anh: Map uri → cỡ điểm ảnh (m), net: Set uri }]
 * theo từng phần; `tamGiac(p, i)`: hình thật của đối tượng (bỏ trống khi quá nhiều). `chiXet`: các mã phương án.
 * → { bang: [{ ma, tam: { xa, vua, gan: { yeuCau, kb, thay } }, giay, dat }], chon, lyDo }
 */
export function cham({ phan, khu, cay, tamGiac, chiXet }) {
  const cacCot = phan.map(p => p.cot), tam = baTam(khu, choDong(cacCot)), mau = Object.fromEntries(Object.entries(tam).map(([k, v]) => [k, mauTrongKhung(cacCot, v, tamGiac)]));
  const bang = chiXet.map(ma => {
    const cacCay = cay(ma), dong = { ma, tam: {} };
    for (const [k, v] of Object.entries(tam)) {
      let yeuCau = 0, kb = 0, net = false, anh = false;
      const nutVe = cacCay.map(c => {
        if (!c) return new Set();
        const uri = duocVe(c.goc, v), nut = new Set();
        yeuCau += 1; kb += c.kbMucLuc;
        for (const u of uri) {
          yeuCau++; kb += c.kb.get(u);
          if (c.net.has(u)) net = true; else if (c.anh.has(u)) { if (c.anh.get(u) <= 2 * v.px) anh = true; } else nut.add(c.nut.get(u));
        }
        return nut;
      });
      dong.tam[k] = { yeuCau, kb: Math.round(kb), thay: Math.round(100 * doThay(mau[k], cacCot, v.px, { daTai: (p, i) => nutVe[p].has(cacCay[p].gan[i]), net, anh })) };
    }
    dong.giay = Math.round(1000 * Object.entries(TRONG_SO).reduce((s, [k, w]) => s + w * giay(dong.tam[k].yeuCau, dong.tam[k].kb), 0)) / 1000;
    return dong;
  });
  return chon(bang);
}

const so = v => v.toLocaleString('vi-VN');
/** Luật chọn: bỏ phương án không đủ thấy, lấy nhanh nhất; nhanh ngang nhau thì giữ phương án `dangDung`, không thì lấy đơn giản nhất. */
export function chon(bang, dangDung = null) {
  const nhat = Object.fromEntries(Object.keys(TRONG_SO).map(k => [k, Math.max(...bang.map(b => b.tam[k].thay))]));
  for (const b of bang) b.dat = Object.keys(TRONG_SO).every(k => b.tam[k].thay >= DU_THAY * nhat[k]);
  const thuTu = ma => PHUONG_AN.findIndex(p => p.ma === ma), dat = bang.filter(b => b.dat);
  const tongThay = b => Object.values(b.tam).reduce((s, t) => s + t.thay, 0);
  if (!dat.length) { // mỗi phương án hụt ở một tầm: lấy cái thấy rõ nhất, để người duyệt xem lại
    const tot = [...bang].sort((a, b) => tongThay(b) - tongThay(a) || a.giay - b.giay)[0];
    return { bang, chon: tot.ma, canhBao: true, lyDo: 'Không phương án nào hiện đủ rõ ở cả ba tầm nhìn; tạm lấy phương án thấy rõ nhất.' };
  }
  const nhanh = Math.min(...dat.map(b => b.giay)), nhom = dat.filter(b => b.giay <= nhanh * GAN_BANG + 0.005).sort((a, b) => thuTu(a.ma) - thuTu(b.ma));
  const tot = nhom.find(b => b.ma === dangDung) ?? nhom[0];
  const ten = ma => PHUONG_AN[thuTu(ma)].ten, y = [`${ten(tot.ma)}: nhìn toàn khu tải ${so(tot.tam.xa.kb)} KB, thấy ${tot.tam.xa.thay} % lớp`];
  const truot = bang.filter(b => !b.dat && b.giay < tot.giay * 3).sort((a, b) => a.giay - b.giay)[0];
  if (truot) { const k = Object.keys(TRONG_SO).find(t => truot.tam[t].thay < DU_THAY * nhat[t]); y.push(`${ten(truot.ma)} bị loại vì ở tầm ${TEN_TAM[k]} chỉ thấy ${truot.tam[k].thay} %`); }
  const gan = nhom.find(b => b !== tot);
  if (gan) y.push(`${ten(gan.ma)} nhanh ngang nhau, ${tot.ma === dangDung ? 'giữ phương án đang dùng' : 'lấy cách đơn giản hơn'}`);
  return { bang, chon: tot.ma, canhBao: false, lyDo: `${y.join('. ')}.` };
}
