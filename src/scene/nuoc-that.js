// Kênh và bể dùng chung một ảnh nhiễu tuần hoàn sinh tại chỗ (64 KiB, chưa tính mipmap).
// RG = độ dốc lấy từ cùng một trường cao độ, BA = màu nước ở hai tỷ lệ lớn.
// Tạo khi biên dịch vật liệu đầu tiên. Không tải ảnh, thêm mặt phản chiếu hay vẽ lại cảnh.
import * as THREE from 'three';
import { vetPho, khaiBaoPho } from './anh-duong.js';

let song;

// R8, 1 byte/điểm. Tô hợp các tam giác vào cùng bản đồ, kể cả tam giác
// trùng hoặc ở tile khác. Chỉ đường bao của hợp này mới là bờ nước.
export function banDoBo(ds, gioiHan = 2048) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of ds) for (let i = 0; i < t.length; i += 2) {
    x0 = Math.min(x0, t[i]); x1 = Math.max(x1, t[i]);
    z0 = Math.min(z0, t[i+1]); z1 = Math.max(z1, t[i+1]);
  }
  const dx = x1-x0, dz = z1-z0;
  if (!(dx > 0 && dz > 0 && Number.isFinite(dx+dz))) return null;
  const step = Math.max(1, dx/(gioiHan-6), dz/(gioiHan-6), Math.sqrt(dx*dz / (gioiHan*gioiHan*.43)));
  const w = Math.ceil(dx/step)+6, h = Math.ceil(dz/step)+6;
  x0 -= step*3; z0 -= step*3;
  const data = new Uint8Array(w*h);
  // Quét ngang theo tâm dòng, hai đầu đoạn là giao của hai cạnh với dòng đó.
  for (const t of ds) for (let i = 0; i < t.length; i += 6) {
    let ax=t[i], az=t[i+1], bx=t[i+2], bz=t[i+3], cx=t[i+4], cz=t[i+5];
    let tmp;
    if (az > bz) { tmp=ax; ax=bx; bx=tmp; tmp=az; az=bz; bz=tmp; }
    if (bz > cz) { tmp=bx; bx=cx; cx=tmp; tmp=bz; bz=cz; cz=tmp; }
    if (az > bz) { tmp=ax; ax=bx; bx=tmp; tmp=az; az=bz; bz=tmp; }
    if (cz <= az) continue;
    const end = Math.ceil((cz-z0)/step-.5);
    for (let j=Math.ceil((az-z0)/step-.5); j<end; j++) {
      const z = z0 + (j+.5)*step;
      const x = ax+(cx-ax)*(z-az)/(cz-az);
      const y = z < bz ? ax+(bx-ax)*(z-az)/(bz-az) : bx+(cx-bx)*(z-bz)/(cz-bz);
      const l = Math.ceil((Math.min(x,y)-x0)/step-.5);
      const r = Math.ceil((Math.max(x,y)-x0)/step-.5);
      for (let k=j*w+l, last=j*w+r; k<last; k++) data[k]=255;
    }
  }
  const tex = new THREE.DataTexture(data,w,h,THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, rect: new THREE.Vector4(x0,z0,1/(w*step),1/(h*step)) };
}

// Chỉ tạo khi hạ thấp camera. Tile toàn cảnh và cận cảnh có thể chung
// hình học, bộ đệm không giữ mesh và không quét lại theo từng khung.
function theoDoiBo(mat) {
  const ds = new Map(), map = { value: null }, rect = { value: new THREE.Vector4(0,0,0,0) };
  let dirty = false, timed = 0, n = 0;
  mat.onBeforeRender = (renderer, scene, camera, geometry, obj) => {
    if (!ds.has(geometry)) {
      const p = geometry.attributes.position, ix = geometry.index, len = ix?.count ?? p.count;
      if (len%3 || n+len>36000) return;
      const t = new Float32Array(len*2), v = new THREE.Vector3();
      for (let i=0; i<len; i++) {
        v.fromBufferAttribute(p,ix ? ix.getX(i) : i).applyMatrix4(obj.matrixWorld);
        t[i*2] = v.x; t[i*2+1] = v.z;
      }
      n += len;
      ds.set(geometry,t);
      geometry.addEventListener('dispose', function remove() {
        ds.delete(geometry); n -= len; dirty = true;
        geometry.removeEventListener('dispose',remove);
      });
      dirty = true;
      timed = performance.now()+120;
    }
    if (!dirty || camera.isOrthographicCamera || camera.position.y > 1100 || performance.now() < timed) return;
    dirty = false;
    const res = banDoBo([...ds.values()], renderer.capabilities.maxTextureSize >= 2048 ? 2048 : 1024);
    map.value?.dispose();
    map.value = res?.tex ?? null;
    if (res) rect.value.copy(res.rect); else rect.value.set(0,0,0,0);
  };
  mat.addEventListener('dispose', () => { map.value?.dispose(); ds.clear(); });
  return { uBoNuoc: map, uBoRect: rect };
}
function truongSong() {
  if (song) return song;
  const n = 128, a = new Uint8Array(n * n * 4);
  let seed = 397;
  for (let i = 2; i < a.length; i += 4) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    a[i] = seed >>> 24;
    a[i + 1] = (seed >>> 8) & 255;
  }
  const h = (x, y) => a[4 * ((y & 127) * n + (x & 127)) + 2];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (y * n + x);
    a[i] = 128 + Math.round((h(x + 1, y) - h(x - 1, y)) * .49);
    a[i + 1] = 128 + Math.round((h(x, y + 1) - h(x, y - 1)) * .49);
  }
  song = new THREE.DataTexture(a, n, n);
  song.wrapS = song.wrapT = THREE.RepeatWrapping;
  song.magFilter = THREE.LinearFilter;
  song.minFilter = THREE.LinearMipmapLinearFilter;
  song.generateMipmaps = true;
  song.needsUpdate = true;
  return song;
}

const khaiBao = `
  uniform sampler2D uGonNuoc;
  // Xoay hệ trục theo hướng gió. Đổi độ dốc về hệ thế giới sau khi lấy mẫu.
  vec2 gonNuoc(vec2 p, vec2 wind, vec2 scale, float speed, float pixel) {
    mat2 axis = mat2(wind, vec2(-wind.y, wind.x));
    vec2 q = (p * axis - vec2(uTime * speed, 0.0)) * scale;
    float lod = log2(max(1., pixel*scale.x));
    vec2 slope = textureLod(uGonNuoc, q / 128.0, lod).rg - vec2(128.0/255.0);
    return axis * (slope * vec2(1.,.48));
  }
`;

const mauKenh = `
  {
    vec2 p = vWPos.xz;
    float a = texture2D(uGonNuoc, p / (128. * 127.)).b;
    float b = texture2D(uGonNuoc, p / (128. * 32.)).a;
    float cloud = smoothstep(.12,.88,.64*a + .36*b);
    diffuseColor.rgb *= mix(vec3(.66,.84,1.10),vec3(1.48,1.12,.84),cloud);
    diffuseColor.rgb *= mix(vec3(1.),vec3(.63,.81,1.16),uNight);
  }
`;

// Gợn chạy theo mét trong hệ thế giới, liên tục giữa các tile. Mipmap lọc
// theo kích thước điểm ảnh. Bỏ nhóm sóng nhỏ khi camera lùi xa.
const phanChieu = `
  {
    vec2 p = vWPos.xz;
    float pixel = max(fwidth(p.x), fwidth(p.y));
    vec3 up = viewMatrix[1].xyz;
    float surface = smoothstep(.94,.99, dot(normal,up));
    vec2 slope = vec2(0.);
    if (pixel < 3.0) {
      slope += .19 * gonNuoc(p, vec2(.80,.60), vec2(.64,.32), .68, pixel)
               * (1.-smoothstep(.48,3.,pixel));
      if (pixel < 1.0) {
        slope += .24 * gonNuoc(p, vec2(.96,.28), vec2(2.1,.92), .41, pixel)
                 * (1.-smoothstep(.18,1.,pixel));
        slope += .18 * gonNuoc(p, vec2(-.28,.96), vec2(6.8,3.9), .21, pixel)
                 * (1.-smoothstep(.035,.30,pixel));
      }
    }
    slope *= (1.+.44*uRain);
    vec3 wave = normalize(mat3(viewMatrix) * vec3(-slope.x,1.,-slope.y));
    normal = normalize(mix(normal,wave,surface));
    roughnessFactor = mix(roughnessFactor,.26+.10*smoothstep(.25,2.,pixel)+.07*uRain,surface);

    // Phản xạ Fresnel của nước mạnh dần ở góc nhìn sát mặt. Nắng và
    // bóng đổ vẫn do MeshStandardMaterial tính trên pháp tuyến đã gợn.
    vec3 viewDir = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
    float facing = clamp(dot(viewDir,normal),0.,1.);
    float rim = 1. - facing;
    float fresnel = .022 + .978 * rim*rim*rim*rim*rim;
    float altitude = clamp(dot(reflect(-viewDir,normal),up),0.,1.);
    vec3 sky = mix(vec3(.26,.53,.86),vec3(.002,.009,.05),uNight);
    #ifdef USE_FOG
      sky = mix(fogColor,sky,smoothstep(.0,.94,altitude));
    #endif
    diffuseColor.rgb *= 1. - surface * fresnel;
    totalEmissiveRadiance += sky * (surface * fresnel * (.92-.30*uRain));
  }
`;

const venBo = `
    if (uBoRect.z > 0. && pixel < 2.) {
      vec2 uv = (p - uBoRect.xy)*uBoRect.zw;
      vec3 ray = inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      vec2 shift = ray.xz * min(10.,2.3/max(.2,ray.y)) * uBoRect.zw;
      float edge = 1.-textureLod(uBoNuoc,uv,0.).r;
      float bank = 1.-textureLod(uBoNuoc,uv+shift,0.).r;
      float weight = 1.-smoothstep(.55,2.,pixel);
      float shade = max(edge,.68*bank)*weight;
      diffuseColor.rgb *= 1.-shade*vec3(.63,.46,.58);
      totalEmissiveRadiance *= 1.-shade*.91;
      roughnessFactor += .27*shade;
      // Xấp xỉ phản chiếu bằng vị trí gốc cây và đèn trên hai bờ. Dùng
      // bản đồ chiếu sáng có sẵn, không vẽ thêm một cảnh qua gương.
      if (abs(uMucPho) > .001 && surface > .0) {
        vec2 dir = ray.xz/max(ray.y,.16);
        vec2 origin = (p - uVungPho.xy)*uVungPho.zw;
        float strength = weight*surface*abs(uMucPho);
        if (uMucPho < 0.) {
          vec2 stride = dir*uVungPho.zw;
          float crown = textureLod(uPho,origin+stride*7.8,0.).r;
          crown = max(crown,.84*textureLod(uPho,origin+stride*5.3,0.).r);
          crown = max(crown,.68*textureLod(uPho,origin+stride*10.2,0.).r);
          float canopy = smoothstep(.015,.52,crown)*strength;
          diffuseColor.rgb *= mix(vec3(1.),vec3(.47,.70,.51),canopy);
          totalEmissiveRadiance = mix(totalEmissiveRadiance,vec3(.032,.068,.036)*fresnel,canopy*.88);
        } else {
          vec2 hit = origin + dir*(9.2*uVungPho.zw);
          float lamp = textureLod(uPho,hit,0.).r;
          // Thu vệt hắt về tâm đèn để tạo đốm sáng vỡ trên sóng.
          float glint = lamp*lamp*lamp;
          glint *= glint;
          totalEmissiveRadiance += strength*vec3(1.,.57,.20)*(.013*lamp+glint*(.11+1.34*fresnel));
        }
      }
    }
`;

function va(mat, patch, kenh) {
  const bo = kenh ? theoDoiBo(mat) : null;
  return patch(mat, kenh ? 'nuoc-kenh' : 'nuoc-be', {
    clip: kenh,
    fragDecl: khaiBao + (kenh ? khaiBaoPho + 'uniform sampler2D uBoNuoc; uniform vec4 uBoRect;\n' : ''),
    fragColor: kenh ? mauKenh : '',
    fragNormal: kenh ? phanChieu.replace(/}\s*$/, venBo+'}') : phanChieu,
  }, sh => {
    sh.uniforms.uGonNuoc = { value: truongSong() };
    if (bo) Object.assign(sh.uniforms, bo, vetPho);
  });
}

export function nuocThat(patch) {
  const m = new THREE.MeshStandardMaterial({
    color: 0x2e6768, roughness: .24, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  m.name = 'nuoc';
  return va(m, patch, true);
}

// Bể xử lý có màu riêng của từng công đoạn. Giữ nguyên vật liệu gốc,
// hình học và ID, loại trừ bọt, thành bể, lớp lót và các chất liệu khác.
export function opBeNuoc(mesh, patch) {
  const m = mesh.material;
  if (!m?.isMeshStandardMaterial || m.userData.beNuoc ||
    !/^(nuoc_[a-f0-9]{6}|water_(brown|chamber|darkgreen|green|olive|pond))$/.test(m.name)) return;
  m.userData.beNuoc = true;
  va(m, patch, false);
}
