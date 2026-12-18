import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {matNgap} from '../server/tiles/mat-ngap.mjs';
import {kichBanNgap,doSau,traNgap} from '../src/xem/ngap.js';
import {taoMatNgap} from '../src/scene/ngap.js';

const vuong=(a,b)=>[a,0,b,0,b,10, a,0,b,10,a,10];
// Đường trùng kênh tại x=3..4. Lô chồng cả hai. Mảnh đường không có Z
// ở giữa lô không được lấy cao độ lô để tính ngập.
const data={rev:53,caoDoGoc:2.1,
  duong:[{cao:187,ds:vuong(0,4)},{cao:null,ds:vuong(7,8)},{cao:516,ds:vuong(12,13)}],
  nuoc:[[[[3,0],[6,0],[6,10],[3,10],[3,0]]]],
  lo:[{ma:'CN-A',cao:210,ds:vuong(0,10)},{ma:'CX',cao:205,ds:vuong(10,12)}]};
const kb=kichBanNgap(matNgap(data));
const diem=(x,muc=220,z=4)=>traNgap(kb,muc,new T.Ray(new T.Vector3(x,10,z),new T.Vector3(0,-1,0)));

test('Ngập 3D phân biệt chưa ngập, ngang mốc, nước nông và khoảng không có Z',()=>{
  assert.equal(doSau(187,180),0);
  assert.equal(doSau(187,187),0);
  assert.equal(doSau(187,188),1);
  assert.equal(doSau(187,220),33);
  assert.equal(doSau(null,220),null);
  assert.equal(doSau(NaN,220),null);
  assert.equal(kb.goc,210);
  assert.equal(kb.thap.cao,187);
  assert.equal(kb.cao.cao,516);
  assert.equal(kb.tai(187).duong,0);
  assert.equal(kb.tai(188).duong,40);
  assert.equal(kb.tai(210).soLo,0);
  assert.equal(kb.tai(211).soLo,1);
  assert.equal(kb.tai(530).duong,50);
  assert.equal(kb.tai(-10).muc,kb.min);
  assert.equal(kb.tai(1e5).muc,kb.max);
});

test('Đúng thứ tự ưu tiên đường, kênh, lô và thiếu cao độ khi bấm trực tiếp lên cảnh',()=>{
  assert.equal(diem(3.6).cao,187);
  assert.equal(diem(4.5).lop,'nuoc');
  assert.equal(diem(4.5).cao,null);
  assert.equal(diem(6.5).ma,'CN-A');
  assert.equal(diem(7.5).cao,null);
  assert.equal(diem(7.5).lop,'duong');
  assert.equal(diem(9.5).cao,210);
  assert.equal(diem(10.5).cao,205);
  assert.equal(diem(13.5).lop,'trong');
  assert.equal(traNgap(kb,220,new T.Ray(new T.Vector3(),new T.Vector3(0,1,0))),null);
  const hit=traNgap(kb,220,new T.Ray(new T.Vector3(0,10,1),new T.Vector3(1,-1,0).normalize()));
  assert.ok(Math.abs(hit.x-9.9)<.00001);
  assert.equal(hit.ma,'CN-A');
});

test('Cắt sạch vùng chồng, kể cả lỗ kênh và các mảnh đường chồng nhau',()=>{
  const d=matNgap({...data,duong:[{cao:187,ds:vuong(0,4)},{cao:207,ds:vuong(3,5)}],
    nuoc:[[[[5,0],[10,0],[10,10],[5,10],[5,0]],[[6,2],[6,5],[8,5],[8,2],[6,2]]]]});
  const s=kichBanNgap(d);
  assert.equal(s.tai(200).duong,30);
  assert.equal(s.tai(215).duong,50);
  const o=traNgap(s,220,new T.Ray(new T.Vector3(7,10,3),new T.Vector3(0,-1,0)));
  assert.equal(o.ma,'CN-A');
  assert.equal(o.cao,210);
});

test('Mọi mức nước dùng lại đúng một mesh, một bộ đệm và một vật liệu, giải phóng khi thoát',()=>{
  const scene=new T.Scene(), lop=taoMatNgap(scene,kb,kb.min);
  const [o]=scene.children, g=o.geometry, mat=o.material, p=g.attributes.position;
  const truoc=p.array.slice();
  let n=0,dispose=0;
  g.addEventListener('dispose',()=>dispose++);
  mat.addEventListener('dispose',()=>dispose++);
  assert.equal(g.drawRange.count,kb.kenh.ds.length/2);
  for(let i=kb.min;i<=kb.max;i++) {
    lop.datMuc(i);
    assert.equal(mat.uniforms.uMuc.value,(i-210)/100);
    assert.ok(g.drawRange.count>=n);
    n=g.drawRange.count;
  }
  assert.equal(n,p.count);
  assert.equal(scene.children.length,1);
  assert.equal(o.geometry,g);
  assert.equal(o.material,mat);
  assert.equal(g.attributes.position,p);
  assert.deepEqual(p.array,truoc);
  assert.equal(p.version,0);
  lop.datMuc(187);
  assert.equal(g.drawRange.count,kb.kenh.ds.length/2);
  lop.huy();
  assert.equal(scene.children.length,0);
  assert.equal(dispose,2);
});
