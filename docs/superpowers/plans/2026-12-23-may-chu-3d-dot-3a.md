# Máy chủ 3D, đợt 3a (độ cao, lớp ngầm, mô hình) — Kế hoạch

> **Cho người thực hiện:** dùng superpowers:executing-plans, làm tuần tự. Viết test trước, chạy thấy hỏng, rồi mới viết mã.

**Mục tiêu:** theo mục 19 của `docs/superpowers/specs/2026-12-23-may-chu-3d-design.md`.

| Tệp | Việc |
|---|---|
| `server/kho/mat-dat.mjs` (mới) | Cao độ mặt đất của cảnh tại một điểm |
| `server/kho/ve-hinh.mjs`, `doi-tuong.mjs`, `lop.mjs` | Ba kiểu độ cao, hố ga, sửa cột thì vẽ lại; công tắc `ngam` |
| `server/quan-tri/doc-tep.mjs`, `nap-tep.mjs` | Giữ Z, gợi ý cột cao độ |
| `server/kho/dat-mo-hinh.mjs` (mới) | Phép đặt mô hình: thuần, trang web và máy chủ cùng dùng |
| `server/kho/doc-obj.mjs`, `server/quan-tri/doc-mo-hinh.mjs` (mới) | Đọc OBJ, MTL, GLB, glTF → một dạng chung |
| `server/kho/mo-hinh.mjs` (mới) | Dạng chung → ba mức GLB |
| `server/kho/lop-mo-hinh.mjs` (mới), `lop.mjs` | Chỗ đặt, cây tile của lớp mô hình; thêm, dời, nhân bản, thay, dọn |
| `server/quan-tri/nap-mo-hinh.mjs` (mới), `api.mjs`, `tho-viec.mjs` | Nạp mô hình, đặt chỗ, hỏi mặt đất |
| `src/lop/`, `src/xem/` | Bấm chọn theo tile, lớp thêm trong Mạng ngầm |
| `src/quan-tri/` (`dat-cho.js`, `ThemMoHinh.jsx`, `muc/ChoDat.jsx` mới) | Khối chọn độ cao, hộp thêm mô hình, đặt chỗ bằng bấm, kéo, gõ số |
| `tests/e2e/mo-hinh.mjs` (mới) | Cả vòng trên trình duyệt thật |

- [x] **1. Mặt đất và ba kiểu độ cao.** Test: đường, lô, chỗ trống; ống theo Z, theo hai cột, đáy / tim / đỉnh; hố ga; sửa cột cao độ thì hình đổi.
- [x] **2. Đọc tệp giữ Z.** Test: GeoJSON, Shapefile Z, WKT Z; gợi ý cột.
- [x] **3. Lớp ngầm trên trang công khai.**
- [x] **4. Đọc OBJ, glTF; dựng ba mức.** Test với tệp tự sinh: ảnh, mặt nhiều cạnh, chỉ số âm, trục, đơn vị, toạ độ VN-2000, tệp hỏng.
- [x] **5. Lớp mô hình trong kho.** Test: đặt, dời, xoay, nhân bản, xoá, quay lại, dọn; 3d-tiles-validator không lỗi; dời chỉ đổi mục lục.
- [x] **6. API và tiến trình xử lý.**
- [x] **7. Trang quản lý:** khối độ cao, hộp mô hình, đặt chỗ trên hình.
- [x] **8. Trang công khai:** hiện, bấm chọn mô hình.
- [x] **9. Kiểm trình duyệt cả vòng** (34 mục), chạy lại toàn bộ test (1.116 đạt, 4 bỏ qua vì cần dữ liệu đầy đủ), cập nhật Readme và spec.
