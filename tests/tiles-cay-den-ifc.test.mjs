// layer-cay-den-ifc.mjs: cây, bụi, cột đèn theo IFC → nguồn InstancedMesh của lớp cay-den; publish.mjs: bảng cao độ lô + meta.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { cayDenIfcSources, demCayDenIfc, locCayDen, themCayUocTinh, CAO_MAC_DINH } from '../server/tiles/layer-cay-den-ifc.mjs';
import { bangCaoDoLo, docCaoDoLo, buildProject } from '../server/tiles/publish.mjs';

const FIX = fileURLToPath(new URL('./fixtures/saban/du-an/mau/', import.meta.url));
const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true, maxRetries: 5 }))));
const tmpDir = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'tiles-cdi-')); TMP.push(d); return d; };
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));

const cay = (ma, extra = {}) => ({ ma, lop: 'IfcBuildingElementProxy', loai: 'cay', tenLoai: 'Cây xanh vỉa hè', trangThai: 'da-lam', vt: [10, 20, 3.1], kt: [9.5, 9.5, 10], xoay: 0, ...extra });
const bui = (ma, extra = {}) => cay(ma, { loai: 'bui', tenLoai: 'LVF-PL-043', kt: [1.8, 1.8, 1.2], ...extra });
const den = (ma, extra = {}) => cay(ma, { loai: 'den', tenLoai: 'CotDen', kt: [2.26, 0.5, 13.3], ...extra });
const doc = (...os) => ({ doiTuong: os, boQua: 0 });

/** Mọi bản sao của các nguồn → [{ name, m: Matrix4 }] (nguồn 'chunk': build(units, key) → [{ object, near }]). */
function banSao(sources) {
  const out = [];
  for (const s of sources) {
    const parts = s.kind === 'chunk' ? s.build(s.units, 'k').map(p => p.object) : s.build(s.units);
    for (const o of parts) o.traverse(k => {
      if (!k.isInstancedMesh) return;
      for (let i = 0; i < k.count; i++) { const m = new THREE.Matrix4(); k.getMatrixAt(i, m); out.push({ name: k.name, m, mesh: k }); }
    });
  }
  return out;
}
const dem = (list, name) => list.filter(b => b.name === name).length;
const tach = m => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, q, s }; };

test('không có cay-xanh.json và chieu-sang.json → null', () => {
  assert.equal(cayDenIfcSources(null, { caoDoGoc: 2.1 }), null);
  assert.equal(cayDenIfcSources({}, { caoDoGoc: 2.1 }), null);
  assert.equal(cayDenIfcSources({ 'cap-nuoc': doc() }, { caoDoGoc: 2.1 }), null);
});

test('mọi trạng thái (da-lam, dang-lam, chua-lam) một bản sao mỗi cay/bui/den', () => {
  const haTang = {
    'cay-xanh': doc(cay('c1'), cay('c2', { trangThai: 'dang-lam' }), cay('c3', { trangThai: 'chua-lam' }), bui('b1'), bui('b2', { trangThai: 'chua-lam' })),
    'chieu-sang': doc(den('d1'), den('d2', { trangThai: 'dang-lam' }), den('d3', { trangThai: 'chua-lam' }), { ma: 'o1', loai: 'ong-luon', trangThai: 'da-lam', truc: [[0, 0, 0], [1, 0, 0]] }),
  };
  const b = banSao(cayDenIfcSources(haTang, { caoDoGoc: 2.1 }));
  // bụi dùng chung mesh tán tròn với cây (tên 'Cây'), không có thân
  assert.equal(dem(b, 'Cây'), 5, 'cây + bụi');
  assert.equal(dem(b, 'Thân cây'), 3, 'mỗi cây một thân, bụi không có');
  assert.equal(dem(b, 'Cột đèn'), 3, 'đèn');
  assert.deepEqual(demCayDenIfc(haTang), { cay: 3, bui: 2, den: 3 });
  // chỉ một trong hai file vẫn dựng
  assert.equal(dem(banSao(cayDenIfcSources({ 'chieu-sang': haTang['chieu-sang'] }, { caoDoGoc: 2.1 })), 'Cột đèn'), 3);
  // có file nhưng chưa đối tượng cay/bui/den nào → mảng rỗng (không phải null: vẫn bỏ cây, đèn ước tính)
  assert.deepEqual(cayDenIfcSources({ 'cay-xanh': doc() }, { caoDoGoc: 2.1 }), []);
});

/** Nguồn thử cho locCayDen: cây (0,0), bụi (10,0), cây (20,0), đèn (30,0), đèn (40,0). */
const nguonLoc = () => cayDenIfcSources({
  'cay-xanh': doc(cay('c0', { vt: [0, 0, 2.1] }), bui('b1', { vt: [10, 0, 2.1] }), cay('c2', { vt: [20, 0, 2.1] })),
  'chieu-sang': doc(den('d3', { vt: [30, 0, 2.1] }), den('d4', { vt: [40, 0, 2.1] })),
}, { caoDoGoc: 2.1 });
const trongNuocThu = (x, y) => (x === 0 && y === 0) || (x === 40 && y === 0);
const trenDuongThu = (x, y) => (x === 10 && y === 0) || (x === 30 && y === 0);

test('locCayDen: bỏ mọi loại trong nước, bỏ cây/bụi trên đường, giữ đèn trên đường', () => {
  const r = locCayDen(nguonLoc(), { trongNuoc: trongNuocThu, trenDuong: trenDuongThu });
  assert.equal(r.boNuoc, 2);
  assert.equal(r.boDuong, 1);
  const us = r.sources.flatMap(s => s.units);
  assert.deepEqual(us.map(u => [u.loai, u.x]).sort((a, b) => a[1] - b[1]), [['cay', 20], ['den', 30]]);
  assert.equal(dem(banSao(r.sources), 'Cây'), 1);
  assert.equal(dem(banSao(r.sources), 'Cột đèn'), 1);
  // trenDuong null → bụi (10,0) giữ
  const r2 = locCayDen(nguonLoc(), { trongNuoc: trongNuocThu, trenDuong: null });
  assert.equal(r2.boDuong, 0);
  assert.deepEqual(r2.sources.flatMap(s => s.units).map(u => u.x).sort((a, b) => a - b), [10, 20, 30]);
  // không bộ lọc → giữ nguyên
  const r3 = locCayDen(nguonLoc(), {});
  assert.equal(r3.boNuoc + r3.boDuong, 0);
  assert.equal(r3.sources.flatMap(s => s.units).length, 5);
});

test('locCayDen: null / [] giữ nguyên ngữ nghĩa', () => {
  assert.deepEqual(locCayDen(null, { trongNuoc: trongNuocThu }), { sources: null, boNuoc: 0, boDuong: 0 });
  assert.deepEqual(locCayDen([], { trongNuoc: trongNuocThu }), { sources: [], boNuoc: 0, boDuong: 0 });
});

test('themCayUocTinh: cây ước tính cách cây IFC < 25 m bị bỏ; trong nước / trên đường bị bỏ', () => {
  const ifc = cayDenIfcSources({ 'cay-xanh': doc(cay('c0', { vt: [0, 0, 2.1] })) }, { caoDoGoc: 2.1 });
  const t = (x, y) => ({ x, y, s: 1, kind: 'street' });
  const r = themCayUocTinh(ifc, [t(20, 0), t(30, 0)]);
  assert.equal(r.soCay, 1);
  assert.deepEqual(r.sources[0].units.filter(u => u.uoc).map(u => u.x), [30]);
  // banKinh tuỳ chỉnh
  assert.equal(themCayUocTinh(ifc, [t(20, 0), t(30, 0)], { banKinh: 6 }).soCay, 2);
  // trong nước / trên đường
  const r2 = themCayUocTinh(ifc, [t(30, 0), t(40, 0), t(50, 0), t(60, 0)], { trongNuoc: (x) => x === 40, trenDuong: (x) => x === 50 });
  assert.deepEqual(r2.sources[0].units.filter(u => u.uoc).map(u => u.x), [30, 60]);
  // không có IFC (null): vẫn lọc nước
  assert.equal(themCayUocTinh(null, [t(1, 1), t(2, 2)], { trongNuoc: x => x === 1 }).soCay, 1);
});

test('vị trí bản sao: x, y cảnh = z − caoDoGoc, z cảnh = −y', () => {
  const haTang = { 'cay-xanh': doc(cay('c1', { vt: [10, 20, 3.1] })), 'chieu-sang': doc(den('d1', { vt: [30, -40, 2.1] })) };
  const b = banSao(cayDenIfcSources(haTang, { caoDoGoc: 2.1 }));
  const at = name => tach(b.find(x => x.name === name).m).p;
  const want = (name, x, y, z) => { const p = at(name); assert.ok(Math.abs(p.x - x) < 1e-5 && Math.abs(p.y - y) < 1e-5 && Math.abs(p.z - z) < 1e-5, `${name} ${p.toArray()}`); };
  want('Cây', 10, 1.0, -20);
  want('Cột đèn', 30, 0, 40);
  // bụi: đáy tán sát đất tại z − caoDoGoc = 0,4 (mẫu tán dùng chung nên gốc toạ độ không phải đáy)
  const bs = banSao(cayDenIfcSources({ 'cay-xanh': doc(bui('b1', { vt: [-5, 7, 2.5] })) }, { caoDoGoc: 2.1 }))[0];
  const g = bs.mesh.geometry; g.computeBoundingBox();
  const day = new THREE.Vector3(0, g.boundingBox.min.y, 0).applyMatrix4(bs.m), goc = tach(bs.m).p;
  assert.ok(Math.abs(day.y - 0.4) < 1e-5 && Math.abs(goc.x + 5) < 1e-5 && Math.abs(goc.z + 7) < 1e-5, `bụi đáy ${day.y}, gốc ${goc.toArray()}`);
  // neo của đơn vị (x Đông, y Bắc, mét cục bộ) để chia ô
  const u = cayDenIfcSources({ 'cay-xanh': doc(cay('c1', { vt: [10, 20, 3.1] })) }, { caoDoGoc: 2.1 }).flatMap(s => s.units);
  assert.deepEqual([u[0].x, u[0].y], [10, 20]);
});

test('chiều cao bản sao theo kt[2]; kt thiếu hoặc 0 → cao mặc định (cây 8 m, bụi 1,2 m, đèn 12 m)', () => {
  assert.deepEqual(CAO_MAC_DINH, { cay: 8, bui: 1.2, den: 12 });
  const ten = { cay: 'Cây', bui: 'Cây', den: 'Cột đèn' };
  const dung = (loai, kt) => {
    const o = { cay, bui, den }[loai]('x', { kt });
    return banSao(cayDenIfcSources(loai === 'den' ? { 'chieu-sang': doc(o) } : { 'cay-xanh': doc(o) }, { caoDoGoc: 0 })).find(x => x.name === ten[loai]);
  };
  // đỉnh hình sau phép đặt (mẫu cao max.y) = chiều cao thật; rộng = bề ngang hộp bao × scale x
  const hop = (loai, kt) => {
    const x = dung(loai, kt);
    x.mesh.geometry.computeBoundingBox();
    const bb = x.mesh.geometry.boundingBox, s = tach(x.m).s;
    const day = new THREE.Vector3(0, bb.min.y, 0).applyMatrix4(x.m).y, dinh = new THREE.Vector3(0, bb.max.y, 0).applyMatrix4(x.m).y;
    // cây, đèn: cao từ mặt đất (gốc mẫu) tới đỉnh; bụi dùng tán tròn hạ đáy xuống đất → cao từ đáy tán
    const nen = loai === 'bui' ? day : tach(x.m).p.y;
    return { cao: dinh - nen, rong: (bb.max.x - bb.min.x) * s.x, thap: day - 3.1 }; // 3,1 = vt[2] của đối tượng thử (caoDoGoc 0)
  };
  for (const loai of ['cay', 'bui', 'den']) {
    const H = CAO_MAC_DINH[loai];
    assert.ok(Math.abs(hop(loai, [3, 3, 2 * H]).cao - 2 * H) < 1e-3, loai + ': kt[2] = 2·H → cao 2·H');
    assert.ok(Math.abs(hop(loai, [3, 3, 0]).cao - H) < 1e-3, loai + ': kt[2] = 0 → mặc định');
    assert.ok(Math.abs(hop(loai, undefined).cao - H) < 1e-3, loai + ': thiếu kt → mặc định');
  }
  // tán cây, bụi rộng theo kt[0]; bụi đặt sát đất
  assert.ok(Math.abs(hop('cay', [10, 10, 8]).rong - 10) < 1e-3);
  assert.ok(Math.abs(hop('bui', [1.78, 1.78, 1.2]).rong - 1.78) < 1e-3);
  assert.ok(Math.abs(hop('bui', [1.78, 1.78, 1.2]).thap) < 1e-6, 'bụi: đáy tán đúng vt (không lơ lửng, không chìm)');
});

test('đèn xoay theo xoay: cần (trục x cục bộ) hướng (cos, 0, −sin) trong cảnh', () => {
  for (const xoay of [0, 0.8784, Math.PI / 2, -2]) {
    const b = banSao(cayDenIfcSources({ 'chieu-sang': doc(den('d', { xoay })) }, { caoDoGoc: 0 }));
    const d = new THREE.Vector3(1, 0, 0).transformDirection(b[0].m);
    assert.ok(Math.abs(d.x - Math.cos(xoay)) < 1e-6 && Math.abs(d.z + Math.sin(xoay)) < 1e-6 && Math.abs(d.y) < 1e-9, 'xoay ' + xoay + ': ' + d.toArray());
  }
});

test('đèn dùng hình và vật liệu của bộ dựng: vật liệu "den" có aLamp; Cot2Den = hai cần ngược hướng, đối xứng quanh cột', () => {
  const sources = cayDenIfcSources({ 'chieu-sang': doc(den('d1'), den('d2', { tenLoai: 'Cot2Den', kt: [3.9, 0.5, 13.5], xoay: 0.5 })) }, { caoDoGoc: 0 });
  const b = banSao(sources);
  assert.equal(b.length, 2, 'một kiểu cột đơn, một kiểu cột đôi');
  for (const { mesh } of b) {
    assert.equal(mesh.material.name, 'den');
    assert.ok(mesh.geometry.getAttribute('aLamp') && mesh.geometry.getAttribute('color'));
    mesh.geometry.computeBoundingBox();
  }
  const [don, doi] = b.map(x => x.mesh.geometry);
  assert.ok(doi.getAttribute('position').count > don.getAttribute('position').count);
  // hộp bao theo x (gốc = tâm hộp IFC): bóng đèn chạm mép hộp IFC ở +kt[0]/2, cột lệch về phía kia; cột đôi đối xứng, rộng kt[0]
  assert.ok(Math.abs(don.boundingBox.max.x - 2.26 / 2) < 1e-3, 'cột đơn: đầu bóng đèn ở mép hộp IFC');
  assert.ok(don.boundingBox.min.x < -0.5 && don.boundingBox.min.x > -2.26 / 2, 'cột nằm lệch về phía đối diện cần');
  assert.ok(Math.abs(doi.boundingBox.max.x + doi.boundingBox.min.x) < 1e-6 && Math.abs(doi.boundingBox.max.x * 2 - 3.9) < 0.02, 'cột đôi đối xứng, rộng kt[0]');
  assert.ok(Math.abs(don.boundingBox.max.y - 13.3) < 1e-3 && Math.abs(doi.boundingBox.max.y - 13.5) < 1e-3, 'cao kt[2]');
});

// ---- bảng cao độ lô (publish.mjs) ----
const lo = (ma, phanLop = 'DAT_SX_Congnghiep_HT') => ({ id: 'lo-' + ma, ma, chiTieu: { phanLop } });

test('bangCaoDoLo: yCanh = z − caoDoGoc; lô nước (sông, hồ) bị bỏ; lô không có trong lo.json bị bỏ', () => {
  const file = { nguon: 'nội suy', caoDoGoc: 2.1, lo: {
    'CN-01': { z: 2.6, n: 9 }, 'SO-1': { z: 2.4, n: 3 }, 'HO-1': { z: 2.4, n: 3 }, 'MA-LA': { z: 3, n: 1 }, 'CN-02': { z: 2.1, n: 4 }, 'XX': { z: 'a', n: 1 },
  } };
  const lots = [lo('CN-01'), lo('SO-1', 'DAT_KHAC_Songsuoi_HT'), lo('HO-1', 'DAT_KHAC_Honuoc_HT'), lo('CN-02'), lo('XX'), lo('CN-03')];
  const m = bangCaoDoLo(file, lots, 2.1);
  assert.deepEqual([...m.keys()].sort(), ['CN-01', 'CN-02']);
  assert.ok(Math.abs(m.get('CN-01') - 0.5) < 1e-9);
  assert.equal(m.get('CN-02'), 0);
  assert.equal(m.size, 2, 'meta.caoDoLo.soLo = số lô thật sự được áp dụng');
  // caoDoGoc lấy theo tham số; thiếu → trong file
  assert.ok(Math.abs(bangCaoDoLo(file, lots, 2.0).get('CN-01') - 0.6) < 1e-9);
  assert.ok(Math.abs(bangCaoDoLo(file, lots, undefined).get('CN-01') - 0.5) < 1e-9);
  assert.equal(bangCaoDoLo(null, lots, 2.1).size, 0);
  assert.equal(bangCaoDoLo({ lo: {} }, lots, 2.1).size, 0);
});

async function project({ haTang = null, caoDoLo = null, lots = null, raw = null } = {}) {
  const root = await tmpDir();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.cp(FIX, dir, { recursive: true });
  if (lots) await fs.writeFile(path.join(dir, 'lo.json'), JSON.stringify(lots));
  await fs.mkdir(path.join(dir, 'ifc', 'ha-tang'), { recursive: true });
  for (const [f, v] of Object.entries(haTang ?? {})) await fs.writeFile(path.join(dir, 'ifc', 'ha-tang', f + '.json'), JSON.stringify(v));
  if (caoDoLo) await fs.writeFile(path.join(dir, 'ifc', 'cao-do-lo.json'), JSON.stringify(caoDoLo));
  if (raw != null) await fs.writeFile(path.join(dir, 'ifc', 'cao-do-lo.json'), raw);
  return root;
}
const ok = async () => ({ errors: [], warnings: [] });

test('docCaoDoLo: không có file → null; JSON hỏng → lỗi nêu tên file', async () => {
  const root = await project();
  assert.equal(await docCaoDoLo(root, 'mau'), null);
  assert.equal(await docCaoDoLo(root, 'khong-co'), null);
  const bad = await project({ raw: '{ hỏng' });
  await assert.rejects(() => docCaoDoLo(bad, 'mau'), /cao-do-lo\.json/);
});

test('buildProject: có cao độ lô + cây/đèn IFC → meta.caoDoLo, meta.cayDen; lớp cay-den không còn cây ước tính', async () => {
  const base = await project();
  const rb = await buildProject({ engineBuildings: true, dataRoot: base, duAn: 'mau', validate: ok });
  assert.equal(rb.loi, undefined, rb.loi);
  const mb = await readJson(path.join(rb.dir, 'meta.json'));
  assert.equal(mb.caoDoLo, undefined);
  assert.equal(mb.cayDen, undefined);

  const root = await project({
    caoDoLo: { nguon: 'nội suy từ mặt đường IFC, bán kính 40 m', caoDoGoc: 2.1, lo: { 'CN-01': { z: 2.6, n: 5 }, 'CN-02': { z: 2.9, n: 5 }, 'KHONG': { z: 3, n: 1 } } },
    haTang: { 'cay-xanh': doc(cay('c1', { vt: [0, 0, 2.3] }), cay('c2', { vt: [5, 5, 2.3], trangThai: 'chua-lam' }), bui('b1', { vt: [8, 8, 2.3] })), 'chieu-sang': doc(den('d1', { vt: [20, 0, 2.3] })) },
  });
  const r = await buildProject({ engineBuildings: true, cayUocTinh: false, dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  const meta = await readJson(path.join(r.dir, 'meta.json'));
  assert.deepEqual(meta.caoDoLo, { nguon: 'nội suy từ mặt đường IFC, bán kính 40 m', soLo: 2 });
  assert.deepEqual(meta.cayDen, { nguon: 'ifc', cay: 2, bui: 1, den: 1, uocTinh: 0, boNuoc: 0, boDuong: 0 });
  assert.ok(Object.keys(meta.dauVao).some(k => k.endsWith('ifc/cao-do-lo.json')));
  assert.ok(meta.layers['cay-den'].bytes < mb.layers['cay-den'].bytes, 'bỏ 800 cây ước tính');
});

test('buildProject cayUocTinh (mặc định bật, task 10): cây ước tính thêm cạnh cây IFC, số cây ghi vào meta.cayDen.uocTinh', async () => {
  const root = await project({ haTang: { 'cay-xanh': doc(cay('c1', { vt: [0, 0, 2.3] })) } });
  const r = await buildProject({ dataRoot: root, duAn: 'mau', validate: ok });
  assert.equal(r.loi, undefined, r.loi);
  const meta = await readJson(path.join(r.dir, 'meta.json'));
  assert.equal(meta.cayDen.nguon, 'ifc');
  assert.ok(meta.cayDen.uocTinh > 50, `uocTinh ${meta.cayDen.uocTinh}`);
  const r2 = await buildProject({ dataRoot: root, duAn: 'mau', validate: ok, cayUocTinh: false });
  const m2 = await readJson(path.join(r2.dir, 'meta.json'));
  assert.equal(m2.cayDen.uocTinh, 0);
  assert.ok(m2.layers['cay-den'].bytes < meta.layers['cay-den'].bytes, 'tắt cây ước tính → lớp cay-den nhẹ hơn');
});
