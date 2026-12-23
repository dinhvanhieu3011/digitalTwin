// Chấm các phương án cho một lớp trong kho: dựng thử vài ô để biết dung lượng thật trên mỗi đơn vị ước lượng, rồi chấm trên cây tile phẳng.
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import * as THREE from 'three';
import { saiSoXa } from '../tiles/muc-xa.mjs';
import { cham, chon } from './cham.mjs';
import { chia } from './chia.mjs';
import { cayTile, glbO } from './dung.mjs';
import { tamGiac } from './hinh.mjs';
import { hopVoi, layPhuongAn } from './phuong-an.mjs';
import { heToaDo } from './toa-do.mjs';
import { glbDuongTim, saiSoAnh, tangAnh, taoTam, xuatWebp } from './xa.mjs';

const nen = promisify(brotliCompress), kbNen = async b => (await nen(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })).length / 1024;
const HINH_THAT = 20000;    // nhiều đối tượng hơn thì chấm bằng hộp bao thay cho hình thật
const KB_NUT_MUC_LUC = 0.05; // mỗi nút của mục lục sau khi nén

/** Độ cao đặt ảnh nhìn từ trên: ngang mặt đất, hoặc ngang đỉnh vật nếu lớp nằm dưới đất. */
export function caoAnh(c) { const v = Array.from({ length: Math.min(c.n, 999) }, (_, i) => c.cao[Math.floor(i * c.n / Math.min(c.n, 999))]).sort((a, b) => a - b); return Math.min(v[v.length >> 1] ?? 0, 0.3); }
/** Các ảnh của khung vuông `k` { x, y, c }: [{ x, y, c, cha, saiSo, cuoi }], tầng trên trước; chỉ giữ ảnh có đối tượng. */
export function khungAnh(k, c, P) {
  const tang = tangAnh(k.c, { P }), ra = [];
  tang.forEach((canh, t) => {
    const m = Math.round(k.c / canh), co = new Set(), cot = v => Math.min(m - 1, Math.max(0, Math.floor(v / canh)));
    for (let i = 0; i < c.n; i++) for (let b = cot(c.y0[i] - k.y); b <= cot(c.y1[i] - k.y); b++) for (let a = cot(c.x0[i] - k.x); a <= cot(c.x1[i] - k.x); a++) co.add(b * m + a);
    for (const q of [...co].sort((a, b) => a - b)) {
      const x = k.x + (q % m) * canh, y = k.y + Math.floor(q / m) * canh;
      ra.push({ x, y, c: canh, tang: t, cuoi: t === tang.length - 1, saiSo: saiSoAnh(canh / P), cha: t ? ra.findIndex(a => a.tang === t - 1 && x >= a.x - 1 && y >= a.y - 1 && x < a.x + a.c - 1 && y < a.y + a.c - 1) : -1 });
    }
  });
  return ra;
}

/** → { bang, chon, canhBao, lyDo } như cham.mjs. `cot`: Kho.docCot() của từng phần; `dangDung`: phương án đang dùng (giữ lại nếu vẫn thuộc nhóm nhanh nhất). */
export async function chonPhuongAn({ kho, lop, duAn, cot, thamSo, dangDung = null }) {
  const he = heToaDo({ ...duAn, phang: true }), tong = cot.reduce((s, c) => s + c.n, 0), chung = new THREE.Color(lop.mau ?? '#c9ccd1').toArray();
  const chiXet = hopVoi({ coDuongTim: cot.some(c => c.net.some(Boolean)) }).map(p => p.ma);
  const theoId = id => kho.cau('SELECT * FROM dt WHERE id=?').get(id);
  const hinh = tong <= HINH_THAT ? cot.map(c => Array.from(c.id, id => { const d = theoId(id); return { tg: tamGiac(d), mau: d.mau ? JSON.parse(d.mau) : chung }; })) : null;

  // dung lượng thật của vài ô, từ nặng tới nhẹ → KB cho mỗi byte ước lượng
  const nhoChia = new Map(), chiaCua = (cach, p) => { const k = `${cach}|${p}`; if (!nhoChia.has(k)) nhoChia.set(k, chia(cach, cot[p], thamSo)); return nhoChia.get(k); };
  const p0 = cot.reduce((a, c, i) => (c.n > cot[a].n ? i : a), 0), mauO = chiaCua('luoi', p0), nang = new Float64Array(mauO.nut.length);
  for (let i = 0; i < cot[p0].n; i++) nang[mauO.gan[i]] += cot[p0].nang[i];
  const xep = [...nang.keys()].filter(i => nang[i]).sort((a, b) => nang[b] - nang[a]);
  let kbThat = 0, kbUoc = 0;
  for (const o of new Set([0, 0.25, 0.5, 0.75].map(q => xep[Math.floor(q * xep.length)]))) {
    const ds = []; for (let i = 0; i < cot[p0].n; i++) if (mauO.gan[i] === o) { const d = theoId(cot[p0].id[i]); ds.push({ ...d, mau: d.mau && JSON.parse(d.mau), hang: d.hang && JSON.parse(d.hang), tt: d.tt && JSON.parse(d.tt) }); }
    kbThat += await kbNen((await glbO(ds, lop, lop.phan[p0].vatLieu, he)).buf); kbUoc += nang[o];
  }
  const tyLe = kbThat / kbUoc;

  const net = await Promise.all(cot.map(async (c, p) => { if (!chiXet.includes('luoi+net') || !c.n) return null; const b = await glbDuongTim(cacTruc(kho, p), lop.phan[p].mau ?? lop.mau, { boNganM: thamSo.boNganM }); return b && kbNen(b); }));
  const anh = [];
  for (const [p, c] of cot.entries()) {
    if (!c.n) { anh.push(null); continue; }
    const { x, y, c: canh } = chiaCua('luoi', p).nut[0], tam = taoTam({ x, y, c: canh, P: thamSo.anhPx }), hop = new Float32Array(18);
    for (let i = 0; i < c.n; i++) if (hinh) tam.ve(hinh[p][i].tg, hinh[p][i].mau); else { const [a, b, d, e] = [c.x0[i], -c.y0[i], c.x1[i], -c.y1[i]]; hop.set([a, 0, b, d, 0, b, d, 0, e, a, 0, b, d, 0, e, a, 0, e]); tam.ve(hop, chung); }
    anh.push((await xuatWebp(tam)).length / 1024);
  }

  /** Cây tile ước lượng của phương án `ma`, từng phần. */
  const cay = ma => cot.map((c, p) => {
    if (!c.n) return null;
    const pa = layPhuongAn(ma), { nut, gan } = chiaCua(pa.chia, p), uoc = nut.map((n, i) => ({ ...n, ten: n.so ? `o${i}` : null, hop: null })), kb = new Map(), so = new Map(), px = new Map(), laNet = new Set(), w = new Float64Array(nut.length);
    for (let i = 0; i < c.n; i++) {
      const n = uoc[gan[i]], h = n.hop ??= [Infinity, Infinity, -Infinity, -Infinity, 0, 0];
      if (c.x0[i] < h[0]) h[0] = c.x0[i]; if (c.y0[i] < h[1]) h[1] = c.y0[i]; if (c.x1[i] > h[2]) h[2] = c.x1[i]; if (c.y1[i] > h[3]) h[3] = c.y1[i]; if (c.cao[i] > h[5]) h[5] = c.cao[i];
      w[gan[i]] += c.nang[i];
    }
    uoc.forEach((n, i) => { if (n.ten) { kb.set(`../../o/o${i}`, w[i] * tyLe); so.set(`../../o/o${i}`, i); } });
    let xa = null;
    if (pa.xa === 'net' && net[p]) { xa = { net: { ten: 'net', hop: uoc.reduce((s, n) => (!n.hop ? s : [Math.min(s[0], n.hop[0]), Math.min(s[1], n.hop[1]), Math.max(s[2], n.hop[2]), Math.max(s[3], n.hop[3]), 0, 1]), [Infinity, Infinity, -Infinity, -Infinity, 0, 1]), saiSo: saiSoXa(thamSo.doiNetM) } }; kb.set('../../o/net', net[p]); laNet.add('../../o/net'); }
    if (pa.xa === 'anh') {
      const A = khungAnh(nut[0], c, thamSo.anhPx); // gốc của lưới và của vật to trước là cùng một khung vuông
      xa = { anh: A.map((a, i) => ({ ...a, ten: `anh${i}`, cao: 0 })) };
      A.forEach((a, i) => { kb.set(`../../o/anh${i}`, anh[p]); px.set(`../../o/anh${i}`, a.c / thamSo.anhPx); });
    }
    return { goc: cayTile({ nut: uoc, xa, he, cach: pa.chia, pxTach: thamSo.pxTach }), gan, kb, nut: so, net: laNet, anh: px, kbMucLuc: 0.3 + uoc.length * KB_NUT_MUC_LUC };
  });
  const khu = duAn.khu ?? cot.reduce((s, c) => { for (let i = 0; i < c.n; i++) s = [Math.min(s[0], c.x0[i]), Math.min(s[1], c.y0[i]), Math.max(s[2], c.x1[i]), Math.max(s[3], c.y1[i])]; return s; }, [Infinity, Infinity, -Infinity, -Infinity]);
  const kq = cham({ phan: cot.map(c => ({ cot: c })), khu, cay, tamGiac: hinh && ((p, i) => hinh[p][i].tg), chiXet });
  return dangDung ? chon(kq.bang, dangDung) : kq;
}

/** Đường tim của mọi đối tượng trong phần. */
export function* cacTruc(kho, phan) { for (const r of kho.cau('SELECT truc FROM dt WHERE phan=? AND truc IS NOT NULL ORDER BY id').iterate(phan)) yield JSON.parse(r.truc); }
