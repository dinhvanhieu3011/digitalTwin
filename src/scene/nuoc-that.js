// Kênh và bể dùng chung một ảnh nhiễu tuần hoàn sinh tại chỗ (64 KiB, chưa tính mipmap).
// RG = độ dốc lấy từ cùng một trường cao độ, BA = màu nước ở hai tỷ lệ lớn.
// Tạo khi biên dịch vật liệu đầu tiên. Không tải ảnh, thêm mặt phản chiếu hay vẽ lại cảnh.
import * as THREE from 'three';

let song;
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
    roughnessFactor = mix(roughnessFactor,.22+.12*smoothstep(.25,2.,pixel)+.07*uRain,surface);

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

function va(mat, patch, kenh) {
  return patch(mat, kenh ? 'nuoc-kenh' : 'nuoc-be', {
    clip: kenh, fragDecl: khaiBao, fragColor: kenh ? mauKenh : '', fragNormal: phanChieu,
  }, sh => { sh.uniforms.uGonNuoc = { value: truongSong() }; });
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
