import test from 'node:test';
import assert from 'node:assert/strict';
import { heSoCoGian, ktHienThi, cacBoPhan, thongSoKhung, kichThuocOng, nhanThuoc, dongPset, SO_VONG_PHUT, tocDoTuXoay } from '../src/xem/bim/bim-logic.js';

const gan = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const ganMang = (a, b, eps = 1e-9) => { assert.equal(a.length, b.length); a.forEach((v, i) => gan(v, b[i], eps)); };

test('heSoCoGian: x ↔ x, y glTF ↔ z IFC, z glTF ↔ y IFC', () => {
  ganMang(heSoCoGian([1, 12, 2], [4, 0.5, 13.5]), [4, 1.125, 0.25]);
});

test('heSoCoGian: trục thiếu / ≈ 0 → trung bình hai hệ số còn lại; không còn gì → 1', () => {
  ganMang(heSoCoGian([0, 2, 2], [9, 3, 4]), [1.75, 2, 1.5]);        // sx: glb x = 0 → (2 + 1,5) / 2
  ganMang(heSoCoGian([2, 2, 2], [3, 1e-7, 4]), [1.5, 2, 1.75]);      // sz: ifc y ≈ 0 → (1,5 + 2) / 2
  ganMang(heSoCoGian([2, 2, 2], [3, null, 4]), [1.5, 2, 1.75]);      // thiếu
  ganMang(heSoCoGian([2, 0, 0], [3, 4, 4]), [1.5, 1.5, 1.5]);         // còn một hệ số
  ganMang(heSoCoGian([0, 0, 0], [3, 4, 4]), [1, 1, 1]);
  ganMang(heSoCoGian([1, 1, 1], undefined), [1, 1, 1]);
});

test('heSoCoGian: kẹp [0,2; 5]', () => {
  ganMang(heSoCoGian([1, 1, 1], [100, 0.01, 1]), [5, 1, 0.2]);
});

test('ktHienThi: 2 số lẻ, dấu phẩy vi-VN; sai dạng → null', () => {
  assert.equal(ktHienThi([3.9176, 0.5388, 13.5312]), '3,92 × 0,54 × 13,53 m');
  assert.equal(ktHienThi([1234.5, 0, 2]), '1.234,50 × 0,00 × 2,00 m');
  assert.equal(ktHienThi([1, 2]), null);
  assert.equal(ktHienThi(null), null);
  assert.equal(ktHienThi([1, Number.NaN, 2]), null);
});

const nut = (name, kids = [], extra = {}) => ({ name, uuid: `u-${name}-${Math.random()}`, children: kids, isMesh: false, userData: {}, ...extra });
const luoi = name => nut(name, [], { isMesh: true });

test('cacBoPhan: con trực tiếp có mesh, giữ thứ tự, tên trùng → " (2)", bỏ node không mesh', () => {
  const a = luoi('Thân cột'), b = nut('Cần', [luoi('Cần a')]), c = luoi('Thân cột'), rong = nut('Phần rỗng', [nut('con rỗng')]), d = luoi('Thân cột');
  const goc = nut('chieu-sang/CotDen', [a, b, rong, c, d]);
  assert.deepEqual(cacBoPhan(goc), [
    { ten: 'Thân cột', uuid: a.uuid }, { ten: 'Cần', uuid: b.uuid }, { ten: 'Thân cột (2)', uuid: c.uuid }, { ten: 'Thân cột (3)', uuid: d.uuid },
  ]);
});

test('cacBoPhan: ưu tiên userData.name (tên gốc trước khi GLTFLoader làm sạch); tên rỗng → "Phần n"', () => {
  const a = luoi('Aluminum,_Anodized_Silver');
  a.userData.name = 'Aluminum, Anodized Silver';
  const b = luoi('');
  assert.deepEqual(cacBoPhan(nut('g', [a, b])), [{ ten: 'Aluminum, Anodized Silver', uuid: a.uuid }, { ten: 'Phần 2', uuid: b.uuid }]);
  assert.deepEqual(cacBoPhan(null), []);
});

test('thongSoKhung: lưới, camera, giới hạn quỹ đạo, bóng tỉ lệ theo cỡ vật', () => {
  const nho = thongSoKhung([0.3, 0.3, 0.3]), lon = thongSoKhung([100, 40, 130]);
  gan(nho.luoi.o, 0.1);
  gan(lon.luoi.o, 50);
  for (const k of [nho, lon]) {
    assert.ok(Number.isInteger(k.luoi.soO) && k.luoi.soO >= 4 && k.luoi.soO <= 60);
    gan(k.luoi.kichThuoc, k.luoi.o * k.luoi.soO, 1e-9);
    assert.ok(k.luoi.kichThuoc >= 2 * Math.max(...k.kichThuoc));
    assert.ok(k.quyDao.min < k.camera.khoangCach && k.camera.khoangCach < k.quyDao.max);
    assert.ok(k.camera.gan < k.quyDao.min && k.camera.xa > k.quyDao.max * 2);
    assert.ok(k.bong.nua >= Math.max(...k.kichThuoc) / 2);
  }
  const x10 = thongSoKhung([3, 3, 3]), x1 = thongSoKhung([0.3, 0.3, 0.3]);
  gan(x10.camera.khoangCach, x1.camera.khoangCach * 10, 1e-9);
  assert.deepEqual(thongSoKhung([0, 0, 0]).kichThuoc, [0.1, 0.1, 0.1]); // vật suy biến: không chia 0
});

test('kichThuocOng: bán kính dn/2000 (≥ 0,05), dài min(dai, 6), thiếu → 2 m', () => {
  assert.deepEqual(kichThuocOng({ dn: 200, dai: 35.25 }), { banKinh: 0.1, dai: 6 });
  assert.deepEqual(kichThuocOng({ dn: 50, dai: 1.5 }), { banKinh: 0.05, dai: 1.5 });
  assert.deepEqual(kichThuocOng({ dn: null, dai: null }), { banKinh: 0.05, dai: 2 });
  assert.deepEqual(kichThuocOng({}), { banKinh: 0.05, dai: 2 });
});

test('nhanThuoc: GLB theo kt của đối tượng (khớp ktHienThi), không kt → hộp bao (trục IFC)', () => {
  assert.deepEqual(nhanThuoc({ kieu: 'glb', kt: [3.9176, 0.5388, 13.5312], hop: [9, 9, 9] }),
    { x: '3,92 m', y: '0,54 m', z: '13,53 m', tong: '3,92 × 0,54 × 13,53 m' });
  // hộp bao glTF [x, y lên, z] → IFC [x, z, y]
  assert.deepEqual(nhanThuoc({ kieu: 'glb', hop: [100, 20, 40] }), { x: '100,00 m', y: '40,00 m', z: '20,00 m', tong: '100,00 × 40,00 × 20,00 m' });
});

test('nhanThuoc: ống — chiều dài thật (như thẻ), đường kính DN (một nhãn)', () => {
  assert.deepEqual(nhanThuoc({ kieu: 'ong', dn: 200, dai: 35.25 }),
    { x: 'dài 35,3 m (hình 6 m)', y: 'DN 200', z: null, tong: 'DN 200 · dài 35,3 m (hình 6 m)' });
  // không bị rút ngắn → không có gợi ý
  assert.deepEqual(nhanThuoc({ kieu: 'ong', dn: 100, dai: 4.2 }), { x: 'dài 4,2 m', y: 'DN 100', z: null, tong: 'DN 100 · dài 4,2 m' });
  assert.deepEqual(nhanThuoc({ kieu: 'ong', dn: null, dai: null }), { x: 'dài 2 m (minh hoạ)', y: null, z: null, tong: 'Ống minh hoạ 2 m' });
});

test('dongPset: mỗi Pset một nhóm, bỏ rỗng; số / bool định dạng vi-VN', () => {
  const ds = dongPset({ Pset_A: { Manufacturer: 'Herz', ProductionYear: '2015', Do: 1234.5678, Co: true, Khong: false, Rong: '' }, Pset_Rong: {}, Pset_B: { X: null } });
  assert.deepEqual(ds, [{ ten: 'Pset_A', dong: [['Manufacturer', 'Herz'], ['ProductionYear', '2015'], ['Do', '1.234,568'], ['Co', 'Có'], ['Khong', 'Không']] }]);
  assert.deepEqual(dongPset(null), []);
});

test('tự xoay: 1,2 vòng/phút → OrbitControls.autoRotateSpeed (dt giây: 2π/60 · tốc độ rad/s) → một vòng 50 s', () => {
  assert.equal(SO_VONG_PHUT, 1.2);
  const v = tocDoTuXoay(SO_VONG_PHUT);
  gan((2 * Math.PI) / ((2 * Math.PI / 60) * v), 50, 1e-9);
});
