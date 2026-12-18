import test from 'node:test';
import assert from 'node:assert/strict';
import {hoGaMua,matNhua,zThietKe} from '../server/tiles/cao-do.mjs';
import {phanTich,traCaoDo,chenh,mau,mauTrong} from '../src/xem/dashboard/cao-do.js';

test('Khử đúng độ nâng hiển thị, không biến nền mặc định hoặc thiếu Z thành cao độ',()=>{
  assert.equal(zThietKe(-.1785,.05,2.1),187);
  assert.equal(zThietKe(3.112,.05,2.1),516);
  assert.equal(zThietKe(.365,.15,2.1),232);
  assert.equal(zThietKe(.150000001,.15,2.1),null);
  assert.equal(zThietKe(.149,.15,2.1,.003),null);
  assert.equal(zThietKe(.08,.05,null),null);
  assert.equal(zThietKe(NaN,.05,2.1),null);
});

test('Mặt hố ga chỉ lấy zMat của hệ thoát mưa và đổi dấu tọa độ Bắc',()=>{
  const ga={v:[12,50,-8],b:'thoat-mua',l:'ho-ga',k:'a',s:'da-lam'};
  const ds=hoGaMua([ga,{...ga,k:'b'},{...ga,l:'cua-xa'},{...ga,b:'thoat-thai'}],{a:{zMat:2.116}});
  assert.deepEqual(ds,[{x:12,z:-50,cao:212,tt:'da-lam'}]);
});

test('So mực nước tĩnh theo cm, tách mặt thiếu dữ liệu, mốc bằng nhau và mực nước tắt',()=>{
  assert.equal(chenh(187,210),23);
  assert.equal(chenh(516,210),-306);
  assert.equal(chenh(210,210),0);
  assert.equal(chenh(null,210),null);
  assert.equal(chenh(187,null),null);
  assert.equal(mau(null,210),mauTrong);
  assert.notEqual(mau(209,210),mau(210,210));
});

test('Tra theo tam giác, tôn trọng kênh, khoảng trống và thứ tự lớp, chỉ xếp cực trị mặt đường',()=>{
  const duong=matNhua([['a',[[0,.15,0],[0,.15,2],[2,.15,0]]],['b',[[5,.4,5],[7,.4,5],[5,.4,7]]],
    ['c',[[5,.05,1],[7,.05,1],[5,.05,3]]]],2.1);
  const data=phanTich({duong,lo:[{ma:'A',cao:320,ds:[0,0,10,0,0,10]}],
    nuoc:[[[[2,2],[4,2],[4,4],[2,4]]]],ga:[{x:1,z:.5,cao:170}]});
  assert.deepEqual(data.moc.map(o=>o.cao),[220,245]);
  const lay=(x,z,hien=true,r=0)=>traCaoDo(data,x,z,hien,r);
  assert.equal(lay(1,.5).cao,220);
  assert.equal(lay(1,.5,true,1).cao,170);
  assert.equal(lay(3,3).lop,'nuoc');
  assert.equal(lay(3,3).cao,null);
  assert.equal(lay(5.1,1.1).cao,null);
  assert.equal(lay(4,1).cao,320);
  assert.equal(lay(4,1,false).cao,null);
  assert.equal(lay(9,9).lop,'trong');
  for (const o of data.moc) assert.equal(lay(o.x,o.z).cao,o.cao);
});

test('Định vị lô tránh mặt đường và kênh phủ lên vị trí đại diện',()=>{
  const road=[0,0,10,0,0,10];
  const d=phanTich({duong:[{cao:205,ds:road}],ga:[],
    nuoc:[[[[10,0],[13,0],[13,3],[10,3]]]],
    lo:[{ma:'CN-A',cao:220,ds:[...road,20,0,22,0,20,2]},{ma:'B',cao:215,ds:[10,0,12,0,10,2]}]});
  const a=d.lo.find(o=>o.ma==='CN-A');
  assert.ok(a.x>20 && !a.biChe);
  assert.equal(traCaoDo(d,a.x,a.z,true,0).ma,'CN-A');
  assert.ok(d.lo.find(o=>o.ma==='B').biChe);
});
