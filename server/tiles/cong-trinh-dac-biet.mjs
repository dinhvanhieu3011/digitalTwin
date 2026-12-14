// Bảng công trình đặc biệt (đợt 2 rút gọn, spec 7.10 điểm 1): mỗi lô hạ tầng kỹ thuật / dịch vụ / sân bóng CX-08 là một dòng
// { ma, ten, congNang, moHinh, nguon } + hai điểm nhãn của nền (Trục chính, Cổng chính). Sinh một lần từ dữ liệu thật rồi chủ dự án
// sửa tay tệp data/du-an/<id>/cong-trinh-dac-biet.json; bộ dựng tile (nhãn) đọc lại bằng docBangCongTrinh. Chỉ dùng built-in + proj.js.
import fs from 'node:fs/promises';
import path from 'node:path';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';

export const CONG_NANG = ['xlnt', 'dien', 'cap-nuoc', 'ho-dieu-hoa', 'dieu-hanh', 'dich-vu', 'the-thao', 'khac'];
export const NGUON = ['hien-trang', 'minh-hoa'];
/** Hiện trạng mặt bằng của lô được lấp bằng công trình minh hoạ (spec 7.11): đất đã san lấp | chưa giải phóng mặt bằng. */
export const HIEN_TRANG = ['da-san-lap', 'chua-gpmb'];

/** Chỗ đặt có `thuocTinh.hienTrang` hợp lệ → { <mã lô>: hienTrang } (ghi ra `<bản>/hien-trang-lo.json`). */
export function hienTrangTheoLo(congTrinh) {
  const out = {};
  for (const c of congTrinh ?? []) {
    const ma = c?.thuocTinh?.lo, ht = c?.thuocTinh?.hienTrang;
    if (typeof ma === 'string' && HIEN_TRANG.includes(ht) && !(ma in out)) out[ma] = ht;
  }
  return out;
}

export const TEN_TEP = 'cong-trinh-dac-biet.json';
export const GHI_CHU = 'Sinh bởi scripts/dot-2/lap-cong-trinh-dac-biet.mjs; chủ dự án sửa ten / congNang / nguon trực tiếp';

const PHAN_LOP_HTKT = 'DAT_HTKT_Hatangkhac_HT';
const PHAN_LOP_DICH_VU = 'DAT_Dichvu_HT';
const MA_SAN_BONG = 'CX-08';

// từ khoá trong tên (thứ tự ưu tiên của đặc tả); chuẩn hoá NFC + thường, chấp nhận "hoà" / "hòa"
const TU_KHOA = [
  [/nước thải/, 'xlnt'],
  [/biến áp/, 'dien'],
  [/cấp nước/, 'cap-nuoc'],
  [/hồ điều h(?:oà|òa)/, 'ho-dieu-hoa'],
  [/điều hành/, 'dieu-hanh'],
  [/sân bóng/, 'the-thao'],
];
const congNangTheoTen = ten => {
  const s = String(ten).normalize('NFC').toLowerCase();
  return TU_KHOA.find(([re]) => re.test(s))?.[1] ?? null;
};

const ptTrongVanh = (x, y, vanh) => {
  let trong = false;
  for (let i = 0, j = vanh.length - 1; i < vanh.length; j = i++) {
    const [xi, yi] = vanh[i], [xj, yj] = vanh[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) trong = !trong;
  }
  return trong;
};

const polyOf = g => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);
const dsRanh = ranh => {
  const g = ranh?.type === 'Feature' ? ranh.geometry : ranh?.type === 'FeatureCollection' ? { type: 'MultiPolygon', coordinates: ranh.features.flatMap(f => polyOf(f.geometry)) } : ranh;
  return polyOf(g);
};

const khoangCachDoan = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Dãy đỉnh [lon, lat] của tim 0 (LineString / MultiLineString: nối các phần theo thứ tự). */
function timChinh(nen) {
  const feats = nen?.duong?.type === 'FeatureCollection' ? nen.duong.features : Array.isArray(nen?.duong) ? nen.duong : null;
  const g = feats?.[0]?.geometry ?? feats?.[0];
  if (g?.type === 'LineString') return g.coordinates;
  if (g?.type === 'MultiLineString') return g.coordinates.flat();
  return null;
}

// giao điểm hai đoạn (mét): tham số t trên đoạn P (0..1) hoặc null (song song / không cắt)
const giaoDoan = ([px, py], [qx, qy], [ax, ay], [bx, by]) => {
  const rx = qx - px, ry = qy - py, sx = bx - ax, sy = by - ay, m = rx * sy - ry * sx;
  if (Math.abs(m) < 1e-12) return null;
  const t = ((ax - px) * sy - (ay - py) * sx) / m, u = ((ax - px) * ry - (ay - py) * rx) / m;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
};

/**
 * Điểm nhãn của nền, tính theo tim 0 và nen.ranh trong phép chiếu mét:
 * - Cổng chính = giao điểm của tim 0 với ranh, gần nhất (theo chiều dài dọc tim) đầu mút gần ranh nhất — tim ở dữ liệu thật nhô ra
 *   ngoài ranh cả hai đầu. Không có giao điểm → đầu mút gần cạnh ranh nhất (ưu tiên đầu nằm trong ranh).
 * - Trục chính = trung điểm theo chiều dài của đoạn tim nằm TRONG ranh (nhiều đoạn → đoạn dài nhất); không có ranh → cả tim.
 */
function tinhDiem(canh, polys, tim, coGiaoHoacTrong) {
  const goc = canh.duAn?.goc;
  const pr = makeEllipsoidProjection(goc.lat, goc.lon);
  const xy = tim.map(([lon, lat]) => pr.toXY(lon, lat));
  const canhRanh = polys.flatMap(rings => rings.flatMap(r => r.slice(1).map((p, i) => [pr.toXY(...r[i]), pr.toXY(...p)])));
  const trongRanh = ([x, y]) => polys.some(rings => rings.reduce((n, r) => n + (ptTrongVanh(x, y, r.map(p => pr.toXY(...p))) ? 1 : 0), 0) % 2 === 1);
  // cắt tim tại mọi giao điểm với ranh → các mảnh { a, b, s0 (độ dài tích luỹ đầu mảnh), len, trong }, giao điểm { s, xy }
  const manh = [], giao = [];
  let s = 0;
  for (let i = 0; i + 1 < xy.length; i++) {
    const p = xy[i], q = xy[i + 1], dai = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const cat = canhRanh.map(([c, d]) => giaoDoan(p, q, c, d)).filter(t => t != null);
    const ts = [0, ...cat, 1].sort((x, y) => x - y);
    const at = t => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
    for (let k = 0; k + 1 < ts.length; k++) {
      const [t0, t1] = [ts[k], ts[k + 1]];
      if (t1 - t0 < 1e-12 || !dai) continue;
      const a = at(t0), b = at(t1);
      manh.push({ a, b, s0: s + t0 * dai, len: (t1 - t0) * dai, trong: polys.length ? trongRanh(at((t0 + t1) / 2)) : true });
    }
    // giao điểm (kể cả khi đỉnh tim nằm đúng trên ranh); bỏ trùng theo độ dài dọc tim
    for (const t of cat) { const st = s + t * dai; if (!giao.some(g => Math.abs(g.s - st) < 1e-6)) giao.push({ s: st, p: at(t) }); }
    s += dai;
  }
  const tong = s;
  // đoạn trong ranh = chuỗi mảnh trong liền nhau; chọn chuỗi dài nhất, lấy trung điểm theo chiều dài
  const chuoi = [];
  for (const m of manh) {
    const cuoi = chuoi.at(-1);
    if (m.trong && cuoi && Math.abs(cuoi.s1 - m.s0) < 1e-6) { cuoi.s1 = m.s0 + m.len; } else if (m.trong) chuoi.push({ s0: m.s0, s1: m.s0 + m.len });
  }
  if (coGiaoHoacTrong && !chuoi.length && !giao.length) return null;
  const dai = chuoi.length ? chuoi.reduce((a, b) => (b.s1 - b.s0 > a.s1 - a.s0 ? b : a)) : { s0: 0, s1: tong };
  const diemTai = sTim => {
    let acc = 0;
    for (let i = 0; i + 1 < xy.length; i++) {
      const l = Math.hypot(xy[i + 1][0] - xy[i][0], xy[i + 1][1] - xy[i][1]);
      if (sTim <= acc + l || i + 2 === xy.length) { const t = l ? Math.min(1, Math.max(0, (sTim - acc) / l)) : 0; return [xy[i][0] + t * (xy[i + 1][0] - xy[i][0]), xy[i][1] + t * (xy[i + 1][1] - xy[i][1])]; }
      acc += l;
    }
  };
  const [mlon, mlat] = pr.toLL(...diemTai((dai.s0 + dai.s1) / 2));
  const diem = [{ loai: 'truc', ten: 'Trục chính', lon: mlon, lat: mlat }];
  if (canhRanh.length) {
    const dauMut = [0, xy.length - 1].map(i => ({ i, s: i ? tong : 0, trong: trongRanh(xy[i]), d: Math.min(...canhRanh.map(([c, e]) => khoangCachDoan(xy[i][0], xy[i][1], c[0], c[1], e[0], e[1]))) }));
    const gan = dauMut.reduce((a, b) => (b.d < a.d ? b : a));
    if (giao.length) {
      const g = giao.reduce((a, b) => (Math.abs(b.s - gan.s) < Math.abs(a.s - gan.s) ? b : a));
      const [lon, lat] = pr.toLL(...g.p);
      diem.push({ loai: 'cong', ten: 'Cổng chính', lon, lat });
    } else {
      const ungVien = dauMut.some(d => d.trong) ? dauMut.filter(d => d.trong) : dauMut;
      const chon = ungVien.reduce((a, b) => (b.d < a.d ? b : a));
      diem.push({ loai: 'cong', ten: 'Cổng chính', lon: tim[chon.i][0], lat: tim[chon.i][1] });
    }
  }
  return diem;
}

/** Lập bảng từ cảnh đã đọc (createStore(...).readCanh): 12 dòng ở dữ liệu thật, thứ tự theo `ma`. */
export function lapBangCongTrinh(canh) {
  const datTheoLo = new Map();
  for (const c of canh.congTrinh ?? []) {
    const ma = c?.thuocTinh?.lo;
    if (typeof ma === 'string' && !datTheoLo.has(ma)) datTheoLo.set(ma, c);
  }
  const dong = [];
  for (const l of canh.lo ?? []) {
    const lop = l?.chiTieu?.phanLop;
    if (lop !== PHAN_LOP_HTKT && lop !== PHAN_LOP_DICH_VU && l?.ma !== MA_SAN_BONG) continue;
    const dat = datTheoLo.get(l.ma);
    const macDinh = l.ma === MA_SAN_BONG ? 'the-thao' : lop === PHAN_LOP_DICH_VU ? 'dich-vu' : 'khac';
    if (dat) {
      const ten = String(dat.ten).replace(new RegExp(` — ${l.ma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
      dong.push({
        ma: l.ma, ten, congNang: congNangTheoTen(ten) ?? macDinh, moHinh: dat.moHinh ?? null,
        nguon: String(dat.thuocTinh.quyTac ?? '').startsWith('khoanh-tu-anh') ? 'hien-trang' : 'minh-hoa',
        ...(HIEN_TRANG.includes(dat.thuocTinh.hienTrang) ? { hienTrang: dat.thuocTinh.hienTrang } : {}),
      });
    } else {
      const ten = l.ma === MA_SAN_BONG ? `Sân bóng ${l.ma}` : lop === PHAN_LOP_DICH_VU ? `Khu dịch vụ ${l.ma}` : `Khu hạ tầng kỹ thuật ${l.ma}`;
      dong.push({ ma: l.ma, ten, congNang: macDinh, moHinh: null, nguon: 'minh-hoa' });
    }
  }
  dong.sort((a, b) => (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
  return { congTrinh: dong, diem: lapDiem(canh) };
}

const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
const sai = why => new Error(`${TEN_TEP} sai: ${why}`);

/** Đọc data/du-an/<duAn>/cong-trinh-dac-biet.json. Không có tệp → null; JSON hỏng / sai cấu trúc → Error nêu tên tệp. */
export async function docBangCongTrinh(dataRoot, duAn) {
  let text;
  try { text = await fs.readFile(path.join(dataRoot, 'du-an', duAn, TEN_TEP), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw sai(`không đọc được (${e.code ?? e.message})`); }
  let b;
  try { b = JSON.parse(text); } catch (e) { throw sai(`JSON hỏng (${e.message})`); }
  if (!isObj(b) || !Array.isArray(b.congTrinh) || !Array.isArray(b.diem)) throw sai('cần { congTrinh: [], diem: [] }');
  b.congTrinh.forEach((c, i) => {
    if (!isObj(c) || typeof c.ma !== 'string' || typeof c.ten !== 'string') throw sai(`congTrinh[${i}] cần ma, ten là chuỗi`);
    if (!CONG_NANG.includes(c.congNang)) throw sai(`congTrinh[${i}].congNang "${c.congNang}" không hợp lệ`);
    if (!NGUON.includes(c.nguon)) throw sai(`congTrinh[${i}].nguon "${c.nguon}" không hợp lệ`);
    if (c.moHinh != null && typeof c.moHinh !== 'string') throw sai(`congTrinh[${i}].moHinh phải là chuỗi hoặc null`);
    if (c.hienTrang !== undefined && !HIEN_TRANG.includes(c.hienTrang)) throw sai(`congTrinh[${i}].hienTrang "${c.hienTrang}" không hợp lệ`);
  });
  b.diem.forEach((d, i) => {
    if (!isObj(d) || (d.loai !== 'cong' && d.loai !== 'truc') || typeof d.ten !== 'string' || !Number.isFinite(d.lon) || !Number.isFinite(d.lat)) {
      throw sai(`diem[${i}] cần loai cong|truc, ten, lon, lat`);
    }
  });
  return b;
}

// bao lồi (Andrew monotone chain) của mọi đỉnh ranh — dùng khi tim đi trong khe giữa các mảnh ranh (dữ liệu thật: tim 0 chạy ~20 m ngoài
// cả 4 mảnh, vì đường nằm giữa các lô) nên không cắt ranh thô lần nào
function baoLoiRanh(polys, pr) {
  const pts = polys.flatMap(rings => rings.flatMap(r => r.map(p => pr.toXY(...p)))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const nua = arr => { const h = []; for (const p of arr) { while (h.length >= 2 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...nua(pts), ...nua([...pts].reverse())];
  return hull.length >= 3 ? [[[...hull, hull[0]].map(([x, y]) => pr.toLL(x, y))]] : [];
}

function lapDiem(canh) {
  const tim = timChinh(canh.nen);
  const goc = canh.duAn?.goc;
  if (!tim || tim.length < 2 || !goc) return [];
  const polys = dsRanh(canh.nen?.ranh);
  const pr = makeEllipsoidProjection(goc.lat, goc.lon);
  const rieng = polys.length ? tinhDiem(canh, polys, tim, true) : null;
  if (rieng) return rieng;
  // tim không chạm / nằm trong ranh thô: thử bao lồi của ranh; vẫn không chạm → đầu mút gần ranh nhất, trung điểm cả tim
  return (polys.length && tinhDiem(canh, baoLoiRanh(polys, pr), tim, true)) || tinhDiem(canh, polys, tim, false);
}
