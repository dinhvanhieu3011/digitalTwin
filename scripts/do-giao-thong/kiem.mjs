// Kiểm số liệu giao thông thiết kế (spec 7.9), độc lập với logic lọc của bộ dựng: dùng thẳng đa giác nước / hào / cỏ giữa của
// buildEngineModel. Chạy từ gốc dự án: node scripts/do-giao-thong/kiem.mjs [duAn] [thư mục dữ liệu]. Thoát mã 1 nếu sai.
//  (a) số đơn vị nguồn lớp cay-den có (x, y) trong M.osm.waterAreas (trừ hồ bơi) ∪ kênh giữa đường (r.kenhGiua) = 0;
//  (b) tổng diện tích tam giác mesh 'Đường thiết kế' có trọng tâm trong M.daiGiua.nuoc ∪ kênh giữa đường < 1 m²;
//  (d) (áp cả lô cây xanh chuyên dụng, loai 'cxcd') không có điểm nước (osm.waterAreas mà bộ dựng truyền cho composeStatic) nằm trong lô kênh giữa đường mà ngoài viên thuốc k.vien (lưới 1 m;
//      bỏ điểm trong hào trục chính M.daiGiua.nuoc — hào chồng lên lô là nước hợp lệ — và điểm cách mép lô < 0,5 m, nơi mảnh nước của lô kề chạm mép);
//  (e) không có điểm nước (osm.waterAreas bộ dựng truyền cho composeStatic) nằm trong M.gonHao (hành lang ±12 m quanh hào trục chính trừ hào; lưới 1 m);
//  (d) áp theo k.rings của mục nối (loai 'noi', spec 7.9 điểm 4e: viên thuốc liên tục, khe thuộc rings).
//  (c) meta.giaoThong.khoetLoi === 0 trong meta.json của bản tile hiện hành.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createStore } from '../../server/store.mjs';
import { engineSources } from '../../server/tiles/layer-sources.mjs';
import { docGiaoThong } from '../../server/tiles/layer-giao-thong.mjs';
import { docHaTang } from '../../server/tiles/ha-tang-doc.mjs';
import { cayDenIfcSources } from '../../server/tiles/layer-cay-den-ifc.mjs';
import { docCaoDoLo, bangCaoDoLo } from '../../server/tiles/publish.mjs';
import { pointInPolygon, distToSegment } from '../../src/geo.js';

const duAn = process.argv[2] ?? 'songkhoai';
const dataRoot = process.argv[3] ?? 'data';
const store = createStore(dataRoot);
const canh = await store.readCanh(duAn);
const fc = await docGiaoThong(dataRoot, duAn);
if (!fc) { console.error('thiếu ifc/giao-thong-thiet-ke.json'); process.exit(1); }
const caoDoGoc = canh.duAn?.ifc?.caoDoGoc ?? 0;
const haTang = await docHaTang(dataRoot, duAn);
const cdl = await docCaoDoLo(dataRoot, duAn);
// đúng tuỳ chọn của publish.mjs → buildEngineLayers (engineBuildings false, cayUocTinh true)
const r = engineSources(canh, {
  engineBuildings: false, giaoThong: { fc, caoDoGoc }, cayDenIfc: cayDenIfcSources(haTang, { caoDoGoc }),
  caoDoLo: bangCaoDoLo(cdl, canh.lo, caoDoGoc), cayUocTinh: true,
});
const { M } = r;

const vung = (rings) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of rings[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { rings, x0, y0, x1, y1 };
};
const trong = (list, x, y) => list.some(a => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && pointInPolygon(x, y, a.rings));

// (a)
const kenh = r.kenhGiua.flatMap(k => k.vung ?? (k.vien ? [k.vien] : k.rings)).filter(rings => rings?.[0]?.length).map(vung);
const nuoc = [...r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length).map(w => vung(w.rings)), ...kenh];
let tongCayDen = 0, trongNuoc = 0;
for (const s of r.sources['cay-den'] ?? []) for (const u of s.units) { tongCayDen++; if (trong(nuoc, u.x, u.y)) trongNuoc++; }

// (d)
const nuocThuc = r.osm.waterAreas.filter(w => !w.pool && w.rings?.[0]?.length).map(w => vung(w.rings));
let thua = 0, mauKenh = 0;
for (const k of r.kenhGiua) {
  if (!k.vien) continue;
  const vien = [vung(k.vien)], haoChinh = M.daiGiua.nuoc.filter(rs => rs?.[0]?.length).map(vung);
  const gan = (x, y) => k.rings.some(p => p.some(rg => rg.some((a, i) => distToSegment(x, y, a[0], a[1], rg[(i + 1) % rg.length][0], rg[(i + 1) % rg.length][1]) < 0.5)));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of k.rings) for (const [x, y] of p[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (let x = x0 + 0.5; x < x1; x++) for (let y = y0 + 0.5; y < y1; y++) {
    if (!k.rings.some(p => pointInPolygon(x, y, p))) continue;
    if (trong(vien, x, y) || trong(haoChinh, x, y) || gan(x, y)) continue;
    mauKenh++;
    if (trong(nuocThuc, x, y)) thua++;
  }
}

// (e)
let eThua = 0, eMau = 0;
for (const poly of M.gonHao ?? []) {
  const rings = poly.map(rg => rg.slice(0, -1));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of rings[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (let x = Math.ceil(x0) + 0.5; x < x1; x++) for (let y = Math.ceil(y0) + 0.5; y < y1; y++) {
    if (!pointInPolygon(x, y, rings)) continue;
    eMau++;
    if (trong(nuocThuc, x, y)) eThua++;
  }
}

// (b)
const hao = [...M.daiGiua.nuoc.filter(rings => rings?.[0]?.length).map(vung), ...kenh];
const duong = (r.sources['duong-nuoc'] ?? []).find(s => s.name === 'Đường thiết kế');
let dtTrongHao = 0, soTamGiac = 0;
if (duong) {
  const pos = duong.build(duong.units)[0].geometry.getAttribute('position');
  for (let i = 0; i + 2 < pos.count; i += 3) {
    soTamGiac++;
    const ax = pos.getX(i), ay = -pos.getZ(i), bx = pos.getX(i + 1), by = -pos.getZ(i + 1), cx = pos.getX(i + 2), cy = -pos.getZ(i + 2);
    if (trong(hao, (ax + bx + cx) / 3, (ay + by + cy) / 3)) dtTrongHao += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
  }
}

// (c)
const tilesDir = path.join(dataRoot, 'tiles', duAn);
const { rev } = JSON.parse(await fs.readFile(path.join(tilesDir, 'hien-hanh.json'), 'utf8'));
const meta = JSON.parse(await fs.readFile(path.join(tilesDir, `v${rev}`, 'meta.json'), 'utf8'));
const khoetLoi = meta.giaoThong?.khoetLoi;

console.log(`bản tile hiện hành: v${rev}`);
console.log(`(a) đơn vị cay-den trong nước: ${trongNuoc} / ${tongCayDen} (${nuoc.length} vùng nước)`);
console.log(`kênh giữa đường: ${r.kenhGiua.length} lô (${r.kenhGiua.filter(k => k.loai === 'cxcd').length} cây xanh chuyên dụng: ${r.kenhGiua.filter(k => k.loai === 'cxcd').map(k => k.ma).join(', ')}; kênh: ${r.kenhGiua.filter(k => k.loai !== 'cxcd').map(k => k.ma).join(', ')}), bo tròn ${r.kenhGiua.filter(k => k.vien).length}`);
const noi = r.kenhGiua.filter(k => k.loai === 'noi');
console.log(`nối hào (điểm 4e): ${r.thongKeGiaoThong.kenhNoi} khe nối, ${noi.length} hào liền: ${noi.map(k => k.ma).join(' | ')}`);
console.log(`(d) điểm nước ngoài viên thuốc trong lô kênh: ${thua} / ${mauKenh} điểm mẫu 1 m`);
console.log(`(e) điểm nước trong gonHao (${(M.gonHao ?? []).length} mảnh): ${eThua} / ${eMau} điểm mẫu 1 m`);
console.log(`(b) diện tích tam giác 'Đường thiết kế' trọng tâm trong hào: ${dtTrongHao.toFixed(3)} m² / ${soTamGiac} tam giác (${hao.length} hào + kênh giữa)`);
console.log(`(c) meta.giaoThong.khoetLoi: ${khoetLoi}`);
const sai = [];
if (trongNuoc !== 0) sai.push('(a)');
if (thua !== 0) sai.push('(d)');
if (eThua !== 0) sai.push('(e)');
if (!duong || !(dtTrongHao < 1)) sai.push('(b)');
if (khoetLoi !== 0) sai.push('(c)');
if (sai.length) { console.error(`SAI: ${sai.join(' ')}`); process.exit(1); }
console.log('ĐẠT');
