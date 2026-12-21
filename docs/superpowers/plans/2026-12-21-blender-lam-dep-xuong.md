# Làm đẹp nhà xưởng mẫu bằng Blender — kế hoạch thực hiện (giai đoạn 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm pin mặt trời, thiết bị mái, cột/máng xối/ống thoát và chi tiết cửa vào khối xưởng của 4 mẫu
`models/factory_template_{S,M,L,XL}.glb`, dùng Blender chạy nền. Mẫu gốc giữ nguyên.

**Architecture:** Có ba bước tách rời.
1. Node (gltf-transform) đo "khung" của nút `factory_building_01` ra JSON.
2. Blender (`blender -b -P`) đọc JSON và dựng **chỉ phần chi tiết** thành một GLB riêng.
3. Node ghép GLB đó vào mẫu gốc thành các nút con `factory_building_01_details_<nhóm>`, dùng lại vật liệu trùng tên.

Một CLI gộp cả ba bước, kiểm ngân sách rồi ghi đè `models/`. Đưa lên cảnh web (lắp lại lô, dựng lại tile) là
giai đoạn 2, làm ở máy có dữ liệu đầy đủ.

**Tech Stack:** Node ≥ 22 (`node --test`), `@gltf-transform/core|functions|extensions` 4.5.1, Blender 5.3.1 (Python
`bpy`/`bmesh`, glTF importer/exporter có sẵn).

Spec: [docs/superpowers/specs/2026-12-21-blender-lam-dep-xuong-design.md](../specs/2026-12-21-blender-lam-dep-xuong-design.md)

---

## Bối cảnh cho người làm

- Mẫu xưởng là GLB không nén. Cây nút: `factory_template_X` › `factory` › `buildings` › `factory_building_01` ›
  `factory_building_01_{openings,roof,walls}`; XL còn có thêm `_facade` và `_rooftop_mep`. Nút con chỉ có phép tịnh
  tiến.
- Toạ độ dùng hệ glTF: Y hướng lên, đơn vị mét. Mọi số đo đều tính trong hệ cục bộ của `factory_building_01`.
- **M** (đo thật):
  - Tường `panel_wall`: x ∈ [−65, 65], z ∈ [−66,92; 66,92]. Đỉnh tường hai mặt dài cao 12 m, đỉnh hồi (x = 0, mặt
    ±z) cao 18,5 m.
  - Mái `roof_white` (nút roof tịnh tiến y = 11,7): mép mái x = ±65,6, y = 12,0; nóc x = 0, y = 18,56; z = ±67,52.
  - Bốn dải `skylight` rộng 1,2 m, tâm x = ±22,75 và ±45,5.
  - Năm cửa cuốn `shutter` (nút openings tịnh tiến x = 1,97): 4 cửa ở mặt +x rộng 4,4 m cao 4,8 m, đã có mái che
    `panel_grey` ở y 5,3–5,5; 1 cửa ở mặt −z với x ∈ [−3, 3], cao 5 m, chưa có mái che.
  - Cửa đi `door_dark` ở mặt +z.
- **XL:** mái bằng `roof_white` (trong nút walls) ở y = 22, tường chắn cao 23,2 m. `_rooftop_mep` tịnh tiến
  z = 98,64, lưới có z ∈ [−20, 20], nên vùng máy móc là z ∈ [78,64; 118,64]. Tháp kính `glass_blue` ở mặt +z.
- Web tô vật liệu theo tên (`src/scene/nha-xuong.js` → `opXuong`): `roof_*`, `glass*`, `panel_wall|panel_grey|wall_white`,
  `shutter`. Vì vậy chi tiết mới phải dùng **đúng tên vật liệu có sẵn**. `panel_grey` có normal map, nên cần UV.
- Đường dẫn Blender: `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`, có thể đổi bằng biến môi trường
  `BLENDER`.
- Lệnh test toàn bộ: `npm test`. Chạy một file: `node --test tests/<tên>.test.mjs`.
- `tests/out/` nằm trong `.gitignore`, ảnh kiểm tra để ở đó.

## Cấu trúc tệp

| Tệp | Trách nhiệm |
|---|---|
| Create `scripts/blender/khung-xuong.mjs` | Hàm thuần `doKhung(doc)` đo khung xưởng; `cumHop`; hằng `TEN_XUONG`, `TIEN_TO`; `nutXuong` |
| Create `scripts/blender/ghep-chi-tiet.mjs` | `ghepChiTiet(goc, chiTiet)`, `xoaChiTiet(doc)`, `donDep(doc)` |
| Create `scripts/blender/dung-chi-tiet.py` | Script Blender: khung.json → GLB chi tiết, in `KET_QUA {json}` |
| Create `scripts/blender/lam-dep-xuong.mjs` | CLI và `lamDepMau(buf, opts)`: đo → Blender → ghép → kiểm ngân sách → ghi |
| Modify `scripts/blender/xem-truoc.py` | Thêm tham số tuỳ chọn để khung hình theo tiền tố tên nút |
| Create `tests/blender-khung-xuong.test.mjs` | Test đo khung (mẫu thật M, XL và mẫu giả) |
| Create `tests/blender-ghep-chi-tiet.test.mjs` | Test ghép (Document giả) |
| Create `tests/blender-lam-dep.test.mjs` | Test tích hợp với Blender thật (bỏ qua nếu không có Blender) |
| Modify `models/factory_template_{S,M,L,XL}.glb` | Kết quả |
| Modify `Readme.Md` | Mục "Làm đẹp nhà xưởng mẫu bằng Blender" |

---

### Task 1: Đo khung xưởng (`khung-xuong.mjs`)

**Files:**
- Create: `scripts/blender/khung-xuong.mjs`
- Test: `tests/blender-khung-xuong.test.mjs`

- [ ] **Step 1: Viết test (đang hỏng)**

`tests/blender-khung-xuong.test.mjs`:

```js
// Đo khung nhà xưởng mẫu cho bước dựng chi tiết bằng Blender (scripts/blender/khung-xuong.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { Document, Logger } from '@gltf-transform/core';
import { getIO } from '../scripts/lap-lo/fit-template.mjs';
import { doKhung, cumHop } from '../scripts/blender/khung-xuong.mjs';

const docMau = async ten => (await getIO()).readBinary(await fs.readFile(new URL(`../models/factory_template_${ten}.glb`, import.meta.url)));
const near = (a, b, eps = 0.02, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b} (±${eps})`);

/** Mẫu giả: xưởng có tường panel_wall 20×40 cao 12 và mái roof_white theo danh sách tam giác (không chỉ số). */
function docGia(maiTamGiac) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buf = doc.createBuffer();
  const prim = (pts, vl) => doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pts.flat())).setBuffer(buf))
    .setMaterial(doc.createMaterial(vl));
  const tuong = [[-10, 0, -20], [10, 0, -20], [10, 12, -20], [-10, 0, -20], [10, 12, -20], [-10, 12, -20],
    [10, 0, 20], [10, 12, 20], [10, 12, -20], [-10, 0, 20], [-10, 12, 20], [-10, 12, -20]];
  const xuong = doc.createNode('factory_building_01')
    .addChild(doc.createNode('factory_building_01_walls').setMesh(doc.createMesh().addPrimitive(prim(tuong, 'panel_wall'))))
    .addChild(doc.createNode('factory_building_01_roof').setMesh(doc.createMesh().addPrimitive(prim(maiTamGiac, 'roof_white'))));
  doc.createScene().addChild(doc.createNode('buildings').addChild(xuong));
  return doc;
}

test('cumHop: tam giác chạm nhau gộp thành một hộp, hộp xa nhau tách riêng', () => {
  const p = { pts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [5, 0, 0], [6, 0, 0], [6, 1, 0]], tris: [[0, 1, 2], [3, 4, 5], [6, 7, 8]] };
  const h = cumHop([p]);
  assert.equal(h.length, 2);
  assert.deepEqual(h[0], { min: [0, 0, 0], max: [1, 1, 1] });
  assert.deepEqual(h[1], { min: [5, 0, 0], max: [6, 1, 0] });
});

test('doKhung M: mái dốc nóc dọc z, tường 130 × 133,84, 4 dải lấy sáng, 5 cửa cuốn', async () => {
  const k = doKhung(await docMau('M'), { mau: 'M' });
  assert.equal(k.mau, 'M');
  assert.equal(k.kieuMai, 'doc');
  assert.deepEqual([k.tuong.x0, k.tuong.x1, k.tuong.z0, k.tuong.z1], [-65, 65, -66.92, 66.92]);
  assert.equal(k.tuong.cao, 12);
  assert.equal(k.tuong.dinh, 18.5);
  assert.equal(k.mai.xNoc, 0);
  near(k.mai.yDiem, 12);
  near(k.mai.yNoc, 18.56);
  assert.deepEqual([k.mai.x0, k.mai.x1, k.mai.z0, k.mai.z1], [-65.6, 65.6, -67.52, 67.52]);
  assert.deepEqual(k.sang.map(s => Math.round((s.x0 + s.x1) * 50) / 100), [-45.5, -22.75, 22.75, 45.5]);
  assert.equal(k.cua.length, 5);
  const px = k.cua.filter(c => c.mat === '+x');
  assert.equal(px.length, 4);
  assert.ok(px.every(c => c.maiChe && c.cao === 4.8), JSON.stringify(px));
  const mz = k.cua.find(c => c.mat === '-z');
  assert.deepEqual([mz.a0, mz.a1, mz.cao, mz.maiChe], [-3, 3, 5, false]);
  assert.equal(k.matTien, '+z');
  assert.deepEqual(k.cam, []);
  assert.ok(k.vatCan.some(v => v.vl === 'door_dark' && v.mat === '+z'));
});

test('doKhung XL: mái bằng cao 22, có vùng máy móc trên mái, tháp kính là vật cản mặt +z', async () => {
  const k = doKhung(await docMau('XL'), { mau: 'XL' });
  assert.equal(k.kieuMai, 'bang');
  assert.equal(k.mai.y, 22);
  assert.ok(k.tuong.cao > k.mai.y, `tường chắn ${k.tuong.cao} phải cao hơn mặt mái`);
  assert.equal(k.cam.length, 1);
  near(k.cam[0].z0, 78.64, 0.05);
  near(k.cam[0].z1, 118.64, 0.05);
  assert.ok(k.cua.length >= 8, `${k.cua.length} cửa cuốn`);
  assert.ok(k.cua.every(c => ['+x', '-x', '+z', '-z'].includes(c.mat)));
  assert.ok(k.vatCan.some(v => v.vl === 'glass_blue' && v.mat === '+z'));
  assert.equal(k.matTien, '+z');
});

test('doKhung: hai mái dốc nóc dọc z (mẫu giả) → kieuMai doc, không cửa → mặt tiền −z', () => {
  const mai = [[-10, 12, -20], [0, 16, -20], [0, 16, 20], [-10, 12, -20], [0, 16, 20], [-10, 12, 20],
    [10, 12, -20], [10, 12, 20], [0, 16, 20], [10, 12, -20], [0, 16, 20], [0, 16, -20]];
  const k = doKhung(docGia(mai));
  assert.equal(k.kieuMai, 'doc');
  assert.deepEqual([k.mai.xNoc, k.mai.yNoc, k.mai.yDiem], [0, 16, 12]);
  assert.equal(k.tuong.cao, 12);
  assert.deepEqual(k.cua, []);
  assert.equal(k.matTien, '-z');
});

test('doKhung: nóc chạy dọc trục x → ném "mái lạ"', () => {
  const mai = [[-10, 12, -20], [10, 12, -20], [10, 16, 0], [-10, 12, -20], [10, 16, 0], [-10, 16, 0],
    [-10, 12, 20], [10, 16, 0], [10, 12, 20], [-10, 12, 20], [-10, 16, 0], [10, 16, 0]];
  assert.throws(() => doKhung(docGia(mai)), /mái lạ/);
});

test('doKhung: không có factory_building_01 → ném', () => {
  const doc = new Document();
  doc.createScene().addChild(doc.createNode('khac'));
  assert.throws(() => doKhung(doc), /factory_building_01/);
});
```

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/blender-khung-xuong.test.mjs`
Expected: FAIL, `Cannot find module '.../scripts/blender/khung-xuong.mjs'`.

- [ ] **Step 3: Viết `scripts/blender/khung-xuong.mjs`**

```js
// Đo "khung" nhà xưởng mẫu (nút factory_building_01 của models/factory_template_*.glb) cho bước dựng chi tiết bằng Blender
// (scripts/blender/dung-chi-tiet.py). Hàm THUẦN trên Document của @gltf-transform/core — không đọc/ghi tệp.
//   doKhung(doc, { mau }) → { mau, kieuMai: 'doc' | 'bang', tuong, mai, sang, cua, vatCan, cam, matTien }
//     tuong  { x0, x1, z0, z1, cao (đỉnh tường hai mặt ±x), dinh (đỉnh cao nhất) }
//     mai    'doc': { xNoc, yNoc, yDiem, x0, x1, z0, z1 } (nóc dọc trục z)   'bang': { y, x0, x1, z0, z1 }
//     sang   dải lấy sáng skylight [{ x0, x1, z0, z1 }]
//     cua    cửa cuốn [{ mat: '+x'|'-x'|'+z'|'-z', a0, a1 (dọc tường: z với ±x, x với ±z), cao, maiChe }]
//     vatCan vật cản trên mặt tường (cửa cuốn, cửa đi, mái che, kính glass_blue) [{ mat, vl, a0, a1, y0, y1 }]
//     cam    vùng cấm trên mái (nút *rooftop* / *mep*) [{ x0, x1, z0, z1 }]
//     matTien mặt có nhiều cửa đi door_dark nhất (không có → '-z')
// Toạ độ: hệ cục bộ của factory_building_01 (glTF, Y lên, mét), làm tròn cm. Bỏ qua các nút chi tiết đã ghép (TIEN_TO).
// Mái không phải "hai mái dốc, nóc dọc trục z" hay "mái bằng" → ném lỗi "mái lạ" (không đoán).
export const TEN_XUONG = 'factory_building_01';
export const TIEN_TO = 'factory_building_01_details_';
const MAT = ['+x', '-x', '+z', '-z'];
const r2 = v => Math.round(v * 100) / 100 || 0;

export function nutXuong(doc) {
  const n = doc.getRoot().listNodes().find(x => x.getName() === TEN_XUONG);
  if (!n) throw new Error(`không có nút ${TEN_XUONG}`);
  return n;
}

const nhan = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

function hop(pts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
  return { min, max };
}

/** Primitive dưới các nút con trực tiếp của xưởng (trừ chi tiết): { nut, vl, pts (hệ xưởng), tris: [[i, j, k]…] }. */
function layHinh(xuong) {
  const out = [];
  for (const c of xuong.listChildren()) {
    if (c.getName().startsWith(TIEN_TO) || !c.getMesh()) continue;
    const m = c.getMatrix();
    for (const p of c.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), v = [0, 0, 0], pts = [];
      for (let i = 0; i < pos.getCount(); i++) pts.push(nhan(m, pos.getElement(i, v)));
      const idx = p.getIndices() ? Array.from(p.getIndices().getArray()) : pts.map((_, i) => i);
      const tris = [];
      for (let i = 0; i + 2 < idx.length; i += 3) tris.push([idx[i], idx[i + 1], idx[i + 2]]);
      out.push({ nut: c.getName(), vl: p.getMaterial()?.getName() ?? '', pts, tris });
    }
  }
  return out;
}

/** Gộp tam giác của các primitive thành các hộp rời nhau (hộp bao chạm nhau trong `tol` m thì gộp). Sắp theo x, z, y. */
export function cumHop(prims, tol = 0.05) {
  let hs = [];
  for (const p of prims) for (const t of p.tris) hs.push(hop(t.map(i => p.pts[i])));
  for (let doi = true; doi;) {
    doi = false;
    const moi = [];
    for (const h of hs) {
      const g = moi.find(k => [0, 1, 2].every(a => k.min[a] <= h.max[a] + tol && h.min[a] <= k.max[a] + tol));
      if (g) {
        for (let a = 0; a < 3; a++) { g.min[a] = Math.min(g.min[a], h.min[a]); g.max[a] = Math.max(g.max[a], h.max[a]); }
        doi = true;
      } else moi.push({ min: [...h.min], max: [...h.max] });
    }
    hs = moi;
  }
  return hs.sort((a, b) => a.min[0] - b.min[0] || a.min[2] - b.min[2] || a.min[1] - b.min[1]);
}

/** Mặt tường gần hộp nhất (khoảng cách từ mặt phẳng tường tới mặt gần của hộp ≤ tol), hoặc null. */
function matGan(h, t, tol) {
  const d = [
    ['+x', Math.min(Math.abs(h.min[0] - t.x1), Math.abs(h.max[0] - t.x1))],
    ['-x', Math.min(Math.abs(h.min[0] - t.x0), Math.abs(h.max[0] - t.x0))],
    ['+z', Math.min(Math.abs(h.min[2] - t.z1), Math.abs(h.max[2] - t.z1))],
    ['-z', Math.min(Math.abs(h.min[2] - t.z0), Math.abs(h.max[2] - t.z0))],
  ].sort((a, b) => a[1] - b[1]);
  return d[0][1] <= tol ? d[0][0] : null;
}
const doan = (h, mat) => (mat === '+x' || mat === '-x' ? [r2(h.min[2]), r2(h.max[2])] : [r2(h.min[0]), r2(h.max[0])]);

export function doKhung(doc, { mau = '' } = {}) {
  const xuong = nutXuong(doc);
  const hinh = layHinh(xuong);
  const theoVl = re => hinh.filter(p => re.test(p.vl));
  const ptsTuong = theoVl(/^panel_wall$/).flatMap(p => p.pts);
  if (!ptsTuong.length) throw new Error(`${mau}: không thấy tường panel_wall`);
  const ht = hop(ptsTuong);
  const [x0, , z0] = ht.min, [x1, , z1] = ht.max;
  const matDoc = ptsTuong.filter(p => Math.abs(p[0] - x0) < 0.05 || Math.abs(p[0] - x1) < 0.05);
  const tuong = { x0: r2(x0), x1: r2(x1), z0: r2(z0), z1: r2(z1), cao: r2(Math.max(...matDoc.map(p => p[1]))), dinh: r2(ht.max[1]) };

  const ptsMai = theoVl(/^roof_white$/).flatMap(p => p.pts);
  if (!ptsMai.length) throw new Error(`${mau}: không thấy mái roof_white`);
  const hm = hop(ptsMai);
  let kieuMai, mai;
  if (hm.max[1] - hm.min[1] < 0.05) {
    kieuMai = 'bang';
    mai = { y: r2(hm.min[1]), x0: r2(hm.min[0]), x1: r2(hm.max[0]), z0: r2(hm.min[2]), z1: r2(hm.max[2]) };
  } else {
    const noc = ptsMai.filter(p => p[1] > hm.max[1] - 0.01), thap = ptsMai.filter(p => p[1] < hm.min[1] + 0.01);
    const xs = noc.map(p => p[0]), zs = noc.map(p => p[2]);
    if (Math.max(...xs) - Math.min(...xs) > 0.05) throw new Error(`${mau}: mái lạ — nóc không chạy dọc trục z`);
    if (Math.max(...zs) - Math.min(...zs) < 0.9 * (hm.max[2] - hm.min[2])) throw new Error(`${mau}: mái lạ — nóc không chạy hết chiều dài`);
    if (!thap.every(p => Math.abs(p[0] - hm.min[0]) < 0.05 || Math.abs(p[0] - hm.max[0]) < 0.05)) throw new Error(`${mau}: mái lạ — mép thấp không nằm ở hai mép x`);
    if (ptsMai.length !== noc.length + thap.length) throw new Error(`${mau}: mái lạ — có đỉnh giữa nóc và mép (nhiều nhịp/răng cưa)`);
    kieuMai = 'doc';
    mai = { xNoc: r2(xs[0]), yNoc: r2(hm.max[1]), yDiem: r2(hm.min[1]), x0: r2(hm.min[0]), x1: r2(hm.max[0]), z0: r2(hm.min[2]), z1: r2(hm.max[2]) };
  }

  const sang = cumHop(theoVl(/^skylight$/)).map(h => ({ x0: r2(h.min[0]), x1: r2(h.max[0]), z0: r2(h.min[2]), z1: r2(h.max[2]) }));

  const maiChe = cumHop(hinh.filter(p => p.vl === 'panel_grey' && /openings/.test(p.nut) && Math.min(...p.pts.map(q => q[1])) > 3));
  const vatCan = [];
  const themVatCan = (hops, vl, tol) => {
    for (const h of hops) {
      const mat = matGan(h, tuong, tol);
      if (mat) { const [a0, a1] = doan(h, mat); vatCan.push({ mat, vl, a0, a1, y0: r2(h.min[1]), y1: r2(h.max[1])}); }
    }
  };
  const cuaCuon = cumHop(theoVl(/^shutter$/));
  themVatCan(cuaCuon, 'shutter', 0.6);
  themVatCan(cumHop(theoVl(/^door_dark$/)), 'door_dark', 0.6);
  themVatCan(maiChe, 'panel_grey', 0.6);
  themVatCan(cumHop(theoVl(/^glass_blue$/)), 'glass_blue', 1.5);

  const cua = [];
  for (const h of cuaCuon) {
    const mat = matGan(h, tuong, 0.6);
    if (!mat) continue;
    const [a0, a1] = doan(h, mat);
    const che = maiChe.some(m => matGan(m, tuong, 0.6) === mat && (([b0, b1]) => b0 < a1 && a0 < b1)(doan(m, mat)));
    cua.push({ mat, a0, a1, cao: r2(h.max[1]), maiChe: che });
  }

  const cam = [...new Set(hinh.filter(p => /rooftop|mep/i.test(p.nut)).map(p => p.nut))].map(nut => {
    const h = hop(hinh.filter(p => p.nut === nut).flatMap(p => p.pts));
    return { x0: r2(h.min[0]), x1: r2(h.max[0]), z0: r2(h.min[2]), z1: r2(h.max[2]) };
  });

  const dem = Object.fromEntries(MAT.map(m => [m, vatCan.filter(v => v.vl === 'door_dark' && v.mat === m).length]));
  const best = MAT.reduce((a, b) => (dem[b] > dem[a] ? b : a), '-z');
  const matTien = dem[best] > 0 ? best : '-z';

  return { mau, kieuMai, tuong, mai, sang, cua, vatCan, cam, matTien };
}
```

- [ ] **Step 4: Chạy test, phải qua**

Run: `node --test tests/blender-khung-xuong.test.mjs`
Expected: PASS cả 6 test.

Nếu test M hỏng ở `cua` hay `matTien`, in khung ra để xem số thật:
`node -e "import('./scripts/lap-lo/fit-template.mjs').then(async f=>{const {doKhung}=await import('./scripts/blender/khung-xuong.mjs');const d=await (await f.getIO()).read('models/factory_template_M.glb');console.log(JSON.stringify(doKhung(d,{mau:'M'}),null,1))})"`.
Sửa **code**, không nới test, trừ khi số đo thật khác số ghi trong mục "Bối cảnh". Gặp trường hợp đó thì sửa cả
mục Bối cảnh.

- [ ] **Step 5: Commit**

```bash
git add scripts/blender/khung-xuong.mjs tests/blender-khung-xuong.test.mjs
git commit -m "feat(blender): đo khung nhà xưởng mẫu (mái, tường, cửa, vùng cấm) cho bước dựng chi tiết"
```

---

### Task 2: Ghép chi tiết vào mẫu (`ghep-chi-tiet.mjs`)

**Files:**
- Create: `scripts/blender/ghep-chi-tiet.mjs`
- Test: `tests/blender-ghep-chi-tiet.test.mjs`

- [ ] **Step 1: Viết test (đang hỏng)**

`tests/blender-ghep-chi-tiet.test.mjs`:

```js
// Ghép GLB chi tiết vào nhà xưởng mẫu (scripts/blender/ghep-chi-tiet.mjs) — Document giả.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, Logger } from '@gltf-transform/core';
import { KHRMaterialsIOR } from '@gltf-transform/extensions';
import { getIO } from '../scripts/lap-lo/fit-template.mjs';
import { ghepChiTiet, xoaChiTiet } from '../scripts/blender/ghep-chi-tiet.mjs';
import { TIEN_TO } from '../scripts/blender/khung-xuong.mjs';

const SILENT = new Logger(Logger.Verbosity.SILENT);
const tamGiac = (doc, buf, vl) => doc.createMesh().addPrimitive(doc.createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf))
  .setMaterial(vl));

function docGoc() {
  const doc = new Document();
  doc.setLogger(SILENT);
  const buf = doc.createBuffer();
  const xuong = doc.createNode('factory_building_01').setExtras({ ma: 'X' })
    .addChild(doc.createNode('factory_building_01_walls').setMesh(tamGiac(doc, buf, doc.createMaterial('galvanized'))));
  doc.createScene().addChild(doc.createNode('factory_template_T').setExtras({ lot_id: 'T' }).addChild(doc.createNode('buildings').addChild(xuong)));
  return doc;
}

function docChiTiet({ tenLa = null } = {}) {
  const doc = new Document();
  doc.setLogger(SILENT);
  const buf = doc.createBuffer();
  const pin = doc.createMaterial('solar_panel');
  pin.setExtension('KHR_materials_ior', doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(1.5));
  doc.createScene()
    .addChild(doc.createNode(tenLa ?? TIEN_TO + 'tuong').setMesh(tamGiac(doc, buf, doc.createMaterial('galvanized'))))
    .addChild(doc.createNode(TIEN_TO + 'solar').setMesh(tamGiac(doc, buf, pin)));
  return doc;
}

const demDoc = doc => {
  const r = doc.getRoot();
  return { nodes: r.listNodes().length, meshes: r.listMeshes().length, mats: r.listMaterials().length, acc: r.listAccessors().length };
};

test('ghepChiTiet: gắn dưới factory_building_01, dùng lại vật liệu trùng tên, bỏ KHR_materials_*, một buffer, một cảnh', async () => {
  const goc = docGoc();
  const kq = await ghepChiTiet(goc, docChiTiet());
  assert.deepEqual(kq.them, [TIEN_TO + 'solar', TIEN_TO + 'tuong']);
  assert.deepEqual(kq.vatLieuMoi, ['solar_panel']);
  assert.equal(kq.tris, 2);
  const root = goc.getRoot();
  const xuong = root.listNodes().find(n => n.getName() === 'factory_building_01');
  assert.equal(xuong.listChildren()[0].getName(), 'factory_building_01_walls', 'nút con đầu tiên vẫn là nút gốc');
  assert.deepEqual(xuong.listChildren().map(n => n.getName()).sort(), ['factory_building_01_walls', TIEN_TO + 'solar', TIEN_TO + 'tuong'].sort());
  assert.deepEqual(root.listMaterials().map(m => m.getName()).sort(), ['galvanized', 'solar_panel']);
  assert.equal(root.listBuffers().length, 1);
  assert.equal(root.listScenes().length, 1);
  assert.deepEqual(root.listExtensionsUsed().map(e => e.extensionName), []);
  assert.deepEqual(xuong.getExtras(), { ma: 'X' });
  assert.ok((await (await getIO()).writeBinary(goc)).byteLength > 0);
});

test('ghepChiTiet hai lần = một lần (xoá chi tiết cũ trước khi gắn)', async () => {
  const goc = docGoc();
  await ghepChiTiet(goc, docChiTiet());
  const a = demDoc(goc);
  await ghepChiTiet(goc, docChiTiet());
  assert.deepEqual(demDoc(goc), a);
  assert.equal(xoaChiTiet(goc), 2);
});

test('ghepChiTiet: nút trong GLB chi tiết không có tiền tố → ném, mẫu gốc không đổi số nút gốc', async () => {
  const goc = docGoc();
  await assert.rejects(() => ghepChiTiet(goc, docChiTiet({ tenLa: 'cube' })), /nút lạ/);
});
```

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/blender-ghep-chi-tiet.test.mjs`
Expected: FAIL, `Cannot find module '.../scripts/blender/ghep-chi-tiet.mjs'`.

- [ ] **Step 3: Viết `scripts/blender/ghep-chi-tiet.mjs`**

```js
// Ghép GLB chi tiết (Blender xuất, scripts/blender/dung-chi-tiet.py) vào nhà xưởng mẫu — sửa Document gốc tại chỗ.
//   xoaChiTiet(doc) → số nút chi tiết đã gỡ khỏi factory_building_01 (chưa dọn mesh/accessor mồ côi — gọi donDep)
//   donDep(doc)     → prune vật liệu, texture, mesh, accessor không dùng (KHÔNG đụng nút: giữ nguyên cây nút của mẫu)
//   ghepChiTiet(goc, chiTiet) → { them: [tên nút], tris, vatLieuMoi: [tên vật liệu không có trong mẫu] }
// Chi tiết thành nút con `factory_building_01_details_<nhóm>` của factory_building_01, gắn SAU các nút con cũ (fit-template và
// test của nó lấy nút con đầu tiên có mesh). Vật liệu trùng tên → vật liệu của mẫu; vật liệu mới bỏ các phần mở rộng
// (KHR_materials_*) Blender tự thêm. Chạy lại: gỡ chi tiết cũ trước → kết quả như chạy một lần.
import { PropertyType } from '@gltf-transform/core';
import { mergeDocuments, prune, unpartition } from '@gltf-transform/functions';
import { nutXuong, TIEN_TO } from './khung-xuong.mjs';

export function xoaChiTiet(doc) {
  let n = 0;
  const xoa = node => { for (const c of node.listChildren()) xoa(c); node.dispose(); };
  for (const c of nutXuong(doc).listChildren()) if (c.getName().startsWith(TIEN_TO)) { xoa(c); n++; }
  return n;
}

export async function donDep(doc) {
  await doc.transform(prune({
    propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.MESH, PropertyType.PRIMITIVE, PropertyType.ACCESSOR],
    keepAttributes: true, keepLeaves: true,
  }));
}

const demTris = mesh => mesh.listPrimitives()
  .reduce((s, p) => s + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);

export async function ghepChiTiet(goc, chiTiet) {
  const xuong = nutXuong(goc), root = goc.getRoot();
  // kiểm trước khi đụng mẫu gốc
  for (const s of chiTiet.getRoot().listScenes()) for (const n of s.listChildren()) {
    if (!n.getName().startsWith(TIEN_TO) || !n.getMesh()) throw new Error(`nút lạ trong GLB chi tiết: "${n.getName()}"`);
  }
  xoaChiTiet(goc);
  const vlGoc = new Map(root.listMaterials().map(m => [m.getName(), m]));
  const extCu = new Set(root.listExtensionsUsed().map(e => e.extensionName));
  const canhCu = new Set(root.listScenes());
  mergeDocuments(goc, chiTiet);
  const them = [], vatLieuMoi = [];
  let tris = 0;
  for (const s of root.listScenes()) {
    if (canhCu.has(s)) continue;
    for (const n of s.listChildren()) {
      s.removeChild(n);
      xuong.addChild(n);
      them.push(n.getName());
      tris += demTris(n.getMesh());
      for (const p of n.getMesh().listPrimitives()) {
        const vl = p.getMaterial(), ten = vl?.getName() ?? '';
        if (vlGoc.has(ten)) { p.setMaterial(vlGoc.get(ten)); continue; }
        if (!vatLieuMoi.includes(ten)) vatLieuMoi.push(ten);
        for (const e of vl?.listExtensions() ?? []) vl.setExtension(e.extensionName, null);
      }
    }
    s.dispose();
  }
  for (const e of root.listExtensionsUsed()) if (!extCu.has(e.extensionName)) e.dispose();
  await goc.transform(unpartition());
  await donDep(goc);
  return { them: them.sort(), tris: Math.round(tris), vatLieuMoi: vatLieuMoi.sort() };
}
```

- [ ] **Step 4: Chạy test, phải qua**

Run: `node --test tests/blender-ghep-chi-tiet.test.mjs`
Expected: PASS cả 3 test.

- [ ] **Step 5: Commit**

```bash
git add scripts/blender/ghep-chi-tiet.mjs tests/blender-ghep-chi-tiet.test.mjs
git commit -m "feat(blender): ghép GLB chi tiết vào xưởng mẫu, dùng lại vật liệu trùng tên, chạy lại không cộng dồn"
```

---

### Task 3: Script Blender dựng chi tiết (`dung-chi-tiet.py`)

**Files:**
- Create: `scripts/blender/dung-chi-tiet.py`

Script này chạy trong Blender nên không có test `node --test` riêng. Task 4 có test tích hợp gọi nó.

- [ ] **Step 1: Viết `scripts/blender/dung-chi-tiet.py`**

```python
"""Dựng chi tiết nhà xưởng mẫu từ khung (scripts/blender/khung-xuong.mjs) → GLB chỉ gồm chi tiết.

  blender -b --factory-startup -P scripts/blender/dung-chi-tiet.py -- <khung.json> <ra.glb>

Toạ độ khung và GLB ra: hệ cục bộ của factory_building_01, glTF Y lên, mét. Mỗi nhóm (solar, mai, tuong, cua; nhóm
rỗng thì bỏ) là một đối tượng `factory_building_01_details_<nhóm>`. Vật liệu đặt đúng tên vật liệu có sẵn của mẫu
(ghep-chi-tiet.mjs thay bằng vật liệu gốc), trừ `solar_panel` (mới, ảnh lưới tấm pin). Hướng mặt tính theo tâm khối
(khối lồi) nên không cần recalc normal. In một dòng `KET_QUA {json}` cho lam-dep-xuong.mjs.
"""
import json
import math
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
with open(argv[0], encoding='utf-8') as f:
    K = json.load(f)
RA = argv[1]
T, M = K['tuong'], K['mai']
DOC = K['kieuMai'] == 'doc'
TIEN_TO = 'factory_building_01_details_'
UV_M = 2.0                  # vật liệu có normal map: 1 đơn vị UV = 2 m
HANG, KHOI, LOI = 2.0, 3, 1.0   # pin mái dốc: hàng 2 m theo dốc, 3 hàng rồi lối đi 1 m
CANH = ('+x', '-x', '+z', '-z')
SAU_HOP = {'+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z'}   # mặt hộp áp vào tường


# ───────── lưới ─────────
MAT_HOP = {'-x': (0, 4, 6, 2), '+x': (1, 3, 7, 5), '-y': (0, 1, 5, 4), '+y': (2, 6, 7, 3), '-z': (0, 2, 3, 1), '+z': (4, 5, 7, 6)}


class Nhom:
    def __init__(self, ten):
        self.ten, self.v, self.f, self.m, self.uv = ten, [], [], [], []

    def dinh(self, pts):
        i = len(self.v)
        self.v.extend(pts)
        return list(range(i, i + len(pts)))

    def mat(self, idx, vl, tam, uv=None):
        """Thêm mặt; đảo vòng nếu pháp tuyến (Newell) không hướng ra xa `tam`."""
        p = [self.v[i] for i in idx]
        nx = ny = nz = 0.0
        for k in range(len(p)):
            (x0, y0, z0), (x1, y1, z1) = p[k], p[(k + 1) % len(p)]
            nx += (y0 - y1) * (z0 + z1)
            ny += (z0 - z1) * (x0 + x1)
            nz += (x0 - x1) * (y0 + y1)
        c = [sum(q[a] for q in p) / len(p) for a in range(3)]
        if nx * (c[0] - tam[0]) + ny * (c[1] - tam[1]) + nz * (c[2] - tam[2]) < 0:
            idx = list(reversed(idx))
            uv = list(reversed(uv)) if uv else None
        self.f.append(tuple(idx))
        self.m.append(vl)
        self.uv.append(uv)

    def hop(self, a, b, vl, bo=()):
        """Hộp trục [a, b]; `bo`: tên mặt bỏ ('-x', '+y', …)."""
        g = self.dinh([(b[0] if i & 1 else a[0], b[1] if i & 2 else a[1], b[2] if i & 4 else a[2]) for i in range(8)])
        tam = [(a[k] + b[k]) / 2 for k in range(3)]
        for ten, q in MAT_HOP.items():
            if ten not in bo:
                self.mat([g[i] for i in q], vl, tam)

    def tru(self, x, y, z, r, h, vl, n=8, r_tren=None, nap=True):
        rt = r if r_tren is None else r_tren
        goc = [2 * math.pi * i / n for i in range(n)]
        d = self.dinh([(x + r * math.cos(g), y, z + r * math.sin(g)) for g in goc])
        t = self.dinh([(x + rt * math.cos(g), y + h, z + rt * math.sin(g)) for g in goc])
        tam = (x, y + h / 2, z)
        for i in range(n):
            j = (i + 1) % n
            self.mat([d[i], d[j], t[j], t[i]], vl, tam)
        if nap:
            self.mat(t, vl, (x, y, z))

    def tam_pin(self, tren, uv):
        """Tấm pin: mặt trên `tren` (4 góc theo vòng) + gờ dày 0,05 m ở cạnh thấp nhất."""
        i = self.dinh(tren)
        tam = [sum(p[a] for p in tren) / 4 for a in range(3)]
        tam[1] -= 0.025
        self.mat(i, 'solar_panel', (tam[0], tam[1] - 1, tam[2]), uv)
        k = min(range(4), key=lambda e: tren[e][1] + tren[(e + 1) % 4][1])
        a, b = tren[k], tren[(k + 1) % 4]
        j = self.dinh([(a[0], a[1] - 0.05, a[2]), (b[0], b[1] - 0.05, b[2])])
        self.mat([i[k], i[(k + 1) % 4], j[1], j[0]], 'solar_panel', tam)

    def tri(self):
        return sum(len(f) - 2 for f in self.f)


def uv_tu_dong(pts):
    """Chiếu hộp: bỏ trục pháp tuyến trội, 1 đơn vị UV = UV_M mét."""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[0], pts[1], pts[2]
    ux, uy, uz, vx, vy, vz = bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az
    n = (abs(uy * vz - uz * vy), abs(uz * vx - ux * vz), abs(ux * vy - uy * vx))
    a, b = [(1, 2), (0, 2), (0, 1)][n.index(max(n))]
    return [(p[a] / UV_M, p[b] / UV_M) for p in pts]


# ───────── vật liệu ─────────
VL = {}


def bsdf_cua(m):
    try:
        m.use_nodes = True
    except (AttributeError, TypeError):
        pass
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    return b


def anh_pin():
    w, h = 64, 128   # một ảnh = một tấm 1 m (u) × 2 m (v)
    img = bpy.data.images.new('solar_panel_cells', w, h, alpha=False)
    px = []
    for j in range(h):
        for i in range(w):
            if i < 2 or i >= w - 2 or j < 2 or j >= h - 2:
                c = (0.55, 0.57, 0.60)      # khung nhôm
            elif i % 10 == 1 or j % 10 == 1:
                c = (0.10, 0.13, 0.22)      # khe giữa tế bào
            else:
                c = (0.03, 0.05, 0.12)      # tế bào
            px.extend((c[0], c[1], c[2], 1.0))
    img.pixels = px
    try:
        img.pack()
    except RuntimeError:
        pass
    return img


def vat_lieu(ten):
    if ten not in VL:
        m = bpy.data.materials.new(ten)
        b = bsdf_cua(m)
        if ten == 'solar_panel':
            b.inputs['Metallic'].default_value = 0.3
            b.inputs['Roughness'].default_value = 0.25
            tex = m.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = anh_pin()
            m.node_tree.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        VL[ten] = m
    return VL[ten]


def tao(n):
    if not n.f:
        return
    dung = sorted({i for f in n.f for i in f})
    moi = {c: k for k, c in enumerate(dung)}
    me = bpy.data.meshes.new(TIEN_TO + n.ten)
    me.from_pydata([(x, -z, y) for (x, y, z) in (n.v[i] for i in dung)], [], [tuple(moi[i] for i in f) for f in n.f])
    ds = sorted(set(n.m))
    for t in ds:
        me.materials.append(vat_lieu(t))
    lop = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        k = poly.index
        poly.material_index = ds.index(n.m[k])
        uv = n.uv[k] or uv_tu_dong([n.v[i] for i in n.f[k]])
        for li, u in zip(poly.loop_indices, uv):
            lop.data[li].uv = u
    me.update()
    ob = bpy.data.objects.new(TIEN_TO + n.ten, me)
    bpy.context.scene.collection.objects.link(ob)


# ───────── bố trí ─────────
def tru_doan(a, b, cat):
    ds = [(a, b)]
    for c0, c1 in cat:
        moi = []
        for s0, s1 in ds:
            if c1 <= s0 or c0 >= s1:
                moi.append((s0, s1))
                continue
            if c0 > s0:
                moi.append((s0, c0))
            if c1 < s1:
                moi.append((c1, s1))
        ds = moi
    return ds


def chia_doan(a, b, dai, khe):
    if b - a <= 0:
        return []
    n = max(1, math.ceil((b - a + khe) / (dai + khe)))
    l = (b - a - khe * (n - 1)) / n
    return [(a + i * (l + khe), a + i * (l + khe) + l) for i in range(n)]


def xep_hang(a, b):
    out, x = [], a
    while b - x >= HANG - 1e-6:
        w = min(KHOI * HANG, math.floor((b - x + 1e-6) / HANG) * HANG)
        out.append((x, x + w))
        x += w + LOI
    return out


def y_mai(x):
    nua = (M['x1'] - M['x0']) / 2
    return M['yNoc'] - (M['yNoc'] - M['yDiem']) * abs(x - M['xNoc']) / nua


def pin_doc(n):
    xN, dt = M['xNoc'], 0.0
    zs = chia_doan(M['z0'] + 1.5, M['z1'] - 1.5, 30.0, 1.0)
    cat = [(s['x0'] - 1.0, s['x1'] + 1.0) for s in K['sang']]
    for lo, hi in ((xN + 5.5, M['x1'] - 3.0), (M['x0'] + 3.0, xN - 5.5)):
        for a, b in tru_doan(lo, hi, cat):
            for xa, xb in xep_hang(a, b):
                ya, yb = y_mai(xa) + 0.2, y_mai(xb) + 0.2
                for za, zb in zs:
                    uv = [(0, 0), (0, (xb - xa) / HANG), (zb - za, (xb - xa) / HANG), (zb - za, 0)]
                    n.tam_pin([(xa, ya, za), (xb, yb, za), (xb, yb, zb), (xa, ya, zb)], uv)
                    dt += (xb - xa) * (zb - za)
    return dt


def pin_bang(n):
    y, dt = M['y'], 0.0
    sau, cao = 2.0 * math.cos(math.radians(10)), 2.0 * math.sin(math.radians(10))
    cam = [(c['x0'] - 2, c['x1'] + 2, c['z0'] - 2, c['z1'] + 2) for c in K['cam']]
    z = T['z0'] + 2.5
    while z + sau <= T['z1'] - 2.5:
        cat = [(a0, a1) for a0, a1, b0, b1 in cam if b0 < z + sau and z < b1]
        for a, b in tru_doan(T['x0'] + 2.5, T['x1'] - 2.5, cat):
            for xa, xb in chia_doan(a, b, 90.0, 1.0):
                if xb - xa < 4:
                    continue
                lo, hi = y + 0.3, y + 0.3 + cao     # mép thấp phía +z
                uv = [(0, 0), (xb - xa, 0), (xb - xa, 1), (0, 1)]
                n.tam_pin([(xa, hi, z), (xb, hi, z), (xb, lo, z + sau), (xa, lo, z + sau)], uv)
                dt += (xb - xa) * sau
        z += 3.0
    return dt


def mai_doc(n):
    xN, yN = M['xNoc'], M['yNoc']
    L, zc = M['z1'] - M['z0'], (M['z0'] + M['z1']) / 2
    za, zb = zc - 0.3 * L, zc + 0.3 * L
    # mái gió (cửa trời) dọc nóc: thân hộp + mũ hai mái
    n.hop((xN - 1.5, yN - 0.25, za), (xN + 1.5, yN + 0.9, zb), 'galvanized', bo=('-y',))
    yb = yN + 0.9
    i = n.dinh([(xN - 1.9, yb, za), (xN + 1.9, yb, za), (xN + 1.9, yb, zb), (xN - 1.9, yb, zb), (xN, yb + 0.5, za), (xN, yb + 0.5, zb)])
    tam = (xN, yb + 0.2, zc)
    for q in ((0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (3, 5, 2), (0, 3, 2, 1)):
        n.mat([i[k] for k in q], 'galvanized', tam)
    # máy lạnh / quạt hút ở hai đầu dải nóc
    zm = (M['z0'] + 4, M['z1'] - 4)
    for z in zm:
        for s in (-1, 1):
            xc = xN + s * 3.5
            yc = y_mai(xc)
            n.hop((xc - 1.2, yc - 0.1, z - 1.5), (xc + 1.2, yc + 1.4, z + 1.5), 'cabinet_grey', bo=('-y',))
            n.tru(xc, yc + 1.4, z, 0.55, 0.15, 'galvanized')
    # quả cầu thông gió: cổ + đầu hình nón cụt
    z = M['z0'] + 8
    while z <= M['z1'] - 8:
        if all(abs(z - q) >= 4 for q in zm):
            for s in (-1, 1):
                x = xN + s * 4.0
                y = y_mai(x)
                n.tru(x, y - 0.05, z, 0.15, 0.45, 'galvanized', n=6, nap=False)
                n.tru(x, y + 0.4, z, 0.38, 0.5, 'galvanized', n=6, r_tren=0.2)
        z += 12


def doan_mat(mat):
    return (T['z0'], T['z1']) if mat in ('+x', '-x') else (T['x0'], T['x1'])


def dinh_tuong(mat, a):
    if DOC and mat in ('+z', '-z'):
        nua = (T['x1'] - T['x0']) / 2
        return T['cao'] + (T['dinh'] - T['cao']) * max(0.0, 1 - abs(a - M['xNoc']) / nua)
    return T['cao']


def hop_mat(n, mat, a0, a1, o0, o1, y0, y1, vl, bo=()):
    """Hộp bám mặt tường `mat`: dọc tường a0..a1, ra ngoài o0..o1 (m từ mặt tường), cao y0..y1."""
    if mat == '+x':
        n.hop((T['x1'] + o0, y0, a0), (T['x1'] + o1, y1, a1), vl, bo)
    elif mat == '-x':
        n.hop((T['x0'] - o1, y0, a0), (T['x0'] - o0, y1, a1), vl, bo)
    elif mat == '+z':
        n.hop((a0, y0, T['z1'] + o0), (a1, y1, T['z1'] + o1), vl, bo)
    else:
        n.hop((a0, y0, T['z0'] - o1), (a1, y1, T['z0'] - o0), vl, bo)


def diem_mat(mat, a, o):
    return {'+x': (T['x1'] + o, a), '-x': (T['x0'] - o, a), '+z': (a, T['z1'] + o), '-z': (a, T['z0'] - o)}[mat]


def vuong(mat, a0, a1, le=0.3):
    return any(v['mat'] == mat and v['a0'] - le < a1 and a0 < v['a1'] + le for v in K['vatCan'])


def tuong(n):
    for mat in CANH:   # cột thép lộ ~7,5 m (mặt ±z bỏ hai cột góc — đã có của mặt ±x)
        a0, a1 = doan_mat(mat)
        so = max(1, round((a1 - a0) / 7.5))
        buoc = (a1 - a0) / so
        for i in range(so + 1):
            if mat in ('+z', '-z') and i in (0, so):
                continue
            p = a0 + i * buoc
            if not vuong(mat, p - 0.3, p + 0.3):
                hop_mat(n, mat, p - 0.3, p + 0.3, 0, 0.35, 1.2, dinh_tuong(mat, p) - 0.1, 'panel_grey', ('-y', '+y', SAU_HOP[mat]))
    if DOC:   # máng xối dọc hai mép mái
        yD = M['yDiem']
        n.hop((M['x1'], yD - 0.35, M['z0']), (M['x1'] + 0.3, yD - 0.05, M['z1']), 'galvanized')
        n.hop((M['x0'] - 0.3, yD - 0.35, M['z0']), (M['x0'], yD - 0.05, M['z1']), 'galvanized')
        mats, buoc, dinh = ('+x', '-x'), 15.0, yD - 0.2
    else:
        mats, buoc, dinh = CANH, 20.0, T['cao'] - 0.3
    for mat in mats:   # ống thoát nước đứng
        a0, a1 = doan_mat(mat)
        p = a0 + 3
        while p <= a1 - 3:
            if not vuong(mat, p - 0.08, p + 0.08):
                hop_mat(n, mat, p - 0.08, p + 0.08, 0.4, 0.56, 0.2, dinh, 'galvanized', ('-y', '+y', SAU_HOP[mat]))
            p += buoc


def cua(n):
    for c in K['cua']:
        mat, a0, a1, cao = c['mat'], c['a0'], c['a1'], c['cao']
        if not c['maiChe']:
            hop_mat(n, mat, a0 - 0.5, a1 + 0.5, 0, 1.5, cao + 0.3, cao + 0.5, 'panel_grey', (SAU_HOP[mat],))
        for b0, b1 in ((a0 - 0.35, a0 - 0.1), (a1 + 0.1, a1 + 0.35)):   # đệm cao su chắn xe
            hop_mat(n, mat, b0, b1, 0, 0.25, 0.6, 1.4, 'door_dark', ('-y', SAU_HOP[mat]))
        for a in (a0 - 0.7, a1 + 0.7):   # cột chắn thép
            x, z = diem_mat(mat, a, 1.0)
            n.tru(x, 0, z, 0.12, 1.1, 'galvanized', n=6)
    mat = K['matTien']   # biển tên
    a0, a1 = doan_mat(mat)
    c, w = (a0 + a1) / 2, min(24.0, 0.25 * (a1 - a0))
    y1 = T['cao'] - (0.8 if DOC else 2.5)
    hop_mat(n, mat, c - w / 2, c + w / 2, 0, 0.2, y1 - 3.0, y1, 'door_dark', (SAU_HOP[mat],))
    hop_mat(n, mat, c - w / 2 + 0.3, c + w / 2 - 0.3, 0.2, 0.28, y1 - 2.7, y1 - 0.3, 'glass_blue', (SAU_HOP[mat],))


# ───────── chạy ─────────
bpy.ops.wm.read_factory_settings(use_empty=True)
nhom = {t: Nhom(t) for t in ('solar', 'mai', 'tuong', 'cua')}
if DOC:
    pin, mai_m2 = pin_doc(nhom['solar']), (M['x1'] - M['x0']) * (M['z1'] - M['z0'])
    mai_doc(nhom['mai'])
else:
    pin, mai_m2 = pin_bang(nhom['solar']), (T['x1'] - T['x0']) * (T['z1'] - T['z0'])
tuong(nhom['tuong'])
cua(nhom['cua'])
for n in nhom.values():
    tao(n)
bpy.ops.export_scene.gltf(filepath=RA, export_format='GLB', export_yup=True, use_selection=False,
                          export_cameras=False, export_lights=False, export_extras=False,
                          export_texcoords=True, export_normals=True, export_materials='EXPORT')
print('KET_QUA ' + json.dumps({
    'nhom': {t: n.tri() for t, n in nhom.items() if n.f},
    'tris': sum(n.tri() for n in nhom.values()),
    'pin_m2': round(pin, 1), 'mai_m2': round(mai_m2, 1), 'phu': round(pin / mai_m2, 3),
}))
```

- [ ] **Step 2: Chạy tay trên mẫu M**

```bash
mkdir -p tests/out/blender
node -e "import('./scripts/lap-lo/fit-template.mjs').then(async f=>{const {doKhung}=await import('./scripts/blender/khung-xuong.mjs');const d=await (await f.getIO()).read('models/factory_template_M.glb');require('fs').writeFileSync('tests/out/blender/khung-M.json',JSON.stringify(doKhung(d,{mau:'M'})))})"
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P scripts/blender/dung-chi-tiet.py -- tests/out/blender/khung-M.json tests/out/blender/chi-tiet-M.glb 2>&1 | grep -E "KET_QUA|Error|Traceback"
```

Expected: có một dòng `KET_QUA {"nhom": {"solar": …, "mai": …, "tuong": …, "cua": …}, "tris": <8000, …, "phu": 0.5–0.65}`,
không có `Traceback`.

Nếu exporter báo sai tên tham số (phiên bản 5.3 đổi tên), xem danh sách tham số hiện có:
`blender -b --python-expr "import bpy; print([p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties])"`.
Bỏ tham số không còn tồn tại và giữ hành vi mặc định.

- [ ] **Step 3: Xem nhanh GLB chi tiết**

```bash
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P scripts/blender/xem-truoc.py -- tests/out/blender/chi-tiet-M.glb tests/out/blender/chi-tiet-M.png 2>&1 | grep -E "^(doi|tam|vat|kich)"
```

Expected: 4 đối tượng, 6 vật liệu. Kích thước khoảng 140 × 137 × 21 m. Mở `tests/out/blender/chi-tiet-M.png`
(dùng Read tool) để thấy pin, cột, mái gió đúng chỗ, không có mặt bị lật (mặt đen hoặc thủng).

- [ ] **Step 4: Commit**

```bash
git add scripts/blender/dung-chi-tiet.py
git commit -m "feat(blender): script Blender dựng pin mặt trời, thiết bị mái, cột/máng xối/ống thoát, chi tiết cửa"
```

---

### Task 4: CLI gộp và test tích hợp (`lam-dep-xuong.mjs`)

**Files:**
- Create: `scripts/blender/lam-dep-xuong.mjs`
- Test: `tests/blender-lam-dep.test.mjs`

- [ ] **Step 1: Viết test (đang hỏng)**

`tests/blender-lam-dep.test.mjs`:

```js
// Làm đẹp xưởng mẫu bằng Blender thật (scripts/blender/lam-dep-xuong.mjs). Máy không có Blender → bỏ qua.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { lamDepMau, kiemNganSach, BLENDER_MAC_DINH } from '../scripts/blender/lam-dep-xuong.mjs';
import { TIEN_TO } from '../scripts/blender/khung-xuong.mjs';
import { fitTemplateGlb, getIO } from '../scripts/lap-lo/fit-template.mjs';

const BLENDER = process.env.BLENDER || BLENDER_MAC_DINH;
const coBlender = await fs.access(BLENDER).then(() => true, () => false);
const boQua = !coBlender && `không có Blender (${BLENDER})`;
const docMau = ten => fs.readFile(new URL(`../models/factory_template_${ten}.glb`, import.meta.url));

test('kiemNganSach: báo từng mục vượt', () => {
  assert.deepEqual(kiemNganSach({ tris: 100, vatLieuMoi: ['solar_panel'], tangByte: 1000 }), []);
  const loi = kiemNganSach({ tris: 9000, vatLieuMoi: ['solar_panel', 'x'], tangByte: 300 * 1024 });
  assert.equal(loi.length, 3);
});

test('lamDepMau M: 4 nhóm chi tiết, đạt ngân sách, phủ pin 45–65 %, chạy lại trên kết quả không đổi', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('M'), { mau: 'M', blender: BLENDER });
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.them, ['cua', 'mai', 'solar', 'tuong'].map(n => TIEN_TO + n));
  assert.equal(r.tris, r.blender.tris, 'số tam giác ghép = số Blender báo');
  assert.ok(r.blender.phu >= 0.45 && r.blender.phu <= 0.65, `phủ ${r.blender.phu}`);
  const r2 = await lamDepMau(Buffer.from(r.buf), { mau: 'M', blender: BLENDER });
  assert.deepEqual(r2.loi, [], 'chạy lại trên mẫu đã làm đẹp vẫn đạt ngân sách');
  assert.deepEqual(r2.vatLieuMoi, ['solar_panel']);
  assert.equal(r2.tris, r.tris);
  assert.equal(r2.buf.byteLength, r.buf.byteLength);
});

test('lamDepMau XL (mái bằng): không có nhóm mai, đạt ngân sách, phủ pin 45–65 %', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('XL'), { mau: 'XL', blender: BLENDER });
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.them, ['cua', 'solar', 'tuong'].map(n => TIEN_TO + n));
  assert.ok(r.blender.phu >= 0.45 && r.blender.phu <= 0.65, `phủ ${r.blender.phu}`);
});

test('fitTemplateGlb giữ đủ nút chi tiết của mẫu S đã làm đẹp', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('S'), { mau: 'S', blender: BLENDER });
  const lo = [[0, 0], [120, 0], [120, 170], [0, 170]];
  const f = await fitTemplateGlb(r.buf, { ma: 'CN-S-T', rings: [lo] }, [{ pts: [[-50, -15], [190, -15]], width: 20 }]);
  assert.ok(f.ok, f.lyDo);
  const ten = (await (await getIO()).readBinary(f.buf)).getRoot().listNodes().map(n => n.getName());
  for (const n of r.them) assert.ok(ten.includes(n), `còn ${n}`);
});
```

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/blender-lam-dep.test.mjs`
Expected: FAIL, `Cannot find module '.../scripts/blender/lam-dep-xuong.mjs'`.

- [ ] **Step 3: Viết `scripts/blender/lam-dep-xuong.mjs`**

```js
// Làm đẹp nhà xưởng mẫu bằng Blender (spec docs/superpowers/specs/2026-12-21-blender-lam-dep-xuong-design.md).
//   node scripts/blender/lam-dep-xuong.mjs [--mau S,M,L,XL] [--blender <blender.exe>] [--ra <thư mục>] [--chay-thu]
// Mỗi mẫu: đo khung (khung-xuong.mjs) → Blender dựng chi tiết (dung-chi-tiet.py) → ghép (ghep-chi-tiet.mjs) → kiểm ngân sách →
// ghi <ra>/factory_template_<mẫu>.glb (mặc định models/, ghi đè; bản cũ còn trong git). Vượt ngân sách: báo lỗi, không ghi.
// --chay-thu: chạy đủ, không ghi. Blender: --blender, biến môi trường BLENDER, hoặc BLENDER_MAC_DINH.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getIO } from '../lap-lo/fit-template.mjs';
import { doKhung } from './khung-xuong.mjs';
import { ghepChiTiet, xoaChiTiet, donDep } from './ghep-chi-tiet.mjs';

export const BLENDER_MAC_DINH = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
export const NGAN_SACH = { tris: 8000, kb: 250, vatLieuMoi: ['solar_panel'] };
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PY = path.join(GOC, 'scripts/blender/dung-chi-tiet.py');

export function kiemNganSach({ tris, vatLieuMoi, tangByte }) {
  const loi = [];
  if (tris > NGAN_SACH.tris) loi.push(`${tris} tam giác > ${NGAN_SACH.tris}`);
  if (JSON.stringify(vatLieuMoi) !== JSON.stringify(NGAN_SACH.vatLieuMoi)) loi.push(`vật liệu mới ${JSON.stringify(vatLieuMoi)} ≠ ${JSON.stringify(NGAN_SACH.vatLieuMoi)}`);
  if (tangByte > NGAN_SACH.kb * 1024) loi.push(`tăng ${Math.round(tangByte / 1024)} KB > ${NGAN_SACH.kb} KB`);
  return loi;
}

export function chayBlender(blender, khungJson, raGlb) {
  const r = spawnSync(blender, ['-b', '--factory-startup', '-P', PY, '--', khungJson, raGlb], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const ket = /^KET_QUA (.+)$/m.exec(r.stdout || '');
  if (r.status !== 0 || !ket) throw new Error(`Blender lỗi (mã ${r.status}): ${String(r.stderr || r.stdout || r.error).slice(-2000)}`);
  return JSON.parse(ket[1]);
}

/** buf: GLB mẫu (đã làm đẹp hay chưa đều được) → { buf, khung, blender, them, tris, vatLieuMoi, tangByte, loi }. */
export async function lamDepMau(buf, { mau, blender = process.env.BLENDER || BLENDER_MAC_DINH } = {}) {
  const io = await getIO();
  const tho = await io.readBinary(buf);
  xoaChiTiet(tho);
  await donDep(tho);
  const coBan = (await io.writeBinary(tho)).byteLength;
  const doc = await io.readBinary(buf);
  const khung = doKhung(doc, { mau });
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `lam-dep-${mau}-`));
  try {
    const kj = path.join(dir, 'khung.json'), ra = path.join(dir, 'chi-tiet.glb');
    await fs.writeFile(kj, JSON.stringify(khung));
    const bk = chayBlender(blender, kj, ra);
    const kq = await ghepChiTiet(doc, await io.read(ra));
    const out = await io.writeBinary(doc);
    const tangByte = out.byteLength - coBan;
    return { buf: out, khung, blender: bk, ...kq, tangByte, loi: kiemNganSach({ tris: kq.tris, vatLieuMoi: kq.vatLieuMoi, tangByte }) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function main() {
  const arg = k => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
  const maus = (arg('--mau') || 'S,M,L,XL').split(',').map(s => s.trim()).filter(Boolean);
  const blender = arg('--blender') || process.env.BLENDER || BLENDER_MAC_DINH;
  const ra = path.resolve(arg('--ra') || path.join(GOC, 'models'));
  const chayThu = process.argv.includes('--chay-thu');
  console.log(`Mẫu  nhóm (tam giác)                                    tổng   phủ pin  +KB`);
  for (const mau of maus) {
    const src = path.join(GOC, 'models', `factory_template_${mau}.glb`);
    const r = await lamDepMau(await fs.readFile(src), { mau, blender });
    const nhom = Object.entries(r.blender.nhom).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(`${mau.padEnd(4)} ${nhom.padEnd(50)} ${String(r.tris).padStart(5)}  ${(r.blender.phu * 100).toFixed(0).padStart(5)} %  ${Math.round(r.tangByte / 1024)}`);
    if (r.loi.length) { console.error(`  ${mau}: VƯỢT NGÂN SÁCH — ${r.loi.join('; ')} — không ghi`); process.exitCode = 1; continue; }
    if (chayThu) continue;
    await fs.mkdir(ra, { recursive: true });
    await fs.writeFile(path.join(ra, `factory_template_${mau}.glb`), r.buf);
  }
  if (chayThu) console.log('(chạy thử — không ghi)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
```

- [ ] **Step 4: Chạy test, phải qua**

Run: `node --test tests/blender-lam-dep.test.mjs`
Expected: PASS cả 4 test, mỗi test Blender mất khoảng 5–15 giây.

Nếu test "chạy lại không đổi" hỏng vì `byteLength` lệch vài byte, so `r.them`, `r.tris`, số đỉnh của từng nút chi
tiết để tìm chỗ không tất định. Thường là thứ tự vật liệu hoặc tên ảnh. Sửa cho tất định, **không** bỏ kiểm tra.

- [ ] **Step 5: Commit**

```bash
git add scripts/blender/lam-dep-xuong.mjs tests/blender-lam-dep.test.mjs
git commit -m "feat(blender): CLI làm đẹp xưởng mẫu (đo → Blender → ghép → kiểm ngân sách) và test tích hợp"
```

---

### Task 5: Ảnh xem trước khung theo nút (`xem-truoc.py`)

**Files:**
- Modify: `scripts/blender/xem-truoc.py`

- [ ] **Step 1: Thêm tham số thứ ba tuỳ chọn (tiền tố tên đối tượng để khung hình)**

Thay docstring và dòng đọc tham số ở đầu tệp:

```python
"""Mở 1 file GLB, in thống kê (số tam giác, vật liệu, kích thước) và chụp ảnh xem trước.

Cách chạy:
  blender -b -P scripts/blender/xem-truoc.py -- <vao.glb> <ra.png> [tiền tố tên nút để khung hình, vd. factory_building_01]
"""
import sys
import math
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
khung = argv[2] if len(argv) > 2 else None
```

Thay đoạn tính `lo, hi` trong vòng lặp `for o in meshes:` để chỉ lấy hộp bao của đối tượng khớp tiền tố (thống kê
vẫn tính trên tất cả):

```python
for o in meshes:
    m = o.evaluated_get(deps).to_mesh()
    m.calc_loop_triangles()
    tris += len(m.loop_triangles)
    for s in o.material_slots:
        if s.material:
            mats.add(s.material.name)
    if khung is None or o.name.startswith(khung):
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    o.evaluated_get(deps).to_mesh_clear()
```

Khi có `khung`, đặt camera gần hơn: thay dòng `cam.location = ...` bằng

```python
k = 0.55 if khung else 0.9
cam.location = center + Vector((r * k, -r * k, r * k * 0.75))
```

- [ ] **Step 2: Chạy thử**

```bash
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
"$B" -b -P scripts/blender/xem-truoc.py -- models/factory_template_M.glb tests/out/blender/truoc-M-gan.png factory_building_01 2>&1 | grep -E "^(tam|anh)"
```

Expected: in `tam giac  : 6,206` và đường dẫn ảnh. Ảnh chụp sát khối xưởng (dùng Read tool để xem).

- [ ] **Step 3: Commit**

```bash
git add scripts/blender/xem-truoc.py
git commit -m "feat(blender): xem-truoc.py khung hình theo tiền tố tên nút"
```

---

### Task 6: Chạy trên 4 mẫu, kiểm tra và commit mô hình

**Files:**
- Modify: `models/factory_template_S.glb`, `models/factory_template_M.glb`, `models/factory_template_L.glb`, `models/factory_template_XL.glb`

- [ ] **Step 1: Chụp ảnh "trước" (mẫu gốc trong git)**

```bash
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
for m in S M L XL; do
  git show HEAD:models/factory_template_$m.glb > tests/out/blender/goc-$m.glb
  "$B" -b -P scripts/blender/xem-truoc.py -- tests/out/blender/goc-$m.glb tests/out/blender/truoc-$m.png factory_building_01 >/dev/null 2>&1
done
ls tests/out/blender/truoc-*.png
```

Expected: 4 ảnh `truoc-*.png`.

- [ ] **Step 2: Chạy thử toàn bộ (không ghi)**

Run: `node scripts/blender/lam-dep-xuong.mjs --chay-thu`
Expected: bảng 4 dòng S/M/L/XL. Mỗi dòng có tổng ≤ 8000 tam giác, phủ pin 45–65 % và +KB ≤ 250, không dòng nào
báo `VƯỢT NGÂN SÁCH`. Mã thoát 0.

Nếu một mẫu vượt ngân sách, giảm theo thứ tự trong spec: thưa quả cầu thông gió (`z += 12` thành `z += 18`), rồi ống
thoát (`buoc` 15 → 20 / 20 → 30), rồi đoạn pin dài hơn (30 → 45 m, 90 → 120 m). Mỗi lần giảm chạy lại Step 2.

- [ ] **Step 3: Ghi và chụp ảnh "sau"**

```bash
node scripts/blender/lam-dep-xuong.mjs
for m in S M L XL; do
  "$B" -b -P scripts/blender/xem-truoc.py -- models/factory_template_$m.glb tests/out/blender/sau-$m.png factory_building_01 2>&1 | grep -E "^(tam|vat)"
  "$B" -b -P scripts/blender/xem-truoc.py -- models/factory_template_$m.glb tests/out/blender/sau-$m-ca-lo.png >/dev/null 2>&1
done
```

Expected: số tam giác mỗi mẫu tăng đúng bằng cột "tổng" ở Step 2; vật liệu tăng đúng 1 (20 → 21).

- [ ] **Step 4: Xem ảnh trước/sau**

Dùng Read tool mở từng cặp `tests/out/blender/truoc-<m>.png` và `sau-<m>.png`, cùng `sau-<m>-ca-lo.png`. Kiểm:
- pin nằm trên mái, không đè dải lấy sáng và không lòi ra ngoài mép mái;
- mái gió và quả cầu nằm dọc nóc (S/M/L);
- cột không chắn cửa cuốn, cửa đi hay tháp kính;
- mái che mới chỉ có ở cửa −z;
- không mặt nào bị đen hoặc thủng (lật pháp tuyến).

Sai thì sửa `dung-chi-tiet.py`, chạy lại từ Step 2.

- [ ] **Step 5: Chạy toàn bộ test**

Run: `npm test`
Expected: tất cả PASS, kể cả `lap-lo-fit-template.test.mjs` ("fitTemplateGlb trên mẫu thật … giữ tên nút lõi") và
3 tệp `blender-*.test.mjs`.

- [ ] **Step 6: Commit**

```bash
git add models/factory_template_S.glb models/factory_template_M.glb models/factory_template_L.glb models/factory_template_XL.glb
git commit -m "feat(models): xưởng mẫu S/M/L/XL có pin mặt trời, thiết bị mái, cột, máng xối, ống thoát, chi tiết cửa (Blender)"
```

---

### Task 7: Tài liệu

**Files:**
- Modify: `Readme.Md` (sau đoạn về `scripts/lap-lo/chup.mjs`, khoảng dòng 408)

- [ ] **Step 1: Thêm mục vào Readme**

```markdown
### Làm đẹp nhà xưởng mẫu bằng Blender

Bốn mẫu `models/factory_template_{S,M,L,XL}.glb` có thêm chi tiết do Blender dựng (spec
`docs/superpowers/specs/2026-12-21-blender-lam-dep-xuong-design.md`):
- pin mặt trời trên mái;
- mái gió, quả cầu thông gió và máy lạnh trên mái dốc;
- cột thép, máng xối, ống thoát nước;
- mái che cửa, đệm chắn xe, cột chắn và biển tên.

Chi tiết là các nút con `factory_building_01_details_<nhóm>` của `factory_building_01`. Ngoài vật liệu mới
`solar_panel`, chúng dùng lại vật liệu có sẵn, nên web tô như phần còn lại của xưởng.

Cần Blender 5.3 (mặc định `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`, hoặc đặt biến `BLENDER`):

    node scripts/blender/lam-dep-xuong.mjs --chay-thu    # đo → Blender → ghép → in bảng ngân sách, không ghi
    node scripts/blender/lam-dep-xuong.mjs [--mau M,XL]   # ghi đè models/ (chạy lại an toàn, không cộng dồn)
    blender -b -P scripts/blender/xem-truoc.py -- <glb> <png> [factory_building_01]   # thống kê + ảnh xem trước

Ngân sách mỗi mẫu: ≤ 8000 tam giác thêm, đúng 1 vật liệu mới, ≤ 250 KB thêm. Vượt thì báo và không ghi. Test
`tests/blender-*.test.mjs`; test gọi Blender tự bỏ qua nếu máy không có Blender.

Cảnh web **chưa** dùng mẫu mới cho tới khi lắp lại các lô CN và dựng lại tile (giai đoạn 2, cần gói dữ liệu đầy đủ
`--day-du`).
```

- [ ] **Step 2: Commit**

```bash
git add Readme.Md
git commit -m "docs: Readme — làm đẹp nhà xưởng mẫu bằng Blender"
```

---

## Ngoài phạm vi kế hoạch này (giai đoạn 2)

Lắp lại các lô CN dùng xưởng mẫu, nạp mẫu mới vào `data/mo-hinh/thu-vien.json` và dựng lại tile cần
`data/du-an/songkhoai/` cùng thư viện mô hình đầy đủ. Máy dev hiện tại không có những thứ đó. Khi có gói `--day-du`
sẽ viết kế hoạch riêng.
