import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {tanGan,thanGan} from '../src/scene/cay-that.js';
import {boVia} from '../server/tiles/bo-via.mjs';
import {hinhBoVia,lapBoVia,capNhatBoVia} from '../src/scene/bo-via.js';
import {duLieuVenKe} from '../server/tiles/ven-kenh.mjs';
import {dangKyBo,capNhatVenKenh} from '../src/scene/ven-kenh.js';
import {lapPhuKienXuong} from '../src/scene/phu-kien-xuong.js';

test('Cây gần có đủ cành, bám gốc và giới hạn 200 tam giác cho cả thân lẫn tán',()=>{
  const g=new T.CylinderGeometry(.1,.3,4,5).translate(0,2,0);
  const than=thanGan(g), tan=tanGan(new T.IcosahedronGeometry(1,1));
  than.computeBoundingBox();
  assert.equal(than.boundingBox.min.y,0);
  assert.ok(than.boundingBox.max.x>.6);
  assert.equal((than.index.count+tan.index.count)/3,200);
  assert.ok(than.attributes.normal.array.every(Number.isFinite));
  assert.equal(g.getAttribute('color'),undefined);
});

test('Bó vỉa tránh cạnh chung giữa hai ô, chừa mép kênh và chỉ tạo hình khi đến gần',()=>{
  const a=[0,0,0],b=[12,0,0],c=[12,.1,5],d=[0,.1,5];
  const pho={mepDuong:[['a',[a,b,c]],['b',[a,d,c]]],muc:(_,h)=>h,
    nhua:{tai:(x,z)=>x>=0 && x<=12 && z>=0 && z<=5},mat:{tai:(_,z)=>z<0},he:{tai:()=>true}};
  const ds=[...boVia(pho).values()].flat();
  let n=0;
  for (const r of ds) for (let i=5; i<r.length;i+=5) {
    assert.ok(r[i]===r[i-5] || r[i+1]===500 && r[i-4]===500);
    n++;
  }
  assert.equal(n,3);
  const h=hinhBoVia(ds);
  assert.equal(h.index.count,90);
  assert.ok(h.attributes.normal.array.every(Number.isFinite));
  const g=new T.Group(), mesh=new T.Mesh(new T.PlaneGeometry(1,1));
  g.add(mesh); mesh.userData.boVia=ds;
  const via=lapBoVia(mesh,{}), camera=new T.PerspectiveCamera(), controls={target:new T.Vector3()};
  camera.position.y=900;
  capNhatBoVia({camera,controls});
  assert.ok(!via.visible && !via.geometry.index);
  camera.position.y=50;
  capNhatBoVia({camera,controls});
  assert.ok(via.visible && via.geometry.index.count===90);
  via.geometry.dispose();
});

test('Chỉ bố trí cửa xả D1000 đã thi công đúng bờ và ẩn cảnh quan khi tắt lớp hoặc dỡ ô',()=>{
  const ds=[0,0,0,100,0,3000,0,0,100,0,0];
  const pho={nhua:{tai:(_,z)=>z< -2},mat:{tai:()=>false},he:{tai:()=>false},cao:()=>0};
  const da={l:'cua-xa',s:'da-lam',t:'CuaXa_D1000',v:[15,1]};
  const ven=duLieuVenKe(new Map([['k',ds]]),pho,[da,{...da,s:'chua-lam'},{...da,v:[15,7]},{...da,v:[1,1]}]).get('k');
  assert.deepEqual(ven.xa,[[0,5000]]);
  assert.deepEqual(ven.le,[185]);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(), mesh=new T.Mesh();
  scene.add(mesh); dangKyBo(mesh,ds,ven);
  const cap=bat=>capNhatVenKenh({scene,camera},bat);
  cap(true);
  const nhom=scene.getObjectByName('Cảnh quan ven kênh');
  const [gan,xa,cong]=nhom.children;
  assert.equal(gan.count,10);
  assert.equal(cong.count,1);
  cap(false); assert.equal(nhom.visible,false);
  cap(true); assert.equal(nhom.visible,true);
  camera.position.z=200; cap(true);
  assert.equal(gan.count,0);
  assert.equal(xa.count,10);
  assert.ok(xa.geometry.index.count<=gan.geometry.index.count/5);
  mesh.geometry.dispose(); cap(true);
  assert.equal(nhom.visible,false);
});

test('Phụ kiện chỉ dùng một mesh cho cả ô xưởng, không lặp hoặc che đối tượng chọn',()=>{
  const scene=new T.Group(), mats={};
  function mai(x,ten) {
    const o=new T.Mesh(new T.PlaneGeometry(125,110).rotateX(-Math.PI/2),new T.MeshStandardMaterial({name:ten}));
    o.position.set(x,14,0);
    scene.add(o);
  }
  mai(-300,'roof_far');
  assert.equal(lapPhuKienXuong(scene,mats),0);
  mai(0,'roof_white'); mai(150,'roof_white_m3');
  assert.equal(lapPhuKienXuong(scene,mats),1);
  assert.equal(lapPhuKienXuong(scene,mats),0);
  const phu=scene.children.at(-1);
  assert.ok(phu.userData.xemOwned && phu.geometry.index.count>0);
  phu.geometry.computeBoundingBox();
  assert.ok(phu.geometry.boundingBox.min.x> -65 && phu.geometry.boundingBox.max.x>150);
  const hits=[]; phu.raycast(null,hits);
  assert.equal(hits.length,0);
});
