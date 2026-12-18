import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import pc from 'polygon-clipping';
import { taoPho, datTru, lapBo, lienMach, kheNuoc } from '../server/tiles/pho.mjs';
import { truBim } from '../server/tiles/tru-bim.mjs';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { lapKe, MUC_KENH } from '../src/scene/ke-kenh.js';
import { canTru, dangKyTru, capNhatTru, chanTru } from '../src/scene/tru-den.js';
import { lapTinHieu } from '../src/scene/tru-tin-hieu.js';

test('Không xây bờ giữa hai tile chồng nhau, mái kè chìm qua mặt nước', () => {
  const nuoc=pc.union([[[0,0],[14,0],[14,12],[0,12]]],[[[10,0],[24,0],[24,12],[10,12]]]);
  const ds=[];
  lapBo(nuoc,()=>true,()=>.1,(_,doan)=>ds.push(...doan));
  assert.equal(ds.length,4*11);
  const group=new T.Group(), mesh=new T.Mesh();
  group.add(mesh);
  assert.equal(lapKe(mesh,{}),undefined);
  assert.equal(mesh.position.y,0);
  mesh.userData.ke=ds;
  const ke=lapKe(mesh,{});
  assert.ok(Math.abs(mesh.position.y+.03-MUC_KENH)<1e-6 && MUC_KENH<0);
  ke.geometry.computeBoundingBox();
  const {min,max}=ke.geometry.boundingBox;
  assert.ok(min.y<MUC_KENH && max.y>.3);
  assert.ok(ke.userData.xemOwned && ke.receiveShadow && !ke.castShadow);
  assert.ok(ke.geometry.attributes.normal.array.every(Number.isFinite));
});

test('Khép khe giữa hai mảnh nước, giữ đảo và diện tích mặt vá', () => {
  const goc=[[[[0,0],[60,0],[60,20],[0,20],[0,0]],
    [[3,3],[3,3.3],[10,3.3],[10,3],[3,3]], [[30,5],[30,15],[40,15],[40,5],[30,5]]]];
  const nuoc=lienMach(goc);
  assert.equal(nuoc[0].length,2);
  assert.deepEqual(nuoc[0][1],goc[0][2]);
  const va=kheNuoc(nuoc,goc,()=>'A').get('A');
  assert.equal(va.length,6);
  let s=0;
  for (let i=0;i<va.length;i+=3) s+=va[i+1].clone().sub(va[i]).cross(va[i+2].clone().sub(va[i]))*.5;
  assert.ok(Math.abs(s+2.1)<1e-6);
});

test('Trụ đèn giữ tâm tra cứu, dùng chung mẫu gần và trả về hình xa khi dỡ', () => {
  const g=new T.BoxGeometry(2,12,.3), p=g.attributes.position;
  g.setAttribute('aLamp',new T.Uint8BufferAttribute(Array.from({length:p.count},(_,i)=>+(p.getY(i)>0 && p.getX(i)>0)),1));
  const group=new T.Group(), m=new T.Matrix4(), mat=new T.MeshStandardMaterial();
  const tao=()=>{
    const lamp=new T.InstancedMesh(g,mat,1);
    group.add(lamp);
    lamp.setMatrixAt(0,m.makeTranslation(4,6,7));
    lamp.userData.dichTru=[[125,50,-200]];
    canTru(lamp,{});
    canTru(lamp,{});
    lamp.getMatrixAt(0,m);
    assert.deepEqual(m.elements.slice(12,15),[5.25,6.5,5]);
    assert.deepEqual(lamp.userData.tamGoc,[[4,-7]]);
    dangKyTru(lamp);
    return lamp;
  };
  const a=tao(), b=tao();
  assert.deepEqual(chanTru([4,-7,0],2),[5.25,-5,2.5]);
  const stage={camera:new T.PerspectiveCamera(),controls:{target:new T.Vector3()},sun:{shadow:{}}};
  capNhatTru(stage);
  assert.notEqual(a.geometry,g);
  assert.equal(a.geometry,b.geometry);
  assert.ok(a.geometry.attributes.aLamp.array.includes(1));
  let freed=0;
  a.geometry.addEventListener('dispose',()=>freed++);
  a.dispose();
  assert.equal(freed,0);
  stage.camera.position.z=1000;
  capNhatTru(stage);
  assert.equal(b.geometry,g);
  b.dispose();
  assert.equal(freed,1);
});

test('Đèn tín hiệu chỉ thêm một nhóm bản sao và giữ cảnh nguồn khi không có chỉ dẫn', () => {
  const sc=new T.Group(), mats={};
  assert.equal(lapTinHieu(sc,mats),undefined);
  sc.userData.truTinHieu=[[1,.15,3,0],[4,.2,5,Math.PI/2]];
  const den=lapTinHieu(sc,mats);
  lapTinHieu(sc,mats);
  assert.equal(sc.children.length,1);
  assert.equal(den.count,2);
  const {aLed,position}=den.geometry.attributes;
  let sang=0;
  for (let i=0;i<aLed.count;i++) if (aLed.getX(i)) {
    assert.ok(position.getX(i)<0);
    sang++;
  }
  assert.ok(sang);
  den.dispose();
});

const dir=fileURLToPath(new URL('../data/tiles/songkhoai/v53/',import.meta.url));
const files=layer=>readdirSync(dir+layer).filter(n=>n.endsWith('.glb')).sort().map(n=>[n,readFileSync(dir+layer+'/'+n)]);
const taiSan=()=>JSON.parse(readFileSync(dir+'tai-san/danh-muc.json','utf8')).taiSan;
test('Sông Khoai v53: chân trụ trên đất hoặc đảo, cần đèn vươn qua đường, không nằm trên hào',
  {skip:!existsSync(dir)},async()=>{
    const pho=taoPho();
    for (const layer of ['duong-nuoc','cay-den','mat-phang']) await pho.docLop(files(layer));
    datTru(pho,taiSan().filter(m=>m.v && ['tru-cuu-hoa','cot','tu-dien','rmu','tba'].includes(m.l))
      .map(({v})=>({x:v[0],z:-v[1]})));
    let den=0, dao=0;
    for (const o of pho.den) for (const [i,p] of o.ds.entries()) {
      const [dx,dy,dz,...de]=o.doi[i], x=p.x+dx/100, z=p.z+dz/100;
      assert.ok(!pho.mat.tai(x,z));
      assert.equal(!!pho.nhua.tai(x,z),!!de.length);
      assert.ok(Math.hypot(dx,dz)<431);
      assert.ok(Math.abs(p.h+dy/100-pho.cao(x,z)-(de.length ? .22 : 0))<.006);
      den++;
      if (de.length) dao++;
    }
    assert.equal(den,1074);
    assert.equal(dao,21);
    const tin=[...pho.tinHieu.values()].flatMap(o=>o.viTri);
    assert.equal(tin.length,23);
    for (const [x,h,z,t] of tin) {
      assert.ok(!pho.mat.tai(x,z) && !pho.nhua.tai(x,z));
      assert.ok(Math.abs(h-pho.cao(x,z))<.006);
      for (const d of [0,4,8]) assert.ok(pho.nhua.tai(x-3.78*Math.sin(t)-d*Math.cos(t),z-3.78*Math.cos(t)+d*Math.sin(t)));
    }
  });

test('Sông Khoai v53: chi tiết BIM chỉ tải khi đến gần và giữ bảng thuộc tính GLB', {skip:!existsSync(dir)},async()=>{
  const nguon=files('thiet-bi'), layers=new Map([['thiet-bi',nguon]]), chiTiet=new Map();
  await truBim(dir,2.1,layers,taiSan(),async buf=>{
    const url='/assets/'+chiTiet.size+'.glb';
    chiTiet.set(url,buf);
    return url;
  });
  const packed=new Map(layers.get('thiet-bi')), io=await getIO();
  const ds=[];
  function duyet(t) {
    if (t.content && t.children?.length) ds.push(t);
    else t.children?.forEach(duyet);
  }
  duyet(JSON.parse(packed.get('tileset.json')).root);
  assert.ok(ds.length>0);
  for (const t of ds) {
    assert.equal(t.refine,'REPLACE');
    const doc=async buf=>(await io.readBinary(buf)).getRoot();
    const xa=await doc(packed.get(t.content.uri)), gan=await doc(chiTiet.get(t.children[0].content.uri));
    const ma=r=>r.getExtension('EXT_structural_metadata').listPropertyTables()[0].getProperty('ma').getValues();
    assert.deepEqual(ma(xa),ma(gan));
    const prim=r=>r.listMeshes()[0].listPrimitives()[0];
    assert.ok(prim(gan).getIndices().getCount()>prim(xa).getIndices().getCount());
    const ids=r=>new Set(prim(r).getAttribute('_FEATURE_ID_0').getArray());
    assert.deepEqual(ids(xa),ids(gan));
  }
});
