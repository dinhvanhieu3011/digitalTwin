// Dựng ô (spec 2026-12-23 mục 6): đối tượng của một ô → GLB, ghi theo mã băm nội dung, rồi mục lục 3D Tiles. Ô nào cũng dựng độc lập từ kho nên
// sửa một đối tượng chỉ phải dựng lại ô chứa nó, và một triệu đối tượng không cần nạp hết vào bộ nhớ.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import * as THREE from 'three';
import { renameWithRetry } from '../store.mjs';
import { writeGlb } from '../tiles/gltf-out.mjs';
import { tamGiac } from './hinh.mjs';

const nenBr = promisify(brotliCompress);
const co = f => fs.stat(f).then(s => s.size, () => null);
async function ghiMot(f, data) { const tam = `${f}.${randomBytes(4).toString('hex')}.tmp`; await fs.writeFile(tam, data); await renameWithRetry(tam, f); }

/**
 * Ghi `buf` vào `<dir>/<2 ký tự>/<mã băm>.<duoi>` kèm bản nén sẵn; nội dung đã có thì không ghi lại. Tên theo nội dung nên tệp không bao giờ đổi, trình
 * duyệt giữ mãi được. → { ten, bytes, br } (br: số byte gửi đi khi trình duyệt nhận brotli)
 */
export async function ghiTheoBam(dir, buf, duoi) {
  const bam = createHash('sha256').update(buf).digest('hex').slice(0, 16), ten = `${bam.slice(0, 2)}/${bam}.${duoi}`, f = path.join(dir, ten);
  if (await co(f) !== buf.length) { await fs.mkdir(path.dirname(f), { recursive: true }); await ghiMot(f, buf); }
  let br = await co(`${f}.br`);
  if (br == null && buf.length >= 1024) {
    const n = await nenBr(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
    if (n.length < 0.96 * buf.length) { await ghiMot(`${f}.br`, n); br = n.length; } // ghi sau tệp gốc: máy chủ bỏ qua bản nén cũ hơn gốc
  }
  return { ten, bytes: buf.length, br: br ?? buf.length };
}

/** Ô rộng hơn mức này (m): toạ độ 16 bit theo hộp ô bị lệch quá 4 cm, nên ghi số thực. Chỉ gặp ở vài ô trên cùng của "vật to trước" cỡ thành phố. */
const RONG_16BIT = 2600;
const THIEU = { STRING: '', BOOLEAN: false, INT32: -1, FLOAT32: -1 };
/** Hàng của bảng thuộc tính trong ô: đủ mọi cột khai báo, đúng kiểu. Cột `khoa` luôn là khoá của đối tượng; `tu`: { cột trong ô: cột của thuộc tính } khi khác tên. */
export function hangCua(d, { cot, tu = {} }) {
  const n = d.hang ?? d.tt ?? {};
  return Object.fromEntries(Object.entries(cot).map(([k, kieu]) => {
    const v = k === 'khoa' ? d.khoa : n[tu[k] ?? k];
    if (v == null || v === '') return [k, THIEU[kieu]];
    return [k, kieu === 'STRING' ? String(v) : kieu === 'BOOLEAN' ? !!v : kieu === 'INT32' ? Math.round(v) : Number(v)];
  }));
}

/**
 * Các đối tượng → một GLB. `lop`: { bang: { ten, cot, tu? }, mau } ; `vatLieu`: { ten, haiMat, doNham, doDuc: 0–1 }. Hình toàn mặt phẳng nên không ghi pháp tuyến (nhẹ hơn
 * một nửa), trình xem tính lại theo từng mặt. → { buf, hop: [x0, y0, x1, y1, thấp, cao], so }
 */
export async function glbO(ds, { bang, mau }, vatLieu, he) {
  const manh = ds.map(d => tamGiac(d)), n = manh.reduce((s, m) => s + m.length, 0);
  const P = new Float32Array(n), C = new Float32Array(n), F = new Float32Array(n / 3), hop = [Infinity, Infinity, -Infinity, -Infinity, Infinity, -Infinity], chung = new THREE.Color(mau ?? '#c9ccd1');
  let o = 0;
  ds.forEach((d, i) => {
    const m = manh[i], [r, g, b] = d.mau ?? [chung.r, chung.g, chung.b];
    P.set(m, o);
    for (let k = 0; k < m.length; k += 3) {
      const x = m[k], h = m[k + 1], y = -m[k + 2];
      if (x < hop[0]) hop[0] = x; if (x > hop[2]) hop[2] = x; if (y < hop[1]) hop[1] = y; if (y > hop[3]) hop[3] = y; if (h < hop[4]) hop[4] = h; if (h > hop[5]) hop[5] = h;
      C[o + k] = r; C[o + k + 1] = g; C[o + k + 2] = b; F[(o + k) / 3] = i;
    }
    o += m.length;
  });
  const g = new THREE.BufferGeometry();
  he.doi(P, he.dat(...tamHop(hop))); // gốc của ô = tâm hộp nội dung, mục lục tính lại y hệt
  const rong = Math.max(hop[2] - hop[0], hop[3] - hop[1]) > RONG_16BIT;
  if (rong) for (let i = 0; i < P.length; i++) P[i] = Math.round(P[i] * 256) / 256; // bước 4 mm: phần lẻ bằng 0 nén tốt hơn hẳn
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('fIndex', new THREE.BufferAttribute(F, 1));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: vatLieu.doNham ?? 0.85, metalness: 0, side: vatLieu.haiMat ? THREE.DoubleSide : THREE.FrontSide, transparent: (vatLieu.doDuc ?? 1) < 1, opacity: vatLieu.doDuc ?? 1 });
  m.name = vatLieu.ten;
  const { buf } = await writeGlb([new THREE.Mesh(g, m)], { exactPosition: () => rong, features: { name: bang.ten, ids: 'fIndex', props: ds.map(d => hangCua(d, bang)), types: bang.cot } });
  return { buf, hop, so: ds.length };
}

const gop = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3]), Math.min(a[4], b[4]), Math.max(a[5], b[5])]);
/** Hộp bao của mọi ô có hình trong cây. */
export const hopCay = nut => nut.reduce((s, n) => gop(s, n.hop), null);
const tamHop = h => [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2];
const SAI_SO_GOC = 1e5;     // ô chỉ có con: luôn đi tiếp xuống
const NUT_MOI_TEP = 1500;   // mục lục nhiều nút hơn thì tách nhánh thành tệp riêng (khoảng 600 KB)

/**
 * Cây tile của một phần. `nut`: cây ô (chia.mjs) kèm { ten, hop } sau khi dựng. `xa`: null | { net: { ten, hop, saiSo } } | { anh: [{ ten, x, y, c, cao, cha, saiSo }] }
 * (ảnh tầng trên trước). `cach`: cách chia ô.
 *   lưới: mức nhìn xa nhường chỗ cho ô thật khi lại gần (REPLACE)
 *   vật to trước: ô con thêm vào ô cha (ADD), tách khi vật to nhất ở ô con cao hơn `pxTach` điểm ảnh; ảnh nằm dưới các vật đã hiện, tới gần thì tắt
 */
export function cayTile({ nut, xa, he, cach, pxTach = 6 }) {
  const con = nut.map(() => []), hop = nut.map(n => n.hop ?? null), coDuoi = nut.map(() => 0), tach = cach === 'to-truoc';
  for (let i = nut.length - 1; i > 0; i--) { // ô con luôn đứng sau ô cha
    const p = nut[i].cha;
    if (!hop[i]) continue;
    con[p].unshift(i);
    hop[p] = gop(hop[p], hop[i]);
    coDuoi[p] = Math.max(coDuoi[p], nut[i].co, coDuoi[i]);
  }
  if (!hop[0]) return null; // không còn đối tượng nào
  const noiDung = ten => (ten ? { content: { uri: `../../o/${ten}` } } : {});
  /** Tile phủ hộp `h`, hệ toạ độ đặt ở tâm hộp nội dung `hNoiDung`. → [ma trận, tile] */
  const tile = (h, Tcha, them, hNoiDung = h) => { const T = he.dat(...tamHop(hNoiDung)), m = he.tuongDoi(T, Tcha); return [T, { ...(m ? { transform: m } : {}), boundingVolume: he.vung(h), ...them }]; };
  const nhanh = (i, Tcha, tran) => {
    const saiSo = !con[i].length ? 0 : tach ? Math.min(tran, coDuoi[i] / pxTach) : tran;
    const [T, t] = tile(hop[i], Tcha, { geometricError: saiSo, refine: 'ADD', ...noiDung(nut[i].ten) }, nut[i].hop ?? hop[i]);
    if (con[i].length) t.children = con[i].map(j => nhanh(j, T, saiSo));
    return t;
  };
  // Dưới một mức nhìn xa (REPLACE) phải là ô có hình, không được là nút trung gian rỗng: nút rỗng nằm trong khung nhìn mà không ô con nào của nó nằm
  // trong khung thì trình xem coi như "chưa tải xong" và giữ mãi mức nhìn xa bên dưới hình thật.
  const coHinh = i => [...(nut[i].ten ? [i] : []), ...con[i].flatMap(coHinh)];
  const la = (j, Tcha) => tile(nut[j].hop, Tcha, { geometricError: 0, refine: 'ADD', ...noiDung(nut[j].ten) })[1];

  if (xa?.net) {
    const [T, t] = tile(gop(hop[0], xa.net.hop), null, { geometricError: xa.net.saiSo, refine: 'REPLACE', ...noiDung(xa.net.ten) }, xa.net.hop);
    t.children = coHinh(0).map(j => la(j, T));
    return t;
  }
  if (xa?.anh) {
    const daGan = new Set();
    // Vật to trước: tắt ảnh nền ngay khi ô nhỏ nhất cũng đã tới lượt tải, để quanh chân nhà không còn viền mờ của ảnh
    const tatAnh = Math.min(xa.anh[0].saiSo, ...nut.flatMap((_, i) => (con[i].length ? [coDuoi[i] / pxTach] : [])));
    const tang = (i, Tcha) => {
      const a = xa.anh[i], h = [a.x, a.y, a.x + a.c, a.y + a.c, a.cao, a.cao], anhCon = xa.anh.flatMap((b, j) => (b.cha === i ? [j] : [])), trong = [];
      (function tim(j) { // các ô nằm trọn trong khung ảnh
        const n = nut[j];
        if (n.x >= a.x - 1 && n.y >= a.y - 1 && n.x + n.c <= a.x + a.c + 1 && n.y + n.c <= a.y + a.c + 1) trong.push(j); else con[j].forEach(tim);
      })(0);
      const cuoi = !anhCon.length;
      const [T, t] = tile(tach ? h : (i === 0 ? [0] : trong).reduce((s, j) => gop(s, hop[j]), h), Tcha, { geometricError: tach && cuoi ? Math.min(tatAnh, a.saiSo) : a.saiSo, refine: 'REPLACE', ...noiDung(a.ten) }, h);
      t.children = anhCon.map(j => tang(j, T)[1]);
      if (cuoi && tach) t.children.push({ boundingVolume: t.boundingVolume, geometricError: 0 }); // tới gần: thay ảnh bằng ô rỗng
      if (cuoi && !tach) { const ds = trong.flatMap(coHinh); ds.forEach(j => daGan.add(j)); t.children.push(...ds.map(j => la(j, T))); }
      return [T, t];
    };
    if (tach) {
      const a = xa.anh[0], [T, t] = tile(gop(hop[0], [a.x, a.y, a.x + a.c, a.y + a.c, a.cao, a.cao]), null, { geometricError: SAI_SO_GOC, refine: 'ADD' });
      t.children = [tang(0, T)[1], nhanh(0, T, SAI_SO_GOC)];
      return t;
    }
    const [T, t] = tang(0, null);
    t.children.push(...coHinh(0).filter(j => !daGan.has(j)).map(j => la(j, T))); // ô nằm ngoài mọi ảnh (vật vừa dời ra ngoài khung cũ): vẫn phải hiện khi lại gần
    return t;
  }
  return nhanh(0, null, SAI_SO_GOC);
}

/** Ghi cây tile thành mục lục (tên theo mã băm); cây lớn thì tách nhánh thành tệp riêng. → { ten, bytes, br, tep: [mọi tệp] } */
export async function ghiMucLuc(dir, goc) {
  const tep = [], ghi = async t => { const r = await ghiTheoBam(dir, Buffer.from(JSON.stringify({ asset: { version: '1.1' }, geometricError: Math.max(t.geometricError, 1), root: t })), 'json'); tep.push(r.ten); return r; };
  const dem = t => 1 + (t.children ?? []).reduce((s, c) => s + dem(c), 0);
  async function tachNhanh(t) {
    let n = dem(t);
    const ds = (t.children ?? []).map((c, i) => [i, dem(c)]).sort((a, b) => b[1] - a[1]);
    for (const [i, so] of ds) {
      if (n <= NUT_MOI_TEP || so < 32) break;
      const { transform, ...c } = t.children[i];
      await tachNhanh(c);
      const { ten } = await ghi(c);
      t.children[i] = { ...(transform ? { transform } : {}), boundingVolume: c.boundingVolume, geometricError: c.geometricError, refine: c.refine, content: { uri: `../${ten}` } };
      n -= so - 1;
    }
  }
  await tachNhanh(goc);
  return { ...await ghi(goc), tep };
}
