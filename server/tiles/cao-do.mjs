// Tách riêng dữ liệu phân tích từ GLB gốc. Không dùng kè, mực nước minh hoạ,
// cao độ đã làm mượt ở mép đường, nền tạm, hay đáy hố ga để thay mặt đất.
import { Matrix4, Vector3 } from 'three';
import { LO_Y_ROAD } from './layer-giao-thong.mjs';
import { LO_Y } from './layer-sources.mjs';
import { NANG } from './nhan.mjs';

const cm = v => Math.round(v * 100);
const met = v => cm(v) / 100;

// Khử phần nâng lớp để chống z-fighting. GLB không phân biệt được độ cao
// mặc định khi thiếu Z với Z đúng bằng mốc gốc, nên để trống cả hai.
export function zThietKe(h, nang, goc, saiSo = 1e-6) {
  if (!Number.isFinite(h) || !Number.isFinite(goc) || Math.abs(h - nang) <= saiSo) return null;
  return cm(goc + h - nang);
}

function tamGiac(ds, a, b, c) {
  const [x,z,u,v,s,t] = [a.x,a.z,b.x,b.z,c.x,c.z].map(met);
  const det = (u-x)*(t-z) - (v-z)*(s-x);
  if (!Number.isFinite(det) || Math.abs(det) < .0001) return;
  // Cùng chiều để tô một đường dẫn duy nhất cho mỗi lô, không hở theo cạnh.
  if (det > 0) ds.push(x,z,u,v,s,t);
  else ds.push(x,z,s,t,u,v);
}

export function matNhua(mepDuong, goc) {
  const bang = new Map();
  for (const [,tri] of mepDuong) {
    const h = tri[0][1];
    if (!tri.every(p => Math.abs(p[1]-h) < 1e-5)) continue; // chỉ xử lý mảnh phẳng v53
    const cao = zThietKe(h, LO_Y_ROAD, goc);
    if (!bang.has(cao)) bang.set(cao, []);
    tamGiac(bang.get(cao), ...tri.map(([x,,z]) => ({x,z})));
  }
  return Array.from(bang, ([cao,ds]) => ({cao,ds})).filter(a => a.ds.length);
}

function docLo(root, props, goc, bang) {
  for (const node of root.listNodes()) {
    const m = new Matrix4().fromArray(node.getWorldMatrix());
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const pos = p.getAttribute('POSITION'), ids = p.getAttribute('_FEATURE_ID_0'), ix = p.getIndices();
      // Vị trí đã lượng tử 16 bit. Tránh nhận nhầm mức mặc định do làm tròn.
      const eps = pos.getNormalized() ? Math.abs(m.elements[5])/32767 + 1e-6 : 1e-6;
      const v = Array.from({length:pos.getCount()}, (_,i) =>
        new Vector3().fromArray(pos.getElement(i,[])).applyMatrix4(m));
      for (let i=0; i<ix.getCount(); i+=3) {
        const j = ix.getScalar(i), {ma_lo:ma, loai_dat:loai} = props[ids.getScalar(j)];
        if (!ma || /^(Hồ nước|Sông, kênh)$/.test(loai)) continue;
        const cao = zThietKe(v[j].y, LO_Y, goc, eps);
        if (!bang.has(ma)) bang.set(ma, {ma,loai,cao,ds:[]});
        const lo = bang.get(ma);
        if (lo.cao !== cao) lo.cao = null;
        tamGiac(lo.ds, v[j], v[ix.getScalar(i+1)], v[ix.getScalar(i+2)]);
      }
    }
  }
}

export function hoGaMua(taiSan, chiTiet) {
  const ds = [];
  for (const m of taiSan) {
    if (m.l !== 'ho-ga' || m.b !== 'thoat-mua' || !m.v) continue;
    const [x,y] = m.v, h = chiTiet[m.k]?.zMat;
    if ([x,y,h].every(Number.isFinite)) ds.push({x:met(x), z:met(-y), cao:cm(h), tt:m.s});
  }
  return ds;
}

// X, Z theo mét cục bộ (Đông, −Bắc). Cao độ và so sánh theo cm trên mốc IFC.
export async function banDoCaoDo({meta, mepDuong, nuoc, files, io, docBang, taiSan, chiTiet, nhan}) {
  const goc = meta.caoDoGoc;
  if (meta.giaoThong?.nguon !== 'ifc-thiet-ke' || !Number.isFinite(goc)) return null;
  const duong = matNhua(mepDuong, goc);
  if (!duong.some(a => a.cao != null)) return null;
  const bang = new Map();
  if (meta.caoDoLo?.soLo) for (const [,buf] of files ?? []) {
    const root = (await io.readBinary(buf)).getRoot();
    docLo(root, docBang(root, ['ma_lo','loai_dat']), goc, bang);
  }
  // Điểm nhãn lô được xuất trực tiếp từ cùng bảng nội suy, không lượng tử hoá.
  for (const n of nhan ?? []) {
    if (n.loai !== 'lo' && n.loai !== 'cong-trinh') continue;
    const lo = bang.get(n.ma);
    if (lo) lo.cao = zThietKe(n.y, NANG, goc);
  }
  return {
    goc:meta.goc, caoDoGoc:goc, rev:meta.rev, nguonLo:meta.caoDoLo?.nguon,
    duong, lo:[...bang.values()].filter(a => a.ds.length), ga:hoGaMua(taiSan,chiTiet),
    nuoc:nuoc.map(poly => poly.map(r => r.map(([x,z]) => [met(x),met(z)]))),
  };
}
