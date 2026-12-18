// Ánh sáng tại mặt đất. Dùng đúng vị trí cột đèn và thân cây đang hiển thị,
// tránh thêm hàng nghìn đèn động. Một kênh R8, chỉ tạo khi nhìn gần.
import * as THREE from 'three';

const rect = { value: new THREE.Vector4() };
const map = { value: null };
const strength = { value: 0 };
export const vetPho = { uPho: map, uVungPho: rect, uMucPho: strength };
export const khaiBaoPho = 'uniform sampler2D uPho; uniform vec4 uVungPho; uniform float uMucPho;\n';
const done = new WeakSet();

export function phuMatDat(m) {
  if (!m || done.has(m)) return;
  const co = /^(khop_lo_co|grass|mang-xanh)$/.test(m.name);
  if (!co && !/^(duong-ht|khop_lo_duong_noi_bo|duong-noi-bo|khop_lo_san_be_tong|concrete_road|asphalt)$/.test(m.name)) return;
  const orig = m.onBeforeCompile, key = m.customProgramCacheKey();
  done.add(m);
  m.onBeforeCompile = (s, renderer) => {
    orig.call(m, s, renderer);
    Object.assign(s.uniforms, vetPho);
    s.fragmentShader = khaiBaoPho +
      s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (abs(uMucPho) > .001) {
          vec2 uvPho = (${co ? 'vTmW.xz' : 'dtP'} - uVungPho.xy) * uVungPho.zw;
          float lightPho = texture2D(uPho,uvPho).r * uMucPho;
          diffuseColor.rgb *= 1. + min(0.,lightPho)*.52;
          totalEmissiveRadiance += max(0.,lightPho)*vec3(.29,.171,.068);
        }`);
  };
  m.customProgramCacheKey = () => key + '|pho';
}

// Mỗi điểm dùng một đĩa có biên mềm. Để lề trống quanh ảnh để ClampToEdge
// không kéo vệt ra ngoài khu. Chặn kích thước và số mẫu trên mỗi đĩa.
export function taoVet(ds, dem, limit) {
  if (!ds.length) return null;
  const box = new THREE.Box3().setFromPoints(ds).expandByScalar(23);
  const size = box.getSize(new THREE.Vector3());
  const step = Math.max(1.5, size.x/limit, size.z/limit, Math.sqrt(size.x*size.z/1750000));
  if (!Number.isFinite(step)) return null;
  const w = Math.ceil(size.x/step), h = Math.ceil(size.z/step);
  const data = new Uint8Array(w*h);
  const radius = Math.max(1.45, (dem ? 17 : 4.9) / step);
  for (const p of ds) {
    const x = (p.x-box.min.x)/step-.5, z = (p.z-box.min.z)/step-.5;
    for (let j = Math.max(1,Math.ceil(z-radius)); j <= Math.min(h-2,z+radius); j++) {
      for (let i = Math.max(1,Math.ceil(x-radius)); i <= Math.min(w-2,x+radius); i++) {
        const t = Math.max(0,1-((i-x)**2+(j-z)**2)/(radius*radius));
        const off = j*w + i;
        data[off] = Math.max(data[off],Math.round(255*t*t*t));
      }
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, vung: new THREE.Vector4(box.min.x,box.min.z,1/(w*step),1/(h*step)) };
}

let dirtyAt = 0, demCu;
export function doiLopPho() { dirtyAt = performance.now() + 180; }

export function capNhatPho(stage, night) {
  const { camera, controls } = stage;
  const d = camera.position.distanceTo(controls.target);
  strength.value = 0;
  if (camera.isOrthographicCamera || d >= 1900) return;
  const dem = night > .5;
  if (demCu !== dem || (dirtyAt && performance.now() >= dirtyAt)) {
    // Khung trước đã cập nhật matrixWorld. Chỉ thu thập mesh đang hiện.
    const ds = [], mat = new THREE.Matrix4();
    stage.scene.traverseVisible(o => {
      if (!o.isInstancedMesh || o.material.name !== (dem ? 'den' : 'cay')) return;
      if (!dem && !o.instanceColor) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, mat);
        ds.push(new THREE.Vector3().setFromMatrixPosition(mat.premultiply(o.matrixWorld)));
      }
    });
    const data = taoVet(ds, dem, Math.min(2048, stage.renderer.capabilities.maxTextureSize));
    map.value?.dispose();
    map.value = data?.tex ?? null;
    if (data) rect.value.copy(data.vung);
    dirtyAt = 0;
    demCu = dem;
  }
  if (map.value) strength.value = (night*2-1) * THREE.MathUtils.smoothstep(1900-d,0,850);
}
