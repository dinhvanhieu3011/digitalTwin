// Hệ toạ độ của tệp tải lên → kinh, vĩ độ WGS 84. Gồm các hệ hay gặp ở Việt Nam: WGS 84, VN-2000 múi 3 độ theo tỉnh và múi 6 độ, UTM, Web Mercator.
// Thuần JS, sai số so với PROJ dưới 1 mm (tests/quan-tri-doc-tep.test.mjs).

const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), D2R = Math.PI / 180, R2D = 180 / Math.PI;
const N = F / (2 - F), AA = A / (1 + N) * (1 + N ** 2 / 4 + N ** 4 / 64);
const BETA = [N / 2 - 2 * N ** 2 / 3 + 37 * N ** 3 / 96, N ** 2 / 48 + N ** 3 / 15, 17 * N ** 3 / 480], DELTA = [2 * N - 2 * N ** 2 / 3 - 2 * N ** 3, 7 * N ** 2 / 3 - 8 * N ** 3 / 5, 56 * N ** 3 / 15];

/** Mercator ngang (chuỗi Krüger) → kinh, vĩ độ trên cùng ellipsoid. */
function tmNguoc(x, y, kinhTuyen, k) {
  const xi = y / (k * AA), eta = (x - 500000) / (k * AA);
  let a = xi, b = eta;
  BETA.forEach((c, j) => { const m = 2 * (j + 1); a -= c * Math.sin(m * xi) * Math.cosh(m * eta); b -= c * Math.cos(m * xi) * Math.sinh(m * eta); });
  const chi = Math.asin(Math.sin(a) / Math.cosh(b));
  return [kinhTuyen + Math.atan2(Math.sinh(b), Math.cos(a)) * R2D, (chi + DELTA.reduce((s, c, j) => s + c * Math.sin(2 * (j + 1) * chi), 0)) * R2D];
}
// VN-2000 → WGS 84: bảy tham số Bộ Tài nguyên và Môi trường công bố (EPSG "VN-2000 to WGS 84 (2)", quy ước coordinate frame)
const S = D2R / 3600, [TX, TY, TZ, RX, RY, RZ, DS] = [-191.90441429, -39.30318279, -111.45032835, -0.00928836 * S, 0.01975479 * S, -0.00427372 * S, 0.252906278e-6];
function vn2000SangWgs84(lon, lat) {
  const l = lon * D2R, p = lat * D2R, n = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), X = n * Math.cos(p) * Math.cos(l), Y = n * Math.cos(p) * Math.sin(l), Z = n * (1 - E2) * Math.sin(p), k = 1 + DS;
  const x = TX + k * (X + RZ * Y - RY * Z), y = TY + k * (-RZ * X + Y + RX * Z), z = TZ + k * (RY * X - RX * Y + Z), r = Math.hypot(x, y);
  let f = Math.atan2(z, r * (1 - E2));
  for (let i = 0; i < 5; i++) f = Math.atan2(z + E2 * A / Math.sqrt(1 - E2 * Math.sin(f) ** 2) * Math.sin(f), r);
  return [Math.atan2(y, x) * R2D, f * R2D];
}

const MUI_3 = { 102: 5896, 103: 9205, 104: 9206, 104.5: 9207, 104.75: 9208, 105: 5897, 105.5: 9209, 105.75: 9210, 106: 9211, 106.25: 9212, 106.5: 9213, 107: 9214, 107.25: 9215, 107.5: 9216, 107.75: 5899, 108: 5898, 108.25: 9217, 108.5: 9218 };
const doPhut = d => `${Math.floor(d)}°${String(Math.round(d % 1 * 60)).padStart(2, '0')}′`;
const mui3 = k => ({ ma: `vn2000-${k}`, ten: `VN-2000, kinh tuyến trục ${doPhut(k)}`, epsg: MUI_3[k] ? [MUI_3[k]] : [], doi: (x, y) => vn2000SangWgs84(...tmNguoc(x, y, k, 0.9999)) });
/** Các hệ hỗ trợ: { ma, ten, epsg, doi(x Đông, y Bắc) → [kinh, vĩ], do?: toạ độ là độ }. */
export const HE = Object.freeze([
  { ma: 'wgs84', ten: 'Kinh độ, vĩ độ (WGS 84)', epsg: [4326, 4979], do: true, doi: (x, y) => [x, y] },
  { ma: 'vn2000', ten: 'Kinh độ, vĩ độ (VN-2000)', epsg: [4756, 4755], do: true, doi: vn2000SangWgs84 },
  ...Object.keys(MUI_3).map(Number).sort((a, b) => a - b).map(mui3),
  { ma: 'vn2000-mui48', ten: 'VN-2000, múi 6° số 48', epsg: [3405], doi: (x, y) => vn2000SangWgs84(...tmNguoc(x, y, 105, 0.9996)) },
  { ma: 'vn2000-mui49', ten: 'VN-2000, múi 6° số 49', epsg: [3406], doi: (x, y) => vn2000SangWgs84(...tmNguoc(x, y, 111, 0.9996)) },
  { ma: 'utm48', ten: 'UTM múi 48 (WGS 84)', epsg: [32648], doi: (x, y) => tmNguoc(x, y, 105, 0.9996) },
  { ma: 'utm49', ten: 'UTM múi 49 (WGS 84)', epsg: [32649], doi: (x, y) => tmNguoc(x, y, 111, 0.9996) },
  { ma: 'web', ten: 'Web Mercator', epsg: [3857, 900913, 102100], doi: (x, y) => [x / A * R2D, (2 * Math.atan(Math.exp(y / A)) - Math.PI / 2) * R2D] },
]);
export function layHe(ma) {
  const k = Number(/^vn2000-(1\d\d(?:\.\d+)?)$/.exec(ma)?.[1]), h = HE.find(x => x.ma === ma) ?? (k > 100 && k < 120 ? mui3(k) : null);
  if (!h) throw new Error(`không có hệ toạ độ "${ma}"`);
  return h;
}
/** Tên hệ ghi trong GeoJSON ('urn:ogc:def:crs:EPSG::32648', 'EPSG:4326', CRS84) → mã hệ | null (không ghi) ; ghi hệ lạ → Error. */
export function heTheoTen(ten) {
  if (!ten) return null;
  if (/CRS:?84$/i.test(ten)) return 'wgs84';
  const so = Number(/(\d+)$/.exec(ten)?.[1]), h = HE.find(x => x.epsg.includes(so));
  if (!h) throw new Error(`tệp dùng hệ toạ độ chưa hỗ trợ: ${ten}`);
  return h.ma;
}

/** Nội dung tệp .prj của Shapefile → mã hệ | null (không có gì); hệ lạ → Error nêu tên. */
export function hePrj(s) {
  if (!s?.trim()) return null;
  const so = k => Number(new RegExp(`PARAMETER\\["${k}",\\s*([-\\d.]+)`, 'i').exec(s)?.[1]), ten = /^\s*\w+\["([^"]+)"/.exec(s)?.[1] ?? s.slice(0, 60), vn = /VN[_ -]?2000|Viet[_ ]?nam[_ ]?2000/i.test(s), wgs = !vn && /WGS[_ ]?(19)?84/i.test(s);
  if (!/^\s*PROJ/i.test(s)) { if (vn || wgs) return vn ? 'vn2000' : 'wgs84'; } else if (/Mercator_Auxiliary_Sphere|Pseudo-Mercator|1SP/i.test(s)) return 'web';
  else {
    const k = so('central_meridian'), tyLe = so('scale_factor'), bu = so('false_easting');
    if (bu === 500000 && Math.abs(tyLe - 0.9996) < 1e-6 && (k === 105 || k === 111) && (vn || wgs)) return `${vn ? 'vn2000-mui' : 'utm'}${k === 105 ? 48 : 49}`;
    if (bu === 500000 && Math.abs(tyLe - 0.9999) < 1e-6 && vn) return layHe(`vn2000-${k}`).ma;
  }
  throw new Error(`tệp dùng hệ toạ độ chưa hỗ trợ: ${ten}`);
}

const VN = [101.5, 7.5, 118, 24]; // khung Việt Nam, kể cả biển đảo
const xaKm = ([a, b], [c, d]) => Math.hypot((a - c) * 111.32 * Math.cos((b + d) / 2 * D2R), (b - d) * 110.57);
/**
 * Đoán hệ toạ độ và thứ tự trục từ vài toạ độ mẫu: thử mọi hệ, lấy hệ cho dữ liệu rơi gần `tam` (tâm dự án) nhất. Múi 3 độ cạnh nhau lệch hơn 25 km nên với một khu
 * vài km thì không nhầm được. Không có `tam`: chỉ nhận kinh, vĩ độ. → { ma, daoTruc, cachKm, chac }
 */
export function tuNhan(mau, tam = null) {
  const giua = i => { const v = mau.map(p => p[i]).sort((a, b) => a - b); return v[v.length >> 1]; };
  if (!mau.length) return { ma: 'wgs84', daoTruc: false, cachKm: null, chac: false };
  const p = [giua(0), giua(1)], ds = [], laDo = (a, b) => Math.abs(a) <= 180 && Math.abs(b) <= 90;
  for (const h of HE) for (const daoTruc of [false, true]) {
    const q = daoTruc ? [p[1], p[0]] : p;
    if (h.ma === 'vn2000' || (laDo(...p) || laDo(p[1], p[0]) ? !h.do || !laDo(...q) : h.do)) continue; // kinh, vĩ độ VN-2000 lệch WGS 84 khoảng 200 m, nhìn số không phân biệt được: chỉ dùng khi tệp ghi rõ
    const [lon, lat] = h.doi(...q);
    if (Number.isFinite(lon) && laDo(lon, lat)) ds.push({ ma: h.ma, daoTruc, ll: [lon, lat], cachKm: tam ? xaKm([lon, lat], tam) : null });
  }
  if (!ds.length) return { ma: 'wgs84', daoTruc: false, cachKm: null, chac: false };
  if (tam) {
    ds.sort((a, b) => a.cachKm - b.cachKm);
    // VN-2000 múi 6° và UTM chỉ lệch nhau khoảng 220 m: gần ngang nhau thì tin VN-2000, là hệ bắt buộc của bản vẽ trong nước, nhưng để người dùng xem lại
    const [nhat] = ds, vn = nhat.ma.startsWith('utm') ? ds.find(d => d.ma === nhat.ma.replace('utm', 'vn2000-mui')) : null, chon = vn && vn.cachKm < nhat.cachKm + 0.5 ? vn : nhat;
    return { ma: chon.ma, daoTruc: chon.daoTruc, cachKm: Math.round(chon.cachKm * 10) / 10, chac: chon.cachKm < 12 && !vn };
  }
  const trong = d => d.ll[0] >= VN[0] && d.ll[0] <= VN[2] && d.ll[1] >= VN[1] && d.ll[1] <= VN[3], c = ds.filter(d => d.ma === 'wgs84'), t = c.find(trong) ?? c.find(d => !d.daoTruc) ?? ds.find(trong) ?? ds[0];
  return { ma: t.ma, daoTruc: t.daoTruc, cachKm: null, chac: t.ma === 'wgs84' };
}
