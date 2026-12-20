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

1. **Đo** (`scripts/blender/do-khung.mjs`, Node + gltf-transform). Từ các nút `factory_building_01_roof`,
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
   liệu có sẵn** của mẫu, không nhân đôi. Sau đó dedup, prune, nén meshopt như các mẫu hiện có, rồi ghi đè mẫu.
   Ghép lại phải tất định và **không cộng dồn**: nếu đã có nút `_details_*` thì xoá trước khi gắn.

Lệnh gộp: `node scripts/blender/lam-dep-xuong.mjs [--mau S,M,L,XL] [--blender <đường dẫn exe>]`. Lệnh này chạy
cả ba bước cho từng mẫu. Đường dẫn Blender mặc định lấy từ `BLENDER` hoặc
`C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`.

## Chi tiết thêm

| Nhóm | Nội dung | Vật liệu |
|---|---|---|
| `solar` | Dãy tấm pin song song nóc trên cả hai mái. Chừa 1,2 m dọc nóc, 1,5 m dọc diềm, 1 m quanh dải `skylight` và lối đi 1 m mỗi 4 hàng. Phủ khoảng 50–60% diện tích mái. Tấm dày 0,05 m, cách mặt mái 0,15 m. | `solar_panel` (mới) |
| `mai` | Mái gió (cửa trời) chạy dọc nóc khoảng 60% chiều dài; hàng quả cầu thông gió mỗi 12 m; 2–4 cụm quạt hút hoặc máy lạnh dạng hộp gần diềm | `galvanized`, `cabinet_grey` |
| `tuong` | Cột thép lộ mỗi khoảng 7,5 m quanh chu vi; diềm mái; máng xối dọc hai diềm; ống thoát đứng mỗi 15 m; viền chân tường bê tông cao 0,6 m | `panel_grey`, `galvanized`, `concrete` |
| `cua` | Mái che đua 1,5 m trên mỗi cửa `shutter`; sàn bến bốc dỡ cao 1,2 m trước cửa trên mặt có nhiều cửa nhất; dải cửa sổ thông gió theo nhịp cột trên hai mặt dài; một biển tên trên mặt tiền | `shutter`, `door_dark`, `glass`, `concrete`, `panel_grey` |

Vật liệu mới `solar_panel`: baseColor khoảng (0,04; 0,07; 0,14), metallic 0,3, roughness 0,25. Tên này không
khớp các mẫu tên mà `opXuong` (`src/scene/nha-xuong.js`) bắt, nên web vẽ bằng PBR thường. Các vật liệu cũ giữ
nguyên tên, nên được tô vân tôn, kính phản chiếu và đèn đêm như hiện tại.

Chi tiết không được đè lên lỗ cửa, đè dải lấy sáng, chồng lên nhau, hay lòi ra ngoài hộp bao của
`factory_building_01` quá 2 m. Mái che và bến hàng được phép lòi ra.

## Giới hạn hiệu năng (mỗi mẫu)

- Tam giác thêm: ≤ 8.000.
- Vật liệu thêm: đúng 1 (`solar_panel`).
- Dung lượng GLB tăng: ≤ 150 KB.
- Pin mặt trời dựng thành **một mesh duy nhất**, không mỗi tấm một nút.

Nếu vượt ngân sách thì giảm theo thứ tự: quả cầu thông gió, ống thoát đứng, độ chia tấm pin (gộp 2×1).

## Đưa vào cảnh

1. Sao lưu `data/mo-hinh/thu-vien.json` và `data/du-an/songkhoai/cong-trinh.json` (`*.bak-2026-12-21.json`).
2. Nạp 4 mẫu mới vào thư viện. Mỗi mẫu lưu `data/mo-hinh/<sha256>.glb` với ảnh nhỏ, giữ tên thư viện
   `Xưởng mẫu X (…)` để `assetByName` vẫn tìm thấy.
3. Lắp lại các lô đang đặt xưởng mẫu bằng `fitTemplateGlb`, theo cơ chế sẵn có của `scripts/lap-lo/`. Nếu chưa
   có chế độ thay thế thì thêm cờ `--lam-lai` cho `lap-lo-trong.mjs` để xoá chỗ đặt xưởng mẫu cũ rồi đặt lại.
4. `npm run tiles:build -- --du-an songkhoai --giu 30` ra bản tile mới.

## Kiểm tra

- `node --test` cho `do-khung` (đo đúng hộp bao, nóc, số cửa trên mẫu M) và `ghep-chi-tiet` (giữ nguyên tên nút
  gốc, `extras` gốc và số vật liệu +1; ghép hai lần cho kết quả như một lần).
- Script tự kiểm ngân sách tam giác, vật liệu và dung lượng; vượt thì báo lỗi.
- Ảnh trước và sau bằng Blender (`scripts/blender/xem-truoc.py`) cho 4 mẫu, lưu ngoài repo.
- Chụp cảnh web bằng `scripts/lap-lo/chup.mjs`. Bấm chọn một lô CN vẫn mở đúng thẻ lô.
- `npm test` qua hết. `3d-tiles-validator` không lỗi trong bước dựng tile.

## Rủi ro

- Mái mẫu có thể không phải hai mái đơn giản. Bước đo phát hiện hình khác (răng cưa, nhiều nhịp) thì dừng và báo,
  không đoán.
- Phải gắn chi tiết vào đúng nút con của `factory_building_01`, nếu không phần lọc khối thừa của `fit-template`
  có thể cắt nhầm. Cần kiểm trên ít nhất một lô thật.
