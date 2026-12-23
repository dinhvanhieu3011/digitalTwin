// Đọc tệp tải lên cho trang quản lý: hệ toạ độ, GeoJSON, CSV, Shapefile.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { docLop, sua, xuLy } from '../server/kho/lop.mjs';
import { motDong } from '../server/kho/tra-dong.mjs';
import { docThu, moZip, soCua } from '../server/quan-tri/doc-tep.mjs';
import { HE, hePrj, heTheoTen, layHe, tuNhan } from '../server/quan-tri/he-toa-do.mjs';
import { maTuTen, napTep } from '../server/quan-tri/nap-tep.mjs';
import { duAnMau } from './helpers/kho-mau.mjs';

// [EPSG, x Đông, y Bắc, kinh độ, vĩ độ] tính bằng PROJ (pyproj 3.8.0)
const PROJ = [[5897, 600000, 2300000, 105.96242280873918, 20.78996792491545], [5897, 512345.678, 2325000.5, 105.12065360289455, 21.01845512536401], [5898, 390000, 2320000, 106.944028750966, 20.970023747725136], [3405, 680000, 2320000, 106.73331184350064, 20.97080135322388], [3406, 300000, 1900000, 109.12140856018556, 17.17501829216443], [32648, 680000, 2320000, 106.73143228424539, 20.971797366678317], [32649, 300000, 1900000, 109.11958017735789, 17.17604844689646], [3857, 11891500, 2390000, 106.8231620110729, 20.984244399051477]];
const TAM = [106.8258, 20.98036];

test('đổi hệ toạ độ khớp PROJ tới 1 mm', () => {
  for (const [epsg, x, y, lon, lat] of PROJ) {
    const h = HE.find(h => h.epsg.includes(epsg)), [a, b] = h.doi(x, y);
    assert.ok(Math.abs(a - lon) * 104000 < 0.001 && Math.abs(b - lat) * 110700 < 0.001, `EPSG ${epsg}: lệch ${(a - lon) * 104000} m, ${(b - lat) * 110700} m`);
  }
});

test('tự nhận hệ toạ độ: kinh vĩ độ, đảo trục, VN-2000 đúng kinh tuyến trục của tỉnh', () => {
  const nguoc = (ma, [lon, lat]) => { const h = layHe(ma); let x = 500000, y = lat * 110600; for (let i = 0; i < 30; i++) { const [a, b] = h.doi(x, y); x += (lon - a) * 104000; y += (lat - b) * 110700; } return [x, y]; };
  assert.deepEqual(tuNhan([TAM], TAM), { ma: 'wgs84', daoTruc: false, cachKm: 0, chac: true });
  assert.deepEqual(tuNhan([[TAM[1], TAM[0]]], TAM), { ma: 'wgs84', daoTruc: true, cachKm: 0, chac: true });
  for (const k of [107, 107.75, 105]) { const p = nguoc(`vn2000-${k}`, TAM); assert.deepEqual(tuNhan([p], TAM), { ma: `vn2000-${k}`, daoTruc: false, cachKm: 0, chac: true }); assert.equal(tuNhan([[p[1], p[0]]], TAM).daoTruc, true, 'X là hướng Bắc như bản vẽ trong nước'); }
  const u = tuNhan([nguoc('utm48', TAM)], TAM);
  assert.deepEqual([u.ma, u.chac], ['vn2000-mui48', false], 'UTM và VN-2000 múi 6 độ chỉ lệch 220 m: đoán được nhưng phải hỏi lại');
  assert.equal(tuNhan([[5, 50]], TAM).chac, false, 'dữ liệu ở châu Âu không thuộc khu này');
  assert.deepEqual([tuNhan([[10.8, 106.7]]).daoTruc, tuNhan([[106.7, 10.8]]).daoTruc], [true, false]);
  assert.equal(tuNhan([[600000, 2300000]]).chac, false);
});

test('tên hệ ghi trong tệp', () => {
  assert.deepEqual(['urn:ogc:def:crs:OGC:1.3:CRS84', 'EPSG:4326', 'urn:ogc:def:crs:EPSG::32648', 'EPSG:5899', null].map(heTheoTen), ['wgs84', 'wgs84', 'utm48', 'vn2000-107.75', null]);
  assert.throws(() => heTheoTen('EPSG:2154'), /chưa hỗ trợ: EPSG:2154/);
  assert.throws(() => layHe('la'), /không có hệ toạ độ/);
});

// ---------------- đọc tệp ----------------
const thuMuc = async t => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'doc-tep-')); t.after(() => fs.rm(d, { recursive: true, force: true })); return d; };
const ghi = async (t, ten, noi) => { const f = path.join(await thuMuc(t), ten); await fs.writeFile(f, noi); return f; };
const hut = f => Buffer.from(f.replace(/\s+/g, ''), 'hex');

test('GeoJSON: đọc từng đối tượng, crs khai trong tệp, dòng hỏng được nêu số thứ tự', async t => {
  const f = (id, x, tt = {}) => ({ type: 'Feature', id, geometry: { type: 'Point', coordinates: [x, 20.98, 3] }, properties: tt });
  const tep = await ghi(t, 'a.geojson', JSON.stringify({ type: 'FeatureCollection', name: 'chuỗi có "ngoặc {[ và \\ ', features: [f('a', 106.82, { 'Tên "x"': 'Một', cao: 3 }), { type: 'Feature', geometry: null, properties: {} }, f('b', 106.83, { 'Tên "x"': 'Hai', cao: 4.5, them: { a: 1 } }), { type: 'Feature', geometry: { type: 'LineString', coordinates: [[1, 2]] }, properties: {} }], crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } } }));
  const r = docThu(tep, { tam: TAM });
  assert.deepEqual([r.kieu, r.tong, r.loi, r.loaiHinh, r.coCao], ['geojson', 2, { so: 2, ds: [{ so: 2, loi: 'không có hình' }, { so: 4, loi: 'đường phải có ít nhất hai điểm' }] }, { diem: 2, duong: 0, vung: 0 }, true]);
  assert.deepEqual(r.cot.map(c => [c.ten, c.kieu, c.co]), [['id', 'chu', 2], ['Tên x', 'chu', 2], ['cao', 'so', 2], ['them', 'chu', 1]]);
  assert.deepEqual([r.goiY.khoa, r.goiY.ten, r.goiY.cao, r.he.ma, r.he.chac, r.xa.so], ['id', 'Tên x', { cot: 'cao', heSo: 1 }, 'wgs84', true, 0]);
  const mot = await ghi(t, 'b.json', JSON.stringify({ type: 'Polygon', coordinates: [[[106.8, 21], [106.81, 21], [106.81, 21.01], [106.8, 21]]] }));
  assert.deepEqual(docThu(mot).loaiHinh, { diem: 0, duong: 0, vung: 1 }, 'một hình trần cũng đọc được');
  await assert.rejects(async () => docThu(await ghi(t, 'c.json', '{"type":"FeatureCollection","features":[{"type":"Feature"')), /cắt giữa chừng/);
  assert.equal(docThu(await ghi(t, 'd.json', '{"type":"FeatureCollection","features":[]}')).tong, 0);
});

test('GeoJSON lớn hơn một khúc đọc: không mất, không lặp đối tượng ở chỗ nối', async t => {
  const n = 30000, tep = await ghi(t, 'to.geojson', `{"type":"FeatureCollection","features":[${Array.from({ length: n }, (_, i) => JSON.stringify({ type: 'Feature', geometry: { type: 'Point', coordinates: [106.8 + i / 1e6, 20.98] }, properties: { ma: `Đ-${i}`, ghi: 'á'.repeat(i % 7) } })).join(',\n')}]}`);
  assert.ok((await fs.stat(tep)).size > 3 << 20);
  const r = docThu(tep, { tam: TAM });
  assert.deepEqual([r.tong, r.loi.so, r.goiY.khoa, r.mau.length], [n, 0, 'ma', 1500]);
});

test('CSV: tự nhận dấu ngăn cách, dấu phẩy thập phân, bảng mã, cột toạ độ; báo đúng số dòng hỏng', async t => {
  const a = docThu(await ghi(t, 'a.csv', '\uFEFFMã;Tên điểm;Kinh độ;Vĩ độ;Cao độ (m);SĐT\r\nC1;"Cổng ""chính""\r\nphía đông";106,8258;20,9804;1.234,5;0912345678\r\n\r\nC2;Trạm;;20,98;3;\r\nC3;Kho;abc;20,98;3;1\r\nC4;Bể;106,83;20,985;12;2\r\n'), { tam: TAM });
  assert.deepEqual([a.tong, a.toaDo, a.loi.ds], [2, { x: 'Kinh độ', y: 'Vĩ độ' }, [{ so: 5, loi: 'toạ độ không đọc được: "", "20,98"' }, { so: 6, loi: 'toạ độ không đọc được: "abc", "20,98"' }]]);
  assert.deepEqual(a.cot.map(c => [c.ten, c.kieu, c.mau[0]]), [['Mã', 'chu', 'C1'], ['Tên điểm', 'chu', 'Cổng "chính"\r\nphía đông'], ['Cao độ (m)', 'so', '1.234,5'], ['SĐT', 'chu', '0912345678']]);
  assert.deepEqual([a.goiY, a.cot[2].lon], [{ khoa: 'Mã', ten: 'Tên điểm', cao: null, duongKinh: null }, 1234.5], 'cao độ không phải chiều cao');
  const b = docThu(await ghi(t, 'b.txt', Buffer.from('sep=,\nname,lat,lon\nC\xe1ng,20°58\'49.3"N,106°49\'33"E\n', 'latin1')), { tam: TAM });
  assert.deepEqual([b.tong, b.cot[0].mau, b.mau[0].map(v => v.toFixed(4))], [1, ['Cáng'], ['106.8258', '20.9804']]);
  const c = docThu(await ghi(t, 'c.csv', 'id,geom,so_tang\n1,"POLYGON((106.82 20.98,106.83 20.98,106.83 20.99,106.82 20.98))",5\n2,"MULTIPOINT((106.82 20.98),(106.83 20.98))",3\n3,LINESTRING Z (106.82 20.98 1),2\n4,0101000020E6100000A4703D0AD7B35A40AE47E17A14FE3440,1\n'));
  assert.deepEqual([c.toaDo, c.loaiHinh, c.loi.ds.map(l => l.so), c.goiY.cao], [{ hinh: 'geom' }, { diem: 1, duong: 0, vung: 1 }, [4, 5], { cot: 'so_tang', heSo: 3.3 }]);
  assert.match(c.loi.ds[1].loi, /ST_AsText/);
  const d = await ghi(t, 'd.csv', 'a,b,c\n1,106.82,20.98\n');
  assert.deepEqual(docThu(d), { kieu: 'csv', thieuToaDo: true, cotTep: ['a', 'b', 'c'] });
  assert.equal(docThu(d, { cotX: 'b', cotY: 'c' }).tong, 1);
  assert.throws(() => docThu(d, { cotX: 'la', cotY: 'c' }), /không có cột "la"/);
  await assert.rejects(async () => docThu(await ghi(t, 'e.csv', 'x,y\n1,2\n"3,4\n')), /dòng 3 thiếu dấu ngoặc kép/);
  assert.deepEqual([soCua('0123', false), soCua('1,234.5', false), soCua('79.695', true), soCua('79.695', false), soCua('1234567890123456', false)], [null, 1234.5, 79695, 79.695, null]);
});

/** Zip không nén, đủ để thử (cùng cấu trúc với tệp thật). */
function goiZip(tep) {
  const ra = [], ml = []; let o = 0;
  for (const [ten, d] of tep) {
    const t = Buffer.from(ten), h = Buffer.alloc(30), m = Buffer.alloc(46), n = deflateRawSync(d);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(n.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(t.length, 26);
    m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(8, 10); m.writeUInt32LE(n.length, 20); m.writeUInt32LE(d.length, 24); m.writeUInt16LE(t.length, 28); m.writeUInt32LE(o, 42);
    ra.push(h, t, n); ml.push(m, t); o += 30 + t.length + n.length;
  }
  const c = Buffer.concat(ml), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(tep.length, 8); e.writeUInt16LE(tep.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(o, 16);
  return Buffer.concat([...ra, c, e]);
}
/** Shapefile điểm một cột chữ. */
function shpDiem(ds) {
  const dau = (n, kieu) => { const b = Buffer.alloc(100); b.writeInt32BE(9994, 0); b.writeInt32BE(n / 2, 24); b.writeInt32LE(1000, 28); b.writeInt32LE(kieu, 32); return b; };
  const shp = Buffer.concat([dau(100 + ds.length * 28, 1), ...ds.map(([, x, y], i) => { const b = Buffer.alloc(28); b.writeInt32BE(i + 1, 0); b.writeInt32BE(10, 4); b.writeInt32LE(1, 8); b.writeDoubleLE(x, 12); b.writeDoubleLE(y, 20); return b; })]);
  const h = Buffer.alloc(65); h[0] = 3; h[1] = 126; h[2] = 1; h[3] = 1; h.writeUInt32LE(ds.length, 4); h.writeUInt16LE(65, 8); h.writeUInt16LE(21, 10); h.write('MA', 32, 'latin1'); h[43] = 67; h[48] = 20; h[64] = 13;
  return { shp, dbf: Buffer.concat([h, ...ds.map(([ma]) => { const b = Buffer.alloc(21, 32); Buffer.from(ma).copy(b, 1); return b; }), Buffer.from([26])]) };
}
const PRJ = 'PROJCS["VN_2000_TM_3_107_45",GEOGCS["GCS_VN_2000",DATUM["D_Vietnam_2000",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",107.75],PARAMETER["Scale_Factor",0.9999],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';

test('Shapefile: đọc zip, chữ tiếng Việt, hệ toạ độ theo .prj có tính lệch gốc VN-2000', async t => {
  const { shp, dbf } = shpDiem([['Trạm 1', 403900, 2320500], ['Trạm 2', 404000, 2320600]]), tep = await ghi(t, 'a.zip', goiZip([['bo/tram.shp', shp], ['bo/tram.dbf', dbf], ['bo/tram.prj', Buffer.from(PRJ)], ['__MACOSX/bo/._tram.shp', Buffer.from('x')]]));
  const r = docThu(tep, { tam: TAM });
  assert.deepEqual([r.kieu, r.tong, r.cot[0].mau, r.he.ma, r.he.chac, r.xa.so], ['shp', 2, ['Trạm 1', 'Trạm 2'], 'vn2000-107.75', true, 0]);
  const [lon, lat] = layHe('vn2000-107.75').doi(403900, 2320500);
  assert.deepEqual(r.mau[0], [lon, lat]);
  const hai = await ghi(t, 'b.zip', goiZip([['a.shp', shp], ['a.dbf', dbf], ['b.shp', shp]]));
  assert.deepEqual(docThu(hai, { tam: TAM }), { kieu: 'shp', nhieu: ['a', 'b'] });
  assert.equal(docThu(hai, { tam: TAM, trong: 'a' }).he.ma, 'vn2000-107.75', 'không có .prj thì đoán theo chỗ dữ liệu rơi xuống');
  await assert.rejects(async () => docThu(await ghi(t, 'c.zip', goiZip([['a.txt', Buffer.from('a')]]))), /không có tệp .shp/);
  await assert.rejects(async () => docThu(await ghi(t, 'd.shp', shp)), /nén cả bộ Shapefile/);
  await assert.rejects(async () => docThu(await ghi(t, 'e.zip', goiZip([['a.shp', shp]]).subarray(0, 90))), /zip hỏng/);
  await assert.rejects(async () => moZip(await ghi(t, 'f.zip', goiZip([['a.shp', Buffer.alloc(5000)]])), { toiDa: 1000 }), /bung ra quá/);
  for (const [prj, ma] of [['GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984"]]', 'wgs84'], ['PROJCS["WGS_1984_UTM_Zone_48N",GEOGCS["GCS_WGS_1984"],PARAMETER["False_Easting",500000.0],PARAMETER["Central_Meridian",105.0],PARAMETER["Scale_Factor",0.9996]]', 'utm48'], ['GEOGCS["GCS_VN_2000"]', 'vn2000'], ['', null]]) assert.equal(hePrj(prj), ma);
  assert.throws(() => hePrj('PROJCS["Pulkovo_1995_GK_Zone_18",PARAMETER["Central_Meridian",105.0]]'), /Pulkovo_1995/);
});

test('loại tệp chưa hỗ trợ thì nói rõ', async t => {
  for (const [ten, noi, loi] of [['a.kml', '<?xml version="1.0"?><kml/>', /hiện nhận GeoJSON, CSV/], ['a.gpkg', 'SQLite format 3\0', /hiện nhận/], ['a.csv', '', /tệp rỗng/], ['b.csv', 'chỉ có một dòng', /một dòng tên cột/], ['a.bin', hut('00 01 02 03 04 05'), /hiện nhận/]]) await assert.rejects(async () => docThu(await ghi(t, ten, noi)), loi, ten);
});

test('nạp tệp thành lớp: khoá theo cột mã, thuộc tính đúng kiểu, dòng lỗi phải được đồng ý mới bỏ qua', async t => {
  const { da } = await duAnMau(t, { lop: [] });
  const tep = await ghi(t, 'nha.csv', 'Mã nhà,Tên,lon,lat,Số tầng\nN/1,Xưởng A,106.8258,20.9804,3\nN2,Xưởng B,106.8268,20.9804,\nN3,Hỏng,,,2\n');
  await assert.rejects(napTep(da, tep, { ma: 'nha-moi', ten: 'Nhà mới' }), /1 dòng lỗi. dòng 4: không có toạ độ/);
  const r = await napTep(da, tep, { ma: 'nha-moi', ten: 'Nhà mới', mau: '#336699', boLoi: true }, { tenTep: 'nha.csv', nguoi: 'an' });
  assert.deepEqual([r.so, r.boQua.length], [2, 1]);
  const l = await docLop(da, 'nha-moi');
  assert.deepEqual([l.cot, l.nhom, l.cotTen, l.bang.tu, l.nguon.cotKhoa, l.phan[0].vatLieu], [[{ ten: 'Mã nhà', kieu: 'chu', chiDoc: true }, { ten: 'Tên', kieu: 'chu' }, { ten: 'Số tầng', kieu: 'so' }], 'them', 'Tên', { ten: 'Tên' }, 'Mã nhà', { ten: 'them' }]);
  const d = await motDong(da, 'nha-moi', 'N-1');
  assert.deepEqual([d.tt, d.viTri.map(Math.round)], [{ 'Mã nhà': 'N/1', Tên: 'Xưởng A', 'Số tầng': 3 }, [0, 4, 5]], 'dấu / trong mã đổi thành - vì khoá nằm trong địa chỉ');
  await xuLy(da, 'nha-moi'); await sua(da, 'nha-moi', [{ khoa: 'N2', thuocTinh: { Tên: 'Đổi' } }], { nguoi: 'an' });
  const moi = await ghi(t, 'nha2.csv', 'Mã nhà,lon,lat\nN2,106.8268,20.9804\nN9,106.8278,20.9804\n');
  await napTep(da, moi, { ma: 'nha-moi' }, { thay: true, tenTep: 'nha2.csv' });
  const l2 = await docLop(da, 'nha-moi');
  assert.deepEqual([l2.ten, l2.mau, l2.cotTen, l2.moi, l2.cot.length], ['Nhà mới', '#336699', undefined, 2, 1], 'thay dữ liệu giữ tên, màu và số bản');
  const trung = await ghi(t, 'trung.csv', 'Mã nhà,lon,lat\nA,106.8268,20.9804\nA,106.8278,20.9804\n');
  await assert.rejects(napTep(da, trung, { ma: 'nha-moi', cotKhoa: 'Mã nhà' }, { thay: true }), /trùng khoá A/);
  assert.equal((await motDong(da, 'nha-moi', 'N9')).khoa, 'N9', 'nạp hỏng thì dữ liệu đang có còn nguyên');
  assert.deepEqual([maTuTen('Camera an ninh — Đợt 1'), maTuTen('Lô đất', ['lo-dat']), maTuTen('???')], ['camera-an-ninh-dot-1', 'lo-dat-2', 'lop']);
});
