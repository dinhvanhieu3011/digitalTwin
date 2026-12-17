import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nhomQuanTrac } from '../src/xem/quan-trac-nuoc-thai.js';
import { noiDungThe } from '../src/xem/tai-san.js';
import { layDuLieu } from '../src/xem/dashboard/du-lieu.js';

const DU = JSON.parse(readFileSync(new URL('../src/xem/dashboard/du-lieu/quan-trac-nuoc-thai.json', import.meta.url), 'utf8'));
const lo = (ma, l = 'xlnt') => ({ k: `lo:${ma}`, b: 'cong-trinh', l, ten: `Trạm ${ma}`, v: [0, 0, 0] });
const tatCa = (g) => JSON.stringify(g);

test('layDuLieu có quan-trac-nuoc-thai trùng tệp JSON', () => {
  assert.deepEqual(layDuLieu('quan-trac-nuoc-thai'), DU);
});

test('chỉ lô XLNT có trong dữ liệu (HT-01, HT-04) mới có nhóm quan trắc', () => {
  for (const ma of ['HT-01', 'HT-04']) {
    const g = nhomQuanTrac(lo(ma), DU);
    assert.equal(g.length, 2, ma);
    assert.equal(g[0].ten, 'Quan trắc nước thải tự động');
    assert.equal(g[1].ten, 'Số đo trực tuyến');
  }
  assert.deepEqual(nhomQuanTrac(lo('HT-08', 'dien'), DU), []);
  assert.deepEqual(nhomQuanTrac(lo('HT-08', 'xlnt'), DU), []); // xlnt nhưng không có tên trạm trong dữ liệu
  assert.deepEqual(nhomQuanTrac({ k: 'ifc:ABC', b: 'cap-nuoc', l: 'van' }, DU), []);
  assert.deepEqual(nhomQuanTrac(null, DU), []);
  assert.deepEqual(nhomQuanTrac(lo('HT-04'), null), []);
});

test('phần thật: nguồn amatavn.com, minhHoa false, đủ công suất / tỷ lệ / tên trạm, không công suất riêng', () => {
  const [that] = nhomQuanTrac(lo('HT-04'), DU);
  assert.equal(that.nguon, 'amatavn.com');
  assert.equal(that.minhHoa, false);
  const m = Object.fromEntries(that.dong);
  assert.equal(m['Trạm'], 'Trạm xử lý nước thải số 1');
  assert.equal(m['Công suất xử lý toàn KCN'], '16.000 m³/ngày');
  assert.match(m['Lượng nước thải tính theo'], /^80 % lượng nước cấp sử dụng hàng tháng$/);
  assert.equal(that.dong.length, 3);
  assert.equal(nhomQuanTrac(lo('HT-01'), DU)[0].dong[0][1], 'Trạm xử lý nước thải số 2');
});

test('phần minh hoạ: minhHoa true, chip "minh hoạ", đủ 5 chỉ tiêu + cập nhật lần cuối, trong khoảng', () => {
  const [, mh] = nhomQuanTrac(lo('HT-04'), DU);
  assert.equal(mh.minhHoa, true);
  assert.equal(mh.nguon, 'minh hoạ');
  const nhan = mh.dong.map(d => d[0]);
  assert.deepEqual(nhan, ['pH', 'COD', 'TSS', 'NH4+', 'Lưu lượng', 'Cập nhật lần cuối', 'Số trong ngoặc']);
  assert.match(mh.dong[0][1], /^7,\d\d \(6,0–9,0\)$/);
  assert.match(mh.dong[1][1], /^\d\d mg\/L \(≤ 75\)$/);
  assert.match(mh.dong[4][1], /^\d{3} m³\/h \(≤ 450\)$/);
  assert.match(mh.dong[5][1], /^hôm nay \d\d:\d\d$/);
  assert.equal(mh.dong[6][1], 'ngưỡng cảnh báo (minh hoạ)');
  const so = (s) => Number(s.split(' ')[0].replace(',', '.'));
  DU.chiTieu.forEach((c, i) => {
    const v = so(mh.dong[i][1]);
    assert.ok(v >= c.khoang[0] - 1e-9 && v <= c.khoang[1] + 1e-9, `${c.ma}: ${v}`);
  });
});

test('giá trị ổn định giữa các lần gọi, khác nhau giữa HT-01 và HT-04', () => {
  const a = nhomQuanTrac(lo('HT-04'), DU), b = nhomQuanTrac(lo('HT-04'), DU), c = nhomQuanTrac(lo('HT-01'), DU);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a[1].dong, c[1].dong);
});

test('không có QCVN, Sở, camera, truyền về trong nội dung', () => {
  for (const ma of ['HT-01', 'HT-04']) {
    const s = tatCa(nhomQuanTrac(lo(ma), DU));
    for (const t of ['QCVN', 'Sở', 'camera', 'truyền về', 'Bộ TN']) assert.ok(!s.includes(t), `${ma}: ${t}`);
  }
});

test('noiDungThe nối nhóm quan trắc sau các nhóm sẵn có, chỉ khi truyền dữ liệu', () => {
  const muc = { k: 'lo:HT-04', b: 'cong-trinh', l: 'xlnt', ten: 'Trạm xử lý nước thải số 1', v: [10, 20, 0] };
  const co = noiDungThe({ muc, chiTiet: {}, quanTrac: DU });
  const ten = co.nhom.map(g => g.ten);
  assert.deepEqual(ten.slice(-2), ['Quan trắc nước thải tự động', 'Số đo trực tuyến']);
  assert.equal(ten[0], 'Thông số');
  const khong = noiDungThe({ muc, chiTiet: {} });
  assert.ok(!khong.nhom.some(g => g.ten === 'Quan trắc nước thải tự động'));
  const khac = noiDungThe({ muc: { ...muc, k: 'lo:HT-08', l: 'dien' }, chiTiet: {}, quanTrac: DU });
  assert.ok(!khac.nhom.some(g => g.ten === 'Quan trắc nước thải tự động'));
});

test('dữ liệu: công suất 16000, tỷ lệ 0,8, nguồn có URL amatavn.com', () => {
  assert.equal(DU.thong.congSuatToanKcm3Ngay, 16000);
  assert.equal(DU.thong.tyLeNuocThaiTrenNuocCap, 0.8);
  assert.match(DU.nguon.url, /^https:\/\/amatavn\.com\//);
  assert.deepEqual(Object.keys(DU.tram).sort(), ['HT-01', 'HT-04']);
});

test('Tổng quan: KPI xử lý nước thải dùng công suất 16.000 m³/ngày, % khớp 7.850', () => {
  const k = layDuLieu('tong-quan-kpi').find(x => x.nhan === 'Xử lý nước thải');
  assert.equal(k.giaTri, 7850);
  assert.equal(k.donVi, '/ 16.000 m³/ngày');
  const pct = Math.round(7850 / 16000 * 100);
  assert.equal(pct, 49);
  assert.ok(k.phu.startsWith(`${pct}% công suất`));
  assert.ok(k.phu.includes('amatavn.com'));
  assert.ok(Math.abs(k.thanh - 7850 / 16000) < 0.005);
  const tt = layDuLieu('trang-thai-he-thong').find(x => x.ma === 'xlnt');
  assert.equal(tt.dong1, `7.850 m³/ngày · ${pct}%`);
});
