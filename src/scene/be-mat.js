// Chi tiết bề mặt ở cự ly gần, không thêm texture, không đổi hình học/ID của công trình.
import * as THREE from 'three';
import { U } from './materials.js';

// Trục của một cạnh dài trên mái (loại đường chéo dài nhất của mỗi tam giác).
// Dùng hệ cục bộ vì các xưởng xoay theo từng tuyến đường.
function trucMai(g) {
  const p = g.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3();
  const index = i => g.index ? g.index.getX(i) : i;
  let best = 0, axis = new THREE.Vector2(1, 0);
  for (let i = 0; i + 2 < (g.index?.count ?? p.count); i += 3) {
    const edges = [];
    for (let j = 0; j < 3; j++) {
      a.fromBufferAttribute(p, index(i + j));
      b.fromBufferAttribute(p, index(i + (j + 1) % 3));
      edges.push(new THREE.Vector2(a.x - b.x, a.z - b.z));
    }
    const e = edges.sort((x, y) => y.lengthSq() - x.lengthSq())[1];
    if (e.lengthSq() > best) { best = e.lengthSq(); axis = e; }
  }
  return axis.normalize();
}

const coord = `
  vec3 bmP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vBm = vec3(dot(bmP.xz, bmAxis), dot(bmP.xz, vec2(-bmAxis.y,bmAxis.x)), (modelMatrix*vec4(position,1.)).y);
`;
const header = `
  varying vec3 vBm;
  uniform float bmNight;
  // Các đường gân dưới một điểm ảnh mờ dần, không sinh sọc moiré.
  float bmLine(float x, float width) {
    float f = max(fwidth(x), 0.001);
    float edge = abs(fract(x+0.5)-0.5);
    return (1.0-smoothstep(width-f*0.5,width+f*0.5,edge))*(1.0-smoothstep(.28,.65,f));
  }
`;
const mai = `
  float u = vBm.x, v = vBm.y;
  float seam = bmLine(u / 2.4, .035);
  float panel = bmLine(v / 11.8, .014);
  float light = bmLine(u / 26.0, .037) * (1.0-bmLine(v / 15.0, .095));
  float grain = cos(6.283185 * u / .48) * (1.0-smoothstep(.06,.24,fwidth(u)));
  diffuseColor.rgb *= 1.0 + .055*grain - .18*seam - .12*panel + .05*cos(v*.27);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.58,.78,.87),.64*light);
`;
const tuong = `
  float h = vBm.z;
  float joint = max(bmLine(vBm.x / 6.0,.012),bmLine(vBm.y / 6.0,.012));
  diffuseColor.rgb *= (1.0-.14*joint-.13*bmLine(h/.8,.048)) * mix(.68,1.,smoothstep(-.2,3.2,h));
  diffuseColor.rgb *= mix(vec3(.45,.62,.70),vec3(1.),smoothstep(.8,1.0,h));
`;
const kinh = `
  float frame = max(bmLine(vBm.x / 2.0,.028), bmLine(vBm.y / 2.0,.028));
  diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.9,1.35,1.6),vec3(.12,.21,.29),.3+.12*sin(vBm.z*1.1));
  diffuseColor.rgb *= 1.-.62*frame;
`;
const den = `
  float cell = floor(vBm.x/5.) + floor(vBm.y/5.)*7. + floor(vBm.z/4.)*13.;
  totalEmissiveRadiance += vec3(.84,.54,.24)*bmNight*step(.43,fract(sin(cell)*423.19))*(1.-frame);
`;

export function opXuong(mesh) {
  const m = mesh.material;
  if (!m?.isMeshStandardMaterial || m.userData.opXuong) return;
  const name = m.name;
  const roof = /^(roof_(?!far)|mai_)/.test(name);
  const glass = /^glass($|_)/.test(name);
  if (!roof && !glass && !/^(tuong_|panel_(wall|grey)|wall_white)/.test(name)) return;
  const axis = roof ? trucMai(mesh.geometry) : new THREE.Vector2(1, 0);
  const code = roof ? mai : glass ? kinh : tuong;
  const original = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.userData.opXuong = true;
  m.onBeforeCompile = (s, renderer) => {
    original.call(m, s, renderer);
    s.uniforms.bmAxis = { value: axis };
    s.uniforms.bmNight = U.uNight;
    s.vertexShader = 'uniform vec2 bmAxis; varying vec3 vBm;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + coord);
    s.fragmentShader = header + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + code);
    if (glass) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + den);
  };
  m.customProgramCacheKey = () => key + (roof ? '|mai' : glass ? '|kinh' : '|tuong');
}

// Đặt tán mới trong hộp tán cũ: giữ đúng vị trí, độ cao và instanceMatrix của IFC.
export function tanGan(g) {
  g.computeBoundingBox();
  const box = g.boundingBox;
  const near = new THREE.IcosahedronGeometry(1, 3);
  near.deleteAttribute('uv');
  const p = near.attributes.position, n = near.attributes.normal;
  const color = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const wave = Math.sin(7*x + 2*y) * Math.cos(7*z - y) + .5 * Math.sin(11*y + 5*z);
    const r = (.96 + .1*wave) * (1 - .12*y);
    p.setXYZ(i, x*r, y + wave*.09, z*r);
    n.setXYZ(i, x+.18*wave, y+.24, z-.12*wave);
    const shade = .94 + .31*y + .18*wave;
    color.setXYZ(i, shade*(1+.14*y), shade, shade*(1-.15*y));
  }
  near.setAttribute('color', color);
  near.normalizeNormals();
  near.computeBoundingBox();
  const size = box.getSize(new THREE.Vector3()).divide(near.boundingBox.getSize(new THREE.Vector3()));
  near.center().scale(size.x, size.y, size.z).translate(...box.getCenter(new THREE.Vector3()).toArray());
  return near;
}

// Nền sa bàn ở chế độ Sơ đồ: lưới tỷ lệ 100 / 500 m.
export function luoiNen(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec2 vGrid;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGrid = (modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = `
      varying vec2 vGrid;
      float gridLine(vec2 p) {
        vec2 w = max(fwidth(p),vec2(.0001));
        vec2 d = abs(fract(p+.5)-.5)/w;
        return (1.-smoothstep(.0,1.1,min(d.x,d.y)))*(1.-smoothstep(.08,.35,max(w.x,w.y)));
      }
    ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.25 - .7*smoothstep(2000.,7500.,length(vGrid));
      diffuseColor.rgb += vec3(.018,.044,.056)*(.33*gridLine(vGrid/100.)+.75*gridLine(vGrid/500.));`);
  };
}
