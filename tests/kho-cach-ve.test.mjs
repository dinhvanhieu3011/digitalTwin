// Lớp thêm từ tệp: vẽ lại khi đổi cách hiển thị, gỡ lớp, phanh tự công bố, bảng dữ liệu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { congBo, datLop, docBan, docHienHanh, docLop, goLop, napLop, phanhCongBo, quayLai, sua, tinhTrang, tuCongBo, veLai, xuLy } from '../server/kho/lop.mjs';
import { cacBan, docDong, motDong, nhatKySua, ranhNen } from '../server/kho/tra-dong.mjs';
import { danhDauCot, kiemCachVe, veHinh } from '../server/kho/ve-hinh.mjs';
import { duAnMau, GOC, khuNha, LOP_NHA } from './helpers/kho-mau.mjs';

/** Lớp toà nhà dựng từ vùng GeoJSON: `n` × `n` nhà, có cột số tầng. */
async function toaNha(da, n = 6) {
  const cot = [{ ten: 'Mã', kieu: 'chu', chiDoc: true }, { ten: 'Tên nhà', kieu: 'chu' }, { ten: 'Số tầng', kieu: 'so' }], cachVe = kiemCachVe({ vung: { kieu: 'khoi', cotCao: 'Số tầng', heSo: 3 } }, cot.map(c => c.ten));
  const ds = Array.from({ length: n * n }, (_, i) => {
    const x = (i % n) * 40, y = Math.floor(i / n) * 40, tt = { Mã: `N${i}`, 'Tên nhà': i % 2 ? 'Nhà Điều Hành' : 'Xưởng', 'Số tầng': 1 + i % 5 }, hinh = { type: 'Polygon', coordinates: [[[x, y], [x + 20, y], [x + 20, y + 20], [x, y + 20], [x, y]].map(p => da.he.toLL(...p))] };
    return { khoa: `N${i}`, phan: 0, tt, hinh, ...veHinh(hinh, tt, cachVe, da.he.toXY) };
  });
  await napLop(da, { ma: 'toa-nha', ten: 'Toà nhà', nhom: 'them', mau: '#cc8844', phan: [{ ma: 'toa-nha', vatLieu: { ten: 'them' } }], bang: { ten: 'dt', cot: { khoa: 'STRING' }, tu: { khoa: 'Mã' } }, cot: danhDauCot(cot, cachVe, ['vung']), loaiHinh: ['vung'], cachVe, nguon: { tep: 'nha.geojson' } }, ds);
}

test('đổi cách vẽ: hình dựng lại từ hình gốc, giữ thuộc tính đã sửa, chỗ đã dời và nhật ký', async t => {
  const { da } = await duAnMau(t, { lop: [] });
  await toaNha(da); await xuLy(da, 'toa-nha');
  await sua(da, 'toa-nha', [{ khoa: 'N3', thuocTinh: { 'Số tầng': 10 }, dich: [5, 0, 2] }], { nguoi: 'an' });
  assert.deepEqual((await motDong(da, 'toa-nha', 'N3')).viTri.map(Math.round), [135, 10, 32]);
  assert.equal((await datLop(da, 'toa-nha', { ten: 'Nhà cao tầng' })).can, null);
  assert.equal((await datLop(da, 'toa-nha', { mau: '#112233' })).can, 'xu-ly');
  assert.equal((await datLop(da, 'toa-nha', { cachVe: { vung: { kieu: 'khoi', cotCao: 'Số tầng', heSo: 4 } } })).can, 've-lai');
  await veLai(da, 'toa-nha');
  await assert.rejects(sua(da, 'toa-nha', [{ khoa: 'N1', xoa: true }]), /xử lý lại/);
  const b = await xuLy(da, 'toa-nha');
  assert.deepEqual([b.phan[0].so, (await motDong(da, 'toa-nha', 'N3')).viTri.map(Math.round), (await motDong(da, 'toa-nha', 'N4')).viTri[2]], [36, [135, 10, 42], 20], 'N3: 10 tầng × 4 m, nâng 2 m, vẫn ở chỗ đã dời');
  assert.deepEqual((await nhatKySua(da, 'toa-nha'))[0], { luc: (await nhatKySua(da, 'toa-nha'))[0].luc, nguoi: 'an', khoa: 'N3', doi: [['Số tầng', 4, 10], ['dich', null, [5, 0, 2]]] });
  await datLop(da, 'toa-nha', { cachVe: { vung: { kieu: 'mat' } } }); await veLai(da, 'toa-nha');
  assert.equal((await docLop(da, 'toa-nha')).cot.some(c => c.chieuCao), false, 'vẽ phẳng thì số tầng không còn là chiều cao');
  for (const [muc, loi] of [[{ mau: 'đỏ' }, /#rrggbb/], [{ ten: ' ' }, /tên lớp/], [{ nhom: 'A B' }, /nhóm/], [{ cachVe: { vung: { kieu: 'tron' } } }, /cách vẽ vùng/]]) await assert.rejects(datLop(da, 'toa-nha', muc), loi);
});

test('lớp chỉ có hình sẵn thì không đổi được cách vẽ', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(4)]] });
  await assert.rejects(datLop(da, 'nha', { cachVe: {} }), /chỉ có hình sẵn/);
  await assert.rejects(veLai(da, 'nha'), /chỉ có hình sẵn/);
});

test('phanh tự công bố: mất nhiều đối tượng hoặc đổi phương án thì chờ người; không vướng thì tự ra trang', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(12)]] });
  await xuLy(da, 'nha');
  assert.equal(await tuCongBo(da, 'nha'), null, 'lớp không bật tự công bố');
  await datLop(da, 'nha', { tuDong: { congBo: true } });
  assert.deepEqual(await tuCongBo(da, 'nha'), { so: 1 });
  await sua(da, 'nha', [{ khoa: 'nha-1-1', thuocTinh: { cao: 9 } }]);
  assert.deepEqual(await tuCongBo(da, 'nha', { nguoi: 'an' }), { so: 2 });
  await napLop(da, LOP_NHA, khuNha(9)); await xuLy(da, 'nha');
  assert.deepEqual(await tuCongBo(da, 'nha'), { cho: ['mất 63 trên 144 đối tượng'] });
  assert.equal((await docHienHanh(da)).so, 2);
  await datLop(da, 'nha', { phuongAn: 'to-truoc' }); await xuLy(da, 'nha');
  assert.match((await phanhCongBo(da, 'nha'))[1], /đổi phương án từ Một tệp sang Vật to trước/);
});

test('gỡ lớp khỏi trang rồi xoá: lớp khác không đổi, thư mục vào da-xoa để lấy lại được', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(6)]] });
  await toaNha(da); await xuLy(da, 'toa-nha'); await xuLy(da, 'nha'); await congBo(da, []);
  const h1 = await docHienHanh(da);
  await goLop(da, 'toa-nha', { nguoi: 'an' });
  const h2 = await docHienHanh(da);
  assert.deepEqual([Object.keys(h2.lop), h2.tile.nha === h1.tile.nha, h2.so], [['nha'], true, 2]);
  assert.ok(await docLop(da, 'toa-nha'), 'gỡ thì lớp vẫn còn trong kho');
  await goLop(da, 'toa-nha', { xoa: true });
  await assert.rejects(docLop(da, 'toa-nha'), /không có lớp/);
  assert.equal((await fs.readdir(path.join(da.dir, 'da-xoa'))).length, 1);
  await goLop(da, 'nha', {});
  const h3 = await docHienHanh(da);
  assert.deepEqual([h3.lop, h3.tile, Number.isFinite(h3.vung.tay)], [{}, {}, true], 'gỡ hết lớp thì dự án vẫn mở được');
  await assert.rejects(goLop(da, 'la', {}), /không có lớp/);
});

test('bảng dữ liệu: tìm không cần dấu, lọc, sắp xếp, phân trang; cột có dấu cách vẫn dùng được', async t => {
  const { da } = await duAnMau(t, { lop: [] });
  await toaNha(da); await xuLy(da, 'toa-nha');
  const l = await docLop(da, 'toa-nha'), q = tuy => docDong(da, l, tuy);
  assert.deepEqual([(await q({})).tong, (await q({ tim: 'dieu hanh' })).tong, (await q({ tim: 'Số tầng' })).tong, (await q({ loc: { 'Số tầng': 3 } })).tong], [36, 18, 0, 7], 'tìm trong giá trị chứ không trong tên cột');
  const s = await q({ sap: 'Số tầng', giam: true, so: 3, tu: 1 });
  assert.deepEqual([s.dong.length, s.dong[0].tt['Số tầng'], s.dong[0].khoa], [3, 5, 'N9']);
  await assert.rejects(async () => q({ sap: 'la' }), /không có cột "la"/);
  await assert.rejects(async () => q({ loc: { la: 1 } }), /không có cột "la"/);
  await congBo(da, []); await sua(da, 'toa-nha', [{ khoa: 'N1', xoa: true }], { nguoi: 'b' });
  assert.deepEqual((await cacBan(da, 'toa-nha')).map(b => [b.ban, b.viec, b.sua, b.dangDung, b.dangSua, b.daCongBo, b.soDoiTuong]), [[2, 'sua', 1, false, true, false, 35], [1, 'xu-ly', 0, true, false, true, 36]]);
  assert.equal((await nhatKySua(da, 'toa-nha'))[0].xoa, true);
  assert.deepEqual([await motDong(da, 'toa-nha', 'N1'), await ranhNen(da)], [null, null]);
  assert.ok((await docBan(da, 'toa-nha', 2)) && GOC);
});

test('quay lại bản cũ thì lấy lại cả cách vẽ, màu, bảng cột của bản đó; đổi tên thì người xem thấy ngay', async t => {
  const { da } = await duAnMau(t, { lop: [] }), danhMuc = async () => JSON.parse(await fs.readFile(path.join(da.dir, (await docHienHanh(da)).danhMuc), 'utf8')).lop[0];
  await toaNha(da); await xuLy(da, 'toa-nha'); await congBo(da, []);
  await datLop(da, 'toa-nha', { mau: '#112233', cachVe: { vung: { kieu: 'mat' } } });
  assert.equal((await danhMuc()).mau, '#cc8844');
  await datLop(da, 'toa-nha', { ten: 'Khu nhà' });
  assert.deepEqual([(await danhMuc()).ten, (await danhMuc()).mau, (await docHienHanh(da)).so], ['Khu nhà', '#cc8844', 2], 'chỉ tên đổi, màu còn là bản nháp');
  await veLai(da, 'toa-nha'); await xuLy(da, 'toa-nha'); await congBo(da, []);
  assert.deepEqual([(await danhMuc()).mau, (await docLop(da, 'toa-nha')).phan[0].vatLieu.ten], ['#112233', 'them-mat']);
  await quayLai(da, 'toa-nha', 1);
  const l = await docLop(da, 'toa-nha');
  assert.deepEqual([(await danhMuc()).mau, l.mau, l.cachVe.vung.kieu, l.cot.some(c => c.chieuCao), l.ten, l.moi], ['#cc8844', '#cc8844', 'khoi', true, 'Khu nhà', 1]);
  await sua(da, 'toa-nha', [{ khoa: 'N3', thuocTinh: { 'Số tầng': 10 } }]);
  assert.equal((await motDong(da, 'toa-nha', 'N3')).viTri[2], 30, 'sửa tiếp trên cách vẽ của bản đã quay lại');
  await quayLai(da, 'toa-nha', 1, { boNhap: true });
  assert.deepEqual([(await motDong(da, 'toa-nha', 'N3')).tt['Số tầng'], (await nhatKySua(da, 'toa-nha')).map(x => [x.khoa, x.bo])], [4, [['N3', true]]], 'dữ liệu về bản cũ, nhật ký vẫn ghi lần sửa đã bỏ');
  await sua(da, 'toa-nha', [{ khoa: 'N3', thuocTinh: { 'Số tầng': 10 } }]);
  const s = (await tinhTrang(da)).lop[0];
  assert.deepEqual([s.ten, s.nhap, s.canXuLy, s.dangDung], ['Khu nhà', true, false, 1]);
});

test('vật dạng điểm đứng lẻ: từ xa vẽ chấm, kể cả khi hình thật là trụ cao vài chục mét', async t => {
  const { da } = await duAnMau(t, { lop: [] }), cot = [{ ten: 'Mã', kieu: 'chu' }], cachVe = kiemCachVe({ diem: { kieu: 'tru', cao: 30, rong: 6 } });
  const ds = Array.from({ length: 12 }, (_, i) => { const hinh = { type: 'Point', coordinates: da.he.toLL(i * 500 - 3000, (i % 3) * 200) }, tt = { Mã: `T${i}` }; return { khoa: `T${i}`, phan: 0, tt, hinh, ...veHinh(hinh, tt, cachVe, da.he.toXY) }; });
  await napLop(da, { ma: 'tram', ten: 'Trạm', nhom: 'them', mau: '#cc8844', phan: [{ ma: 'tram', vatLieu: { ten: 'them' } }], bang: { ten: 'dt', cot: { khoa: 'STRING' } }, cot, loaiHinh: ['diem'], cachVe }, ds);
  const b = await xuLy(da, 'tram');
  assert.deepEqual([b.phuongAn, b.cham.bang.find(x => x.ma === 'mot-tep').tam.xa.thay < 50, b.cham.bang.find(x => x.ma === 'luoi+net').tam.xa.thay], ['luoi+net', true, 100]);
});
