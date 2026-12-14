import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chonNhanHien, MAU_CONG_NANG } from '../src/xem/nhan.js';

// Camera giả ở gốc nhìn theo −z: x_ndc = x / 500, y_ndc = y / 500 (y cảnh lên = lên màn hình), z_ndc = 0 nếu z < 0 (trước mặt), 1.5 nếu z ≥ 0 (sau lưng).
const chieu = (x, y, z) => ({ x: x / 500, y: y / 500, z: z < 0 ? 0.5 : 1.5 });
const kichThuoc = { w: 1000, h: 1000 };
const viTriCamera = { x: 0, y: 0, z: 0 };
const mo = (o = {}) => ({ chieu, kichThuoc, viTriCamera, ...o });
const cT = (id, x, y, z, loai = 'cong-trinh') => ({ id, loai, ten: id, ma: id, x, y, z });

test('nhãn sau camera (z ≥ 1) không hiện', () => {
  assert.deepEqual(chonNhanHien([cT('a', 0, 0, 10)], mo()), []);
});

test('nhãn ngoài khung không hiện', () => {
  assert.deepEqual(chonNhanHien([cT('a', 600, 0, -10), cT('b', 0, -600, -10)], mo()), []);
});

test('nhãn trong khung: toạ độ màn hình', () => {
  const kq = chonNhanHien([cT('a', 0, 0, -10)], mo());
  assert.equal(kq.length, 1);
  assert.equal(kq[0].id, 'a');
  assert.equal(kq[0].sx, 500);
  assert.equal(kq[0].sy, 500);
});

test('nhãn lô: cách 900 m không hiện, 500 m hiện', () => {
  const xa = cT('xa', 0, 0, -900, 'lo');
  const gan = cT('gan', 100, 0, -500, 'lo');
  const kq = chonNhanHien([xa, gan], mo());
  assert.deepEqual(kq.map(k => k.id), ['gan']);
});

test('nhãn công trình không bị giới hạn khoảng cách', () => {
  assert.equal(chonNhanHien([cT('a', 0, 0, -3000)], mo()).length, 1);
});

test("cheDo 'ngam' / 'mat-cat' chỉ còn công trình", () => {
  const ds = [cT('ct', -300, 0, -10), cT('t', 0, 0, -10, 'truc'), cT('c', 300, 0, -10, 'cong'), cT('l', 0, 200, -10, 'lo')];
  for (const cheDo of ['ngam', 'mat-cat']) assert.deepEqual(chonNhanHien(ds, mo({ cheDo })).map(k => k.id), ['ct']);
  assert.equal(chonNhanHien(ds, mo({ cheDo: '3d' })).length, 4);
  assert.equal(chonNhanHien(ds, mo({ cheDo: '2d' })).length, 4);
});

test('hai nhãn cùng chỗ (công trình + lô) → chỉ công trình, bất kể thứ tự', () => {
  const a = cT('ct', 0, 0, -10), b = cT('lo', 0, 0, -10, 'lo');
  assert.deepEqual(chonNhanHien([b, a], mo()).map(k => k.id), ['ct']);
  assert.deepEqual(chonNhanHien([a, b], mo()).map(k => k.id), ['ct']);
});

test('trục / cổng thắng lô, thua công trình', () => {
  const ds = [cT('lo', 0, 0, -10, 'lo'), cT('truc', 0, 0, -10, 'truc'), cT('ct', 0, 0, -10)];
  assert.deepEqual(chonNhanHien(ds, mo()).map(k => k.id), ['ct']);
  assert.deepEqual(chonNhanHien(ds.slice(0, 2), mo()).map(k => k.id), ['truc']);
});

test('cùng ưu tiên chồng nhau → giữ nhãn gần camera hơn', () => {
  const xa = cT('xa', 0, 0, -400), gan = cT('gan', 0, 0, -100);
  assert.deepEqual(chonNhanHien([xa, gan], mo()).map(k => k.id), ['gan']);
});

test('ba nhãn không chồng → đủ ba', () => {
  const ds = [cT('a', -300, 0, -10), cT('b', 0, 0, -10), cT('c', 300, 0, -10)];
  assert.equal(chonNhanHien(ds, mo()).length, 3);
});

test('hộp chữ hẹp hơn thì hai nhãn gần nhau vẫn đủ', () => {
  const ds = [cT('a', 0, 0, -10), cT('b', 50, 0, -10)]; // cách 50 px ngang
  assert.equal(chonNhanHien(ds, mo()).length, 1);
  assert.equal(chonNhanHien(ds, mo({ ocChu: { w: 40, h: 22 } })).length, 2);
});

test('tất định: cùng đầu vào → cùng kết quả', () => {
  const ds = [];
  for (let i = 0; i < 30; i++) ds.push(cT('n' + i, (i * 37) % 400 - 200, (i * 53) % 300 - 150, -10 - i, i % 3 ? 'lo' : 'cong-trinh'));
  const a = chonNhanHien(ds, mo()), b = chonNhanHien(ds.slice().reverse(), mo());
  assert.deepEqual(a, b);
});

test('thiếu danh sách → rỗng', () => {
  assert.deepEqual(chonNhanHien(null, mo()), []);
  assert.deepEqual(chonNhanHien([], mo()), []);
});

test('MAU_CONG_NANG có màu cho mọi công năng và loại riêng', () => {
  for (const k of ['xlnt', 'dien', 'cap-nuoc', 'ho-dieu-hoa', 'dieu-hanh', 'dich-vu', 'the-thao', 'khac', 'truc', 'cong', 'lo']) {
    assert.match(MAU_CONG_NANG[k], /^#[0-9a-f]{6}$/i, k);
  }
});
