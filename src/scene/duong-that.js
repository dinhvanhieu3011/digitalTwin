import { BufferAttribute } from 'three';

// Lớp duong-ht lưu tam giác IFC theo ô 20 m, không có UV, tim đường hay số làn.
// Tìm hai cạnh biên đối diện trên từng tile. Chỉ minh hoạ vạch ở nơi có đủ
// hai mép song song, không kéo dài vạch qua ngã rẽ. Màu đỉnh phân biệt hè/đường
// theo layer-giao-thong.mjs (#cfccc4 và #7d7f82 trong không gian sRGB).
function timDai(g, p, color) {
  const pos = i => g.index ? g.index.getX(i) : i;
  const edges = new Map();
  const ids = new Map(), keys = new Int32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    // glTF có thể tách các đỉnh đồng vị trí do khác cao độ, pháp tuyến.
    const xy = Math.round(p.getX(i) * 100) * 1e7 + Math.round(p.getZ(i) * 100);
    if (!ids.has(xy)) ids.set(xy, ids.size);
    keys[i] = ids.get(xy);
  }
  for (let i = 0; i + 2 < (g.index?.count ?? p.count); i += 3) {
    const a = pos(i), b = pos(i + 1), c = pos(i + 2);
    if (color.getX(a) > .4) continue;
    const ax = p.getX(a), az = p.getZ(a);
    const side = (p.getX(b) - ax) * (p.getZ(c) - az) - (p.getZ(b) - az) * (p.getX(c) - ax);
    if (Math.abs(side) < .002) continue;
    for (let j = 0; j < 3; j++) {
      const u = pos(i + j), v = pos(i + (j + 1) % 3);
      const key = Math.max(keys[u], keys[v]) * p.count + Math.min(keys[u], keys[v]);
      if (edges.has(key)) { edges.set(key, null); continue; } // cạnh trong
      const x = p.getX(u), z = p.getZ(u);
      let dx = p.getX(v) - x, dz = p.getZ(v) - z;
      // Không dùng vết cắt của lưới IFC làm mép làn.
      if ((Math.abs(dx) < .002 && Math.abs(x - Math.round(x / 20) * 20) < .003) ||
          (Math.abs(dz) < .002 && Math.abs(z - Math.round(z / 20) * 20) < .003)) continue;
      const length = Math.hypot(dx, dz);
      if (length < 3) continue;
      dx /= length; dz /= length;
      edges.set(key, { x, z, dx, dz, nx: -dz * Math.sign(side), nz: dx * Math.sign(side), length });
    }
  }
  const boundary = [...edges.values()].filter(Boolean), strips = [];
  // Bảo vệ khi gặp mô hình bất thường có quá nhiều cạnh trong một tile.
  if (boundary.length > 900) return strips;
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i];
    for (let j = i + 1; j < boundary.length; j++) {
      const b = boundary[j];
      if (a.nx * b.nx + a.nz * b.nz > -.998) continue;
      const x = b.x - a.x, z = b.z - a.z;
      const start = x * a.dx + z * a.dz;
      const end = start + b.length * (a.dx * b.dx + a.dz * b.dz);
      const lo = Math.max(0, Math.min(start, end)), hi = Math.min(a.length, Math.max(start, end));
      if (hi - lo < 1.25) continue;
      const half = .5 * (x * a.nx + z * a.nz + .5 * b.length * (b.dx * a.nx + b.dz * a.nz));
      if (half < 2.8 || half > 15.2) continue;
      if (half > 7.4) {
        if (hi - lo < 3 || a.nx * b.nx + a.nz * b.nz > -.99995) continue;
        // Đại lộ rộng tới 30 m. Không nối hai phần mặt đường qua kênh
        // hoặc dải phân cách nếu thấy thêm mép dọc ở giữa.
        const mid = (lo + hi) / 2;
        if (boundary.some(c => {
          if (c === a || c === b) return false;
          const ds = a.dx * c.dx + a.dz * c.dz;
          if (Math.abs(ds) < .96) return false;
          const x0 = c.x - a.x, z0 = c.z - a.z;
          const t = (mid - a.dx * x0 - a.dz * z0) / ds;
          if (t < -.25 || t > c.length + .25) return false;
          const across = a.nx * (x0 + t * c.dx) + a.nz * (z0 + t * c.dz);
          return across > .5 && across < 2 * half - .5;
        })) continue;
      }
      strips.push({ ...a, half, lo, hi });
    }
  }
  return strips;
}

function themToaDo(g) {
  const p = g.getAttribute('position'), color = g.getAttribute('color');
  const data = new Float32Array(p.count * 4);
  g.setAttribute('aLeDuong', new BufferAttribute(data, 4));
  if (!color) return;
  const strips = timDai(g, p, color);
  for (let i = 0; i < p.count; i++) {
    if (color.getX(i) > .4) continue;
    const x = p.getX(i), z = p.getZ(i);
    let best = Infinity;
    for (const a of strips) {
      const dx = x - a.x, dz = z - a.z;
      const d = dx * a.nx + dz * a.nz - a.half;
      if (Math.abs(d) > a.half + .35) continue;
      const s = dx * a.dx + dz * a.dz;
      const gap = Math.max(a.lo - s, 0, s - a.hi);
      if (gap > 4 || gap + Math.abs(d) * .05 >= best) continue;
      best = gap + Math.abs(d) * .05;
      // Chiều nhất quán kể cả khi cạnh tham chiếu đổi từ bên này sang bên kia.
      const ngang = Math.abs(a.nx) < Math.abs(a.nz);
      data[4 * i] = d * Math.sign(ngang ? a.nz : a.nx);
      data[4 * i + 1] = a.half;
      data[4 * i + 2] = ngang ? x : z;
      data[4 * i + 3] = 1;
    }
  }
  // Tại nút, không nội suy làn giữa các tuyến khác hẳn hướng hoặc bề rộng.
  const offset = t => 4 * (g.index ? g.index.getX(t) : t);
  const spread = (a, b, c) => Math.max(a, b, c) - Math.min(a, b, c);
  for (let t = 0; t + 2 < (g.index?.count ?? p.count); t += 3) {
    const a = offset(t), b = offset(t + 1), c = offset(t + 2);
    if (!data[a + 3] || !data[b + 3] || !data[c + 3]) continue;
    if (spread(data[a + 1], data[b + 1], data[c + 1]) > .95 ||
        spread(data[a + 2], data[b + 2], data[c + 2]) > 32) {
      data[a + 3] = data[b + 3] = data[c + 3] = 0;
    }
  }
}

const header = `
varying vec2 dtP;
#ifdef DT_IFC
  varying vec4 dtLane;
#endif
float dtHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.107, .113, .127));
  q += dot(q, q.yzx + 17.23);
  return fract((q.x + q.y) * q.z);
}
float dtNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(dtHash(i), dtHash(i+vec2(1,0)), f.x),
             mix(dtHash(i+vec2(0,1)), dtHash(i+vec2(1)), f.x), f.y) - .5;
}
// Bề rộng vạch theo mét. Tích phân độ phủ khi vạch nhỏ hơn một điểm ảnh.
float dtLine(float d, float w, float px) {
  return clamp((.5*(w+px) - abs(d))/px, 0., min(1., w/px));
}
`;

const surface = `
{
  float dtPx = max(.012, max(length(dFdx(dtP)), length(dFdy(dtP))));
  float dtNear = 1. - smoothstep(.62, 2., dtPx);
  #ifdef DT_IFC
    bool dtPaving = vColor.r > .4;
    // Tương phản giữa bê tông hè và nhựa đường ở cả góc nhìn xa.
    diffuseColor.rgb *= dtPaving ? vec3(1.46,1.32,1.17) : vec3(.95,.91,.87);
  #endif
  if (dtNear > 0.) {
    float patchy = dtNoise(dtP * .09) * .15 + dtNoise(dtP * .41) * .10;
    float grain = 0.;
    if (dtPx < .16) grain = dtNoise(dtP * 9.) * (1. - smoothstep(.035,.16,dtPx));
    diffuseColor.rgb *= 1. + dtNear * (patchy + grain * .34);
    #ifdef DT_IFC
    if (dtPaving) {
      // Đan gạch 60 cm, bỏ mạch ở xa để tránh nhấp nháy.
      vec2 uv = mat2(.921,-.391,.391,.921) * dtP / .6;
      uv.x += .5 * mod(floor(uv.y), 2.);
      vec2 f = abs(fract(uv)-.5);
      float joint = dtLine(.6*(.5-max(f.x,f.y)),.016,dtPx);
      diffuseColor.rgb *= 1. + (.09*(dtHash(floor(uv))-.5) - .47*joint) * (1.-smoothstep(.16,.48,dtPx));
    } else if (dtLane.w > .9999) {
      float halfWidth = dtLane.y;
      float edge = halfWidth - abs(dtLane.x);
      bool wide = halfWidth > 7.4;
      float lanes = wide ? 2.*floor(halfWidth / 3.6 + .5) : clamp(floor(halfWidth * .565 + .5), 2., 4.);
      float laneWidth = 2.*halfWidth / lanes;
      float side = abs(fract((dtLane.x+halfWidth)/laneWidth)-.5)*laneWidth;
      float track = 1. - smoothstep(.08,.53,abs(side - .87));
      diffuseColor.rgb *= 1. - dtNear * (.16*track + .27*dtLine(edge-.16,.29,dtPx));
      float dash = dtLine(6.*(fract(dtLane.z/6.)-.5),2.75,dtPx);
      float divider = dtLine(.5*laneWidth-side,.15,dtPx)*dash*step(1.,edge);
      float rim = dtLine(edge-.32,.135,dtPx);
      float paint = max(divider,rim) * (.78 + grain*.24) * dtNear;
      if (wide && abs(dtLane.x) < .5) {
        float median = dtLine(abs(dtLane.x)-.15,.14,dtPx);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.88,.59,.16),median*.74*dtNear);
      } else {
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.78,.76,.69),paint);
      }
    }
    #endif
  }
}
`;

const paved = new Set(['duong-ht', 'duong-noi-bo', 'khop_lo_duong_noi_bo', 'asphalt', 'concrete_road', 'khop_lo_san_be_tong']);
const patched = new WeakSet();

/** Không đổi chỉ số tam giác, màu gốc hay mã chọn. Một shader cho mỗi vật liệu dùng chung. */
export function opDuong(mesh) {
  const m = mesh.material;
  if (!m?.isMeshStandardMaterial || !paved.has(m.name)) return;
  const ifc = m.name === 'duong-ht';
  if (ifc && !mesh.geometry.hasAttribute('aLeDuong')) themToaDo(mesh.geometry);
  if (patched.has(m)) return;
  patched.add(m);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, renderer) => {
    prev.call(m, s, renderer);
    const lane = ifc ? 'attribute vec4 aLeDuong; varying vec4 dtLane;\n' : '';
    s.vertexShader = lane + 'varying vec2 dtP;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ndtP = (modelMatrix * vec4(transformed,1.)).xz;\n' + (ifc ? 'dtLane = aLeDuong;\n' : ''));
    // Các ô IFC có cao độ trung bình chênh nhau. Bù độ sâu tương đương 32 cm
    // khi ngắm 3D để sân và cỏ không cắt qua làn. Giữ nguyên XY màn hình,
    // vị trí truy vấn và mặt phẳng cắt của mô hình.
    if (ifc) s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', `
      if (!isOrthographic) {
        vec4 dtRaise = projectionMatrix * (mvPosition + viewMatrix[1] * .32);
        if (dtRaise.w > 1.) gl_Position.z = dtRaise.z * (gl_Position.w / dtRaise.w);
      }
      #include <logdepthbuf_vertex>`);
    s.fragmentShader = (ifc ? '#define DT_IFC\n' : '') + header +
      s.fragmentShader.replace('#include <alphamap_fragment>', surface + '\n#include <alphamap_fragment>');
  };
  m.customProgramCacheKey = () => key + (ifc ? '|le-duong' : '|mat-duong');
  m.needsUpdate = true;
}
