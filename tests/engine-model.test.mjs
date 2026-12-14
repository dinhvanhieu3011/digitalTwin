// Gói /canh → đầu vào bộ dựng cảnh OSM-app (src/saban/engine-model.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { buildEngineModel, lotsWithModels, catOf, keepOsmRoad, linkDeadEnds, waterHit } from '../src/saban/engine-model.js';
import { planLandUse, roadsFromLines } from '../src/landuse.js';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { parseOSM } from '../src/osm.js';
import { pointInPolygon } from '../src/geo.js';

const FIX = fileURLToPath(new URL('./fixtures/saban/du-an/mau/', import.meta.url));
const REAL = fileURLToPath(new URL('../data/du-an/songkhoai/', import.meta.url));
async function canhMau() {
  const r = async f => JSON.parse(await fs.readFile(FIX + f, 'utf8'));
  const duAn = await r('du-an.json'), lo = await r('lo.json'), nen = await r('nen.json');
  return { duAn: { ...duAn, id: 'mau' }, lo: lo.lo ?? lo, nen, congTrinh: [], thuVien: [] };
}

test('catOf: phanLop QHCT → loại đất landuse', () => {
  assert.equal(catOf({ chiTieu: { phanLop: 'DAT_SX_Congnghiep_HT' } }), 'industrial');
  assert.equal(catOf({ chiTieu: { phanLop: 'DAT_KHAC_Honuoc_HT' } }), 'water');
  assert.equal(catOf({ chiTieu: { phanLop: 'DAT_HTXH_CayxanhCC_HT' } }), 'green');
});

test('buildEngineModel: lô CN sinh xưởng mái dốc; lô có GLB chỉ trải nền; công trình khảo sát trong lô có GLB bị bỏ', async () => {
  const canh = await canhMau();
  const a = buildEngineModel(canh, { density: 0.8 });
  const cn = canh.lo.filter(l => catOf(l) === 'industrial').map(l => l.ma);
  const sheds = a.buildings.filter(b => b.kind === 'factory' && b.roofShape === 'gabled');
  assert.ok(sheds.length >= 1, 'có xưởng mái dốc');
  assert.ok(a.areaRing.length >= 3 && a.osm.roads.length >= 0);
  // bỏ qua lô CN đầu tiên (có GLB)
  const skipMa = cn[0];
  const b = buildEngineModel(canh, { density: 0.8, skipLots: new Set([skipMa]) });
  assert.ok(!b.buildings.some(x => x.lot === skipMa), `lô ${skipMa} không còn nhà ước tính`);
  assert.ok(b.buildings.length < a.buildings.length);
  // khảo sát: một nhà ở tâm lô bị bỏ qua → không dựng
  const lot = canh.lo.find(l => l.ma === skipMa), ring = lot.geom.type === 'Polygon' ? lot.geom.coordinates[0] : lot.geom.coordinates[0][0];
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length, d = 0.00004;
  const f = { type: 'Feature', properties: { nhom: 'nha', loai: 'xuong', lo: skipMa, cao_uoc_m: 12, mau_mai: '#3f86d6' }, geometry: { type: 'Polygon', coordinates: [[[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d], [cx - d, cy - d]]] } };
  const c = buildEngineModel(canh, { surveyed: [f], skipLots: new Set([skipMa]) });
  assert.equal(c.surveyedUsed, 0);
  const e = buildEngineModel(canh, { surveyed: [f] });
  assert.equal(e.surveyedUsed, 1);
  const s = e.buildings.filter(x => x.source === 'survey');
  assert.equal(s.length, 1);
  assert.equal(s[0].roofColor, '#3f86d6');
  assert.equal(s[0].height, 12);
  assert.ok(!e.buildings.some(x => x.source === 'plan' && x.lot === skipMa), 'lô có khảo sát: không sinh xưởng ước tính');
});

test('lotsWithModels: lô chính của chỗ đặt mẫu cong-trinh (không chờ đặt)', () => {
  const canh = {
    lo: [{ id: 'l1', ma: 'CN-01' }, { id: 'l2', ma: 'CN-02' }, { id: 'l3', ma: 'CX-01' }],
    thuVien: [{ id: 'm1', loai: 'cong-trinh' }, { id: 'm2', loai: 'cay' }],
    congTrinh: [{ moHinh: 'm1', lo: ['l1'] }, { moHinh: 'm2', lo: ['l3'] }, { moHinh: 'm1', lo: ['l2'], trangThai: 'cho-dat' }],
  };
  assert.deepEqual([...lotsWithModels(canh)], ['CN-01']);
});

// ---- mạng đường sa bàn (buildRoadNet) ghép vào buildEngineModel
const segDist = (P, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((P[0] - a[0]) * dx + (P[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(P[0] - a[0] - t * dx, P[1] - a[1] - t * dy);
};
const lineDist = (P, pts) => { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(P, pts[i - 1], pts[i])); return d; };

test('buildEngineModel: đường từ buildRoadNet — roadnet.stats, chỉ đường quy hoạch (fixture không có OSM), nhà không đè lòng đường', async () => {
  const canh = await canhMau();
  const a = buildEngineModel(canh, { density: 0.8 });
  assert.ok(a.roadnet && a.roadnet.edges >= 1, 'có roadnet.edges');
  assert.ok(Number.isFinite(a.roadnet.ms));
  assert.ok(a.osm.roads.length >= 1);
  assert.equal(a.osm.roads.filter(r => !r.planned).length, 0, 'fixture không có osmDuong → không có đường OSM');
  const drawn = a.osm.roads.filter(r => !r.connector);
  for (const b of a.buildings) for (const r of drawn) {
    assert.ok(lineDist(b.c, r.pts) >= r.width / 2, `nhà ${b.id} có tâm trên lòng đường ${r.id}`);
  }
});

test('buildEngineModel: osm.junctions giữ nguyên rings của ngã giao buildRoadNet', async () => {
  // fixture chỉ có một tim: thêm tim cắt ngang (bắc–nam) để có ngã tư
  const canh = await canhMau();
  canh.nen.duong.features.push({ type: 'Feature', properties: { logioi: 20 },
    geometry: { type: 'LineString', coordinates: [[106.8105, 20.973], [106.8105, 20.977]] } });
  const a = buildEngineModel(canh);
  assert.ok(a.osm.roads.some(r => r.connector), 'có đoạn nối qua ngã giao (từ buildRoadNet)');
  const net = a.osm.junctions.filter(j => !j.osm);
  assert.equal(net.length, a.roadnet.junctions);
  assert.ok(net.length >= 1);
  for (const j of net) assert.ok(Array.isArray(j.rings) && j.rings.length >= 1, `ngã giao ${j.id} có rings`);
});

test('buildEngineModel: dải hiện trạng nước → thêm mặt nước', async () => {
  const canh = await canhMau();
  const a = buildEngineModel(canh);
  canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-3, 3] }] };
  const b = buildEngineModel(canh);
  assert.ok(b.osm.waterAreas.length >= a.osm.waterAreas.length + 1, `${b.osm.waterAreas.length} vs ${a.osm.waterAreas.length}`);
  // dải giữa cho bộ dựng tile (khoét khỏi mặt đường IFC): hào = net.waters, cỏ = net.greens; hè roadnet gắn nguon
  assert.ok(b.daiGiua.nuoc.length >= 1);
  for (const rings of [...b.daiGiua.nuoc, ...b.daiGiua.co]) assert.ok(Array.isArray(rings) && rings[0].length >= 3);
  assert.ok(a.daiGiua.nuoc.length < b.daiGiua.nuoc.length || a.daiGiua.nuoc.length === 0);
});

// trục chính tổng hợp (lộ giới 103, hai lòng ±32, hào ±26) + nhánh Bắc → một ngã giao quanh (0, 0) m cục bộ
async function canhTrucHao(hien) {
  const canh = await canhMau();
  const pj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
  const ln = (pts, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: pts.map(([x, y]) => pj.toLL(x, y)) } });
  canh.nen.duong.features = [ln([[-200, 0], [200, 0]], { logioi: 103 }), ln([[0, 0], [0, 150]], { logioi: 20 }), ln([[0, -150], [0, 0]], { logioi: 20 })];
  canh.nen.longDuong = [1.5, 16.2, 17.2, 26, 27, 37.5].flatMap(y => [y, -y]).map(y => ln([[-210, y], [210, y]]));
  canh.nen.longDuong.push(ln([[-4, 37.5], [-4, 160]]), ln([[4, 37.5], [4, 160]]), ln([[-4, -160], [-4, -37.5]]), ln([[4, -160], [4, -37.5]]));
  canh.nen.nuoc = { type: 'FeatureCollection', features: [] };
  canh.lo = [];
  canh.duAn.hienTrang = { dai: [{ tim: 0, loai: 'nuoc', lech: [-26, 26] }], ...hien };
  return canh;
}

test('buildEngineModel: hienTrang.haoLien — hào liền qua ngã giao trong hộp; vungBoNuoc thắng haoLien', async () => {
  const mk = async hien => buildEngineModel(await canhTrucHao(hien));
  const a = await mk({});
  assert.ok(a.osm.junctions.some(x => !x.osm), 'có ngã giao roadnet');
  const inW = (M, ws) => ws.some(rs => pointInPolygon(0, 0, rs));
  assert.ok(!inW(a, a.osm.waterAreas.map(w => w.rings)), 'mặc định: tâm ngã giao không có nước');
  const box = [-40, -40, 40, 40];
  const b = await mk({ haoLien: [box] });
  assert.ok(inW(b, b.osm.waterAreas.map(w => w.rings)), 'haoLien: tâm ngã giao có nước');
  assert.ok(inW(b, b.daiGiua.nuoc), 'haoLien: có trong daiGiua.nuoc');
  assert.ok(b.daiGiua.nuoc.length >= 1);
  const c = await mk({ haoLien: [box], vungBoNuoc: [[-5, -5, 5, 5]] });
  assert.ok(!inW(c, c.osm.waterAreas.map(w => w.rings)), 'vungBoNuoc phủ cùng chỗ → không nước');
  assert.ok(!inW(c, c.daiGiua.nuoc));
});

test('buildEngineModel: hào nước bo nửa tròn ở mọi đầu mút (không góc vuông) — kể cả đầu cắt ở hộp vungBoNuoc', async () => {
  const canh = await canhTrucHao({ vungBoNuoc: [[-40, -40, 40, 40]] });
  const a = buildEngineModel(canh);
  const r = 26, off = r - 0.5;
  const inW = (x, y) => a.daiGiua.nuoc.some(rs => pointInPolygon(x, y, rs));
  assert.ok(a.daiGiua.nuoc.length >= 2, 'hai mảnh hào hai bên hộp');
  // đầu mỗi mảnh gần hộp: trạm đầu = ±40 (tim y = 0, lệch tâm 0)
  for (const sgn of [1, -1]) {
    const xe = sgn * 40; // mép hộp, hướng vào mảnh là sgn * (+1)
    const vao = (d, y) => inW(xe + sgn * d, y);
    // gần mép: +r+0,5 vẫn là đầu tròn → điểm góc (0,5 từ đầu, lệch ±(r-0,5)) KHÔNG nước
    assert.ok(!vao(0.5, off) && !vao(0.5, -off), `đầu ${sgn} còn góc vuông`);
    // tâm nửa tròn cách đầu r: tại đó lệch ±(r-0,5) nằm trong nước
    assert.ok(vao(r, off) && vao(r, -off), `đầu ${sgn}: thân hào thiếu nước`);
    assert.ok(vao(0.5, 0), `đầu ${sgn}: đỉnh nửa tròn`);
  }
  const b = buildEngineModel(await canhTrucHao({}));
  assert.ok(b.daiGiua.nuoc.length >= 1);
  // không hienTrang.dai → không đổi gì
  const c = await canhTrucHao({}); c.duAn.hienTrang = {};
  assert.equal(buildEngineModel(c).daiGiua.nuoc.length, 0);
});

test('buildEngineModel: vỉa hè / dải bê tông của roadnet trong osm.greens mang nguon "roadnet"', async () => {
  const canh = await canhMau();
  canh.nen.duong.features.push({ type: 'Feature', properties: { logioi: 20 }, geometry: { type: 'LineString', coordinates: [[106.8105, 20.973], [106.8105, 20.977]] } });
  const a = buildEngineModel(canh);
  const paved = a.osm.greens.filter(g => g.kind === 'paved' && (g.color === '#cfccc4' || g.color === '#b9b6ae'));
  assert.ok(paved.length >= 1, 'có vỉa hè roadnet');
  for (const g of paved) assert.equal(g.nguon, 'roadnet');
  assert.ok(a.osm.greens.some(g => g.nguon !== 'roadnet'), 'mảng xanh nguồn khác không bị gắn nhãn');
});

test('keepOsmRoad: đường quốc lộ/tỉnh lộ giữ; đường làng ngoài ranh bỏ; trong ranh giữ — theo CHIỀU DÀI, lỗ tính là ngoài', () => {
  const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ranh = [[sq(0, 0, 100, 100), sq(40, 40, 60, 60)], [sq(300, 0, 400, 100)]]; // 2 phần, phần đầu có lỗ
  const far = [[1000, 1000], [1200, 1000]];
  assert.equal(keepOsmRoad({ kind: 'primary', pts: far }, ranh), true);
  assert.equal(keepOsmRoad({ kind: 'trunk_link', pts: far }, ranh), true);
  assert.equal(keepOsmRoad({ kind: 'residential', pts: far }, ranh), false);
  assert.equal(keepOsmRoad({ kind: 'residential', pts: [[10, 10], [30, 10], [90, 20]] }, ranh), true, 'trong ranh');
  assert.equal(keepOsmRoad({ kind: 'residential', pts: [[310, 50], [390, 50]] }, ranh), true, 'trong phần ranh thứ hai');
  // nửa trong / nửa ngoài: phần trong 20 m (2 đỉnh), phần ngoài 60 m (đỉnh dày mỗi 2 m) → theo chiều dài 25% → bỏ
  const half = [[80, 50], [100, 50]];
  for (let x = 102; x <= 160; x += 2) half.push([x, 50]);
  assert.equal(keepOsmRoad({ kind: 'residential', pts: half }, ranh), false, '25% chiều dài trong ranh');
  // trong ranh 90 m (đỉnh thưa), ngoài 20 m (đỉnh mỗi 1 m — đa số đỉnh ở ngoài) → ≈ 82% chiều dài trong → giữ
  const most = [[10, 20], [90, 20]];
  for (let x = 91; x <= 120; x += 1) most.push([x, 20]);
  assert.equal(keepOsmRoad({ kind: 'residential', pts: most }, ranh), true, 'phần lớn chiều dài trong ranh');
  assert.equal(keepOsmRoad({ kind: 'residential', pts: [[42, 50], [58, 50]] }, ranh), false, 'trong lỗ của ranh');
  assert.equal(keepOsmRoad({ kind: 'residential', pts: [[10, 10], [90, 10]] }, []), false, 'không có ranh');
});

test('keepOsmRoad: đường làng ≥ 25% chiều dài trên nước bỏ; ít nước giữ; đường cấp lớn luôn giữ; nước dạng hàm hit', () => {
  const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ranh = [[sq(0, 0, 1000, 1000)]];
  const song = [[sq(400, 0, 700, 1000)]]; // lô sông rộng 300 m
  const wet = { kind: 'residential', pts: [[100, 500], [900, 500]] };     // 300 / 800 = 37,5% trên nước
  const dry = { kind: 'residential', pts: [[100, 500], [450, 500]] };     // 50 / 350 ≈ 14%
  assert.equal(keepOsmRoad(wet, ranh), true, 'không truyền nước → như cũ');
  assert.equal(keepOsmRoad(wet, ranh, song), false, 'phần lớn trên lô sông');
  assert.equal(keepOsmRoad(dry, ranh, song), true, 'chạm nước ít');
  assert.equal(keepOsmRoad({ ...wet, kind: 'tertiary' }, ranh, song), true, 'cấp lớn luôn giữ');
  assert.equal(keepOsmRoad(wet, ranh, waterHit(song)), false, 'hàm hit dựng sẵn');
});

test('planLandUse: không truyền roads → vẫn dựng đường từ roadLines như cũ; truyền roads → dùng thẳng', async () => {
  const canh = await canhMau();
  const proj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
  const osm = parseOSM({ elements: [] }, proj, [[-5000, -5000], [5000, -5000], [5000, 5000], [-5000, 5000]]);
  const roadLines = canh.nen.duong.features;
  const base = { parcels: [], proj, areaRing: [[-5000, -5000], [5000, -5000], [5000, 5000], [-5000, 5000]], osm, realBuildings: [], seed: 1, density: 0.5 };
  const p1 = planLandUse({ ...base, roadLines });
  const lr = roadsFromLines(roadLines, proj);
  assert.ok(p1.roads.length > 0 && Array.isArray(p1.junctions));
  assert.deepEqual(p1.roads, lr.roads);
  assert.deepEqual(p1.junctions, lr.junctions);
  const mine = [{ id: 'x', pts: [[0, 0], [10, 0]], width: 8, planned: true }];
  const p2 = planLandUse({ ...base, roadLines, roads: mine, junctions: null });
  assert.equal(p2.roads, mine);
  assert.deepEqual(p2.junctions, []);
});

test('buildEngineModel: dữ liệu thật Sông Khoai (bỏ qua nếu thiếu)', { skip: !existsSync(REAL) }, async () => {
  const D = REAL, r = async f => JSON.parse(await fs.readFile(D + f, 'utf8'));
  const duAn = await r('du-an.json'), nen = await r('nen.json'), lo = await r('lo.json');
  const M = buildEngineModel({ duAn: { ...duAn, id: 'songkhoai' }, nen, lo: lo.lo ?? lo, congTrinh: [], thuVien: [] });
  assert.ok(M.roadnet.junctions >= 8, `junctions ${M.roadnet.junctions}`);
  assert.ok(M.osm.roads.length > 20);
  assert.ok(M.buildings.length > 0);
  assert.equal(M.osm.roads.filter(r => !r.planned && !r.connector).length, 0, 'mặc định không vẽ đường OSM (ảnh vệ tinh)');
  const O = buildEngineModel({ duAn: { ...duAn, id: 'songkhoai' }, nen, lo: lo.lo ?? lo, congTrinh: [], thuVien: [] }, { osmRoads: true });
  assert.ok(O.osm.roads.length > M.osm.roads.length, 'opts.osmRoads=true vẽ lại đường OSM');
});

test('linkDeadEnds: đầu cụt (mã null hoặc bậc 1) của lòng đã xây nối vào OSM ≤ 35 m; đoạn nối, đường chưa xây, nút chung không nối', () => {
  const osm = [{ id: 'o', kind: 'primary', pts: [[0, 20], [200, 20]], nodes: ['o0', 'o1'], width: 10, drivable: true, layer: 0 }];
  const A = { id: 'A', pts: [[50, 0], [50, -100]], nodes: [null, 'e0:0:b'], width: 7, drivable: true, built: true, planned: true, trimStart: 3, trimEnd: 4 };
  const B = { id: 'B', pts: [[100, 0], [100, -100]], nodes: ['p:0', 'x'], width: 7, drivable: true, built: true, planned: true };
  const B2 = { id: 'B2', pts: [[100, 0], [100, 10]], nodes: ['p:0', 'y'], width: 7, drivable: false, built: false, planned: true };
  const C = { id: 'C', pts: [[150, 0], [150, -10]], nodes: [null, 'z'], width: 7, drivable: false, built: false, planned: true };
  const K = { id: 'K', pts: [[50, -100], [60, -100]], nodes: ['e0:0:b', 'j'], width: 7, drivable: true, built: true, planned: true, connector: true };
  const r = linkDeadEnds(osm, [A, B, B2, C, K], [{ id: 'j', rings: [[[0, 0], [1, 0], [1, 1]]] }]);
  assert.equal(r.roads.length, 5);
  assert.deepEqual(r.roads[0].pts[0], [50, 20], 'A nối vào OSM');
  assert.equal(r.roads[0].nodes[0], 'link0');
  assert.equal(r.roads[0].trimStart, 0);
  assert.equal(A.nodes[0], null, 'không sửa bản gốc');
  assert.ok(r.roads[0].nodes.includes('e0:0:b'));
  assert.equal(r.roads[1], B, 'B: đầu p:0 dùng chung với B2 (bậc 2) ⇒ không nối');
  assert.equal(r.roads[3], C, 'đường chưa xây không nối');
  assert.equal(r.roads[4], K, 'đoạn nối không nối');
  assert.equal(r.junctions.length, 2);
  assert.ok(r.junctions[0].rings, 'giữ rings');
  assert.ok(r.osmRoads[0].nodes.includes('link0'));
  assert.equal(osm[0].nodes.length, 2);
});

test('buildEngineModel: hành lang hào — nước khác thò ra ngoài đầu hào bo tròn bị gọn (gonHao); xa hành lang giữ', async () => {
  const canh = await canhTrucHao({ vungBoNuoc: [[-40, -40, 40, 40]] });
  const pj = makeEllipsoidProjection(canh.duAn.goc.lat, canh.duAn.goc.lon);
  const rect = (x0, y0, x1, y1) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => pj.toLL(x, y))] } });
  // dải hẹp chạy dọc mép hào (y 20–30, vắt mép 26) và thò quá đầu bo tròn; một ao xa hành lang (y 60–70 > 26 + 12)
  canh.nen.nuoc = { type: 'FeatureCollection', features: [rect(20, 20, 52, 30), rect(100, 60, 110, 70)] };
  const a = buildEngineModel(canh);
  const inW = (x, y) => a.osm.waterAreas.some(w => !w.pool && pointInPolygon(x, y, w.rings));
  assert.ok(inW(100, 0), 'tâm hào là nước');
  assert.ok(!inW(45, 22), 'đuôi ngoài viên thuốc, trong hành lang: không nước');
  assert.ok(!inW(45, 28), 'đuôi ngoài mép hào (vẫn trong ±12 m): không nước');
  assert.ok(inW(105, 65), 'ao xa hành lang giữ');
  assert.ok(a.gonHao && a.gonHao.length >= 1, 'trả gonHao');
  const trongGon = (x, y) => a.gonHao.some(poly => pointInPolygon(x, y, poly));
  assert.ok(trongGon(45, 22) && !trongGon(100, 0) && !trongGon(105, 65));
  // không hienTrang.dai → không gonHao, không đổi
  const c = await canhTrucHao({}); c.duAn.hienTrang = {};
  c.nen.nuoc = canh.nen.nuoc;
  const m = buildEngineModel(c);
  assert.ok(!m.gonHao || m.gonHao.length === 0);
  assert.ok(m.osm.waterAreas.some(w => pointInPolygon(45, 28, w.rings)), 'không dai: nước nen.nuoc giữ nguyên');
});
