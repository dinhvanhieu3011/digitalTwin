// mat-cat.js: mặt phẳng cắt đứng, tuyến ống gần mặt cắt, trắc dọc (hàm thuần: không THREE, không DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matPhang, tuyenGan, tracDoc, viecBamMatCat } from '../src/xem/mat-cat.js';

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

// ---------------------------------------------------------------------------------------------------------------------
// Một tuyến duy nhất (không phải cả nhóm liên thông) + chu trình thật
// ---------------------------------------------------------------------------------------------------------------------
/** Đồ thị từ danh sách nút [x, y] và cạnh [a, b] (chỉ số nút); dài = khoảng cách thật; `ngoai` ghi đè thuộc tính cạnh. */
function doThi(toaDo, cacCanh, { dn = 200, z = 1 } = {}) {
  const nut = toaDo.map(([x, y], i) => ({ id: i, loai: 'noi', ma: null, maKhac: [], x, y, z }));
  const canh = cacCanh.map(([a, b], i) => ({
    id: i, ma: `c${i}`, a, b, dn, dai: Math.hypot(toaDo[b][0] - toaDo[a][0], toaDo[b][1] - toaDo[a][1]), zA: z, zB: z, trangThai: 'da-lam',
  }));
  return { boMon: 'cap-nuoc', nut, canh };
}
/** Bất biến của trắc dọc: một tuyến đơn trên ab (a, b = [x, yBắc]). */
function kiemTraMotTuyen(g, t, a, b, ten) {
  const nut = new Map(g.nut.map(n => [n.id, n]));
  const canh = new Map(g.canh.map(c => [c.id, c]));
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const chieu = n => ((n.x - a[0]) * (b[0] - a[0]) + (n.y - a[1]) * (b[1] - a[1])) / L;
  const kt = t.canh.map(id => { const c = canh.get(id); const p = chieu(nut.get(c.a)), q = chieu(nut.get(c.b)); return { c, t0: Math.min(p, q), t1: Math.max(p, q) }; });
  for (let i = 1; i < kt.length; i++) assert.ok(kt[i - 1].t1 - kt[i].t0 <= 1 + 1e-9, `${ten}: hai cạnh liên tiếp chồng hình chiếu quá 1 m`);
  for (let i = 0; i < kt.length; i++) for (let j = i + 1; j < kt.length; j++) {
    assert.ok(Math.min(kt[i].t1, kt[j].t1) - Math.max(kt[i].t0, kt[j].t0) <= 1 + 1e-9, `${ten}: cạnh ${kt[i].c.id} và ${kt[j].c.id} chồng hình chiếu`);
  }
  const r = tracDoc(g, t, 2.1);
  for (let i = 1; i < r.diem.length; i++) assert.ok(r.diem[i].s >= r.diem[i - 1].s - 1e-9, `${ten}: s không giảm (diem)`);
  for (let i = 1; i < r.nut.length; i++) assert.ok(r.nut[i].s >= r.nut[i - 1].s - 1e-9, `${ten}: s không giảm (nut)`);
  const tong = kt.reduce((s, k) => s + k.c.dai, 0);
  // tuyến liên tục (mỗi cạnh nối vào cạnh trước ở một nút chung): s cuối = tổng dài các cạnh giữ, không có khoảng hở
  assert.ok(gan(r.diem[r.diem.length - 1].s, tong, 1e-6), `${ten}: s cuối ${r.diem[r.diem.length - 1].s} ≠ tổng dài ${tong}`);
  assert.ok(gan(t.dai, tong, 1e-6), `${ten}: dai = tổng dài cạnh giữ`);
  const nhip = Math.max(...kt.map(k => k.t1)) - Math.min(...kt.map(k => k.t0));
  assert.ok(r.diem[r.diem.length - 1].s <= 1.2 * nhip + 1e-6, `${ten}: s cuối ${r.diem[r.diem.length - 1].s} > 1,2 × nhịp ${nhip}`);
  return r;
}

test('tuyenGan: hình thoi mỏng (chu trình thật giữa các ứng viên) → không treo, chỉ giữ MỘT bên', () => {
  // (0,0) → (20,2) → (40,0) → (20,−2) → (0,0); mọi cạnh lệch ~5,7° so với ab; cạnh 2, 3 lưu ngược chiều đi
  const g = doThi([[0, 0], [20, 2], [40, 0], [20, -2]], [[0, 1], [1, 2], [3, 2], [0, 3]]);
  const t0 = performance.now();
  const t = tuyenGan(g, [0, 0], [40, 0]);
  assert.ok(performance.now() - t0 < 200);
  assert.equal(t.canh.length, 2);
  const bo = [...t.canh].sort().join();
  assert.ok(bo === '0,1' || bo === '2,3', `chỉ một bên (${t.canh})`);
  assert.ok(gan(t.dai, 2 * Math.hypot(20, 2), 1e-9));
  kiemTraMotTuyen(g, t, [0, 0], [40, 0], 'hình thoi');
  assert.deepEqual(tuyenGan(g, [0, 0], [40, 0]), t, 'xác định: gọi lại cho đúng kết quả cũ');
});

test('tuyenGan: vòng kín nhiều nút gần song song → một nửa vòng, không lặp vô hạn', () => {
  // vòng 12 nút, hai nửa (trên / dưới) nối chung hai đầu
  const tren = [[0, 0], [10, 1], [20, 1.5], [30, 1], [40, 0]], duoi = [[10, -1], [20, -1.5], [30, -1]];
  const g = doThi([...tren, ...duoi], [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 4]]);
  const t = tuyenGan(g, [0, 0], [40, 0]);
  assert.equal(t.canh.length, 4);
  assert.ok([...t.canh].every(id => id < 4) || [...t.canh].every(id => id >= 4), 'cùng một nửa vòng');
  kiemTraMotTuyen(g, t, [0, 0], [40, 0], 'vòng kín');
});

test('tuyenGan: thang hai tuyến song song cách 0,5 m chung nút đầu cuối → chỉ giữ một tuyến, s cuối ≈ chiều dài tuyến', () => {
  const x = [0, 25, 50, 75, 100];
  const toaDo = [[0, 0], ...[1, 2, 3].map(i => [x[i], 0.25]), [100, 0], ...[1, 2, 3].map(i => [x[i], -0.25])];
  // nút 0 = đầu, 1..3 = tuyến trên, 4 = cuối, 5..7 = tuyến dưới
  const g = doThi(toaDo, [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 4]]);
  const t = tuyenGan(g, [0, 0], [100, 0]);
  assert.equal(t.canh.length, 4, 'một tuyến 4 cạnh');
  const r = kiemTraMotTuyen(g, t, [0, 0], [100, 0], 'thang');
  assert.ok(Math.abs(r.diem[r.diem.length - 1].s - 100) < 0.1, `s cuối ${r.diem[r.diem.length - 1].s}`);
  assert.equal(r.diem.length, 8);
});

test('tuyenGan: tuyến có nhánh rẽ 20° → bỏ nhánh', () => {
  const r20 = 20 * Math.PI / 180;
  const toaDo = [[0, 0], [25, 0], [50, 0], [75, 0], [100, 0], [50 + 20 * Math.cos(r20), 20 * Math.sin(r20)]];
  const g = doThi(toaDo, [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]]);
  const t = tuyenGan(g, [0, 0], [100, 0]);
  assert.deepEqual(t.canh, [0, 1, 2, 3], 'nhánh (id 4) bị bỏ');
  kiemTraMotTuyen(g, t, [0, 0], [100, 0], 'nhánh');
  // nhánh dài hơn phần còn lại phía sau: tuyến đi theo nhánh vẫn là MỘT đường liền (không cộng cả hai)
  const g2 = doThi([[0, 0], [50, 0], [60, 0], [50 + 40 * Math.cos(r20), 40 * Math.sin(r20)]], [[0, 1], [1, 2], [1, 3]]);
  const t2 = tuyenGan(g2, [0, 0], [100, 0]);
  assert.equal(t2.canh.length, 2);
  assert.deepEqual([...t2.canh], [0, 2], 'đường dài nhất: đầu + nhánh');
  kiemTraMotTuyen(g2, t2, [0, 0], [100, 0], 'nhánh dài');
});

test('tuyenGan: cạnh lưu ngược chiều ở giữa tuyến → s vẫn không giảm, cao độ đúng theo chiều ab', () => {
  const g = doThi([[0, 0], [30, 0], [60, 0], [90, 0]], [[0, 1], [2, 1], [2, 3]]); // cạnh giữa lưu 2 → 1
  g.canh[0].zA = 2.0; g.canh[0].zB = 1.9;
  g.canh[1].zA = 1.8; g.canh[1].zB = 1.9;  // lưu ngược: zA ở nút 2 (x = 60), zB ở nút 1 (x = 30)
  g.canh[2].zA = 1.8; g.canh[2].zB = 1.7;
  const t = tuyenGan(g, [0, 0], [90, 0]);
  assert.deepEqual(t.canh, [0, 1, 2]);
  const r = kiemTraMotTuyen(g, t, [0, 0], [90, 0], 'ngược giữa');
  const truc = r.diem.map(d => +(d.zDay + 0.1).toFixed(6));
  assert.deepEqual(truc, [2.0, 1.9, 1.9, 1.8, 1.8, 1.7]);
});

test('tracDoc: nút thiết bị trên tuyến một đường có s không giảm', () => {
  const g = doThi([[0, 0], [30, 0], [60, 0], [90, 0]], [[0, 1], [1, 2], [2, 3]]);
  g.nut[1].loai = 'van'; g.nut[1].ma = 'V'; g.nut[2].loai = 'ho-ga'; g.nut[2].ma = 'H';
  const t = tuyenGan(g, [0, 0], [90, 0]);
  assert.deepEqual(tracDoc(g, t, 2.1).nut.map(n => [n.s, n.ma]), [[30, 'V'], [60, 'H']]);
});

// ---------------------------------------------------------------------------------------------------------------------
// taoMatCat (phần có trạng thái) với stage / cầu nối giả và bộ nạp đồ thị tiêm vào
// ---------------------------------------------------------------------------------------------------------------------
import * as THREE from 'three';
import { taoMatCat, locTheoQuyHoach } from '../src/xem/mat-cat.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const doiDen = async (dk, lan = 50) => { for (let i = 0; i < lan && !dk(); i++) await tick(); };
function moi({ layMang, lopNgam = { 'cap-nuoc': true }, mang = ['cap-nuoc'], quyHoach = false } = {}) {
  const camera = new THREE.PerspectiveCamera(); camera.position.set(50, 30, 80); camera.updateMatrixWorld();
  const stage = { renderer: { clippingPlanes: [] }, scene: new THREE.Scene(), camera };
  let tt = { lopNgam, quyHoach, haTang: { mang }, matCat: null };
  const lichSu = [];
  const cauNoi = { get: () => tt, set(p) { tt = { ...tt, ...p }; if ('matCat' in p) lichSu.push(p.matCat); } };
  const mc = taoMatCat({ stage, cauNoi, layMang, caoDoGoc: 2.1 });
  return { stage, cauNoi, mc, lichSu, trangThai: () => tt, datTrangThai: p => { tt = { ...tt, ...p }; } };
}
// chuỗi 4 cạnh dọc trục x tại y = 0 (đồ thị: x Đông, y Bắc), điểm cảnh [x, zCảnh] có zCảnh = −yBắc = 0
const mangThang = () => doThi([[0, 0], [25, 0], [50, 0], [75, 0], [100, 0]], [[0, 1], [1, 2], [2, 3], [3, 4]]);

test('taoMatCat: nạp đồ thị lỗi một lần rồi gọi lại → nạp lại và thành công (không nhớ lỗi)', async () => {
  let lan = 0;
  const layMang = async () => { lan++; if (lan === 1) throw new Error('mất mạng'); return mangThang(); };
  const { mc, trangThai } = moi({ layMang });
  mc.bam([0, 0]); mc.bam([100, 0]);
  await doiDen(() => trangThai().matCat?.dangTinh === false);
  assert.equal(lan, 1);
  assert.equal(trangThai().matCat.thongBao, 'Không có tuyến ống gần mặt cắt', 'lỗi nạp = không có đồ thị');
  assert.equal(trangThai().matCat.tracDoc, null);
  mc.bam([0, 0]); mc.bam([100, 0]); // bấm lại: bắt đầu lại và nạp lần hai
  await doiDen(() => trangThai().matCat?.tracDoc);
  assert.equal(lan, 2, 'nạp lại sau lỗi');
  assert.equal(trangThai().matCat.boMon, 'cap-nuoc');
  assert.equal(trangThai().matCat.tracDoc.diem.length, 8);
});

test('taoMatCat: hai lần kích hoạt nhanh → chỉ một lần nạp (cache promise); đồ thị sai dạng coi như lỗi', async () => {
  let lan = 0, xong;
  const layMang = () => { lan++; return new Promise(r => { xong = () => r(mangThang()); }); };
  const { mc, trangThai } = moi({ layMang });
  mc.bam([0, 0]); mc.bam([100, 0]);
  await tick();
  mc.bam([0, 0]); mc.bam([100, 0]); // lần kích hoạt thứ hai khi lần đầu chưa về
  await tick();
  assert.equal(lan, 1, 'một lần nạp');
  xong();
  await doiDen(() => trangThai().matCat?.tracDoc);
  assert.equal(lan, 1);
  assert.ok(trangThai().matCat.tracDoc);
  // sai dạng
  const hong = moi({ layMang: async () => ({ canh: 5 }) });
  hong.mc.bam([0, 0]); hong.mc.bam([100, 0]);
  await doiDen(() => hong.trangThai().matCat?.dangTinh === false);
  assert.equal(hong.trangThai().matCat.thongBao, 'Không có tuyến ống gần mặt cắt');
});

test('taoMatCat: bam(a), bam(b), xoa() trước khi đồ thị về → matCat vẫn null, clippingPlanes vẫn rỗng', async () => {
  let xong;
  const layMang = () => new Promise(r => { xong = () => r(mangThang()); });
  const { mc, stage, trangThai } = moi({ layMang });
  mc.bam([0, 0]); mc.bam([100, 0]);
  assert.equal(stage.renderer.clippingPlanes.length, 1);
  assert.equal(trangThai().matCat.dangTinh, true, 'đang tính');
  await tick(); // bộ nạp đã được gọi, đang chờ
  mc.xoa();
  xong();
  await tick(); await tick();
  assert.equal(trangThai().matCat, null);
  assert.equal(stage.renderer.clippingPlanes.length, 0);
  assert.equal(stage.scene.getObjectByName('_mat-cat'), undefined, 'vạch đã xoá');
  assert.equal(mc.dangCat, false);
});

test('taoMatCat: lần bấm thứ ba bắt đầu lại với a mới, bỏ b, bỏ mặt phẳng cắt', async () => {
  const { mc, stage, trangThai } = moi({ layMang: async () => mangThang() });
  mc.bam([0, 0]);
  assert.deepEqual(trangThai().matCat, { a: [0, 0], b: null, boMon: null, tracDoc: null, thongBao: null, dangTinh: false });
  assert.equal(stage.renderer.clippingPlanes.length, 0);
  mc.bam([100, 0]);
  await doiDen(() => trangThai().matCat?.tracDoc);
  assert.equal(stage.renderer.clippingPlanes.length, 1);
  mc.bam([10, 20]); // lần ba
  assert.deepEqual(trangThai().matCat, { a: [10, 20], b: null, boMon: null, tracDoc: null, thongBao: null, dangTinh: false });
  assert.equal(stage.renderer.clippingPlanes.length, 0);
  assert.ok(stage.scene.getObjectByName('_mat-cat'), 'vạch dựng ở a');
});

test('taoMatCat: hai thông báo; a giữ khi quá gần; mặt phẳng cắt vẫn áp khi không có tuyến', async () => {
  const { mc, stage, trangThai } = moi({ layMang: async () => mangThang() });
  mc.bam([0, 0]); mc.bam([0.5, 0]);
  assert.equal(trangThai().matCat.thongBao, 'Hai điểm quá gần nhau');
  assert.deepEqual([trangThai().matCat.a, trangThai().matCat.b], [[0, 0], null]);
  assert.equal(stage.renderer.clippingPlanes.length, 0);
  mc.xoa();
  mc.bam([0, 500]); mc.bam([100, 500]); // xa mạng 500 m
  await doiDen(() => trangThai().matCat?.dangTinh === false);
  const m = trangThai().matCat;
  assert.equal(m.thongBao, 'Không có tuyến ống gần mặt cắt');
  assert.equal(m.tracDoc, null); assert.equal(m.boMon, null);
  assert.equal(stage.renderer.clippingPlanes.length, 1);
});

test('taoMatCat: phía chứa camera lúc đặt điểm 2 là phía bị cắt; vạch không bị cắt', async () => {
  const { mc, stage } = moi({ layMang: async () => mangThang() });
  mc.bam([0, 0]); mc.bam([100, 0]);
  const p = stage.renderer.clippingPlanes[0];
  assert.ok(p.distanceToPoint(stage.camera.position) < 0, 'camera ở phía âm (bị bỏ)');
  assert.ok(mc.biCat(new THREE.Vector3(50, 0, 40)), 'điểm cùng phía camera bị cắt');
  assert.ok(!mc.biCat(new THREE.Vector3(50, 0, -40)), 'điểm phía kia còn');
  const v = stage.scene.getObjectByName('_mat-cat'); v.geometry.computeBoundingBox();
  const pos = v.geometry.getAttribute('position');
  let dongDo = 0; for (let i = 0; i < pos.count; i++) if (p.distanceToPoint(new THREE.Vector3().fromBufferAttribute(pos, i)) < 0) dongDo++;
  assert.equal(dongDo, 0, 'mọi đỉnh của vạch nằm phía được giữ');
});

test('taoMatCat: dongBo — bật / tắt bộ môn tính lại; Quy hoạch lọc cạnh; rời Mặt cắt dọn hết', async () => {
  const g2 = doThi([[0, 3], [100, 3]], [[0, 1]]); // tuyến thứ hai (dài 100) song song cách 3 m, trạng thái chưa làm
  g2.canh[0].trangThai = 'chua-lam';
  const kho = { 'cap-nuoc': mangThang(), 'thoat-mua': g2 };
  const { mc, stage, trangThai, datTrangThai } = moi({
    layMang: async ma => kho[ma], lopNgam: { 'cap-nuoc': true, 'thoat-mua': true }, mang: ['cap-nuoc', 'thoat-mua'],
  });
  mc.bam([0, 0]); mc.bam([100, 0]);
  await doiDen(() => trangThai().matCat?.tracDoc);
  assert.equal(trangThai().matCat.boMon, 'cap-nuoc', 'quy hoạch tắt: chỉ cạnh da-lam');
  datTrangThai({ quyHoach: true });
  mc.dongBo('mat-cat', trangThai());
  assert.equal(trangThai().matCat.dangTinh, true);
  await doiDen(() => trangThai().matCat?.dangTinh === false);
  assert.equal(trangThai().matCat.boMon, 'thoat-mua', 'quy hoạch bật: hai tuyến cùng dài 100 m, hoà → bộ môn đứng trước trong BO_MON');
  datTrangThai({ lopNgam: { 'cap-nuoc': false, 'thoat-mua': true } });
  mc.dongBo('mat-cat', trangThai());
  await doiDen(() => trangThai().matCat?.dangTinh === false);
  assert.equal(trangThai().matCat.boMon, 'thoat-mua');
  datTrangThai({ lopNgam: { 'cap-nuoc': false, 'thoat-mua': false } });
  mc.dongBo('mat-cat', trangThai());
  await doiDen(() => trangThai().matCat?.dangTinh === false);
  assert.equal(trangThai().matCat.thongBao, 'Không có tuyến ống gần mặt cắt');
  assert.equal(stage.renderer.clippingPlanes.length, 1, 'cắt vẫn áp');
  mc.dongBo('3d', trangThai());
  assert.equal(trangThai().matCat, null);
  assert.equal(stage.renderer.clippingPlanes.length, 0);
  assert.equal(stage.scene.getObjectByName('_mat-cat'), undefined);
});

test('locTheoQuyHoach: tắt → chỉ cạnh da-lam (trangThai null cũng bỏ); bật → giữ nguyên đối tượng', () => {
  const g = doThi([[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 1], [1, 2], [2, 3]]);
  g.canh[0].trangThai = 'da-lam'; g.canh[1].trangThai = 'dang-lam'; g.canh[2].trangThai = null;
  assert.deepEqual(locTheoQuyHoach(g, false).canh.map(c => c.id), [0]);
  assert.equal(locTheoQuyHoach(g, true), g);
  assert.equal(locTheoQuyHoach(g, false).nut, g.nut, 'nút dùng chung');
  assert.equal(locTheoQuyHoach(null, false), null);
});

test('tracDoc: nút có zMat → mỗi điểm có zMat của nút đầu / cuối cạnh theo chiều lý trình; matDat vẫn là caoDoGoc', () => {
  const g = chuoi({ n: 3, dai: 20, y: 0, z: 1 });
  [2.2, 2.6, 3.4, 4.0].forEach((z, i) => { g.nut[i].zMat = z; });
  const c = g.canh[1];
  [c.a, c.b] = [c.b, c.a]; [c.zA, c.zB] = [c.zB, c.zA]; // lưu ngược: zMat vẫn theo chiều ab
  const r = tracDoc(g, tuyenGan(g, [0, 0], [60, 0]), 2.1);
  assert.equal(r.matDat, 2.1);
  assert.deepEqual(r.diem.map(d => d.zMat), [2.2, 2.6, 2.6, 3.4, 3.4, 4.0]);
});

test('tracDoc: đồ thị cũ không có zMat (hoặc một đầu thiếu) → điểm không có zMat, dùng matDat', () => {
  const g = chuoi({ n: 2, dai: 20, y: 0 });
  const r = tracDoc(g, tuyenGan(g, [0, 0], [40, 0]), 2.1);
  assert.ok(r.diem.every(d => !('zMat' in d)), JSON.stringify(r.diem));
  assert.equal(r.matDat, 2.1);
  g.nut[0].zMat = 2.5; g.nut[1].zMat = 'x'; g.nut[2].zMat = 2.7;
  const r2 = tracDoc(g, tuyenGan(g, [0, 0], [40, 0]), 2.1);
  assert.deepEqual(r2.diem.map(d => d.zMat ?? null), [2.5, null, null, 2.7]);
});

test('viecBamMatCat: ngầm / thiết bị → chọn; nhà → bỏ qua; sân, cỏ, đường nội bộ của lô có mô hình xưởng, mặt lô, mặt đất → đặt điểm', () => {
  assert.equal(viecBamMatCat({ cls: null, laNha: false, ngam: true }), 'chon');
  assert.equal(viecBamMatCat({ cls: 'cong_trinh', laNha: true, ngam: true }), 'chon'); // ống ngầm thấy qua mặt đất: lớp ngầm xét trước
  assert.equal(viecBamMatCat({ cls: 'ha_tang', laNha: false, ngam: false }), 'chon');
  assert.equal(viecBamMatCat({ cls: 'cong_trinh', laNha: true, ngam: false }), 'bo-qua');
  assert.equal(viecBamMatCat({ cls: 'nha', laNha: true, ngam: false }), 'bo-qua');
  assert.equal(viecBamMatCat({ cls: 'cong_trinh', laNha: false, ngam: false }), 'diem'); // mesh mặt lô (khop_lo_*) của mô hình xưởng
  assert.equal(viecBamMatCat({ cls: 'lo', laNha: false, ngam: false }), 'diem');
  assert.equal(viecBamMatCat({ cls: null, laNha: false, ngam: false }), 'diem');
  assert.equal(viecBamMatCat({}), 'diem');
});
