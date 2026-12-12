// Cây, bụi, cột đèn theo IFC (Revit) → nguồn của lớp `cay-den`, thay cây và cột đèn ước tính của bộ dựng (quyết định 5 của đợt 1).
// Mỗi đối tượng `loai` ∈ {cay, bui, den} MỌI `trangThai` (da-lam, dang-lam, chua-lam: spec 7.9 điểm 6) là MỘT bản sao tại `vt`, đặt theo `kt` / `xoay`:
// - hình và vật liệu lấy từ src/scene/builders.js (ba dáng tán + thân của buildTrees, lampGeometry của buildLamps) và
//   src/scene/materials.js (lampMaterial, tên 'den': trang xem gắn lại shader đèn đêm theo tên này, aLamp suy từ màu đỉnh) — nhìn như cũ;
// - cây: tán rộng theo kt[0], cao theo kt[2] (thiếu / 0 → 8 m), dáng tán, màu, hướng xoay chọn theo mã đối tượng (cùng mã → cùng dáng);
//   hai dáng (tán tròn 60 %, hai tầng 40 %: ít khe glTF hơn mỗi ô → lớp nhẹ hơn), hướng lượng tử 16 mức, sắc độ 3 mức;
//   bụi = tán tròn dùng chung mesh với cây, hạ đáy tán xuống vt, không thân (cao mặc định 1,2 m); cọ (`Palm`) dùng chung hình cây;
// - đèn: hình lampGeometry cao kt[2] (mặc định 12 m; vt là đáy hộp bao nên phần chôn dưới đất nằm trong kt[2]), cần dài theo kt[0]
//   (Cot2Den, Dien3Den: hộp bao đối xứng → hai cần ngược hướng, cột ở tâm hộp), tâm hộp bao rơi đúng vt (kt[0] là cả hộp; cột một cần nằm lệch khỏi tâm hộp 0,85 m, cột đôi ở tâm).
// locCayDen bỏ bản sao nằm trong nước (mọi loại) hoặc trên mặt đường thiết kế (cây, bụi; đèn trên đường giữ); themCayUocTinh chỉ bù
// cây ước tính cách cây / bụi IFC ≥ 25 m (spec 7.9 điểm 8), không đặt trong nước / trên đường.
// Nguồn kiểu 'whole' (một đơn vị mỗi bản sao, neo = (vt.x, vt.y)); layer-tiles.mjs chia ô theo neo. Toạ độ cảnh: x = Đông,
// y = z − caoDoGoc, z cảnh = −Bắc.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildTrees, lampGeometry, PALETTE } from '../../src/scene/builders.js';
import { lampMaterial } from '../../src/scene/materials.js';
import { hashSeed, rng } from '../../src/geo.js';
import { locCayUocTinh } from './lam-dep.mjs';

/** Lề quanh chân nhà khảo sát không đặt cây ước tính (m). */
export const LE_CHAN_NHA = 1;
/** Bán kính (m) quanh cây / bụi IFC không bù cây ước tính (spec 7.9 điểm 8). */
export const BAN_KINH_BU = 25;

/** Cao mặc định (m) khi kt[2] thiếu hoặc 0. */
export const CAO_MAC_DINH = Object.freeze({ cay: 8, bui: 1.2, den: 12 });
const BEN_COT = 0.28;     // nửa cạnh bệ cột: trục cột cách mép hộp bao 0,28 m (đo trên 09_ChieuSang.ifc)
const DEN_CAN_DAU = 0.31; // nửa dài bóng đèn: tâm bóng ở đầu cần, mép hộp bao ở +0,31
const FILE_CAY = 'cay-xanh', FILE_DEN = 'chieu-sang';

const dung = v => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Đối tượng IFC (mọi trạng thái) của loại cần dùng: [{ o, loai }] theo thứ tự file (cây, bụi rồi đèn). */
function chon(haTang) {
  const out = [];
  for (const [file, loais] of [[FILE_CAY, ['cay', 'bui']], [FILE_DEN, ['den']]]) {
    for (const o of haTang?.[file]?.doiTuong ?? []) if (loais.includes(o.loai)) out.push(o);
  }
  return out;
}

/** Số cây, bụi, đèn sẽ được đặt (mọi trạng thái) → { cay, bui, den }. */
export function demCayDenIfc(haTang) {
  const n = { cay: 0, bui: 0, den: 0 };
  for (const o of chon(haTang)) n[o.loai]++;
  return n;
}

/** Hình cây dùng chung của buildTrees: { tan: [3 dáng], than, matTan, matThan } (hình, vật liệu đúng như bộ dựng). */
function mauCay() {
  const [a, b, c, than] = buildTrees([{ x: 0, y: 0, s: 1, kind: 'yard' }], 1, false);
  const tan = [a, b, c].map(m => { m.geometry.computeBoundingBox(); return { geo: m.geometry, bb: m.geometry.boundingBox.clone() }; });
  than.geometry.computeBoundingBox();
  return { tan, than: { geo: than.geometry, bb: than.geometry.boundingBox.clone() }, matTan: a.material, matThan: than.material };
}

/** Cột đèn: lampGeometry cao H, cần dài `reach`; `hai` = hai cần ngược hướng; dịch `dx` theo trục x cục bộ. */
function hinhDen(H, reach, hai, dx) {
  const g1 = lampGeometry(H, reach);
  const g = hai ? mergeGeometries([g1, lampGeometry(H, reach).rotateY(Math.PI)]) : g1;
  g.translate(dx, 0, 0);
  g.computeBoundingBox();
  return g;
}

/**
 * Nguồn của lớp cay-den từ file trung gian của IFC. haTang = docHaTang(…): cần `cay-xanh` (loai cay, bui) và/hoặc `chieu-sang`
 * (loai den). Không có cả hai file → null (bộ dựng giữ cây, đèn ước tính); có file nhưng chưa đối tượng cay / bui / den nào → [] (vẫn bỏ
 * cây, đèn ước tính). → Source[] ('whole') | null.
 */
export function cayDenIfcSources(haTang, { caoDoGoc = 0 } = {}) {
  if (!haTang?.[FILE_CAY] && !haTang?.[FILE_DEN]) return null;
  const doiTuong = chon(haTang);
  if (!doiTuong.length) return [];
  const g0 = Number.isFinite(caoDoGoc) ? caoDoGoc : 0;
  const cay = mauCay();
  const palette = PALETTE.trees;
  const mauDen = lampMaterial();
  const hinh = new Map(); // khoá hình đèn → { geo, key }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();

  const units = doiTuong.map(o => {
    const [x, y, z] = o.vt;
    const kt = Array.isArray(o.kt) ? o.kt : [];
    const H = dung(kt[2]) ? kt[2] : CAO_MAC_DINH[o.loai];
    p.set(x, z - g0, -y);
    if (o.loai === 'den') {
      const hai = /^(Cot2|Dien3)/i.test(String(o.tenLoai ?? '')); // hộp bao đối xứng quanh cột (đo: Cot2Den, Dien3Den)
      const rong = dung(kt[0]) ? kt[0] : 2.2;
      const reach = Math.max(0.5, (hai ? rong / 2 : rong - BEN_COT) - DEN_CAN_DAU);
      const dx = hai ? 0 : -rong / 2 + BEN_COT;
      const key = `${hai ? 2 : 1}|${H.toFixed(2)}|${reach.toFixed(2)}`;
      if (!hinh.has(key)) hinh.set(key, hinhDen(H, reach, hai, dx));
      q.setFromAxisAngle(up, Number.isFinite(o.xoay) ? o.xoay : 0);
      m.compose(p, q, s.set(1, 1, 1));
      return { x, y, loai: 'den', key, mat: m.toArray() };
    }
    // cây, bụi: mỗi mã một bộ số ngẫu nhiên cố định (dáng tán, hướng, màu) — không phụ thuộc thứ tự đối tượng
    const r = rng(hashSeed(o.ma));
    // như buildTrees với cây đường phố (kind 'street'): tán tròn 60 %, tán hai tầng 40 % — hai dáng, ít khe (nút glTF) hơn mỗi ô
    const dang = o.loai === 'bui' ? 0 : r() < 0.6 ? 0 : 1;
    const goc = cay.tan[dang];
    const bb = goc.bb;
    const rong = dung(kt[0]) ? kt[0] : bb.max.x - bb.min.x;
    // hướng và sắc độ lượng tử hoá (16 hướng, 3 mức sáng): bản sao giống nhau nén được nhiều hơn, mắt không phân biệt được
    const xoay = (Number.isFinite(o.xoay) ? o.xoay : 0) + Math.floor(r() * 16) * (Math.PI / 8);
    const ngang = rong / (bb.max.x - bb.min.x);
    q.setFromAxisAngle(up, xoay);
    // cây: từ mặt đất (gốc mẫu, thân từ 0) tới đỉnh tán = H; bụi: từ đáy tán tới đỉnh tán = H
    const sy = H / (o.loai === 'bui' ? bb.max.y - bb.min.y : bb.max.y);
    // bụi: cùng tán tròn với cây, hạ đáy tán (y = bb.min.y) xuống sát đất
    if (o.loai === 'bui') p.y -= bb.min.y * sy;
    m.compose(p, q, s.set(ngang, sy, ngang));
    c.set(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (Math.floor(r() * 3) - 1) * 0.03);
    return { x, y, loai: o.loai, slot: 'tan' + dang, mat: m.toArray(), color: c.toArray() };
  });

  return [taoNguon(units, cay, mauDen, hinh)];
}

/** Nguồn 'whole' của lớp cay-den từ các đơn vị (cây / bụi / đèn IFC, cây ước tính) — hình, vật liệu dùng chung. */
function taoNguon(units, cay, mauDen, hinh) {
  const m = new THREE.Matrix4(), c = new THREE.Color();
  return {
    name: 'Cây, bụi, đèn IFC', kind: 'whole', units, cay, mauDen, hinh,
    build(us) {
      const nhom = new Map(); // khe → { geo, material, name, list }
      const them = (khe, geo, material, name, u, thanTheo) => {
        let n = nhom.get(khe);
        if (!n) nhom.set(khe, n = { geo, material, name, list: [] });
        n.list.push(thanTheo ?? u);
      };
      for (const u of us) {
        if (u.loai === 'den') them(u.key, hinh.get(u.key), mauDen, 'Cột đèn', u);
        else {
          const d = Number(u.slot.slice(3));
          // bụi dùng chung mesh tán tròn với cây (nhóm cùng khe: ít nút glTF hơn mỗi ô, lớp nhẹ hơn ≈ 4 %)
          them(u.slot, cay.tan[d].geo, cay.matTan, 'Cây', u);
          // thân dùng cùng ma trận, không màu riêng; bụi không có thân
          if (u.loai === 'cay') them('than', cay.than.geo, cay.matThan, 'Thân cây', u, { mat: u.mat });
        }
      }
      const out = [];
      for (const { geo, material, name, list } of [...nhom.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(e => e[1])) {
        const mesh = new THREE.InstancedMesh(geo, material, list.length);
        list.forEach((e, j) => { mesh.setMatrixAt(j, m.fromArray(e.mat)); if (e.color) mesh.setColorAt(j, c.fromArray(e.color)); });
        mesh.name = name;
        mesh.castShadow = true; mesh.receiveShadow = true;
        out.push(mesh);
      }
      return out;
    },
  };
}

/**
 * Bỏ bản sao IFC không hợp lệ về vị trí. `trongNuoc(x, y)`: bỏ MỌI loại (cây, bụi, đèn) trong nước; `trenDuong(x, y)` (null → không lọc):
 * bỏ cây, bụi trên mặt đường thiết kế, đèn trên đường giữ. sources: kết quả cayDenIfcSources (null / [] giữ nguyên).
 * → { sources, boNuoc, boDuong } (nguồn dựng lại bằng taoNguon, hình và vật liệu dùng chung).
 */
export function locCayDen(sources, { trongNuoc = null, trenDuong = null } = {}) {
  let boNuoc = 0, boDuong = 0;
  if (!sources?.length) return { sources, boNuoc, boDuong };
  const out = sources.map(src => {
    if (!src.cay) return src;
    const giu = src.units.filter(u => {
      if (trongNuoc?.(u.x, u.y)) { boNuoc++; return false; }
      if (u.loai !== 'den' && trenDuong?.(u.x, u.y)) { boDuong++; return false; }
      return true;
    });
    return taoNguon(giu, src.cay, src.mauDen, src.hinh);
  });
  return { sources: out, boNuoc, boDuong };
}

/**
 * Cây ước tính của bộ dựng (placeTrees: dọc mọi đường quy hoạch, ven nước, mảng xanh, mép lô) → đơn vị cùng kiểu cây IFC (cùng ba
 * dáng tán + thân, cùng InstancedMesh của ô → lệnh vẽ không tăng), thêm vào nguồn IFC (task 10, quyết định của chủ dự án: thêm lại
 * cây ước tính trong lô và dọc mọi tuyến đường quy hoạch, kể cả chưa thi công). Bỏ cây cách cây / bụi IFC đang hiện < `banKinh` (25 m) và cây
 * trong `vungCam` (lô đã có mô hình xưởng — mô hình có cây riêng) và cây cách chân nhà khảo sát (`chanNha`, [[vành]]) < LE_CHAN_NHA m
 * (bản dựng sản phẩm không truyền nhà cho placeTrees). Đường, nước: placeTrees đã tránh. Đơn vị mang `kieu` = loại cây của placeTrees.
 * Dáng, hướng, cỡ, màu: theo băm toạ độ cây (ổn định, không phụ thuộc thứ tự); dáng như buildTrees (vỉa hè: tròn / hai tầng;
 * rừng: thêm tán cao thon). `nangTai(x, y)` (tuỳ chọn): cao độ mặt đất (m, lô được nâng). Đơn vị mang cờ `uoc: true`.
 * sources: kết quả cayDenIfcSources (null / [] / [nguồn]). → Source[] (một nguồn) và số cây ước tính đã thêm.
 */
export function themCayUocTinh(sources, trees, { vungCam = [], chanNha = [], nangTai = null, banKinh = BAN_KINH_BU, trongNuoc = null, trenDuong = null } = {}) {
  let src = (sources ?? []).find(s => s.cay);
  if (!src) {
    const cay = mauCay();
    src = taoNguon([], cay, lampMaterial(), new Map());
  }
  const cayIfc = src.units.filter(u => u.loai === 'cay' || u.loai === 'bui').map(u => [u.x, u.y]);
  const khoDat = trees.filter(t => !trongNuoc?.(t.x, t.y) && !trenDuong?.(t.x, t.y));
  const giu = locCayUocTinh(locCayUocTinh(khoDat, { cayIfc, banKinh, vungCam }), { vungCam: chanNha, leCam: LE_CHAN_NHA });
  const palette = PALETTE.trees;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const them = giu.map(t => {
    const r = rng(hashSeed(`uoc:${t.x.toFixed(2)},${t.y.toFixed(2)}`));
    const v0 = r();
    const dang = t.kind === 'street' ? (v0 < 0.6 ? 0 : 1) : t.kind === 'wood' ? (v0 < 0.45 ? 2 : v0 < 0.72 ? 0 : 1) : Math.floor(v0 * 3);
    const sc = Number.isFinite(t.s) ? t.s : 1;
    q.setFromAxisAngle(up, Math.floor(r() * 16) * (Math.PI / 8));
    p.set(t.x, nangTai ? nangTai(t.x, t.y) : 0, -t.y);
    m.compose(p, q, s.set(sc * (0.9 + r() * 0.2), sc * (0.85 + r() * 0.35), sc * (0.9 + r() * 0.2)));
    c.set(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (Math.floor(r() * 3) - 1) * 0.03);
    return { x: t.x, y: t.y, loai: 'cay', slot: 'tan' + dang, mat: m.toArray(), color: c.toArray(), uoc: true, kieu: t.kind };
  });
  const out = taoNguon([...src.units, ...them], src.cay, src.mauDen, src.hinh);
  return { sources: [out], soCay: them.length };
}
