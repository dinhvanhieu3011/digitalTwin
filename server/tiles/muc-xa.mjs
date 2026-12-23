// Mức nhìn xa của lớp hạ tầng ngầm (spec 2026-12-22 mục 6, bước ②). Từ xa ống mảnh hơn một điểm ảnh: tải và vẽ hết mà không thấy gì.
// Ô gốc của mỗi lớp nhận `xa.glb` = đường tim mọi tuyến (primitive LINES); trang vẽ bằng nét rộng cố định trên màn hình
// (src/lop/net-xa.js). refine REPLACE + sai số hình học → bộ nạp 3D Tiles tự đổi sang ống thật khi camera tới gần.
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { Document, Logger, Primitive } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { getIO } from './gltf-out.mjs';
import { BO_MON_LOP } from './ha-tang-doc.mjs';

const GOC_NHIN = 34;    // độ, = camera của src/scene/stage.js
const MAN_CAO = 1080;   // px
/** Sai số hình học (m) để ô gốc được thay bằng ô con khi camera cách lớp dưới `doiOM` m (ngưỡng 1 điểm ảnh). */
export const saiSoXa = doiOM => doiOM * 2 * Math.tan(GOC_NHIN * Math.PI / 360) / MAN_CAO;

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));

/**
 * Đường tim các tuyến từ hồ sơ tài sản của bản dựng → Map<lớp tile, { diem: Float32Array [x, y, z] × 2 mỗi đoạn (toạ độ cảnh),
 * soDoan, km }>. Bản không có `tai-san/` → Map rỗng.
 */
export async function doanTheoLop(ban, { caoDoGoc, boDoanNganM }) {
  const dir = path.join(ban, 'tai-san'), out = new Map();
  let dm;
  try { dm = (await docJson(path.join(dir, 'danh-muc.json'))).taiSan; } catch (e) { if (e.code === 'ENOENT') return out; throw e; }
  const trangThai = new Map(dm.map(m => [m.k, m.s]));
  for (const [ma, tep] of Object.entries(BO_MON_LOP)) {
    const lop = { ngam: { diem: [], km: 0 }, qh: { diem: [], km: 0 } };
    for (const b of tep) {
      let ct;
      try { ct = await docJson(path.join(dir, `chi-tiet-${b}.json`)); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      for (const [k, { truc }] of Object.entries(ct)) {
        if (!Array.isArray(truc)) continue;
        const L = trangThai.get(k) === 'da-lam' ? lop.ngam : lop.qh;
        for (const day of truc) for (let i = 0; i + 1 < day.length; i++) {
          const [p, q] = [day[i], day[i + 1]], dai = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          if (dai < boDoanNganM) continue;
          for (const [x, y, z] of [p, q]) L.diem.push(x, z - caoDoGoc, -y);
          L.km += dai / 1000;
        }
      }
    }
    for (const [tien, { diem, km }] of Object.entries(lop)) if (diem.length) out.set(`${tien}-${ma}`, { diem: Float32Array.from(diem), soDoan: diem.length / 6, km });
  }
  return out;
}

/** Mức nhìn xa → GLB: `diem` = các đoạn thẳng [x, y, z] × 2, `cham` = các điểm [x, y, z] (trang vẽ thành chấm tròn cỡ cố định). Một trong hai có thể trống. */
export async function glbNet(diem, mau, cham = null) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.SILENT));
  const buffer = doc.createBuffer();
  const c = new THREE.Color(mau); // THREE.Color giữ giá trị tuyến tính, đúng hệ của baseColorFactor
  const vl = doc.createMaterial('ngam-xa').setBaseColorFactor([c.r, c.g, c.b, 1]).setMetallicFactor(0);
  const scene = doc.createScene(), them = (ten, kieu, mang) => scene.addChild(doc.createNode(ten).setMesh(doc.createMesh().addPrimitive(
    doc.createPrimitive().setMode(kieu).setMaterial(vl).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(mang).setBuffer(buffer)))));
  if (diem.length) them('Tuyến ngầm', Primitive.Mode.LINES, diem);
  if (cham?.length) them('Điểm', Primitive.Mode.POINTS, cham);
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(quantize({ quantizePosition: 16 }));
  return Buffer.from(await (await getIO()).writeBinary(doc));
}

/** Đặt `xa.glb` làm nội dung ô gốc của lớp ở `dir` (sau khi gộp ô). → { bytes, soDoan, km } */
export async function themMucXa(dir, { diem, soDoan, km }, { mau, doiOM }) {
  const buf = await glbNet(diem, mau);
  await fs.writeFile(path.join(dir, 'xa.glb'), buf);
  const f = path.join(dir, 'tileset.json'), ts = await docJson(f);
  ts.root = { ...ts.root, geometricError: saiSoXa(doiOM), refine: 'REPLACE', content: { uri: 'xa.glb' } };
  await fs.writeFile(f, JSON.stringify(ts));
  return { bytes: buf.length, soDoan, km };
}
