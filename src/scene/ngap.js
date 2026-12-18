import * as T from 'three';
import {bacNuoc} from '../xem/dashboard/cao-do.js';

// Hình học tĩnh theo thứ tự cao độ tăng dần. Kênh luôn ở đầu bộ đệm,
// có màu riêng vì chỉ biết cao trình mặt nước giả định, chưa biết đáy.
export function hinhNgap(kb) {
  const n=kb.tai(kb.max).dinh, p=new Float32Array(n*3), lop=new Uint8Array(n);
  let j=0;
  for (const o of [kb.kenh,...kb.ds]) {
    const k=o.lop==='nuoc' ? 0 : o.lop==='duong' ? 1 : 2;
    const y=((o.cao ?? kb.goc)-kb.goc)/100;
    for (let i=0;i<o.ds.length;i+=6) {
      // Đảo thứ tự trong XZ để mặt tam giác hướng lên, chỉ vẽ mặt trước.
      for (const d of [0,4,2]) {
        p[3*j]=o.ds[i+d]; p[3*j+1]=y; p[3*j+2]=o.ds[i+d+1];
        lop[j++]=k;
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('lop',new T.BufferAttribute(lop,1));
  g.computeBoundingSphere();
  g.boundingSphere.radius+=(kb.max-kb.min)/100;
  return g;
}

function vatLieu() {
  return new T.ShaderMaterial({
    name:'Mực nước giả định',transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2.1,polygonOffsetUnits:-2,
    uniforms:{
      uMuc:{value:0},uGio:{value:0},
      uMau:{value:bacNuoc.slice(1).map(([,c])=>new T.Color(c))},
    },
    vertexShader:`
      attribute float lop;
      uniform float uMuc;
      uniform vec3 uMau[5];
      varying vec2 vXZ;
      varying vec4 vMau;
      void main() {
        vXZ=position.xz;
        float cm=floor((uMuc-position.y)*100.+.5);
        vec3 c=cm<10. ? uMau[0] : cm<30. ? uMau[1] : cm<60. ? uMau[2] : cm<100. ? uMau[3] : uMau[4];
        vMau=lop<.5 ? vec4(.021,.134,.16,.74) : vec4(c,lop<1.5 ? .74 : .64);
        // Giữ nguyên cao trình nước. Bù độ sâu bộ đệm cho phần nâng lớp
        // đường và sân trong GLB khi nước mới phủ vài cm.
        vec4 view=modelViewMatrix*vec4(position.x,uMuc,position.z,1.);
        gl_Position=projectionMatrix*view;
        // duong-that.js đã bù 32 cm cho chiều sâu đường IFC, ngoài 5 cm
        // nâng lớp và tối đa 16 cm làm mượt tuyến ở mối nối giữa các ô.
        // Chiếu phần chênh dọc tia nhìn để góc nghiêng không làm mất
        // ngập nông. Chỉ sửa độ sâu, không dịch toạ độ hay độ sâu báo cáo.
        float lech=(lop<1.5 ? .222 : .18)-.01*cm;
        float duong=lop<1.5 ? .32*viewMatrix[1].z : 0.;
        float bias=lop<.5 ? 0. : max(0.,duong-lech*view.z/max(.2,cameraPosition.y-uMuc));
        vec4 bu=projectionMatrix*(view+vec4(0.,0.,bias,0.));
        if (bu.w>1.) gl_Position.z=bu.z*(gl_Position.w/bu.w);
      }`,
    fragmentShader:`
      uniform float uGio;
      varying vec2 vXZ;
      varying vec4 vMau;
      void main() {
        vec2 w=fwidth(vXZ);
        float gan=1.-smoothstep(.15,1.8,max(w.x,w.y));
        vec3 c=vMau.rgb;
        if (gan>0.) {
          float song=sin(dot(vXZ,vec2(.55,.38))+.37*uGio);
          float s=sin(dot(vXZ,vec2(.48,1.87))+.68*uGio+1.9*song)
                 +sin(dot(vXZ,vec2(-.72,2.63))-uGio+.8*song);
          c+=gan*(.009*s+.024*smoothstep(1.64,1.97,s));
        }
        gl_FragColor=vec4(c,vMau.a);
        #include <colorspace_fragment>
      }`,
  });
}

export function taoMatNgap(scene,kb,muc) {
  const hinh=hinhNgap(kb), mat=vatLieu(), mesh=new T.Mesh(hinh,mat);
  mesh.name='Ngập 3D';
  mesh.renderOrder=12;
  mesh.raycast=()=>{};
  mesh.onBeforeRender=()=>{ mat.uniforms.uGio.value=performance.now()*.001; };
  function datMuc(cm) {
    const o=kb.tai(cm);
    hinh.setDrawRange(0,o.dinh);
    mat.uniforms.uMuc.value=(o.muc-kb.goc)/100;
  }
  datMuc(muc);
  scene.add(mesh);
  return {datMuc, huy() {
    mesh.removeFromParent();
    hinh.dispose();
    mat.dispose();
  }};
}
