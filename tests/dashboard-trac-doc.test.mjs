// trac-doc.js: nội dung bảng trắc dọc (thứ tự ưu tiên thông điệp) và tuỳ chọn ECharts của biểu đồ trắc dọc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noiDungTracDoc, tieuDeTracDoc, tomTatTracDoc, tuyChonTracDoc, GOI_Y_TRAC_DOC } from '../src/xem/dashboard/components/trac-doc.js';

const GAN = 'Hai điểm quá gần nhau';
const HUONG_DAN = 'Bấm hai điểm trên mặt bằng để đặt mặt cắt';
const KHONG_TUYEN = 'Không có tuyến ống gần mặt cắt';

const TRAC = {
  diem: [
    { s: 0, zDay: -4.2, zDinh: -3.9, dn: 300 },
    { s: 20, zDay: -4.3, zDinh: -4.0, dn: 300 },
    { s: 20, zDay: -4.3, zDinh: -3.8, dn: null },
    { s: 55.5, zDay: -4.9, zDinh: -4.4, dn: null },
  ],
  nut: [{ s: 20, loai: 'ho-ga', ma: 'a', z: -4.1 }, { s: 55.5, loai: 'cua-xa', ma: null, z: -4.6 }],
  matDat: 0.3,
};
const mc = (p = {}) => ({ a: [0, 0], b: [10, 0], boMon: 'thoat-thai', tracDoc: TRAC, thongBao: null, dangTinh: false, ...p });

test('noiDungTracDoc: chưa có mặt cắt / chưa đủ hai điểm → hướng dẫn', () => {
  assert.deepEqual(noiDungTracDoc(null), { kieu: 'huong-dan', chu: HUONG_DAN });
  assert.deepEqual(noiDungTracDoc(undefined), { kieu: 'huong-dan', chu: HUONG_DAN });
  assert.deepEqual(noiDungTracDoc(mc({ b: null, tracDoc: null })), { kieu: 'huong-dan', chu: HUONG_DAN });
});

test('noiDungTracDoc: hai điểm quá gần → thông báo đó (chỉ khi không đang tính)', () => {
  assert.deepEqual(noiDungTracDoc(mc({ b: null, tracDoc: null, thongBao: GAN })), { kieu: 'thong-bao', chu: GAN });
  // đang tính: thongBao cũ bị bỏ qua, và chưa có b nên về hướng dẫn
  assert.deepEqual(noiDungTracDoc(mc({ b: null, tracDoc: null, thongBao: GAN, dangTinh: true })), { kieu: 'huong-dan', chu: HUONG_DAN });
  // thông báo khác khi chưa có b không thay hướng dẫn
  assert.deepEqual(noiDungTracDoc(mc({ b: null, tracDoc: null, thongBao: KHONG_TUYEN })), { kieu: 'huong-dan', chu: HUONG_DAN });
});

test('noiDungTracDoc: đang tính → "Đang tính trắc dọc…", bỏ qua thongBao cũ và kết quả cũ', () => {
  const dt = { kieu: 'dang-tinh', chu: 'Đang tính trắc dọc…' };
  assert.deepEqual(noiDungTracDoc(mc({ dangTinh: true })), dt);
  assert.deepEqual(noiDungTracDoc(mc({ dangTinh: true, tracDoc: null, thongBao: KHONG_TUYEN })), dt);
  assert.deepEqual(noiDungTracDoc(mc({ dangTinh: true, tracDoc: null, thongBao: 'bất kỳ' })), dt);
});

test('noiDungTracDoc: tracDoc rỗng → thongBao hoặc câu mặc định', () => {
  assert.deepEqual(noiDungTracDoc(mc({ tracDoc: null })), { kieu: 'thong-bao', chu: KHONG_TUYEN });
  assert.deepEqual(noiDungTracDoc(mc({ tracDoc: null, thongBao: 'Không tải được đồ thị' })), { kieu: 'thong-bao', chu: 'Không tải được đồ thị' });
  assert.deepEqual(noiDungTracDoc(mc({ tracDoc: null, thongBao: '' })), { kieu: 'thong-bao', chu: KHONG_TUYEN });
  assert.deepEqual(noiDungTracDoc(mc({ tracDoc: { diem: [], nut: [], matDat: 0.3 } })), { kieu: 'thong-bao', chu: KHONG_TUYEN });
});

test('noiDungTracDoc: có dữ liệu → biểu đồ, bỏ qua thongBao cũ', () => {
  assert.equal(noiDungTracDoc(mc()).kieu, 'bieu-do');
  assert.equal(noiDungTracDoc(mc({ thongBao: KHONG_TUYEN })).kieu, 'bieu-do');
});

test('tieuDeTracDoc: "Trắc dọc · <nhãn bộ môn> · dài <n> m"', () => {
  assert.equal(tieuDeTracDoc(mc()), 'Trắc dọc · Thoát nước thải · dài 55,5 m');
  assert.equal(tieuDeTracDoc(mc({ boMon: 'cap-nuoc' })), 'Trắc dọc · Cấp nước · dài 55,5 m');
  assert.equal(tieuDeTracDoc(null), 'Trắc dọc');
  assert.equal(tieuDeTracDoc(mc({ tracDoc: null })), 'Trắc dọc');
  assert.equal(tieuDeTracDoc(mc({ boMon: 'la' })), 'Trắc dọc · dài 55,5 m');
});

test('GOI_Y_TRAC_DOC đúng câu của chủ dự án', () => {
  assert.equal(GOI_Y_TRAC_DOC, 'Tắt bớt mạng ở bảng Lớp hiển thị để xem tuyến khác');
});

const dsMark = opt => opt.series.flatMap(s => s.markLine?.data ?? []);

test('tuyChonTracDoc: trục, số chuỗi, màu dải ống', () => {
  const o = tuyChonTracDoc(TRAC, '#8B5E3C', 'Thoát nước thải');
  assert.equal(o.xAxis.name, 'Lý trình (m)');
  assert.equal(o.yAxis.name, 'Cao độ (m)');
  assert.equal(o.xAxis.type, 'value');
  assert.equal(o.xAxis.min, 0);
  assert.equal(o.xAxis.max, 55.5);
  assert.equal(o.series.length, 3);
  assert.deepEqual(o.series.map(s => s.type), ['line', 'line', 'custom']);
  assert.deepEqual(o.series[0].data, TRAC.diem.map(d => [d.s, d.zDay])); // đáy
  assert.deepEqual(o.series[1].data, TRAC.diem.map(d => [d.s, d.zDinh])); // đỉnh
  assert.ok(o.series.every(s => !s.stack), 'không xếp chồng (lý trình trùng ở nút)');
  // dải ống: đa giác đỉnh tiến + đáy lùi, tô màu bộ môn, theo toạ độ api.coord
  const api = { coord: ([x, y]) => [x * 10, -y * 10] };
  const ve = o.series[2].renderItem({}, api);
  assert.equal(ve.type, 'polygon');
  assert.equal(ve.style.fill, '#8B5E3C');
  assert.equal(ve.shape.points.length, 2 * TRAC.diem.length);
  assert.deepEqual(ve.shape.points[0], [0, 39]); // đỉnh điểm đầu
  assert.deepEqual(ve.shape.points[ve.shape.points.length - 1], [0, 42]); // đáy điểm đầu
});

test('tuyChonTracDoc: đường mặt đất nét đứt tại matDat, nhãn "Mặt đất"', () => {
  const o = tuyChonTracDoc(TRAC, '#3B82F6', 'Cấp nước');
  const dat = dsMark(o).filter(m => m.yAxis !== undefined);
  assert.equal(dat.length, 1);
  assert.equal(dat[0].yAxis, 0.3);
  assert.equal(dat[0].name, 'Mặt đất');
  assert.equal(dat[0].lineStyle.type, 'dashed');
});

test('tuyChonTracDoc: mỗi nút một vạch đứng, nhãn tiếng Việt, đúng lý trình', () => {
  const o = tuyChonTracDoc(TRAC, '#3B82F6', 'Cấp nước');
  const nut = dsMark(o).filter(m => m.xAxis !== undefined);
  assert.deepEqual(nut.map(m => [m.xAxis, m.name]), [[20, 'Hố ga'], [55.5, 'Cửa xả']]);
  // đủ tên cho các loại thiết bị của mạng
  const loai = ['ho-ga', 'van', 'cua-xa', 'tru-cuu-hoa', 'hop-tuoi', 'tram-bom', 'rmu', 'tba'];
  const o2 = tuyChonTracDoc({ ...TRAC, nut: loai.map((l, i) => ({ s: i, loai: l, ma: null, z: 0 })) }, '#000', 'x');
  assert.deepEqual(dsMark(o2).filter(m => m.xAxis !== undefined).map(m => m.name),
    ['Hố ga', 'Van', 'Cửa xả', 'Trụ cứu hoả', 'Hộp vòi tưới', 'Trạm bơm', 'Tủ RMU', 'Trạm biến áp']);
  assert.equal(dsMark(tuyChonTracDoc({ ...TRAC, nut: [] }, '#000', 'x')).filter(m => m.xAxis !== undefined).length, 0);
});

test('tuyChonTracDoc: trục đứng có đệm, không bắt đầu từ 0, chứa cả mặt đất', () => {
  const o = tuyChonTracDoc(TRAC, '#000', 'x');
  assert.ok(o.yAxis.min < -4.9, `min ${o.yAxis.min}`);
  assert.ok(o.yAxis.max > 0.3, `max ${o.yAxis.max}`); // mặt đất 0,3 nằm trong
  assert.ok(o.yAxis.max - 0.3 >= 0.3 && -4.9 - o.yAxis.min >= 0.3, 'đệm ≥ 0,3 m mỗi phía');
  const duong = { diem: [{ s: 0, zDay: 1.0, zDinh: 1.3, dn: 300 }, { s: 10, zDay: 1.1, zDinh: 1.4, dn: 300 }], nut: [], matDat: 2.1 };
  const p = tuyChonTracDoc(duong, '#000', 'x');
  assert.ok(p.yAxis.min > 0, `không kéo xuống 0: ${p.yAxis.min}`);
  assert.ok(p.yAxis.min < 1.0 && p.yAxis.max > 2.1);
});

test('tuyChonTracDoc: dn null không sinh NaN / undefined ở dữ liệu và tooltip', () => {
  const o = tuyChonTracDoc(TRAC, '#000', 'Thoát nước thải');
  for (const s of o.series) for (const p of s.data) for (const v of p) assert.ok(Number.isFinite(v), String(v));
  for (let i = 0; i < TRAC.diem.length; i++) {
    const t = o.tooltip.formatter([{ dataIndex: i }]);
    assert.ok(!/NaN|undefined|null/.test(t), t);
    assert.match(t, /Lý trình/);
    assert.match(t, /Cao độ đáy/);
    assert.match(t, /Cao độ đỉnh/);
    assert.match(t, /DN/);
  }
  assert.match(o.tooltip.formatter([{ dataIndex: 2 }]), /DN —/);
  assert.match(o.tooltip.formatter([{ dataIndex: 0 }]), /DN 300/);
});

test('tuyChonTracDoc: điểm hỏng bị bỏ; không có điểm nào dùng được → null', () => {
  const hong = { ...TRAC, diem: [...TRAC.diem, { s: NaN, zDay: 0, zDinh: 1, dn: 1 }, { s: 60, zDay: undefined, zDinh: 1, dn: 1 }] };
  const o = tuyChonTracDoc(hong, '#000', 'x');
  assert.equal(o.series[0].data.length, 4);
  assert.equal(tuyChonTracDoc({ diem: [], nut: [], matDat: 0 }, '#000', 'x'), null);
  assert.equal(tuyChonTracDoc(null, '#000', 'x'), null);
});

const TRAC_DAT = {
  ...TRAC,
  diem: TRAC.diem.map((d, i) => ({ ...d, zMat: [0.5, 1.2, 1.2, 4.6][i] })),
};

test('tuyChonTracDoc: điểm có zMat → mặt đất là đường gấp khúc nét đứt qua zMat (nhãn "Mặt đất"), không còn vạch ngang', () => {
  const o = tuyChonTracDoc(TRAC_DAT, '#2BB3B1', 'Thoát nước mưa');
  assert.equal(dsMark(o).filter(m => m.yAxis !== undefined).length, 0, 'không có vạch ngang matDat');
  const dat = o.series.find(s => s.name === 'Mặt đất');
  assert.ok(dat, 'có chuỗi Mặt đất');
  assert.equal(dat.type, 'line');
  assert.equal(dat.lineStyle.type, 'dashed');
  assert.deepEqual(dat.data, [[0, 0.5], [20, 1.2], [20, 1.2], [55.5, 4.6]]);
  assert.ok(dat.endLabel.show && dat.endLabel.formatter === 'Mặt đất', 'nhãn "Mặt đất" ở đầu đường');
  assert.ok(o.yAxis.max > 4.6, `trục đứng chứa mặt đất cao nhất: ${o.yAxis.max}`);
  for (const s of o.series) for (const p of s.data) for (const v of p) assert.ok(Number.isFinite(v), String(v));
  assert.match(o.tooltip.formatter([{ dataIndex: 3 }]), /Mặt đất \+4,6/);
});

test('tuyChonTracDoc: chỉ một phần điểm có zMat → đường mặt đất bỏ qua điểm thiếu; không điểm nào có → vạch ngang matDat', () => {
  const nua = { ...TRAC, diem: TRAC.diem.map((d, i) => (i < 2 ? { ...d, zMat: 0.4 } : d)) };
  const o = tuyChonTracDoc(nua, '#000', 'x');
  assert.deepEqual(o.series.find(s => s.name === 'Mặt đất').data, [[0, 0.4], [20, 0.4]]);
  const cu = tuyChonTracDoc(TRAC, '#000', 'x');
  assert.equal(cu.series.find(s => s.name === 'Mặt đất'), undefined);
  assert.deepEqual(dsMark(cu).filter(m => m.yAxis !== undefined).map(m => m.yAxis), [0.3]);
});

test('tomTatTracDoc: dòng tóm tắt dải dưới gập — "<bộ môn> · dài <n> m" hoặc câu hướng dẫn / thông báo', () => {
  assert.equal(tomTatTracDoc(mc()), 'Thoát nước thải · dài 55,5 m');
  assert.equal(tomTatTracDoc(mc({ boMon: 'la' })), 'dài 55,5 m');
  assert.equal(tomTatTracDoc(null), HUONG_DAN);
  assert.equal(tomTatTracDoc(mc({ tracDoc: null })), KHONG_TUYEN);
});
