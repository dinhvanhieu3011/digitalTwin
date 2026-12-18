import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { canXuongMau, tachAnh } from '../server/tiles/toan-canh.mjs';
import { matDuongDaDung, cayTrenDuong } from '../server/tiles/cay-trang-tri.mjs';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { locCayTrangTri } from '../src/scene/cay-that.js';
import { toaDoTam, opXuong } from '../src/scene/nha-xuong.js';
import { banDoBo } from '../src/scene/nuoc-that.js';
import { taoVet } from '../src/scene/anh-duong.js';
import { moPhanChieu } from '../src/scene/phan-chieu.js';
import { gzipSync, gunzipSync } from 'node:zlib';

test('Bản đồ phản chiếu nhỏ, đúng CubeUV HDR và bỏ qua khi khác phiên bản Three.js', async () => {
  const bytes = readFileSync(new URL('../src/xem/phong.pmrem', import.meta.url));
  assert.ok(bytes.length < 24000);
  const map = await moPhanChieu(bytes);
  assert.equal(map.mapping, THREE.CubeUVReflectionMapping);
  assert.equal(map.type, THREE.HalfFloatType);
  const { width, height, data } = map.image;
  assert.equal(width, 336);
  assert.equal(height, 256);
  assert.equal(data.length, width * height * 4);
  assert.ok(data.some(v => v > 0x3c00));
  assert.ok(data.every(v => v < 0x7c00));
  map.dispose();
  const other = gunzipSync(bytes);
  other.writeInt16LE(-1);
  assert.equal(await moPhanChieu(gzipSync(other)), null);
});

test('Vách xoay, có nẹp trên dùng chung đỉnh: không kéo lệch vật liệu tường', () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(
    [0,0,0, 280,0,0, 0,22,0, 280,22,0, 0,23,0, .3,23,0], 3));
  g.setIndex([0,1,2, 1,3,2, 2,4,5]);
  g.rotateY(.35);
  const before = g.attributes.position.array.slice();
  toaDoTam(g, false);
  const uv = g.attributes.bmTam;
  assert.deepEqual(g.attributes.position.array, before);
  assert.ok(Math.abs(uv.getZ(2) - 280) < .001);
  assert.equal(uv.getY(2), 22);
  const m = new THREE.MeshStandardMaterial({ name: 'panel_wall', normalMap: new THREE.Texture() });
  const o = new THREE.Mesh(g, m);
  opXuong(o);
  opXuong(o);
  assert.equal(m.normalScale.x, .18);
  assert.equal(g.attributes.bmTam, uv);
});

test('Hai tấm mái có trục riêng và giữ nguyên thứ tự đỉnh, mã chọn', () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(
    [0,0,0, 30,0,0, 30,0,10, 0,0,10, 33,0,0, 33,0,45, 44,0,45, 44,0,0], 3));
  g.setAttribute('_feature_id_0', new THREE.Uint16BufferAttribute([0,0,0,0,1,1,1,1], 1));
  g.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7]);
  const ids = g.attributes._feature_id_0, idx = g.index;
  toaDoTam(g,true);
  assert.equal(g.index, idx);
  assert.equal(g.attributes._feature_id_0, ids);
  assert.equal(g.attributes.bmTam.getZ(0), 30);
  assert.equal(g.attributes.bmTam.getZ(4), 45);
  assert.equal(g.attributes.bmTam.getW(4), 11);
});

test('Bản đồ bờ nước: hai cạnh tiếp giáp không xuất hiện đường nối, viền ngoài trống', () => {
  const {tex} = banDoBo([[0,0, 10,0, 0,10],[10,0, 10,10, 0,10]]);
  const {data,width} = tex.image;
  assert.equal(data.reduce((n,x)=>n+(x===255),0),100);
  for (let i = 3; i < 13; i++) assert.equal(data[i*width+15-i],255);
  assert.equal(data[0],0);
  assert.equal(banDoBo([]),null);
  tex.dispose();
});

test('Vệt sáng theo điểm trong cảnh, giới hạn bộ nhớ cả với khu lớn', () => {
  const pts = [new THREE.Vector3(10,0,10), new THREE.Vector3(2500,0,1200)];
  const size = night => {
    const {tex} = taoVet(pts,night,1024);
    assert.ok(tex.image.width <= 1024 && tex.image.height <= 1024);
    assert.equal(tex.image.data[0],0);
    const n = tex.image.data.reduce((n,x)=>n+Number(x>0),0);
    tex.dispose();
    return n;
  };
  assert.ok(size(true) > size(false));
  assert.equal(taoVet([],true,1024),null);
});

const f = 'data/tiles/songkhoai/v53/cong-trinh/t-0-0-1-1-1.glb';
const duong = 'data/tiles/songkhoai/v53/duong-nuoc';
test('Cây trang trí trên làn xe được ẩn cả thân và tán, không sửa chỉ mục gốc',
  { skip: !existsSync(f) || !existsSync(duong) }, async () => {
    const source = readFileSync(f), io = await getIO();
    const root = (await io.readBinary(source)).getRoot();
    const marked = cayTrenDuong(root, await matDuongDaDung(duong));
    assert.equal(marked.size, 2);
    const data = await tachAnh(source, async () => 'test.jpg', marked);
    const gltf = JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    for (const [id, list] of marked) {
      const node = gltf.nodes[id];
      const p = gltf.meshes[node.mesh].primitives[0];
      assert.match(gltf.materials[p.material].name, /^tree_(trunk|leaf)$/);
      assert.deepEqual(node.extras.boCayTrenDuong, list);
      assert.equal(list.length, 9);
      const g = new THREE.BufferGeometry(), obj = new THREE.Mesh(g);
      obj.userData = node.extras;
      const indices = root.listNodes()[id].getMesh().listPrimitives()[0].getIndices().getArray();
      g.setIndex(new THREE.BufferAttribute(indices, 1));
      const original = indices.slice();
      locCayTrangTri(obj);
      locCayTrangTri(obj);
      assert.deepEqual(indices, original);
      assert.equal(g.index.count, original.length - 60*list.length);
    }
    assert.deepEqual(source, readFileSync(f));
  });

test('CN-XL-08 v53 chỉ thu gọn mẫu trên mặt bằng, không sửa chiều cao, đất, cây và dữ liệu GLB gốc', {skip:!existsSync(f)}, () => {
  const src = readFileSync(f);
  const read = b => JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const bin = b => b.subarray(28+b.readUInt32LE(12));
  const a = read(src), out = canXuongMau(src), b = read(out);
  assert.deepEqual(src,readFileSync(f));
  assert.deepEqual(bin(src),bin(out));
  assert.equal(canXuongMau(out),out);
  assert.deepEqual(a.extensions,b.extensions);
  let count = 0;
  for (let i=0; i<a.nodes.length; i++) {
    const orig = a.nodes[i], neo = b.nodes[i];
    const mat = a.materials[a.meshes[orig.mesh].primitives[0].material];
    if (orig.name !== 'ct-gop-building' && mat.name !== 'khop_lo_san_be_tong') {
      assert.deepEqual(neo,orig); continue;
    }
    assert.ok(neo.scale[0]<orig.scale[0] && neo.scale[2]<orig.scale[2]);
    assert.equal(neo.scale[1],orig.scale[1]);
    assert.equal(neo.translation[1],orig.translation[1]);
    count++;
  }
  assert.ok(count>0);
});
