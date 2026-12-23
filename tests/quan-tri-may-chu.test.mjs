// Máy chủ quản lý: đăng nhập, quyền đọc, hàng đợi, cả vòng sửa → công bố → quay lại → thêm lớp từ tệp qua API.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { congBo, docHienHanh, xuLy } from '../server/kho/lop.mjs';
import { HangDoi } from '../server/quan-tri/hang-doi.mjs';
import { createServerQuanTri } from '../server/quan-tri/index.mjs';
import { moTaiKhoan } from '../server/quan-tri/tai-khoan.mjs';
import { duAnMau, khuNha, LOP_NHA, LOP_ONG, mangOng } from './helpers/kho-mau.mjs';
import { goiZip, objHop } from './helpers/mo-hinh-mau.mjs';

async function mo(t, { lop = [[LOP_ONG, mangOng(6)], [LOP_NHA, khuNha(8)]], congBoSan = true, ...tuy } = {}) {
  const m = await duAnMau(t, { lop }), dist = path.join(m.data, 'dist');
  for (const [l] of lop) await xuLy(m.da, l.ma);
  if (congBoSan) await congBo(m.da, []);
  await fs.mkdir(path.join(dist, 'assets'), { recursive: true });
  await fs.writeFile(path.join(dist, 'index.html'), '<title>Máy chủ 3D</title>');
  const s = createServerQuanTri({ dataRoot: m.data, distRoot: dist, log: () => {}, congKhai: 'https://vi-du.vn', ...tuy }), mk = await s.tk.datMatKhau('an');
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  m.dong.push(() => s.tat());
  const goc = `http://127.0.0.1:${s.address().port}`;
  let cookie = '';
  const goi = async (p, { than, dau = {}, ...o } = {}) => { const r = await fetch(goc + p, { ...(than !== undefined ? { method: 'POST', body: typeof than === 'string' ? than : JSON.stringify(than) } : {}), ...o, headers: { cookie, 'x-quan-tri': '1', ...(than !== undefined ? { 'content-type': 'application/json' } : {}), ...dau } }), b = await r.text(); let j = null; try { j = JSON.parse(b); } catch { /* không phải JSON */ } return { status: r.status, dau: r.headers, chu: b, j }; };
  const vao = async () => { const r = await goi('/api/dang-nhap', { than: { ten: 'an', matKhau: mk } }); cookie = r.dau.get('set-cookie')?.split(';')[0] ?? ''; return r; };
  /** Gửi một việc rồi chờ xong. */
  const viec = async (p, than) => { const r = await goi(p, { than }); assert.equal(r.status, 200, `${p}: ${r.chu}`); await s.hang.cho(r.j.viec); return { ...(await goi(`/api/viec/${r.j.viec}`)).j, ma: r.j.ma }; };
  return { ...m, s, goc, goi, vao, viec, mk, xoaPhien: () => { cookie = ''; } };
}

test('chưa đăng nhập thì chỉ thấy trang đăng nhập, không đọc được dữ liệu nào', async t => {
  const { goi, vao, xoaPhien } = await mo(t);
  assert.deepEqual([(await goi('/')).status, (await goi('/')).dau.get('x-frame-options')], [200, 'DENY']);
  for (const p of ['/api/toi', '/api/du-an', '/api/du-an/thu', '/api/su-kien', '/api/may', '/3d/thu/meta.json', '/dung/3d/thu/meta.json', '/ogc/thu', '/dung/ogc/thu/collections/nha/items', '/mo-hinh/x.glb', '//3d/thu/meta.json', '/3D/thu/meta.json', '/%33d/thu/meta.json', '/dung/../3d/thu/meta.json']) assert.ok([401, 400, 404].includes((await goi(p)).status), p);
  assert.equal((await goi('/api/du-an/thu/lop/nha/sua', { than: { ds: [{ khoa: 'nha-1-1', xoa: true }] } })).status, 401);
  const r = await vao();
  assert.match(r.dau.get('set-cookie'), /^qt=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200$/);
  assert.deepEqual([(await goi('/api/toi')).j, (await goi('/3d/thu/meta.json')).j.kho.nhap, (await goi('/dung/3d/thu/meta.json')).j.kho.nhap], [{ ten: 'an' }, true, undefined]);
  await goi('/api/thoat', { than: {} });
  assert.equal((await goi('/api/toi')).status, 401, 'thoát thì phiên cũ hết dùng được dù trình duyệt còn giữ cookie');
  xoaPhien();
});

test('yêu cầu từ trang khác bị từ chối; sai mật khẩu nhiều lần phải chờ; đổi mật khẩu thì máy khác bị thoát', async t => {
  const { goi, vao, goc, mk, data } = await mo(t, { lop: [[LOP_NHA, khuNha(4)]] });
  await vao();
  assert.equal((await goi('/api/du-an/thu/lop/nha/xu-ly', { than: {}, dau: { 'x-quan-tri': '' } })).status, 403);
  assert.equal((await fetch(`${goc}/api/du-an/thu/lop/nha/xu-ly`, { method: 'POST', body: 'a=1' })).status, 403);
  assert.deepEqual([(await goi('/api/dang-nhap', { than: '[1]' })).status, (await goi('/api/dang-nhap', { than: '{' })).status, (await goi('/api/dang-nhap', { method: 'DELETE' })).status], [400, 400, 405]);
  const ds = [];
  for (let i = 0; i < 6; i++) ds.push((await goi('/api/dang-nhap', { than: { ten: i % 2 ? 'an' : 'khong-co', matKhau: 'sai' } })).status);
  assert.deepEqual(ds, [401, 401, 401, 401, 401, 429]);
  assert.equal((await vao()).status, 429, 'đang bị chặn thì mật khẩu đúng cũng phải chờ');

  let gio = 0;
  const tk = moTaiKhoan(path.join(data, 'quan-tri'), { gio: () => gio }), a = await tk.dangNhap('an', mk, '1'), b = await tk.dangNhap('an', mk, '2');
  await assert.rejects(tk.doiMatKhau('an', 'sai', 'mat-khau-moi-dai', a), /không đúng/);
  await assert.rejects(tk.doiMatKhau('an', mk, 'ngan', a), /10 ký tự/);
  await tk.doiMatKhau('an', mk, 'mật khẩu mới dài', a);
  assert.deepEqual([await tk.phien(a), await tk.phien(b)], ['an', null]);
  gio = 11 * 36e5; assert.equal(await tk.phien(a), 'an'); gio = 22 * 36e5; assert.equal(await tk.phien(a), 'an', 'còn dùng thì hạn dời'); gio = 40 * 36e5; assert.equal(await tk.phien(a), null);
  const dongLenh = moTaiKhoan(path.join(data, 'quan-tri')), c = await tk.dangNhap('an', 'mật khẩu mới dài', '3');
  assert.equal(await tk.phien(c), 'an');
  await dongLenh.datMatKhau('an'); assert.equal(await tk.phien(c), null, 'đặt lại mật khẩu từ dòng lệnh: phiên đang mở hết dùng được ngay');
  await dongLenh.datMatKhau('binh'); assert.deepEqual((await dongLenh.dsNguoi()).map(n => n.ten), ['an', 'binh']);
  await dongLenh.xoaNguoi('binh'); await assert.rejects(dongLenh.xoaNguoi('binh'), /không có người dùng/);
  assert.equal((await goi('/api/dang-nhap', { than: {}, dau: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.ok(!(await fs.readFile(path.join(data, 'quan-tri', 'tai-khoan.json'), 'utf8')).includes('mật khẩu'));
});

test('cả vòng qua API: sửa → nháp → công bố → quay lại; danh sách, bảng, lịch sử, phương án', async t => {
  const { goi, vao, viec, da } = await mo(t);
  await vao();
  const ds = (await goi('/api/du-an/thu')).j;
  assert.deepEqual([ds.ten, ds.so, ds.lop.map(l => [l.ma, l.nhap, l.canXuLy])], ['Khu thử', 1, [['cap-nuoc', false, false], ['nha', false, false]]]);
  const bang = (await goi('/api/du-an/thu/lop/nha/dong?sap=cao&giam=1&so=2&loc.loai=nha')).j;
  assert.deepEqual([bang.tong, bang.dong.length, bang.dong[0].ll.length], [khuNha(8).filter(d => d.tt.loai === 'nha').length, 2, 2]);
  assert.deepEqual([(await goi('/api/du-an/thu/lop/nha/dong?sap=la')).status, (await goi('/api/du-an/thu/lop/la')).status, (await goi('/api/du-an/%2e%2e')).status, (await goi('/api/la')).status], [400, 404, 404, 404]);

  const s = await viec('/api/du-an/thu/lop/nha/sua', { ds: [{ khoa: 'nha-1-1', thuocTinh: { cao: 44 } }] });
  assert.deepEqual([s.trangThai, s.ketQua.soO, s.ketQua.congBo, s.nguoi], ['xong', 1, null, 'an']);
  const cao = async truoc => (await goi(`${truoc}/ogc/thu/collections/nha/items/nha-1-1`)).j.properties.cao;
  assert.deepEqual([await cao(''), await cao('/dung') === 44], [44, false], 'nháp thấy, bản đang dùng chưa đổi');
  assert.equal((await goi('/api/du-an/thu/lop/nha')).j.tinhTrang.nhap, true);
  const sai = await viec('/api/du-an/thu/lop/nha/sua', { ds: [{ khoa: 'nha-1-1', thuocTinh: { cao: 'cao' } }] });
  assert.deepEqual([sai.trangThai, sai.loi], ['hong', 'cột "cao" phải là số']);
  await viec('/api/du-an/thu/cong-bo', { lop: ['nha'], lyDo: 'nâng nhà' });
  assert.equal(await cao('/dung'), 44);
  const l = (await goi('/api/du-an/thu/lop/nha/ban')).j;
  assert.deepEqual([l.ban.map(b => [b.ban, b.dangDung]), l.sua[0].doi], [[[2, true], [1, false]], [['cao', khuNha(8).find(d => d.khoa === 'nha-1-1').tt.cao, 44]]]);
  await viec('/api/du-an/thu/lop/nha/quay-lai', { ban: 1 });
  assert.notEqual(await cao('/dung'), 44);

  const p = await viec('/api/du-an/thu/lop/nha/dat', { phuongAn: 'to-truoc', tuDong: { congBo: true } });
  assert.deepEqual([p.ketQua.congBo, (await docHienHanh(da)).so], [{ cho: ['đổi phương án từ Một tệp sang Vật to trước'] }, 3], 'đổi phương án thì chờ người xem lại dù bật tự công bố');
  const ct = (await goi('/api/du-an/thu/lop/nha')).j;
  assert.deepEqual([ct.ban.phuongAn, ct.ban.cham.bang.length, ct.phanh.length, ct.ban.o.length > 0], ['to-truoc', 5, 1, true]);
  assert.equal((await viec('/api/du-an/thu/lop/nha/dat', { ten: 'Toà nhà' })).ketQua.ban, null);
  assert.equal((await goi('/dung/ogc/thu/collections/nha')).j.title, 'Toà nhà');

  const g = JSON.parse((await goi('/api/du-an/thu/lop/nha/tai-ve')).chu);
  assert.deepEqual([g.features.length, g.features[0].geometry.type], [64, 'Polygon']);
  assert.ok((await goi('/api/may')).j.diaTrong > 0);
  await viec('/api/du-an/thu/don', {});
  await viec('/api/du-an/thu/lop/nha/go', { xoa: true });
  assert.equal((await goi('/dung/ogc/thu/collections/nha')).status, 404);
});

test('thả tệp vào: tải lên → đọc thử → thêm lớp → công bố; dự án mới từ tâm của dữ liệu', async t => {
  const { goi, vao, viec, data } = await mo(t, { lop: [[LOP_NHA, khuNha(4)]], tepMB: 1 });
  await vao();
  const csv = 'Mã,Tên,Kinh độ,Vĩ độ\nC1,Cổng chính,106.8258,20.9804\nC2,Trạm bơm,106.8268,20.981\nC3,Hỏng,,\n', tai = async noi => (await goi(`/api/tep?ten=${encodeURIComponent('camera an ninh.csv')}`, { method: 'POST', body: noi, dau: { 'content-type': 'application/octet-stream' } }));
  const { tep } = (await tai(csv)).j, thu = (await viec('/api/doc-thu', { duAn: 'thu', tep })).ketQua;
  assert.deepEqual([thu.tong, thu.loi.so, thu.goiY.khoa, thu.he.ma, thu.cachVe.diem.kieu], [2, 1, 'Mã', 'wgs84', 'ghim']);
  const n = await viec('/api/du-an/thu/nap', { tep, tenTep: 'camera.csv', ten: 'Camera an ninh', mau: '#e5484d', boLoi: true, tuDong: { congBo: true } });
  assert.deepEqual([n.ma, n.trangThai, n.ketQua.so, n.ketQua.congBo], ['camera-an-ninh', 'xong', 2, { so: 2 }]);
  assert.equal((await goi('/dung/ogc/thu/collections/camera-an-ninh/items/C1')).j.properties['Tên'], 'Cổng chính');
  assert.deepEqual(await fs.readdir(path.join(data, 'quan-tri', 'tai-len')), [], 'nạp xong thì xoá tệp tạm');
  assert.equal((await goi('/api/du-an/thu/nap', { than: { tep, ten: 'x' } })).status, 410);
  assert.equal((await goi('/api/du-an/thu/nap', { than: { tep: '../../x', ten: 'x' } })).status, 400);
  assert.equal((await tai('x'.repeat(1100000))).status, 413);
  const lai = (await tai(csv)).j.tep, hai = await viec('/api/du-an/thu/nap', { tep: lai, ten: 'Camera an ninh' });
  assert.deepEqual([hai.ma, hai.trangThai], ['camera-an-ninh-2', 'hong'], 'trùng tên thì mã khác; có dòng lỗi mà chưa đồng ý bỏ qua thì không ghi gì');
  assert.equal((await goi('/api/du-an/thu')).j.lop.length, 2);
  const moi = await viec('/api/du-an', { ten: 'Thành phố thử', goc: { lon: 106.8, lat: 20.9 } });
  assert.equal(moi.ma, 'thanh-pho-thu');
  await viec('/api/du-an/thanh-pho-thu/nap', { tep: lai, ten: 'Điểm', boLoi: true });
  assert.deepEqual([(await goi('/3d/thanh-pho-thu/meta.json')).j.kho.phang, (await goi('/api/du-an')).j.map(d => d.soLop)], [false, [1, 2]]);
});

test('thả mô hình 3D vào: tải lên → đọc thử → đặt vào lớp mới → dời, nhân bản, thay mô hình → công bố', async t => {
  const { goi, vao, viec, da, data } = await mo(t, { lop: [[LOP_NHA, khuNha(4)]] });
  await vao();
  const gui = async (ten, nd) => (await goi(`/api/tep?ten=${encodeURIComponent(ten)}`, { method: 'POST', body: nd, dau: { 'content-type': 'application/octet-stream' } })).j.tep, ll = (x, y) => da.he.toLL(x, y);
  const doc = async (tep, them = {}) => (await viec('/api/doc-thu', { tep, duAn: 'thu', ...them })).ketQua;
  const zip = await gui('nha.zip', goiZip([['nha.obj', Buffer.from(objHop(12000, 8000, 6000, { mtl: 'nha.mtl' }))], ['nha.mtl', Buffer.from('newmtl tuong\nKd 0.8 0.2 0.2\nmap_Kd mat.png\n')]])), thu = await doc(zip);
  assert.deepEqual([thu.kieu, thu.dinhDang, thu.tiLe, thu.lat, thu.kichThuoc, thu.coTep, thu.tamGiac, thu.anhThieu, thu.viTri], ['mo-hinh', 'obj', 0.001, 0, [12, 8, 6], [12000, 6000, 8000], 12, ['mat.png'], null]);
  assert.deepEqual((await doc(await gui('hai.zip', goiZip([['a.obj', Buffer.from(objHop(1, 1, 1))], ['b.obj', Buffer.from(objHop(1, 1, 1))]])))).nhieu, ['a.obj', 'b.obj']);
  const fbx = await viec('/api/doc-thu', { tep: await gui('a.fbx', Buffer.from('Kaydara FBX Binary  \0')), duAn: 'thu' });
  assert.deepEqual([fbx.trangThai, /FBX.*GLB/.test(fbx.loi)], ['hong', true]);

  const nap = await viec('/api/du-an/thu/nap-mo-hinh', { tep: zip, tenTep: 'nha.zip', ten: 'Nhà điều hành', tenLop: 'Công trình', dat: { ll: ll(30, 40), huong: 15 } });
  assert.deepEqual([nap.trangThai, nap.ma, nap.ketQua.khoa, nap.ketQua.ban], ['xong', 'cong-trinh', 'nha-dieu-hanh', 1], nap.loi);
  assert.equal((await goi('/api/du-an/thu/nap-mo-hinh', { than: { tep: zip, ten: 'x', lop: 'cong-trinh' } })).status, 410, 'tệp tạm xoá sau khi dùng');
  const l = (await goi('/api/du-an/thu/lop/cong-trinh')).j;
  assert.deepEqual([l.moHinh, l.loaiHinh, l.ban.moHinh.map(m => [m.ten, m.kichThuoc, m.so, m.muc.length])], [true, ['mo-hinh'], [['nha.zip', [12, 8, 6], 1, 1]]]);
  const d = (await goi('/api/du-an/thu/lop/cong-trinh/dong/nha-dieu-hanh')).j;
  assert.deepEqual([d.dat.huong, d.dat.kieuCao, d.tt.ten], [15, 'dat', 'Nhà điều hành']);
  const sua = await viec('/api/du-an/thu/lop/cong-trinh/sua', { ds: [{ khoa: 'nha-dieu-hanh', dat: { ll: ll(-20, 5) }, datCu: d.dat }, { banSaoCua: 'nha-dieu-hanh', dat: { ll: ll(60, 0) } }] });
  assert.deepEqual([sua.trangThai, sua.ketQua.khoa, sua.moTa], ['xong', ['nha-dieu-hanh', 'nha-dieu-hanh_2'], 'Sửa 2 đối tượng'], sua.loi);
  const them = await viec('/api/du-an/thu/nap-mo-hinh', { tep: await gui('bon.obj', objHop(3, 3, 9)), tenTep: 'bon.obj', ten: 'Bồn', lop: 'cong-trinh', tiLe: 1, lat: 0, dat: { ll: ll(0, 90), kieuCao: 'moc', soCao: 1 } });
  assert.deepEqual([them.trangThai, them.ketQua.khoa], ['xong', 'bon'], them.loi);
  const thay = await viec('/api/du-an/thu/nap-mo-hinh', { tep: await gui('moi.obj', objHop(5, 5, 5)), tenTep: 'moi.obj', lop: 'cong-trinh', thay: 'nha-dieu-hanh_2' });
  assert.deepEqual([thay.trangThai, (await goi('/api/du-an/thu/lop/cong-trinh/dong/nha-dieu-hanh_2')).j.tt.moHinh], ['xong', 'moi.obj'], thay.loi);
  assert.deepEqual([(await goi('/api/du-an/thu/nap-mo-hinh', { than: { tep: zip, ten: 'x', lop: 'nha' } })).status, (await goi('/api/du-an/thu/nap-mo-hinh', { than: { tep: zip, ten: '', tenLop: 'a' } })).status], [400, 400]);

  assert.equal((await viec('/api/du-an/thu/lop/cong-trinh/dat', { ngam: true, ten: 'Bể ngầm' })).trangThai, 'xong');
  await viec('/api/du-an/thu/cong-bo', { lop: ['cong-trinh'] });
  const meta = (await goi('/dung/3d/thu/meta.json')).j, t0 = meta.kho.them.find(x => x.ma === 'cong-trinh');
  assert.deepEqual([t0.ten, t0.ngam, t0.moHinh, t0.soDoiTuong], ['Bể ngầm', true, true, 3]);
  assert.equal((await goi(`/dung/3d/thu/${meta.kho.tile['cong-trinh']}`)).status, 200);
  assert.deepEqual((await goi('/dung/ogc/thu/collections/cong-trinh/items/bon')).j.properties.ten, 'Bồn');
  await fs.mkdir(path.join(data, 'tiles', 'thu', 'v1', 'goi'), { recursive: true });
  await fs.writeFile(path.join(data, 'tiles', 'thu', 'hien-hanh.json'), '{"rev":1}');
  await fs.writeFile(path.join(data, 'tiles', 'thu', 'v1', 'goi', 'cao-do.json'), JSON.stringify({ caoDoGoc: 2, duong: [], lo: [{ cao: 350, ds: [0, 0, 50, 0, 0, -50] }] }));
  const [lon, lat] = ll(10, 10);
  assert.deepEqual((await goi(`/api/du-an/thu/mat-dat?lon=${lon}&lat=${lat}`)).j, { cao: 1.5, caoDo: 1.5 });
  assert.equal((await goi('/api/du-an/thu/mat-dat?lon=x&lat=1')).status, 400);
});

test('trang theo dõi việc qua một kết nối: thấy việc bắt đầu, nhật ký, kết quả', async t => {
  const { goc, goi, vao, viec } = await mo(t, { lop: [[LOP_NHA, khuNha(4)]] }), c = (await vao()).dau.get('set-cookie').split(';')[0], ac = new AbortController(), r = await fetch(`${goc}/api/su-kien`, { headers: { cookie: c }, signal: ac.signal }), nhan = [];
  const nghe = (async () => { try { for await (const b of r.body.pipeThrough(new TextDecoderStream())) for (const [, d] of b.matchAll(/^data: (.*)$/gm)) nhan.push(JSON.parse(d)); } catch { /* đóng kết nối */ } })();
  await viec('/api/du-an/thu/lop/nha/xu-ly', {});
  for (let i = 0; i < 50 && nhan.at(-1)?.trangThai !== 'xong'; i++) await new Promise(x => setTimeout(x, 20));
  assert.deepEqual([nhan[0].trangThai, nhan.at(-1).trangThai, nhan.at(-1).nhatKy.length >= 2, 'ketQua' in nhan.at(-1)], ['cho', 'xong', true, false]);
  ac.abort(); await nghe;
  assert.equal((await goi('/api/viec')).j.length, 1);
});

test('hàng đợi: việc nhẹ của lớp khác chen trước, thứ tự trong một lớp giữ nguyên; tiến trình chết thì chỉ việc đó hỏng; huỷ được', async t => {
  const dir = await fs.mkdtemp(path.join((await import('node:os')).tmpdir(), 'hang-doi-')), tho = path.join(dir, 'tho.mjs');
  await fs.writeFile(tho, `process.on('message', async v => { if (v.loai === 'chet') process.exit(3); if (v.loai === 'ram') { const a = []; for (;;) a.push(new Array(1e6).fill(Math.random())); } if (v.loai === 'lau') await new Promise(r => setTimeout(r, 60000)); await new Promise(r => setTimeout(r, 15)); process.send({ id: v.id, xong: process.pid }); }); process.on('disconnect', () => process.exit(0));`);
  const h = new HangDoi({ dataRoot: dir, tho, ramMB: 64 }), xong = [];
  t.after(async () => { await h.dong(); await fs.rm(dir, { recursive: true, force: true }); });
  h.on('viec', v => { if (v.trangThai === 'xong') xong.push(v.moTa); });
  const them = (moTa, lop, nhe = false, loai = 'x') => h.them({ loai, moTa, duAn: 'a', lop, nhe });
  const ds = [them('nặng A', 'A'), them('nặng B', 'B'), them('nhẹ B', 'B', true), them('nhẹ C', 'C', true), them('cả dự án', null, true), them('nhẹ D', 'D', true)];
  await Promise.all(ds.map(v => h.cho(v.id)));
  assert.deepEqual(xong, ['nặng A', 'nhẹ C', 'nặng B', 'nhẹ B', 'cả dự án', 'nhẹ D']);
  assert.equal(new Set(ds.map(v => v.ketQua)).size, 1, 'dùng lại một tiến trình');
  const chet = them('chết', 'A', false, 'chet'), sau = them('sau', 'A');
  await h.cho(sau.id);
  assert.deepEqual([chet.trangThai, chet.loi, sau.trangThai], ['hong', 'tiến trình xử lý dừng đột ngột (mã 3)', 'xong']);
  const ram = them('hết bộ nhớ', 'A', false, 'ram');
  assert.match((await h.cho(ram.id)).loi, /hết 64 MB bộ nhớ/);
  const lau = them('lâu', 'A', false, 'lau'), cho = them('chờ', 'A');
  await new Promise(r => setTimeout(r, 150));
  assert.deepEqual([h.huy(cho.id), h.huy(lau.id), h.huy('la')], [true, true, false]);
  assert.deepEqual([(await h.cho(lau.id)).trangThai, cho.trangThai, (await h.cho(them('tiếp', 'A').id)).trangThai], ['huy', 'huy', 'xong']);
});

test('nằm dưới một đường dẫn con: mọi địa chỉ có tiền tố, cookie chỉ gửi cho phần quản lý', async t => {
  const { goc, goi, mk } = await mo(t, { lop: [[LOP_NHA, khuNha(4)]], duong: '/quan-tri' }), r = await goi('/quan-tri/api/dang-nhap', { than: { ten: 'an', matKhau: mk } });
  assert.match(r.dau.get('set-cookie'), /^qt=[\w-]{43}; Path=\/quan-tri\/; HttpOnly; SameSite=Strict/);
  const cookie = r.dau.get('set-cookie').split(';')[0], xem = async p => (await fetch(goc + p, { headers: { cookie }, redirect: 'manual' }));
  assert.deepEqual([(await xem('/quan-tri')).status, (await xem('/quan-tri')).headers.get('location')], [308, '/quan-tri/']);
  assert.deepEqual([(await xem('/quan-tri/')).status, (await xem('/quan-tri/api/toi')).status, (await xem('/quan-tri/3d/thu/meta.json')).status, (await xem('/quan-tri/dung/ogc/thu/collections')).status], [200, 200, 200, 200]);
  for (const p of ['/', '/api/toi', '/3d/thu/meta.json', '/quan-tri2/api/toi', '/quan-trị/']) assert.equal((await xem(p)).status, 404, p);
  for (const p of ['/quan-tri/3d/thu/meta.json', '/quan-tri/%33d/thu/meta.json', '/quan-tri//3d/thu/meta.json', '/quan-tri/dung/3d/thu/meta.json']) assert.ok([400, 401].includes((await fetch(goc + p)).status), `${p} khi chưa đăng nhập`);
  assert.throws(() => createServerQuanTri({ duong: 'quan-tri/' }), /đường dẫn con không hợp lệ/);
});
