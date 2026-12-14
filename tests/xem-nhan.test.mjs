import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chonNhanHien, nhanTaiDiem, uocRongNhan, MAU_CONG_NANG } from '../src/xem/nhan.js';

// Camera giả ở gốc nhìn theo −z: x_ndc = x / 500, y_ndc = y / 500 (y cảnh lên = lên màn hình), z_ndc = 0 nếu z < 0 (trước mặt), 1.5 nếu z ≥ 0 (sau lưng).
const chieu = (x, y, z) => ({ x: x / 500, y: y / 500, z: z < 0 ? 0.5 : 1.5 });
const kichThuoc = { w: 1000, h: 1000 };
const viTriCamera = { x: 0, y: 0, z: 0 };
const mo = (o = {}) => ({ chieu, kichThuoc, viTriCamera, ...o });
const cT = (id, x, y, z, loai = 'cong-trinh', rong = 120) => ({ id, loai, ten: id, ma: id, x, y, z, rong });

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

test('chồng theo bề rộng từng nhãn: hai nhãn rộng cùng hàng, cách 150 px → chỉ một; hẹp thì đủ hai', () => {
  const rong = [cT('a', 0, 0, -10, 'cong-trinh', 260), cT('b', 150, 0, -10, 'cong-trinh', 260)];
  assert.equal(chonNhanHien(rong, mo()).length, 1);
  const hep = [cT('a', 0, 0, -10, 'cong-trinh', 100), cT('b', 150, 0, -10, 'cong-trinh', 100)];
  assert.equal(chonNhanHien(hep, mo()).length, 2);
});

test('hộp chữ không chồng khi cách đủ (theo chiều dọc: chữ nằm trên điểm neo)', () => {
  const ds = [cT('a', 0, 0, -10), cT('b', 0, 100, -10)]; // 100 px dọc
  assert.equal(chonNhanHien(ds, mo()).length, 2);
});

test('nhãn gần mép phải, điểm neo trong khung nhưng hộp chữ tràn ra ngoài → loại', () => {
  const ds = [cT('a', 480, 0, -10, 'cong-trinh', 200)]; // neo x = 990 / 1000, hộp tới 1090
  assert.deepEqual(chonNhanHien(ds, mo()), []);
  assert.equal(chonNhanHien([cT('a', 380, 0, -10, 'cong-trinh', 200)], mo()).length, 1); // neo 880, hộp 780…980
});

test('nhãn gần mép trái / mép trên: hộp tràn → loại', () => {
  assert.deepEqual(chonNhanHien([cT('a', -480, 0, -10, 'cong-trinh', 200)], mo()), []);
  assert.deepEqual(chonNhanHien([cT('a', 0, 480, -10)], mo()), []); // neo sy = 20, hộp từ −18
});

test('hộp nằm dưới ô bị chắn (panel Dashboard) → loại', () => {
  const chan = [{ l: 700, t: 400, r: 1000, b: 600 }];
  assert.deepEqual(chonNhanHien([cT('a', 300, 0, -10)], mo({ chan })), []); // neo (800, 500) trong ô
  assert.equal(chonNhanHien([cT('a', -300, 0, -10)], mo({ chan })).length, 1); // neo (200, 500) ngoài ô
});

test('điểm neo thấy được nhưng hộp chữ chạm ô bị chắn → loại', () => {
  const chan = [{ l: 0, t: 0, r: 1000, b: 450 }]; // neo (500, 500) dưới ô; hộp chữ từ y 462 → chữ không chạm
  assert.equal(chonNhanHien([cT('a', 0, 0, -10)], mo({ chan })).length, 1);
  const chan2 = [{ l: 0, t: 0, r: 1000, b: 480 }]; // hộp từ y 462 tới 505 → chạm ô
  assert.deepEqual(chonNhanHien([cT('a', 0, 0, -10)], mo({ chan: chan2 })), []);
  const chan3 = [{ l: 600, t: 440, r: 700, b: 480 }]; // neo x = 500 ngoài ô, nhưng hộp rộng 260 (370…630) chạm
  assert.deepEqual(chonNhanHien([cT('a', 0, 0, -10, 'cong-trinh', 260)], mo({ chan: chan3 })), []);
});

test('nhãn bị chắn không giành chỗ của nhãn khác (loại trước khi xét chồng)', () => {
  const chan = [{ l: 440, t: 420, r: 560, b: 520 }];
  const ds = [cT('ct', 0, 0, -10), cT('lo', 0, 5, -10, 'lo')]; // cùng chỗ, công trình bị chắn
  assert.deepEqual(chonNhanHien(ds, mo({ chan })).map(k => k.id), []);
  const ds2 = [cT('ct', 0, 0, -10), cT('lo', 300, 0, -10, 'lo')];
  assert.deepEqual(chonNhanHien(ds2, mo({ chan })).map(k => k.id), ['lo']);
});

test('uocRongNhan: theo độ dài chữ, có trần 320 px', () => {
  assert.ok(uocRongNhan({ ten: 'Cổng chính', loai: 'cong' }) < uocRongNhan({ ten: 'Trạm xử lý nước thải số 2 (hiện trạng)', loai: 'cong-trinh' }));
  assert.equal(uocRongNhan({ ten: 'x'.repeat(200), loai: 'cong-trinh' }), 320);
  assert.equal(uocRongNhan({ ten: 'abc', loai: 'cong-trinh' }, () => 50), 50 + 18);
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

test('nhanTaiDiem: trúng hộp chữ và chấm neo, trượt ngoài → null, trả theo id', () => {
  const kq = chonNhanHien([cT('a', 0, 0, -10, 'cong-trinh', 100)], mo()); // neo (500, 500), hộp l 450..550, t 462..500
  assert.deepEqual(kq[0].hop, { l: 450, r: 550, t: 462, b: 500 });
  assert.equal(nhanTaiDiem(kq, 500, 480)?.id, 'a'); // giữa chữ
  assert.equal(nhanTaiDiem(kq, 451, 463)?.id, 'a'); // sát góc
  assert.equal(nhanTaiDiem(kq, 500, 503)?.id, 'a'); // chấm neo dưới hộp chữ
  assert.equal(nhanTaiDiem(kq, 500, 520), null);
  assert.equal(nhanTaiDiem(kq, 440, 480), null);
  assert.equal(nhanTaiDiem([], 500, 480), null);
  assert.equal(nhanTaiDiem(null, 500, 480), null);
});
