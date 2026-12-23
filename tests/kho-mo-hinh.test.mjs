// Mô hình 3D (spec mục 19.4): đọc OBJ, glTF; phép đặt; ba mức chi tiết.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import draco3d from 'draco3dgltf';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { docObj } from '../server/kho/doc-obj.mjs';
import { hopDat, maTranDat, maTranCanh } from '../server/kho/dat-mo-hinh.mjs';
import { dungMuc } from '../server/kho/mo-hinh.mjs';
import { docMoHinh, laMoHinh } from '../server/quan-tri/doc-mo-hinh.mjs';
import { goiZip, objHop } from './helpers/mo-hinh-mau.mjs';

const chu = s => [Buffer.from(s)], tron = (v, k = 100) => Math.round(v * k) / k;
async function ghi(t, ten, nd) { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'mo-hinh-')); t.after(() => fs.rm(d, { recursive: true, force: true })); const f = path.join(d, ten); await fs.writeFile(f, nd); return f; }

test('OBJ: mặt nhiều cạnh, lõm, chỉ số âm, v/vt/vn, nhiều vật liệu, dòng nối, màu đỉnh', () => {
  const r = docObj(chu(`# thử
mtllib nha.mtl
v 0 0 0
v 4 0 0
v 4 4 0
v 2 1 0
v 0 4 0
usemtl tuong
f 1 2 3 4 5
v 0 0 9 1 0 0
v 1 0 9 1 0 0
v 0 1 9 1 0 0
vt 0 0
vt 1 0
vt 0 1
usemtl mai
f -3/1 -2/2 \\
 -1/3
l 1 2
`));
  assert.deepEqual([r.mtl, r.soTamGiac, r.hop], [['nha.mtl'], 4, [0, 0, 0, 4, 4, 9]]);
  assert.deepEqual(r.phan.map(p => [p.vatLieu, p.chiSo.length / 3, !!p.uv, !!p.mau]), [['tuong', 3, false, false], ['mai', 1, true, true]]);
  const dt = p => { let s = 0; for (let i = 0; i < p.chiSo.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => p.viTri.subarray(p.chiSo[i + k] * 3, p.chiSo[i + k] * 3 + 3)); s += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; } return s; };
  assert.equal(tron(dt(r.phan[0])), 10, 'mặt lõm: diện tích đúng, không tràn ra ngoài');
});

test('OBJ có toạ độ lớn (VN-2000): không mất độ chính xác khi đưa về gốc; tệp hỏng báo đúng dòng', () => {
  const r = docObj(chu('v 403900.123 2320500.456 5.5\nv 403910.123 2320500.456 5.5\nv 403910.123 2320507.456 12.25\nf 1 2 3\n'));
  assert.deepEqual(r.hop.map(v => tron(v, 1000)), [403900.123, 2320500.456, 5.5, 403910.123, 2320507.456, 12.25]);
  assert.deepEqual([...r.phan[0].viTri].map(v => tron(v, 1000)), [-5, -3.5, -3.375, 5, -3.5, -3.375, 5, 3.5, 3.375], 'đỉnh tính từ tâm hộp bao');
  assert.deepEqual(docObj(chu('v 0 0 0\nv 5 5 5\nv 6 5 5\nv 6 6 5\nf 2 3 4\n')).hop, [5, 5, 5, 6, 6, 5], 'đỉnh không mặt nào dùng thì không tính vào hộp bao');
  assert.throws(() => docObj(chu('v 1 2 3\nv 1 2 x\nf 1 2 3\n')), /dòng 2: toạ độ không phải là số/);
  assert.throws(() => docObj(chu('v 1 2 3\nf 1 2 3\n')), /dòng 2: mặt dùng đỉnh số 2, tệp mới có 1 đỉnh/);
  assert.throws(() => docObj(chu('v 1 2 3\n')), /không có mặt nào/);
  assert.throws(() => docObj(chu(objHop(1, 1, 1)), { toiDa: 5 }), /quá 5 tam giác/);
});

test('phép đặt: đáy chạm đúng độ cao, tâm đáy đúng điểm; xoay theo la bàn; lật trục; đổi cỡ', () => {
  const hop = [-2, 0, -5, 2, 3, 5]; // rộng 4 (Đông), cao 3, dài 10 (trước −Z, sau +Z)
  const h = d => hopDat(hop, { vt: [100, 200, 7], ...d }).map(v => tron(v));
  assert.deepEqual(h({}), [98, 195, 102, 205, 7, 10]);
  assert.deepEqual(h({ huong: 90 }), [95, 198, 105, 202, 7, 10], 'quay về Đông');
  assert.deepEqual(h({ tiLe: 0.5 }), [99, 197.5, 101, 202.5, 7, 8.5]);
  assert.deepEqual(h({ lat: 270 }), [98, 198.5, 102, 201.5, 7, 17], 'tệp có Z hướng lên: chiều 10 m thành chiều đứng');
  // mặt trước của mô hình (−Z) hướng Bắc khi huong = 0, hướng Đông khi huong = 90; hai cách viết ma trận cho cùng một điểm
  const nhan = (m, [x, y, z]) => [0, 1, 2].map(i => tron(m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i])), M = maTranDat(hop, { huong: 90 }), C = maTranCanh(hop, { huong: 90 });
  assert.deepEqual(nhan(M, [0, 5, 0]), [5, 0, 0], 'hệ Đông, Bắc, cao: điểm phía Bắc của mô hình sang Đông');
  assert.deepEqual(nhan(C, [0, 0, -5]), [5, 0, 0], 'hệ cảnh three.js: x Đông, y cao, z = −Bắc');
});

const ioP = (async () => { await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() }); })();
const mucGan = async (r, chon) => (await dungMuc(r.hinh, { tiLe: r.tiLe, lat: r.lat, ...chon })).muc.at(-1).buf, co = r => r.kichThuoc.map(v => tron(v));

test('đọc mô hình: OBJ + MTL + ảnh trong zip; đoán trục đứng, đơn vị; báo ảnh thiếu; tệp hỏng và định dạng lạ', async t => {
  const anh = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const zip = await ghi(t, 'nha.zip', goiZip([['Nha/nha.obj', Buffer.from(objHop(12, 8, 6, { mtl: 'nha.mtl', uv: true }))], ['Nha/nha.mtl', Buffer.from('newmtl tuong\nKd 1 1 1\nmap_Kd -s 1 1 1 Anh\\Tuong.PNG\nnewmtl kinh\nKd 0.2 0.4 0.8\nd 0.5\nmap_Kd khong-co.jpg\n')], ['nha/anh/tuong.png', anh]]));
  const r = await docMoHinh(zip);
  assert.deepEqual([r.kieu, co(r), r.tamGiac, r.soAnh, r.anhThieu, r.lat, r.tiLe, r.viTri], ['obj', [12, 8, 6], 12, 1, ['khong-co.jpg'], 0, 1, null]);
  const kinh = r.hinh.vatLieu.find(m => m.ten === 'kinh');
  assert.deepEqual([kinh.alpha, tron(kinh.mau[3]), kinh.anh], ['BLEND', 0.5, null]);
  const dung = await docMoHinh(await ghi(t, 'z.obj', objHop(30, 20, 9, { truc: 'z' })));
  assert.deepEqual([dung.lat, co(dung)], [270, [30, 20, 9]], 'mặt nằm ngang lớn nhất vuông góc với Z: Z hướng lên');
  const toa = await docMoHinh(await ghi(t, 'toa.obj', objHop(40, 12, 60)));
  assert.deepEqual([toa.lat, co(toa)], [0, [40, 12, 60]], 'toà nhà cao, mặt đứng to hơn mái: vẫn là Y hướng lên');
  const mm = await docMoHinh(await ghi(t, 'mm.obj', objHop(24000, 9000, 6000)));
  assert.deepEqual([mm.tiLe, co(mm)], [0.001, [24, 9, 6]], 'rộng 24.000 đơn vị: tệp ghi bằng mm');
  assert.deepEqual((await dungMuc(mm.hinh, { tiLe: mm.tiLe, lat: mm.lat })).hop.map(v => tron(v)), [-12, 0, -4.5, 12, 6, 4.5], 'mức dựng ra luôn là mét, gốc ở tâm đáy');
  await assert.rejects(async () => docMoHinh(await ghi(t, 'a.fbx', 'Kaydara FBX Binary  \x00')), /FBX.*xuất ra GLB/);
  await assert.rejects(async () => docMoHinh(await ghi(t, 'hong.glb', Buffer.concat([Buffer.from('glTF'), Buffer.alloc(60, 7)]))), /tệp GLB hỏng/);
  await assert.rejects(async () => docMoHinh(await ghi(t, 'nhieu.zip', goiZip([['a.fbx', Buffer.from('x')]]))), /FBX.*xuất ra GLB/);
  assert.deepEqual((await docMoHinh(await ghi(t, 'hai.zip', goiZip([['a.obj', Buffer.from(objHop(1, 1, 1))], ['b.obj', Buffer.from(objHop(2, 2, 2))]])))).nhieu, ['a.obj', 'b.obj']);
  assert.deepEqual(co(await docMoHinh(await ghi(t, 'hai2.zip', goiZip([['a.obj', Buffer.from(objHop(1, 1, 1))], ['b.obj', Buffer.from(objHop(2, 2, 2))]])), { trong: 'b.obj' })), [2, 2, 2]);
  const nhan = async (ten, nd) => laMoHinh(await ghi(t, ten, nd));
  assert.deepEqual([await nhan('1.obj', `WaveFront *.obj file\n${objHop(1, 1, 1)}`), await nhan('2.csv', 'v,x,y\n1,106.8,20.9\n'), await nhan('3.geojson', '{"type":"FeatureCollection","features":[]}'), await nhan('4.fbx', 'Kaydara FBX Binary  \x00'), await nhan('5.zip', goiZip([['a.shp', Buffer.alloc(4)], ['a.obj', Buffer.alloc(4)]]))], [true, false, false, true, false]);
});

test('đọc GLB và glTF: tệp rời trong zip, nén Draco, nút lồng nhau lật gương, toạ độ VN-2000 trong nút', async t => {
  const anh = await sharp({ create: { width: 64, height: 32, channels: 3, background: '#00ff00' } }).png().toBuffer(), io = await ioP;
  const goc = await docMoHinh(await ghi(t, 'nha.zip', goiZip([['a.obj', Buffer.from(objHop(12, 8, 6, { mtl: 'a.mtl', uv: true }))], ['a.mtl', Buffer.from('newmtl tuong\nmap_Kd t.png\nnewmtl kinh\nKd 0.2 0.4 0.8\n')], ['t.png', anh]])));
  const glb = await mucGan(goc), g = await docMoHinh(await ghi(t, 'a.glb', glb));
  assert.deepEqual([g.kieu, g.tamGiac, co(g), g.lat, g.tiLe, g.soAnh, g.viTri], ['glb', 12, [12, 8, 6], 0, 1, 1, null]);
  // glTF rời: tên trong tệp và tên trong zip khác chữ hoa thường, có dấu cách
  const doc = await io.readBinary(new Uint8Array(glb)); await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName.includes('meshopt')) e.dispose();
  const { json, resources } = await io.writeJSON(doc, { basename: 'nha' });
  json.buffers[0].uri = 'Nha%20A.bin';
  const roi = [['x/nha.gltf', Buffer.from(JSON.stringify(json))], ['x/nha a.BIN', Buffer.from(resources['nha.bin'])], ...json.images.map(i => [`x/${i.uri}`.toUpperCase(), Buffer.from(resources[i.uri])])], r = await docMoHinh(await ghi(t, 'roi.zip', goiZip(roi)));
  assert.deepEqual([r.kieu, r.tamGiac, co(r), r.soAnh, r.anhThieu], ['gltf', 12, [12, 8, 6], 1, []]);
  await assert.rejects(async () => docMoHinh(await ghi(t, 'thieu.zip', goiZip(roi.slice(0, 1)))), /thiếu tệp Nha A\.bin/);
  doc.createExtension(KHRDracoMeshCompression).setRequired(true);
  assert.deepEqual(co(await docMoHinh(await ghi(t, 'draco.glb', Buffer.from(await io.writeBinary(doc))))), [12, 8, 6]);
  // hộp 12 × 8 × 6 trong nút lồng nhau: lật gương, phóng 2 lần, đặt ở toạ độ VN-2000
  const d2 = await io.readBinary(new Uint8Array(glb)), canh = d2.getRoot().getDefaultScene(), con = canh.listChildren();
  const cha = d2.createNode('lat').setScale([-2, 2, 2]), ong = d2.createNode('vn').setTranslation([404000.25, 4.5, -2320700.5]).addChild(cha);
  for (const n of con) { canh.removeChild(n); cha.addChild(n); }
  canh.addChild(ong);
  const v = await docMoHinh(await ghi(t, 'vn.glb', Buffer.from(await io.writeBinary(d2))), { tam: [106.8258, 20.98036] });
  assert.deepEqual([co(v), v.viTri.he, tron(v.viTri.caoDo)], [[24, 16, 12], 'vn2000-107.75', 4.5]);
  let the = 0; // thể tích có dấu: dương khi mặt quay ra ngoài
  for (const p of v.hinh.phan) for (let i = 0; i < p.chiSo.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => p.viTri.subarray(p.chiSo[i + k] * 3, p.chiSo[i + k] * 3 + 3)); the += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  assert.ok(Math.abs(the - 24 * 16 * 12) < 5, `nút lật gương: mặt vẫn quay ra ngoài, không mất độ chính xác vì toạ độ lớn (${the})`);
});

test('mô hình có sẵn toạ độ VN-2000: tự đặt đúng chỗ, đúng hướng, cao độ lấy từ tệp', async t => {
  const f = await ghi(t, 'vn.obj', objHop(20, 10, 6, { truc: 'z', goc: [404000, 2320700, 4.5] })), r = await docMoHinh(f, { tam: [106.8258, 20.98036] });
  assert.deepEqual([r.lat, r.viTri.he, tron(r.viTri.caoDo), co(r)], [270, 'vn2000-107.75', 4.5, [20, 10, 6]]);
  assert.ok(Math.hypot((r.viTri.ll[0] - 106.8258) * 104000, (r.viTri.ll[1] - 20.98036) * 110700) < 2000, `đặt ở ${r.viTri.ll}`);
  assert.ok(Math.abs(Math.abs(r.viTri.huong) - 0.33) < 0.02, `lưới toạ độ lệch hướng Bắc thật khoảng 0,33°: ${r.viTri.huong}`);
  assert.equal((await docMoHinh(f)).viTri, null, 'không biết khu ở đâu thì không đoán');
});

test('ba mức chi tiết: nhẹ dần, mức xa một lần vẽ không ảnh, màu đúng; mô hình nhỏ thì ít mức hơn', async t => {
  const luoi = 90, d = ['mtllib a.mtl', 'usemtl tuong'], cao = (i, j) => 3 * Math.sin(i / 7) * Math.cos(j / 9);
  for (let i = 0; i <= luoi; i++) for (let j = 0; j <= luoi; j++) d.push(`v ${i} ${cao(i, j).toFixed(3)} ${j}`, `vt ${i / luoi} ${j / luoi}`);
  for (let i = 0; i < luoi; i++) for (let j = 0; j < luoi; j++) { const a = i * (luoi + 1) + j + 1, b = a + 1, c = b + luoi + 1, e = a + luoi + 1; d.push(`f ${a}/${a} ${b}/${b} ${c}/${c} ${e}/${e}`); }
  const anh = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#00ff00' } }).jpeg().toBuffer();
  const r = await docMoHinh(await ghi(t, 'dat.zip', goiZip([['a.obj', Buffer.from(d.join('\n'))], ['a.mtl', Buffer.from('newmtl tuong\nmap_Kd a.jpg\n')], ['a.jpg', anh]]))), m = await dungMuc(r.hinh, r);
  assert.deepEqual([r.tamGiac, m.muc.length], [2 * luoi * luoi, 3]);
  assert.ok(m.muc[0].tamGiac <= 1500 && m.muc[1].tamGiac < r.tamGiac && m.muc[2].tamGiac === r.tamGiac, JSON.stringify(m.muc.map(x => x.tamGiac)));
  assert.ok(m.muc[0].buf.length < m.muc[1].buf.length && m.muc[1].buf.length < m.muc[2].buf.length && m.muc[0].saiSo > m.muc[1].saiSo && m.muc[2].saiSo === 0);
  const io = await ioP, mo = async b => { const x = await io.readBinary(new Uint8Array(b)); await x.transform(dequantize()); return x.getRoot(); }, xa = await mo(m.muc[0].buf), p = xa.listMeshes().flatMap(x => x.listPrimitives());
  assert.deepEqual([p.length, xa.listTextures().length], [1, 0]);
  const c = p[0].getAttribute('COLOR_0')?.getElement(0, []) ?? p[0].getMaterial().getBaseColorFactor(); assert.ok(c[1] > 0.9 && c[0] < 0.1, `màu lấy từ ảnh: ${c}`);
  assert.deepEqual([m.hop[0], m.hop[1], m.hop[3]].map(v => tron(v, 10)), [-45, 0, 45], 'gốc mô hình: tâm đáy');
  assert.deepEqual(await Promise.all([1, 2].map(async i => (await mo(m.muc[i].buf)).listTextures().map(a => a.getSize()))), [[[512, 512]], [[1024, 1024]]], 'mức vừa: ảnh tới 512 điểm');
  const nho = await docMoHinh(await ghi(t, 'nho.obj', objHop(2, 1, 1)));
  assert.equal((await dungMuc(nho.hinh, nho)).muc.length, 1, '12 tam giác, không ảnh: một mức là đủ');
});

test('vật gồm hàng nghìn mảnh rời: mức xa vẫn giữ hình dáng, không biến mất', async t => {
  const d = [];
  for (let i = 0; i < 1500; i++) d.push(objHop(0.3, 0.3, 0.3, { goc: [i * 7919 % 400 / 10, i * 104729 % 300 / 10, i * 1299709 % 200 / 10] }).replace(/^f .*$/gm, s => s.replace(/\d+/g, v => Number(v) + i * 8)));
  const r = await docMoHinh(await ghi(t, 'roi.obj', d.join('\n'))), m = await dungMuc(r.hinh, r), xa = await docMoHinh(await ghi(t, 'xa.glb', m.muc[0].buf)), o = new Set();
  for (const { viTri: p } of xa.hinh.phan) for (let i = 0; i < p.length; i += 3) o.add(`${Math.floor(p[i] / 8)}|${Math.floor(p[i + 2] / 8)}`);
  assert.ok(m.muc.length > 1 && m.muc[0].tamGiac >= 100 && m.muc[0].tamGiac <= 2500, `mức xa ${m.muc[0].tamGiac} tam giác`);
  assert.ok(o.size >= 18, `40 × 30 m chia ô 8 m: còn ${o.size} ô có hình`);
});

test('nhiều vật liệu không ảnh gộp thành một lần vẽ; kính trong giữ độ trong; mặt cong giữ pháp tuyến', async t => {
  const d = ['mtllib a.mtl'], mtl = [];
  for (let k = 0; k < 30; k++) { d.push(objHop(1, 1, 1, { goc: [k * 2, 0, 0] }).replace(/^usemtl .*$/gm, `usemtl m${k}`).replace(/^f .*$/gm, s => s.replace(/\d+/g, v => Number(v) + k * 8))); mtl.push(`newmtl m${k}`, `Kd ${(k / 30).toFixed(2)} 0.5 0.5`, ...(k === 29 ? ['d 0.3'] : [])); }
  const r = await docMoHinh(await ghi(t, 'v.zip', goiZip([['a.obj', Buffer.from(d.join('\n'))], ['a.mtl', Buffer.from(mtl.join('\n'))]]))), io = await ioP;
  assert.equal(r.soVatLieu, 30);
  const x = (await io.readBinary(new Uint8Array(await mucGan(r)))).getRoot(), p = x.listMeshes().flatMap(q => q.listPrimitives());
  assert.deepEqual(p.map(q => q.getMaterial().getAlphaMode()).sort(), ['BLEND', 'OPAQUE'], '29 màu đặc trong một lần vẽ, kính riêng');
  assert.ok(p.every(q => !q.getAttribute('NORMAL')), 'toàn mặt phẳng: không ghi pháp tuyến');
  const N = 24, o = []; // ống tròn có pháp tuyến mượt
  for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI; for (const y of [0, 5]) o.push(`v ${2 * Math.cos(a)} ${y} ${2 * Math.sin(a)}`, `vn ${Math.cos(a)} 0 ${Math.sin(a)}`); }
  for (let i = 0; i < N; i++) { const a = 2 * i + 1, b = 2 * ((i + 1) % N) + 1; o.push(`f ${a}//${a} ${a + 1}//${a + 1} ${b + 1}//${b + 1} ${b}//${b}`); }
  const tru = await docMoHinh(await ghi(t, 'tru.obj', o.join('\n')));
  assert.ok((await io.readBinary(new Uint8Array(await mucGan(tru)))).getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('NORMAL'), 'mặt cong: có pháp tuyến');
});
