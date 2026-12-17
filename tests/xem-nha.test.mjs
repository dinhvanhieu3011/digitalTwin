import test from 'node:test';
import assert from 'node:assert/strict';
import { phanLoaiNha, laVatLieuNha, laTenNha, laVatLieuCay } from '../src/xem/nha.js';

// Tên mesh / vật liệu lấy từ tile thật data/tiles/songkhoai/v17 (lớp tat-ca, qua GLTFLoader).
const M = (ten, vatLieu) => ({ ten, vatLieu });
const nha = (ten, vatLieu) => phanLoaiNha([M(ten, vatLieu)])[0];

test('vật liệu nhà: mẫu thư viện + GLB theo ảnh + hộp thô + vật liệu dùng chung', () => {
  for (const v of ['nha', 'cong-trinh-tho', 'tuong_d8d8d4', 'mai_bcc1b4', 'wall_white', 'panel_wall', 'panel_grey', 'roof_white', 'roof_teal', 'glass', 'glass_blue', 'shutter', 'door_dark', 'skylight', 'trim_teal']) {
    assert.equal(laVatLieuNha(v), true, v);
  }
  for (const v of ['', null, undefined, 'duong', 'nuoc', 'cay', 'den', 'tin-hieu', 'rao', 'mat_b8a585', 'nen_6f9a4f', 'khop_lo_co', 'khop_lo_san_be_tong', 'khop_lo_duong_noi_bo',
    'tree_trunk', 'tree_leaf', 'tree_leaf_dark', 'fence_mesh', 'concrete', 'galvanized', 'concrete_road', 'paving_brick', 'gravel', 'pitch_turf', 'vehicle_white', 'water_green', 'steel', 'cabinet_grey', 'nuoc_2c5a3b', 'bo_b5b4a8']) {
    assert.equal(laVatLieuNha(v), false, String(v));
  }
});

test('tên mesh nhà (mẫu thư viện): theo từ khoá cấu kiện, bỏ hậu tố _N của GLTFLoader', () => {
  for (const t of ['factory_building_01_walls', 'factory_building_01_openings_2', 'factory_building_01_roof_1', 'office_building_01_walls_2', 'guard_house_01_body_3',
    'covered_walkway_01', 'covered_walkway', 'factory_building_01_rooftop_mep', 'factory_building_01_facade', 'control_building_01_walls', 'technical_building_05_porch', 'auxiliary_house_01_openings']) {
    assert.equal(laTenNha(t), true, t);
  }
  for (const t of ['', 'ct-90ee2596', 'ground', 'paving', 'fence', 'fence_1', 'internal_road', 'tree_template', 'tree_template_3', 'tree_tall', 'gate_01', 'light_pole', 'floodlights', 'pitch_surface', 'benches_and_paving',
    'Cây', 'Đường', 'Mặt_nước', 'Cột_đèn', 'Đèn_giao_thông', 'Tường_rào', 'san_bac', 'duong_doc_giua', 'bai_xe_bac', 'co_bac', 'power_transformer_T1_unit', 'pipe_bridges_mesh']) {
    assert.equal(laTenNha(t), false, t);
  }
});

test('phân loại từng mesh: nhà → true; mặt đất, đường, cây, rào, nước, xe, đèn, không tên → false', () => {
  assert.equal(nha('factory_building_01_walls', 'panel_wall'), true);
  assert.equal(nha('ct-233d198c', 'tuong_8a4a3a'), true);   // GLB theo ảnh, mesh một primitive mang tên nút
  assert.equal(nha('xuong_chinh_1', 'mai_acafa3'), true);
  assert.equal(nha('ct-0c319b87', 'cong-trinh-tho'), true); // hộp mức thô
  assert.equal(nha('ct-1', 'roof_tile'), true);
  // mặt đất do bộ dựng lô-ảnh: mat_<hex> (sân, cỏ, đường, bãi xe), nen_<hex>, khớp lô
  assert.equal(nha('san_bac', 'mat_a89a7a'), false);
  assert.equal(nha('ct-d258b62e', 'mat_b8a585'), false);
  assert.equal(nha('ground', 'nen_6f9a4f'), false);
  assert.equal(nha('ct-3', 'khop_lo_co'), false);
  assert.equal(nha('internal_road', 'concrete_road'), false);
  assert.equal(nha('paving', 'paving_brick'), false);
  assert.equal(nha('fence', 'fence_mesh'), false);
  assert.equal(nha('fence_1', 'concrete'), false);
  assert.equal(nha('tree_template', 'tree_trunk'), false);
  assert.equal(nha('tree_template_1', 'tree_leaf'), false);
  assert.equal(nha('Đường', 'duong'), false);
  assert.equal(nha('Mặt_nước', 'nuoc'), false);
  assert.equal(nha('Cây', 'cay'), false);
  assert.equal(nha('Cột_đèn', 'den'), false);
  assert.equal(nha('Tường_rào', 'rao'), false);
  assert.equal(nha('vehicle', 'vehicle_white'), false);
  assert.equal(nha('light_pole', 'steel'), false);
  assert.equal(nha('', ''), false);                          // không tên → không phải nhà
  assert.equal(nha('ct-9', 'soil'), false);                  // vật liệu lạ (đất, cỏ, nhựa đường…) → không phải nhà
  assert.equal(nha('ct-9', 'asphalt'), false);
  assert.equal(nha('ct-9', 'grass'), false);
});

test('cùng nhóm mesh (tên gốc bỏ _N): primitive phụ của nhà theo nhà (bể: tường + mặt nước)', () => {
  const kq = phanLoaiNha([M('bon_trang', 'tuong_b8b8b0'), M('bon_trang_1', 'nuoc_3d6b4f'), M('ao_ca', 'bo_9a9a8e'), M('ao_ca_1', 'nuoc_3f6b5a'),
    M('guard_house_01_body', 'wall_white'), M('guard_house_01_body_1', 'concrete'), M('fence', 'fence_mesh'), M('fence_1', 'concrete')]);
  assert.deepEqual(kq, [true, true, false, false, true, true, false, false]);
});

test('không đổi dữ liệu vào; mảng rỗng', () => {
  assert.deepEqual(phanLoaiNha([]), []);
  const a = [M('x', 'tuong_1')];
  phanLoaiNha(a);
  assert.deepEqual(a, [M('x', 'tuong_1')]);
});

test('laVatLieuCay: tán + thân cây dùng chung vật liệu `cay` và `tree_*` của mô hình công trình; không nhầm cây với đèn / nhà / nước', () => {
  for (const v of ['cay', 'tree_trunk', 'tree_leaf', 'tree_leaf_dark']) assert.equal(laVatLieuCay(v), true, v); // + cây của mô hình công trình thư viện
  for (const v of ['', null, undefined, 'den', 'nha', 'nuoc', 'tree', 'cay-xanh', 'Cây', 'fence_mesh', 'concrete', 'nen_6f9a4f', 'mat_b8a585', 'steel']) assert.equal(laVatLieuCay(v), false, String(v));
});
