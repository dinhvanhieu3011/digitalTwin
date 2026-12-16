# Dashboard xem được trên laptop, màn trình chiếu và máy tính bảng — Thiết kế

Ngày: 2026-12-16. Dự án: Digital Twin KCN Amata Sông Khoai. Liên quan: thiết kế tổng thể `2026-12-11-digital-twin-song-khoai-design.md`
(§7.8: đẹp hơn chính xác, máy demo MacBook M1 Pro phải mượt).

## 1. Mục đích

Chủ dự án: "chỉnh cho mọi màn hình đều xem được dashboard" — thiết bị: **laptop, màn trình chiếu, máy tính bảng** (2026-12-16).

Hiện tại dashboard là một khung cố định **2520 × 1080** thu phóng đều cho vừa cửa sổ, và **ẩn hẳn khi cửa sổ < 1600 px** (băng "Dashboard cần màn
hình rộng ≥ 1600 px"). Hệ quả: trên MacBook 14" (cửa sổ trình duyệt ~1512 px) — chính máy demo — dashboard bị ẩn; hạ ngưỡng thì chữ 12 px còn ~7 px.

## 2. Mục tiêu, không làm, phải tránh

- **Mục tiêu:** cả 3 màn đã có (Tổng quan, Đất đai & Quy hoạch, Tài sản & Bảo trì), thanh trên, nút chế độ nhìn, thẻ tài sản, khung BIM hiện và
  dùng được trên: màn siêu rộng 2520×1080, màn trình chiếu 1920×1080 / 1280×720, laptop 1366–1512 px, máy tính bảng ngang (~1180×820, 1024×768)
  và dọc (~820×1180, 768×1024), có cảm ứng. Chữ hiển thị không nhỏ hơn ~85 % cỡ thiết kế.
- **Không làm:** điện thoại (vẫn dùng khung dọc, không tối ưu); thêm màn mới; đổi nội dung / số liệu các panel.
- **Phải tránh:** đổi vẻ ngoài khung 2520×1080 đã duyệt; panel tràn ra ngoài khung hoặc chồng lên nhau; mất chức năng nào trên khung nhỏ (chỉ
  được gập / chuyển chỗ); tụt khung hình/giây cảnh 3D.

## 3. Cách làm (chủ dự án chọn: **nhiều khung thiết kế cố định**)

Đã cân nhắc:
1. **Nhiều khung thiết kế cố định, chọn theo màn hình** — giữ cách hiện tại (đặt toạ độ trong khung, thu phóng cả khung) nhưng có nhiều khung; mỗi
   màn có toạ độ riêng cho từng khung. Giữ đúng vẻ ngoài theo mẫu; dễ kiểm bằng ảnh; tốn công bố trí mỗi khung. **← đã chọn**
2. Bố cục co giãn (lưới CSS responsive) — vừa mọi cỡ nhưng viết lại bố cục mọi màn, khó giữ đúng mẫu.
3. Chỉ hạ ngưỡng + thu nhỏ có sàn + gập panel — nhanh nhưng chữ nhỏ, panel che cảnh trên máy tính bảng.

## 4. Các khung

| Mã | Khung (px thiết kế) | Kiểu bố trí | Ví dụ thiết bị (cửa sổ) |
|---|---|---|---|
| `k2520` | 2520 × 1080 | rộng — như hiện nay, **không đổi** | màn siêu rộng 21:9 |
| `k1920` | 1920 × 1080 | rộng | màn trình chiếu 1920×1080, màn 24" |
| `k1440` | 1440 × 900 | rộng (gọn) | MacBook 14" (~1512×860), laptop 1366×768 |
| `k1180` | 1180 × 820 | bảng ngang | iPad ngang, màn chiếu 1280×720 |
| `k820` | 820 × 1180 | bảng dọc | iPad dọc |

**Chọn khung** (hàm thuần `chonKhung(w, h)`): cửa sổ dọc (h > w) → `k820`; ngang → khung lớn nhất trong `k2520, k1920, k1440, k1180` có tỉ lệ
`s = min(w / W, h / H) ≥ 0,85`; không khung nào đạt → `k1180`. Đổi cỡ cửa sổ / xoay máy tính bảng → chọn lại. Bỏ ngưỡng 1600 px và băng `#hep`:
dashboard luôn hiện.

Kiểm vài cỡ: 2520×1080 → k2520 (1,0); 1920×1080 → k1920 (1,0); 1512×860 → k1440 (0,96); 1366×768 → k1440 (0,85); 1280×720 → k1180 (0,88);
1180×820 → k1180 (1,0); 1024×768 → k1180 (0,87); 820×1180 → k820 (1,0); 768×1024 → k820 (0,87).

## 5. Bố trí theo kiểu

**Rộng (`k2520`, `k1920`, `k1440`)** — cùng sắp xếp như hiện nay: thanh trên; thanh chỉ số trên cùng; cột trái (danh sách / lớp hiển thị / cây tài
sản); cột phải (cảnh báo / thông tin lô / thẻ tài sản); panel dưới giữa (dòng thời gian / danh sách lô / lịch bảo trì / trắc dọc); thẻ tài sản nổi
cạnh cột phải. Khung nhỏ hơn: cột trái ~300 px (k1440: 280), cột phải ~380 px (k1440: 340), panel dưới thấp hơn, thanh chỉ số bớt ô (ô thừa cuộn
ngang). Thanh trên: k1920 / k1440 các phân hệ **chưa làm** gom vào nút "Phân hệ khác ▾"; công cụ cảnh (Nền, Giờ, Toàn cảnh) giữ; đồng hồ ẩn ở k1440.

**Bảng ngang (`k1180`)** — cảnh 3D chiếm chỗ chính:
- Thanh trên gọn: thương hiệu rút gọn, nút "☰ Phân hệ" mở danh sách, nút ⚙ mở công cụ cảnh (Nền, Giờ, Toàn cảnh).
- Thanh chỉ số: 3–4 ô, vuốt ngang xem tiếp; nút chế độ nhìn giữ trên thanh.
- Cột trái → **ngăn kéo trái** (nút cạnh trái màn "Lớp & danh mục"), mặc định đóng; mở thì đè lên cảnh, chạm ngoài để đóng.
- Cột phải / thẻ tài sản / thông tin lô → **ngăn kéo phải**, tự mở khi chọn đối tượng hoặc lô, ✕ để đóng.
- Panel dưới → **dải dưới** gập (chỉ tiêu đề + 1 dòng), chạm để mở cao ~40 % màn.

**Bảng dọc (`k820`)** — cảnh 3D phần trên (~55 %), dưới là **tấm thẻ** có các tab: "Chỉ số", "Danh sách" (cột trái của màn), "Thông tin" (cột phải /
thẻ), "Dưới" (panel dưới của màn). Chọn đối tượng → tự chuyển tab "Thông tin". Thanh trên như bảng ngang.

**Khung BIM 360°:** phủ cả khung ở mọi kiểu; bảng dọc: trình xem phía trên, bảng thông số phía dưới (cuộn).

**Cảm ứng (k1180, k820):** vùng chạm ≥ 36 px thiết kế (tỉ lệ ~1 nên ≈ 36 px thật); cảnh 3D đã dùng pointer events (chạm = bấm chọn, kéo = xoay) —
giữ; không dùng rê chuột làm thông tin bắt buộc.

## 6. Ràng buộc

- Khung `k2520` giữ y như hiện nay (ảnh so sánh từng pixel trước / sau ≈ giống).
- Panel không tràn khung, không chồng nhau ở mọi khung (trừ ngăn kéo / tấm thẻ đè cảnh có chủ đích).
- Nhãn nổi trên cảnh tiếp tục tránh vùng panel (`doOChan` đo các phần tử thật — ngăn kéo đóng không chặn).
- Không thêm việc mỗi khung hình; đổi khung chỉ khi đổi cỡ cửa sổ.
- e2e hiện có (chạy 2520×1080 và 1680×860) phải vẫn qua; 1680×860 giờ rơi vào `k1440`.

## 7. Để người dựng quyết

Toạ độ / bề rộng cụ thể từng panel ở mỗi khung (giữ tinh thần mẫu `sample_html`); cách tổ chức mã bố trí (bảng toạ độ theo khung cho mỗi màn, hay hàm);
biểu tượng nút ngăn kéo / tấm thẻ; hiệu ứng mở đóng (ngắn, không làm giật cảnh).

## 8. Xong khi

Ở 5 cỡ cửa sổ 2520×1080, 1920×1080, 1512×860, 1180×820 (cảm ứng), 820×1180 (cảm ứng): cả 3 màn hiện đủ chức năng, không tràn / chồng, chữ đọc được;
chọn đối tượng mở thẻ, khung BIM mở được; e2e kiểm các cỡ đó (hình chữ nhật panel nằm trong khung, không chồng) và chụp ảnh 3 màn × 5 cỡ để chủ dự
án duyệt; e2e cũ vẫn qua.
