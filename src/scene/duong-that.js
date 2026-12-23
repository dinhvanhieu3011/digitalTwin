// Chất liệu mặt đường và hè của thiết kế IFC: vân nhựa, gạch lát. Không kẻ vạch: IFC không có vạch kẻ đường.
const header = `
varying vec2 dtP;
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
    }
    #endif
  }
}
`;

const paved = new Set(['duong-ht', 'duong-noi-bo', 'khop_lo_duong_noi_bo', 'asphalt', 'concrete_road', 'khop_lo_san_be_tong']);
const patched = new WeakSet();

/** Không đổi hình, màu gốc hay mã chọn. Một shader cho mỗi vật liệu dùng chung. */
export function opDuong(mesh) {
  const m = mesh.material;
  if (!m?.isMeshStandardMaterial || !paved.has(m.name)) return;
  const ifc = m.name === 'duong-ht';
  if (patched.has(m)) return;
  patched.add(m);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, renderer) => {
    prev.call(m, s, renderer);
    s.vertexShader = 'varying vec2 dtP;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ndtP = (modelMatrix * vec4(transformed,1.)).xz;\n');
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
  m.customProgramCacheKey = () => key + (ifc ? '|duong-ifc' : '|mat-duong');
  m.needsUpdate = true;
}
