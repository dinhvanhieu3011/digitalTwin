// Bảng công trình đặc biệt (đợt 2 rút gọn, spec 7.10 điểm 1): mỗi lô hạ tầng kỹ thuật / dịch vụ / sân bóng CX-08 là một dòng
// { ma, ten, congNang, moHinh, nguon } + hai điểm nhãn của nền (Trục chính, Cổng chính). Sinh một lần từ dữ liệu thật rồi chủ dự án
// sửa tay tệp data/du-an/<id>/cong-trinh-dac-biet.json; bộ dựng tile (nhãn) đọc lại bằng docBangCongTrinh. Chỉ dùng built-in + proj.js.
import fs from 'node:fs/promises';
import path from 'node:path';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';

export const CONG_NANG = ['xlnt', 'dien', 'cap-nuoc', 'ho-dieu-hoa', 'dieu-hanh', 'dich-vu', 'the-thao', 'khac'];
export const NGUON = ['hien-trang', 'minh-hoa'];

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

function lapDiem(canh) {
  const tim = timChinh(canh.nen);
  const goc = canh.duAn?.goc;
  if (!tim || tim.length < 2 || !goc) return [];
  const pr = makeEllipsoidProjection(goc.lat, goc.lon);
  const xy = tim.map(([lon, lat]) => pr.toXY(lon, lat));
  const diem = [];
  // Trục chính: trung điểm theo chiều dài
  const doan = xy.slice(1).map((p, i) => Math.hypot(p[0] - xy[i][0], p[1] - xy[i][1]));
  let con = doan.reduce((s, d) => s + d, 0) / 2;
  let k = 0;
  while (k < doan.length - 1 && con > doan[k]) con -= doan[k++];
  const t = doan[k] ? con / doan[k] : 0;
  const [mx, my] = [xy[k][0] + t * (xy[k + 1][0] - xy[k][0]), xy[k][1] + t * (xy[k + 1][1] - xy[k][1])];
  const [mlon, mlat] = pr.toLL(mx, my);
  diem.push({ loai: 'truc', ten: 'Trục chính', lon: mlon, lat: mlat });
  // Cổng chính: đầu mút nằm trong ranh, gần cạnh ranh nhất (không đầu mút nào trong ranh → đầu mút gần cạnh ranh nhất)
  const polys = dsRanh(canh.nen?.ranh);
  if (polys.length) {
    const canhRanh = polys.flatMap(rings => rings.flatMap(r => r.slice(1).map((p, i) => [...pr.toXY(...r[i]), ...pr.toXY(...p)])));
    const dauMut = [0, tim.length - 1].map(i => {
      const [x, y] = xy[i];
      const trong = polys.some(rings => rings.reduce((n, r) => n + (ptTrongVanh(tim[i][0], tim[i][1], r) ? 1 : 0), 0) % 2 === 1);
      return { i, trong, d: Math.min(...canhRanh.map(([ax, ay, bx, by]) => khoangCachDoan(x, y, ax, ay, bx, by))) };
    });
    const ungVien = dauMut.some(d => d.trong) ? dauMut.filter(d => d.trong) : dauMut;
    const chon = ungVien.reduce((a, b) => (b.d < a.d ? b : a));
    diem.push({ loai: 'cong', ten: 'Cổng chính', lon: tim[chon.i][0], lat: tim[chon.i][1] });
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
  try { text = await fs.readFile(path.join(dataRoot, 'du-an', duAn, TEN_TEP), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  let b;
  try { b = JSON.parse(text); } catch (e) { throw sai(`JSON hỏng (${e.message})`); }
  if (!isObj(b) || !Array.isArray(b.congTrinh) || !Array.isArray(b.diem)) throw sai('cần { congTrinh: [], diem: [] }');
  b.congTrinh.forEach((c, i) => {
    if (!isObj(c) || typeof c.ma !== 'string' || typeof c.ten !== 'string') throw sai(`congTrinh[${i}] cần ma, ten là chuỗi`);
    if (!CONG_NANG.includes(c.congNang)) throw sai(`congTrinh[${i}].congNang "${c.congNang}" không hợp lệ`);
    if (!NGUON.includes(c.nguon)) throw sai(`congTrinh[${i}].nguon "${c.nguon}" không hợp lệ`);
    if (c.moHinh != null && typeof c.moHinh !== 'string') throw sai(`congTrinh[${i}].moHinh phải là chuỗi hoặc null`);
  });
  b.diem.forEach((d, i) => {
    if (!isObj(d) || (d.loai !== 'cong' && d.loai !== 'truc') || typeof d.ten !== 'string' || !Number.isFinite(d.lon) || !Number.isFinite(d.lat)) {
      throw sai(`diem[${i}] cần loai cong|truc, ten, lon, lat`);
    }
  });
  return b;
}
