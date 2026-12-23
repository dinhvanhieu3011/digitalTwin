// Lớp trong kho qua máy chủ công khai (server/index.mjs, kho/phuc-vu.mjs, lop-ogc.mjs) và bộ dùng lớp (src/lop/nguon.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createServer } from '../server/index.mjs';
import { ghepMeta, moKhoCongKhai } from '../server/kho/phuc-vu.mjs';
import { congBo, docHienHanh, sua, taoDuAn, xuLy, datLop } from '../server/kho/lop.mjs';
import { apChiTiet, apDanhMuc } from '../server/kho/ho-so-de.mjs';
import { moNguon } from '../src/lop/nguon.js';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { duAnMau, GOC, khuNha, LOP_NHA, LOP_ONG, mangOng } from './helpers/kho-mau.mjs';

async function mo(t, { nen = true, ...tuy } = {}) {
  const { data, da, dong } = await duAnMau(t, { lop: [[LOP_ONG, mangOng()], [LOP_NHA, khuNha(20)]] });
  await xuLy(da, 'cap-nuoc'); await xuLy(da, 'nha'); await congBo(da, []);
  if (nen) { // bản dựng v7: một lớp nền, và chính mạng cấp nước ở dạng cũ
    const v = path.join(data, 'tiles', 'thu', 'v7');
    await fs.mkdir(path.join(v, 'doi-tuong'), { recursive: true }); await fs.mkdir(path.join(v, 'tai-san'), { recursive: true });
    await fs.writeFile(path.join(data, 'tiles', 'thu', 'hien-hanh.json'), '{"rev":7}');
    await fs.writeFile(path.join(v, 'meta.json'), JSON.stringify({ rev: 7, dang: 2, goc: GOC, vung: { tay: 1, nam: 1, dong: 2, bac: 2 }, layers: { 'duong-nuoc': { files: 3 }, 'ngam-cap-nuoc': { files: 9 }, 'qh-cap-nuoc': { files: 9 }, 'ngam-dien': { files: 1 } }, goi: { 'duong-nuoc': 'goi/duong-nuoc.tiles', 'ngam-cap-nuoc': 'goi/ngam-xa.tiles' }, haTang: { boMon: ['cap-nuoc', 'dien'], quyHoach: ['cap-nuoc'], mang: ['x'] } }));
    const cotKhoa = { ten: 'khoa', kieu: 'chu' };
    await fs.writeFile(path.join(v, 'lop.json'), JSON.stringify({ phienBan: 1, rev: 7, lop: [{ ma: 'duong-nuoc', ten: 'Đường', nhom: 'mat-bang', tile: [{ ma: 'duong-nuoc', trangThai: 'da-lam' }], soDoiTuong: 1, hop: [1, 1, 2, 2], hinh: ['Point'], cot: [cotKhoa] }, { ma: 'cap-nuoc', ten: 'Cấp nước cũ', tile: [], soDoiTuong: 5, cot: [cotKhoa] }] }));
    await fs.writeFile(path.join(v, 'doi-tuong', 'duong-nuoc.geojson'), JSON.stringify({ features: [{ type: 'Feature', id: 'd1', geometry: { type: 'Point', coordinates: [1.5, 1.5] }, properties: { khoa: 'd1' } }] }));
    await fs.writeFile(path.join(v, 'tai-san', 'chi-tiet-cap-nuoc.json'), JSON.stringify({ 'ong-1': { dn: 200, hangSX: 'A', truc: [[[0, 0, 0], [0, 100, 0]]] } }));
  }
  const s = createServer({ dataRoot: data, distRoot: data, log: () => {}, ...tuy });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  dong.push(() => new Promise(r => { s.close(r); s.closeAllConnections(); }));
  const goi = (p, headers = {}) => new Promise((ok, loi) => http.get({ port: s.address().port, path: p, headers }, r => { const b = []; r.on('data', x => b.push(x)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(b) })); }).on('error', loi));
  return { data, da, dong, goi, may: `http://127.0.0.1:${s.address().port}`, json: async p => { const r = await goi(p); assert.equal(r.status, 200, `${p}: ${r.body}`); return JSON.parse(r.body); } };
}

test('chỉ gửi tệp tên theo mã băm; kho đang sửa, bản chụp, cấu hình không lọt ra', async t => {
  const { goi, da } = await mo(t), h = await docHienHanh(da);
  for (const f of [h.tile.nha, h.goi.nha, h.danhMuc]) {
    const r = await goi(`/3d/thu/${f}`, { 'accept-encoding': 'br' });
    assert.deepEqual([r.status, r.headers['cache-control']], [200, 'public, max-age=31536000, immutable'], f);
  }
  assert.equal((await goi(`/3d/thu/${h.goi.nha}`, { 'accept-encoding': 'br' })).headers['content-encoding'], 'br');
  for (const f of ['hien-hanh.json', 'nhap.json', 'du-an.json', 'lich-su.jsonl', 'lop/nha/kho.db', 'lop/nha/lop.json', 'lop/nha/ban/1.db', 'lop/nha/ban/1.json', 'lop/nha/o/ab/../../kho.db', 'lop/nha/o/%2e%2e/kho.db', 'goi/ab/kho.db', 'lop/NHA/o/ab/0123456789abcdef.glb', 'lop/nha/o/ab/0123456789abcdef.db'])
    assert.ok([400, 404].includes((await goi(`/3d/thu/${f}`)).status), f);
});

test('meta.json: lớp trong kho đè lớp cùng tên của bản dựng, có ETag; công bố xong là thấy ngay', async t => {
  const { goi, json, da } = await mo(t), r = await goi('/3d/thu/meta.json', { 'accept-encoding': 'gzip, br' });
  assert.deepEqual([r.headers['cache-control'], r.headers['content-encoding']], ['no-cache', 'br']);
  assert.equal((await goi('/3d/thu/meta.json', { 'accept-encoding': 'gzip, br', 'if-none-match': r.headers.etag })).status, 304);
  const m = await json('/3d/thu/meta.json');
  assert.deepEqual([m.rev, m.kho.so, Object.keys(m.goi), Object.keys(m.layers).sort(), m.haTang], [7, 1, ['duong-nuoc'], ['duong-nuoc', 'ngam-cap-nuoc', 'ngam-dien', 'nha', 'qh-cap-nuoc'], { boMon: ['cap-nuoc', 'dien'], quyHoach: ['cap-nuoc'], mang: ['x'] }]);
  assert.equal(m.layers['ngam-cap-nuoc'].files, 1);
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 300 } }]);
  assert.equal((await json('/3d/thu/meta.json')).kho.so, 1, 'bản nháp chưa ra trang');
  await congBo(da, []);
  const m2 = await json('/3d/thu/meta.json');
  assert.deepEqual([m2.kho.so, m2.kho.tile.nha === m.kho.tile.nha, m2.kho.tile['ngam-cap-nuoc'] === m.kho.tile['ngam-cap-nuoc'], Object.keys(m2.kho.thayDoi)], [2, true, false, ['cap-nuoc']]);
});

test('ghép meta: mạng không còn đối tượng quy hoạch thì trang không hỏi lớp đó nữa', () => {
  const hh = { so: 1, phan: ['ngam-a', 'qh-a', 'ngam-b', 'qh-b'], tile: {}, goi: {}, layers: { 'ngam-a': {}, 'qh-b': {} } }, m = ghepMeta({ rev: 1, layers: { 'ngam-a': {}, 'qh-a': {}, x: {} }, haTang: { boMon: ['a'], quyHoach: ['a'] } }, hh, { phang: true });
  assert.deepEqual([m.haTang, Object.keys(m.layers).sort()], [{ boMon: ['a'], quyHoach: ['b'] }, ['ngam-a', 'qh-b', 'x']]);
});

test('dự án chỉ có trong kho (không có bản dựng) vẫn mở được; dự án lạ → 404', async t => {
  const { json, goi } = await mo(t, { nen: false }), m = await json('/3d/thu/meta.json');
  assert.deepEqual([m.rev, m.goc, m.caoDo.geoidN, Object.keys(m.kho.tile).length], [0, GOC, -25, 3]);
  assert.ok(m.vung.tay < GOC.lon && m.vung.dong > GOC.lon);
  assert.equal((await json('/ogc/thu/collections')).collections.length, 2);
  assert.deepEqual([(await goi('/3d/la/meta.json')).status, (await goi('/ogc/la')).status], [404, 404]);
});

test('tra đối tượng của lớp trong kho: khung toạ độ, lọc cột, phân trang, hồ sơ đã sửa; lớp nền vẫn đọc như cũ', async t => {
  const { json, goi, da } = await mo(t), day = '/ogc/thu/collections', cat = (await json(day)).collections;
  assert.deepEqual(cat.map(c => [c.id, c.title]), [['duong-nuoc', 'Đường'], ['cap-nuoc', 'Cấp nước'], ['nha', 'Nhà']]);
  assert.match(cat[1].links.find(l => l.rel === 'alternate').href, /\/3d\/thu\/ngam-cap-nuoc\/tileset\.json$/);
  assert.equal((await json(`${day}/duong-nuoc/items`)).numberMatched, 1);
  const ds = khuNha(20), r = await json(`${day}/nha/items?limit=5`);
  assert.deepEqual([r.numberMatched, r.numberReturned, r.features[0].id], [400, 5, 'nha-0-0']);
  assert.ok(r.links.some(l => l.rel === 'next'));
  assert.equal((await json(`${day}/nha/items?loai=thap`)).numberMatched, ds.filter(d => d.tt.loai === 'thap').length);
  assert.equal((await json(`${day}/nha/items?cao=5`)).numberMatched, ds.filter(d => d.tt.cao === 5).length);
  const [x0, y0, x1, y1] = [-60.3, -60.3, 40.3, 55.3], q0 = makeEllipsoidProjection(GOC.lat, GOC.lon), g = await json(`${day}/nha/items?limit=1000&bbox=${[...q0.toLL(x0, y0), ...q0.toLL(x1, y1)].join(',')}`);
  const mong = ds.filter(d => d.x1 >= x0 && d.x0 <= x1 && d.y1 >= y0 && d.y0 <= y1).length;
  assert.ok(mong > 10);
  assert.equal(g.numberMatched, mong);
  const nha = (await json(`${day}/nha/items/nha-3-4`)).geometry, d = ds.find(x => x.khoa === 'nha-3-4');
  assert.deepEqual([nha.type, nha.coordinates[0].length, nha.coordinates[0][2].map((v, i) => Math.abs(v - q0.toLL(d.x1, d.y1)[i]) < 2e-7)], ['Polygon', 5, [true, true]], 'kho không ghi hình riêng cho khối: suy từ vành');
  assert.deepEqual(cat[2].hinh, ['Polygon']);
  for (const [q, l] of [['mau=1', /không có cột mau/], ['limit=0', /limit/], ['bbox=1,2', /bbox/]]) { const e = await goi(`${day}/nha/items?${q}`); assert.equal(e.status, 400); assert.match(JSON.parse(e.body).description, l); }
  assert.equal((await goi(`${day}/nha/items/khong-co`)).status, 404);
  assert.equal((await goi(`${day}/cap-nuoc/items/co-1-1`)).status, 404, 'phụ kiện không có hồ sơ');

  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 300 }, dich: [0, 2, 0] }]);
  await congBo(da, []);
  const o = await json(`${day}/cap-nuoc/items/ong-1`);
  assert.deepEqual([o.properties.dn, o.properties.chiTiet.dn, o.properties.chiTiet.hangSX, o.properties.chiTiet.truc], [300, 300, 'A', [[[0, 2, 0], [0, 102, 0]]]]);
});

test('địa chỉ cố định /3d/<dự án>/<lớp>/tileset.json: phần mềm khác nối một lần, công bố bản mới thì tự thấy', async t => {
  const { may, json, goi, da } = await mo(t), dia = '/3d/thu/ngam-cap-nuoc/tileset.json', tep = async m => {
    const ds = [];
    await (async function di(t, goc) { if (t.content) { const u = new URL(t.content.uri, goc), r = await fetch(u); assert.equal(r.status, 200, u.pathname); ds.push(u.pathname); if (u.pathname.endsWith('.json')) await di((await r.json()).root, u); } for (const c of t.children ?? []) await di(c, goc); })(m.root, `${may}${dia}`);
    return ds;
  };
  await datLop(da, 'cap-nuoc', { phuongAn: 'luoi+net', thamSo: { tranKB: 60 } }); await xuLy(da, 'cap-nuoc'); await congBo(da, []);
  const r1 = await goi(dia), t1 = await tep(JSON.parse(r1.body));
  assert.ok(t1.length > 4 && t1.every(p => p.startsWith('/3d/thu/lop/cap-nuoc/')));
  assert.deepEqual([r1.headers['cache-control'], (await goi(dia, { 'if-none-match': r1.headers.etag })).status], ['no-cache', 304]);
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', dich: [0, 5, 0] }]); await congBo(da, []);
  const t2 = await tep(await json(dia));
  assert.ok(t2.some(p => !t1.includes(p)) && t2.some(p => t1.includes(p)), 'có ô mới, ô không đổi vẫn tệp cũ');
  assert.equal((await goi('/3d/thu/khong-co/tileset.json')).status, 404);
});

test('lớp đông: lọc theo cột có chỉ mục hoặc kèm khung toạ độ, còn lại báo rõ thay vì quét cả lớp', async t => {
  const { data, dong } = await mo(t), k = await moKhoCongKhai(data), { tra } = await k.doc('thu'), l = { ma: 'nha', soDoiTuong: 1e6 };
  dong.push(() => k.dong());
  assert.deepEqual(await tra.tim(l, { khung: null, loc: [['cao', 5]], limit: 1, offset: 0 }), { chuaDuoc: 'cao' });
  assert.equal((await tra.tim(l, { khung: null, loc: [], limit: 1, offset: 0 })).tong, 1e6, 'không lọc: lấy số đã đếm lúc công bố');
  assert.ok((await tra.tim(l, { khung: [GOC.lon - 1, GOC.lat - 1, GOC.lon + 1, GOC.lat + 1], loc: [['cao', 5]], limit: 1, offset: 0 })).tong > 0);
});

test('xem thử: máy chủ bật chế độ nháp thì thấy bản chưa công bố, không cản việc sửa tiếp', async t => {
  const { json, da } = await mo(t, { lopNhap: true });
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 300 } }]);
  assert.deepEqual([(await json('/3d/thu/meta.json')).kho.nhap, (await json('/ogc/thu/collections/cap-nuoc/items/ong-1')).properties.dn], [true, 300]);
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 350 } }]);
  assert.equal((await json('/ogc/thu/collections/cap-nuoc/items/ong-1')).properties.dn, 350);
});

test('bộ dùng lớp: địa chỉ, gói, danh mục, hồ sơ đã sửa', async t => {
  const { may, da } = await mo(t);
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { ten: 'Ống mới' } }]); await congBo(da, []);
  const n = await moNguon({ duAn: 'thu', may }), h = await docHienHanh(da);
  assert.deepEqual([n.diaChi('nha'), n.diaChi('duong-nuoc'), n.trongKho('ngam-cap-nuoc'), n.trongKho('duong-nuoc')], [`${may}/3d/thu/${h.tile.nha}`, `${may}/3d/thu/v7/duong-nuoc/tileset.json`, true, false]);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(await n.goi.lay(h.tile.nha, undefined, 'nha'))).asset, { version: '1.1' });
  assert.equal(await n.goi.lay('lop/nha/o/ab/khong-co.glb', undefined, 'nha'), null);
  assert.deepEqual((await n.danhMuc()).lop.map(l => l.ten), ['Đường', 'Cấp nước', 'Nhà']);
  assert.deepEqual(Object.keys(await n.thayDoi()), ['ong-1']);
  assert.equal((await n.tim('cap-nuoc', { loc: { ten: 'Ống mới' } })).tong, 1);
  assert.equal((await n.xem('cap-nuoc', 'ong-1')).ten, 'Ống mới');
});

test('hồ sơ đè: gộp từng nhánh, giữ trường không sửa, dời cả đường tim; đối tượng đã xoá biến mất', () => {
  const ds = [{ k: 'a', t: 'cũ', g: [1, 2] }, { k: 'b' }, { k: 'c', v: [1, 2, 3], s: 'x' }], de = { a: { muc: { t: 'mới' }, chiTiet: { hoSo: { tinhTrang: 'tot' }, dn: null }, dich: [1, 0, 2] }, b: null };
  assert.deepEqual(apDanhMuc(ds, de), [{ k: 'a', t: 'mới', g: [2, 2] }, ds[2]]);
  assert.equal(apDanhMuc(ds, de)[1], ds[2]);
  assert.deepEqual(apChiTiet({ dn: 5, hoSo: { ngayLap: 'n', tinhTrang: 'cũ' }, truc: [[[0, 0, 0]]] }, de.a), { hoSo: { ngayLap: 'n', tinhTrang: 'tot' }, truc: [[[1, 0, 2]]] });
  assert.equal(apChiTiet(undefined, undefined), undefined);
  assert.equal(typeof taoDuAn, 'function');
});
