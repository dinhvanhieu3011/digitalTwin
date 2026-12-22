// Lớp hạ tầng ngầm của trang xem: nạp / gỡ TilesRenderer các lớp `ngam-<bộ môn>`, `qh-<bộ môn>`, `qh-thiet-bi` theo trạng thái của
// cầu nối (lopCanTai), tia chọn trên các lớp đó, và mặt đất trong suốt ở chế độ Ngầm. Thuần THREE (không DOM).
//
// Mặt đất trong suốt (apDungMatDat): vật liệu dùng chung của đường, nước, mảng xanh (adopt.js) + vật liệu riêng từng tile của nền Sơ
// đồ (`nen`), mặt lô của mô hình công trình (`khop_lo_*`, `mat_*`, `nen_*`) chuyển trong suốt (opacity × matDatMo, không ghi chiều
// sâu); ảnh vệ tinh (imagery.js: vẽ trước mọi thứ, không thử/ghi chiều sâu) pha trộn với nền trời theo matDatMo nhưng giữ trong danh
// sách vẽ đục (transparent: false) để vẫn vẽ TRƯỚC — nếu chuyển sang danh sách trong suốt nó sẽ vẽ đè lên ống. Giá trị gốc của mỗi
// vật liệu được nhớ lần đầu chạm tới và trả lại đúng như cũ khi matDatMo về 1 (kể cả tile nạp trong lúc đang ở chế độ Ngầm).
import * as THREE from 'three';
import { lopCanTai } from './che-do-nhin.js';
import { featureOf } from './features.js';

/** Vật liệu dùng chung (makeMats) thuộc mặt đất. */
export const MAT_DAT_CHUNG = Object.freeze(['duong', 'cau', 'nuoc', 'mang-xanh', 'duong-noi-bo', 'duong-ht']);
/** Tên vật liệu riêng từng tile thuộc mặt đất: nền Sơ đồ (mat-phang), mặt lô / nền của mô hình công trình (`san-xa`: mức nhìn xa của chúng). */
export const MAT_DAT_TILE = /^(?:nen|san-xa|nen_.+|mat_.+|khop_lo_.+)$/;
const GIU = ['opacity', 'transparent', 'depthWrite', 'blending', 'blendSrc', 'blendDst', 'blendSrcAlpha', 'blendDstAlpha'];

/**
 * deps: stage, makeTiles(lop) → TilesRenderer (đã gắn vào cảnh), mats (makeMats), cauNoi, tiles (xem.tiles: lớp → renderer; ngam.js
 * thêm / xoá khoá của lớp mình), imagery (createImagery, tuỳ chọn), coLop(lop) → bản dựng có lớp đó và chưa bị tắt, datNha(hien), datCay(hien).
 */
export function taoNgam({ stage, makeTiles, mats, cauNoi, tiles, imagery = null, coLop = () => true, datNha = null, datCay = null }) {
  const lops = new Set();      // lớp do ngam.js nạp (có thể đã bị degrade → tiles[lop] null)
  const goc = new WeakMap();   // vật liệu → giá trị gốc (chỉ khi đang bị đổi)
  let mo = 1;

  function go(lop) {
    const t = tiles[lop];
    if (t) { stage.scene.remove(t.group); queueMicrotask(() => t.dispose()); } // như degrade: không huỷ giữa sự kiện của bộ nạp
    delete tiles[lop];
    lops.delete(lop);
  }

  /** Thêm / gỡ lớp cho khớp lopCanTai(state, haTang). → lopDangCo(). */
  function dongBo(state = cauNoi.get(), haTang = state?.haTang) {
    const muon = new Set(lopCanTai(state, haTang));
    for (const lop of [...lops]) if (!muon.has(lop)) go(lop);
    for (const lop of muon) {
      if (lops.has(lop) || !coLop(lop)) continue;
      lops.add(lop);
      tiles[lop] = makeTiles(lop);
    }
    return lopDangCo();
  }

  const lopDangCo = () => [...lops].filter(l => tiles[l]);

  function apVatLieu(m, anh = false) {
    if (!m) return;
    if (mo >= 1) {
      const g = goc.get(m);
      if (!g) return;
      Object.assign(m, g);
      goc.delete(m);
      m.needsUpdate = true;
      return;
    }
    let g = goc.get(m);
    if (!g) { g = Object.fromEntries(GIU.map(k => [k, m[k]])); goc.set(m, g); }
    m.opacity = g.opacity * mo;
    if (anh) {
      // không vào danh sách trong suốt (xem đầu file). Ảnh vẽ đầu tiên lên canvas trong suốt (alpha: true, premultiplied) nên
      // GHI ĐÈ (đích × 0) với màu × alpha, alpha = opacity: tầng chi tiết vẽ sau thay tầng thô như khi đục, không cộng dồn độ đục
      // giữa các tầng z chồng nhau; nền trời CSS lộ ra theo 1 − opacity.
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.ZeroFactor;
      m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.ZeroFactor;
    } else {
      m.transparent = true;
      m.depthWrite = false;
    }
    m.needsUpdate = true;
  }

  function apCanh(scene) {
    scene.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material ?? [])) if (m && MAT_DAT_TILE.test(m.name ?? '')) apVatLieu(m);
    });
  }

  /** Tile vừa nạp (load-model): nhận độ mờ mặt đất hiện hành. */
  function nhanTile(scene) { if (mo < 1) apCanh(scene); }

  imagery?.group.addEventListener('childadded', ({ child }) => { if (mo < 1 && child.isMesh) apVatLieu(child.material, true); });

  /** Độ đục mặt đất (1 = như gốc) + nhà, cây hiện / ẩn. */
  function apDungMatDat(moMoi, hienNha = true, hienCay = true) {
    datNha?.(!!hienNha);
    datCay?.(!!hienCay);
    const v = Number.isFinite(moMoi) ? Math.min(1, Math.max(0, moMoi)) : 1;
    if (v === mo) return;
    mo = v;
    for (const k of MAT_DAT_CHUNG) if (mats[k]) apVatLieu(mats[k]);
    for (const t of Object.values(tiles)) t?.forEachLoadedModel(sc => apCanh(sc));
    for (const o of imagery?.group.children ?? []) if (o.isMesh) apVatLieu(o.material, true);
  }

  /** Giao điểm gần nhất của `ray` (Raycaster) với đối tượng hạ tầng của các lớp đang nạp: { lop, hit, f } | null. */
  function chamNgam(ray) {
    let best = null;
    for (const lop of lops) {
      const t = tiles[lop];
      if (!t) continue;
      for (const hit of ray.intersectObject(t.group, true)) {
        if (best && hit.distance >= best.hit.distance) break;
        const f = featureOf(hit);
        if (f?.cls === 'ha_tang') { best = { lop, hit, f }; break; }
      }
    }
    return best;
  }

  return {
    dongBo, lopDangCo, apDungMatDat, nhanTile, chamNgam,
    get matDatMo() { return mo; },
  };
}
