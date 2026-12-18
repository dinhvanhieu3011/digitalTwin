import * as THREE from 'three';
import { patch } from './materials.js';

// Cao độ minh họa tương đối với nền v53, không thay mực nước hồ sơ.
export const MUC_KENH = -1.6;

// Một tiết diện từ phía đất ra lòng kênh. Viền mũ vát, gờ hắt nước,
// mặt đá nghiêng và chân chìm dưới mực nước. Mái thu lại ở kênh nhỏ.
const tietDien = [
  [-.10,-.46],[-.10,.26],[-.05,.31],[.39,.31],[.44,.26],[.44,.075],
  [.36,.055],[2.64,MUC_KENH-.18],
];

// Mỗi đoạn gồm 2 đỉnh [x,z,pháp tuyến x,z,cao độ bờ] + lý trình, đơn vị cm.
// Tách pháp tuyến tại mỗi nếp gấp, giữ chung vật liệu cho toàn bộ bờ.
export function hinhKe(ds) {
  const xyz=[], uv=[], index=[];
  for (let i=0;i<ds.length;i+=11) {
    const len=Math.hypot(ds[i]-ds[i+5],ds[i+1]-ds[i+6])/100;
    for (let j=1;j<tietDien.length;j++) {
      const n=xyz.length/3, mai=j===tietDien.length-1;
      for (const k of [i,i+5]) {
        const [x,z,dx,dz,h]=ds.slice(k,k+5);
        for (const [d,y] of [tietDien[j-1],tietDien[j]]) {
          xyz.push((x+dx*d)/100, y<MUC_KENH ? y : h/100+y, (z+dz*d)/100);
          uv.push(ds[i+10]/100+(k===i?0:len), mai ? (d-.36)*1.3 : -1);
        }
      }
      index.push(n,n+1,n+2,n+1,n+3,n+2);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Dùng đơn vị mét và lọc theo dấu chân pixel để ron đá không nhấp nháy khi lia.
// Mép ẩm bám theo mực nước ngang, không theo cao độ biến thiên của bờ.
function vatLieuKe() {
  const m=new THREE.MeshStandardMaterial({roughness:.88,side:THREE.DoubleSide});
  m.name='mat_ke_kenh';
  return patch(m,'ke-kenh',{
    vertDecl:'varying vec2 vKe;\n',
    vertMain:'vKe = uv;\n',
    fragDecl:'varying vec2 vKe;\n',
    fragColor:`
    {
      float pixel = max(fwidth(vKe.x), fwidth(vKe.y));
      float gan = 1. - smoothstep(.05,.41,pixel);
      float vet = hash12(floor(vWPos.xz*13.));
      if (vKe.y < 0.) {
        float rach = abs(fract(vKe.x*.5+.5)-.5)*2.;
        float khe = 1.-smoothstep(.008,.018+pixel,rach);
        diffuseColor.rgb *= vec3(.52,.50,.443)*(1.-.52*gan*khe+.13*gan*(vet-.5));
      } else {
        vec2 q = vKe / vec2(.74,.39);
        q.x += .5*mod(floor(q.y),2.);
        float vien = hash12(floor(q));
        vec2 mep = (.5-abs(fract(q)-.5))*vec2(.74,.39);
        float ron = 1.-smoothstep(.003,.025+pixel*.5,min(mep.x,mep.y));
        float cao = vWPos.y - ${MUC_KENH.toFixed(2)};
        float kho = smoothstep(.03,.37,cao+.064*(vien-.5));
        vec3 da = mix(vec3(.073,.099,.071),vec3(.30,.297,.254),kho);
        // Rêu tụ ở mạch đá sát mặt nước, đứt quãng theo chiều dài bờ.
        if (cao < .72 && gan > 0.) {
          float s = vKe.x*.61;
          float dam = mix(hash12(vec2(floor(s),7.)),hash12(vec2(floor(s)+1.,7.)),smoothstep(0.,1.,fract(s)));
          float reu = smoothstep(.39,.78,dam+.24*ron+.15*vien+.23*vet-cao*1.24);
          da = mix(da,vec3(.056,.106,.033)*(.7+.6*vet),gan*reu*.79);
        }
        float bong = .48+.52*smoothstep(.0,.23,vKe.y);
        diffuseColor.rgb *= da*bong*(1.+gan*(.45*(vien-.5)+.16*(vet-.5)-.50*ron));
        // Lỗ thoát nước, viền vữa và vệt ẩm dưới lỗ. Tắt khi lùi xa.
        vec2 ong = vec2(mod(vKe.x,4.44)-2.22,vKe.y-.98);
        float r = length(ong);
        float chay = smoothstep(.0,.18,ong.y) * (1.-smoothstep(.2,1.6,ong.y));
        float am = chay * (1.-smoothstep(.02,.18,abs(ong.x)+.045*vet));
        float vienOng = smoothstep(.061,.077+pixel,r);
        float lo = 1.-smoothstep(.034,.051+pixel,r);
        diffuseColor.rgb *= 1.+(1.-smoothstep(.02,.10,pixel))*(.28*(1.-vienOng)-1.12*lo-.26*am);
      }
    }`,
  });
}

// Mỗi ô nước dùng thêm một mesh tĩnh. Không có thao tác theo từng khung hình.
export function lapKe(nuoc, mats) {
  const ds=nuoc.userData.ke;
  if (!Array.isArray(ds) || ds.length%11) return;
  nuoc.position.y=MUC_KENH-.03;
  nuoc.updateMatrix();
  if (!ds.length) return;
  mats.keKenh ??= vatLieuKe();
  const mesh=new THREE.Mesh(hinhKe(ds),mats.keKenh);
  mesh.name='Kè kênh';
  mesh.receiveShadow=true;
  mesh.userData.xemOwned=true;
  mesh.raycast=()=>{};
  nuoc.parent.add(mesh);
  return mesh;
}
