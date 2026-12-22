// Sản phẩm dẫn xuất từ ô đã dựng (không cần IFC): mức nhìn xa của công trình, kè, bản đồ cao độ, ngập, chi tiết thiết bị, gói tải một lượt.
// Chạy trong dây chuyền toi-uu.mjs trên một thư mục phiên bản mới, không bao giờ trên bản đã công bố.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getIO, writeGlb } from './gltf-out.mjs';
import { matDuongDaDung, cayTrenDuong } from './cay-trang-tri.mjs';
import { taoPho, datTru, lapBo, lienMach, kheNuoc, goiDuong } from './pho.mjs';
import { catNen } from './cat-nen.mjs';
import { truBim } from './tru-bim.mjs';
import { duLieuVenKe } from './ven-kenh.mjs';
import { banDoCaoDo } from './cao-do.mjs';
import { matNgap } from './mat-ngap.mjs';
import { lopKhop } from './cong-thuc.mjs';
import { chinhCho } from '../../src/scene/tong-mau.js';
import { laTenNha, laVatLieuNha } from '../../src/xem/nha.js';

// Dữ liệu gốc của layer-cong-trinh: ảnh nằm liên tiếp ở đầu BIN. Giữ nguyên chính xác
// phần đã nén meshopt và metadata; chuyển ảnh sang URI băm dùng chung giữa các lá.
export async function tachAnh(glb, ghi, boCay = []) {
  const end = 20 + glb.readUInt32LE(12);
  const j = JSON.parse(glb.toString('utf8', 20, end));
  const n = j.images?.length;
  for (const [id, indices] of boCay) {
    const node = j.nodes[id];
    node.extras = { ...node.extras, boCayTrenDuong: indices };
  }
  if (!n) return boCay.size ? dongGlb(glb, j, glb.subarray(end+8)) : glb;
  const bin = glb.subarray(end + 8);
  const views = j.bufferViews;
  const tables = j.extensions.EXT_structural_metadata.propertyTables;
  // Chỉ hỗ trợ cấu trúc do bộ dựng hiện tại sinh, không viết lại glTF bất kỳ.
  if (j.images.some((a, i) => a.bufferView !== i || views[i].buffer !== 0 || !/^image\/(png|jpeg)$/.test(a.mimeType)) ||
      j.accessors.some(a => a.sparse || !(a.bufferView >= n)) ||
      j.extensionsUsed.some(k => !['EXT_structural_metadata', 'EXT_mesh_features', 'EXT_meshopt_compression', 'KHR_mesh_quantization'].includes(k))) return glb;
  const last = views[n - 1];
  const cut = Math.floor(((last.byteOffset ?? 0) + last.byteLength) / 8) * 8;
  const move = v => {
    if (v.buffer !== 0) return;
    if (!(v.byteOffset >= cut)) throw new Error('Vùng ảnh giao dữ liệu hình học');
    v.byteOffset -= cut;
  };
  j.bufferViews = views.slice(n);
  for (const v of j.bufferViews) {
    move(v);
    const ext = v.extensions?.EXT_meshopt_compression;
    if (ext) move(ext);
  }
  for (const a of j.accessors) a.bufferView -= n;
  for (const t of tables) for (const p of Object.values(t.properties)) {
    for (const k of ['values', 'stringOffsets', 'arrayOffsets']) if (p[k] != null) p[k] -= n;
  }
  for (const img of j.images) {
    const v = views[img.bufferView], off = v.byteOffset ?? 0;
    img.uri = await ghi(bin.subarray(off, off + v.byteLength), img.mimeType === 'image/png' ? 'png' : 'jpg');
    delete img.bufferView;
  }
  j.buffers[0].byteLength -= cut;
  return dongGlb(glb, j, bin.subarray(cut));
}

function dongGlb(glb, j, bin) {
  const json = Buffer.from(JSON.stringify(j));
  const size = Math.ceil(json.length / 4) * 4;
  const head = Buffer.alloc(20 + size + 8, 0x20);
  glb.copy(head, 0, 0, 20);
  head.writeUInt32LE(head.length + bin.length, 8);
  head.writeUInt32LE(size, 12);
  json.copy(head, 20);
  head.writeUInt32LE(bin.length, 20 + size);
  head.writeUInt32LE(0x004e4942, 24 + size);
  return Buffer.concat([head, bin]);
}

// Ghi các tiết diện và độ dời (cm) vào đúng node trong gói đã có.
// Giữ nguyên chỉ số bản sao đèn đường và URL GLB nguồn dùng ở trang sửa.
async function canPho(pho, layers, taiSan) {
  const mat=layers.get('mat-phang'), duong=layers.get('duong-nuoc'), cay=layers.get('cay-den');
  if (!mat || !duong || !cay) return;
  await pho.docLop(mat);
  await pho.docLop(cay);
  const goc=pho.hop(), nuoc=lienMach(goc), ke=new Map();
  if (!nuoc.length) return;
  const nen=await catNen(mat,nuoc);
  const oNuoc=(x,z)=>pho.mat.tai(x,z)?.ten;
  lapBo(nuoc,oNuoc,pho.cao,(ten,doan)=>{
    if (!ke.has(ten)) ke.set(ten,[]);
    ke.get(ten).push(...doan);
  });
  const thietBi=taiSan.filter(m=>m.v && ['tru-cuu-hoa','cot','tu-dien','rmu','tba'].includes(m.l))
    .map(({v})=>({x:v[0],z:-v[1]}));
  datTru(pho,thietBi);
  const kenh=await goiDuong(duong,pho,ke,kheNuoc(nuoc,goc,oNuoc),duLieuVenKe(ke,pho,taiSan));
  const den=cay.map(([name,bytes])=>{
    const end=20+bytes.readUInt32LE(12);
    const j=JSON.parse(bytes.toString('utf8',20,end));
    for (const o of pho.den) if (o.ten===name) {
      const n=j.nodes[o.id];
      n.extras={...n.extras,dichTru:o.doi};
    }
    return [name,dongGlb(bytes,j,bytes.subarray(end+8))];
  });
  layers.set('mat-phang',nen);
  layers.set('duong-nuoc',kenh);
  layers.set('cay-den',den);
  return goc;
}

// Mẫu minh hoạ CN-XL-08 của v53 lấn vào hàng cây và đường IFC xuyên lô.
// Chỉ chỉnh đúng GLB này trước khi sinh cả hai mức hiển thị, không áp dụng
// lại sau khi dự án thay mẫu. Giữ sân phía bắc (trục xz cục bộ) làm mốc.
const MAU_XL_08 = 'e7f401a57a318b59927cd4f2bde6279fb7947a60213f1318ee9bc74e0f1620ed';
export function canXuongMau(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== MAU_XL_08) return bytes;
  const end = 20 + bytes.readUInt32LE(12);
  const j = JSON.parse(bytes.toString('utf8', 20, end));
  const k = .865, x = -487, z = 566;
  for (const node of j.nodes) {
    const prim = j.meshes[node.mesh].primitives[0];
    if (node.name !== 'ct-gop-building' && j.materials[prim.material].name !== 'khop_lo_san_be_tong') continue;
    node.translation[0] = x + k * (node.translation[0] - x);
    node.translation[2] = z + k * (node.translation[2] - z);
    node.scale[0] *= k;
    node.scale[2] *= k;
  }
  return dongGlb(bytes, j, bytes.subarray(end + 8));
}

// Hàng thuộc tính của lớp cong_trinh: giữ thứ tự, cả giá trị trống, để bấm
// chọn cùng một khoá ở toàn cảnh và khi tới gần.
function docBang(root, keys = ['ma_cho_dat', 'ma_mo_hinh', 'ten_mo_hinh', 'loai']) {
  const [table] = root.getExtension('EXT_structural_metadata').listPropertyTables();
  const props = Array.from({ length: table.getCount() }, () => ({}));
  for (const key of keys) {
    const p = table.getProperty(key);
    const bytes = p && Buffer.from(p.getValues()), off = p && Buffer.from(p.getStringOffsets());
    props.forEach((row, i) => {
      row[key] = p ? bytes.toString('utf8', off.readUInt32LE(i * 4), off.readUInt32LE(i * 4 + 4)) : '';
    });
  }
  return props;
}

// Mức giữa dùng chính mái, tường, cửa kính, đường nội bộ và sân của mô hình.
// Bỏ phụ kiện nhỏ, không tải texture. Gộp theo chức năng để giảm draw call,
// vẫn tắt được nhà mà không ẩn nền; chỉ lấy thuộc tính cần cho khung nhìn xa.
export async function taoMucGiua(glb, root) {
  root ??= (await (await getIO()).readBinary(glb)).getRoot();
  const props = docBang(root), groups = new Map(), ids = new Set();
  for (const node of root.listNodes()) {
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const mat = p.getMaterial(), name = mat.getName();
      const house = laTenNha(node.getName()) || laVatLieuNha(name);
      if (!house && !/^(khop_lo_|grass|asphalt|pitch_|water_|pond_|mat_|nen_|nuoc_|soil|gravel|concrete_road)/.test(name)) continue;
      const group = /^roof_|^mai_/.test(name) ? 'roof_far' : house ? 'wall_far' : 'san-xa';
      const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), fid = p.getAttribute('_FEATURE_ID_0');
      if (!fid || !nor || !p.getIndices()) return null;
      const color = new THREE.Color().fromArray(mat.getBaseColorFactor());
      const shade = chinhCho(name)?.mau;
      if (shade) color.set(shade);
      const g = new THREE.BufferGeometry(), v = [];
      for (const [key, attr] of [['position', pos], ['normal', nor]]) {
        const a = new Float32Array(pos.getCount() * 3);
        for (let i = 0; i < pos.getCount(); i++) a.set(attr.getElement(i, v), i * 3);
        g.setAttribute(key, new THREE.BufferAttribute(a, 3));
      }
      const rgb = new Float32Array(pos.getCount() * 3);
      for (let i = 0; i < pos.getCount(); i++) {
        color.toArray(rgb, i * 3);
        ids.add(fid.getScalar(i));
      }
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      g.setAttribute('ctIndex', new THREE.Float32BufferAttribute(fid.getArray(), 1));
      g.setIndex(new THREE.Uint32BufferAttribute(p.getIndices().getArray(), 1));
      g.applyMatrix4(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(g);
    }
  }
  // Không bỏ sót đối tượng có thể chọn nhưng chỉ gồm phụ kiện.
  if (!groups.size || ids.size !== props.length) return null;
  const objects = Array.from(groups, ([name, geometries]) => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    mat.name = name;
    const mesh = new THREE.Mesh(mergeGeometries(geometries), mat);
    mesh.name = name === 'san-xa' ? 'ct-gop-khac' : 'ct-gop-building';
    return mesh;
  });
  const { buf } = await writeGlb(objects, { features: { name: 'cong_trinh', ids: 'ctIndex', props } });
  return buf;
}

// Một lượt tải cho nhiều tệp nhỏ. Header: u32 LE độ dài JSON, [[tên, số byte], ...], rồi nối các tệp. Tên = '<lớp>/<tệp>'.
export function dongGoi(files) {
  const header = Buffer.from(JSON.stringify(files.map(([name, buf]) => [name, buf.length])));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  return Buffer.concat([size, header, ...files.map(([, buf]) => buf)]);
}

/** Ô thô của bộ dựng (t-0-1….glb), không gồm tệp do các bước sau thêm. */
const O_THO = /^t-[0-9-]+\.glb$/;
const TEN_DAN_XUAT = { pho: 'bờ kè, trụ và mặt nước', caoDo: 'bản đồ Cao độ', ngap: 'Ngập 3D', chiTietThietBi: 'chi tiết trụ cứu hoả, cột điện' };

/**
 * Bước ③ (spec 2026-12-22 mục 6): sửa tại chỗ thư mục phiên bản `ban` — mức nhìn xa của công trình, ảnh dùng chung, kè và mặt nước, chi tiết
 * thiết bị — rồi ghi `goi/` (gói tải một lượt, bản đồ cao độ, ngập). Không phụ thuộc số phiên bản; một sản phẩm hỏng thì các phần khác
 * vẫn làm tiếp và tên của nó nằm trong `hong`.
 * → { goi: { [lớp]: đường dẫn }, banDo: { caoDo?, ngap? }, hong: [{ ma, ten, loi }] }
 */
export async function lamDanXuat(ban, { danXuat, goi: lopGoi }) {
  const docJson = async f => JSON.parse(await fs.readFile(path.join(ban, f), 'utf8'));
  const ghi = async (f, data) => { await fs.mkdir(path.dirname(path.join(ban, f)), { recursive: true }); await fs.writeFile(path.join(ban, f), data); return f; };
  const meta = await docJson('meta.json'), co = l => !!meta.layers?.[l];
  const io = await getIO(), hong = [];
  const thu = async (ma, lam) => {
    if (!danXuat[ma]) return null;
    try {
      const kq = await lam();
      if (kq) return kq;
      hong.push({ ma, ten: TEN_DAN_XUAT[ma], loi: 'bản dựng thiếu dữ liệu cho phần này' });
    } catch (e) { hong.push({ ma, ten: TEN_DAN_XUAT[ma], loi: e.message }); }
    return null;
  };

  const pho = danXuat.pho && co('duong-nuoc') ? taoPho() : null;
  const trenDuong = pho ? await matDuongDaDung(path.join(ban, 'duong-nuoc'), pho) : null;
  const goiCt = co('cong-trinh') ? await mucXaCongTrinh(path.join(ban, 'cong-trinh'), { io, trenDuong, chinhMau: danXuat.chinhMauXuong }) : null;

  // Đường, cây, nền, lô, thiết bị: sửa trong bộ nhớ rồi ghi lại đúng chỗ. Gói và tệp rời vì vậy luôn giống nhau.
  const layers = new Map(), goc = new Map();
  for (const lop of ['duong-nuoc', 'cay-den', 'lo', 'mat-phang', 'thiet-bi', 'qh-thiet-bi']) {
    if (!co(lop)) continue;
    const ten = (await fs.readdir(path.join(ban, lop))).filter(f => O_THO.test(f)).sort();
    const files = await Promise.all(ten.map(async f => [f, await fs.readFile(path.join(ban, lop, f))]));
    layers.set(lop, files);
    goc.set(lop, new Map(files));
  }
  const { taiSan } = await docJson('tai-san/danh-muc.json').catch(() => ({ taiSan: [] }));
  const nuoc = await thu('pho', () => pho && canPho(pho, layers, taiSan));
  const data = await thu('caoDo', async () => {
    if (!nuoc) return null;
    const chiTiet = await docJson('tai-san/chi-tiet-thoat-mua.json').catch(() => ({}));
    const { nhan } = await docJson('nhan.json').catch(() => ({}));
    return banDoCaoDo({ meta, mepDuong: pho.mepDuong, nuoc, files: layers.get('lo'), io, docBang, taiSan, chiTiet, nhan });
  });
  const ngap = await thu('ngap', () => data && matNgap(data));
  await thu('chiTietThietBi', async () => {
    if (!co('thiet-bi') && !co('qh-thiet-bi')) return null;
    await truBim(ban, meta.caoDoGoc, layers, taiSan, async (buf, lop, ten) => { await ghi(`${lop}/${ten}`, buf); return ten; });
    return true;
  });
  for (const [lop, files] of layers) for (const [ten, buf] of files) if (goc.get(lop).get(ten) !== buf) await ghi(`${lop}/${ten}`, buf);

  const banDo = {}, goi = {};
  if (data) banDo.caoDo = await ghi('goi/cao-do.json', JSON.stringify(data));
  if (ngap) banDo.ngap = await ghi('goi/ngap.json', JSON.stringify(ngap));
  // Mỗi lớp một gói gồm tileset.json và các ô nhìn từ toàn cảnh. Gói nhìn xa của lớp ngầm dùng chung cho mọi lớp ngầm.
  const lay = async (lop, ten) => [`${lop}/${ten}`, await fs.readFile(path.join(ban, lop, ten))];
  const xa = [];
  for (const lop of Object.keys(meta.layers)) {
    const tep = await fs.readdir(path.join(ban, lop));
    if (tep.includes('xa.glb')) { xa.push(await lay(lop, 'tileset.json'), await lay(lop, 'xa.glb')); goi[lop] = 'goi/ngam-xa.tiles'; continue; }
    if (!lopKhop(lop, { lop: lopGoi })) continue;
    const ten = lop === 'cong-trinh' ? goiCt : tep.filter(f => O_THO.test(f)).sort();
    goi[lop] = await ghi(`goi/${lop}.tiles`, dongGoi(await Promise.all(['tileset.json', ...ten].map(f => lay(lop, f)))));
  }
  if (xa.length) await ghi('goi/ngam-xa.tiles', dongGoi(xa));
  return { goi, banDo, hong };
}

/**
 * Lớp công trình: mỗi lá thêm một mức nhìn xa (khối gộp, không ảnh) ở trên mức chi tiết; ảnh giống nhau giữa các lá thành một tệp; bỏ các hộp
 * trắng của ô cha. → tên các tệp cần cho toàn cảnh.
 */
async function mucXaCongTrinh(dir, { io, trenDuong, chinhMau }) {
  const f = path.join(dir, 'tileset.json'), ts = JSON.parse(await fs.readFile(f, 'utf8'));
  const giu = new Set(['tileset.json']), toanCanh = [];
  const ghi = async (ten, data) => { if (!giu.has(ten)) { giu.add(ten); await fs.writeFile(path.join(dir, ten), data); } return ten; };
  const ghiAnh = (data, ext) => ghi(`anh-${createHash('sha256').update(data).digest('hex').slice(0, 16)}.${ext}`, data);
  await (async function di(tile) {
    if (tile.children?.length) {
      for (const child of tile.children) await di(child);
      delete tile.content;
      return;
    }
    const uri = tile.content?.uri;
    if (!O_THO.test(uri) || tile.geometricError !== 0) throw new Error('cong-trinh: cấu trúc lá khác dự kiến');
    const src = await fs.readFile(path.join(dir, uri)), bytes = chinhMau ? canXuongMau(src) : src;
    const root = (await io.readBinary(bytes)).getRoot(), mid = await taoMucGiua(bytes, root);
    await ghi(uri, await tachAnh(bytes, ghiAnh, trenDuong ? cayTrenDuong(root, trenDuong) : undefined));
    if (!mid || mid.length >= bytes.length) return;
    const ten = await ghi(`xa-${uri}`, mid);
    tile.children = [{ boundingVolume: tile.boundingVolume, geometricError: 0, content: { uri } }];
    tile.content = { uri: ten };
    tile.geometricError = 1.8;
    tile.refine = 'REPLACE';
    toanCanh.push(ten);
  })(ts.root);
  await fs.writeFile(f, JSON.stringify(ts));
  for (const ten of await fs.readdir(dir)) if (!giu.has(ten)) await fs.unlink(path.join(dir, ten));
  return toanCanh;
}
