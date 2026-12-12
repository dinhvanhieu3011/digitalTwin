// khong-khi.js (task 10): hằng số và hàm thuần của ánh sáng / không khí trang xem — tỉ lệ điểm ảnh, giờ mặc định, sương xa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TI_LE_DIEM_ANH_TOI_DA, tiLeDiemAnh, GIO_MAC_DINH, khoangSuong, BONG_MEM } from '../src/scene/khong-khi.js';

test('tỉ lệ điểm ảnh: trần 1,5 (Retina dpr 2 → 1,5); dpr 1 giữ 1; thiếu / sai → 1', () => {
  assert.equal(TI_LE_DIEM_ANH_TOI_DA, 1.5);
  assert.equal(tiLeDiemAnh(2), 1.5);
  assert.equal(tiLeDiemAnh(3), 1.5);
  assert.equal(tiLeDiemAnh(1), 1);
  assert.equal(tiLeDiemAnh(1.25), 1.25);
  for (const v of [undefined, null, 0, -1, NaN, 'x']) assert.equal(tiLeDiemAnh(v), 1, String(v));
});

test('giờ mặc định 8:30 (nắng xiên sáng sớm)', () => {
  assert.equal(GIO_MAC_DINH, 8.5);
});

test('bóng mềm: bán kính lọc PCF > 1 điểm ảnh bóng', () => {
  assert.ok(BONG_MEM > 1 && BONG_MEM <= 6);
});

test('khoangSuong: trời trong, khu R → bắt đầu ngoài khu (≥ 1,5 R, không mờ toàn cảnh), hết trước 7 R; mây/mưa dày hơn; nền Sơ đồ gần hơn', () => {
  const R = 2500;
  const a = khoangSuong(R, 0);
  assert.ok(a.near >= 1.5 * R && a.near < a.far && a.far <= 7 * R, JSON.stringify(a));
  const b = khoangSuong(R, 0.75);
  assert.ok(b.near < a.near && b.far < a.far, 'mây → sương dày hơn');
  // Sơ đồ: sương theo khoảng cách camera — khu (trong ~R quanh điểm nhìn) rõ, đất ngoài khu nhạt dần vào chân trời
  for (const dist of [400, 2000, 7200]) {
    const s = khoangSuong(R, 0, { soDo: true, dist });
    assert.ok(s.near >= dist + 0.4 * R && s.far <= dist + 3 * R && s.far > s.near, `Sơ đồ tầm ${dist}: ${JSON.stringify(s)}`);
  }
  assert.ok(khoangSuong(R, 0.75, { soDo: true, dist: 2000 }).far < khoangSuong(R, 0, { soDo: true, dist: 2000 }).far);
  // tỉ lệ theo R
  const c = khoangSuong(2 * R, 0);
  assert.ok(Math.abs(c.near - 2 * a.near) < 1e-9 && Math.abs(c.far - 2 * a.far) < 1e-9);
});

import { khungBong } from '../src/scene/khong-khi.js';
test('khungBong: khung bóng theo tầm nhìn — gần thì hẹp (mịn), xa thì phủ khu; bias theo cỡ điểm ảnh bóng; tâm bắt lưới điểm ảnh', () => {
  const R = 3440, map = 4096;
  const gan = khungBong({ dist: 380, R, mapSize: map, tam: [123.4, -56.7] });
  assert.ok(gan.half >= 300 && gan.half <= 700, `nửa khung gần ${gan.half}`);
  assert.ok(gan.texel <= 0.35, `điểm ảnh bóng ở tầm 400 m ≤ 0,35 m (${gan.texel})`);
  const xa = khungBong({ dist: 7000, R, mapSize: map, tam: [0, 0] });
  assert.ok(Math.abs(xa.half - R * 1.15) < 1e-6, 'xa: phủ cả khu, không quá');
  const rat = khungBong({ dist: 20, R, mapSize: map, tam: [0, 0] });
  assert.ok(rat.half >= 150, 'rất gần: tối thiểu 150 m');
  // tâm bắt lưới điểm ảnh bóng (bóng không nhấp nháy khi kéo): bội số của texel, cách tâm thật < 1 texel
  const a = khungBong({ dist: 380, R, mapSize: map, tam: [100.37, -41.9] });
  for (const [k, v] of [[0, 100.37], [1, -41.9]]) {
    assert.ok(Math.abs(a.tam[k] / a.texel - Math.round(a.tam[k] / a.texel)) < 1e-6, 'bội số texel');
    assert.ok(Math.abs(a.tam[k] - v) < a.texel);
  }
  // cỡ khung lượng tử theo bậc: zoom nhẹ (±2 %) không đổi khung (không nhấp nháy khi cuộn)
  const z1 = khungBong({ dist: 380, R, mapSize: map, tam: [0, 0] }), z2 = khungBong({ dist: 387, R, mapSize: map, tam: [0, 0] });
  assert.equal(z1.half, z2.half);
  // khoảng sâu: đủ chứa khung, bias sâu tương ứng ≈ 0,1 m
  for (const k of [gan, xa]) {
    assert.ok(k.far > k.dSun && k.dSun >= k.half, 'mặt trời ngoài khung');
    assert.ok(k.bias < 0 && Math.abs(k.bias) * (k.far - k.near) <= 0.5, `bias ${k.bias * (k.far - k.near)} m`);
    assert.ok(k.normalBias > 0 && k.normalBias <= 2 * k.texel + 1e-9);
  }
});

import { LOP_CAY, NUA_KHUNG_BONG_CAY, bongCay } from '../src/scene/khong-khi.js';
test('bóng cây theo tầm nhìn: khung bóng hẹp (gần, ≤ góc 4 của anh.mjs) → cây đổ bóng; khung phủ cả khu (toàn cảnh) → không (stage bật / tắt castShadow mesh lớp LOP_CAY)', () => {
  assert.equal(LOP_CAY, 1);
  const R = 3440;
  for (const dist of [380, 900, 1100]) assert.equal(bongCay(khungBong({ dist, R }).half), true, `tầm ${dist} m`);
  for (const dist of [3000, 7000]) assert.equal(bongCay(khungBong({ dist, R }).half), false, `tầm ${dist} m`);
  assert.ok(NUA_KHUNG_BONG_CAY >= 1500 && NUA_KHUNG_BONG_CAY <= 2500);
});

import * as THREE from 'three';
import { taoSoCay } from '../src/scene/khong-khi.js';
test('taoSoCay: bóng cây tới MỌI mesh đã đăng ký kể cả mesh đang tách khỏi cảnh (tile ẩn); mesh mới nhận trạng thái hiện hành; bỏ đăng ký', () => {
  const so = taoSoCay();
  const scene = new THREE.Scene();
  const a = new THREE.Mesh(), b = new THREE.Mesh();
  a.castShadow = b.castShadow = true;
  scene.add(a, b);
  so.dangKy(a); so.dangKy(b);
  scene.remove(b); // TilesRenderer gỡ tile ẩn khỏi cảnh
  assert.equal(so.dat(false), true, 'đổi trạng thái');
  assert.equal(a.castShadow, false); assert.equal(b.castShadow, false, 'mesh tách khỏi cảnh vẫn nhận');
  assert.equal(so.dat(false), false, 'không đổi → không duyệt');
  const c = new THREE.Mesh(); c.castShadow = true;
  so.dangKy(c);
  assert.equal(c.castShadow, false, 'mesh mới nhận trạng thái hiện hành');
  so.boDangKy(c);
  so.dat(true);
  assert.equal(a.castShadow, true); assert.equal(b.castShadow, true);
  assert.equal(c.castShadow, false, 'đã bỏ đăng ký: không đổi');
  assert.equal(so.bat, true);
  assert.equal(so.soLuong, 2);
});
