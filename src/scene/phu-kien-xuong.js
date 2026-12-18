// Phụ kiện minh họa cho các mẫu nhà xưởng của thư viện. Chỉ có ở ô
// chi tiết: toàn cảnh dùng roof_far, không dựng phụ kiện hoặc nạp ảnh.
import * as THREE from 'three';

// Hai tam giác vuông có chung đường chéo tạo thành một mặt chữ nhật.
// Đọc ma trận nút để đổi đỉnh short chuẩn hóa về mét, không sửa GLB.
function cacMat(o, loai) {
  const g = o.geometry, p = g.attributes.position, fid = g.attributes._feature_id_0;
  const ds = [], cho = new Map();
  const diem = i => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrix);
  if (o.matrixAutoUpdate) o.updateMatrix();
  const mai = loai === 'mai';
  for (let t = 0; t + 2 < (g.index?.count ?? p.count); t += 3) {
    const ids = [t, t+1, t+2].map(i => g.index ? g.index.getX(i) : i);
    const v = ids.map(diem), n = THREE.Triangle.getNormal(...v, new THREE.Vector3());
    if (mai ? n.y < .96 : Math.abs(n.y) > .001) continue;
    const lens = v.map((a,i) => a.distanceToSquared(v[(i+1)%3]));
    const k = lens.indexOf(Math.max(...lens));
    const a = v[k], b = v[(k+1)%3], c = v[(k+2)%3];
    const id = fid?.getX(ids[k]) ?? 0;
    const tam = a.clone().lerp(b, .5);
    const key = [id, ...tam.toArray().map(x => Math.round(x*1000)), Math.round(lens[k]*10)].join('/');
    if (!cho.has(key)) { cho.set(key, n); continue; }
    if (cho.get(key).dot(n) < .999) continue;
    cho.delete(key);
    const u = a.clone().sub(c), w = b.clone().sub(c);
    const du = u.length(), dw = w.length();
    if (Math.abs(u.dot(w)) > .002*du*dw) continue;
    if (mai) {
      const x = du >= dw ? u : w, z = du >= dw ? w : u;
      if (x.length() < 42 || z.length() < 19 || Math.abs(x.y) > .05 || tam.y < 5) continue;
      x.normalize();
      // Lấy chiều trùng trục x của shader mái, đặt đúng tim giữa hai ô lấy sáng.
      if ((Math.abs(x.x) > .01 ? x.x : x.z) < 0) x.negate();
      ds.push({ id, tam, ux: x.x, uz: x.z, rong: Math.max(du,dw),
        sau: Math.hypot(z.x,z.z), doc: Math.abs(z.y), n });
    } else {
      const rong = Math.abs(u.y) < .02 ? du : dw;
      const cao = Math.abs(u.y) < .02 ? dw : du;
      if (loai === 'cua' ? rong < 2.8 || cao < 3 : rong < 24 || cao < 6) continue;
      ds.push({ id, tam, ux: n.z, uz: -n.x, rong, cao, n });
    }
  }
  return ds;
}

// Dùng một bộ đỉnh màu, một lệnh vẽ cho mọi phụ kiện trong cùng ô.
const hop = new THREE.BoxGeometry();
const thep = 0x8998a0, sang = 0xd1d8d9, toi = 0x394852, xanh = 0x276681;
function taoLo() {
  const xyz = [], binhPhap = [], rgb = [], ix = [], mau = new THREE.Color();
  const { position: p, normal: n } = hop.attributes;
  function them(f, x, y, z, rong, cao, sau, hex) {
    const { tam, ux, uz } = f, start = xyz.length/3;
    mau.setHex(hex);
    for (let i = 0; i < p.count; i++) {
      const a = x + p.getX(i)*rong, b = z + p.getZ(i)*sau;
      xyz.push(tam.x + a*ux - b*uz, y + cao*p.getY(i), tam.z + a*uz + b*ux);
      binhPhap.push(n.getX(i)*ux - n.getZ(i)*uz, n.getY(i), n.getX(i)*uz + n.getZ(i)*ux);
      rgb.push(mau.r, mau.g, mau.b);
    }
    for (const j of hop.index.array) ix.push(start+j);
  }
  function hinh() {
    if (!ix.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(binhPhap,3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb,3));
    g.setIndex(ix);
    return g;
  }
  return { them, hinh };
}

function thongGio(mai, them) {
  const { rong, sau, doc, n, ux, uz, tam } = mai;
  const y = tam.y + doc/2;
  const day = [];
  if (doc > .2) {
    // Hai dốc gặp nhau tại một đỉnh, chỉ đặt một dãy trên đỉnh chung.
    if (n.x*uz-n.z*ux < .01) return;
    day.push(sau/2);
  } else {
    // Mái phẳng có cụm máy trên dải biên. Chừa trống hai đầu.
    const soNhip = Math.max(1,Math.round(sau/38));
    for (let i=1; i<soNhip-1; i++) {
      const z = ((i+.5)/soNhip-.5)*sau;
      if (Math.abs(z) < .29*sau) day.push(z);
    }
  }
  const so = Math.max(1,Math.floor(rong/54));
  const dai = Math.min(27,rong/so*.53);
  for (const z of day) for (let i=0; i<so; i++) {
    const x = rong*((i+.5)/so-.5);
    // Bệ tôn chống dột, khe hút gió tối, dải lá chớp và nắp nhô ra.
    them(mai,x,y+.1,z,dai+.6,.55,2.9,thep);
    them(mai,x,y+.82,z,dai,.96,2.36,0x1e313a);
    them(mai,x,y+.83,z,dai+.05,.08,2.56,thep);
    them(mai,x,y+1.37,z,dai+.7,.22,3.12,sang);
    for (const j of [-1,0,1]) them(mai,x+j*dai*.46,y+.8,z,.16,1,2.48,thep);
  }
}

function matDung(f, cua, them) {
  const { id, rong, cao, tam, ux, uz, n } = f;
  const dinh = tam.y + cao/2, day = tam.y - cao/2;
  const ds = [];
  for (const o of cua) {
    if (o.id !== id || n.dot(o.n) < .998) continue;
    const d = o.tam.clone().sub(tam), x = d.x*ux + d.z*uz;
    if (Math.abs(x)+o.rong/2 > rong/2 || Math.abs(d.dot(n)) > .4) continue;
    const h = o.tam.y + o.cao/2;
    if (h > dinh-.7 || Math.abs(o.tam.y-o.cao/2-day) > .25) continue;
    ds.push({ x, rong:o.rong });
    // Mái đón tại vị trí cửa thật. Hai trụ chống va có vòng sơn phản quang.
    them(f,x,h+.32,1.37,o.rong+1.64,.24,3.15,thep);
    them(f,x,h+.23,2.94,o.rong+1.67,.45,.13,xanh);
    them(f,x,h+.48,2.94,o.rong+1.7,.06,.17,sang);
    for (const ben of [-1,1]) {
      const a = x + ben*(o.rong/2+.24);
      them(f,a,day+o.cao/2,.18,.38,o.cao,.38,toi);
      them(f,a,h-.13,1.14,.21,.46,2.4,toi);
      them(f,a,day+.64,1.21,.25,1.27,.25,0xe8a324);
      them(f,a,day+.89,1.21,.27,.22,.27,0x312d26);
    }
  }
  // Diềm máng, miệng thu và ống thoát đặt tại nhịp cột, tránh cửa nhập hàng.
  them(f,0,dinh-.14,.24,rong+.53,.42,.55,toi);
  them(f,0,dinh+.09,.42,rong+.53,.10,.22,sang);
  const so = Math.max(1,Math.round(rong/12));
  for (let i=1; i<so; i+=2) {
    const x = rong*(i/so-.5);
    if (ds.some(o => Math.abs(o.x-x)<o.rong/2+1.1)) continue;
    them(f,x,dinh-.58,.31,.65,.55,.55,thep);
    them(f,x,tam.y,.33,.29,cao-.61,.31,0x889eac);
    them(f,x,day+.75,.33,.4,1.48,.39,toi);
  }
}

export function lapPhuKienXuong(scene, mats) {
  // Các nút xuất bản v53 là anh em, cùng hệ tọa độ mét ở nút cha.
  const nhom = new Map();
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const ten = o.material?.name;
    const loai = /^roof_white(?:_m\d+)?$/.test(ten) ? 'mai'
      : ten === 'shutter' ? 'cua' : ten === 'panel_wall' ? 'vach' : null;
    if (!loai) return;
    if (!nhom.has(o.parent)) nhom.set(o.parent, { mai:[], cua:[], vach:[] });
    nhom.get(o.parent)[loai].push(o);
  });
  let soLo = 0;
  for (const [cha, ds] of nhom) {
    if (!ds.mai.length || cha.children.some(o => o.material?.name === 'roof_accessory')) continue;
    const mat = loai => ds[loai].flatMap(o => cacMat(o,loai));
    const mai = mat('mai');
    if (!mai.length) continue;
    const lo = taoLo(), cua = mat('cua');
    for (const f of mai) thongGio(f,lo.them);
    for (const f of mat('vach')) if (mai.some(m => m.id === f.id)) matDung(f,cua,lo.them);
    const hinh = lo.hinh();
    if (!hinh) continue;
    mats.phuKienXuong ??= new THREE.MeshStandardMaterial({
      name:'roof_accessory', vertexColors:true, roughness:.55, metalness:.16,
    });
    const o = new THREE.Mesh(hinh,mats.phuKienXuong);
    o.name = 'ct-gop-building';
    o.userData.xemOwned = true;
    o.receiveShadow = o.castShadow = true;
    o.raycast = () => {}; // xuyên xuống đúng mái/tường có mã công trình của GLB
    cha.add(o);
    soLo++;
  }
  return soLo;
}
