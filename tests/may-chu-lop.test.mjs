// Đường dẫn có số bản, xem thử bản nháp, máy chủ lớp OGC API – Features (server/index.mjs, server/lop-ogc.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { createServer } from '../server/index.mjs';

let root, chinh, nhap;
const mo = async opt => { const s = createServer({ dataRoot: root, distRoot: path.join(root, 'dist'), log: () => {}, ...opt }); await new Promise(r => s.listen(0, '127.0.0.1', r)); return { s, url: `http://127.0.0.1:${s.address().port}` }; };
const lay = async (d, may = chinh, headers = {}) => { const r = await fetch(may.url + d, { headers }); return { status: r.status, h: r.headers, body: await r.text() }; };
const j = async (d, may) => { const r = await lay(d, may); return { ...r, body: JSON.parse(r.body) }; };

const diem = (id, lon, lat, p) => ({ type: 'Feature', id, geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { khoa: id, ...p } });
const VAN = [diem('ifc:a$1', 106.80, 20.98, { loai: 'van', dn: 160, tinhTrang: 'tot' }), diem('ifc:b', 106.81, 20.98, { loai: 'van', dn: 315 }),
  { type: 'Feature', id: 'ifc:c', geometry: { type: 'LineString', coordinates: [[106.82, 20.97], [106.84, 20.99]] }, properties: { khoa: 'ifc:c', loai: 'ong', dn: 160 } }];
const LOP = { phienBan: 1, rev: 54, goc: { lon: 106.82, lat: 20.98 }, lop: [
  { ma: 'cap-nuoc', ten: 'Cấp nước', nhom: 'ngam', mau: '#3B82F6', tile: [{ ma: 'ngam-cap-nuoc', trangThai: 'da-lam' }, { ma: 'qh-cap-nuoc', trangThai: 'quy-hoach' }], soDoiTuong: 3, hop: [106.8, 20.97, 106.84, 20.99], hinh: ['Point', 'LineString'], hoSo: ['cap-nuoc'],
    cot: [{ ten: 'khoa', kieu: 'chu' }, { ten: 'loai', kieu: 'chu', giaTri: ['ong', 'van'] }, { ten: 'dn', kieu: 'so' }, { ten: 'tinhTrang', kieu: 'chu', minhHoa: true }] },
  { ma: 'mat-phang', ten: 'Nền sơ đồ', nhom: 'nen', tile: [{ ma: 'mat-phang', trangThai: 'da-lam' }], soDoiTuong: 0 }] };

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'lop-'));
  const t = path.join(root, 'tiles', 'sk');
  const ghi = async (f, v) => { await fs.mkdir(path.dirname(path.join(t, f)), { recursive: true }); await fs.writeFile(path.join(t, f), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)); };
  await ghi('hien-hanh.json', { rev: 54 });
  for (const [b, rev] of [['v53', 53], ['v54', 54], ['nhap-55', 55], ['tho-52', 52]]) await ghi(`${b}/meta.json`, { rev });
  const lon = JSON.stringify({ x: 'kênh '.repeat(600) });
  await ghi('v54/lo/tileset.json', lon);
  await ghi('v54/lo/tileset.json.br', brotliCompressSync(lon));
  await ghi('v54/lop.json', LOP);
  await ghi('v54/doi-tuong/cap-nuoc.geojson', { type: 'FeatureCollection', features: VAN });
  await ghi('v54/tai-san/chi-tiet-cap-nuoc.json', { 'ifc:a$1': { hoSo: { donViLap: 'X' } } });
  await fs.mkdir(path.join(root, 'dist', 'vi-du'), { recursive: true });
  await fs.writeFile(path.join(root, 'dist', 'vi-du', 'lop.html'), '<!doctype html>');
  chinh = await mo(); nhap = await mo({ banNhap: 55 });
});
after(async () => { for (const m of [chinh, nhap]) await new Promise(r => m.s.close(r)); await fs.rm(root, { recursive: true, force: true }); });

test('đường dẫn có số bản: cache vĩnh viễn, gửi tệp .br nén sẵn; bản cũ đã công bố vẫn đọc được', async () => {
  const r = await fetch(`${chinh.url}/3d/sk/v54/lo/tileset.json`, { headers: { 'accept-encoding': 'br' } });
  assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(r.headers.get('content-encoding'), 'br');
  assert.ok(Number(r.headers.get('content-length')) < 200);
  assert.match((await r.json()).x, /^kênh /);
  assert.equal((await j('/3d/sk/v53/meta.json')).body.rev, 53);
  const c = await lay('/3d/sk/lo/tileset.json');
  assert.deepEqual([c.status, c.h.get('cache-control')], [200, 'no-cache']); // trang cũ còn mở
  assert.equal((await lay('/3d/sk/meta.json')).h.get('cache-control'), 'no-cache');
});

test('bản nháp và ô thô không lộ ra ngoài; chỉ máy chủ bật xem thử mới thấy nháp', async () => {
  for (const d of ['/3d/sk/v55/meta.json', '/3d/sk/nhap-55/meta.json', '/3d/sk/v52/meta.json', '/3d/sk/tho-52/meta.json']) assert.equal((await lay(d)).status, 404, d);
  assert.equal((await j('/3d/sk/meta.json', nhap)).body.rev, 55);
  assert.equal((await j('/3d/sk/v55/meta.json', nhap)).body.rev, 55);
  assert.equal((await j('/3d/sk/v54/meta.json', nhap)).body.rev, 54);
});

test('trang gốc, chuẩn hỗ trợ, mô tả API: đủ liên kết để phần mềm GIS tự tìm', async () => {
  const g = (await j('/ogc/sk')).body, rel = r => g.links.find(l => l.rel === r)?.href;
  for (const r of ['service-desc', 'conformance', 'data']) assert.equal((await lay(rel(r).replace(chinh.url, ''))).status, 200, r);
  assert.ok((await j('/ogc/sk/conformance')).body.conformsTo.includes('http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/core'));
  const api = await j('/ogc/sk/api');
  assert.match(api.h.get('content-type'), /openapi\+json;version=3\.0/);
  assert.ok(api.body.paths['/collections/cap-nuoc/items'].get.parameters.some(p => p.name === 'loai' && p.schema.enum.length === 2));
});

test('danh mục lớp: chỉ lớp có đối tượng, có địa chỉ 3D Tiles của đúng bản, ghi rõ cột minh hoạ', async () => {
  const { collections } = (await j('/ogc/sk/collections')).body;
  assert.deepEqual(collections.map(c => c.id), ['cap-nuoc']);
  const [c] = collections;
  assert.deepEqual(c.links.filter(l => l.type === 'application/json+3dtiles').map(l => l.href), [`${chinh.url}/3d/sk/v54/ngam-cap-nuoc/tileset.json`, `${chinh.url}/3d/sk/v54/qh-cap-nuoc/tileset.json`]);
  assert.match(c.description, /tinhTrang là số liệu minh hoạ/);
  assert.deepEqual((await j('/ogc/sk/collections/cap-nuoc')).body, c);
});

test('tra đối tượng: lọc cột, bbox, phân trang, liên kết trang sau', async () => {
  const id = r => r.body.features.map(d => d.id), items = q => j(`/ogc/sk/collections/cap-nuoc/items${q}`);
  assert.deepEqual(id(await items('')), ['ifc:a$1', 'ifc:b', 'ifc:c']);
  assert.deepEqual(id(await items('?loai=van&dn=160')), ['ifc:a$1']);
  assert.deepEqual(id(await items('?bbox=106.795,20.975,106.805,20.985')), ['ifc:a$1']);
  assert.deepEqual(id(await items('?bbox=106.825,20.975,106.83,20.98')), ['ifc:c']); // tuyến cắt qua khung
  const mot = await items('?limit=2');
  assert.match(mot.h.get('content-type'), /application\/geo\+json/);
  assert.deepEqual([mot.body.numberMatched, mot.body.numberReturned], [3, 2]);
  const sau = mot.body.links.find(l => l.rel === 'next').href;
  const hai = await j(sau.replace(chinh.url, ''));
  assert.deepEqual(id(hai), ['ifc:c']);
  assert.ok(!hai.body.links.some(l => l.rel === 'next'));
});

test('một đối tượng: kèm hồ sơ; khoá có ký tự đặc biệt', async () => {
  const r = await j(`/ogc/sk/collections/cap-nuoc/items/${encodeURIComponent('ifc:a$1')}`);
  assert.equal(r.body.properties.chiTiet.hoSo.donViLap, 'X');
  assert.equal((await j('/ogc/sk/collections/cap-nuoc/items/ifc:b')).body.properties.chiTiet, undefined);
});

test('yêu cầu sai: 400 / 404 kèm lý do, không lộ đường dẫn máy chủ', async () => {
  for (const [d, st] of [
    ['/ogc/sk/collections/cap-nuoc/items?mau=do', 400], ['/ogc/sk/collections/cap-nuoc/items?limit=0', 400], ['/ogc/sk/collections/cap-nuoc/items?bbox=1,2,3', 400], ['/ogc/sk/collections/cap-nuoc/items?bbox=1,,3,4', 400],
    ['/ogc/sk/collections?x=1', 400], ['/ogc/sk/collections/khong-co', 404], ['/ogc/sk/collections/mat-phang', 404], ['/ogc/sk/collections/cap-nuoc/items/khong', 404], ['/ogc/sk/la', 404], ['/ogc/khong-co', 404],
  ]) {
    const r = await lay(d);
    assert.equal(r.status, st, d);
    assert.ok(JSON.parse(r.body).description, d);
    assert.ok(!r.body.includes(root) && !r.body.includes('tiles\\'), d);
  }
  assert.equal((await fetch(`${chinh.url}/ogc/sk/collections`, { method: 'POST' })).status, 405);
  assert.equal((await lay('/vi-du/lop.html')).status, 200);
  assert.equal((await lay('/vi-du/khong.html')).status, 404);
});
