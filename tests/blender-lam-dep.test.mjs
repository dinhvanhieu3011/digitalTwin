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
  assert.deepEqual(kiemNganSach({ tris: 100, vatLieuMoi: ['solar_panel'], tangByte: 1000, phu: 0.55 }), []);
  for (const phu of [0.45, 0.65]) assert.equal(kiemNganSach({ tris: 100, vatLieuMoi: ['solar_panel'], tangByte: 1000, phu }).length, 1, `phủ ${phu}`);
});

test('lamDepMau M: 4 nhóm chi tiết, đạt ngân sách, phủ pin 50–60 %, chạy lại trên kết quả không đổi', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('M'), { mau: 'M', blender: BLENDER });
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.them, ['cua', 'mai', 'solar', 'tuong'].map(n => TIEN_TO + n));
  assert.equal(r.tris, r.blender.tris, 'số tam giác ghép = số Blender báo');
  assert.ok(r.blender.phu >= 0.5 && r.blender.phu <= 0.6, `phủ ${r.blender.phu}`);
  const r2 = await lamDepMau(Buffer.from(r.buf), { mau: 'M', blender: BLENDER });
  assert.deepEqual(r2.loi, [], 'chạy lại trên mẫu đã làm đẹp vẫn đạt ngân sách');
  assert.deepEqual(r2.vatLieuMoi, ['solar_panel']);
  assert.equal(r2.tris, r.tris);
  assert.equal(r2.buf.byteLength, r.buf.byteLength);
});

test('lamDepMau XL (mái bằng): không có nhóm mai, đạt ngân sách, phủ pin 50–60 %', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('XL'), { mau: 'XL', blender: BLENDER });
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.them, ['cua', 'solar', 'tuong'].map(n => TIEN_TO + n));
  assert.ok(r.blender.phu >= 0.5 && r.blender.phu <= 0.6, `phủ ${r.blender.phu}`);
});

test('fitTemplateGlb giữ đủ nút chi tiết của mẫu S đã làm đẹp', { skip: boQua }, async () => {
  const r = await lamDepMau(await docMau('S'), { mau: 'S', blender: BLENDER });
  const lo = [[0, 0], [120, 0], [120, 170], [0, 170]];
  const f = await fitTemplateGlb(r.buf, { ma: 'CN-S-T', rings: [lo] }, [{ pts: [[-50, -15], [190, -15]], width: 20 }]);
  assert.ok(f.ok, f.lyDo);
  const ten = (await (await getIO()).readBinary(f.buf)).getRoot().listNodes().map(n => n.getName());
  for (const n of r.them) assert.ok(ten.includes(n), `còn ${n}`);
});
