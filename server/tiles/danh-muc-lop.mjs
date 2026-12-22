// Danh mục lớp và đối tượng của một phiên bản (spec 2026-12-22 mục 7.2): `lop.json` (trang đọc một lần khi mở, máy chủ lớp dùng để trả
// danh mục) và `doi-tuong/<lớp>.geojson` (kinh vĩ WGS 84, mở thẳng được bằng QGIS). Nguồn: hồ sơ tài sản, ô lô, ô công trình của chính
// phiên bản đó, nên không cần dữ liệu nguồn của dự án.
import fs from 'node:fs/promises';
import path from 'node:path';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';
import { BO_MON } from '../../src/xem/che-do-nhin.js';
import { getIO } from './gltf-out.mjs';
import { BO_MON_LOP } from './ha-tang-doc.mjs';

/** Lớp theo cách gọi của người dùng → lớp tile (`da-lam`, `quy-hoach`) và nguồn đối tượng. Thứ tự = thứ tự hiện trong danh mục. */
export const CAC_LOP = Object.freeze([
  { ma: 'lo', ten: 'Lô đất', nhom: 'mat-bang', tile: ['lo'], nguon: 'lo' },
  { ma: 'cong-trinh', ten: 'Công trình', nhom: 'mat-bang', tile: ['cong-trinh'], nguon: 'cong-trinh' },
  { ma: 'duong-nuoc', ten: 'Đường, kênh và hồ', nhom: 'mat-bang', tile: ['duong-nuoc'], nguon: ['mat-nuoc'] },
  { ma: 'cay-xanh', ten: 'Cây xanh và đèn', nhom: 'mat-bang', tile: ['cay-den'], nguon: ['cay-xanh'] },
  { ma: 'thiet-bi', ten: 'Thiết bị hạ tầng nổi', nhom: 'mat-bang', tile: ['thiet-bi', 'qh-thiet-bi'] },
  { ma: 'mat-phang', ten: 'Nền sơ đồ', nhom: 'nen', tile: ['mat-phang'] },
  ...BO_MON.map(b => ({ ma: b.ma, ten: b.nhan, nhom: 'ngam', mau: b.mau, tile: [`ngam-${b.ma}`, `qh-${b.ma}`], nguon: BO_MON_LOP[b.ma] })),
]);
/** Cột sinh minh hoạ (không phải số đo thật), xem server/tiles/ho-so.mjs. */
export const COT_MINH_HOA = Object.freeze(['tinhTrang', 'ngayLapDat', 'hanBaoTri']);

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const docNeuCo = async f => { try { return await docJson(f); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const LA = /^t-[0-9-]+\.glb$/;

/** Hàng của bảng thuộc tính đầu tiên (mọi cột chuỗi; cột số INT32 / FLOAT32 theo `kieu`). */
function docHang(root, kieu) {
  const t = root.getExtension('EXT_structural_metadata')?.listPropertyTables()[0];
  if (!t) return [];
  return Array.from({ length: t.getCount() }, (_, i) => Object.fromEntries(Object.entries(kieu).map(([k, loai]) => {
    const p = t.getProperty(k);
    if (!p) return [k, ''];
    const v = Buffer.from(p.getValues());
    if (loai === 'so') return [k, Math.round(v.readFloatLE(i * 4) * 100) / 100];
    const o = Buffer.from(p.getStringOffsets());
    return [k, v.toString('utf8', o.readUInt32LE(i * 4), o.readUInt32LE(i * 4 + 4))];
  })));
}
/** Duyệt mọi tam giác của GLB: f(mã đối tượng, [3 điểm {khoá đỉnh, x, y, cao}]); x Đông, y Bắc. */
function duyetTamGiac(root, f) {
  for (const [ni, node] of root.listNodes().entries()) for (const [pi, p] of (node.getMesh()?.listPrimitives() ?? []).entries()) {
    const fid = p.getAttribute('_FEATURE_ID_0'), ix = p.getIndices();
    if (!fid || !ix) continue;
    const a = p.getAttribute('POSITION'), tho = a.getArray(), M = node.getWorldMatrix(), e = [];
    const diem = i => {
      a.getElement(i, e);
      const [x, y, z] = [0, 1, 2].map(j => M[j] * e[0] + M[4 + j] * e[1] + M[8 + j] * e[2] + M[12 + j]);
      return { k: `${ni}:${pi}:${tho[i * 3]},${tho[i * 3 + 2]}`, x, y: -z, cao: y };
    };
    for (let i = 0; i < ix.getCount(); i += 3) {
      const t = [ix.getScalar(i), ix.getScalar(i + 1), ix.getScalar(i + 2)];
      f(fid.getScalar(t[0]), t.map(diem));
    }
  }
}

const dienTich = r => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;
const trongVanh = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

/**
 * Các tam giác của một vùng (cùng chiều) → đa giác [[vành ngoài, ...lỗ], …] (m): cạnh chỉ thuộc một tam giác là biên, nối thành vành khép
 * kín. Chiều lấy theo tổng diện tích, không xét từng tam giác: tam giác dẹt do lượng tử toạ độ có dấu bất kỳ.
 */
export function vienVung(tamGiac) {
  const canh = new Map(), toa = new Map();
  const nguocChieu = tamGiac.reduce((s, t) => s + dienTich(t.map(p => [p.x, p.y])), 0) < 0;
  for (let t of tamGiac) {
    if (nguocChieu) t = [t[0], t[2], t[1]];
    for (let i = 0; i < 3; i++) {
      const p = t[i], q = t[(i + 1) % 3], nguoc = `${q.k}|${p.k}`;
      if (p.k === q.k) continue; // tam giác bẹp thành đoạn thẳng: hai cạnh còn lại tự triệt tiêu
      toa.set(p.k, [p.x, p.y]);
      // đếm số lần: tam giác bẹp đi qua cùng một cạnh theo cả hai chiều
      const n = canh.get(nguoc);
      if (n) { if (n.so > 1) n.so--; else canh.delete(nguoc); continue; }
      const m = canh.get(`${p.k}|${q.k}`);
      if (m) m.so++; else canh.set(`${p.k}|${q.k}`, { tu: p.k, den: q.k, so: 1 });
    }
  }
  const di = new Map();
  for (const { tu, den, so } of canh.values()) { if (!di.has(tu)) di.set(tu, []); for (let i = 0; i < so; i++) di.get(tu).push(den); }
  const vanh = [];
  while (di.size) {
    const dau = di.keys().next().value, r = [];
    let k = dau;
    do {
      const ke = di.get(k);
      if (!ke) throw new Error('viền không khép kín');
      r.push(toa.get(k));
      const sau = ke.pop();
      if (!ke.length) di.delete(k);
      k = sau;
    } while (k !== dau);
    vanh.push(r);
  }
  const ngoai = vanh.filter(r => dienTich(r) > 0).map(r => [r]);
  for (const lo of vanh.filter(r => dienTich(r) < 0)) ngoai.find(([r]) => trongVanh(lo[0], r))?.push(lo);
  return ngoai;
}

/** Ghi lop.json + doi-tuong/ vào thư mục phiên bản `ban` → nội dung lop.json. */
export async function lapDanhMucLop(ban) {
  const meta = await docJson(path.join(ban, 'meta.json'));
  const proj = makeEllipsoidProjection(meta.goc.lat, meta.goc.lon);
  const ll = ([x, y]) => proj.toLL(x, y).map(v => Math.round(v * 1e7) / 1e7);
  const vanhLL = r => { const o = r.map(ll); const [a, b] = [o[0], o.at(-1)]; if (a[0] !== b[0] || a[1] !== b[1]) o.push([...a]); return o; };
  const io = await getIO();
  const dm = (await docNeuCo(path.join(ban, 'tai-san', 'danh-muc.json')))?.taiSan ?? [];
  const feature = (khoa, geometry, p) => ({ type: 'Feature', id: khoa, geometry, properties: Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '')) });
  const cacGlb = async function* (lop) { for (const f of (await fs.readdir(path.join(ban, lop))).filter(x => LA.test(x)).sort()) yield (await io.readBinary(await fs.readFile(path.join(ban, lop, f)))).getRoot(); };

  const nguonLo = async () => {
    const out = [];
    for await (const root of cacGlb('lo')) {
      const rows = docHang(root, { ma_lo: 'chu', loai_dat: 'chu', mat_do: 'so', tang_cao: 'so' }), tg = rows.map(() => []);
      duyetTamGiac(root, (id, t) => tg[id].push(t));
      rows.forEach((r, i) => {
        const vung = vienVung(tg[i]), m2 = vung.flat().reduce((s, v) => s + dienTich(v), 0);
        const da = vung.map(v => v.map(vanhLL)), duong = v => (v >= 0 ? v : undefined);
        out.push(feature(r.ma_lo, da.length === 1 ? { type: 'Polygon', coordinates: da[0] } : { type: 'MultiPolygon', coordinates: da },
          { khoa: r.ma_lo, loai: r.loai_dat, matDo: duong(r.mat_do), tangCao: duong(r.tang_cao), dienTichM2: Math.round(m2) }));
      });
    }
    return out;
  };
  const nguonCongTrinh = async () => {
    const hoSo = new Map(dm.filter(m => m.b === 'cong-trinh').flatMap(m => (m.cd ?? []).map(id => [id, m.k]))), gop = new Map();
    for await (const root of cacGlb('cong-trinh')) {
      const rows = docHang(root, { ma_cho_dat: 'chu', ma_mo_hinh: 'chu', ten_mo_hinh: 'chu', loai: 'chu' });
      duyetTamGiac(root, (id, t) => {
        const r = rows[id];
        if (!gop.has(r.ma_cho_dat)) gop.set(r.ma_cho_dat, { r, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
        const { b } = gop.get(r.ma_cho_dat);
        for (const p of t) [p.x, p.y, p.cao].forEach((v, j) => { if (v < b[j]) b[j] = v; if (v > b[3 + j]) b[3 + j] = v; });
      });
    }
    return [...gop.values()].map(({ r, b }) => feature(r.ma_cho_dat, { type: 'Point', coordinates: ll([(b[0] + b[3]) / 2, (b[1] + b[4]) / 2]) },
      { khoa: r.ma_cho_dat, loai: r.loai, ten: r.ten_mo_hinh, caoM: Math.round((b[5] - b[2]) * 10) / 10, hoSo: hoSo.get(r.ma_cho_dat) }));
  };
  const nguonTaiSan = async boMon => {
    const out = [];
    for (const b of boMon) {
      const ct = (await docNeuCo(path.join(ban, 'tai-san', `chi-tiet-${b}.json`))) ?? {};
      for (const m of dm) {
        if (m.b !== b) continue;
        const c = ct[m.k] ?? {}, vanh = [m.vanh, ...(m.vanhPhu ?? [])].filter(Array.isArray);
        const hinh = vanh.length ? (vanh.length === 1 ? { type: 'Polygon', coordinates: [vanhLL(vanh[0])] } : { type: 'MultiPolygon', coordinates: vanh.map(v => [vanhLL(v)]) })
          : Array.isArray(c.truc) ? (c.truc.length === 1 ? { type: 'LineString', coordinates: c.truc[0].map(ll) } : { type: 'MultiLineString', coordinates: c.truc.map(d => d.map(ll)) })
          : Array.isArray(m.v) ? { type: 'Point', coordinates: ll(m.v) } : null;
        out.push(feature(m.k, hinh, { khoa: m.k, boMon: boMon.length > 1 ? b : undefined, loai: m.l, ten: m.ten ?? m.t, trangThai: m.s, dn: c.dn, vatLieu: c.vatLieu, daiM: m.d, tinhTrang: m.tt, ngayLapDat: m.n, hanBaoTri: m.h }));
      }
    }
    return out;
  };

  const lop = [];
  await fs.mkdir(path.join(ban, 'doi-tuong'), { recursive: true });
  for (const { nguon, tile, ...l } of CAC_LOP) {
    const co = tile.filter(t => meta.layers?.[t]);
    const ds = nguon === 'lo' ? (co.length ? await nguonLo() : []) : nguon === 'cong-trinh' ? (co.length ? await nguonCongTrinh() : []) : nguon ? await nguonTaiSan(nguon) : [];
    if (!co.length && !ds.length) continue;
    const muc = { ...l, tile: co.map(t => ({ ma: t, trangThai: t.startsWith('qh-') ? 'quy-hoach' : 'da-lam' })), soDoiTuong: ds.length };
    if (ds.length) {
      await fs.writeFile(path.join(ban, 'doi-tuong', `${l.ma}.geojson`), JSON.stringify({ type: 'FeatureCollection', features: ds }));
      Object.assign(muc, { hop: hopBao(ds), hinh: [...new Set(ds.map(d => d.geometry?.type.replace('Multi', '')).filter(Boolean))], cot: cacCot(ds) });
    }
    const hoSo = Array.isArray(nguon) ? nguon : nguon === 'cong-trinh' ? ['cong-trinh'] : null;
    if (hoSo && ds.length) muc.hoSo = hoSo; // tai-san/chi-tiet-<tên>.json: hồ sơ đầy đủ của từng đối tượng
    lop.push(muc);
  }
  const dmLop = { phienBan: 1, rev: meta.rev, goc: meta.goc, lop };
  await fs.writeFile(path.join(ban, 'lop.json'), JSON.stringify(dmLop));
  return dmLop;
}

function hopBao(ds) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const di = c => { if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(di); };
  for (const d of ds) if (d.geometry) di(d.geometry.coordinates);
  return b;
}
/** Cột → { ten, kieu: 'so' | 'chu', giaTri? (khi ít giá trị khác nhau), minhHoa? } theo thứ tự xuất hiện. */
function cacCot(ds) {
  const cot = new Map();
  for (const d of ds) for (const [k, v] of Object.entries(d.properties)) { if (!cot.has(k)) cot.set(k, new Set()); cot.get(k).add(v); }
  return [...cot].map(([ten, gt]) => {
    const kieu = [...gt].every(v => typeof v === 'number') ? 'so' : 'chu';
    return { ten, kieu, ...(kieu === 'chu' && gt.size <= 30 && gt.size < ds.length ? { giaTri: [...gt].sort() } : {}), ...(COT_MINH_HOA.includes(ten) ? { minhHoa: true } : {}) };
  });
}
