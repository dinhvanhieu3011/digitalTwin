import test from 'node:test';
import assert from 'node:assert/strict';
import { layDuLieu } from '../src/xem/dashboard/du-lieu.js';
import { locLoTrong } from '../src/xem/dashboard/logic.js';
import { LOC_MAC_DINH, locReducer, thamSoLoc, dongThongTinLo, theLoTrong, sapLoTrong, dongQuyDat } from '../src/xem/dashboard/dat-dai.js';

const TT = layDuLieu('thong-tin-lo');
const maDau = Object.keys(TT)[0]; // CN-XL-04: trống, 7,97 ha trong lo-trong
const joinGt = (r) => JSON.stringify(r);
/** Duyệt đệ quy: mọi lá là chuỗi/số hữu hạn/boolean/null; chuỗi không chứa undefined/NaN; không có undefined hay NaN thật. */
function kiemLa(v, duong = '$') {
  if (v === undefined) assert.fail(`undefined tại ${duong}`);
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `số không hữu hạn tại ${duong}`);
  else if (typeof v === 'string') assert.doesNotMatch(v, /undefined|NaN/, `chuỗi xấu tại ${duong}: ${v}`);
  else if (Array.isArray(v)) v.forEach((x, i) => kiemLa(x, `${duong}[${i}]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) kiemLa(x, `${duong}.${k}`);
}

test('bộ lọc: trạng thái đầu + reducer', () => {
  assert.deepEqual(LOC_MAC_DINH, { haMin: null, haMax: null, sanSang: [], toMau: 'trang-thai' });
  let s = locReducer(LOC_MAC_DINH, { loai: 'ha-min', gia: '2,5' });
  assert.equal(s.haMin, 2.5);
  s = locReducer(s, { loai: 'ha-max', gia: '8' });
  assert.equal(s.haMax, 8);
  assert.equal(locReducer(s, { loai: 'ha-min', gia: '' }).haMin, null);
  assert.equal(locReducer(s, { loai: 'ha-min', gia: 'abc' }).haMin, null);
  assert.equal(locReducer(s, { loai: 'ha-min', gia: '-3' }).haMin, null);
  for (const xau of ['0x10', '1e2', '5 ha', '2,5,1', '.5', '5.', 'Infinity']) assert.equal(locReducer(s, { loai: 'ha-min', gia: xau }).haMin, null, xau);
  assert.equal(locReducer(LOC_MAC_DINH, { loai: 'ha-min', gia: '2,5' }).haMin, 2.5);
  assert.equal(locReducer(LOC_MAC_DINH, { loai: 'ha-max', gia: ' 5 ' }).haMax, 5);
  assert.equal(locReducer(LOC_MAC_DINH, { loai: 'ha-max', gia: '0' }).haMax, 0);
  s = locReducer(s, { loai: 'san-sang', khoa: 'dien', bat: true });
  s = locReducer(s, { loai: 'san-sang', khoa: 'nuoc', bat: true });
  s = locReducer(s, { loai: 'san-sang', khoa: 'dien', bat: true }); // trùng → không nhân đôi
  assert.deepEqual(s.sanSang, ['dien', 'nuoc']);
  assert.deepEqual(locReducer(s, { loai: 'san-sang', khoa: 'dien', bat: false }).sanSang, ['nuoc']);
  assert.deepEqual(locReducer(s, { loai: 'san-sang', khoa: 'khong-co', bat: true }).sanSang, ['dien', 'nuoc']); // khoá lạ bỏ
  assert.equal(locReducer(s, { loai: 'to-mau', gia: 'gia-thue' }).toMau, 'trang-thai'); // mục mờ không đổi được
  assert.equal(locReducer(s, { loai: 'lung-tung' }), s);
  assert.deepEqual(locReducer(s, { loai: 'dat-lai' }), LOC_MAC_DINH);
});

test('thamSoLoc → locLoTrong', () => {
  assert.deepEqual(thamSoLoc(LOC_MAC_DINH), { haMin: 0, haMax: Infinity, sanSang: [] });
  const ds = layDuLieu('lo-trong');
  assert.equal(locLoTrong(ds, thamSoLoc(LOC_MAC_DINH)).length, ds.length);
  const l = locLoTrong(ds, thamSoLoc({ ...LOC_MAC_DINH, haMin: 7, haMax: 8, sanSang: ['dien'] }));
  assert.deepEqual(l.map((x) => x.ma), ['CN-L-01', 'CN-XL-04']);
  // haMin > haMax → rỗng, không ném
  assert.equal(locLoTrong(ds, thamSoLoc({ ...LOC_MAC_DINH, haMin: 9, haMax: 1 })).length, 0);
});

test('dongThongTinLo: lô có minh họa + hàng thật', () => {
  const r = dongThongTinLo(maDau, { loai_dat: 'Đất công nghiệp', mat_do: 60, tang_cao: 3 });
  assert.equal(r.tieuDe, `Lô ${maDau}`);
  assert.equal(maDau, 'CN-XL-04');
  assert.equal(r.phu, '7,97 ha · Còn trống');
  assert.equal(r.ghiChu, null);
  assert.deepEqual(r.nhom.map((g) => g.ten), ['Chỉ tiêu quy hoạch', 'Thương mại', 'Sẵn sàng đấu nối hạ tầng']);
  assert.deepEqual(r.nhom[0].dong, [
    { nhan: 'Loại đất', gia: 'Đất công nghiệp' },
    { nhan: 'Mật độ XD', gia: '60 %' },
    { nhan: 'Tầng cao', gia: '3' },
  ]);
  assert.deepEqual(r.nhom[1].dong, [
    { nhan: 'Kích thước', gia: '411 × 222 m' },
    { nhan: 'Giá thuê niêm yết', gia: '103 USD/m²' },
    { nhan: 'Phí quản lý', gia: '0,65 USD/m²/năm' },
    { nhan: 'Thời hạn còn lại', gia: 'đến 06/2068' },
    { nhan: 'Khách quan tâm', gia: '2' },
  ]);
  assert.deepEqual(r.nhom[2].dong, [
    { nhan: 'Điện', gia: 'Sẵn sàng', mau: 'tot' },
    { nhan: 'Cấp nước', gia: 'Cần điều chỉnh', mau: 'cam' },
    { nhan: 'Thoát nước thải', gia: 'Sẵn sàng', mau: 'tot' },
    { nhan: 'Viễn thông', gia: 'Sẵn sàng', mau: 'tot' },
  ]);
  assert.equal(r.nhom[0].minhHoa, false);
  assert.equal(r.nhom[1].minhHoa, true);
});

test('dongThongTinLo: giá trị thiếu (-1 / rỗng / NaN) → —', () => {
  const r = dongThongTinLo(maDau, { loai_dat: '', mat_do: -1, tang_cao: NaN });
  kiemLa(r);
  assert.deepEqual(r.nhom[0].dong.map((d) => d.gia), ['—', '—', '—']);
});

test('dongThongTinLo: lô ngoài thong-tin-lo (CX-…) chỉ có phần thật, không undefined/NaN', () => {
  const r = dongThongTinLo('CX-07', { loai_dat: 'Cây xanh', mat_do: 5, tang_cao: -1 });
  assert.equal(r.tieuDe, 'Lô CX-07');
  assert.equal(r.phu, null);
  assert.deepEqual(r.nhom.map((g) => g.ten), ['Chỉ tiêu quy hoạch']);
  assert.deepEqual(r.nhom[0].dong, [
    { nhan: 'Loại đất', gia: 'Cây xanh' },
    { nhan: 'Mật độ XD', gia: '5 %' },
    { nhan: 'Tầng cao', gia: '—' },
  ]);
  assert.equal(r.ghiChu, null);
  kiemLa(r);
  assert.doesNotMatch(joinGt(r), /undefined|NaN/);
});

test('dongThongTinLo: hang null (tile chưa nạp)', () => {
  const r = dongThongTinLo(maDau, null);
  assert.deepEqual(r.nhom.map((g) => g.ten), ['Thương mại', 'Sẵn sàng đấu nối hạ tầng']);
  assert.equal(r.ghiChu, 'Chưa nạp dữ liệu quy hoạch của lô này');
  assert.equal(r.phu, '7,97 ha · Còn trống');
  const x = dongThongTinLo('CX-07', null);
  assert.deepEqual(x.nhom, []);
  assert.equal(x.phu, null);
  assert.equal(x.ghiChu, 'Chưa nạp dữ liệu quy hoạch của lô này');
  kiemLa(x);
  assert.doesNotMatch(joinGt(x), /undefined|NaN/);
});

test('dongThongTinLo: lô đã cho thuê (không có trong lo-trong) vẫn hiện diện tích', () => {
  assert.ok(!layDuLieu('lo-trong').some((l) => l.ma === 'CN-M-17'));
  assert.equal(dongThongTinLo('CN-M-17', null).phu, '1,7 ha · Đã cho thuê');
  assert.equal(dongThongTinLo('CN-S-29', null).phu, '1,74 ha · Đã cho thuê');
  for (const [ma, m] of Object.entries(TT)) assert.equal(typeof m.ha, 'number', 'ha của ' + ma);
});

test('dongThongTinLo: lô minh họa thiếu trường → —', () => {
  const r = dongThongTinLo('HT-01', { loai_dat: 'X', mat_do: 1, tang_cao: 1 });
  assert.equal(r.phu, '1,46 ha · Hạ tầng kỹ thuật');
  kiemLa(r);
  assert.doesNotMatch(joinGt(r), /undefined|NaN/);
});

test('theLoTrong: chuỗi thẻ', () => {
  const t = theLoTrong(layDuLieu('lo-trong')[0]);
  assert.equal(t.ma, 'CN-L-01');
  assert.equal(t.ha, '7,36 ha');
  assert.equal(t.mota, '417 × 211 m · 98 USD/m²');
  assert.deepEqual(t.sanSang, [
    { khoa: 'dien', nhan: 'Điện', san: true },
    { khoa: 'nuoc', nhan: 'Nước', san: true },
    { khoa: 'nuocThai', nhan: 'Nước thải', san: true },
  ]);
  const y = theLoTrong({ ma: 'A', ha: 1 });
  assert.equal(y.mota, '—');
  kiemLa(y);
  assert.doesNotMatch(joinGt(y), /undefined|NaN/);
});

test('sapLoTrong: nhiều hạng mục sẵn sàng trước, ổn định, không đổi mảng gốc', () => {
  const ds = layDuLieu('lo-trong');
  const copy = JSON.stringify(ds);
  const s = sapLoTrong(ds);
  assert.equal(JSON.stringify(ds), copy);
  assert.equal(s.length, ds.length);
  const diem = (l) => ['dien', 'nuoc', 'nuocThai'].filter((k) => l.sanSang?.[k]).length;
  for (let i = 1; i < s.length; i++) assert.ok(diem(s[i - 1]) >= diem(s[i]));
});

test('dongQuyDat: 4 dòng tên · số lô · ha', () => {
  const d = dongQuyDat(layDuLieu('quy-dat'));
  assert.equal(d.length, 4);
  assert.deepEqual(d[0], { trangThai: 'da-thue', ten: 'Đã cho thuê', mau: '#5BA3F5', soLo: '76 lô', ha: '405,91 ha' });
  assert.equal(d[3].ten, 'Hạ tầng kỹ thuật');
});

test('kiemLa bắt undefined/NaN thật (kiểm chứng bộ dò)', () => {
  assert.throws(() => kiemLa({ a: [1, { b: undefined }] }));
  assert.throws(() => kiemLa({ a: NaN }));
  assert.throws(() => kiemLa({ a: 'giá NaN ha' }));
  kiemLa({ a: ['x', 1, null, true] });
});

test('mọi lô trong thong-tin-lo + lo-trong: không lá undefined/NaN (cả khi hang null / hang rỗng)', () => {
  const hangRong = { loai_dat: '', mat_do: -1, tang_cao: -1 };
  for (const ma of new Set([...Object.keys(TT), ...layDuLieu('lo-trong').map((l) => l.ma), 'CX-07'])) {
    for (const hang of [null, hangRong, { loai_dat: 'X', mat_do: 10, tang_cao: 2 }]) kiemLa(dongThongTinLo(ma, hang), ma);
  }
  for (const l of layDuLieu('lo-trong')) kiemLa(theLoTrong(l), l.ma);
  kiemLa(theLoTrong({ ma: 'A' }));
  kiemLa(dongQuyDat(layDuLieu('quy-dat')));
});

test('dongQuyDat: tổng số lô / ha khớp quy-dat.json (và KPI)', () => {
  const q = layDuLieu('quy-dat');
  const d = dongQuyDat(q);
  assert.equal(d.length, q.nhom.length);
  d.forEach((x, i) => {
    assert.equal(x.soLo, `${q.nhom[i].soLo} lô`);
    assert.equal(x.ha, `${String(q.nhom[i].ha).replace('.', ',')} ha`);
  });
  const tongLo = q.nhom.reduce((s, g) => s + g.soLo, 0);
  const tongHa = q.nhom.reduce((s, g) => s + g.ha, 0);
  assert.equal(tongLo, 99);
  assert.ok(Math.abs(tongHa - q.tongHa) < 0.01, `Σha=${tongHa} ≠ tongHa=${q.tongHa}`);
  assert.equal(tongLo, Object.keys(TT).length); // thong-tin-lo phủ đúng từng lô quỹ đất
  const kpi = layDuLieu('dat-dai-kpi');
  assert.equal(q.nhom.find((g) => g.trangThai === 'trong').ha, kpi[1].giaTri);
});

test('dongThongTinLo: lô có hiện trạng → nhóm "Hiện trạng" đúng chữ; không có → như cũ', () => {
  const hang = { loai_dat: 'Đất công nghiệp', mat_do: 60, tang_cao: 3 };
  const san = dongThongTinLo('CN-L-03', hang, 'da-san-lap');
  const g = san.nhom.find((x) => x.ten === 'Hiện trạng');
  assert.ok(g, 'có nhóm Hiện trạng');
  assert.equal(g.minhHoa, false);
  assert.deepEqual(g.dong, [
    { nhan: 'Công trình', gia: 'minh hoạ theo quy hoạch' },
    { nhan: 'Mặt bằng', gia: 'đã san lấp' },
  ]);
  const chua = dongThongTinLo('CN-XL-01', hang, 'chua-gpmb');
  assert.equal(chua.nhom.find((x) => x.ten === 'Hiện trạng').dong[1].gia, 'chưa giải phóng mặt bằng');
  // không có / giá trị lạ → không đổi so với gọi hai tham số
  for (const v of [undefined, null, '', 'la']) {
    assert.deepEqual(dongThongTinLo(maDau, hang, v), dongThongTinLo(maDau, hang));
    assert.ok(!dongThongTinLo(maDau, hang, v).nhom.some((x) => x.ten === 'Hiện trạng'));
  }
  // hang null vẫn có nhóm Hiện trạng, không undefined
  assert.ok(dongThongTinLo('CN-L-03', null, 'da-san-lap').nhom.some((x) => x.ten === 'Hiện trạng'));
});
