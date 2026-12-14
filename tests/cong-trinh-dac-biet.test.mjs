// Bảng công trình đặc biệt: lập từ lô + chỗ đặt + nền; đọc lại tệp cong-trinh-dac-biet.json; CLI không ghi đè.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { makeEllipsoidProjection } from '../src/saban/proj.js';
import { CONG_NANG, NGUON, HIEN_TRANG, lapBangCongTrinh, docBangCongTrinh } from '../server/tiles/cong-trinh-dac-biet.mjs';

const run = promisify(execFile);
const TMP = [];
after(() => Promise.all(TMP.map(d => fs.rm(d, { recursive: true, force: true }))));
const tmp = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'ctdb-')); TMP.push(d); return d; };

const lo = (ma, phanLop) => ({ id: `lo-${ma}`, ma, geom: null, chiTieu: { phanLop } });
const ct = (ma, ten, moHinh, quyTac) => ({ id: `ct-${ma}`, moHinh, ten: `${ten} — ${ma}`, lon: 106.8, lat: 20.98, lo: [`lo-${ma}`], thuocTinh: { lo: ma, quyTac } });
const HTKT = 'DAT_HTKT_Hatangkhac_HT', DV = 'DAT_Dichvu_HT';

function canh() {
  return {
    lo: [
      lo('HT-01', HTKT), lo('HT-02', HTKT), lo('HT-03', HTKT), lo('HT-04', HTKT), lo('HT-05', HTKT), lo('HT-06', HTKT),
      lo('CC-01', DV), lo('CC-02', DV), lo('CX-08', 'DAT_HTXH_CayxanhCC_HT'), lo('CN-01', 'DAT_SX_Congnghiep_HT'),
    ],
    congTrinh: [
      ct('HT-01', 'Trạm xử lý nước thải số 2 (hiện trạng)', 'mh-1', 'khoanh-tu-anh:HT-01'),
      ct('HT-02', 'Trạm biến áp 110 kV số 1', 'mh-2', 'lo-dac-biet:HT-02'),
      ct('HT-04', 'Trạm cấp nước sạch', 'mh-4', 'khoanh-tu-anh:HT-04'),
      ct('HT-06', 'Hồ điều hoà + cụm xử lý nước', 'mh-6', 'khop-lo:HT-06'),
      ct('CC-01', 'Khu điều hành (hiện trạng)', 'mh-7', 'khoanh-tu-anh:CC-01'),
      ct('CX-08', 'Sân bóng đá 7 người', 'mh-8', 'san-bong:CX-08'),
      { id: 'x', moHinh: 'mh-x', ten: 'Xưởng — CN-01', lon: 1, lat: 1, lo: ['lo-CN-01'], thuocTinh: { lo: 'CN-01', quyTac: 'khoanh-tu-anh:CN-01' } },
    ],
    thuVien: {},
    duAn: { goc: { lon: 106.8, lat: 21 } },
    nen: {
      // ranh: hình chữ nhật lon 106.80–106.82, lat 20.98–21.00
      ranh: { type: 'MultiPolygon', coordinates: [[[[106.80, 20.98], [106.82, 20.98], [106.82, 21.00], [106.80, 21.00], [106.80, 20.98]]]] },
      // tim 0: từ ngoài ranh (đầu mút xa) vào trong, kết thúc sát cạnh Đông trong ranh; ngang, chiều dài chia 2 đoạn
      duong: { type: 'FeatureCollection', features: [
        { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[106.78, 20.99], [106.80, 20.99], [106.819, 20.99]] } },
        { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[106.80, 20.985], [106.81, 20.985]] } },
      ] },
    },
  };
}

test('hằng: CONG_NANG và NGUON đúng chữ', () => {
  assert.deepEqual(CONG_NANG, ['xlnt', 'dien', 'cap-nuoc', 'ho-dieu-hoa', 'dieu-hanh', 'dich-vu', 'the-thao', 'khac']);
  assert.deepEqual(NGUON, ['hien-trang', 'minh-hoa']);
});

test('hằng: HIEN_TRANG', () => {
  assert.deepEqual(HIEN_TRANG, ['da-san-lap', 'chua-gpmb']);
});

test('lapBangCongTrinh: chỗ đặt có thuocTinh.hienTrang → dòng có hienTrang; không có → không có khoá', () => {
  const c = canh();
  c.congTrinh.push({ id: 'y', moHinh: 'mh-y', ten: 'Trạm bơm nước thô — HT-03', lon: 1, lat: 1, lo: ['lo-HT-03'], thuocTinh: { lo: 'HT-03', quyTac: 'khop-lo:HT-03', hienTrang: 'chua-gpmb' } });
  const by = Object.fromEntries(lapBangCongTrinh(c).congTrinh.map(x => [x.ma, x]));
  assert.equal(by['HT-03'].hienTrang, 'chua-gpmb');
  assert.equal(by['HT-03'].ten, 'Trạm bơm nước thô');
  assert.ok(!('hienTrang' in by['HT-01']));
});

test('lapBangCongTrinh: chỉ lô HTKT / Dichvu / CX-08; lô công nghiệp không vào; thứ tự theo mã', () => {
  const { congTrinh } = lapBangCongTrinh(canh());
  assert.deepEqual(congTrinh.map(c => c.ma), ['CC-01', 'CC-02', 'CX-08', 'HT-01', 'HT-02', 'HT-03', 'HT-04', 'HT-05', 'HT-06']);
});

test('lapBangCongTrinh: lô có chỗ đặt → tên bỏ hậu tố mã, moHinh, nguồn theo quyTac, công năng theo từ khoá', () => {
  const by = Object.fromEntries(lapBangCongTrinh(canh()).congTrinh.map(c => [c.ma, c]));
  assert.deepEqual(by['HT-01'], { ma: 'HT-01', ten: 'Trạm xử lý nước thải số 2 (hiện trạng)', congNang: 'xlnt', moHinh: 'mh-1', nguon: 'hien-trang' });
  assert.deepEqual(by['HT-02'], { ma: 'HT-02', ten: 'Trạm biến áp 110 kV số 1', congNang: 'dien', moHinh: 'mh-2', nguon: 'minh-hoa' });
  assert.equal(by['HT-04'].congNang, 'cap-nuoc');
  assert.equal(by['HT-04'].nguon, 'hien-trang');
  assert.equal(by['HT-06'].congNang, 'ho-dieu-hoa');
  assert.equal(by['HT-06'].nguon, 'minh-hoa', 'khop-lo không phải khoanh-tu-anh');
  assert.equal(by['CC-01'].congNang, 'dieu-hanh');
  assert.equal(by['CX-08'].congNang, 'the-thao');
  assert.equal(by['CX-08'].nguon, 'minh-hoa');
});

test('lapBangCongTrinh: từ khoá không phân biệt hoa thường', () => {
  const c = canh();
  c.congTrinh[0].ten = 'TRẠM XỬ LÝ NƯỚC THẢI — HT-01';
  assert.equal(lapBangCongTrinh(c).congTrinh.find(x => x.ma === 'HT-01').congNang, 'xlnt');
});

test('lapBangCongTrinh: lô không có chỗ đặt → tên theo loại, moHinh null, minh-hoa, công năng theo phanLop', () => {
  const by = Object.fromEntries(lapBangCongTrinh(canh()).congTrinh.map(c => [c.ma, c]));
  assert.deepEqual(by['HT-03'], { ma: 'HT-03', ten: 'Khu hạ tầng kỹ thuật HT-03', congNang: 'khac', moHinh: null, nguon: 'minh-hoa' });
  assert.deepEqual(by['CC-02'], { ma: 'CC-02', ten: 'Khu dịch vụ CC-02', congNang: 'dich-vu', moHinh: null, nguon: 'minh-hoa' });
});

test('lapBangCongTrinh: mọi congNang ∈ CONG_NANG, mọi nguon ∈ NGUON', () => {
  for (const c of lapBangCongTrinh(canh()).congTrinh) {
    assert.ok(CONG_NANG.includes(c.congNang), c.ma);
    assert.ok(NGUON.includes(c.nguon), c.ma);
  }
});

// khoảng cách mét giữa hai điểm lon/lat (cùng phép chiếu cục bộ với bộ lập)
const PR = makeEllipsoidProjection(21, 106.8);
const met = (p, [lon, lat]) => { const [a, b] = PR.toXY(p.lon, p.lat), [c, d] = PR.toXY(lon, lat); return Math.hypot(a - c, b - d); };
const dat = (c, coords, type = 'LineString') => { c.nen.duong.features[0].geometry = { type, coordinates: coords }; return lapBangCongTrinh(c).diem; };
const lay = (diem, loai) => diem.find(d => d.loai === loai);

test('lapBangCongTrinh: diem — tim cắt ranh ở cả hai phía: Cổng chính ở giao điểm gần đầu mút gần ranh hơn, Trục chính ở trung điểm đoạn trong ranh', () => {
  // ranh lon 106.80–106.82; tim 106.785 → 106.84 (cả hai đầu ngoài ranh), đầu 106.785 gần ranh hơn
  const diem = dat(canh(), [[106.785, 20.99], [106.80, 20.99], [106.83, 20.99], [106.84, 20.99]]);
  assert.equal(diem.length, 2);
  const truc = lay(diem, 'truc'), cong = lay(diem, 'cong');
  assert.equal(truc.ten, 'Trục chính');
  assert.equal(cong.ten, 'Cổng chính');
  assert.ok(met(cong, [106.80, 20.99]) < 0.5, `cong ${cong.lon},${cong.lat}`);
  assert.ok(met(truc, [106.81, 20.99]) < 0.5, `truc ${truc.lon},${truc.lat}`);
  // đảo chiều tim: đầu 106.785 vẫn gần ranh hơn → cổng vẫn ở 106.80
  const dao = dat(canh(), [[106.84, 20.99], [106.83, 20.99], [106.80, 20.99], [106.785, 20.99]]);
  assert.ok(met(lay(dao, 'cong'), [106.80, 20.99]) < 0.5);
  assert.ok(met(lay(dao, 'truc'), [106.81, 20.99]) < 0.5);
  // đầu mút gần ranh hơn là đầu 106.84 → cổng ở giao điểm phía Đông 106.82
  const dong = dat(canh(), [[106.78, 20.99], [106.80, 20.99], [106.81, 20.99], [106.825, 20.99]]);
  assert.ok(met(lay(dong, 'cong'), [106.82, 20.99]) < 0.5, 'đầu Đông (0,005°) gần ranh hơn đầu Tây (0,02°)');
});

test('lapBangCongTrinh: diem — một đầu mút trong ranh: Cổng chính ở giao điểm duy nhất, Trục chính ở trung điểm đoạn trong ranh', () => {
  const diem = dat(canh(), [[106.78, 20.99], [106.80, 20.99], [106.819, 20.99]]);
  assert.ok(met(lay(diem, 'cong'), [106.80, 20.99]) < 0.5);
  assert.ok(met(lay(diem, 'truc'), [106.8095, 20.99]) < 0.5);
});

test('lapBangCongTrinh: diem — tim vào–ra–vào ranh: Trục chính ở đoạn trong dài nhất; MultiLineString như LineString', () => {
  // ranh lat tới 21.00. Tim vào ranh ở 106.80, đi tới 106.803, lên ra ngoài (lat 21.01), sang 106.805, xuống lại vào ranh, chạy tới 106.819
  const coords = [[106.78, 20.9995], [106.803, 20.9995], [106.803, 21.01], [106.805, 21.01], [106.805, 20.9995], [106.819, 20.9995]];
  const diem = dat(canh(), coords);
  // đoạn trong dài nhất: từ giao điểm (106.805, 21.00) xuống (106.805, 20.9995) rồi ngang tới 106.819
  const [x0, y0] = PR.toXY(106.805, 21.0), [x1, y1] = PR.toXY(106.805, 20.9995), [x2] = PR.toXY(106.819, 20.9995);
  const xuong = Math.hypot(x1 - x0, y1 - y0), ngang = x2 - x1, nua = (xuong + ngang) / 2;
  const mong = PR.toLL(x1 + (nua - xuong), y1);
  assert.ok(met(lay(diem, 'truc'), mong) < 0.5, `truc ${lay(diem, 'truc').lon}, mong ${mong}`);
  assert.deepEqual(dat(canh(), [coords], 'MultiLineString'), diem);
});

test('lapBangCongTrinh: diem — tim nằm gọn trong ranh (không giao điểm): Cổng chính ở đầu mút gần cạnh ranh nhất, Trục chính ở trung điểm tim', () => {
  const diem = dat(canh(), [[106.803, 20.99], [106.81, 20.99], [106.8195, 20.99]]);
  const cong = lay(diem, 'cong');
  assert.deepEqual([cong.lon, cong.lat], [106.8195, 20.99]);
  assert.ok(met(lay(diem, 'truc'), [106.81125, 20.99]) < 0.5);
});

test('lapBangCongTrinh: diem — tim chạy trong khe giữa các mảnh ranh (không cắt ranh thô, như dữ liệu thật): dùng bao lồi của ranh', () => {
  const c = canh();
  // hai mảnh ranh lon 106.80–106.805 và 106.815–106.82, lat 20.98–21.00; khe 106.805–106.815
  const hv = (a, b) => [[a, 20.98], [b, 20.98], [b, 21.00], [a, 21.00], [a, 20.98]];
  c.nen.ranh = { type: 'MultiPolygon', coordinates: [[hv(106.80, 106.805)], [hv(106.815, 106.82)]] };
  // tim dọc theo lon 106.81 (giữa khe) từ lat 20.97 tới 21.01: không chạm mảnh ranh nào, nhưng bao lồi (106.80–106.82 × 20.98–21.00) cắt nó
  const diem = dat(c, [[106.81, 20.97], [106.81, 21.01]]);
  assert.ok(met(lay(diem, 'cong'), [106.81, 20.98]) < 0.5, `cong ${lay(diem, 'cong').lon},${lay(diem, 'cong').lat}`);
  assert.ok(met(lay(diem, 'truc'), [106.81, 20.99]) < 0.5, `truc ${lay(diem, 'truc').lon},${lay(diem, 'truc').lat}`);
});

test('lapBangCongTrinh: diem — không có ranh: chỉ Trục chính (trung điểm cả tim)', () => {
  const c = canh(); delete c.nen.ranh;
  const diem = dat(c, [[106.80, 20.99], [106.82, 20.99]]);
  assert.deepEqual(diem.map(d => d.loai), ['truc']);
  assert.ok(met(diem[0], [106.81, 20.99]) < 0.5);
});

test('lapBangCongTrinh: thiếu tim / ranh → diem rỗng, không lỗi', () => {
  const c = canh(); c.nen = {};
  assert.deepEqual(lapBangCongTrinh(c).diem, []);
});

test('docBangCongTrinh: không có tệp → null; có thì trả đúng; hỏng / sai cấu trúc → Error nêu tên tệp', async () => {
  const root = await tmp();
  assert.equal(await docBangCongTrinh(root, 'mau'), null);
  const dir = path.join(root, 'du-an', 'mau');
  await fs.mkdir(dir, { recursive: true });
  const f = path.join(dir, 'cong-trinh-dac-biet.json');
  const bang = { ghiChu: 'x', ...lapBangCongTrinh(canh()) };
  await fs.writeFile(f, JSON.stringify(bang));
  assert.deepEqual(await docBangCongTrinh(root, 'mau'), bang);
  await fs.rm(f);
  await fs.mkdir(f);
  await assert.rejects(docBangCongTrinh(root, 'mau'), /cong-trinh-dac-biet\.json/, 'lỗi đọc khác ENOENT nêu tên tệp');
  await fs.rmdir(f);
  for (const xau of ['{hỏng', '[]', '{"congTrinh":{},"diem":[]}',
    JSON.stringify({ congTrinh: [{ ma: 'A', ten: 'a', congNang: 'la', moHinh: null, nguon: 'minh-hoa' }], diem: [] }),
    JSON.stringify({ congTrinh: [{ ma: 'A', ten: 'a', congNang: 'khac', moHinh: null, nguon: 'sai' }], diem: [] }),
    JSON.stringify({ congTrinh: [{ ma: 'A', ten: 'a', congNang: 'khac', moHinh: null, nguon: 'minh-hoa', hienTrang: 'la' }], diem: [] }),
    JSON.stringify({ congTrinh: [], diem: [{ loai: 'khac', ten: 'a', lon: 1, lat: 1 }] }),
    JSON.stringify({ congTrinh: [], diem: [{ loai: 'cong', ten: 'a', lon: 'x', lat: 1 }] })]) {
    await fs.writeFile(f, xau);
    await assert.rejects(docBangCongTrinh(root, 'mau'), /cong-trinh-dac-biet\.json/, xau);
  }
});

test('CLI: ghi tệp + in bảng; chạy lại không ghi đè; --ghi-de ghi đè', async () => {
  const root = await tmp();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.mkdir(dir, { recursive: true });
  const c = canh();
  await fs.writeFile(path.join(dir, 'du-an.json'), JSON.stringify({ id: 'mau', ten: 'Mẫu', goc: c.duAn.goc, caoDoGoc: 0 }));
  await fs.writeFile(path.join(dir, 'nen.json'), JSON.stringify(c.nen));
  await fs.writeFile(path.join(dir, 'lo.json'), JSON.stringify({ lo: c.lo }));
  await fs.writeFile(path.join(dir, 'cong-trinh.json'), JSON.stringify({ ct: c.congTrinh }));
  const cli = path.resolve('scripts/dot-2/lap-cong-trinh-dac-biet.mjs');
  const out = await run(process.execPath, [cli, '--du-an', 'mau', '--data', root]);
  assert.match(out.stdout, /HT-01/);
  const f = path.join(dir, 'cong-trinh-dac-biet.json');
  const bang = JSON.parse(await fs.readFile(f, 'utf8'));
  assert.equal(bang.congTrinh.length, 9);
  assert.match(bang.ghiChu, /lap-cong-trinh-dac-biet\.mjs/);
  bang.congTrinh[0].ten = 'Sửa tay';
  await fs.writeFile(f, JSON.stringify(bang));
  const out2 = await run(process.execPath, [cli, '--du-an', 'mau', '--data', root]);
  assert.match(out2.stdout + out2.stderr, /đã có|--ghi-de/);
  assert.equal(JSON.parse(await fs.readFile(f, 'utf8')).congTrinh[0].ten, 'Sửa tay');
  await run(process.execPath, [cli, '--du-an', 'mau', '--data', root, '--ghi-de']);
  assert.notEqual(JSON.parse(await fs.readFile(f, 'utf8')).congTrinh[0].ten, 'Sửa tay');
  assert.deepEqual((await fs.readdir(dir)).filter(n => n.includes('.tmp')), [], 'không còn tệp tạm');
});

test('docBangCongTrinh: hienTrang tuỳ chọn hợp lệ được giữ nguyên', async () => {
  const root = await tmp();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.mkdir(dir, { recursive: true });
  const bang = { congTrinh: [{ ma: 'A', ten: 'a', congNang: 'khac', moHinh: null, nguon: 'minh-hoa', hienTrang: 'da-san-lap' }, { ma: 'B', ten: 'b', congNang: 'khac', moHinh: null, nguon: 'minh-hoa' }], diem: [] };
  await fs.writeFile(path.join(dir, 'cong-trinh-dac-biet.json'), JSON.stringify(bang));
  assert.deepEqual(await docBangCongTrinh(root, 'mau'), bang);
});

test('CLI --cap-nhat-hien-trang: chỉ thêm hienTrang cho dòng có chỗ đặt, giữ nguyên tên sửa tay, không ghi đè', async () => {
  const root = await tmp();
  const dir = path.join(root, 'du-an', 'mau');
  await fs.mkdir(dir, { recursive: true });
  const c = canh();
  c.congTrinh.push({ id: 'y', moHinh: 'mh-y', ten: 'Trạm bơm nước thô — HT-03', lon: 1, lat: 1, lo: ['lo-HT-03'], thuocTinh: { lo: 'HT-03', quyTac: 'khop-lo:HT-03', hienTrang: 'chua-gpmb' } });
  await fs.writeFile(path.join(dir, 'du-an.json'), JSON.stringify({ id: 'mau', ten: 'Mẫu', goc: c.duAn.goc, caoDoGoc: 0 }));
  await fs.writeFile(path.join(dir, 'nen.json'), JSON.stringify(c.nen));
  await fs.writeFile(path.join(dir, 'lo.json'), JSON.stringify({ lo: c.lo }));
  await fs.writeFile(path.join(dir, 'cong-trinh.json'), JSON.stringify({ ct: c.congTrinh }));
  const cli = path.resolve('scripts/dot-2/lap-cong-trinh-dac-biet.mjs');
  const f = path.join(dir, 'cong-trinh-dac-biet.json');
  const cu = { ghiChu: 'x', congTrinh: [
    { ma: 'HT-03', ten: 'Tên chủ sửa', congNang: 'cap-nuoc', moHinh: null, nguon: 'minh-hoa' },
    { ma: 'HT-01', ten: 'Giữ', congNang: 'xlnt', moHinh: 'mh-1', nguon: 'hien-trang' },
  ], diem: [] };
  await fs.writeFile(f, JSON.stringify(cu));
  await run(process.execPath, [cli, '--du-an', 'mau', '--data', root, '--cap-nhat-hien-trang']);
  const sau = JSON.parse(await fs.readFile(f, 'utf8'));
  // HT-03: moHinh null + lô nay có chỗ đặt → điền moHinh của chỗ đặt; tên chủ dự án sửa giữ nguyên
  assert.deepEqual(sau.congTrinh[0], { ...cu.congTrinh[0], moHinh: 'mh-y', hienTrang: 'chua-gpmb' });
  assert.deepEqual(sau.congTrinh[1], cu.congTrinh[1]);
  assert.equal(sau.ghiChu, 'x');
  assert.equal(sau.congTrinh.length, 2);
  // chạy lại: không có gì đổi → không ghi lại tệp
  const m0 = (await fs.stat(f)).mtimeMs;
  await new Promise(r => setTimeout(r, 30));
  const out = await run(process.execPath, [cli, '--du-an', 'mau', '--data', root, '--cap-nhat-hien-trang']);
  assert.match(out.stdout, /không có gì đổi/);
  assert.equal((await fs.stat(f)).mtimeMs, m0);
  // tệp sai cấu trúc → thoát mã 2, không ghi
  const hong = JSON.stringify({ congTrinh: [{ ma: 'HT-03', ten: 'x', congNang: 'la', moHinh: null, nguon: 'minh-hoa' }], diem: [] });
  await fs.writeFile(f, hong);
  await assert.rejects(run(process.execPath, [cli, '--du-an', 'mau', '--data', root, '--cap-nhat-hien-trang']), e => e.code === 2 && /congNang/.test(e.stderr));
  assert.equal(await fs.readFile(f, 'utf8'), hong);
});
