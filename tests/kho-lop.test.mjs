import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Kho } from '../server/kho/csdl.mjs';
import { boCotMinhHoa, congBo, datLop, docBan, docHienHanh, docLop, don, napLop, quayLai, sua, tinhTrang, xuLy } from '../server/kho/lop.mjs';
import { defaultValidate } from '../server/tiles/publish.mjs';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { duAnMau, khuNha, LOP_NHA, LOP_ONG, mangOng } from './helpers/kho-mau.mjs';

const tepO = (da, ma) => fs.readdir(path.join(da.dir, 'lop', ma, 'o'), { recursive: true }).then(ds => ds.filter(f => f.endsWith('.glb')).map(f => path.basename(f)));
const doc = async (da, ma, thu, ten) => fs.readFile(path.join(da.dir, 'lop', ma, thu, ten));
const o = b => b.phan.flatMap(p => p.nut.filter(n => n.ten).map(n => n.ten));
/** Bảng thuộc tính của một ô → mảng hàng. */
async function hangTrongO(buf) {
  const root = (await (await getIO()).readBinary(buf)).getRoot(), t = root.getExtension('EXT_structural_metadata').listPropertyTables()[0], cls = t.getClass();
  const schema = root.getExtension('EXT_structural_metadata').getSchema().getClass(cls);
  return { root, cls, hang: Array.from({ length: t.getCount() }, (_, i) => Object.fromEntries(schema.listPropertyKeys().map(k => {
    const p = t.getProperty(k), c = schema.getProperty(k);
    if (!p) return [k, c.getDefault()];
    const v = Buffer.from(p.getValues());
    if (c.getType() === 'STRING') { const f = Buffer.from(p.getStringOffsets()); return [k, v.toString('utf8', f.readUInt32LE(i * 4), f.readUInt32LE(i * 4 + 4))]; }
    return [k, c.getComponentType() === 'INT32' ? v.readInt32LE(i * 4) : v.readFloatLE(i * 4)];
  }))) };
}

test('xử lý: mỗi đối tượng đúng một ô, giữ đủ mọi cột, không ghi pháp tuyến; làm lại ra đúng tệp cũ', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_ONG, mangOng()], [LOP_NHA, khuNha()]] });
  for (const [ma, ds] of [['cap-nuoc', mangOng()], ['nha', khuNha()]]) {
    const b = await xuLy(da, ma), l = await docLop(da, ma), thay = new Map();
    for (const ten of o(b)) {
      const { root, cls, hang } = await hangTrongO(await doc(da, ma, 'o', ten));
      assert.equal(cls, l.bang.ten);
      for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) assert.deepEqual([p.getAttribute('NORMAL'), !!p.getAttribute('COLOR_0'), !!p.getAttribute('_FEATURE_ID_0')], [null, true, true]);
      for (const h of hang) { const k = h.ma ?? h.khoa; assert.ok(!thay.has(k), `${k} nằm ở hai ô`); thay.set(k, h); }
    }
    assert.equal(thay.size, ds.length);
    for (const d of ds) { const h = thay.get(d.khoa), goc = d.hang ?? d.tt; for (const k of Object.keys(l.bang.cot)) assert.equal(typeof h[k] === 'number' ? Math.round(h[k] * 100) : h[k], typeof goc[k] === 'number' ? Math.round(goc[k] * 100) : goc[k], `${d.khoa}.${k}`); }
    const lai = await xuLy(da, ma);
    assert.deepEqual([o(lai), lai.phan.map(p => p.mucLuc), lai.ban], [o(b), b.phan.map(p => p.mucLuc), b.ban + 1]);
  }
});

test('mọi phương án, hệ phẳng và mặt đất cong: 3d-tiles-validator không báo lỗi', async t => {
  const tep = [];
  for (const phang of [true, false]) {
    const { da } = await duAnMau(t, { phang, lop: [[LOP_ONG, mangOng(30)], [LOP_NHA, khuNha(50)]] });
    for (const [ma, cac] of [['cap-nuoc', ['luoi+net', 'luoi+anh']], ['nha', ['mot-tep', 'luoi', 'to-truoc', 'luoi+anh', 'to-truoc+anh']]]) for (const pa of cac) {
      await datLop(da, ma, { phuongAn: pa, thamSo: { tranSo: 300, anhPx: 256, tranKB: 20 } });
      const b = await xuLy(da, ma);
      assert.equal(b.phuongAn, pa);
      tep.push(...b.phan.map(p => path.join(da.dir, 'lop', ma, 'muc-luc', p.mucLuc)));
    }
  }
  const { errors, warnings } = await defaultValidate(tep);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.filter(w => !/EXT_texture_webp|KHR_mesh_quantization|EXT_meshopt/.test(w)), []);
});

test('sửa một ống: chỉ ô chứa nó đổi tên; đổi trạng thái thì chuyển phần; mục sai thì không ghi gì', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_ONG, mangOng(40)]] });
  await datLop(da, 'cap-nuoc', { phuongAn: 'luoi+net', thamSo: { tranKB: 60 } });
  const b1 = await xuLy(da, 'cap-nuoc');
  assert.ok(o(b1).length > 12, `${o(b1).length} ô`);
  const r = await sua(da, 'cap-nuoc', [{ khoa: 'ong-7', thuocTinh: { dn: 400, ten: 'Ống chính' } }], { nguoi: 'an' });
  const doi = o(r.ban).filter(x => !o(b1).includes(x));
  assert.deepEqual([r.soO, doi.length, o(r.ban).length, r.ban.phan[1].mucLuc === b1.phan[1].mucLuc, r.ban.phan[0].xa.net.ten === b1.phan[0].xa.net.ten], [1, 1, o(b1).length, true, true]);
  const h = (await hangTrongO(await doc(da, 'cap-nuoc', 'o', doi[0]))).hang.find(x => x.ma === 'ong-7');
  assert.deepEqual([h.dn, Math.round(h.cao_do_day * 100)], [400, 90]); // đáy xuống 10 cm vì bán kính từ 0,1 lên 0,2 m
  assert.deepEqual(JSON.parse(await doc(da, 'cap-nuoc', 'thay-doi', r.ban.thayDoi)), { 'ong-7': { muc: { t: 'Ống chính', s: 'da-lam' }, chiTiet: { dn: 400, caoDoDay: 0.9, banKinh: 0.2 } } });

  const s = await sua(da, 'cap-nuoc', [{ khoa: 'ong-7', thuocTinh: { trangThai: 'chua-lam' } }]);
  assert.deepEqual(s.ban.phan.map((p, i) => p.so - b1.phan[i].so), [-1, 1]);
  assert.equal(s.soO, 2);
  assert.ok(s.ban.phan.every((p, i) => p.xa.net.ten !== b1.phan[i].xa.net.ten), 'nét nhìn xa của cả hai phần phải đổi');

  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ong-10', thuocTinh: { dn: 300 } }, { khoa: 'ong-9', thuocTinh: { trangThai: 'xong' } }]), /chỉ nhận: da-lam, dang-lam, chua-lam/);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ong-10', thuocTinh: { mau: 'đỏ' } }]), /không có cột "mau"/);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ong-10', thuocTinh: { khoa: 'x' } }]), /không sửa được/);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'co-1-1', thuocTinh: { dn: 5 } }]), /phụ kiện/);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'khong-co', xoa: true }]), /không có đối tượng khong-co/);
  assert.equal((await docLop(da, 'cap-nuoc')).moi, s.ban.ban);
  const kho = new Kho(path.join(da.dir, 'lop', 'cap-nuoc', 'kho.db'), { chiDoc: true });
  assert.equal(kho.lay('ong-10').tt.dn, 200);
  kho.dong();
});

test('dời và xoá: dựng lại ô cũ và ô mới, hình dời đúng chỗ; ra ngoài khung thì thêm ô', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_ONG, mangOng(20)], [LOP_NHA, khuNha(60)]] });
  await datLop(da, 'nha', { phuongAn: 'luoi', thamSo: { tranKB: 20 } });
  await datLop(da, 'cap-nuoc', { phuongAn: 'luoi+net' });
  const n1 = await xuLy(da, 'nha'), c1 = await xuLy(da, 'cap-nuoc');
  const r = await sua(da, 'nha', [{ khoa: 'nha-3-5', dich: [5000, 0, 2] }]);
  assert.deepEqual([r.soO, r.ban.phan[0].nut.length], [2, n1.phan[0].nut.length + 1]);
  const moi = r.ban.phan[0].nut.at(-1), d = khuNha(60).find(x => x.khoa === 'nha-3-5');
  assert.deepEqual(moi.hop.map(v => Math.round(v * 100)), [d.x0 + 5000, d.y0, d.x1 + 5000, d.y1, 2, d.cao + 2].map(v => Math.round(v * 100)));
  assert.deepEqual((await defaultValidate(path.join(da.dir, 'lop', 'nha', 'muc-luc', r.ban.phan[0].mucLuc))).errors, []);
  const c = await sua(da, 'nha', [{ khoa: 'nha-3-5', thuocTinh: { cao: 30 } }]); // đổi chiều cao: khối cao lên, chân giữ nguyên (đang ở độ cao 2 m)
  assert.deepEqual(c.ban.phan[0].nut.at(-1).hop.slice(4).map(Math.round), [2, 32]);
  const x = await sua(da, 'nha', [{ khoa: 'nha-3-5', xoa: true }]);
  assert.deepEqual([x.ban.phan[0].nut.at(-1).ten, x.ban.phan[0].so], [null, n1.phan[0].so - 1]);
  const g = await sua(da, 'cap-nuoc', [{ khoa: 'co-2-2', dich: [0, 1, 0] }, { khoa: 'ong-1', dich: [0, 3, 0] }]);
  assert.notEqual(g.ban.phan[0].xa.net.ten, c1.phan[0].xa.net.ten);
  assert.deepEqual(JSON.parse(await doc(da, 'cap-nuoc', 'thay-doi', g.ban.thayDoi))['ong-1'].dich, [0, 3, 0]);
  assert.equal('co-2-2' in JSON.parse(await doc(da, 'cap-nuoc', 'thay-doi', g.ban.thayDoi)), false); // phụ kiện không có hồ sơ
});

test('công bố và quay lại từng lớp; kho đang sửa cũng về đúng bản; dọn không xoá ô còn dùng', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_ONG, mangOng()], [LOP_NHA, khuNha()]] });
  assert.deepEqual(await congBo(da, []), { so: 0, lop: [] });
  await assert.rejects(congBo(da, ['nha']), /chưa được xử lý/);
  await xuLy(da, 'cap-nuoc'); await xuLy(da, 'nha');
  assert.equal(await docHienHanh(da), null, 'xử lý xong vẫn chỉ là bản nháp');
  assert.deepEqual(await congBo(da, []), { so: 1, lop: ['cap-nuoc', 'nha'] });
  const h1 = await docHienHanh(da);
  assert.deepEqual([h1.lop, Object.keys(h1.tile).sort(), Object.keys(h1.goi).length], [{ 'cap-nuoc': 1, nha: 1 }, ['ngam-cap-nuoc', 'nha', 'qh-cap-nuoc'], 3]);
  for (const f of [...Object.values(h1.tile), ...Object.values(h1.goi), h1.danhMuc]) await fs.access(path.join(da.dir, f));

  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 500 } }]);
  assert.deepEqual((await docHienHanh(da)).lop, { 'cap-nuoc': 1, nha: 1 });
  await assert.rejects(quayLai(da, 'cap-nuoc', 1), /bản nháp 2 chưa công bố/);
  assert.deepEqual(await congBo(da, ['cap-nuoc'], { nguoi: 'an' }), { so: 2, lop: ['cap-nuoc'] });
  const h2 = await docHienHanh(da);
  assert.deepEqual([h2.lop, h2.tile.nha, h2.tile['ngam-cap-nuoc'] === h1.tile['ngam-cap-nuoc'], Object.keys(h2.thayDoi)], [{ 'cap-nuoc': 2, nha: 1 }, h1.tile.nha, false, ['cap-nuoc']]);

  assert.deepEqual(await quayLai(da, 'cap-nuoc', 1), { so: 3 });
  const h3 = await docHienHanh(da);
  assert.deepEqual([h3.lop, h3.tile, h3.thayDoi], [h1.lop, h1.tile, {}]);
  const r = await sua(da, 'cap-nuoc', [{ khoa: 'ong-4', thuocTinh: { dn: 300 } }]); // bắt đầu từ bản 1, không mang theo sửa đổi của bản 2
  assert.deepEqual([r.ban.ban, r.ban.tu, Object.keys(JSON.parse(await doc(da, 'cap-nuoc', 'thay-doi', r.ban.thayDoi)))], [3, 1, ['ong-4']]);
  await quayLai(da, 'cap-nuoc', 2, { boNhap: true });
  assert.equal((await docHienHanh(da)).tile['ngam-cap-nuoc'], h2.tile['ngam-cap-nuoc']);
  await assert.rejects(quayLai(da, 'cap-nuoc', 9), /không có bản 9/);

  const mai = Date.now() + 864e5, truoc = (await tepO(da, 'cap-nuoc')).length, x = await don(da, { giu: 5, homNay: mai });
  assert.equal(x.ban, 1, 'bỏ bản nháp 3'); assert.ok(x.tep > 0 && (await tepO(da, 'cap-nuoc')).length < truoc);
  const y = await don(da, { giu: 1, homNay: mai }); // chỉ còn bản 2 đang dùng
  assert.equal(y.ban, 1);
  assert.deepEqual([(await tepO(da, 'cap-nuoc')).sort(), await docBan(da, 'cap-nuoc', 1)], [o(await docBan(da, 'cap-nuoc', 2)).map(f => path.basename(f)).sort(), null]);
  const h = await docHienHanh(da);
  for (const f of [...Object.values(h.tile), ...Object.values(h.goi), ...Object.values(h.thayDoi), h.danhMuc]) await fs.access(path.join(da.dir, f));
});

test('nạp lại dữ liệu: phải xử lý lại mới sửa và công bố được; giữ phương án người dùng đã chọn', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_NHA, khuNha(20)]] });
  await datLop(da, 'nha', { phuongAn: 'to-truoc' });
  await xuLy(da, 'nha'); await congBo(da, []);
  await napLop(da, LOP_NHA, khuNha(22));
  await assert.rejects(sua(da, 'nha', [{ khoa: 'nha-1-1', xoa: true }]), /xử lý lại/);
  await assert.rejects(congBo(da, ['nha']).then(r => { if (!r.lop.length) throw new Error('chưa có gì mới'); }), /chưa xử lý|chưa có gì mới/);
  const b = await xuLy(da, 'nha');
  assert.deepEqual([b.phuongAn, b.tuDong, b.phan[0].so, b.ban], ['to-truoc', false, 484, 2]);
  const { lop: [l] } = await tinhTrang(da);
  assert.deepEqual([l.dangDung, l.moi, l.nhap, l.soDoiTuong], [1, 2, true, 484]);
  await assert.rejects(napLop(da, LOP_NHA, []), /không có đối tượng nào/);
  assert.equal((await docLop(da, 'nha')).moi, 2);
  await assert.rejects(datLop(da, 'nha', { phuongAn: 'la' }), /không có phương án "la"/);
  await assert.rejects(datLop(da, 'nha', { thamSo: { tranKB: -1 } }), /tranKB.*phải từ 1/);
  await assert.rejects(datLop(da, 'nha', { phuongAn: 'luoi+net' }), /không có đường tim/);
  assert.equal((await docLop(da, 'nha')).phuongAn, 'to-truoc', 'chọn sai thì giữ lựa chọn cũ');
  await datLop(da, 'nha', { phuongAn: 'tu-dong' });
  assert.deepEqual([(await xuLy(da, 'nha')).phuongAn, (await docLop(da, 'nha')).tuDong.phuongAn], ['mot-tep', true], 'trả lại cho máy: chọn từ đầu, không bám phương án vừa chọn tay');
});

test('hai người cùng sửa một vật: người lưu sau phải xem lại, không đè mất của người trước', async t => {
  const { da } = await duAnMau(t);
  await xuLy(da, 'cap-nuoc');
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 300 }, cu: { dn: 200 } }], { nguoi: 'a' });
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { dn: 400 }, cu: { dn: 200 } }], { nguoi: 'b' }), /ong-1 vừa được người khác đổi \(dn: 200 → 300\)/);
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { ten: 'Khác cột' }, cu: { ten: 'Ống 1' } }], { nguoi: 'b' });
  await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', dich: [1, 0, 0], dichCu: null }]);
  await assert.rejects(sua(da, 'cap-nuoc', [{ khoa: 'ong-1', dich: [1, 0, 0], dichCu: null }]), /đã dời chỗ/);
  assert.equal((await docLop(da, 'cap-nuoc')).moi, 4, 'lần bị từ chối không tạo bản nào');
});

test('nạp lớp mới hỏng giữa chừng: không để lại lớp dở dang, danh sách lớp vẫn đọc được', async t => {
  const { da } = await duAnMau(t), hai = [mangOng()[0], mangOng()[0]];
  await assert.rejects(napLop(da, { ...LOP_ONG, ma: 'hong' }, hai), /trùng khoá/);
  assert.deepEqual((await tinhTrang(da)).lop.map(l => l.ma), ['cap-nuoc']);
  await fs.mkdir(path.join(da.dir, 'lop', 'do-dang', 'ban'), { recursive: true });
  assert.equal((await tinhTrang(da)).lop.length, 1, 'thư mục trống không phải là lớp');
  await assert.rejects(napLop(da, LOP_ONG, hai), /trùng khoá/);
  assert.equal((await docLop(da, 'cap-nuoc')).ma, 'cap-nuoc', 'nạp lại hỏng thì lớp cũ còn nguyên');
  for (const [thamSo, loi] of [[{ anhPx: 65536 }, /anhPx.*128 đến 4096/], [{ anhPx: 1001 }, /chia hết cho 4/], [{ la: 1 }, /không hợp lệ/]]) await assert.rejects(datLop(da, 'cap-nuoc', { thamSo }), loi);
});

test('bỏ cột minh hoạ: cột và giá trị mất, hình giữ nguyên, sửa đổi tay và nhật ký còn', async t => {
  const cot = [...LOP_ONG.cot, { ten: 'tinhTrang', kieu: 'chu', hoSo: ['muc.tt'], minhHoa: true }], ds = mangOng(4).map(d => (d.tt ? { ...d, tt: { ...d.tt, tinhTrang: 'tot' } } : d));
  const { da } = await duAnMau(t, { lop: [[{ ...LOP_ONG, cot }, ds]] });
  const truoc = await xuLy(da, 'cap-nuoc');
  assert.ok(truoc.tra.cot.some(c => c.ten === 'tinhTrang'));
  const daSua = await sua(da, 'cap-nuoc', [{ khoa: 'ong-1', thuocTinh: { ten: 'Ống chính' } }], { nguoi: 'lan' });
  assert.deepEqual(await boCotMinhHoa(da, 'cap-nuoc'), ['tinhTrang']);
  const sau = await xuLy(da, 'cap-nuoc');
  assert.ok(!sau.tra.cot.some(c => c.ten === 'tinhTrang'));
  assert.deepEqual(o(sau).sort(), o(daSua.ban).sort(), 'ô không đổi');
  const kho = new Kho(path.join(da.lopDir('cap-nuoc'), 'kho.db'), { chiDoc: true });
  try { assert.deepEqual([kho.lay('ong-1').tt.ten, kho.daSua(), [...kho.tatCa()].some(d => d.tt && 'tinhTrang' in d.tt)], ['Ống chính', ['ong-1'], false]); } finally { kho.dong(); }
  assert.deepEqual(await boCotMinhHoa(da, 'cap-nuoc'), [], 'chạy lại không làm gì');
});
