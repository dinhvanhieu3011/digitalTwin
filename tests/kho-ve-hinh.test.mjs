import test from 'node:test';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { CACH_VE, danhDauCot, kiemCachVe, loaiHinh, veHinh } from '../server/kho/ve-hinh.mjs';
import { tamGiac } from '../server/kho/hinh.mjs';
import { apSua } from '../server/kho/doi-tuong.mjs';
import { glbDuongTim } from '../server/kho/xa.mjs';
import { getIO } from '../server/tiles/gltf-out.mjs';

const XY = (lon, lat) => [lon, lat], cv = kiemCachVe({}), P = (x, y) => ({ type: 'Point', coordinates: [x, y] });

test('điểm: ghim, trụ, khối đúng chỗ, đúng chiều cao; có mức nhìn xa dạng chấm', async () => {
  for (const kieu of ['ghim', 'tru', 'khoi']) {
    const d = veHinh(P(10, 20), { h: 8 }, kiemCachVe({ diem: { kieu, rong: 2, cotCao: 'h' } }, ['h']), XY), t = tamGiac(d);
    assert.ok(t.length > 0 && Math.abs(d.cao - 8) < 1e-4 && Math.abs(d.x - 10) < 1e-6 && Math.abs(d.y - 20) < 1e-6, kieu);
    assert.deepEqual(d.truc, [[[10, 20, 8]]]);
  }
  assert.equal(veHinh(P(0, 0), { h: 'x' }, kiemCachVe({ diem: { cotCao: 'h' } }, ['h']), XY).cao.toFixed(2), '5.00', 'cột không phải số thì lấy chiều cao mặc định');
  const root = (await (await getIO()).readBinary(await glbDuongTim([[[[1, 2, 3]]], [[[0, 0, 0], [50, 0, 0]]]], '#f00'))).getRoot(), mode = root.listMeshes().flatMap(m => m.listPrimitives()).map(p => [p.getMode(), p.getAttribute('POSITION').getCount()]);
  assert.deepEqual(mode.sort(), [[0, 1], [1, 2]], 'một chấm và một đoạn');
  assert.ok(await glbDuongTim([[[[1, 2, 3]]]], '#f00')); assert.equal(await glbDuongTim([], '#f00'), null);
  assert.ok(NodeIO);
});

test('đường: bán kính từ cột đường kính, đặt chìm được; vùng: mặt phẳng hoặc khối theo số tầng, có lỗ', () => {
  const d = veHinh({ type: 'MultiLineString', coordinates: [[[0, 0], [0, 0], [30, 0]], [[0, 5], [10, 5]]] }, { dn: 400 }, kiemCachVe({ duong: { cao: -2, cotDuongKinh: 'dn' } }, ['dn']), XY);
  assert.deepEqual([d.kieu, d.truc.length, d.truc[0].length, Math.round(d.cao * 100)], ['ong', 2, 2, -180]);
  const vung = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]]] };
  assert.equal(veHinh(vung, {}, cv, XY).cao.toFixed(2), '0.15');
  const c = kiemCachVe({ vung: { kieu: 'khoi', cotCao: 'tang', heSo: 3.3 } }, ['tang']), k = veHinh(vung, { tang: 4 }, c, XY);
  assert.equal(k.cao.toFixed(1), '13.2');
  assert.equal(JSON.parse(k.dang).lo.length, 1);
  assert.equal(k.truc, null);
  // sửa số tầng thì khối cao lên đúng hệ số, lỗ còn nguyên
  const lop = { ma: 'n', phan: [{ ma: 'n' }], cot: danhDauCot([{ ten: 'tang', kieu: 'so' }], c, ['vung']) };
  const { moi } = apSua(lop, { ...k, khoa: 'a', phan: 0, tt: { tang: 4 }, hang: null, hinh: vung }, { thuocTinh: { tang: 6 }, dich: [1, 0, 0] }, { toLL: (x, y) => [x, y] });
  assert.deepEqual([moi.cao.toFixed(1), JSON.parse(moi.dang).lo[0][0], moi.hinh.coordinates[0][0]], ['19.8', [3, 2], [1, 0]]);
});

test('hình hỏng và cách vẽ sai: báo đúng chỗ', () => {
  assert.deepEqual(['Point', 'MultiPolygon', 'GeometryCollection'].map(loaiHinh), ['diem', 'vung', null]);
  assert.throws(() => veHinh(null, {}, cv, XY), /không có hình/);
  assert.throws(() => veHinh({ type: 'GeometryCollection', geometries: [] }, {}, cv, XY), /chưa vẽ được loại hình GeometryCollection/);
  assert.throws(() => veHinh({ type: 'Polygon', coordinates: [[[0, 0], [1, 1], [0, 0]]] }, {}, cv, XY), /không đủ ba đỉnh/);
  assert.throws(() => veHinh({ type: 'LineString', coordinates: [[0, 0], [0, 0]] }, {}, cv, XY), /ngắn hơn/);
  assert.throws(() => veHinh(P(NaN, 1), {}, cv, XY), /không phải là số/);
  assert.throws(() => kiemCachVe({ diem: { cao: -1 } }), /chiều cao điểm phải là số/);
  assert.throws(() => kiemCachVe({ vung: { cotCao: 'la' } }, ['a']), /không có cột "la"/);
  assert.throws(() => kiemCachVe({ duong: { banKinh: '1' } }), /bán kính ống/);
  assert.throws(() => kiemCachVe({ la: {} }), /không có loại hình "la"/);
  assert.equal(CACH_VE.diem.kieu, 'ghim');
});
