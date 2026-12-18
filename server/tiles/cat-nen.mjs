// Khoét nền và cỏ theo đúng mặt nước của các tile đã ghép, trước khi hạ mực nước.
// Cả mặt nạ và phép chiếu ở đây đều dùng (x, z) của cảnh, đơn vị mét.
import pc from 'polygon-clipping';
import { Box2, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';
import { getIO, ghiLaiMat } from './gltf-out.mjs';

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const vec = p => new Vector2(...p);
const vung = poly => ({ poly, box: new Box2().setFromPoints(poly[0].map(vec)) });

// Một kênh có thể dài hàng km, chỉ đưa phần gần mesh vào phép trừ từng tam giác.
function matNa(nuoc, points) {
  const box = new Box2().setFromPoints(points).expandByScalar(0.001);
  const gan = nuoc.filter(n => box.intersectsBox(n.box)).map(n => n.poly);
  if (!gan.length) return [];
  const { min: a, max: b } = box;
  return pc.intersection(gan, [[[a.x, a.y], [b.x, a.y], [b.x, b.y], [a.x, b.y]]]).map(vung);
}

function catMat(doc, prim, matrix, nuoc) {
  const pos = prim.getAttribute('POSITION'), index = prim.getIndices();
  const points = Array.from({ length: pos.getCount() }, (_, i) => {
    const p = new Vector3(...pos.getElement(i, [])).applyMatrix4(matrix);
    return new Vector2(p.x, p.z);
  });
  const mask = matNa(nuoc, points);
  if (!mask.length) return false;

  // Dùng lại chỉ số đỉnh gốc. Đỉnh mới lưu trọng số để nội suy cao độ, màu và
  // pháp tuyến ngay trong hệ cục bộ, giữ nguyên phép biến đổi và kiểu accessor.
  const out = [], verts = [], cu = new Map();
  function giu(i) {
    if (!cu.has(i)) cu.set(i, verts.push({ ids: [i] }) - 1);
    return cu.get(i);
  }
  let changed = false;
  const n = index ? index.getCount() : pos.getCount();
  for (let i = 0; i < n; i += 3) {
    const ids = [i, i + 1, i + 2].map(j => index ? index.getScalar(j) : j);
    const tri = ids.map(id => points[id]);
    const [a, b, c] = tri, det = cross(a, b, c);
    const box = new Box2().setFromPoints(tri);
    const gan = mask.filter(m => box.intersectsBox(m.box)).map(m => m.poly);
    // Hông đứng của khối nền không có diện tích chiếu.
    if (!gan.length || Math.abs(det) < 1e-9) { out.push(...ids.map(giu)); continue; }
    const rest = pc.difference([tri.map(p => p.toArray())], gan);
    if (rest.length === 1 && rest[0].length === 1 && rest[0][0].length === 4
      && tri.every(p => rest[0][0].some(([x, z]) => p.x === x && p.y === z))) {
      out.push(...ids.map(giu));
      continue;
    }
    changed = true;
    for (const poly of rest) {
      const rings = poly.map(r => r.slice(0, -1).map(vec));
      const faces = ShapeUtils.triangulateShape(rings[0], rings.slice(1));
      const flat = rings.flat(), map = new Map();
      function dinh(j) {
        if (map.has(j)) return map.get(j);
        const p = flat[j], k = tri.findIndex(q => q.equals(p));
        const w = [cross(p, b, c) / det, cross(a, p, c) / det, cross(a, b, p) / det];
        const id = k >= 0 ? giu(ids[k]) : verts.push({ ids, w }) - 1;
        map.set(j, id);
        return id;
      }
      for (const [u, v, w] of faces) {
        const area = cross(flat[u], flat[v], flat[w]);
        if (Math.abs(area) < 1e-9) continue;
        out.push(...(area * det < 0 ? [u, w, v] : [u, v, w]).map(dinh));
      }
    }
  }
  if (!changed) return false;
  const old = [...prim.listAttributes(), index].filter(Boolean);
  if (!out.length) prim.dispose();
  else {
    for (const name of prim.listSemantics()) {
      const src = prim.getAttribute(name), size = src.getElementSize();
      const dst = src.clone().setArray(new (src.getArray().constructor)(size * verts.length));
      verts.forEach(({ ids, w }, i) => {
        const a = src.getElement(ids[0], []);
        if (!w) { dst.setElement(i, a); return; }
        if (name.startsWith('_FEATURE_ID_')) {
          dst.setElement(i, src.getElement(ids[w.indexOf(Math.max(...w))], []));
          return;
        }
        const b = src.getElement(ids[1], []), c = src.getElement(ids[2], []);
        const v = a.map((x, j) => x * w[0] + b[j] * w[1] + c[j] * w[2]);
        if (name === 'NORMAL') new Vector3(...v).normalize().toArray(v);
        dst.setElement(i, v);
      });
      prim.setAttribute(name, dst);
    }
    const idx = index?.clone() ?? doc.createAccessor().setType('SCALAR').setBuffer(pos.getBuffer());
    prim.setIndices(idx.setArray(verts.length < 65536 ? Uint16Array.from(out) : Uint32Array.from(out)));
  }
  for (const acc of old) if (acc.listParents().every(p => p === doc.getRoot())) acc.dispose();
  return true;
}

/** files = [tên GLB, Buffer][], nuoc = MultiPolygon đã hợp nhất, gồm cả lỗ (đảo). */
export async function catNen(files, nuoc) {
  if (!nuoc.length) return files;
  const io = await getIO(), mask = nuoc.map(vung), out = [];
  for (const [name, buf] of files) {
    const doc = await io.readBinary(buf);
    let changed = false;
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const matrix = new Matrix4().fromArray(node.getWorldMatrix());
      for (const prim of mesh.listPrimitives()) {
        if (!['nen', 'mang-xanh'].includes(prim.getMaterial()?.getName())) continue;
        if (catMat(doc, prim, matrix, mask)) changed = true;
      }
      if (!mesh.listPrimitives().length) mesh.dispose();
    }
    out.push([name, changed ? await ghiLaiMat(doc) : buf]);
  }
  return out;
}
