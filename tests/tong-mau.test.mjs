// tong-mau.js: bảng "tên vật liệu → chỉnh màu / nhám" của trang xem (task 10, phong cách giống ảnh thật). Thuần THREE, chạy trong Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BANG_MAU, chinhCho, apTongMau } from '../src/scene/tong-mau.js';

const hsl = c => c.getHSL({}, THREE.SRGBColorSpace);
const mat = (name, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, ...extra }); m.name = name; return m; };

test('bảng có đủ vật liệu chính của mô hình GLB và vật liệu dùng chung', () => {
  for (const ten of ['grass', 'tree_leaf', 'tree_trunk', 'roof_white', 'asphalt', 'concrete_road', 'soil', 'wall_white', 'panel_wall',
    'khop_lo_co', 'khop_lo_duong_noi_bo', 'khop_lo_san_be_tong', 'mang-xanh', 'duong-ht', 'duong-noi-bo', 'cay', 'nen']) {
    assert.ok(chinhCho(ten), `có mục cho ${ten}`);
  }
});

test('cỏ, tán cây: xanh trầm (bão hoà ≤ 0,45, sáng ≤ 0,45); mái trắng thành xám ấm (không trắng, đỏ ≥ lam); đường nhựa xám đậm', () => {
  for (const ten of ['grass', 'tree_leaf', 'khop_lo_co']) {
    const { h, s, l } = hsl(new THREE.Color(chinhCho(ten).mau));
    assert.ok(h > 0.17 && h < 0.33, `${ten}: tông lục (h ${h})`);
    assert.ok(s <= 0.45 && l <= 0.45, `${ten}: trầm (s ${s}, l ${l})`);
  }
  const mai = new THREE.Color(chinhCho('roof_white').mau).getRGB({}, THREE.SRGBColorSpace);
  assert.ok(mai.r < 0.85 && mai.r >= mai.b, `mái xám ấm ${JSON.stringify(mai)}`);
  for (const ten of ['asphalt', 'khop_lo_duong_noi_bo']) assert.ok(hsl(new THREE.Color(chinhCho(ten).mau)).l < 0.35, `${ten}: xám đậm`);
});

test('hạ tầng ngầm, quy hoạch, biến thể mái của bộ dựng, tên lạ, không tên → không chỉnh', () => {
  for (const ten of ['ngam', 'ngam-qh', 'roof_white_m1', 'roof_white_m4', 'xyz', '', undefined, null, 'den', 'nha']) assert.equal(chinhCho(ten), null, String(ten));
});

test('apTongMau: đặt màu + nhám theo bảng, một lần (gọi lại không đổi gì); vật liệu không có trong bảng giữ nguyên', () => {
  const m = mat('roof_white', { roughness: 0.4 });
  assert.equal(apTongMau(m), true);
  const c1 = m.color.getHex();
  assert.equal(c1, new THREE.Color(chinhCho('roof_white').mau).getHex());
  assert.equal(m.roughness, chinhCho('roof_white').nham);
  m.color.set('#123456');
  assert.equal(apTongMau(m), false, 'đã chỉnh: không chỉnh lại');
  assert.equal(m.color.getHex(), 0x123456);
  const k = mat('ngam');
  const truoc = { c: k.color.getHex(), r: k.roughness, ob: k.onBeforeCompile };
  assert.equal(apTongMau(k), false);
  assert.deepEqual({ c: k.color.getHex(), r: k.roughness, ob: k.onBeforeCompile }, truoc);
});

test('apTongMau màu đỉnh (mảng xanh, đường hiện trạng): vá shader giảm bão hoà + nhân màu, giữ bản vá cũ; khoá chương trình khác', () => {
  const m = mat('mang-xanh', { vertexColors: true });
  let cu = 0;
  m.onBeforeCompile = sh => { cu++; sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n// cu'); };
  m.customProgramCacheKey = () => 'green';
  assert.equal(apTongMau(m), true);
  const sh = { uniforms: {}, vertexShader: '#include <common>\nvoid main(){}', fragmentShader: '#include <common>\nvoid main(){\n#include <color_fragment>\n}' };
  m.onBeforeCompile(sh);
  assert.equal(cu, 1, 'bản vá cũ vẫn chạy');
  assert.match(sh.fragmentShader, /\/\/ cu/);
  assert.match(sh.fragmentShader, /uTmBaoHoa/);
  assert.ok(sh.uniforms.uTmBaoHoa && sh.uniforms.uTmNhan, 'uniform riêng của vật liệu');
  assert.equal(sh.uniforms.uTmBaoHoa.value, chinhCho('mang-xanh').baoHoa);
  assert.notEqual(m.customProgramCacheKey(), 'green');
  assert.match(m.customProgramCacheKey(), /^green/);
});

test('BANG_MAU đóng băng (không ai sửa bảng lúc chạy)', () => {
  assert.ok(Object.isFrozen(BANG_MAU));
});

test('loang (nền Sơ đồ, mặt cỏ): vá shader loang màu tần số thấp theo toạ độ thế giới — biến thiên đỉnh có, không đụng InstancedMesh', () => {
  for (const ten of ['nen', 'khop_lo_co', 'grass', 'mang-xanh']) {
    const c = chinhCho(ten);
    assert.ok(c.loang && c.loang.chuKy >= 40 && c.loang.chuKy <= 400 && c.loang.bienDo > 0 && c.loang.bienDo <= 0.3, `${ten} loang ${JSON.stringify(c.loang)}`);
  }
  // nền Sơ đồ: không còn be sáng — tông lục xám trầm (sáng ≤ 0,62, lục ≥ đỏ)
  const nen = new THREE.Color(chinhCho('nen').nhan).getRGB({}, THREE.SRGBColorSpace);
  assert.ok(nen.g >= nen.r && nen.g <= 0.75, `nền ${JSON.stringify(nen)}`);
  const m = mat('grass');
  apTongMau(m);
  const sh = { uniforms: {}, vertexShader: '#include <common>\nvoid main(){\n#include <project_vertex>\n}', fragmentShader: '#include <common>\nvoid main(){\n#include <color_fragment>\n}' };
  m.onBeforeCompile(sh);
  assert.match(sh.vertexShader, /vTmW\s*=/);
  assert.match(sh.fragmentShader, /varying vec3 vTmW/);
  assert.ok(sh.uniforms.uTmLoang, 'uniform loang');
  assert.match(m.customProgramCacheKey(), /tm:grass/);
});

import { NHAM_MAI } from '../server/tiles/lam-dep.mjs';
test('độ nhám mái: biến thể của bộ dựng (NHAM_MAI) = độ nhám bảng chỉnh cho roof_white', () => {
  assert.equal(NHAM_MAI, chinhCho('roof_white').nham);
});
