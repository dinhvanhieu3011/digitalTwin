import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { geodeticToEcef } from '../server/tiles/georef.mjs';
import { rai } from '../server/kho/phu.mjs';
import { doHinh, khoi, ong, tamGiac } from '../server/kho/hinh.mjs';
import { dan, glbAnh, taoTam, tangAnh, thuNho, xuatWebp } from '../server/kho/xa.mjs';
import { heToaDo } from '../server/kho/toa-do.mjs';
import { datLop, xuLy } from '../server/kho/lop.mjs';
import { chon, giay } from '../server/kho/cham.mjs';
import { cayTile, ghiMucLuc } from '../server/kho/dung.mjs';
import { duAnMau, GOC, khuNha, LOP_NHA, LOP_ONG, mangOng } from './helpers/kho-mau.mjs';

test('phủ: tổng diện tích đúng, chỉ tính mặt trên; ống mảnh rải đều dọc chiều dài chứ không dồn một điểm', () => {
  const tong = (h, px, toiDa) => { let s = 0; rai(tamGiac(h), px, (x, y, a) => { s += a; }, toiDa); return s; };
  const nha = khoi([[0, 0], [20, 0], [20, 10], [0, 10]], 6);
  for (const px of [0.5, 3, 50]) assert.ok(Math.abs(tong(nha, px) - 200) < 12, `px ${px}: ${tong(nha, px)}`);
  assert.ok(Math.abs(tong(nha, 0.1, 64) - 200) < 12, 'giới hạn số mẩu không làm sai tổng');
  const o = ong([[[0, 0, 1], [50, 0, 1]]], 0.1), cot = new Map();
  rai(tamGiac(o), 4, (x, y, a) => { const k = Math.floor(x / 4); cot.set(k, (cot.get(k) ?? 0) + a); });
  assert.ok(Math.abs(tong(o, 4) - 50 * 0.2) < 0.6);
  assert.ok(Math.max(...cot.values()) / 16 < 0.1, 'ống 20 cm nhìn ở 4 m một điểm: không điểm nào phủ tới 10 %');
});

test('ảnh nhìn từ trên: đúng chỗ, bắc ở trên, đúng màu, nền trong suốt; ghép từ ảnh thu nhỏ cho cùng kết quả', async () => {
  const nha = khoi([[60, 80], [80, 80], [80, 90], [60, 90]], 6), P = 64, khung = { x: 0, y: 0, c: 128 };
  const tam = taoTam({ ...khung, P });
  tam.ve(tamGiac(nha), [1, 0.2, 0]);
  const { data } = await sharp(await xuatWebp(tam)).raw().toBuffer({ resolveWithObject: true }), diem = (x, y) => [...data.subarray(((P - 1 - Math.floor(y / 2)) * P + Math.floor(x / 2)) * 4).subarray(0, 4)];
  assert.ok(diem(70, 85)[3] > 240 && diem(70, 85)[0] > 235 && diem(70, 85)[2] < 40, `${diem(70, 85)}`);
  assert.ok([[70, 70], [70, 100], [50, 85], [90, 85], [70, 128 - 85]].every(([x, y]) => diem(x, y)[3] < 15));
  const nho = { x: 0, y: 64, c: 64 }, chiTiet = taoTam({ ...nho, P: 128 }), to = taoTam({ ...khung, P });
  chiTiet.ve(tamGiac(nha), [1, 0.2, 0]);
  dan(to, thuNho(chiTiet, 4));
  let lech = 0; for (let k = 0; k < P * P; k++) if (k % P < P / 2 && k < P * P / 2) lech = Math.max(lech, Math.abs(to.phu[k] - tam.phu[k]));
  assert.ok(lech < 0.15, `${lech}`);
  assert.deepEqual([tangAnh(5600), tangAnh(44800), tangAnh(89600).length], [[5600], [44800, 11200], 3]);

  const io = new NodeIO().registerExtensions([EXTTextureWebP]), root = (await io.readBinary(await glbAnh(await xuatWebp(tam), khung, { cao: 2, n: 2 }))).getRoot(), p = root.listMeshes()[0].listPrimitives()[0];
  const V = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), uv = (x, y) => { for (let i = 0; i < V.getCount(); i++) { const v = V.getElement(i, []); if (v[0] === x && v[2] === -y) return U.getElement(i, []); } };
  assert.deepEqual([uv(0, 128), uv(128, 0), uv(64, 64)], [[0, 0], [1, 1], [0.5, 0.5]]);
  assert.deepEqual([root.listMaterials()[0].getAlphaMode(), root.listTextures()[0].getMimeType()], ['BLEND', 'image/webp']);
});

/** Mọi ô trong cây mục lục của một phần → [{ ten, M: ma trận ô → ECEF }]. */
async function cacO(dir, mucLuc, M = new THREE.Matrix4()) {
  const ra = [], doc = async (f, M0) => {
    const { root } = JSON.parse(await fs.readFile(f, 'utf8'));
    await (async function di(t, m) {
      const T = t.transform ? m.clone().multiply(new THREE.Matrix4().fromArray(t.transform)) : m, u = t.content?.uri;
      if (u?.endsWith('.json')) await doc(path.join(path.dirname(f), u), T); else if (u) ra.push({ ten: path.join(path.dirname(f), u), M: T });
      for (const c of t.children ?? []) await di(c, T);
    })(root, M0);
  };
  await doc(path.join(dir, 'muc-luc', mucLuc), M);
  return ra;
}

test('mặt đất cong: nhà cách tâm 18 km nằm đúng chỗ trên ellipsoid, dù ở ô gốc cả thành phố hay ô nhỏ', async t => {
  const nha = (khoa, x, y, w, cao) => { const h = khoi([[x, y], [x + w, y], [x + w, y + w], [x, y + w]], cao); return { khoa, phan: 0, ...h, ...doHinh(h), tt: { khoa, loai: 'nha', cao, tang: 1 }, hinh: { type: 'Point', coordinates: [0, 0] } }; };
  const ds = [nha('thap', 18000, 17900, 60, 150), nha('tam', 0, 0, 80, 20), nha('tay', -18000, -17000, 70, 9)];
  for (let i = 0; i < 40; i++) ds.push(nha(`nho-${i}`, 17800 + (i % 8) * 20, 17800 + Math.floor(i / 8) * 20, 10, 5));
  const { da } = await duAnMau(t, { phang: false, lop: [[LOP_NHA, ds]] });
  await datLop(da, 'nha', { phuongAn: 'to-truoc', thamSo: { tranSo: 3 } });
  const b = await xuLy(da, 'nha'), dir = path.join(da.dir, 'lop', 'nha'), he = heToaDo(da.cauHinh), io = await getIO(), lech = new Map();
  const yLen = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  for (const { ten, M } of await cacO(dir, b.phan[0].mucLuc)) {
    const root = (await io.readBinary(await fs.readFile(ten))).getRoot(), T = M.clone().multiply(yLen);
    for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) {
      const a = p.getAttribute('POSITION'), W = T.clone().multiply(new THREE.Matrix4().fromArray(n.getWorldMatrix()));
      for (let i = 0; i < a.getCount(); i++) {
        const v = new THREE.Vector3(...a.getElement(i, [])).applyMatrix4(W);
        for (const d of ds) for (const [x, y] of [[d.x0, d.y0], [d.x1, d.y1]]) for (const h of [0, d.cao]) {
          const e = geodeticToEcef(...he.toLL(x, y), -25 + h), k = Math.hypot(v.x - e[0], v.y - e[1], v.z - e[2]);
          if (k < (lech.get(`${d.khoa}|${x}|${h}`) ?? 1e9)) lech.set(`${d.khoa}|${x}|${h}`, k);
        }
      }
    }
  }
  assert.ok(b.phan[0].nut.length > 8 && lech.size === ds.length * 4);
  assert.ok(Math.max(...lech.values()) < 0.02, `lệch ${Math.max(...lech.values())} m`);
});

test('mục lục nhiều ô được tách nhánh, vẫn dẫn tới đủ mọi ô', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kho-ml-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const nut = [{ cha: -1, co: 90, ten: 'aa/goc.glb', hop: [0, 0, 9000, 9000, 0, 90] }];
  for (let i = 1; i < 6000; i++) { const x = (i * 997) % 9000, y = (i * 613) % 9000; nut.push({ cha: (i - 1) >> 2, co: 90 / Math.log2(i + 2), ten: `bb/${i}.glb`, hop: [x, y, x + 20, y + 20, 0, 9] }); }
  for (const phang of [true, false]) {
    const m = await ghiMucLuc(path.join(dir, 'muc-luc'), cayTile({ nut, xa: null, he: heToaDo({ goc: GOC, phang }), cach: 'to-truoc' }));
    assert.ok(m.tep.length > 3);
    for (const f of m.tep) assert.ok((await fs.stat(path.join(dir, 'muc-luc', f))).size < 1.2e6);
    assert.deepEqual((await cacO(dir, m.ten)).map(x => path.relative(path.join(dir, 'o'), x.ten).replaceAll('\\', '/')).sort(), nut.map(n => n.ten).sort());
  }
});

test('dưới mức nhìn xa chỉ có ô mang hình: nút rỗng làm trình xem giữ mãi mức nhìn xa', () => {
  const nut = [{ cha: -1, x: 0, y: 0, c: 5600, co: 0, ten: null }];
  for (let i = 0; i < 4; i++) nut.push({ cha: 0, x: (i & 1) * 2800, y: (i >> 1) * 2800, c: 2800, co: 0, ten: null });
  for (let i = 0; i < 16; i++) { const x = (i % 4) * 1400, y = (i >> 2) * 1400; nut.push({ cha: 1 + (x >= 2800 ? 1 : 0) + (y >= 2800 ? 2 : 0), x, y, c: 1400, co: 5, ten: `aa/${i}.glb`, hop: [x, y, x + 1400, y + 1400, 0, 9] }); }
  nut.push({ cha: 0, x: 9800, y: 0, c: 350, co: 5, ten: 'aa/ngoai.glb', hop: [9800, 0, 9900, 90, 0, 9] }); // vật vừa dời ra ngoài khung
  const he = heToaDo({ goc: GOC, phang: true }), khung = { cao: 0, saiSo: 2 }, anh = [{ ...khung, ten: 'aa/a.glb', x: 0, y: 0, c: 5600, cha: -1 }], hai = [...anh, ...[0, 1, 2, 3].map(i => ({ ...khung, saiSo: 1, ten: `aa/a${i}.glb`, x: (i & 1) * 2800, y: (i >> 1) * 2800, c: 2800, cha: 0 }))];
  const dem = t => (t.content && !/\/a\d?\.glb|net/.test(t.content.uri) ? 1 : 0) + (t.children ?? []).reduce((s, c) => s + dem(c), 0);
  const kiem = t => { if (t.refine === 'REPLACE') for (const c of t.children) assert.ok(c.content || !c.children, 'có nút trung gian rỗng dưới mức nhìn xa'); (t.children ?? []).forEach(kiem); };
  for (const xa of [{ net: { ten: 'aa/net.glb', hop: [0, 0, 5600, 5600, -2, 0], saiSo: 0.5 } }, { anh }, { anh: hai }]) { const t = cayTile({ nut, xa, he, cach: 'luoi' }); kiem(t); assert.equal(dem(t), 17, 'đủ mọi ô'); }
  const t = cayTile({ nut, xa: { anh: hai }, he, cach: 'to-truoc' });
  kiem(t); assert.equal(dem(t), 17);
});

test('máy chọn: mạng rộng → lưới + nét từ xa; lớp nhỏ → một tệp; vật không có đường tim thì không xét nét', async t => {
  const { da } = await duAnMau(t, { lop: [[LOP_ONG, mangOng(45)], [LOP_NHA, khuNha(8)]] });
  const ong = await xuLy(da, 'cap-nuoc', { luong: 3 }), nha = await xuLy(da, 'nha'), bang = Object.fromEntries(ong.cham.bang.map(x => [x.ma, x]));
  assert.deepEqual([ong.phuongAn, nha.phuongAn], ['luoi+net', 'mot-tep'], ong.cham.lyDo);
  assert.ok(bang.luoi.tam.xa.thay < 40 && bang['luoi+net'].tam.xa.thay > 90, 'ống mảnh từ xa không được tính là thấy');
  assert.ok(!nha.cham.bang.some(b => b.ma === 'luoi+net'));
  assert.match(ong.cham.lyDo, /thấy \d+ %/);
});

test('luật chọn: loại phương án nhanh nhờ không hiện gì; ngang nhau thì giữ cái đang dùng', () => {
  const b = (ma, giay, thay) => ({ ma, giay, tam: { xa: { thay, kb: 1, yeuCau: 1 }, vua: { thay: 95, kb: 1, yeuCau: 1 }, gan: { thay: 99, kb: 1, yeuCau: 1 } } });
  const bang = () => [b('mot-tep', 0.05, 10), b('luoi', 0.3, 96), b('to-truoc', 0.31, 97), b('luoi+anh', 0.2, 30)];
  assert.deepEqual([chon(bang()).chon, chon(bang(), 'to-truoc').chon, chon(bang(), 'mot-tep').chon], ['luoi', 'to-truoc', 'luoi']);
  assert.match(chon(bang()).lyDo, /Một tệp bị loại vì ở tầm toàn khu chỉ thấy 10 %/);
  const kho = [b('mot-tep', 0.1, 95), b('luoi', 0.1, 20)]; kho[0].tam.gan.thay = 10;
  assert.deepEqual([chon(kho).canhBao, chon(kho).chon], [true, 'luoi']);
});

test('luật chọn: số đo của thành phố một triệu nhà → ảnh từ trên, dù lưới thấy đủ hơn', () => {
  const b = (ma, ...t) => { const tam = Object.fromEntries(['xa', 'vua', 'gan'].map((k, i) => [k, { yeuCau: t[i][0], kb: t[i][1], thay: t[i][2] }])); return { ma, tam, giay: 0.5 * giay(...t[0]) + 0.25 * giay(...t[1]) + 0.25 * giay(...t[2]) }; };
  const kq = chon([b('luoi', [9888, 114000, 100], [460, 8800, 100], [30, 700, 100]), b('to-truoc', [1, 110, 3], [70, 9000, 88], [20, 2600, 100]), b('luoi+anh', [2, 339, 99], [5, 1900, 98], [30, 700, 100]), b('to-truoc+anh', [3, 450, 99], [74, 10900, 99], [21, 3000, 100])]);
  assert.equal(kq.chon, 'luoi+anh');
});
