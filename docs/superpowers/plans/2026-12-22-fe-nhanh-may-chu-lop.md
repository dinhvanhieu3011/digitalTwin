# Đợt A: FE nhanh, mức nhìn xa, máy chủ lớp — Kế hoạch

> **Cho người thực hiện:** dùng superpowers:executing-plans, làm tuần tự từng việc. Viết test trước, chạy thấy hỏng, rồi mới viết mã.

**Mục tiêu:** phiên bản tile tự chứa và nhẹ (v54 dựng lại từ v53), FE đạt đích mục 1 của spec, có địa chỉ tra cứu từng lớp và một bộ dùng lớp gọn cho FE.

**Kiến trúc:** `server/tiles/toi-uu.mjs` nhận một bản ô thô (v53), gộp ô, thêm mức nhìn xa, tạo sản phẩm dẫn xuất và gói, lập danh mục và báo cáo, ghi ra
`nhap-<N>`. `phien-ban.mjs` công bố hoặc quay lại bằng cách đổi con trỏ. FE đọc mọi thứ từ thư mục phiên bản qua `src/lop/`.

**Công nghệ:** Node ≥ 22 (test bằng `node --test`), three 0.186, 3d-tiles-renderer 0.5.4, @gltf-transform 4.5.1. **Không thêm thư viện.** Máy chủ
`server/index.mjs` chỉ dùng built-in của Node, vì server 105 không có `node_modules`.

Spec: `docs/superpowers/specs/2026-12-22-quan-tri-du-lieu-design.md`. Mốc test trước khi sửa: 993 test, 1 hỏng sẵn (`readCanh: … thiếu du-an.json`), 4 bỏ qua.

## Sắp xếp tệp

| Tệp | Việc |
|---|---|
| `server/tiles/cong-thuc.mjs` (mới) | Công thức mặc định, đọc và kiểm `cong-thuc.json`, `lopKhop(ten, { lop, tru })` |
| `server/tiles/gop-o.mjs` (mới) | `gopLop(dir, { tranKB, canhToiDaM })`: gộp ô nhẹ tại chỗ, tự kiểm số tam giác và mã |
| `server/tiles/muc-xa.mjs` (mới) | `doanTheoLop(ban, …)`, `themMucXa(dir, doan, …)`: ô gốc `xa.glb` |
| `server/tiles/toan-canh.mjs` (sửa) | `lamDanXuat(ban, { danXuat, goi })`: sửa thẳng các lớp trong thư mục bản, ghi `goi/`, trả danh sách hỏng |
| `server/tiles/danh-muc-lop.mjs` (mới) | `lop.json` và `doi-tuong/<lớp>.geojson` |
| `server/tiles/bao-cao.mjs` (mới) | `bao-cao.json`: số đo theo lớp, theo ô, vượt ngân sách |
| `server/tiles/phien-ban.mjs` (mới) | `danhSach`, `congBo`, `quayLai`, `don`; dòng lệnh |
| `server/tiles/toi-uu.mjs` (mới) | Nối các bước trên; dòng lệnh |
| `server/lop-ogc.mjs` (mới) | OGC API – Features, chỉ built-in |
| `server/index.mjs` (sửa) | `/3d/<dự án>/v<N>/…` bất biến, `.br` nén sẵn, `/ogc/…`, xem trước bản nháp |
| `src/lop/` (mới) | `index.js`, `kho-lop.js`, `net-xa.js`; `goi.js` dời từ `src/xem/` |
| `src/scene/stage.js` (sửa) | `bienDichTruoc()` |
| `src/xem/main.js`, `ngam.js` (sửa) | Dùng `src/lop/`; danh mục tài sản tải sau |
| `build.mjs` (sửa) | Không còn đọc dữ liệu; thêm trang mẫu |
| `vi-du/lop.html`, `src/vi-du/lop.js` (mới) | Trang mẫu nhỏ nhất |

## Việc

- [x] **1. Công thức.** Test: mặc định hợp lệ; mẫu tên `ngam-*` và danh sách trừ; tệp hỏng báo rõ trường nào.
- [x] **2. Gộp ô.** Test trên lớp tổng hợp nhỏ: giữ tam giác, mã, thuộc tính; không vượt trần cạnh và dung lượng; bản đã gộp chạy lại không đổi. Test trên v53.
- [x] **3. Mức nhìn xa.** Test: đủ đoạn theo trạng thái đã làm / quy hoạch, toạ độ cảnh đúng, ô gốc REPLACE, sai số hình học ứng với `doiOM`, qua validator.
- [x] **4. Sản phẩm dẫn xuất không phụ thuộc số bản.** Test: v53 đặt tên khác vẫn đủ Cao độ, Ngập; một bước hỏng thì có tên trong danh sách hỏng.
- [x] **5. Danh mục và đối tượng.** Test: mọi tài sản xuất hiện đúng một lần; lô khép kín, đúng 293; toạ độ kinh vĩ khớp phép chiếu.
- [x] **6. Báo cáo, phiên bản, dây chuyền.** Test: công bố dừng giữa chừng; quay lại; dọn không xoá bản đang dùng, bản ghim, ô thô còn được dùng.
- [x] **7. Máy chủ.** Test: đường dẫn có số bản bất biến; `.br`; `..` bị chặn; xem trước nháp; OGC: danh mục, `bbox`, lọc cột, phân trang, tham số lạ → 400.
- [x] **8. Bộ dùng lớp + FE.** Test Node cho phần không cần trình duyệt; e2e cho phần còn lại.
- [x] **9. Trang mẫu.** E2E: bật lớp, thấy hình, tra được đối tượng.
- [x] **10. Đo và rà.** Chạy toàn bộ test và e2e trên v54, đo bằng `tests/e2e/do-tai.mjs`, so ảnh, cập nhật Readme và spec.
