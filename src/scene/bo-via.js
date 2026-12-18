import * as THREE from 'three';
import { patch } from './materials.js';
import { khaiBaoPho, vetPho } from './anh-duong.js';

// Tiết diện (khoảng cách ra phía hè, cao tương đối với nhựa), mét.
// Rãnh sát lề, mặt đứng, góc vát, đỉnh bó vỉa rồi chân chìm phía đất.
const tietDien = [
  [-.22,.014], [0,.014], [.015,.145], [.055,.185], [.235,.185], [.24,-.07],
];

// Một lần dựng cho tất cả các dải trong ô. Đỉnh tại chỗ đổi tiết diện
// có pháp tuyến riêng để góc vát bắt sáng khác mặt đứng và mặt trên.
export function hinhBoVia(ds, g = new THREE.BufferGeometry()) {
  const n = ds.reduce((s,r) => s+r.length/5-1,0)*(tietDien.length-1);
  const xyz = new Float32Array(12*n), uv = new Float32Array(8*n);
  const ix = n*4 < 65536 ? new Uint16Array(6*n) : new Uint32Array(6*n);
  let v = 0, k = 0;
  for (const r of ds) {
    let s = 0;
    for (let i = 5; i < r.length; i += 5) {
      const dai = Math.hypot(r[i]-r[i-5],r[i+1]-r[i-4])/100;
      for (let j = 0; j+1 < tietDien.length; j++) {
        const start = v;
        for (let o = i-5; o <= i; o += 5) {
          for (let a = j; a <= j+1; a++) {
            const [d,h] = tietDien[a];
            xyz[v*3] = (r[o]+r[o+3]*d)/100;
            xyz[v*3+1] = r[o+2]/100+h;
            xyz[v*3+2] = (r[o+1]+r[o+4]*d)/100;
            uv[v*2] = o === i ? s+dai : s;
            uv[v*2+1] = d;
            v++;
          }
        }
        ix[k++] = start; ix[k++] = start+2; ix[k++] = start+1;
        ix[k++] = start+1; ix[k++] = start+2; ix[k++] = start+3;
      }
      s += dai;
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(xyz,3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv,2));
  g.setIndex(new THREE.BufferAttribute(ix,1));
  g.computeVertexNormals();
  return g;
}

function vatLieuBoVia() {
  const m = new THREE.MeshStandardMaterial({
    name: 'mat_bo_via', roughness: .91,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return patch(m, 'bo-via', {
    vertDecl: 'varying vec2 vVia;\n',
    vertMain: 'vVia = uv;\n',
    fragDecl: khaiBaoPho+'varying vec2 vVia;\n',
    fragColor: `
    {
      float s = vVia.x, d = vVia.y;
      float pixel = max(.002,fwidth(s));
      float gan = 1.-smoothstep(.055,.33,pixel);
      float noi = abs(fract(s+.5)-.5);
      float khe = 1.-smoothstep(.004,.016+.5*pixel,noi);
      float hat = hash13(floor(vWPos*34.))-.5;
      float tam = hash12(vec2(floor(s),19.))-.5;
      vec3 mau = vec3(.54,.512,.47)*(1.+gan*(.15*tam+.18*hat-.52*khe));
      if (d < 0.) {
        // Mương bê tông sát mặt nhựa và song chắn rác. Lọc theo
        // kích thước pixel để mất vạch nhỏ khi lùi máy.
        mau = vec3(.19,.183,.17)*(.43+.57*smoothstep(.0,.19,-d));
        float x = mod(s,18.)-9.;
        float khung = max(abs(x)-.34,abs(d+.11)-.083);
        float song = smoothstep(.013,.02,abs(fract(x/.055+.5)-.5)*.055);
        float cat = 1.-smoothstep(-.025,-.017,khung);
        vec3 gang = vec3(.095,.091,.084)*(1.-cat*.88*song);
        mau = mix(mau,gang,(1.-smoothstep(-.008,.0,khung))*gan);
      }
      diffuseColor.rgb *= mau;
    }`,
    fragEmissive: `
    if (uMucPho > .0) {
      vec2 uvLe = (vWPos.xz - uVungPho.xy) * uVungPho.zw;
      totalEmissiveRadiance += texture2D(uPho,uvLe).r*uMucPho*vec3(.29,.171,.068);
    }`,
  }, sh => {
    Object.assign(sh.uniforms,vetPho);
    // Đồng bộ với độ sâu của duong-ht trong duong-that.js. Không
    // dịch tọa độ thế giới hay kéo chân bó vỉa khỏi mặt đường.
    sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', `
      if (!isOrthographic) {
        vec4 leRaise = projectionMatrix * (mvPosition + viewMatrix[1] * .32);
        if (leRaise.w > 1.) gl_Position.z = leRaise.z * (gl_Position.w / leRaise.w);
      }
      #include <logdepthbuf_vertex>`);
  });
}

// Chỉ cấp bộ đệm đỉnh khi camera đến gần. Mesh rỗng có sẵn để
// ngam.js có thể đồng bộ độ mờ trước khi người xem phóng to.
const cacO = new Map(), hop = new THREE.Box3(), viTri = new THREE.Vector3();
let canTinh = true;
export function lapBoVia(mesh, mats) {
  const ds = mesh.userData.boVia;
  if (!Array.isArray(ds) || !ds.length || cacO.has(mesh) ||
      !ds.every(r => Array.isArray(r) && r.length >= 10 && !(r.length%5))) return;
  mats.boVia ??= vatLieuBoVia();
  const g = new THREE.BufferGeometry();
  const via = new THREE.Mesh(g,mats.boVia);
  via.name = 'Bó vỉa';
  via.receiveShadow = true;
  via.visible = false;
  via.raycast = () => {};
  via.userData.xemOwned = true;
  mesh.parent.add(via);
  cacO.set(mesh,via);
  canTinh = true;
  // main.js dispose các geometry xemOwned khi dỡ tile.
  g.addEventListener('dispose', () => cacO.delete(mesh));
  return via;
}

let dangGan = false;
export function capNhatBoVia({camera,controls}) {
  const gan = camera.isPerspectiveCamera && camera.position.distanceToSquared(controls.target) < 640**2;
  if (!gan && !dangGan) return;
  if (gan && dangGan && !canTinh && viTri.distanceToSquared(camera.position)<6**2) return;
  viTri.copy(camera.position);
  canTinh = false;
  dangGan = gan;
  for (const [mesh,via] of cacO) {
    if (!gan) { via.visible = false; continue; }
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    hop.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    via.visible = hop.distanceToPoint(camera.position) < (via.visible ? 405 : 350);
    if (via.visible && !via.geometry.index) hinhBoVia(mesh.userData.boVia,via.geometry);
  }
}
