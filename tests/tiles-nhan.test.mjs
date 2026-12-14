// nhan.mjs: điểm đặt nhãn (công trình đặc biệt, trục, cổng, lô công nghiệp) theo toạ độ cảnh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { lotToLocal } from '../src/saban/lots.js';
import { lapNhan } from '../server/tiles/nhan.mjs';

const GOC = { lon: 106.81, lat: 20.975 };
const proj = makeEllipsoidProjection(GOC.lat, GOC.lon);
const hcn = (lon, lat, d = 0.0008) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });
const lot = (ma, phanLop, lon, lat) => ({ id: `lo-${ma}`, ma, geom: hcn(lon, lat), chiTieu: { phanLop } });

const lo = [
  lot('CN-02', 'DAT_SX_Congnghiep_HT', 106.811, 20.975),
  lot('CN-01', 'DAT_SX_Congnghiep_HT', 106.809, 20.975),
  lot('CX-01', 'DAT_Cayxanh_HT', 106.812, 20.976),
  lot('HT-01', 'DAT_HTKT_Hatangkhac_HT', 106.808, 20.977),
  lot('DV-01', 'DAT_Dichvu_HT', 106.807, 20.977),
];
const bang = {
  congTrinh: [
    { ma: 'HT-01', ten: 'Trạm xử lý nước thải', congNang: 'xlnt', moHinh: null, nguon: 'hien-trang' },
    { ma: 'DV-01', ten: 'Nhà điều hành', congNang: 'dieu-hanh', moHinh: null, nguon: 'minh-hoa' },
    { ma: 'KHONG-CO', ten: 'Lô không tồn tại', congNang: 'khac', moHinh: null, nguon: 'minh-hoa' },
  ],
  diem: [
    { loai: 'truc', ten: 'Trục chính', lon: 106.8105, lat: 20.9755 },
    { loai: 'cong', ten: 'Cổng chính', lon: 106.8112, lat: 20.9761 },
  ],
};

test('lô công trình → nhãn cong-trinh tại center của lô, ma + congNang đúng', () => {
  const nhan = lapNhan({ lo, bang, proj, caoDoLo: new Map() });
  const ht = nhan.find(n => n.id === 'ct:HT-01');
  assert.equal(ht.loai, 'cong-trinh');
  assert.equal(ht.ma, 'HT-01');
  assert.equal(ht.ten, 'Trạm xử lý nước thải');
  assert.equal(ht.congNang, 'xlnt');
  const c = lotToLocal(lo[3], proj).center;
  assert.ok(Math.abs(ht.x - c[0]) < 1e-6 && Math.abs(ht.z + c[1]) < 1e-6, `${ht.x},${ht.z} vs ${c}`);
  assert.equal(nhan.filter(n => n.loai === 'cong-trinh').length, 2, 'lô không tồn tại bị bỏ');
});

test('lô công nghiệp → nhãn lo (ten = mã); cây xanh, công trình → không có nhãn lo', () => {
  const nhan = lapNhan({ lo, bang, proj, caoDoLo: new Map() });
  const los = nhan.filter(n => n.loai === 'lo');
  assert.deepEqual(los.map(n => n.id), ['lo:CN-01', 'lo:CN-02']);
  assert.deepEqual(los.map(n => n.ten), ['CN-01', 'CN-02']);
  assert.ok(!nhan.some(n => n.ma === 'CX-01'));
  assert.ok(!nhan.some(n => n.id === 'lo:HT-01'));
});

test('caoDoLo có lô → y = giá trị + 0,15; không có → 0,15', () => {
  const nhan = lapNhan({ lo, bang, proj, caoDoLo: new Map([['HT-01', 3.2], ['CN-02', 1.5]]) });
  const y = id => nhan.find(n => n.id === id).y;
  assert.ok(Math.abs(y('ct:HT-01') - 3.35) < 1e-9);
  assert.ok(Math.abs(y('lo:CN-02') - 1.65) < 1e-9);
  assert.ok(Math.abs(y('lo:CN-01') - 0.15) < 1e-9);
  assert.ok(Math.abs(y('ct:DV-01') - 0.15) < 1e-9);
});

test('diem lon/lat → x, z qua proj (z = −Bắc); loai truc / cong; không ma', () => {
  const nhan = lapNhan({ lo, bang, proj, caoDoLo: new Map() });
  const d = nhan.filter(n => n.loai === 'truc' || n.loai === 'cong');
  assert.deepEqual(d.map(n => [n.id, n.loai, n.ten]), [['diem:0', 'truc', 'Trục chính'], ['diem:1', 'cong', 'Cổng chính']]);
  const [x, y] = proj.toXY(106.8112, 20.9761);
  assert.ok(Math.abs(d[1].x - x) < 1e-6 && Math.abs(d[1].z + y) < 1e-6);
  assert.equal(d[1].ma, undefined);
  assert.ok(Math.abs(d[1].y - 0.15) < 1e-9);
});

test('id duy nhất, thứ tự tất định (công trình, điểm, lô); bảng rỗng / thiếu → chỉ nhãn lô', () => {
  const a = lapNhan({ lo, bang, proj, caoDoLo: new Map() });
  const b = lapNhan({ lo: [...lo].reverse(), bang, proj, caoDoLo: new Map() });
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map(n => n.id)).size, a.length);
  assert.deepEqual(a.map(n => n.loai), ['cong-trinh', 'cong-trinh', 'truc', 'cong', 'lo', 'lo']);
  assert.deepEqual(lapNhan({ lo, bang: null, proj }).map(n => n.id), ['lo:CN-01', 'lo:CN-02']);
});
