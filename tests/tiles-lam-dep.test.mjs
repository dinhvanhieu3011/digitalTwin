// lam-dep.mjs (task 10): biến thể màu mái theo băm mã chỗ đặt; lọc cây ước tính gần cây IFC / trong vùng cấm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAI_GOC, MAU_MAI, bienTheMai, tenMaiBienThe, locCayUocTinh, BAN_KINH_CAY_IFC } from '../server/tiles/lam-dep.mjs';

test('biến thể mái: 4–5 màu, tên ổn định; biến thể 0 giữ tên gốc roof_white (trang chỉnh màu theo bảng)', () => {
  assert.equal(MAI_GOC, 'roof_white');
  assert.ok(MAU_MAI.length >= 4 && MAU_MAI.length <= 5, `${MAU_MAI.length} màu`);
  assert.equal(tenMaiBienThe(0), 'roof_white');
  const ten = MAU_MAI.map((_, k) => tenMaiBienThe(k));
  assert.equal(new Set(ten).size, MAU_MAI.length, 'mỗi biến thể một tên');
  for (const t of ten.slice(1)) assert.match(t, /^roof_white_m\d$/);
  for (const c of MAU_MAI) { assert.equal(c.length, 3); for (const v of c) assert.ok(v >= 0 && v <= 1, 'màu tuyến tính trong [0, 1]'); }
});

test('bienTheMai: cùng mã → cùng biến thể; trong [0, n); 200 mã phủ mọi biến thể, không biến thể nào quá 40 %', () => {
  assert.equal(bienTheMai('ct-233d198c'), bienTheMai('ct-233d198c'));
  const dem = new Array(MAU_MAI.length).fill(0);
  for (let i = 0; i < 200; i++) {
    const k = bienTheMai('ct-' + (i * 7919).toString(16));
    assert.ok(Number.isInteger(k) && k >= 0 && k < MAU_MAI.length);
    dem[k]++;
  }
  assert.ok(dem.every(n => n > 0), `phủ mọi biến thể ${dem}`);
  assert.ok(Math.max(...dem) <= 80, `phân bố ${dem}`);
});

test('locCayUocTinh: bỏ cây trong bán kính 6 m quanh cây IFC (5,9 m bỏ, 6,1 m giữ); thứ tự giữ nguyên', () => {
  assert.equal(BAN_KINH_CAY_IFC, 6);
  const ifc = [[0, 0], [100, 100]];
  const cay = [{ x: 5.9, y: 0 }, { x: 6.1, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 104 }, { x: -3, y: -3 }, { x: 0, y: -6.5 }];
  const kq = locCayUocTinh(cay, { cayIfc: ifc });
  assert.deepEqual(kq, [cay[1], cay[2], cay[5]]);
  // bán kính khác
  assert.deepEqual(locCayUocTinh(cay, { cayIfc: ifc, banKinh: 4.5 }).length, 4);
  // không có cây IFC → giữ hết (bản sao mảng, không sửa đầu vào)
  const all = locCayUocTinh(cay, {});
  assert.deepEqual(all, cay);
  assert.notEqual(all, cay);
});

test('locCayUocTinh: bỏ cây trong vùng cấm (đa giác có lỗ: lô có mô hình xưởng); điểm trong lỗ giữ', () => {
  const vuong = [[0, 0], [20, 0], [20, 20], [0, 20]], lo = [[5, 5], [15, 5], [15, 15], [5, 15]];
  const cay = [{ x: 2, y: 2 }, { x: 10, y: 10 }, { x: 25, y: 5 }];
  assert.deepEqual(locCayUocTinh(cay, { vungCam: [[vuong, lo]] }), [cay[1], cay[2]]);
  assert.deepEqual(locCayUocTinh(cay, { vungCam: [[vuong]] }), [cay[2]]);
});

test('locCayUocTinh: 20.000 cây × 5.000 cây IFC chạy nhanh (lưới, không O(n·m))', () => {
  const cay = Array.from({ length: 20000 }, (_, i) => ({ x: (i % 200) * 7.3, y: Math.floor(i / 200) * 7.3 }));
  const ifc = Array.from({ length: 5000 }, (_, i) => [(i % 100) * 14.1 + 1, Math.floor(i / 100) * 14.1 + 1]);
  const t0 = performance.now();
  const kq = locCayUocTinh(cay, { cayIfc: ifc });
  assert.ok(performance.now() - t0 < 500, `${performance.now() - t0} ms`);
  assert.ok(kq.length > 0 && kq.length < cay.length);
  for (const t of kq.slice(0, 300)) for (const [x, y] of ifc) assert.ok(Math.hypot(t.x - x, t.y - y) >= 6);
});

test('locCayUocTinh leCam: bỏ cả cây cách mép vùng cấm < leCam mét (chân nhà khảo sát + 1 m); ngoài lề giữ', () => {
  const nha = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const cay = [{ x: 5, y: 5 }, { x: 10.6, y: 5 }, { x: 11.2, y: 5 }, { x: -0.5, y: -0.5 }, { x: -1, y: -1 }];
  assert.deepEqual(locCayUocTinh(cay, { vungCam: [[nha]], leCam: 1 }), [cay[2], cay[4]]);
  // không lề → như cũ
  assert.deepEqual(locCayUocTinh(cay, { vungCam: [[nha]] }), [cay[1], cay[2], cay[3], cay[4]]);
});
