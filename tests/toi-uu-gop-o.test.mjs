import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { getIO, writeGlb } from '../server/tiles/gltf-out.mjs';
import { HA_TANG_FEATURES } from '../server/tiles/layer-ha-tang.mjs';
import { gopLop, docHangHaTang, cacLa, canhNgang } from '../server/tiles/gop-o.mjs';

const hang = (ma, them = {}) => ({ ma, bo_mon: 'cap-nuoc', loai: 'ong', ten_loai: 'HDPE', dn: 160, vat_lieu: '', cao_do_day: 1.25, chieu_dai: 40, trang_thai: 'da-lam', ...them });
/** Một ô có `n` hộp 1 m quanh (x, z), hộp thứ i thuộc hàng i. */
function oMau(x, z, rows) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.name = 'ngam';
  const pos = [], mau = [], fid = [];
  rows.forEach((_, i) => {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().translate(x + 3 * i, -1, z);
    pos.push(...g.attributes.position.array);
    for (let k = 0; k < g.attributes.position.count; k++) { mau.push(0.1, 0.5, 0.9); fid.push(i); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(mau, 3));
  g.setAttribute('fIndex', new THREE.Float32BufferAttribute(fid, 1));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.name = 'Hạ tầng ngầm';
  return writeGlb([m], { features: { name: 'ha_tang', ids: 'fIndex', props: rows, types: HA_TANG_FEATURES.types } });
}
const hop = (x, y, nua) => ({ box: [x, y, 0, nua, 0, 0, 0, nua, 0, 0, 0, 3] });

/** Cây: gốc 2800 m → 2 nút 1400 m, mỗi nút 2 lá. */
async function lopMau(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gop-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const la = async (uri, x, z, rows) => { await fs.writeFile(path.join(dir, uri), (await oMau(x, z, rows)).buf); return { boundingVolume: hop(x, -z, 175), geometricError: 0, content: { uri } }; };
  const chung = hang('chung', { dn: 315 });
  const root = {
    transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], boundingVolume: hop(0, 0, 1400), geometricError: 22400, refine: 'ADD',
    children: [
      { boundingVolume: hop(-700, 0, 700), geometricError: 11200, children: [await la('t-0.glb', -900, 0, [hang('a'), chung]), await la('t-1.glb', -500, 0, [chung, hang('b')])] },
      { boundingVolume: hop(700, 0, 700), geometricError: 11200, children: [await la('t-2.glb', 600, 0, [hang('c')]), await la('t-3.glb', 900, 0, [hang('d')])] },
    ],
  };
  await fs.writeFile(path.join(dir, 'tileset.json'), JSON.stringify({ asset: { version: '1.1' }, geometricError: 22400, root }));
  return dir;
}
const doc = async dir => JSON.parse(await fs.readFile(path.join(dir, 'tileset.json'), 'utf8'));

test('gộp ô: đúng trần cạnh, cây phẳng, giữ tam giác, mã, thuộc tính và transform; hàng trùng chỉ còn một', async t => {
  const dir = await lopMau(t);
  const r = await gopLop(dir, { tranKB: 512, canhToiDaM: 1400 });
  assert.deepEqual([r.truoc, r.sau, r.soMa, r.tamGiac], [4, 2, 5, 6 * 12]);
  const ts = await doc(dir);
  assert.equal(ts.root.transform.length, 16);
  assert.equal(ts.root.children.length, 2);
  assert.ok(ts.root.children.every(c => !c.children && c.geometricError === 0 && canhNgang(c) <= 1400 * 1.05));
  assert.deepEqual((await fs.readdir(dir)).filter(f => f.endsWith('.glb')).sort(), cacLa(ts.root).map(c => c.content.uri).sort());
  const io = await getIO();
  const g = (await io.readBinary(await fs.readFile(path.join(dir, ts.root.children[0].content.uri)))).getRoot();
  const rows = docHangHaTang(g);
  assert.deepEqual(rows.map(h => h.ma).sort(), ['a', 'b', 'chung']);
  const c = rows.find(h => h.ma === 'chung');
  assert.deepEqual([c.dn, c.vat_lieu, c.cao_do_day, c.trang_thai], [315, '', 1.25, 'da-lam']);
});

test('gộp ô: trần dung lượng nhỏ thì giữ nguyên; chạy lại trên bản đã gộp không đổi gì', async t => {
  const nho = await lopMau(t);
  assert.equal((await gopLop(nho, { tranKB: 0.001, canhToiDaM: 1400 })).sau, 4);
  const dir = await lopMau(t);
  await gopLop(dir, { tranKB: 512, canhToiDaM: 1400 });
  const lan1 = await doc(dir);
  const r = await gopLop(dir, { tranKB: 512, canhToiDaM: 1400 });
  assert.deepEqual([r.truoc, r.sau], [2, 2]);
  assert.deepEqual(await doc(dir), lan1);
});

const V53 = 'data/tiles/songkhoai/v53';
test('v53 cấp nước: gộp không mất tam giác hay đối tượng, lệch vị trí dưới 1,5 cm', { skip: !existsSync(V53) }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gop53-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(path.join(V53, 'ngam-cap-nuoc'), dir, { recursive: true });
  const io = await getIO();
  const hopTheoMa = async () => {
    const out = new Map(), v = [];
    for (const c of cacLa((await doc(dir)).root)) {
      const r = (await io.readBinary(await fs.readFile(path.join(dir, c.content.uri)))).getRoot(), rows = docHangHaTang(r);
      for (const n of r.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) {
        const M = n.getWorldMatrix(), a = p.getAttribute('POSITION'), f = p.getAttribute('_FEATURE_ID_0');
        for (let i = 0; i < a.getCount(); i++) {
          a.getElement(i, v);
          const k = rows[f.getScalar(i)].ma;
          if (!out.has(k)) out.set(k, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
          const b = out.get(k);
          for (let j = 0; j < 3; j++) { const x = M[j] * v[0] + M[4 + j] * v[1] + M[8 + j] * v[2] + M[12 + j]; b[j] = Math.min(b[j], x); b[3 + j] = Math.max(b[3 + j], x); }
        }
      }
    }
    return out;
  };
  const truoc = await hopTheoMa();
  const r = await gopLop(dir, { tranKB: 512, canhToiDaM: 1400 });
  const sau = await hopTheoMa();
  assert.ok(r.sau < r.truoc / 3, `${r.truoc} → ${r.sau}`);
  assert.equal(sau.size, truoc.size);
  let lech = 0;
  for (const [k, a] of truoc) lech = Math.max(lech, ...a.map((x, i) => Math.abs(x - sau.get(k)[i])));
  assert.ok(lech < 0.015, `lệch ${lech} m`);
});
