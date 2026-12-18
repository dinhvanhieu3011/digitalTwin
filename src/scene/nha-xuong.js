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
  // Độ phủ của một dải trên pixel. Lấy đạo hàm theo mét trước khi chia
  // ô, tránh nhảy độ rộng ở đường nối và giữ các nẹp dưới một pixel.
  float bmBand(float d, float halfW, float px) {
    return clamp((halfW + .5*px - abs(d))/px, 0., min(1., 2.*halfW/px));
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
  // Mỗi nhịp có hai dốc chia sẻ một nóc. Khe thoát nước và dải lấy
  // sáng lùi khỏi chân mái, luôn kết thúc trọn nhịp cả ở lô xoay chéo.
  vec2 pitch = size / max(vec2(1.),floor(size/vec2(22.,38.)+.5));
  float ridge = bmPeriod(y-.5*pitch.y,pitch.y);
  float valley = .5*pitch.y-abs(ridge);
  float slope = smoothstep(-1.1,1.1,ridge)*2.-1.;
  float rib = cos(6.283185*x/.38)*(1.-smoothstep(.04,.2,bmPx.x));
  float seam = bmBand(bmPeriod(x,1.14),.026,bmPx.x)*(1.-smoothstep(.36,1.,bmPx.x));
  float weather = (bmHash(floor(p/vec2(2.28,.5*pitch.y)))-.5)*(1.-smoothstep(.9,2.3,bmPx.x));
  float stain = (.28+weather*.35)*(1.-smoothstep(.2,3.8,valley));
  diffuseColor.rgb *= 1.06+.14*slope+.14*weather+.07*rib-.28*seam-stain;
  diffuseColor.rgb *= 1.-.62*bmBand(valley,.36,bmPx.y)-.28*bmBand(ridge+.45,.2,bmPx.y);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.72,.77,.8),.8*bmBand(ridge,.26,bmPx.y));
  diffuseColor.rgb *= .52+.48*smoothstep(0.,2.2,gutter);

  float sx = bmPeriod(x-.5*pitch.x,pitch.x);
  float sy = abs(ridge)-pitch.y*.25;
  float len = pitch.y*.148;
  float largeRoof = smoothstep(25.,48.,min(size.x,size.y));
  float curb = bmBand(sx,1.5,bmPx.x)*bmBand(sy,len+.34,bmPx.y)*largeRoof;
  float shade = bmBand(sx+.47,1.68,bmPx.x)*bmBand(sy+.24,len+.48,bmPx.y)*largeRoof;
  float glazing = bmBand(sx,1.15,bmPx.x)*bmBand(sy,len,bmPx.y)*largeRoof;
  float bar = bmBand(bmPeriod(sy,len*.5),.085,bmPx.y);
  float pane = bmHash(floor(p*vec2(1.,2.)/pitch));
  diffuseColor.rgb *= 1.-.6*shade;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.075,.115,.14),curb);
  diffuseColor.rgb += vec3(.53,.57,.6)*curb*bmBand(sx-1.31,.15,bmPx.x);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.38,.63,.74)*(.8+.32*pane-.55*bar),glazing);
  glazing *= 1.-bar;
`;
const wall = `
  float x = vTam.x, h = vTam.y, rise = vTam.w;
  float span = max(1.,vTam.z/max(1.,floor(vTam.z/12.+.5)));
  float bay = bmPeriod(x,span);
  float z = rise-h;
  float big = smoothstep(5.,9.,rise);
  float rib = cos(6.283185*x/.32)*(1.-smoothstep(.035,.16,bmPx.x));
  float channel = bmBand(bay,.23,bmPx.x)*big;
  float trim = max(bmBand(z,.74,bmPx.y),bmBand(h,1.25,bmPx.y))*big;
  float seam = bmBand(bmPeriod(h,1.15),.028,bmPx.y)*(1.-smoothstep(.38,1.,bmPx.y));
  float rain = (1.-smoothstep(0.,4.,z)) * (.35+bmHash(vec2(floor(x/.92),3.))*.65);
  float endPost = bmBand(min(x,vTam.z-x),1.15,bmPx.x)*big;
  float sheet = bmHash(vec2(floor(x/span),floor(h/6.)))-.5;
  // Ép giảm tương phản hoa văn cũ đã in trên ảnh tôn khi thu nhỏ.
  diffuseColor.rgb = mix(diffuseColor.rgb,diffuse,.91*big);
  diffuseColor.rgb *= vec3(.96,1.,1.04)*(1.05+.13*rib-.25*seam-.3*rain+.115*sheet);
  diffuseColor.rgb *= 1.-big*(.42*bmBand(bay+.46,.3,bmPx.x)+.35*bmBand(z,1.1,bmPx.y));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.043,.114,.18),max(.9*trim,.83*endPost));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.19,.23),channel);
  diffuseColor.rgb += vec3(.4)*bmBand(bay-.14,.072,bmPx.x)*big;
  diffuseColor.rgb *= .46+.54*smoothstep(0.,min(3.2,max(rise,.1)*.6),h);

  // Lam thông gió dưới diềm mái, đặt giữa hai cột chịu lực.
  float hall = smoothstep(15.,19.,rise)*smoothstep(27.,44.,vTam.z);
  float ventX = bmPeriod(x-.5*span,span*2.);
  float rim = bmBand(ventX,2.85,bmPx.x)*bmBand(z-2.83,.96,bmPx.y)*hall;
  float vent = bmBand(ventX,2.6,bmPx.x)*bmBand(z-2.8,.71,bmPx.y)*hall;
  float slat = cos(6.283185*z/.29)*(1.-smoothstep(.06,.23,bmPx.y));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.27,.33,.37),rim);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.057,.084,.101)*(.9+.66*slat),vent);
  diffuseColor.rgb += vec3(.34)*rim*bmBand(z-3.63,.1,bmPx.y);
`;
const glass = `
  vec2 spacing = vec2(1.8,3.6);
  vec2 cell = floor(vTam.xy/spacing);
  // Cùng một đợt kính cùng ánh đèn, các tầng khác nhau độc lập.
  float floorY = cameraPosition.y - dot(viewMatrix[1].xyz,vViewPosition) - vTam.y;
  cell.y += floor(floorY*.25+.5);
  float edge = min(vTam.y,vTam.w-vTam.y);
  float barX = bmPeriod(vTam.x,spacing.x);
  float frame = max(bmBand(barX,.059,bmPx.x),bmBand(edge,.11,bmPx.y));
  frame = max(frame,bmBand(bmPeriod(vTam.y,spacing.y),.082,bmPx.y));
  float lit = smoothstep(.31,.56,bmHash(floor(cell/vec2(4.,1.))));
  float detail = 1.-smoothstep(.6,1.8,bmPx.x);
  float pane = mix(.5,bmHash(cell),detail);
  float horizon = smoothstep(.04,.9,mod(vTam.y,3.6)/clamp(vTam.w,.2,3.6));
  float reveal = 1.-.6*bmBand(barX+.14,.14,bmPx.x)*detail;
  reveal *= .4+.6*smoothstep(.04,.42,edge);
  diffuseColor.rgb = mix(vec3(.011,.035,.064),vec3(.087,.209,.29),.15+.24*pane+.55*horizon);
  diffuseColor.rgb = mix(diffuseColor.rgb*reveal,vec3(.033,.054,.065),frame);
  diffuseColor.rgb += vec3(.21)*bmBand(vTam.y-.055,.043,bmPx.y);
`;
const shutter = `
  float edge = min(vTam.x, vTam.z-vTam.x);
  float fold = bmBand(bmPeriod(vTam.y,.22),.025,bmPx.y)*(1.-smoothstep(.07,.22,bmPx.y));
  float frame = max(bmBand(edge,.18,bmPx.x),bmBand(vTam.w-vTam.y,.31,bmPx.y));
  diffuseColor.rgb = mix(vec3(.28,.345,.39)*(1.-.42*fold),vec3(.044,.078,.105),frame);
  diffuseColor.rgb *= .74+.26*smoothstep(0.,.7,vTam.y);
  diffuseColor.rgb += vec3(.84,.49,.04)*frame*step(vTam.y,1.6)*bmBand(bmPeriod(vTam.y+.7*vTam.x,.42),.11,bmPx.y+.7*bmPx.x);
`;

const effects = {
  mai: [roof, `
    roughnessFactor = mix(.5+.08*weather,.24,glazing);
    metalnessFactor = mix(.24,.07,glazing);
    // Độ dốc theo hướng riêng từng mái, kể cả các lô xoay chéo.
    vec3 across = cross(normal,dFdx(-vViewPosition)*dFdy(x)-dFdy(-vViewPosition)*dFdx(x));
    vec3 dir = across*inversesqrt(max(1.e-12,dot(across,across)));
    normal = normalize(normal + dir*(.13*rib-.04*seam)*(1.-glazing) + cross(normal,dir)*(.105*slope));
    totalEmissiveRadiance += vec3(.19,.16,.095)*glazing*bmNight*(.4+.52*pane);
  `],
  vach: [wall, `
    roughnessFactor = mix(.54,.36,channel);
    // Éclairage đêm dưới lam gió, độ sáng giảm theo khoảng cách đến đèn.
    if (bmNight > .01 && hall > 0.) {
      float drop = max(0.,z-4.2);
      float beam = ventX/(.75+drop*.68);
      float wash = smoothstep(4.1,4.5,z)*max(0.,1.-beam*beam)/(1.+.16*drop*drop);
      float lamp = bmBand(z-4.16,.13,bmPx.y)*bmBand(ventX,.52,bmPx.x);
      totalEmissiveRadiance += vec3(.91,.61,.32)*hall*bmNight*(.31*wash+lamp);
    }
  `],
  kinh: [glass, `
    roughnessFactor = mix(.14+.09*pane,.48,frame);
    vec3 eye = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
    float rim = 1.-clamp(dot(normal,eye),0.,1.);
    vec3 ray = reflect(-eye,normal);
    float sky = smoothstep(-.62,.18,dot(ray,viewMatrix[1].xyz));
    vec3 tint = mix(vec3(.033,.064,.069),vec3(.12,.27,.41),sky);
    totalEmissiveRadiance += (1.-frame)*reveal*(
      tint*(.38+1.4*rim*rim*rim)*(.36+.83*horizon)*(1.-bmNight) +
      mix(vec3(.83,.48,.22),vec3(.7,.75,.71),.7*pane)*bmNight*lit*(.65+.35*horizon));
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
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 bmPx = max(vec2(.002),fwidth(vTam.xy));\n' + color)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + pbr);
  };
  m.customProgramCacheKey = () => key + '|xuong:' + kind;
}
