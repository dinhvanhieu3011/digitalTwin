import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getIO } from '../server/tiles/gltf-out.mjs';
import { doanTheoLop, themMucXa, saiSoXa } from '../server/tiles/muc-xa.mjs';

const tam = async t => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'xa-')); t.after(() => fs.rm(d, { recursive: true, force: true })); return d; };
async function banMau(t) {
  const d = await tam(t);
  await fs.mkdir(path.join(d, 'tai-san'));
  const ghi = (f, v) => fs.writeFile(path.join(d, 'tai-san', f), JSON.stringify(v));
  await ghi('danh-muc.json', { taiSan: [
    { k: 'ifc:a', b: 'cap-nuoc', l: 'ong', s: 'da-lam' }, { k: 'ifc:b', b: 'cap-nuoc', l: 'ong', s: 'chua-lam' },
    { k: 'ifc:v', b: 'cap-nuoc', l: 'van', s: 'da-lam', v: [0, 0, 1] },
    { k: 'ifc:h', b: 'dien-ha-the', l: 'ong-luon', s: 'dang-lam' }, { k: 'ifc:c', b: 'chieu-sang', l: 'ong-luon', s: 'da-lam' },
  ] });
  await ghi('chi-tiet-cap-nuoc.json', { 'ifc:a': { truc: [[[0, 0, 1.1], [100, 0, 1.1], [100, 50, 1.6]], [[5, 5, 1], [5.5, 5, 1]]] }, 'ifc:b': { truc: [[[0, 10, 2.1], [30, 10, 2.1]]] }, 'ifc:v': {} });
  await ghi('chi-tiet-dien-ha-the.json', { 'ifc:h': { truc: [[[0, 0, 1], [0, 20, 1]]] } });
  await ghi('chi-tiet-chieu-sang.json', { 'ifc:c': { truc: [[[1, 0, 1], [1, 20, 1]]] } });
  return d;
}

test('đường tim: chia đúng lớp đã làm / quy hoạch, đổi sang toạ độ cảnh, bỏ đoạn quá ngắn', async t => {
  const m = await doanTheoLop(await banMau(t), { caoDoGoc: 2.1, boDoanNganM: 2 });
  assert.deepEqual([...m.keys()].sort(), ['ngam-cap-nuoc', 'ngam-dien-ha-the', 'qh-cap-nuoc', 'qh-dien-ha-the']);
  const a = m.get('ngam-cap-nuoc');
  assert.equal(a.soDoan, 2); // đoạn 0,5 m bị bỏ
  assert.deepEqual([...a.diem.slice(0, 6)].map(x => +x.toFixed(3) + 0), [0, -1, 0, 100, -1, 0]);
  assert.equal(+a.km.toFixed(3), 0.15);
  assert.equal((await doanTheoLop(await tam(t), { caoDoGoc: 0, boDoanNganM: 2 })).size, 0); // bản không có hồ sơ tài sản
});

test('ô gốc nhìn xa: LINES, REPLACE, sai số ứng với khoảng cách đổi mức, giữ ô con và transform', async t => {
  const d = await tam(t);
  const con = { boundingVolume: { box: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }, geometricError: 0, content: { uri: 'g-0.glb' } };
  const root = { transform: [...Array(16).keys()], boundingVolume: { box: [0, 0, 0, 100, 0, 0, 0, 50, 0, 0, 0, 2] }, geometricError: 5600, refine: 'ADD', children: [con] };
  await fs.writeFile(path.join(d, 'tileset.json'), JSON.stringify({ asset: { version: '1.1' }, geometricError: 5600, root }));
  const r = await themMucXa(d, { diem: Float32Array.of(-50, -1, 20, 50, -1, 20, 50, -1, 20, 50, -0.5, -20), soDoan: 2, km: 0.14 }, { mau: '#3B82F6', doiOM: 1000 });
  const ts = JSON.parse(await fs.readFile(path.join(d, 'tileset.json'), 'utf8'));
  assert.equal(ts.root.content.uri, 'xa.glb');
  assert.equal(ts.root.refine, 'REPLACE');
  assert.equal(ts.root.geometricError, saiSoXa(1000));
  assert.ok(ts.geometricError > ts.root.geometricError);
  assert.deepEqual([ts.root.transform, ts.root.children], [root.transform, [con]]);
  const buf = await fs.readFile(path.join(d, 'xa.glb'));
  assert.equal(buf.length, r.bytes);
  const node = (await (await getIO()).readBinary(buf)).getRoot().listNodes().find(n => n.getMesh());
  const p = node.getMesh().listPrimitives()[0], M = node.getWorldMatrix(), e = [];
  assert.equal(p.getMode(), 1);
  assert.equal(p.getAttribute('POSITION').getCount(), 4);
  p.getAttribute('POSITION').getElement(3, e);
  const x = [0, 1, 2].map(j => M[j] * e[0] + M[4 + j] * e[1] + M[8 + j] * e[2] + M[12 + j]);
  [50, -0.5, -20].forEach((v, j) => assert.ok(Math.abs(x[j] - v) < 0.01));
});

test('saiSoXa: đúng 1 điểm ảnh ở khoảng cách đổi mức, màn cao 1080, góc nhìn 34°', () => {
  const g = saiSoXa(1000);
  assert.ok(Math.abs(g / (1000 * 2 * Math.tan(17 * Math.PI / 180) / 1080) - 1) < 1e-9);
});

const V53 = 'data/tiles/songkhoai/v53';
test('v53: đủ 14 lớp, tổng chiều dài khớp hồ sơ (trừ đoạn ngắn)', { skip: !existsSync(V53) }, async () => {
  const meta = JSON.parse(await fs.readFile(path.join(V53, 'meta.json'), 'utf8'));
  const m = await doanTheoLop(V53, { caoDoGoc: meta.caoDoGoc, boDoanNganM: 2 });
  assert.equal(m.size, 14);
  const km = [...m.values()].reduce((s, x) => s + x.km, 0);
  assert.ok(km > meta.taiSan.kmTuyen - 2 && km <= meta.taiSan.kmTuyen, `${km} km`);
});
