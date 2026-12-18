// Tông màu "giống ảnh thật" của trang xem (task 10): bảng TÊN VẬT LIỆU → chỉnh màu / nhám, áp khi tile nạp (adopt.js) — không dựng
// lại tile. Màu trầm, bám tông ảnh vệ tinh: cỏ, tán cây xanh trầm; mái xám ấm thay vì trắng; đường nhựa xám đậm.
// - mục có `mau` (sRGB hex): vật liệu một màu → đặt color (với vật liệu có kết cấu, color là hệ số nhân kết cấu);
// - mục có `baoHoa` / `nhan`: vật liệu màu đỉnh / màu bản sao (mảng xanh, đường hiện trạng, tán cây instancing) → vá shader sau
//   <color_fragment>: diffuse = mix(độ sáng, diffuse, baoHoa) × nhan (tuyến tính). Uniform riêng từng vật liệu, bản vá cũ giữ nguyên,
//   khoá chương trình thêm hậu tố để không dùng nhầm chương trình chưa vá.
// - `loang` { chuKy (m), bienDo }: loang màu tần số thấp theo toạ độ thế giới (mặt cỏ, nền Sơ đồ không còn phẳng lì).
// - `nham`: roughness.
// Hạ tầng ngầm (`ngam`, `ngam-qh`), biến thể mái của bộ dựng (`roof_white_m<k>`, đã mang màu cuối), vật liệu khác: không đụng.
// Chỉ chỉnh một lần mỗi vật liệu (userData.tongMau) — ngam.js nhớ giá trị "gốc" về độ đục SAU lần chỉnh này (adoptScene chạy trước).
import * as THREE from 'three';

const XANH_CO = '#70875d', XANH_TAN = '#45733b';
const LOANG_CO = Object.freeze({ chuKy: 54, bienDo: 0.155 });
export const BANG_MAU = Object.freeze({
  // mô hình GLB của thư viện (lớp cong-trinh)
  grass: { mau: XANH_CO, nham: 1, loang: LOANG_CO },
  khop_lo_co: { mau: XANH_CO, nham: 1, loang: LOANG_CO },
  pitch_turf: { mau: '#7d8f5a' },
  tree_leaf: { mau: XANH_TAN, nham: 0.95, loang: { chuKy: .75, bienDo: .32 } },
  tree_leaf_dark: { mau: '#3f5232', nham: 0.95, loang: { chuKy: .75, bienDo: .32 } },
  tree_trunk: { mau: '#56483a', nham: 0.95 },
  roof_white: { mau: '#cbc9c4', nham: 0.62 },
  roof_grey: { mau: '#8c8f90' },
  asphalt: { mau: '#4b4d50', nham: 0.95 },
  khop_lo_duong_noi_bo: { mau: '#505255', nham: 0.95 },
  concrete_road: { mau: '#a29f98', nham: 0.92 },
  khop_lo_san_be_tong: { mau: '#9b988f', nham: 0.95 },
  soil: { mau: '#8a7a62', nham: 1 },
  gravel: { mau: '#c9c3b6' },
  concrete: { mau: '#d9d4ca' },
  wall_white: { mau: '#d2cec4', nham: 0.85 },
  panel_wall: { mau: '#c6c6c1', nham: 0.6 },
  // vật liệu dùng chung của trang (adopt.js makeMats) và vật liệu riêng tile của bộ dựng engine
  'duong-noi-bo': { mau: '#505255', nham: 0.95 },
  'mang-xanh': { baoHoa: 0.45, nhan: '#a9b495', nham: 1, loang: LOANG_CO },
  'duong-ht': { baoHoa: 0.72, nhan: '#9ca9b5', nham: 0.95 },
  duong: { baoHoa: 0.8, nhan: '#bdbdbd' },
  cay: { baoHoa: 0.81, nhan: '#aacaad', nham: 0.95, loang: { chuKy: 1.15, bienDo: .32 } },
  nen: { baoHoa: 0.71, nhan: '#87ae95', nham: 1, loang: { chuKy: 165, bienDo: 0.19 } },
  rao: { mau: '#a49c8c' },
});

/** Mục chỉnh của tên vật liệu, hoặc null. */
export function chinhCho(ten) {
  return typeof ten === 'string' && Object.hasOwn(BANG_MAU, ten) ? BANG_MAU[ten] : null;
}

const VA = `
  {
    float tmL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(vec3(tmL), diffuseColor.rgb, uTmBaoHoa) * uTmNhan;
    if (uTmLoang.y > 0.0) {
      // loang màu tần số thấp theo toạ độ thế giới (mặt cỏ, nền không còn phẳng lì): sáng / tối ± bienDo, chỗ sáng ngả vàng úa
      vec2 tmP = vTmW.xz / uTmLoang.x;
      float tmN = tmNoise(tmP) * 0.62 + tmNoise(tmP * 2.7 + 17.3) * 0.38;
      float tmDetail = 1.0 - smoothstep(.25,1.,max(fwidth(tmP.x),fwidth(tmP.y)));
      diffuseColor.rgb *= 1.0 + tmDetail * uTmLoang.y * (tmN - 0.5) * 2.0;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 1.0, 0.8), tmDetail * smoothstep(0.55, 0.85, tmN) * min(1.0, uTmLoang.y * 4.0));
    }
  }
`;
const KHAI_BAO = `
uniform float uTmBaoHoa; uniform vec3 uTmNhan; uniform vec2 uTmLoang; varying vec3 vTmW;
float tmHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float tmNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tmHash(i), tmHash(i + vec2(1.0, 0.0)), u.x), mix(tmHash(i + vec2(0.0, 1.0)), tmHash(i + vec2(1.0, 1.0)), u.x), u.y); }
`;
const VA_DINH = `
  {
    vec4 tmW = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      tmW = instanceMatrix * tmW;
    #endif
    vTmW = (modelMatrix * tmW).xyz;
  }
`;

// Cỏ xen vùng đất khô, vệt cắt theo trục khu. Dùng lại nhiễu thế giới và
// loại các lớp chi tiết nhỏ hơn một điểm ảnh khi camera lùi xa.
const THAM_CO = `
  {
    vec2 posCo = vTmW.xz;
    float pxCo = max(fwidth(posCo.x),fwidth(posCo.y));
    float fadeCo = 1. - smoothstep(1.8,6.,pxCo);
    if (fadeCo > 0.) {
      float clump = tmNoise(posCo*.115)*.56 + tmNoise(posCo*.37)*.29 + tmNoise(posCo*1.6)*.15;
      float dry = smoothstep(.42,.83,clump);
      float stripe = sin(dot(posCo,vec2(.347,-.938))*.70) * (1.-smoothstep(.7,3.6,pxCo));
      float leaf = 0.;
      if (pxCo < .38) leaf = (tmNoise(posCo*6.2)-.5)*(1.-smoothstep(.07,.38,pxCo));
      vec3 turf = mix(vec3(.76,.90,.82),vec3(1.19,1.06,.90),dry);
      diffuseColor.rgb *= mix(vec3(1.),turf*(.98+.04*stripe+.28*(clump-.5)+.23*leaf),fadeCo);
    }
  }
`;

/** Áp mục chỉnh lên vật liệu (một lần). → true nếu vừa chỉnh. */
export function apTongMau(m) {
  if (!m || m.userData?.tongMau) return false;
  const c = chinhCho(m.name);
  if (!c) return false;
  m.userData.tongMau = true;
  if (c.mau && m.color) m.color.set(c.mau);
  if (c.nham != null && 'roughness' in m) m.roughness = c.nham;
  if (c.baoHoa != null || c.nhan || c.loang) {
    const baoHoa = { value: c.baoHoa ?? 1 }, nhan = { value: new THREE.Color(c.nhan ?? '#ffffff') };
    const loang = { value: new THREE.Vector2(c.loang?.chuKy ?? 100, c.loang?.bienDo ?? 0) };
    const co = c.loang === LOANG_CO;
    const cu = m.onBeforeCompile, khoaCu = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      if (typeof cu === 'function') cu.call(m, sh, r);
      sh.uniforms.uTmBaoHoa = baoHoa;
      sh.uniforms.uTmNhan = nhan;
      sh.uniforms.uTmLoang = loang;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTmW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n' + VA_DINH);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + KHAI_BAO)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + VA + (co ? THAM_CO : ''));
    };
    const goc = typeof khoaCu === 'function' ? khoaCu.call(m) : '';
    m.customProgramCacheKey = () => goc + '|tm:' + m.name;
  }
  m.needsUpdate = true;
  return true;
}
