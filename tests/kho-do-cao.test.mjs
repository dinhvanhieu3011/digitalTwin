// Độ cao (spec mục 19.1, 19.2): mặt đất của cảnh, ba kiểu độ cao, ống dốc, đáy / tim / đỉnh ống, hố ga, sửa cột thì hình đổi theo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { taoMatDat } from '../server/kho/mat-dat.mjs';
import { apSua } from '../server/kho/doi-tuong.mjs';
import { danhDauCot, kiemCachVe, veHinh } from '../server/kho/ve-hinh.mjs';
import { congBo, datLop, docBan, moDuAn, napLop, sua, veLai, xuLy } from '../server/kho/lop.mjs';
import { voiKho } from '../server/kho/tra-dong.mjs';
import { duAnMau, GOC } from './helpers/kho-mau.mjs';

const vuong = (x, y, c) => [x, -y, x + c, -y, x + c, -(y + c), x, -y, x + c, -(y + c), x, -(y + c)]; // hai tam giác, z = −Bắc
const CAO_DO = { caoDoGoc: 2, duong: [{ cao: 500, ds: vuong(0, 0, 20) }, { cao: null, ds: vuong(500, 0, 20) }], lo: [{ ma: 'A', cao: 300, ds: vuong(0, 0, 100) }], ga: [], nuoc: [] };
const he = { toXY: (a, b) => [a, b], toLL: (a, b) => [a, b], caoDoGoc: 2, matDat: (x, y) => (x >= 100 ? 3 : 1) };
const D = d => JSON.parse(Buffer.from(d.dang).toString('utf8')), tron = v => Math.round(v * 100) / 100;

test('mặt đất: đường trước, rồi lô, chỗ trống lấy chỗ gần nhất trong 40 m, xa hơn nữa thì 0', () => {
  const m = taoMatDat(CAO_DO);
  assert.deepEqual([m(10, 10), m(50, 50), m(-8, 50), m(-300, 0), m(510, 10)].map(tron), [3, 1, 1, 0, 0]);
  assert.equal(taoMatDat(null)(5, 5), 0, 'dự án không có lớp nền');
});

test('điểm: nằm trên đất, cách đất, cao độ mốc quốc gia; số từ cột, từ Z, thiếu thì về mặt đất', () => {
  const P = (x, z) => ({ type: 'Point', coordinates: z == null ? [x, 0] : [x, 0, z] }), ve = (doCao, x, tt = {}, z) => { const d = veHinh(P(x, z), tt, kiemCachVe({ diem: { kieu: 'khoi', cao: 4 }, doCao }, ['h']), he); return [D(d).day, D(d).cao].map(tron); };
  assert.deepEqual(ve(undefined, 0), [1, 5], 'không nói gì: nằm trên mặt đất');
  assert.deepEqual(ve({ kieu: 'dat' }, 150), [3, 7]);
  assert.deepEqual(ve({ kieu: 'cach-dat', nguon: 'so', so: 6 }, 0), [7, 11]);
  assert.deepEqual(ve({ kieu: 'cach-dat', nguon: 'cot', cot: 'h', nguoc: true }, 0, { h: 2.5 }), [-1.5, 2.5], 'độ sâu: số dương là xuống dưới');
  assert.deepEqual(ve({ kieu: 'moc', nguon: 'z' }, 0, {}, 5.5), [3.5, 7.5]);
  assert.deepEqual(ve({ kieu: 'moc', nguon: 'cot', cot: 'h' }, 0, { h: 2 }), [0, 4]);
  assert.deepEqual(ve({ kieu: 'moc', nguon: 'cot', cot: 'h', so: 0.5 }, 0), [1.5, 5.5], 'dòng thiếu số: cách mặt đất chừng này');
});

test('ống: hai cột cao độ ra ống dốc đều theo chiều dài; đáy, tim, đỉnh lệch đúng nửa đường kính', () => {
  const L = { type: 'LineString', coordinates: [[0, 0], [30, 0], [100, 0]] }, tt = { dau: 1, cuoi: 0, dn: 1500 }, cot = ['dau', 'cuoi', 'dn'];
  const ve = doi => D(veHinh(L, tt, kiemCachVe({ duong: { cotDuongKinh: 'dn' }, doCao: { kieu: 'moc', nguon: 'cot', cot: 'dau', cotCuoi: 'cuoi', doi } }, cot), he)).truc[0].map(p => tron(p[2]));
  assert.deepEqual(ve('tim'), [-1, -1.3, -2]);
  assert.deepEqual(ve('day'), [-0.25, -0.55, -1.25]);
  assert.deepEqual(ve('dinh'), [-1.75, -2.05, -2.75]);
  const Z = { type: 'LineString', coordinates: [[0, 0, 4], [50, 0, 3], [100, 0, 1]] };
  assert.deepEqual(D(veHinh(Z, {}, kiemCachVe({ doCao: { kieu: 'moc', nguon: 'z' } }), he)).truc[0].map(p => tron(p[2])), [2, 1, -1]);
  assert.deepEqual(D(veHinh(L, {}, kiemCachVe({ duong: { cao: -2 } }), he)).truc[0].map(p => tron(p[2])), [-1, -1, 1], 'cách vẽ cũ (một độ sâu chung) nay đi theo mặt đất');
});

test('hố ga: từ cao độ nắp xuống cao độ đáy, hoặc xuống theo độ sâu', () => {
  const G = { type: 'Point', coordinates: [0, 0] }, ve = (cv, tt) => { const d = veHinh(G, tt, kiemCachVe(cv, ['nap', 'day', 'sau']), he); return [D(d).day, D(d).cao, d.truc[0][0][2]].map(tron); };
  assert.deepEqual(ve({ diem: { kieu: 'gieng', cotDay: 'day' }, doCao: { kieu: 'moc', nguon: 'cot', cot: 'nap' } }, { nap: 3, day: -0.5 }), [-2.5, 1, 1]);
  assert.deepEqual(ve({ diem: { kieu: 'gieng', cotCao: 'sau', cao: 2 } }, { sau: 3 }), [-2, 1, 1], 'nắp ngang mặt đất');
  assert.deepEqual(ve({ diem: { kieu: 'gieng', cotDay: 'day', cao: 2 } }, { day: 9 }), [-1, 1, 1], 'đáy cao hơn nắp là số sai: dùng độ sâu chung');
});

test('vùng: chân khối ngang mặt đất tại chỗ, hoặc Z thấp nhất của vành', () => {
  const V = z => ({ type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]].map((p, i) => (z ? [...p, z[i % z.length]] : p))] }), c = kiemCachVe({ vung: { kieu: 'khoi', cao: 5 } });
  assert.deepEqual([D(veHinh(V(), {}, c, he)).day, D(veHinh(V(), {}, c, he)).cao].map(tron), [1, 6]);
  assert.equal(tron(D(veHinh(V([7, 6]), {}, kiemCachVe({ vung: { kieu: 'khoi', cao: 5 }, doCao: { kieu: 'moc', nguon: 'z' } }), he)).day), 4);
});

test('cách vẽ sai: báo đúng chỗ', () => {
  assert.throws(() => kiemCachVe({ doCao: { kieu: 'la' } }), /kiểu độ cao phải là một trong/);
  assert.throws(() => kiemCachVe({ doCao: { kieu: 'moc', nguon: 'cot' } }, ['a']), /chưa chọn cột cao độ/);
  assert.throws(() => kiemCachVe({ doCao: { kieu: 'moc', nguon: 'cot', cot: 'b' } }, ['a']), /không có cột "b"/);
  assert.throws(() => kiemCachVe({ doCao: { kieu: 'moc', nguon: 'so', so: 'x' } }), /độ cao phải là số/);
  assert.throws(() => kiemCachVe({ doCao: { kieu: 'moc', doi: 'giua' } }), /số đo ở/);
});

test('sửa cột cao độ, đường kính, hoặc dời chỗ: vẽ lại từ hình gốc, đúng luật của lớp', () => {
  const cv = kiemCachVe({ duong: { cotDuongKinh: 'dn' }, doCao: { kieu: 'moc', nguon: 'cot', cot: 'dau', cotCuoi: 'cuoi', doi: 'day' } }, ['dau', 'cuoi', 'dn']), hinh = { type: 'LineString', coordinates: [[0, 0], [100, 0]] }, tt = { dau: 3, cuoi: 2, dn: 400 };
  const lop = { ma: 'o', phan: [{ ma: 'o' }], cachVe: cv, cot: danhDauCot(['dau', 'cuoi', 'dn'].map(ten => ({ ten, kieu: 'so' })), cv, ['duong']) }, d = { khoa: 'a', phan: 0, tt, hang: null, hinh, dich: null, ...veHinh(hinh, tt, cv, he) };
  const z = m => D(m).truc[0].map(p => tron(p[2]));
  assert.deepEqual(z(d), [1.2, 0.2]);
  assert.deepEqual(z(apSua(lop, d, { thuocTinh: { cuoi: 1 } }, he).moi), [1.2, -0.8]);
  assert.deepEqual(z(apSua(lop, d, { thuocTinh: { dn: 1000 } }, he).moi), [1.5, 0.5], 'đáy giữ nguyên, tim cao lên theo bán kính');
  const { moi } = apSua(lop, d, { dich: [5, 0, 0.5] }, he);
  assert.deepEqual([z(moi), D(moi).truc[0][0][0], moi.hinh.coordinates[0][0], moi.dich], [[1.7, 0.7], 5, 5, [5, 0, 0.5]]);
  assert.deepEqual(z(apSua(lop, moi, { thuocTinh: { dau: 4 } }, he).moi), [2.7, 0.7], 'sửa tiếp vẫn nhớ chỗ đã dời');
  const nam = { ...lop, cachVe: kiemCachVe({ diem: { kieu: 'khoi', cao: 2 } }), cot: [{ ten: 'a', kieu: 'chu' }] }, P = { type: 'Point', coordinates: [0, 0] }, e = { khoa: 'b', phan: 0, tt: {}, hang: null, hinh: P, dich: null, ...veHinh(P, {}, nam.cachVe, he) };
  assert.equal(tron(D(apSua(nam, e, { dich: [120, 0, 0] }, he).moi).day), 3, 'vật nằm trên đất dời sang chỗ cao thì vẫn nằm trên đất');
});

test('trong kho: dự án lấy mặt đất của bản dựng đang dùng, đổi cách vẽ vẽ lại đúng', async t => {
  const { data, da } = await duAnMau(t, { lop: [], caoDoGoc: 2 });
  await fs.mkdir(path.join(data, 'tiles/thu/v3/goi'), { recursive: true });
  await fs.writeFile(path.join(data, 'tiles/thu/hien-hanh.json'), '{"rev":3}'); await fs.writeFile(path.join(data, 'tiles/thu/v3/goi/cao-do.json'), JSON.stringify(CAO_DO));
  const d2 = await moDuAn(data, 'thu'), ll = (x, y) => d2.he.toLL(x, y), cv = kiemCachVe({ diem: { kieu: 'khoi', cao: 4 } }, []), ds = [[10, 10], [50, 50], [-300, 0]].map(([x, y], i) => ({ khoa: `p${i}`, phan: 0, tt: { khoa: `p${i}` }, hinh: { type: 'Point', coordinates: ll(x, y) } }));
  assert.equal(tron(d2.he.matDat(10, 10)), 3);
  await napLop(d2, { ma: 'diem', ten: 'Điểm', nhom: 'them', mau: '#ff0000', loaiHinh: ['diem'], cachVe: cv, cot: [{ ten: 'khoa', kieu: 'chu' }], phan: [{ ma: 'diem', trangThai: 'da-lam', vatLieu: { ten: 'them' } }], bang: { ten: 'dt', cot: { khoa: 'STRING' }, khoa: { cot: 'khoa', dau: '' } } },
    ds.map(d => ({ ...d, ...veHinh(d.hinh, d.tt, cv, d2.he) })));
  await xuLy(d2, 'diem');
  const day = () => voiKho(d2, 'diem', k => ds.map(d => tron(D(k.lay(d.khoa)).day)));
  assert.deepEqual(await day(), [3, 1, 0]);
  assert.equal((await datLop(d2, 'diem', { cachVe: { ...cv, doCao: { kieu: 'moc', nguon: 'so', so: 5 } }, ngam: true })).can, 've-lai');
  await veLai(d2, 'diem'); await xuLy(d2, 'diem');
  assert.deepEqual(await day(), [3, 3, 3]);
  await sua(d2, 'diem', [{ khoa: 'p1', dich: [0, 0, -1] }]);
  assert.deepEqual(await day(), [3, 2, 3]);
  await congBo(d2, []);
  const H = JSON.parse(await fs.readFile(path.join(da.dir, 'hien-hanh.json'), 'utf8'));
  assert.equal(H.them[0].ngam, true, 'công tắc lớp ngầm ra tới trang công khai');
  assert.ok((await docBan(d2, 'diem', 3)) && GOC);
});
