// Các mặt xưởng GLB v53 được gộp theo vật liệu. Khôi phục hệ trục riêng cho
// từng tấm chữ nhật theo hai cạnh vuông góc, giữ nguyên vị trí và ID chọn.
import * as THREE from 'three';
import { U } from './materials.js';

export function toaDoTam(g, mai) {
  if (g.getAttribute('bmTam')) return;
  const p = g.getAttribute('position');
  const a = new THREE.BufferAttribute(new Float32Array(p.count * 4), 4);
  const ids = [0, 0, 0], v = ids.map(() => new THREE.Vector2());
  const e = new THREE.Vector2(), u = new THREE.Vector2(), w = new THREE.Vector2();
  const n = g.index?.count ?? p.count;
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = ids[k] = g.index ? g.index.getX(i + k) : i + k;
      v[k].set(p.getX(j), p.getZ(j));
    }
    // Mái: cạnh dài thứ hai, loại đường chéo. Tường: cạnh ngang dài nhất.
    let d1 = 0, d2 = 0;
    for (let k = 0; k < 3; k++) {
      e.subVectors(v[k], v[(k + 1) % 3]);
      const d = e.lengthSq();
      if (d > d1) { d2 = d1; w.copy(u); d1 = d; u.copy(e); }
      else if (d > d2) { d2 = d; w.copy(e); }
    }
    if (mai) u.copy(w);
    if (!u.lengthSq()) continue;
    // Đặt hai tam giác của một tấm về cùng chiều.
    u.normalize();
    if ((Math.abs(u.x) > .01 ? u.x : u.y) < 0) u.negate();
    w.set(-u.y, u.x);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const x = v[k].dot(u), y = mai ? v[k].dot(w) : p.getY(ids[k]);
      v[k].set(x, y);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 <= x0 || y1 <= y0) continue;
    // Mái hắt và nẹp nhỏ có thể dùng chung đỉnh với vách chính.
    // Ưu tiên diện tích lớn để một nẹp không kéo lệch cả mảng tường.
    for (let k = 0; k < 3; k++) {
      const j = ids[k];
      if (a.getZ(j)*a.getW(j) < (x1-x0)*(y1-y0)) a.setXYZW(j, v[k].x - x0, v[k].y - y0, x1 - x0, y1 - y0);
    }
  }
  g.setAttribute('bmTam', a);
}

const header = `
  varying vec4 vTam;
  uniform float bmNight;
  float bmHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx)*.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  // Lọc theo độ rộng màn hình để tôn, khe co giãn và khung cửa không bị moiré.
  float bmBand(float d, float halfW) {
    float w = max(.001, .55*fwidth(d));
    return (1.-smoothstep(halfW-w,halfW+w,abs(d)))*min(1.,1.6*halfW/w);
  }
  float bmPeriod(float x, float stepM) {
    return x-stepM*floor(x/stepM+.5);
  }
`;

const roof = `
  vec2 p = vTam.xy, size = max(vTam.zw,vec2(.1));
  vec2 edge = min(p,size-p);
  float gutter = min(edge.x,edge.y);
  float x = p.x, y = p.y;
  float period = size.x / max(1.,floor(size.x/23.+.5));
  float frameX = abs(bmPeriod(x-.5*period, period));
  float frameY = abs(bmPeriod(y,15.));
  float sky = bmBand(frameX,1.18) * bmBand(frameY,5.8) * smoothstep(3.,5.,gutter)
             * smoothstep(25.,48.,min(size.x,size.y));
  float border = bmBand(frameX,1.43)*bmBand(frameY,6.1)*smoothstep(2.6,4.6,gutter)
                * smoothstep(25.,48.,min(size.x,size.y));
  float rib = cos(6.283185*x/.38)*(1.-smoothstep(.04,.2,fwidth(x)));
  float ridge = bmPeriod(y-.5*size.y,42.);
  float slope = sin(6.283185*ridge/42.);
  float seam = bmBand(bmPeriod(x,1.14),.026);
  float weather = bmHash(floor(p/vec2(2.28,21.)))-.5;
  float stain = bmHash(vec2(floor(x/1.14),1.))*(1.-smoothstep(0.,9.,edge.y));
  diffuseColor.rgb *= 1.02 + .12*slope + .11*weather + .07*rib - .23*seam - .36*stain;
  diffuseColor.rgb *= 1.-.19*bmBand(bmPeriod(y,10.5),.07)-.38*bmBand(gutter,.72);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.67,.71,.74),.55*bmBand(ridge,.24));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.045,.095,.14),.9*border);
  float glazing = sky * (1.-.65*bmBand(bmPeriod(y,1.5),.05));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.48,.69,.77),glazing);
`;
const wall = `
  float x = vTam.x, h = vTam.y, rise = vTam.w;
  float span = vTam.z/max(1.,floor(vTam.z/12.+.5));
  float bay = bmPeriod(x,max(span,1.));
  float z = rise-h;
  float big = smoothstep(5.,9.,rise);
  float rib = cos(6.283185*x/.32)*(1.-smoothstep(.035,.16,fwidth(x)));
  float channel = bmBand(bay,.19)*big;
  float trim = max(bmBand(z,.6),bmBand(h,1.25))*big;
  float seam = bmBand(bmPeriod(h,1.15),.026);
  float rain = (1.-smoothstep(0.,4.,z)) * bmHash(vec2(floor(x*2.),3.));
  // Ép giảm tương phản hoa văn cũ đã in trên ảnh tôn khi thu nhỏ.
  diffuseColor.rgb = mix(diffuseColor.rgb,diffuse,.91*big);
  diffuseColor.rgb *= vec3(.96,1.,1.025)*(1.+.11*rib-.17*seam-.22*rain);
  diffuseColor.rgb *= 1.-.25*big*bmBand(bay+.28,.18)-.28*bmBand(z,.9);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.09,.17,.23),.83*trim);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.18,.23,.27),channel);
  diffuseColor.rgb += vec3(.13)*bmBand(bay-.11,.045)*big;
  diffuseColor.rgb *= mix(.52,1.,smoothstep(0.,2.6,h+2.*(1.-big)));
`;
const glass = `
  vec2 cell = floor(vTam.xy/vec2(1.8,3.6));
  float edge = min(vTam.y,vTam.w-vTam.y);
  float frame = max(bmBand(bmPeriod(vTam.x,1.8),.048),bmBand(edge,.09));
  frame = max(frame,bmBand(bmPeriod(vTam.y,3.6),.06));
  float lit = step(.4,bmHash(floor(cell/vec2(3.,1.))));
  float pane = bmHash(cell);
  float horizon = smoothstep(.08,.85,vTam.y/max(.1,vTam.w));
  diffuseColor.rgb = mix(vec3(.018,.049,.079),vec3(.15,.31,.42),.16+.31*pane+.36*horizon);
  diffuseColor.rgb *= 1.-.82*frame;
`;
const shutter = `
  float edge = min(vTam.x, vTam.z-vTam.x);
  float fold = bmBand(bmPeriod(vTam.y,.22),.025);
  float frame = max(bmBand(edge,.13),bmBand(vTam.w-vTam.y,.22));
  diffuseColor.rgb = mix(vec3(.28,.345,.39)*(1.-.42*fold),vec3(.044,.078,.105),frame);
  diffuseColor.rgb *= .74+.26*smoothstep(0.,.7,vTam.y);
  diffuseColor.rgb += vec3(.55,.27,.03)*frame*step(vTam.y,1.2)*bmBand(bmPeriod(vTam.y+.7*vTam.x,.42),.11);
`;

const effects = {
  mai: [roof, `
    roughnessFactor = mix(.5+.08*weather,.21,glazing);
    metalnessFactor = mix(.27,.1,glazing);
    // Độ dốc theo hướng riêng từng mái, kể cả các lô xoay chéo.
    vec3 across = cross(normal,dFdx(-vViewPosition)*dFdy(x)-dFdy(-vViewPosition)*dFdx(x));
    vec3 dir = across*inversesqrt(max(1.e-12,dot(across,across)));
    normal = normalize(normal + dir*(.13*rib-.04*seam) + cross(normal,dir)*(.079*slope));
    totalEmissiveRadiance += vec3(.19,.16,.095)*glazing*bmNight;
  `],
  vach: [wall, 'roughnessFactor = mix(.54,.38,channel);'],
  kinh: [glass, `
    roughnessFactor = mix(.17,.48,frame);
    float fresnel = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    totalEmissiveRadiance += (1.-frame) * (
      vec3(.069,.15,.225)*(.35+fresnel)*(.28+.72*horizon)*(1.-bmNight) +
      mix(vec3(.78,.43,.19),vec3(.71,.76,.68),.6*pane)*bmNight*lit*(.61+.33*pane));
  `],
  cua: [shutter, 'roughnessFactor = .62;'],
};

export function opXuong(mesh) {
  const m = mesh.material;
  if (!m?.isMeshStandardMaterial) return;
  const name = m.name;
  const kind = /^(roof_(?!far)|mai_)/.test(name) ? 'mai' : /^glass($|_)/.test(name) ? 'kinh'
    : /^(tuong_|panel_(wall|grey)|wall_white)/.test(name) ? 'vach' : name === 'shutter' ? 'cua' : null;
  if (!kind) return;
  toaDoTam(mesh.geometry, kind === 'mai');
  if (m.userData.opXuong) return;
  const [color, pbr] = effects[kind];
  // Hạ biên độ gân tôn có sẵn trong normal map để không giao thoa với gân theo mét.
  if (m.normalMap && (kind === 'vach' || kind === 'mai')) m.normalScale.multiplyScalar(.18);
  const original = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.userData.opXuong = true;
  m.onBeforeCompile = (s, renderer) => {
    original.call(m, s, renderer);
    s.uniforms.bmNight = U.uNight;
    const y = kind === 'mai' ? 0 : 1;
    s.vertexShader = 'attribute vec4 bmTam; varying vec4 vTam;\n' +
      s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vTam = bmTam * vec2(length(modelMatrix[0].xyz),length(modelMatrix[${y}].xyz)).xyxy;`);
    s.fragmentShader = header + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + pbr);
  };
  m.customProgramCacheKey = () => key + '|xuong:' + kind;
}
