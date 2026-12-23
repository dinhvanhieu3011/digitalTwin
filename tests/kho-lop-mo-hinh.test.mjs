// Lớp mô hình trong kho (spec mục 19.4): đặt, dời, xoay, nhân bản, xoá, quay lại, dọn. Dời vật chỉ đổi mục lục, không dựng lại tệp hình.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { congBo, datLop, docBan, docHienHanh, docLop, don, moDuAn, phanhCongBo, quayLai, sua, themMoHinh, tinhTrang, xuLy } from '../server/kho/lop.mjs';
import { defaultValidate } from '../server/tiles/publish.mjs';
import { motDong, nhatKySua, voiKho } from '../server/kho/tra-dong.mjs';
import { napMoHinh } from '../server/quan-tri/nap-mo-hinh.mjs';
import { duAnMau, GOC } from './helpers/kho-mau.mjs';
import { goiZip, objHop } from './helpers/mo-hinh-mau.mjs';

/** ECEF → [kinh, vĩ, cao trên ellipsoid]. */
function ecefToGeodetic(x, y, z) { const a = 6378137, e2 = 0.00669437999014, p = Math.hypot(x, y); let f = Math.atan2(z, p * (1 - e2)), n = 0; for (let i = 0; i < 6; i++) { n = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2); f = Math.atan2(z + e2 * n * Math.sin(f), p); } return [Math.atan2(y, x) * 180 / Math.PI, f * 180 / Math.PI, p / Math.cos(f) - n]; }
const vuong = (x, y, c) => [x, -y, x + c, -y, x + c, -(y + c), x, -y, x + c, -(y + c), x, -(y + c)], tron = (v, k = 100) => Math.round(v * k) / k;
const LO = { caoDoGoc: 2, duong: [], lo: [{ ma: 'A', cao: 350, ds: vuong(0, 0, 200) }], ga: [], nuoc: [] }; // lô A cao 1,5 m so với mốc 0 của cảnh
/** Dự án có bản đồ cao độ, một tệp OBJ hộp 12 × 8 × 6 m. */
async function mau(t, { phang = true } = {}) {
  const { data } = await duAnMau(t, { phang, caoDoGoc: 2, lop: [] }), goc = path.join(data, 'tiles', 'thu');
  await fs.mkdir(path.join(goc, 'v1', 'goi'), { recursive: true });
  await fs.writeFile(path.join(goc, 'hien-hanh.json'), '{"rev":1}');
  await fs.writeFile(path.join(goc, 'v1', 'goi', 'cao-do.json'), JSON.stringify(LO));
  const da = await moDuAn(data, 'thu'), tep = path.join(data, 'nha.obj');
  await fs.writeFile(tep, objHop(12, 8, 6));
  return { data, da, tep, ll: (x, y) => da.he.toLL(x, y) };
}
const them = (m, x, y, chon = {}) => napMoHinh(m.da, m.tep, { ma: 'cong-trinh', tenLop: 'Công trình', ten: 'Nhà điều hành', ...chon, dat: chon.thay ? chon.dat : { ll: m.ll(x, y), ...chon.dat } }, { tenTep: 'nha.obj', nguoi: 'thu' });
/** Mọi vật trong mục lục: [{ khoa, muc: [tệp xa → gần], tai(điểm mô hình x, y, z) → [kinh, vĩ, cao] }] */
async function docCay(da, ban, ma = 'cong-trinh') {
  const dir = path.join(da.lopDir(ma), 'muc-luc'), ra = [];
  const doc = async (f, M0) => {
    const { root } = JSON.parse(await fs.readFile(f, 'utf8'));
    await (async function di(t, M, vat) {
      const T = t.transform ? M.clone().multiply(new THREE.Matrix4().fromArray(t.transform)) : M, u = t.content?.uri;
      if (u?.endsWith('.json')) return doc(path.join(path.dirname(f), u), T);
      if (u) { if (!vat) ra.push(vat = { khoa: t.extras.khoa, muc: [], tai: (x, y, z) => ecefToGeodetic(...new THREE.Vector3(x, -z, y).applyMatrix4(T).toArray()) }); assert.equal(t.extras.khoa, vat.khoa); vat.muc.push(path.basename(u)); await fs.access(path.resolve(path.dirname(f), u)); }
      for (const c of t.children ?? []) await di(c, T, vat);
    })(root, M0, null);
  };
  await doc(path.join(dir, ban.phan[0].mucLuc), new THREE.Matrix4());
  return ra;
}
const gan = ([a, b, h], [c, d, k], saiSo = 0.02) => Math.hypot((a - c) * 104000, (b - d) * 110700) < saiSo && Math.abs(h - k) < saiSo;
const teps = async da => (await fs.readdir(path.join(da.lopDir('cong-trinh'), 'o'), { recursive: true })).filter(f => /\.glb$/.test(f)).sort();

for (const phang of [true, false]) test(`thêm mô hình (${phang ? 'cảnh phẳng' : 'mặt đất cong'}): đứng trên mặt đất, đúng chỗ, đúng hướng; 3d-tiles-validator không báo lỗi`, async t => {
  const m = await mau(t, { phang }), { ban, khoa } = await them(m, 100, 50, { dat: { huong: 90 } }), l = await docLop(m.da, 'cong-trinh');
  assert.deepEqual([khoa, l.moHinh, l.nhom, l.ten, ban.phuongAn, ban.phan[0].so, ban.phan[0].soO], ['nha-dieu-hanh', true, 'them', 'Công trình', 'mo-hinh', 1, 1]);
  const [v] = await docCay(m.da, ban), doCao = -25;
  assert.ok(gan(v.tai(0, 0, 0), [...m.ll(100, 50), doCao + 1.5]), `tâm đáy nằm trên lô cao 1,5 m: ${v.tai(0, 0, 0)}`);
  assert.ok(gan(v.tai(0, 6, 0), [...m.ll(100, 50), doCao + 7.5]), 'đỉnh cao hơn 6 m');
  assert.ok(gan(v.tai(0, 0, -4), [...m.ll(104, 50), doCao + 1.5]), 'mặt trước quay về Đông');
  const d = await motDong(m.da, 'cong-trinh', khoa);
  assert.deepEqual([d.tt.ten, d.tt.moHinh, d.tt.caoDo, d.tt.huong, d.tt.tiLe], ['Nhà điều hành', 'nha.obj', 3.5, 90, 1]);
  assert.deepEqual([d.dat.kieuCao, d.dat.soCao, d.dat.lat], ['dat', 0, 0]);
  for (let i = 0; i < 70; i++) await voiKho(m.da, 'cong-trinh', () => {}); // đọc không cản việc ghi
  const tat = await sua(m.da, 'cong-trinh', Array.from({ length: 70 }, (_, i) => ({ banSaoCua: khoa, dat: { ll: m.ll(-900 + (i % 10) * 180, -600 + Math.floor(i / 10) * 150), huong: i * 7, tiLe: 1 + (i % 3) / 2 } })));
  assert.deepEqual(await defaultValidate([ban, tat.ban].map(b => path.join(m.da.lopDir('cong-trinh'), 'muc-luc', b.phan[0].mucLuc))).then(({ errors, warnings }) => [errors, warnings]), [[], []]);
  const cay = await docCay(m.da, tat.ban);
  assert.deepEqual([cay.length, new Set(cay.map(x => x.khoa)).size, tat.ban.phan[0].so, tat.ban.phan[0].soO], [71, 71, 71, 1], '71 vật dùng chung một tệp hình');
  const v7 = cay.find(x => x.khoa === tat.khoa[7]); assert.ok(gan(v7.tai(0, 0, 0), [...m.ll(-900 + 7 * 180, -600), doCao], phang ? 0.1 : 0.02), 'vật ngoài lô: mặt đất 0'); // cảnh phẳng: cách gốc 700 m thì mặt phẳng cao hơn ellipsoid 4 cm
});

test('ba kiểu độ cao; dời, xoay, đổi cỡ, lật chỉ đổi mục lục; nhật ký ghi ai đổi gì', async t => {
  const m = await mau(t), { khoa } = await them(m, 100, 50), truoc = await teps(m.da), S = ds => sua(m.da, 'cong-trinh', ds.map(d => ({ khoa, ...d })), { nguoi: 'lan' });
  const cao = async b => tron((await docCay(m.da, b))[0].tai(0, 0, 0)[2] + 25);
  assert.equal(await cao((await S([{ dat: { kieuCao: 'cach-dat', soCao: 3 } }])).ban), 4.5);
  assert.equal(await cao((await S([{ dat: { ll: m.ll(-60, 50) } }])).ban), 3, 'cách đất 3 m: dời ra chỗ thấp thì xuống theo');
  assert.equal(await cao((await S([{ dat: { kieuCao: 'moc', soCao: 6.2 } }])).ban), 4.2, 'cao độ quốc gia trừ mốc 2 m');
  assert.equal(await cao((await S([{ dich: [10, 0, 1] }])).ban), 5.2, 'nâng 1 m bằng ô "dời thêm"');
  const r = await S([{ dat: { kieuCao: 'dat', huong: -30, tiLe: 2, lat: 270 }, thuocTinh: { ten: 'Nhà mới', ghiChu: 'xây 2027' } }]), d = await motDong(m.da, 'cong-trinh', khoa);
  assert.deepEqual([d.tt.ten, d.tt.ghiChu, d.tt.huong, d.tt.tiLe, d.dat.lat, d.dat.soCao], ['Nhà mới', 'xây 2027', 330, 2, 270, 0]);
  assert.deepEqual([r.soO, await teps(m.da)], [0, truoc], 'không tệp hình nào được ghi thêm');
  assert.ok(r.ban.phan[0].mucLuc !== (await docBan(m.da, 'cong-trinh', r.ban.ban - 1)).phan[0].mucLuc);
  const nk = await nhatKySua(m.da, 'cong-trinh'); assert.deepEqual([nk[0].nguoi, nk.at(-1).them, nk[0].doi.map(x => x[0]).includes('huong')], ['lan', true, true]);
  await assert.rejects(S([{ dat: { tiLe: 0 } }]), /cỡ phải là số từ/);
  await assert.rejects(S([{ dat: { ll: [10, 20] } }]), /cách khu/);
  await assert.rejects(S([{ thuocTinh: { huong: 3 } }]), /"huong" không sửa được/);
  await assert.rejects(S([{ dat: { huong: 1 }, datCu: { huong: 12 } }]), /vừa được người khác đổi/);
  assert.equal((await S([{ dat: { huong: 1 }, datCu: d.dat }])).ban.ban, r.ban.ban + 1, 'các lần sai không ghi gì');
});

test('nhân bản, thay mô hình, xoá, công bố, quay lại, dọn: tệp hình còn bản nào dùng thì còn', async t => {
  const m = await mau(t), { ban, khoa } = await them(m, 100, 50), { da } = m;
  assert.deepEqual(await phanhCongBo(da, 'cong-trinh'), []);
  await congBo(da, ['cong-trinh'], { nguoi: 'thu' });
  const H = await docHienHanh(da), p = 'cong-trinh';
  assert.ok(H.tile[p] && H.layers[p].files === 1 && H.goi[p], JSON.stringify(H.layers));
  assert.deepEqual(H.layers[p].box.min.map(v => tron(v)), [94, 1.5, -54]);
  assert.deepEqual([H.them[0].ma, H.them[0].moHinh, H.them[0].khoaO.cot], [p, true, 'khoa']);
  const b2 = await sua(da, p, [{ banSaoCua: khoa, dat: { ll: m.ll(300, 0) } }]), [k2] = b2.khoa;
  assert.deepEqual([k2, (await motDong(da, p, k2)).tt.ten], ['nha-dieu-hanh_2', 'Nhà điều hành (2)']);
  await fs.writeFile(m.tep, objHop(20, 20, 9));
  const thay = await them(m, 0, 0, { thay: k2, dat: {} });
  const v = (await docCay(da, thay.ban)).find(x => x.khoa === k2);
  assert.ok(gan(v.tai(0, 9, 0), [...m.ll(300, 0), -25 + 9]), 'thay mô hình: giữ nguyên chỗ đặt');
  assert.deepEqual([thay.ban.phan[0].soO, Object.keys(thay.ban.phan[0].moHinh).length], [2, 2]);
  const xoa = await sua(da, p, [{ khoa, xoa: true }]);
  assert.deepEqual([xoa.ban.phan[0].so, xoa.ban.phan[0].soO, xoa.ban.tra.soDoiTuong], [1, 1, 1], 'xoá vật cuối cùng dùng một mô hình thì mô tả của nó cũng bỏ');
  await congBo(da, [p]);
  await don(da, { giu: 5, homNay: Date.now() + 2 * 36e5 });
  assert.equal((await teps(da)).length, 2, 'bản công bố cũ còn dùng tệp cũ');
  await quayLai(da, p, ban.ban, { nguoi: 'thu' });
  const [cu] = await docCay(da, await docBan(da, p, ban.ban)); assert.equal(cu.khoa, khoa);
  assert.equal((await sua(da, p, [{ khoa, dat: { huong: 45 } }])).ban.phan[0].so, 1, 'quay lại rồi sửa tiếp được');
  const het = await sua(da, p, [{ khoa, xoa: true }]);
  assert.deepEqual([het.ban.phan[0].mucLuc, het.ban.tra.soDoiTuong, (await phanhCongBo(da, p))[0]], [null, 0, 'mất 1 trên 1 đối tượng'], 'xoá hết: lớp trống, không tự công bố');
  assert.equal((await them(m, 0, 0)).ban.phan[0].so, 1, 'lớp trống vẫn thêm mô hình vào được');
});

test('lớp mô hình trong tình trạng, xử lý lại theo mặt đất mới; đặt sai loại lớp thì báo rõ', async t => {
  const m = await mau(t), { khoa } = await them(m, 100, 50), { da, data } = m;
  const T = (await tinhTrang(da)).lop[0];
  assert.deepEqual([T.moHinh, T.canXuLy, T.nhap, T.soDoiTuong, T.phuongAn], [true, false, true, 1, 'mo-hinh']);
  await fs.writeFile(path.join(data, 'tiles', 'thu', 'v1', 'goi', 'cao-do.json'), JSON.stringify({ ...LO, lo: [{ ...LO.lo[0], cao: 500 }] }));
  const lai = await xuLy(await moDuAn(data, 'thu'), 'cong-trinh');
  assert.equal(tron((await docCay(da, lai))[0].tai(0, 0, 0)[2] + 25), 3, 'mặt đất đổi: xử lý lại thì vật đứng lại trên mặt đất');
  assert.equal((await motDong(da, 'cong-trinh', khoa)).tt.caoDo, 5);
  assert.equal((await datLop(da, 'cong-trinh', { ten: 'Toà nhà', ngam: true })).can, null);
  await assert.rejects(datLop(da, 'cong-trinh', { phuongAn: 'luoi' }), /lớp mô hình/);
  await assert.rejects(napMoHinh(da, m.tep, { ma: 'cong-trinh', ten: 'x', trong: null, tiLe: -1 }, {}), /cỡ/);
});

test('mô hình có ảnh trong zip: ba mức, lần mở đầu tải gói gồm mục lục và mức xa', async t => {
  const m = await mau(t), d = ['usemtl a'], n = 60;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) d.push(`v ${i} ${(4 * Math.sin(i / 5) * Math.sin(j / 6)).toFixed(3)} ${j}`);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j + 1; d.push(`f ${a} ${a + 1} ${a + n + 2} ${a + n + 1}`); }
  await fs.writeFile(m.tep, goiZip([['a.obj', Buffer.from(d.join('\n'))]]));
  const { ban } = await them(m, 0, 0), [def] = Object.values(ban.phan[0].moHinh);
  assert.ok(def.muc.length >= 2 && def.tamGiac === 7200, JSON.stringify(def.muc));
  assert.deepEqual((await docCay(m.da, ban))[0].muc, def.muc.map(x => path.basename(x.ten)), 'cây đi từ mức xa tới mức gần');
  await congBo(m.da, []);
  const H = await docHienHanh(m.da), goi = await fs.stat(path.join(m.da.dir, H.goi['cong-trinh']));
  assert.ok(goi.size < def.muc.at(-1).bytes, `gói ${goi.size} byte không có mức gần`);
  await assert.doesNotReject(themMoHinh(m.da, { ma: 'cong-trinh' }, { kieu: def, vat: { ten: 'Bản sao', dat: { ll: GOC && m.ll(5, 5) } } }, {}));
});
