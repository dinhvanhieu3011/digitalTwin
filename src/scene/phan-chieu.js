import * as THREE from 'three';

// Cùng bố cục CubeUV và độ sáng tuyến tính của PMREMGenerator trong Stage.
// Chỉ chứa ánh sáng môi trường cố định. Mặt trời, bóng và sóng vẫn là động.
export async function moPhanChieu(bytes) {
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
  const values = new Int16Array(await new Response(stream).arrayBuffer());
  const w = 336, h = 256;
  if (values[0] !== Number(THREE.REVISION) || values.length !== w*h+1) return null;
  const data = new Uint16Array(w*h*4);
  for (let i=0, q=0; i<w*h; i++) {
    q += values[i+1];
    data[i*4] = data[i*4+1] = data[i*4+2] = q << 6;
    data[i*4+3] = 0x3c00; // 1.0 FP16
  }
  const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  map.mapping = THREE.CubeUVReflectionMapping;
  map.colorSpace = THREE.LinearSRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
