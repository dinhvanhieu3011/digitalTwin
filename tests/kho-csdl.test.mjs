import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Kho } from '../server/kho/csdl.mjs';
import { doHinh, khoi, luoi as hinhLuoi, ong, tamGiac } from '../server/kho/hinh.mjs';
import { chia, nutCho } from '../server/kho/chia.mjs';

// Thư mục tạm và các kho mở trong bài: đóng kho trước rồi mới xoá (Windows không cho xoá tệp đang mở).
const tam = async t => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'kho-')), mo = [];
  t.after(async () => { for (const k of mo) k.dong(); await fs.rm(d, { recursive: true, force: true }); });
  return { d, kho: (ten, tc) => { const k = new Kho(path.join(d, ten), tc); mo.push(k); return k; } };
};
const vat = (khoa, x, y, { phan = 0, w = 10, cao = 5, ...them } = {}) => { const h = khoi([[x - w / 2, y - w / 2], [x + w / 2, y - w / 2], [x + w / 2, y + w / 2], [x - w / 2, y + w / 2]], cao); return { khoa, phan, ...h, ...doHinh(h), hang: { ma: khoa }, tt: { khoa, loai: 'nha' }, hinh: { type: 'Point', coordinates: [0, 0] }, ...them }; };

test('kho: ghi rồi đọc lại đủ, trùng khoá thì không ghi gì', async t => {
  const k = (await tam(t)).kho('a.db');
  assert.equal(k.ghi([vat('a', 0, 0), vat('b', 20, 0, { tt: null, truc: [[[0, 0, 1], [5, 0, 1]]] })]), 2);
  const a = k.lay('a');
  assert.deepEqual([a.hang, a.tt.loai, a.x, a.co, a.truc], [{ ma: 'a' }, 'nha', 0, 10, null]);
  assert.equal(k.lay('b').tt, null);
  assert.deepEqual([...tamGiac(a)], [...tamGiac(vat('a', 0, 0))]);
  assert.throws(() => k.ghi([vat('c', 1, 1), vat('a', 0, 0)]), /trùng khoá a/);
  assert.equal(k.so(), 2);
  const c = k.docCot(0);
  assert.deepEqual([c.n, [...c.x], [...c.co], [...c.net], [...c.y1]], [2, [0, 20], [10, 10], [0, 1], [5, 5]]);
  k.ganO(c.id, Int32Array.of(4, 5));
  assert.deepEqual([k.cuaO(0, 5).map(r => r.khoa), k.cuaO(0, 6)], [['b'], []]);
});

test('kho: sửa và xoá có nhật ký; bản chụp không đổi khi kho đổi, mở được chỉ để đọc', async t => {
  const { d, kho } = await tam(t), k = kho('a.db');
  k.ghi([vat('a', 0, 0), vat('b', 20, 0)]);
  k.chup(path.join(d, '1.db'));
  k.thay('a', { ...vat('a', 5, 0), tt: { khoa: 'a', loai: 'kho' }, o: 3 }, { nguoi: 'an' });
  k.xoa('b');
  assert.deepEqual([k.lay('a').tt.loai, k.lay('a').o, k.lay('b'), k.daSua()], ['kho', 3, null, ['a', 'b']]);
  const s = k.cau('SELECT * FROM sua').all();
  assert.deepEqual([s[0].nguoi, JSON.parse(s[0].truoc).loai, JSON.parse(s[0].sau).loai, s[1].sau], ['an', 'nha', 'kho', null]);
  const cu = kho('1.db', { chiDoc: true });
  assert.deepEqual([cu.so(), cu.lay('a').tt.loai], [2, 'nha']);
  assert.throws(() => cu.xoa('a'));
  assert.throws(() => new Kho(path.join(d, 'khong.db'), { chiDoc: true }), /không có kho/);
  assert.throws(() => k.thay('zz', {}), /không có đối tượng zz/);
});

test('hình: khối kín và quay ra ngoài, vành chiều nào cũng được; ống đúng bán kính, cắt đoạn dài', () => {
  const v = [[0, 0], [10, 0], [10, 6], [0, 6]];
  for (const vanh of [v, [...v].reverse()]) {
    const t = tamGiac(khoi(vanh, 5));
    assert.equal(t.length / 9, 10); // 4 tường × 2 + mái 2, không đáy
    let the = 0; // thể tích có dấu của mặt kín = tường + mái + đáy (đáy ở cao 0 góp 0)
    for (let i = 0; i < t.length; i += 9) { const [a, b, c] = [0, 3, 6].map(k => t.subarray(i + k, i + k + 3)); the += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
    assert.ok(Math.abs(the - 300) < 1e-3, `${the}`);
  }
  const L = khoi([[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], 3), tren = tamGiac(L, { chiMatTren: true }); // vành lõm hình chữ L
  let dt = 0; for (let i = 0; i < tren.length; i += 9) dt += ((tren[i + 3] - tren[i]) * (tren[i + 2] - tren[i + 8]) - (tren[i + 6] - tren[i]) * (tren[i + 2] - tren[i + 5])) / 2;
  assert.ok(Math.abs(dt - 64) < 1e-3 && tren.length / 9 === 4 && tamGiac(L).length / 9 === 16, `diện tích mặt trên ${dt}`);
  const o = ong([[[0, 0, 1], [120, 0, 1]]], 0.1), h = doHinh(o);
  assert.equal(tamGiac(o).length / 9, 3 * 32); // 120 m → 3 đoạn
  assert.ok(Math.abs(h.cao - 1.1) < 1e-6 && Math.abs(h.co - 120) < 0.3);
  assert.equal(doHinh(ong([[[0, 0, 0], [5, 0, 0]]], 0.001)).cao.toFixed(3), '0.030');
  const l = tamGiac(khoi(v, 2));
  assert.deepEqual([...tamGiac(hinhLuoi(l))], [...l]);
  assert.throws(() => tamGiac({ kieu: 'la', dang: '{}' }), /kiểu hình lạ/);
});

const cot = ds => ({ n: ds.length, ...Object.fromEntries(['x', 'y', 'co', 'nang'].map(k => [k, Float64Array.from(ds, d => d[k])])) });
const rai = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const kiem = ({ nut, gan }, ds) => {
  assert.equal(gan.length, ds.length);
  const so = nut.map(() => 0);
  ds.forEach((d, i) => { const n = nut[gan[i]]; so[gan[i]]++; assert.ok(d.x >= n.x - 1e-6 && d.x <= n.x + n.c + 1e-6 && d.y >= n.y - 1e-6 && d.y <= n.y + n.c + 1e-6, `${i} ngoài ô`); assert.ok(d.co <= n.co); });
  nut.forEach((n, i) => { assert.equal(n.so, so[i]); assert.ok(i === 0 ? n.cha === -1 : n.cha >= 0 && n.cha < i); });
};
const TS = { canhM: 1400, tranKB: 512, tranSo: 200 };

test('chia: một tệp; lưới gộp ô nhẹ theo trần cạnh và trần byte; một ô thì không có gốc rỗng', () => {
  const ds = rai(400, i => ({ x: (i % 20) * 150, y: Math.floor(i / 20) * 150, co: 10, nang: 1000 })), c = cot(ds);
  kiem(chia('mot-tep', c), ds);
  assert.equal(chia('mot-tep', c).nut.length, 1);
  const a = chia('luoi', c, TS), b = chia('luoi', c, { ...TS, tranKB: 0.5 });
  kiem(a, ds); kiem(b, ds);
  assert.ok(a.nut.length < 20 && a.nut.slice(1).every(n => n.c <= 1400 && n.cha === 0) && a.nut[0].so === 0);
  assert.ok(b.nut.length > a.nut.length && b.nut.filter(n => n.so).every(n => n.c === 350), 'nặng thì không gộp');
  assert.ok(b.nut.some(n => !n.so && n.cha > 0), 'nhiều ô thì có nút trung gian');
  const it = rai(3, i => ({ x: i, y: i, co: 1, nang: 10 }));
  kiem(chia('luoi', cot(it), TS), it);
  assert.equal(chia('luoi', cot(it), TS).nut.length, 1);
  assert.equal(chia('luoi', cot([]), TS).nut.length, 0);
  assert.throws(() => chia('la', c, TS), /không có cách chia ô/);
});

test('chia: vật to trước — trần số lượng, vật ở ô con không bao giờ to hơn vật ở ô cha', () => {
  const ds = rai(5000, i => ({ x: (i * 7919) % 6000, y: (i * 104729) % 6000, co: 5 + (i * 31) % 97, nang: 100 })), r = chia('to-truoc', cot(ds), TS);
  kiem(r, ds);
  assert.ok(r.nut.every(n => n.so <= 200));
  const nho = r.nut.map(() => Infinity);
  ds.forEach((d, i) => { nho[r.gan[i]] = Math.min(nho[r.gan[i]], d.co); });
  r.nut.forEach(n => { if (n.cha >= 0) assert.ok(n.co <= nho[n.cha]); });
  const mot = rai(50, () => ({ x: 1, y: 1, co: 1, nang: 1 }));
  kiem(chia('to-truoc', cot(mot), { tranSo: 10 }), mot); // trùng một chỗ không lặp vô hạn
});

test('chia: đối tượng vừa sửa giữ ô cũ; dời thì sang ô đang phủ nó, chưa có ô thì thêm đúng một ô', () => {
  const ds = rai(400, i => ({ x: (i % 20) * 150, y: Math.floor(i / 20) * 150, co: 10, nang: 1000 })), { nut, gan } = chia('luoi', cot(ds), TS), n0 = nut.length;
  assert.equal(nutCho(nut, 'luoi', { x: ds[7].x + 1, y: ds[7].y, cu: gan[7] }, TS), gan[7]);
  assert.equal(nutCho(nut, 'luoi', { x: ds[399].x, y: ds[399].y, cu: gan[0] }, TS), gan[399]);
  assert.equal(nut.length, n0);
  const xa = nutCho(nut, 'luoi', { x: 9000, y: -500, cu: gan[0] }, TS); // ngoài hẳn khung cũ
  assert.ok(xa === n0 && nut[xa].cha === 0 && nut[xa].x <= 9000 && nut[xa].x + 350 > 9000 && nut[xa].y <= -500 && nut[xa].y + 350 > -500);
  assert.equal(nutCho(nut, 'luoi', { x: 9001, y: -501, cu: gan[0] }, TS), xa);
  const mot = [{ cha: -1, x: 0, y: 0, c: 350, co: 1, so: 3 }]; // lưới một ô: vật dời ra ngoài thành ô con
  assert.deepEqual([nutCho(mot, 'luoi', { x: 10, y: 10 }, TS), nutCho(mot, 'luoi', { x: 900, y: 10 }, TS), mot[1].cha], [0, 1, 0]);
  assert.equal(nutCho(mot, 'mot-tep', { x: 9e4, y: 0 }, TS), 0);
  const t = chia('to-truoc', cot(rai(300, i => ({ x: i, y: i, co: 5, nang: 1 }))), TS), m0 = t.nut.length;
  const j = nutCho(t.nut, 'to-truoc', { x: 299, y: 299 }, TS);
  assert.ok(j > 0 && t.nut[j].so < 200 && t.nut.length <= m0 + 1);
  assert.equal(nutCho([], 'luoi', { x: 5, y: 5 }, TS), 0);
});

test('hình: khối có lỗ và nhiều phần, thể tích và diện tích đúng; cao bằng đáy thì chỉ là một mặt', () => {
  const vuong = (x, y, c) => [[x, y], [x + c, y], [x + c, y + c], [x, y + c]];
  const theTich = t => { let s = 0; for (let i = 0; i < t.length; i += 9) { const [a, b, c] = [0, 3, 6].map(k => t.subarray(i + k, i + k + 3)); s += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return s; };
  const h = khoi(vuong(0, 0, 10), 5, 0, { lo: [vuong(2, 2, 3)], them: [{ vanh: vuong(20, 0, 4).reverse() }] });
  assert.ok(Math.abs(theTich(tamGiac(h)) - (100 - 9 + 16) * 5) < 1e-2, `${theTich(tamGiac(h))}`);
  const p = tamGiac(khoi(vuong(0, 0, 10), 0.15, 0.15));
  assert.deepEqual([p.length / 9, p[1]], [2, Math.fround(0.15)]);
  assert.deepEqual([doHinh(h).x0, doHinh(h).x1], [0, 24]);
});
