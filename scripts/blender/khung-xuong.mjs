// Đo "khung" nhà xưởng mẫu (nút factory_building_01 của models/factory_template_*.glb) cho bước dựng chi tiết bằng Blender
// (scripts/blender/dung-chi-tiet.py). Hàm THUẦN trên Document của @gltf-transform/core — không đọc/ghi tệp.
//   doKhung(doc, { mau }) → { mau, kieuMai: 'doc' | 'bang', tuong, mai, sang, cua, vatCan, cam, matTien }
//     tuong  { x0, x1, z0, z1, cao (đỉnh tường hai mặt ±x), dinh (đỉnh cao nhất) }
//     mai    'doc': { xNoc, yNoc, yDiem, x0, x1, z0, z1 } (nóc dọc trục z)   'bang': { y, x0, x1, z0, z1 }
//     sang   dải lấy sáng skylight [{ x0, x1, z0, z1 }]
//     cua    cửa cuốn [{ mat: '+x'|'-x'|'+z'|'-z', a0, a1 (dọc tường: z với ±x, x với ±z), cao, maiChe }]
//     vatCan vật cản trên mặt tường (cửa cuốn, cửa đi, mái che, kính glass_blue) [{ mat, vl, a0, a1, y0, y1 }]
//     cam    vùng cấm trên mái (nút *rooftop* / *mep*) [{ x0, x1, z0, z1 }]
//     matTien mặt có nhiều cửa đi door_dark nhất (không có → '-z')
// Toạ độ: hệ cục bộ của factory_building_01 (glTF, Y lên, mét), làm tròn cm. Bỏ qua các nút chi tiết đã ghép (TIEN_TO).
// Mái không phải "hai mái dốc, nóc dọc trục z" hay "mái bằng" → ném lỗi "mái lạ" (không đoán).
export const TEN_XUONG = 'factory_building_01';
export const TIEN_TO = 'factory_building_01_details_';
const MAT = ['+x', '-x', '+z', '-z'];
const r2 = v => Math.round(v * 100) / 100 || 0;

export function nutXuong(doc) {
  const n = doc.getRoot().listNodes().find(x => x.getName() === TEN_XUONG);
  if (!n) throw new Error(`không có nút ${TEN_XUONG}`);
  return n;
}

const nhan = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

function hop(pts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
  return { min, max };
}

/** Primitive dưới các nút con trực tiếp của xưởng (trừ chi tiết): { nut, vl, pts (hệ xưởng), tris: [[i, j, k]…] }. */
function layHinh(xuong) {
  const out = [];
  for (const c of xuong.listChildren()) {
    if (c.getName().startsWith(TIEN_TO) || !c.getMesh()) continue;
    const m = c.getMatrix();
    for (const p of c.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), v = [0, 0, 0], pts = [];
      for (let i = 0; i < pos.getCount(); i++) pts.push(nhan(m, pos.getElement(i, v)));
      const idx = p.getIndices() ? Array.from(p.getIndices().getArray()) : pts.map((_, i) => i);
      const tris = [];
      for (let i = 0; i + 2 < idx.length; i += 3) tris.push([idx[i], idx[i + 1], idx[i + 2]]);
      out.push({ nut: c.getName(), vl: p.getMaterial()?.getName() ?? '', pts, tris });
    }
  }
  return out;
}

/** Gộp tam giác của các primitive thành các hộp rời nhau (hộp bao chạm nhau trong `tol` m thì gộp). Sắp theo x, z, y. */
export function cumHop(prims, tol = 0.05) {
  let hs = [];
  for (const p of prims) for (const t of p.tris) hs.push(hop(t.map(i => p.pts[i])));
  for (let doi = true; doi;) {
    doi = false;
    const moi = [];
    for (const h of hs) {
      const g = moi.find(k => [0, 1, 2].every(a => k.min[a] <= h.max[a] + tol && h.min[a] <= k.max[a] + tol));
      if (g) {
        for (let a = 0; a < 3; a++) { g.min[a] = Math.min(g.min[a], h.min[a]); g.max[a] = Math.max(g.max[a], h.max[a]); }
        doi = true;
      } else moi.push({ min: [...h.min], max: [...h.max] });
    }
    hs = moi;
  }
  return hs.sort((a, b) => a.min[0] - b.min[0] || a.min[2] - b.min[2] || a.min[1] - b.min[1]);
}

/** Khoảng cách từ mặt phẳng `p` tới đoạn [lo, hi] (0 nếu đoạn cắt qua mặt phẳng). */
const kcPhang = (lo, hi, p) => (lo <= p && p <= hi ? 0 : Math.min(Math.abs(lo - p), Math.abs(hi - p)));
const chong = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * Mặt tường mà hộp dán vào: với mỗi mặt lấy khoảng cách từ mặt phẳng tường tới hộp theo phương pháp tuyến (0 nếu hộp
 * cắt qua mặt phẳng), chỉ xét mặt khi hộp phủ lên bề rộng mặt tường > 1 cm; khoảng cách ≤ tol. Chọn khoảng cách nhỏ nhất,
 * hoà thì chọn mặt có phương pháp tuyến là chiều mỏng nhất của hộp. Không có → null.
 */
function matGan(h, t, tol) {
  const ung = [];
  for (const [mat, a, p, [b0, b1]] of [['+x', 0, t.x1, [t.z0, t.z1]], ['-x', 0, t.x0, [t.z0, t.z1]], ['+z', 2, t.z1, [t.x0, t.x1]], ['-z', 2, t.z0, [t.x0, t.x1]]]) {
    const doc = 2 - a; // trục dọc theo mặt tường (z với ±x, x với ±z)
    if (chong(h.min[doc], h.max[doc], b0, b1) <= 0.01) continue;
    const d = kcPhang(h.min[a], h.max[a], p);
    if (d <= tol) ung.push({ mat, d: Math.round(d * 1e6), mong: h.max[a] - h.min[a] });
  }
  ung.sort((u, v) => u.d - v.d || u.mong - v.mong);
  return ung[0]?.mat ?? null;
}
const doan = (h, mat) => (mat === '+x' || mat === '-x' ? [r2(h.min[2]), r2(h.max[2])] : [r2(h.min[0]), r2(h.max[0])]);

export function doKhung(doc, { mau = '' } = {}) {
  const xuong = nutXuong(doc);
  const hinh = layHinh(xuong);
  const theoVl = re => hinh.filter(p => re.test(p.vl));
  const ptsTuong = theoVl(/^panel_wall$/).flatMap(p => p.pts);
  if (!ptsTuong.length) throw new Error(`${mau}: không thấy tường panel_wall`);
  const ht = hop(ptsTuong);
  const [x0, , z0] = ht.min, [x1, , z1] = ht.max;
  const matDoc = ptsTuong.filter(p => Math.abs(p[0] - x0) < 0.05 || Math.abs(p[0] - x1) < 0.05);
  const tuong = { x0: r2(x0), x1: r2(x1), z0: r2(z0), z1: r2(z1), cao: r2(Math.max(...matDoc.map(p => p[1]))), dinh: r2(ht.max[1]) };

  const ptsMai = theoVl(/^roof_white$/).flatMap(p => p.pts);
  if (!ptsMai.length) throw new Error(`${mau}: không thấy mái roof_white`);
  const hm = hop(ptsMai);
  let kieuMai, mai;
  if (hm.max[1] - hm.min[1] < 0.05) {
    kieuMai = 'bang';
    mai = { y: r2(hm.min[1]), x0: r2(hm.min[0]), x1: r2(hm.max[0]), z0: r2(hm.min[2]), z1: r2(hm.max[2]) };
  } else {
    const noc = ptsMai.filter(p => p[1] > hm.max[1] - 0.01), thap = ptsMai.filter(p => p[1] < hm.min[1] + 0.01);
    const xs = noc.map(p => p[0]), zs = noc.map(p => p[2]);
    if (Math.max(...xs) - Math.min(...xs) > 0.05) throw new Error(`${mau}: mái lạ — nóc không chạy dọc trục z`);
    if (Math.max(...zs) - Math.min(...zs) < 0.9 * (hm.max[2] - hm.min[2])) throw new Error(`${mau}: mái lạ — nóc không chạy hết chiều dài`);
    if (!thap.every(p => Math.abs(p[0] - hm.min[0]) < 0.05 || Math.abs(p[0] - hm.max[0]) < 0.05)) throw new Error(`${mau}: mái lạ — mép thấp không nằm ở hai mép x`);
    if (!thap.some(p => Math.abs(p[0] - hm.min[0]) < 0.05) || !thap.some(p => Math.abs(p[0] - hm.max[0]) < 0.05)) throw new Error(`${mau}: mái lạ — mép thấp chỉ có ở một bên (mái một dốc)`);
    if (!(hm.min[0] + 1 < xs[0] && xs[0] < hm.max[0] - 1)) throw new Error(`${mau}: mái lạ — nóc không nằm giữa hai mép x`);
    if (ptsMai.length !== noc.length + thap.length) throw new Error(`${mau}: mái lạ — có đỉnh giữa nóc và mép (nhiều nhịp/răng cưa)`);
    kieuMai = 'doc';
    mai = { xNoc: r2(xs[0]), yNoc: r2(hm.max[1]), yDiem: r2(hm.min[1]), x0: r2(hm.min[0]), x1: r2(hm.max[0]), z0: r2(hm.min[2]), z1: r2(hm.max[2]) };
  }

  const sang = cumHop(theoVl(/^skylight$/)).map(h => ({ x0: r2(h.min[0]), x1: r2(h.max[0]), z0: r2(h.min[2]), z1: r2(h.max[2]) }));

  const maiChe = cumHop(hinh.filter(p => p.vl === 'panel_grey' && /openings/.test(p.nut) && Math.min(...p.pts.map(q => q[1])) > 3));
  const vatCan = [];
  const themVatCan = (hops, vl, tol) => {
    for (const h of hops) {
      const mat = matGan(h, tuong, tol);
      if (mat) { const [a0, a1] = doan(h, mat); vatCan.push({ mat, vl, a0, a1, y0: r2(h.min[1]), y1: r2(h.max[1]) }); }
    }
  };
  const cuaCuon = cumHop(theoVl(/^shutter$/));
  themVatCan(cuaCuon, 'shutter', 0.6);
  themVatCan(cumHop(theoVl(/^door_dark$/)), 'door_dark', 0.6);
  themVatCan(maiChe, 'panel_grey', 0.6);
  themVatCan(cumHop(theoVl(/^glass_blue$/)), 'glass_blue', 1.5);

  const cua = [];
  for (const h of cuaCuon) {
    const mat = matGan(h, tuong, 0.6);
    if (!mat) continue;
    const [a0, a1] = doan(h, mat);
    const che = maiChe.some(m => matGan(m, tuong, 0.6) === mat && (([b0, b1]) => b0 < a1 && a0 < b1)(doan(m, mat)));
    cua.push({ mat, a0, a1, cao: r2(h.max[1]), maiChe: che });
  }

  const cam = [...new Set(hinh.filter(p => /rooftop|mep/i.test(p.nut)).map(p => p.nut))].map(nut => {
    const h = hop(hinh.filter(p => p.nut === nut).flatMap(p => p.pts));
    return { x0: r2(h.min[0]), x1: r2(h.max[0]), z0: r2(h.min[2]), z1: r2(h.max[2]) };
  });

  const dem = Object.fromEntries(MAT.map(m => [m, vatCan.filter(v => v.vl === 'door_dark' && v.mat === m).length]));
  const best = MAT.reduce((a, b) => (dem[b] > dem[a] ? b : a), '-z');
  const matTien = dem[best] > 0 ? best : '-z';

  return { mau, kieuMai, tuong, mai, sang, cua, vatCan, cam, matTien };
}
