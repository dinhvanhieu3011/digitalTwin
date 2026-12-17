// Phân loại "nhà xưởng" cho lớp hiển thị của Dashboard — thuần JS (không THREE/DOM) để test trong Node.
// Tile thật (songkhoai v17, lớp cong-trinh) KHÔNG mang cờ phân loại dùng được: cột `loai` của bảng cong_trinh luôn 'cong-trinh' (cả cây),
// nút glTF của bộ dựng chỉ còn tên chỗ đặt `ct-<id>`. Tín hiệu còn lại = tên vật liệu + tên mesh. Dùng DANH SÁCH TRẮNG (tín hiệu dương):
//  - vật liệu: `nha` (vật liệu dùng chung của lớp nha), `cong-trinh-tho` (hộp thân mức thô), `tuong_*`/`mai_*` (GLB theo ảnh, scripts/saban/lo-anh/dung.mjs),
//    và vật liệu tường/mái/cửa của mẫu thư viện (wall_*, panel_*, roof_*, glass*, shutter, door_dark, skylight, trim_teal);
//  - tên mesh của mẫu thư viện: có từ cấu kiện nhà (building, house, walls, roof, openings, facade, walkway, canopy, porch, body, rooftop).
// Mặt đất (`mat_<hex>`, `nen_<hex>`, khop_lo_*), đường, cây, rào, nước, xe, đèn, vật liệu lạ, không tên → KHÔNG phải nhà.
// Đổi tên vật liệu/mesh ở bộ dựng sẽ khiến mesh đó thôi là nhà (an toàn: không ẩn nhầm mặt đất) — test ghim các tên thật.

const VAT_LIEU = /^(?:nha|cong-trinh-tho|tuong_.*|mai_.*|wall_.*|panel_.*|roof_.*|glass(?:_.*)?|shutter|door_dark|skylight|trim_teal)$/;
const TU_NHA = new Set(['building', 'buildings', 'house', 'wall', 'walls', 'roof', 'openings', 'facade', 'walkway', 'canopy', 'porch', 'body', 'rooftop']);

/** Tên vật liệu → có phải vật liệu nhà. */
export const laVatLieuNha = ten => typeof ten === 'string' && VAT_LIEU.test(ten);

/** Tên gốc của mesh: bỏ hậu tố `_N` mà GLTFLoader thêm cho primitive thứ N của một mesh. */
const tenGoc = ten => String(ten ?? '').replace(/_\d+$/, '');

/** Tên mesh (mẫu thư viện) → có từ cấu kiện nhà. */
export function laTenNha(ten) {
  return String(ten ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).some(w => TU_NHA.has(w));
}

/**
 * meshes: [{ ten, vatLieu }] của các mesh CÙNG MỘT NÚT CHA → [boolean] (true = nhà). Mesh là nhà nếu vật liệu hoặc tên của nó khớp
 * danh sách trắng, hoặc một mesh cùng tên gốc (primitive anh em của cùng một mesh glTF) khớp — vd. bể: tường `tuong_*` + mặt nước
 * `nuoc_*` cùng ẩn.
 */
export function phanLoaiNha(meshes) {
  const dau = meshes.map(m => laVatLieuNha(m.vatLieu) || laTenNha(m.ten));
  const nhom = new Map(); // tên gốc → có mesh nhà
  meshes.forEach((m, i) => { const g = tenGoc(m.ten); if (g && dau[i]) nhom.set(g, true); });
  return meshes.map((m, i) => dau[i] || (!!tenGoc(m.ten) && !/^ct-/.test(m.ten) && nhom.get(tenGoc(m.ten)) === true));
}

const VAT_LIEU_CAY = /^(?:cay|tree_.+)$/;

/**
 * Tên vật liệu → có phải cây: vật liệu `cay` dùng chung (makeMats: cây ước tính 'Cây', cây IFC 'Cây' / 'Thân cây' của lớp cay-den, bụi dùng
 * mesh tán 'Cây') và `tree_*` (tree_trunk, tree_leaf, tree_leaf_dark: cây của mô hình công trình thư viện, gộp trong mesh `ct-gop-khac_N`).
 * Dùng để ẩn cây ở chế độ Ngầm — cây không phải hạ tầng ngầm và che ống.
 */
export const laVatLieuCay = ten => typeof ten === 'string' && VAT_LIEU_CAY.test(ten);
