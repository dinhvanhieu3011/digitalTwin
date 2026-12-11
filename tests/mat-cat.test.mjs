// mat-cat.js: mặt phẳng cắt đứng, tuyến ống gần mặt cắt, trắc dọc (hàm thuần: không THREE, không DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matPhang, tuyenGan, tracDoc } from '../src/xem/mat-cat.js';

const gan = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

/** Chuỗi `n` cạnh thẳng từ (x0, y) hướng +x, mỗi cạnh dài `dai`; nút id tính từ `id0`, cạnh id từ `id0`. */
function chuoi({ x0 = 0, y = 0, n = 5, dai = 20, id0 = 0, dn = 200, z = 1, loaiNut = {} } = {}) {
  const nut = [], canh = [];
  for (let i = 0; i <= n; i++) nut.push({ id: id0 + i, loai: loaiNut[i] ?? 'noi', ma: null, maKhac: [], x: x0 + i * dai, y, z });
  for (let i = 0; i < n; i++) canh.push({ id: id0 + i, ma: `c${id0 + i}`, a: id0 + i, b: id0 + i + 1, dn, dai, zA: z, zB: z, trangThai: 'da-lam' });
  return { nut, canh };
}
const gop = (...ds) => ({ boMon: 'cap-nuoc', nut: ds.flatMap(d => d.nut), canh: ds.flatMap(d => d.canh) });

test('matPhang: hai điểm đông–tây → pháp tuyến bắc–nam, đứng (y = 0), đi qua cả hai điểm', () => {
  const p = matPhang([10, 5], [60, 5]);
  assert.ok(p);
  assert.ok(gan(p.normal[1], 0), 'đứng');
  assert.ok(gan(Math.hypot(...p.normal), 1), 'pháp tuyến đơn vị');
  assert.ok(gan(p.normal[0], 0) && gan(Math.abs(p.normal[2]), 1), 'bắc–nam');
  for (const [x, z] of [[10, 5], [60, 5]]) assert.ok(gan(p.normal[0] * x + p.normal[2] * z + p.constant, 0, 1e-9), 'qua điểm');
  // đường chéo
  const q = matPhang([0, 0], [30, 40]);
  for (const [x, z] of [[0, 0], [30, 40]]) assert.ok(gan(q.normal[0] * x + q.normal[2] * z + q.constant, 0, 1e-9));
  assert.ok(gan(q.normal[0] * 30 + q.normal[2] * 40, 0, 1e-9), 'pháp tuyến vuông góc ab');
});

test('matPhang: hai điểm trùng hoặc cách < 1 m → null', () => {
  assert.equal(matPhang([3, 4], [3, 4]), null);
  assert.equal(matPhang([3, 4], [3.5, 4]), null);
  assert.equal(matPhang([0, 0], [0.99, 0]), null);
  assert.ok(matPhang([0, 0], [1, 0]));
  assert.equal(matPhang([NaN, 0], [5, 0]), null);
});

test('tuyenGan: tuyến thẳng 5 cạnh song song cách 8 m → đủ 5 cạnh, đúng thứ tự', () => {
  const g = chuoi({ n: 5, dai: 20, y: 8 });
  g.canh.reverse(); // thứ tự lưu xáo
  const t = tuyenGan(g, [0, 0], [100, 0]);
  assert.ok(t);
  assert.deepEqual(t.canh, [0, 1, 2, 3, 4]);
  assert.ok(gan(t.dai, 100, 1e-9));
});

test('tuyenGan: tuyến cách 20 m → null', () => {
  assert.equal(tuyenGan(chuoi({ n: 5, dai: 20, y: 20 }), [0, 0], [100, 0]), null);
  // đổi bán kính thì lấy được
  assert.ok(tuyenGan(chuoi({ n: 5, dai: 20, y: 20 }), [0, 0], [100, 0], { banKinh: 25 }));
});

test('tuyenGan: tuyến vuông góc với mặt cắt bị loại (lệch > 30°)', () => {
  const doc = { nut: [{ id: 0, loai: 'noi', x: 50, y: -10, z: 1 }, { id: 1, loai: 'noi', x: 50, y: 10, z: 1 }], canh: [{ id: 0, ma: 'v', a: 0, b: 1, dn: 100, dai: 20, zA: 1, zB: 1 }] };
  assert.equal(tuyenGan(doc, [0, 0], [100, 0]), null);
  // lệch 20° thì còn
  const r = 20 * Math.PI / 180;
  const nghieng = { nut: [{ id: 0, x: 30, y: -3, z: 1 }, { id: 1, x: 30 + 20 * Math.cos(r), y: -3 + 20 * Math.sin(r), z: 1 }], canh: [{ id: 0, ma: 'n', a: 0, b: 1, dn: 100, dai: 20, zA: 1, zB: 1 }] };
  assert.deepEqual(tuyenGan(nghieng, [0, 0], [100, 0])?.canh, [0]);
  // lệch 40° thì loại
  const r2 = 40 * Math.PI / 180;
  const lech = { nut: nghieng.nut.map((n, i) => (i ? { ...n, x: 30 + 20 * Math.cos(r2), y: -3 + 20 * Math.sin(r2) } : n)), canh: nghieng.canh };
  assert.equal(tuyenGan(lech, [0, 0], [100, 0]), null);
});

test('tuyenGan: hai đoạn rời nhau → chọn đoạn dài hơn', () => {
  const ngan = chuoi({ n: 2, dai: 20, y: 5, id0: 0 });              // 40 m, x 0…40
  const dai = chuoi({ n: 3, dai: 20, y: -5, x0: 60, id0: 10 });     // 60 m, x 60…120
  const t = tuyenGan(gop(ngan, dai), [0, 0], [120, 0]);
  assert.deepEqual(t.canh, [10, 11, 12]);
  assert.ok(gan(t.dai, 60));
});

test('tuyenGan: cạnh lưu ngược chiều (b→a) vẫn được kể một lần; vẫn được xếp theo ab', () => {
  const g = chuoi({ n: 3, dai: 20, y: 3 });
  const c = g.canh[1];
  [c.a, c.b] = [c.b, c.a]; // lưu ngược
  const t = tuyenGan(g, [0, 0], [60, 0]);
  assert.deepEqual(t.canh, [0, 1, 2]);
});

test('tuyenGan: đồ thị rỗng, đồ thị có chu trình, đồ thị 300 thành phần rời → không ném, xong trong 200 ms', () => {
  assert.equal(tuyenGan({ nut: [], canh: [] }, [0, 0], [50, 0]), null);
  assert.equal(tuyenGan({}, [0, 0], [50, 0]), null);
  assert.equal(tuyenGan(null, [0, 0], [50, 0]), null);
  assert.equal(tuyenGan(chuoi({ n: 3 }), [0, 0], [0, 0]), null, 'ab suy biến');
  // chu trình: hình chữ nhật 40 × 10 quanh trục x
  const nut = [[0, -5], [40, -5], [40, 5], [0, 5]].map(([x, y], i) => ({ id: i, loai: 'noi', x, y, z: 1 }));
  const canh = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b], i) => ({ id: i, ma: `v${i}`, a, b, dn: 100, dai: i % 2 ? 10 : 40, zA: 1, zB: 1 }));
  const vong = tuyenGan({ nut, canh }, [0, 0], [40, 0]);
  assert.equal(vong.canh.length, 1, 'hai cạnh dọc không chung nút khi cạnh ngang bị loại → hai nhóm, giữ một');
  assert.ok(gan(vong.dai, 40));
  // 300 thành phần rời, mỗi thành phần có chu trình nhỏ, cùng nằm gần ab
  const ds = [];
  for (let k = 0; k < 300; k++) {
    const x0 = k * 3, id0 = k * 4;
    const n = [[0, 1], [2, 1], [2, 3], [0, 3]].map(([dx, dy], i) => ({ id: id0 + i, loai: 'noi', x: x0 + dx, y: dy, z: 1 }));
    const c = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b], i) => ({ id: id0 + i, ma: `k${k}-${i}`, a: id0 + a, b: id0 + b, dn: 100, dai: 2, zA: 1, zB: 1 }));
    ds.push({ nut: n, canh: c });
  }
  const lon = gop(...ds);
  const t0 = performance.now();
  const t = tuyenGan(lon, [0, 0], [900, 0]);
  const ms = performance.now() - t0;
  assert.ok(t && t.canh.length === 1 && gan(t.dai, 2), 'các cạnh ngang của mỗi ô không chung nút → nhóm một cạnh');
  assert.ok(ms < 200, `mất ${ms.toFixed(1)} ms`);
});

test('tuyenGan: cạnh có nút thiếu hoặc độ dài 0 bị bỏ, không ném', () => {
  const g = chuoi({ n: 2, dai: 20, y: 1 });
  g.canh.push({ id: 9, ma: 'x', a: 0, b: 999, dn: 100, dai: 5, zA: 1, zB: 1 });
  g.nut.push({ id: 50, x: 10, y: 1, z: 1 }, { id: 51, x: 10, y: 1, z: 1 });
  g.canh.push({ id: 10, ma: 'y', a: 50, b: 51, dn: 100, dai: 0, zA: 1, zB: 1 });
  assert.deepEqual(tuyenGan(g, [0, 0], [40, 0]).canh, [0, 1]);
});

test('tracDoc: lý trình tăng dần từ 0; zDinh − zDay = dn/1000; dn null → zDinh = zDay + 0,3', () => {
  const g = chuoi({ n: 3, dai: 20, y: 2, z: 1.5 });
  g.canh[0].dn = 400; g.canh[0].zA = 1.5; g.canh[0].zB = 1.3;
  g.canh[1].dn = null; g.canh[1].zA = 1.3; g.canh[1].zB = 1.1;
  g.canh[2].dn = 225; g.canh[2].zA = 1.1; g.canh[2].zB = 0.9;
  const t = tuyenGan(g, [0, 0], [60, 0]);
  const r = tracDoc(g, t, 2.1);
  assert.equal(r.matDat, 2.1);
  assert.equal(r.diem.length, 6);
  assert.deepEqual(r.diem.map(d => d.s), [0, 20, 20, 40, 40, 60]);
  for (let i = 1; i < r.diem.length; i++) assert.ok(r.diem[i].s >= r.diem[i - 1].s);
  assert.ok(gan(r.diem[0].zDay, 1.5 - 0.2) && gan(r.diem[0].zDinh, 1.5 + 0.2), 'trục ± dn/2000');
  assert.ok(gan(r.diem[1].zDay, 1.3 - 0.2));
  for (const d of r.diem.filter(d => d.dn != null)) assert.ok(gan(d.zDinh - d.zDay, d.dn / 1000, 1e-9));
  assert.equal(r.diem[2].dn, null);
  assert.ok(gan(r.diem[2].zDinh - r.diem[2].zDay, 0.3, 1e-9));
  assert.ok(gan(r.diem[2].zDay, 1.3 - 0.15) && gan(r.diem[3].zDay, 1.1 - 0.15), 'dn null: đáy = trục − 0,15');
  assert.ok(gan(r.diem[5].zDay, 0.9 - 0.1125));
});

test('tracDoc: cạnh lưu ngược chiều vẫn cho lý trình tăng và đúng cao độ ở từng đầu', () => {
  const g = chuoi({ n: 2, dai: 30, y: 0 });
  g.canh[0].zA = 2; g.canh[0].zB = 1.8;
  g.canh[1].zA = 1.8; g.canh[1].zB = 1.6;
  const c = g.canh[1];
  [c.a, c.b] = [c.b, c.a]; [c.zA, c.zB] = [c.zB, c.zA]; // cùng cạnh vật lý, lưu b→a
  const t = tuyenGan(g, [0, 0], [60, 0]);
  const r = tracDoc(g, t, 2.1);
  assert.deepEqual(r.diem.map(d => d.s), [0, 30, 30, 60]);
  assert.ok(gan(r.diem[2].zDay + 0.1, 1.8) && gan(r.diem[3].zDay + 0.1, 1.6), 'trục: 1,8 → 1,6 theo chiều ab (dn 200)');
});

test('tracDoc: hố ga và van trên tuyến xuất hiện trong nut với đúng lý trình', () => {
  const g = chuoi({ n: 4, dai: 25, y: 1, loaiNut: { 0: 'cuoi', 1: 'van', 2: 'noi', 3: 'ho-ga', 4: 'cuoi' } });
  g.nut[1].ma = 'VAN1'; g.nut[3].ma = 'HG1'; g.nut[3].z = 0.7;
  const t = tuyenGan(g, [0, 0], [100, 0]);
  const r = tracDoc(g, t, 2.1);
  assert.deepEqual(r.nut, [
    { s: 25, loai: 'van', ma: 'VAN1', z: 1 },
    { s: 75, loai: 'ho-ga', ma: 'HG1', z: 0.7 },
  ]);
});

test('tracDoc: tuyến rỗng hoặc null → diem, nut rỗng; không ném', () => {
  assert.deepEqual(tracDoc({ nut: [], canh: [] }, null, 2.1), { diem: [], nut: [], matDat: 2.1 });
  assert.deepEqual(tracDoc({ nut: [], canh: [] }, { canh: [], dai: 0 }, 2.1).diem, []);
});
