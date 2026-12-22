import test from 'node:test';
import assert from 'node:assert/strict';
import { moNguon, KhongThay } from '../src/lop/nguon.js';
import { dongGoi } from '../server/tiles/toan-canh.mjs';

const META = { rev: 54, dang: 2, goc: { lon: 1, lat: 2 }, vung: {}, goi: { lo: 'goi/lo.tiles', 'ngam-a': 'goi/xa.tiles', 'qh-a': 'goi/xa.tiles' } };
function may(tra) {
  const goi = [];
  return { goi, tai: async url => { goi.push(url); const v = tra[url.split('?')[0]]; if (v === undefined) return new Response('{"loi":"chua-dung-tile"}', { status: 404 }); return new Response(v instanceof Uint8Array ? v : JSON.stringify(v)); } };
}

test('nguồn: chỉ meta.json không có số bản; hai lớp chung một gói chỉ tải một lần', async () => {
  const m = may({ '/3d/sk/meta.json': META, '/3d/sk/v54/lop.json': { lop: [] }, '/3d/sk/v54/goi/xa.tiles': dongGoi([['ngam-a/xa.glb', Buffer.from([1])], ['qh-a/xa.glb', Buffer.from([2, 3])]]) });
  const n = await moNguon({ duAn: 'sk', tai: m.tai });
  assert.deepEqual([n.goc, n.toiUu], ['/3d/sk/v54', true]);
  await n.danhMuc(); await n.danhMuc();
  assert.deepEqual([...await n.goi.lay('ngam-a/xa.glb')], [1]);
  assert.deepEqual([...await n.goi.lay('qh-a/xa.glb')], [2, 3]);
  assert.equal(await n.goi.lay('ngam-a/g-0.glb'), null); // không có trong gói → tải rời
  assert.equal(await n.goi.lay('cay-den/t-0.glb'), null); // lớp không có gói
  assert.equal(await n.goi.lay('lo/t-0.glb'), null); // gói 404 → tải rời
  assert.deepEqual(m.goi, ['/3d/sk/meta.json', '/3d/sk/v54/lop.json', '/3d/sk/v54/goi/xa.tiles', '/3d/sk/v54/goi/lo.tiles']);
});

test('nguồn: tra đối tượng ghép đúng tham số; đối tượng không có → null', async () => {
  const f = { type: 'Feature', id: 'ifc:a$', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { khoa: 'ifc:a$', loai: 'van' } };
  const m = may({ '/3d/sk/meta.json': META, '/ogc/sk/collections/cap-nuoc/items': { numberMatched: 7, features: [f] } });
  const n = await moNguon({ duAn: 'sk', tai: m.tai });
  const r = await n.tim('cap-nuoc', { khung: [1, 2, 3, 4], loc: { loai: 'van' }, toiDa: 1 });
  assert.deepEqual(r, { tong: 7, doiTuong: [{ khoa: 'ifc:a$', loai: 'van', hinh: f.geometry }] });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(m.goi[1].split('?')[1])), { limit: '1', offset: '0', bbox: '1,2,3,4', loai: 'van' });
  assert.equal(await n.xem('cap-nuoc', 'ifc:x/y'), null);
  assert.equal(m.goi[2], '/ogc/sk/collections/cap-nuoc/items/ifc%3Ax%2Fy');
});

test('nguồn: chưa có bản dựng → KhongThay kèm mã; dữ liệu mới hơn trang → mời tải lại', async () => {
  await assert.rejects(moNguon({ duAn: 'sk', tai: may({}).tai }), e => e instanceof KhongThay && e.loi === 'chua-dung-tile');
  await assert.rejects(moNguon({ duAn: 'sk', tai: may({ '/3d/sk/meta.json': { ...META, dang: 3 } }).tai }), /tải lại trang/);
});
