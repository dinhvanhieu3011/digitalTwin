// Dẫn xuất từ GLB công trình đã xuất bản, kể cả khi máy trình diễn không có IFC.
// Tất cả kết quả nằm trong dist/assets. Không sửa dữ liệu dự án, không thay đổi URL /3d.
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

// Một lượt tải cho các GLB nhỏ trong cùng lớp. Không đóng gói lá chi tiết
// hay lớp ngầm. Header: u32 LE độ dài JSON, [[tên, số byte], ...], rồi nối các GLB.
export function dongGoi(files) {
  const header = Buffer.from(JSON.stringify(files.map(([name, buf]) => [name, buf.length])));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  return Buffer.concat([size, header, ...files.map(([, buf]) => buf)]);
}

export async function chuanBiCanh(dataRoot, assets) {
  const dir = path.resolve(dataRoot, 'tiles', 'songkhoai');
  try {
    const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
    const { rev } = await read(path.join(dir, 'hien-hanh.json'));
    if (!Number.isSafeInteger(rev) || rev < 0) return null;
    const version = path.join(dir, 'v' + rev);
    const meta = await read(path.join(version, 'meta.json'));
    if (!meta.layers?.['cong-trinh'] || !meta.ngayDung) return null;
    const site = path.join(version, 'cong-trinh');
    const tileset = await read(path.join(site, 'tileset.json'));
    const io = await getIO();
    const pho = rev === 53 && meta.layers['duong-nuoc'] ? taoPho() : null;
    const trenDuong = pho ? await matDuongDaDung(path.join(version, 'duong-nuoc'), pho) : null;
    const written = new Set();
    async function ghi(data, ext) {
      const hash = createHash('sha256').update(data).digest('hex').slice(0, 24);
      const name = 'ct-' + hash + '.' + ext;
      if (!written.has(name)) {
        await fs.writeFile(path.join(assets, name), data);
        written.add(name);
      }
      return '/assets/' + name;
    }
    const overview = [];
    async function visit(tile) {
      if (tile.children?.length) {
        for (const child of tile.children) await visit(child);
        // Dùng mức giữa cho toàn cảnh, bỏ hộp trắng của bản dựng cũ.
        delete tile.content;
        return;
      }
      const uri = tile.content?.uri;
      if (!/^t-[0-9-]+\.glb$/.test(uri) || tile.geometricError !== 0) throw new Error('Cấu trúc lá khác dự kiến');
      const src = await fs.readFile(path.join(site, uri));
      const bytes = rev === 53 ? canXuongMau(src) : src;
      const root = (await io.readBinary(bytes)).getRoot();
      const mid = await taoMucGiua(bytes, root);
      const boCay = trenDuong ? cayTrenDuong(root, trenDuong) : undefined;
      tile.content.uri = await ghi(await tachAnh(bytes, ghi, boCay), 'glb');
      if (!mid || mid.length >= bytes.length) return;
      tile.children = [{ boundingVolume: tile.boundingVolume, geometricError: 0, content: tile.content }];
      tile.content = { uri: await ghi(mid, 'glb') };
      tile.geometricError = 1.8;
      tile.refine = 'REPLACE';
      overview.push([path.basename(tile.content.uri), mid]);
    }
    await visit(tileset.root);
    const url = await ghi(Buffer.from(JSON.stringify(tileset)), 'json');
    const packs = { 'cong-trinh': await ghi(dongGoi(overview), 'tiles') };
    const layers = new Map();
    for (const layer of ['duong-nuoc', 'cay-den', 'lo', 'mat-phang', 'thiet-bi', 'qh-thiet-bi']) {
      const info = meta.layers[layer];
      if (!info || info.bytes > 2_000_000 || info.files > 160) continue;
      const folder = path.join(version, layer);
      const names = (await fs.readdir(folder, { withFileTypes: true }))
        .filter(f => f.isFile() && /^t-[0-9-]+\.glb$/.test(f.name)).map(f => f.name).sort();
      if (!names.length || names.length !== info.files) continue;
      const files = await Promise.all(names.map(async name => [name, await fs.readFile(path.join(folder, name))]));
      layers.set(layer, files);
    }
    let caoDo, ngap;
    if (pho) {
      const {taiSan}=await read(path.join(version,'tai-san','danh-muc.json')).catch(()=>({taiSan:[]}));
      let nuoc;
      try { nuoc = await canPho(pho,layers,taiSan); }
      catch (e) { console.warn('Dùng mặt nước và trụ của GLB gốc:',e.message); }
      if (nuoc) try {
        const chiTiet = await read(path.join(version,'tai-san','chi-tiet-thoat-mua.json')).catch(()=>({}));
        const {nhan} = await read(path.join(version,'nhan.json')).catch(()=>({}));
        const data = await banDoCaoDo({meta, mepDuong:pho.mepDuong, nuoc, files:layers.get('lo'),
          io, docBang, taiSan, chiTiet, nhan});
        if (data) {
          caoDo = await ghi(Buffer.from(JSON.stringify(data)), 'json');
          try { ngap = await ghi(Buffer.from(JSON.stringify(matNgap(data))), 'json'); }
          catch (e) { console.warn('Bỏ qua lớp ngập 3D:', e.message); }
        }
      } catch (e) { console.warn('Bỏ qua bản đồ cao độ:', e.message); }
      try { await truBim(version,meta.caoDoGoc,layers,taiSan,ghi); }
      catch (e) { console.warn('Giữ hình thiết bị của GLB gốc:',e.message); }
    }
    for (const [layer,files] of layers) packs[layer] = await ghi(dongGoi(files), 'tiles');
    return { rev, ngayDung: meta.ngayDung, url, packs, caoDo, ngap };
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('Dùng tileset công trình gốc:', e.message);
    return null;
  }
}
