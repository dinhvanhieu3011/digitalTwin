# Làm đẹp nhà xưởng mẫu bằng Blender — thiết kế

Ngày: 2026-12-21 · Nhánh: `dot-3-cap-nuoc`

## Mục tiêu

Bốn mẫu `models/factory_template_{S,M,L,XL}.glb` có mái là một mảng trắng trơn, tường chỉ có một dải kính.
Nhìn từ trên cao (góc nhìn chính của web) thì mái chiếm gần hết khung hình, trông giả. Cần thêm chi tiết hình
khối cho khối xưởng chính `factory_building_01`, sau đó đưa mẫu mới vào 13 lô CN đang dùng xưởng mẫu.

Ngoài phạm vi: văn phòng, nhà bảo vệ, `utility_yard_01`, `covered_walkway_01`, trạm kỹ thuật, xưởng Tamagawa.
Cũng không đụng `fit-template` (lắp mẫu vào lô) và các mô hình BIM thiết bị.

## Cách làm

Dùng Blender 5.3 ở chế độ nền (`blender -b -P`). Blender **chỉ dựng phần chi tiết**. Mẫu gốc không đi qua
nhập/xuất của Blender, để giữ nguyên tên nút, `extras` và vật liệu mà `fit-template` cùng web dựa vào.

```
models/factory_template_X.glb ──(1) đo──► khung.json  (hình mái, tường, lỗ cửa của factory_building_01)
khung.json ──(2) Blender──► chi-tiet-X.glb  (chỉ phần chi tiết, toạ độ cùng hệ với factory_building_01)
mẫu gốc + chi-tiet-X.glb ──(3) ghép (gltf-transform)──► models/factory_template_X.glb (ghi đè, bản cũ còn trong git)
```

1. **Đo** (`scripts/blender/khung-xuong.mjs`, Node + gltf-transform). Từ các nút `factory_building_01_roof`,
   `_walls` và `_openings`, lấy ra:
   - hộp bao tường và cao độ diềm;
   - hướng nóc mái, cao độ nóc và độ dốc mái;
   - vị trí và kích thước các dải `skylight`;
   - các ô cửa `shutter` (mặt tường, tâm, rộng, cao);
   - ma trận thế giới của `factory_building_01`.

   Kết quả ghi ra JSON. Tính trong hệ toạ độ cục bộ của `factory_building_01` (glTF Y lên).
2. **Dựng** (`scripts/blender/dung-chi-tiet.py`). Đọc JSON, dựng bốn nhóm chi tiết bằng bmesh hoặc modifier
   (array, bevel) rồi áp modifier. Mỗi nhóm là một đối tượng, vật liệu đặt **đúng tên** ở bảng dưới. Xuất GLB
   không camera, không đèn, Y lên.
3. **Ghép** (`scripts/blender/ghep-chi-tiet.mjs`, gltf-transform). Đọc chi tiết, chép mesh vào tài liệu gốc làm
   nút con `factory_building_01_details_<nhóm>` dưới `factory_building_01`. Vật liệu trùng tên thì **dùng vật
   liệu có sẵn** của mẫu, không nhân đôi. Bỏ các phần mở rộng `KHR_materials_*` mà Blender tự thêm, gộp về một
   buffer, prune, rồi ghi đè mẫu. Giữ dạng không nén như mẫu hiện có.
   Ghép lại phải tất định và **không cộng dồn**: nếu đã có nút `_details_*` thì xoá trước khi gắn.

Lệnh gộp: `node scripts/blender/lam-dep-xuong.mjs [--mau S,M,L,XL] [--blender <đường dẫn exe>]`. Lệnh này chạy
cả ba bước cho từng mẫu. Đường dẫn Blender mặc định lấy từ `BLENDER` hoặc
`C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`.

## Hiện trạng các mẫu (đo 2026-12-21)

- **S, M, L:** mái hai dốc, nóc chạy dọc trục z tại x = 0 (`factory_building_01_roof`, vật liệu `roof_white`).
  Có 4 dải `skylight` dọc nóc, viền chân tường `panel_grey` cao 1,2 m, dải kính cao khoảng 1,2 m trên hai mặt dài
  (±x). Cửa cuốn trên mặt +x đã có mái che `panel_grey`; một cửa cuốn ở mặt −z chưa có. Cửa đi `door_dark` ở mặt +z.
- **XL:** mái bằng `roof_white` ở cao 22 m, tường chắn mái cao 23,2 m. Đã có dải máy móc trên mái
  (`factory_building_01_rooftop_mep`), mặt dựng kính và tháp kính `glass_blue` ở góc mặt +z.
- Mẫu GLB **không nén** (không meshopt), có 6 ảnh texture. `panel_grey` và `panel_wall` dùng normal map, nên chi
  tiết mới phải có toạ độ UV.

Không làm lại những phần đã có: viền chân tường, dải kính trên tường dài, mái che các cửa đã có. Trên XL không thêm
thiết bị mái.

## Chi tiết thêm

| Nhóm | Nội dung | Vật liệu |
|---|---|---|
| `solar` | **Mái dốc:** khối tấm pin nằm sát mặt mái (cách 0,15 m, dày 0,05 m). Hàng tấm rộng 2 m theo chiều dốc, cứ 4 hàng có một lối đi 1 m. Dãy dọc nóc dài tối đa 30 m, cách nhau 1 m. Chừa 5,5 m từ nóc, 1,5 m từ mép mái và 1 m quanh mỗi dải `skylight`. **Mái bằng (XL):** hàng tấm nghiêng 10°, sâu 2 m, bước hàng 3 m, đoạn dài tối đa 60 m. Chừa 2,5 m trong tường chắn và 2 m quanh dải máy móc. Mục tiêu phủ khoảng 50–60% diện tích mái. | `solar_panel` (mới) |
| `mai` (chỉ mái dốc) | Mái gió (cửa trời) dọc nóc, dài 60% chiều dài mái; hai hàng quả cầu thông gió cách nóc 4 m, mỗi 12 m; 4 cụm máy lạnh/quạt hút ở hai đầu dải nóc | `galvanized`, `cabinet_grey` |
| `tuong` | Cột thép lộ mỗi khoảng 7,5 m quanh chu vi (cao tới đỉnh tường, theo dốc ở đầu hồi). Mái dốc có máng xối dọc hai mép mái. Ống thoát nước đứng mỗi 15 m trên hai mặt dài (mái dốc) hoặc mỗi 20 m trên bốn mặt (mái bằng). Tránh các cửa, mái che và tháp kính. | `panel_grey`, `galvanized` |
| `cua` | Mái che đua 1,5 m cho cửa cuốn chưa có mái che; hai đệm cao su chắn xe và hai cột chắn thép ở mỗi cửa cuốn; một biển tên (khung tối, mặt trắng) trên mặt có cửa đi | `panel_grey`, `door_dark`, `galvanized`, `line_white` |

Vật liệu mới `solar_panel`: ảnh lưới tấm pin 64×128 (một ảnh là một tấm 1 × 2 m, nền xanh đen, khung xám),
metallic 0,3, roughness 0,25. Tên này không khớp các mẫu tên mà `opXuong` (`src/scene/nha-xuong.js`) bắt, nên
web vẽ bằng PBR thường. Mọi vật liệu khác đã có sẵn trong cả 4 mẫu, kể cả `glass_blue`. Các vật liệu này giữ
nguyên tên, nên web vẫn tô vân tôn, kính phản chiếu và đèn đêm như hiện tại.

Chi tiết không được đè lên lỗ cửa, đè dải lấy sáng, chồng lên nhau, hay lòi ra ngoài hộp bao của
`factory_building_01` quá 2 m. Mái che và bến hàng được phép lòi ra.

## Giới hạn hiệu năng (mỗi mẫu)

- Tam giác thêm: ≤ 8.000.
- Vật liệu thêm: đúng 1 (`solar_panel`).
- Dung lượng GLB tăng: ≤ 250 KB (mẫu hiện nặng 0,6–1,35 MB; bước dựng tile còn nén tiếp). Ước tính khoảng 5–6 nghìn đỉnh × 32 byte cho XL.
- Pin mặt trời dựng thành **một mesh duy nhất**, không mỗi tấm một nút.

Nếu vượt ngân sách thì giảm theo thứ tự: quả cầu thông gió, ống thoát đứng, độ chia tấm pin (gộp 2×1).

## Đưa vào cảnh (giai đoạn 2, làm ở máy có dữ liệu đầy đủ)

Máy dev hiện tại chỉ có bộ dữ liệu "chạy" (tile v53 và 12 GLB). Không có `data/du-an/` hay
`data/mo-hinh/thu-vien.json`, nên bước này tách thành kế hoạch riêng, làm sau ở máy có gói `--day-du`. Giai đoạn 1
dừng ở việc 4 mẫu trong `models/` đã được nâng cấp, kiểm chứng và commit.

1. Sao lưu `data/mo-hinh/thu-vien.json` và `data/du-an/songkhoai/cong-trinh.json` (`*.bak-2026-12-21.json`).
2. Nạp 4 mẫu mới vào thư viện. Mỗi mẫu lưu `data/mo-hinh/<sha256>.glb` với ảnh nhỏ, giữ tên thư viện
   `Xưởng mẫu X (…)` để `assetByName` vẫn tìm thấy.
3. Lắp lại các lô đang đặt xưởng mẫu bằng `fitTemplateGlb`, theo cơ chế sẵn có của `scripts/lap-lo/`. Nếu chưa
   có chế độ thay thế thì thêm cờ `--lam-lai` cho `lap-lo-trong.mjs` để xoá chỗ đặt xưởng mẫu cũ rồi đặt lại.
4. `npm run tiles:build -- --du-an songkhoai --giu 30` ra bản tile mới.

**Điều kiện trước khi làm bước 4:** web đang tự vẽ phụ kiện xưởng lúc hiển thị (`src/scene/phu-kien-xuong.js` → `lapPhuKienXuong`, gọi ở `src/xem/main.js`): mái gió dọc nóc, mái che và cột chắn ở mỗi `shutter`, diềm và ống thoát. Nó chỉ bỏ qua nhóm đã có mesh `roof_accessory`. Mẫu mới cũng có những chi tiết này, nên phải cho `lapPhuKienXuong` bỏ qua nhóm có vật liệu `solar_panel` (đã làm đẹp bằng Blender), hoặc bỏ hẳn phụ kiện vẽ lúc hiển thị. Nếu không, mỗi xưởng sẽ có hai lớp mái gió, mái che, cột chắn và ống thoát chồng lên nhau.

## Kiểm tra

Giai đoạn 1:

- `node --test` cho `khung-xuong` (đo đúng hộp bao, nóc, cửa trên mẫu M và XL; mái lạ thì ném lỗi) và
  `ghep-chi-tiet` (giữ nguyên tên nút gốc và `extras` gốc, vật liệu chỉ thêm `solar_panel`; ghép hai lần cho kết
  quả như một lần).
- Test tích hợp gọi Blender thật (bỏ qua nếu máy không có Blender): mẫu M và XL đạt ngân sách và độ phủ pin; sau
  khi lắp vào lô giả bằng `fitTemplateGlb` vẫn còn đủ nút chi tiết.
- Script tự kiểm ngân sách tam giác, vật liệu và dung lượng; vượt thì báo lỗi và không ghi.
- Ảnh trước và sau bằng Blender (`scripts/blender/xem-truoc.py`) cho 4 mẫu, lưu ở `tests/out/blender/` (không vào
  git).
- `npm test` qua hết.

Giai đoạn 2:

- Chụp cảnh web bằng `scripts/lap-lo/chup.mjs`. Bấm chọn một lô CN vẫn mở đúng thẻ lô.
- `3d-tiles-validator` không lỗi trong bước dựng tile.

## Rủi ro

- Mái mẫu có thể không phải hai mái đơn giản. Bước đo phát hiện hình khác (răng cưa, nhiều nhịp) thì dừng và báo,
  không đoán.
- Phải gắn chi tiết vào đúng nút con của `factory_building_01`, nếu không phần lọc khối thừa của `fit-template`
  có thể cắt nhầm. Cần kiểm trên ít nhất một lô thật.
