// Nén meshopt của lá `cong-trinh` với LƯỚI LƯỢNG TỬ CHUNG cho mọi mesh của lá (task 10, mục 8).
// Vì sao: sau khi gộp primitive theo vật liệu (task 9), meshopt lượng tử mỗi mesh theo hộp riêng (quantizationVolume 'mesh') → đỉnh
// trùng nhau giữa hai vật liệu (tường / mái) rơi vào hai lưới khác nhau, lệch 1–10 mm → khe sáng mảnh khi phóng sát. Với 'scene' mọi
// mesh dùng chung một phép đổi toạ độ và một bước lưới: cùng toạ độ thực → cùng số nguyên → trùng đúng.
// Ngoại lệ: mesh RỘNG (cạnh ngang > NGUONG_RONG, vd. mặt cỏ `khop_lo_co` của lô 2,5 km ở lá t-1-0-0-0) sẽ kéo bước lưới chung lên
// ~38 mm cho cả lá → ghi POSITION float32 không lượng tử cho riêng mesh đó (như exactPosition của gltf-out.mjs: bản sao `_POSF` đi
// qua reorder/quantize, thay lại sau), và hộp lượng tử chung chỉ tính trên các mesh còn lại. Mesh rộng là mặt phẳng ít tam giác
// (mặt lô, sân, đường nội bộ, rào) nên tốn thêm vài KB.
import { meshopt } from '@gltf-transform/functions';

export const NGUONG_RONG = 1000; // m
const POSF = '_POSF';

/** Mesh → cạnh ngang lớn nhất (x, z) của mọi POSITION (toạ độ của mesh; node của lá là đơn vị). */
function rongNgang(mesh) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION');
    if (!a) continue;
    const lo = a.getMin([]), hi = a.getMax([]);
    x0 = Math.min(x0, lo[0]); z0 = Math.min(z0, lo[2]); x1 = Math.max(x1, hi[0]); z1 = Math.max(z1, hi[2]);
  }
  return Math.max(x1 - x0, z1 - z0);
}

/**
 * `doc.transform(meshopt(...))` với quantizationVolume 'scene' (lưới chung), mesh rộng giữ POSITION float32. Node của các mesh phải
 * không có node cha / không chia mesh (đúng với lá cong-trinh: mỗi primitive gộp một node + một mesh ngay dưới cảnh).
 * → số mesh được giữ float.
 */
export async function nenLuoiChung(doc, { encoder, level = 'high', quantizePosition = 16, quantizeColor = 16, nguongRong = NGUONG_RONG } = {}) {
  const root = doc.getRoot();
  const meshes = root.listMeshes();
  const rong = meshes.filter(m => rongNgang(m) > nguongRong);
  const hep = meshes.filter(m => !rong.includes(m));
  const giu = []; // { prim, node, matrix }
  if (rong.length && hep.length) {
    // hộp chung của các mesh hẹp: POSITION của mesh rộng tạm thời được kẹp vào hộp đó (không mở rộng lưới), bản thật đi theo `_POSF`
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const m of hep) for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION'); if (!a) continue;
      const l = a.getMin([]), h = a.getMax([]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], l[k]); hi[k] = Math.max(hi[k], h[k]); }
    }
    for (const m of rong) {
      for (const p of m.listPrimitives()) {
        const a = p.getAttribute('POSITION'); if (!a) continue;
        p.setAttribute(POSF, a.clone());
        const k = a.clone(), e = [];
        for (let i = 0; i < k.getCount(); i++) { k.getElement(i, e); for (let j = 0; j < 3; j++) e[j] = Math.min(hi[j], Math.max(lo[j], e[j])); k.setElement(i, e); }
        p.setAttribute('POSITION', k);
        if (!a.listParents().some(x => x !== root)) a.dispose();
        for (const node of m.listParents().filter(x => x.propertyType === 'Node')) giu.push({ prim: p, node, matrix: node.getMatrix() });
      }
    }
  }
  await doc.transform(meshopt({ encoder, level, quantizePosition, quantizeColor, quantizationVolume: 'scene' }));
  const nodes = new Map();
  for (const { prim, node, matrix } of giu) {
    const q = prim.getAttribute('POSITION'), f = prim.getAttribute(POSF);
    prim.setAttribute('POSITION', f).setAttribute(POSF, null);
    if (!q.listParents().some(x => x !== root)) q.dispose();
    nodes.set(node, matrix);
  }
  for (const [node, matrix] of nodes) node.setMatrix(matrix);
  return rong.length && hep.length ? rong.length : 0;
}

