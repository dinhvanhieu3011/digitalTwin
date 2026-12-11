// Dữ liệu quỹ đất cho Dashboard trang xem: suy ra từ hiện trạng lô (đã xây / chưa xây), phần minh họa sinh theo seed.
// Phần thuần, không đụng I/O (CLI ở dashboard-du-lieu.mjs).
import { rng, hashSeed } from '../../src/geo.js';

const CN = 'DAT_SX_Congnghiep_HT';
const DV = 'DAT_Dichvu_HT';
const HT = 'DAT_HTKT_Hatangkhac_HT';
const LOP_LAY = new Set([CN, DV, HT]);
const THU_TU = ['da-thue', 'trong', 'giu-cho', 'ha-tang'];
const M_LAT = 111320;

const r2 = (v) => Math.round(v * 100) / 100;
const haCua = (l) => (l.chiTieu?.dienTichM2 || 0) / 10000;

/** Mã lô đã xây = lô của công trình (id → mã) ∪ lô khảo sát (đã là mã). */
export function tapDaXay({ lo, congTrinh, khaoSat }) {
  const maTheoId = new Map((lo || []).map(l => [l.id, l.ma]));
  const s = new Set();
  for (const ct of congTrinh?.ct || []) {
    for (const id of ct.lo || []) { const ma = maTheoId.get(id); if (ma) s.add(ma); }
  }
  for (const f of khaoSat?.features || []) {
    const ma = f?.properties?.lo;
    if (ma) s.add(String(ma));
  }
  return s;
}

/** Trạng thái từng lô công nghiệp / dịch vụ / hạ tầng. Lô đã xây luôn là 'da-thue'. */
export function trangThaiLo({ lo, daXay, seed }) {
  const r = rng(seed);
  const out = [];
  for (const l of lo || []) {
    const phanLop = l.chiTieu?.phanLop;
    if (!LOP_LAY.has(phanLop)) continue;
    let trangThai;
    if (phanLop === HT) trangThai = 'ha-tang';
    else if (daXay.has(l.ma)) trangThai = 'da-thue';
    else trangThai = r() < 0.25 ? 'giu-cho' : 'trong';
    out.push({ ma: l.ma, phanLop, loaiDat: l.chiTieu.loaiDat, ha: haCua(l), trangThai });
  }
  const chuaXay = out.filter(x => x.trangThai === 'trong' || x.trangThai === 'giu-cho');
  if (chuaXay.length && !chuaXay.some(x => x.trangThai === 'trong')) chuaXay[0].trangThai = 'trong';
  return out;
}

function kichThuocM(geom) {
  const rings = geom?.type === 'Polygon' ? [geom.coordinates[0]]
    : geom?.type === 'MultiPolygon' ? geom.coordinates.map(p => p[0]) : [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const ring of rings) for (const [x, y] of ring || []) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (!Number.isFinite(x0)) return '0 × 0 m';
  const cos = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  return `${Math.round((x1 - x0) * M_LAT * cos)} × ${Math.round((y1 - y0) * M_LAT)} m`;
}

function minhHoa(l, seed) {
  const r = rng((seed ^ hashSeed(l.ma)) >>> 0);
  const ok = () => r() < 0.8;
  return {
    gia: 95 + Math.floor(r() * 31),
    phiQuanLy: 0.65,
    han: '06/2068',
    kichThuoc: kichThuocM(l.geom),
    sanSang: { dien: ok(), nuoc: ok(), nuocThai: ok(), vienThong: ok() },
    khachQuanTam: Math.floor(r() * 4),
  };
}

const demSan = (s) => Object.values(s).filter(Boolean).length;

export function sinhDuLieu({ lo, congTrinh, khaoSat, seed }) {
  const daXay = tapDaXay({ lo, congTrinh, khaoSat });
  const ds = trangThaiLo({ lo, daXay, seed });
  const loTheoMa = new Map((lo || []).map(l => [l.ma, l]));

  const thongTin = {};
  for (const x of ds) {
    const m = minhHoa(loTheoMa.get(x.ma), seed);
    thongTin[x.ma] = {
      trangThai: x.trangThai, ha: r2(x.ha), gia: m.gia, phiQuanLy: m.phiQuanLy, han: m.han,
      kichThuoc: m.kichThuoc, sanSang: m.sanSang, khachQuanTam: m.khachQuanTam,
    };
  }

  const loTrong = ds.filter(x => x.trangThai === 'trong').map(x => {
    const t = thongTin[x.ma];
    return { ma: x.ma, ha: r2(x.ha), kichThuoc: t.kichThuoc, gia: t.gia, sanSang: t.sanSang };
  }).sort((a, b) => demSan(b.sanSang) - demSan(a.sanSang) || b.ha - a.ha);

  const nhom = THU_TU.map(tt => {
    const g = ds.filter(x => x.trangThai === tt);
    return { trangThai: tt, soLo: g.length, ha: r2(g.reduce((s, x) => s + x.ha, 0)) };
  });
  const quyDat = { tongHa: r2(nhom.reduce((s, n) => s + n.ha, 0)), nhom };

  const nh = Object.fromEntries(nhom.map(n => [n.trangThai, n]));
  const choThue = ds.filter(x => x.phanLop === CN || x.phanLop === DV);
  const haChoThue = choThue.reduce((s, x) => s + x.ha, 0);
  const haDaThue = choThue.filter(x => x.trangThai === 'da-thue').reduce((s, x) => s + x.ha, 0);
  const soDaThue = choThue.filter(x => x.trangThai === 'da-thue').length;
  const ty = haChoThue ? haDaThue / haChoThue : 0;
  const trongGia = loTrong.map(x => x.gia);
  const giaTB = trongGia.length ? trongGia.reduce((s, v) => s + v, 0) / trongGia.length : 0;

  const kpi = [
    { nhan: 'Tỷ lệ lấp đầy (diện tích)', giaTri: r2(ty * 100), donVi: '%', phu: `${soDaThue} / ${choThue.length} lô`, mucDo: null, thanh: r2(ty) },
    { nhan: 'Đất trống sẵn sàng', giaTri: nh.trong.ha, donVi: 'ha', phu: `${nh.trong.soLo} lô`, mucDo: null, thanh: null },
    { nhan: 'Giữ chỗ / đặt cọc', giaTri: nh['giu-cho'].ha, donVi: 'ha', phu: `${nh['giu-cho'].soLo} lô`, mucDo: null, thanh: null },
    { nhan: 'Giá thuê niêm yết TB', giaTri: r2(giaTB), donVi: 'USD/m²', phu: 'đến 2068 · chưa VAT', mucDo: null, thanh: null },
    { nhan: 'Đang đàm phán', giaTri: nh['giu-cho'].soLo + 2, donVi: 'khách hàng', phu: 'đang đàm phán thuê lô', mucDo: null, thanh: null },
  ];

  return { 'thong-tin-lo': thongTin, 'lo-trong': loTrong, 'quy-dat': quyDat, 'dat-dai-kpi': kpi };
}
