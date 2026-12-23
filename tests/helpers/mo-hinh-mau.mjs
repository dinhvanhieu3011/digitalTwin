// Tệp mô hình mẫu cho test: OBJ hình hộp, gói zip không nén.
import { crc32 } from 'node:zlib';

/** Hộp rộng `x` (Đông), sâu `y`, cao `z` mét, đáy ở 0. `truc`: 'y' (mặc định, như Blender, 3ds Max) hoặc 'z' (như Civil 3D, Revit) hướng lên. Tường dùng vật liệu `tuong`, mái dùng `kinh`. */
export function objHop(x, y, z, { truc = 'y', goc = [0, 0, 0], mtl = null, uv = false } = {}) {
  const d = [[0, 0], [x, 0], [x, y], [0, y]], P = [...d.map(p => [...p, 0]), ...d.map(p => [...p, z])].map(([a, b, c]) => (truc === 'z' ? [goc[0] + a, goc[1] + b, goc[2] + c] : [goc[0] + a, goc[2] + c, goc[1] - b]));
  const F = [['tuong', [1, 4, 3, 2]], ['tuong', [1, 2, 6, 5]], ['tuong', [2, 3, 7, 6]], ['tuong', [3, 4, 8, 7]], ['tuong', [4, 1, 5, 8]], ['kinh', [5, 6, 7, 8]]], ra = mtl ? [`mtllib ${mtl}`] : [];
  for (const p of P) ra.push(`v ${p.join(' ')}`);
  if (uv) ra.push('vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1');
  for (const [vl, f] of F) ra.push(`usemtl ${vl}`, `f ${f.map((v, i) => (uv ? `${v}/${i + 1}` : v)).join(' ')}`);
  return ra.join('\n') + '\n';
}

/** [[tên, Buffer], …] → tệp zip (không nén). */
export function goiZip(ds) {
  const than = [], muc = [];
  let o = 0;
  for (const [ten, nd] of ds) {
    const t = Buffer.from(ten), h = Buffer.alloc(30), m = Buffer.alloc(46), c = crc32(nd);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(c, 14); h.writeUInt32LE(nd.length, 18); h.writeUInt32LE(nd.length, 22); h.writeUInt16LE(t.length, 26);
    m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(20, 4); m.writeUInt16LE(20, 6); m.writeUInt16LE(0x800, 8); m.writeUInt32LE(c, 16); m.writeUInt32LE(nd.length, 20); m.writeUInt32LE(nd.length, 24); m.writeUInt16LE(t.length, 28); m.writeUInt32LE(o, 42);
    than.push(h, t, nd); muc.push(m, t); o += 30 + t.length + nd.length;
  }
  const M = Buffer.concat(muc), c = Buffer.alloc(22);
  c.writeUInt32LE(0x06054b50, 0); c.writeUInt16LE(ds.length, 8); c.writeUInt16LE(ds.length, 10); c.writeUInt32LE(M.length, 12); c.writeUInt32LE(o, 16);
  return Buffer.concat([...than, M, c]);
}
