// khung.js: chọn khung thiết kế theo cỡ cửa sổ (spec §4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KHUNG, chonKhung, tyLeKhung, kichThuocKhung } from '../src/xem/dashboard/khung.js';

test('KHUNG: 5 khung, kích thước + kiểu, đóng băng', () => {
  assert.deepEqual(Object.keys(KHUNG), ['k2520', 'k1920', 'k1440', 'k1180', 'k820']);
  assert.deepEqual(KHUNG.k2520, { w: 2520, h: 1080, kieu: 'rong' });
  assert.deepEqual(KHUNG.k1920, { w: 1920, h: 1080, kieu: 'rong' });
  assert.deepEqual(KHUNG.k1440, { w: 1440, h: 900, kieu: 'rong' });
  assert.deepEqual(KHUNG.k1180, { w: 1180, h: 820, kieu: 'bang-ngang' });
  assert.deepEqual(KHUNG.k820, { w: 820, h: 1180, kieu: 'bang-doc' });
  assert.ok(Object.isFrozen(KHUNG) && Object.isFrozen(KHUNG.k2520));
});

test('chonKhung: bảng 9 cỡ của spec §4', () => {
  const bang = [
    [2520, 1080, 'k2520'], [1920, 1080, 'k1920'], [1512, 860, 'k1440'], [1366, 768, 'k1440'], [1280, 720, 'k1180'],
    [1180, 820, 'k1180'], [1024, 768, 'k1180'], [820, 1180, 'k820'], [768, 1024, 'k820'],
  ];
  for (const [w, h, ma] of bang) assert.equal(chonKhung(w, h), ma, `${w}×${h}`);
});

test('chonKhung: khung giãn ngang — cỡ laptop thực (Windows scale 125 %) và màn rộng hơn khung', () => {
  const bang = [
    [1532, 742, 'k1180'], [1536, 730, 'k1180'], [1920, 930, 'k1920'], [2560, 1300, 'k1920'], [2560, 1080, 'k2520'], [2880, 1200, 'k2520'],
    [1700, 1080, 'k1180'], // hẹp hơn mọi khung rộng ở chiều cao thiết kế → rơi xuống k1180 (giãn)
  ];
  for (const [w, h, ma] of bang) assert.equal(chonKhung(w, h), ma, `${w}×${h}`);
});

test('kichThuocKhung: khung ngang giữ cao thiết kế, giãn rộng cho kín cửa sổ; khung dọc / cửa sổ hẹp → dw = 0', () => {
  const gan = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
  let k = kichThuocKhung('k1180', 1532, 742);
  gan(k.s, 742 / 820); gan(k.wf, 1532 / (742 / 820)); gan(k.dw, k.wf - 1180);
  assert.ok(k.wf > 1690 && k.wf < 1696, `wf ${k.wf}`);
  k = kichThuocKhung('k2520', 2520, 1080);
  assert.deepEqual(k, { s: 1, wf: 2520, dw: 0 });
  k = kichThuocKhung('k1920', 1920, 930);
  gan(k.s, 930 / 1080); gan(k.wf * k.s, 1920); // khung phủ đúng bề rộng cửa sổ
  k = kichThuocKhung('k1180', 1024, 768); // hẹp hơn khung → co theo chiều rộng, không giãn
  gan(k.s, 1024 / 1180); assert.equal(k.wf, 1180); assert.equal(k.dw, 0);
  k = kichThuocKhung('k820', 820, 1180);
  assert.deepEqual(k, { s: 1, wf: 820, dw: 0 });
  k = kichThuocKhung('k820', 1000, 1180); // khung dọc không giãn (căn giữa)
  assert.equal(k.dw, 0);
  for (const [ma, w, h] of [['k1440', 1512, 860], ['k1920', 2560, 1300], ['k1180', 1532, 742]]) {
    const r = kichThuocKhung(ma, w, h);
    gan(r.wf * r.s, w); assert.ok(r.dw >= 0);
  }
});

test('chonKhung: màn cực lớn → khung lớn nhất đủ rộng (4K 16:9 → k1920 co 2×, siêu rộng → k2520); cực nhỏ → k1180; dọc → k820', () => {
  assert.equal(chonKhung(3840, 2160), 'k1920');
  assert.equal(chonKhung(5120, 1440), 'k2520');
  assert.equal(chonKhung(600, 400), 'k1180');
  assert.equal(chonKhung(400, 800), 'k820');
});

test('tyLeKhung: min(w/W, h/H)', () => {
  assert.ok(Math.abs(tyLeKhung('k1440', 1512, 860) - 860 / 900) < 1e-9);
  assert.ok(Math.abs(tyLeKhung('k1440', 1512, 860) - 0.9556) < 1e-4);
  assert.equal(tyLeKhung('k2520', 2520, 1080), 1);
});

test('nganPhaiTuMo: có chọn đối tượng hoặc lô → mở; bỏ chọn → đóng', async () => {
  const { nganPhaiTuMo } = await import('../src/xem/dashboard/khung.js');
  assert.equal(nganPhaiTuMo({ cls: 'tai-san', khoa: 'den:1' }, null), true);
  assert.equal(nganPhaiTuMo(null, { ma: 'CN-01', hang: null }), true);
  assert.equal(nganPhaiTuMo(null, null), false);
  assert.equal(nganPhaiTuMo(undefined, undefined), false);
});

test('khoaChon: khoá lựa chọn để biết "chọn mới" (lô / đối tượng; cùng nội dung khác tham chiếu → cùng khoá)', async () => {
  const { khoaChon } = await import('../src/xem/dashboard/khung.js');
  assert.equal(khoaChon(null, null), null);
  assert.equal(khoaChon(undefined, undefined), null);
  assert.equal(khoaChon(null, { ma: 'CN-01', hang: null }), 'lo:CN-01');
  assert.equal(khoaChon({ cls: 'tai-san', khoa: 'den:1' }, null), khoaChon({ cls: 'tai-san', khoa: 'den:1', xy: [1, 2] }, null));
  assert.notEqual(khoaChon({ cls: 'tai-san', khoa: 'den:1' }, null), khoaChon({ cls: 'tai-san', khoa: 'den:2' }, null));
  assert.notEqual(khoaChon({ cls: 'ha_tang', row: { ma: 'A#1' } }, null), khoaChon({ cls: 'ha_tang', row: { ma: 'B#1' } }, null));
  assert.notEqual(khoaChon(null, { ma: 'CN-01' }), khoaChon(null, { ma: 'CN-02' }));
});

test('tabTuChon (k820): chọn đối tượng / lô → "thong-tin"; bỏ chọn → giữ tab hiện tại', async () => {
  const { tabTuChon } = await import('../src/xem/dashboard/khung.js');
  assert.equal(tabTuChon({ cls: 'tai-san', khoa: 'den:1' }, null, 'chi-so'), 'thong-tin');
  assert.equal(tabTuChon(null, { ma: 'CN-01', hang: null }, 'duoi'), 'thong-tin');
  assert.equal(tabTuChon({ cls: 'ha_tang', row: { ma: 'X' } }, null, 'thong-tin'), 'thong-tin');
  assert.equal(tabTuChon(null, null, 'danh-sach'), 'danh-sach');
  assert.equal(tabTuChon(undefined, undefined, 'duoi'), 'duoi');
  assert.equal(tabTuChon(null, null, 'thong-tin'), 'thong-tin');
});

test('nganPhaiSauDoiChon: so theo khoaChon — cùng đối tượng, tham chiếu mới → không đổi (ngăn đóng tay giữ đóng); chọn khác → mở; bỏ chọn → đóng', async () => {
  const { nganPhaiSauDoiChon, khoaChon } = await import('../src/xem/dashboard/khung.js');
  const a = { cls: 'tai-san', lop: 'tat-ca', khoa: 'den:1' };
  const k0 = khoaChon(a, null);
  assert.deepEqual(nganPhaiSauDoiChon(k0, { ...a, xy: [1, 2] }, null), { khoa: k0, mo: null });
  assert.deepEqual(nganPhaiSauDoiChon(k0, { ...a, khoa: 'den:2' }, null), { khoa: khoaChon({ ...a, khoa: 'den:2' }, null), mo: true });
  assert.deepEqual(nganPhaiSauDoiChon(k0, null, { ma: 'CN-01', hang: {} }), { khoa: 'lo:CN-01', mo: true });
  assert.deepEqual(nganPhaiSauDoiChon(k0, null, null), { khoa: null, mo: false });
  assert.deepEqual(nganPhaiSauDoiChon(null, null, null), { khoa: null, mo: null });
});
