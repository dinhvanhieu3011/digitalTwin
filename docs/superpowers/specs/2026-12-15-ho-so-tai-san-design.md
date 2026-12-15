# Hồ sơ tài sản hạ tầng + trình xem BIM — Thiết kế

Ngày: 2026-12-15. Dự án: Digital Twin KCN Amata Sông Khoai. Thiết kế tổng thể: `2026-12-11-digital-twin-song-khoai-design.md`
(mục 7.4 màn 11, 7.5 số liệu, 7.8 đẹp hơn chính xác + máy demo MacBook M1 Pro phải mượt). Thay thứ tự đợt ở mục 9: làm phần này
TRƯỚC bốn màn 04–07 (đợt 3 gốc), vì các màn đó dùng chung hồ sơ tài sản.

## 1. Mục đích (chủ dự án)

"Khoe được mình quản lý hạ tầng": bấm vào **bất kỳ đối tượng hạ tầng nào** (cột đèn, van, hố ga, cửa xả, RMU, TBA, tủ điện, trụ
cứu hoả, cây, kênh, hồ, trạm…) xem được **hồ sơ của nó**: lắp khi nào, thời hạn bảo trì, thay bóng…; chi tiết hơn là **chất liệu,
thông số** từng cái; **mô hình BIM chi tiết** dựa vào IFC; mặt nước rộng bao nhiêu. Các loại hạ tầng cần khoe ra và xem được
thông số. **Thêm / sửa / xoá: làm sau** (đợt này chỉ xem).

## 2. Chủ dự án đã chốt

1. Mô hình BIM mở trong **khung riêng xoay 360°** (không phóng trên cảnh 3D), bảng thông số bên cạnh. (2026-12-15, "b)")
2. **Cách A:** mỗi **loại** thiết bị một GLB chi tiết trích từ IFC thật (đối tượng đại diện của loại); mọi đối tượng cùng loại mở
   cùng GLB, thông số / vị trí / hồ sơ là của riêng đối tượng. Kênh, hồ, các trạm / công trình lớn: GLB riêng từng cái.
   (2026-12-15, "A.")

## 3. Đề xuất của người viết (chủ dự án duyệt khi duyệt tài liệu này)

- **Hai tầng thông tin, ghi nhãn rõ:**
  - *Thật — từ IFC:* bộ môn, loại, tên loại, mã IFC (GlobalId), lớp IFC, kích thước (hộp bao), đường kính, chất liệu (IfcMaterial),
    hãng sản xuất + năm sản xuất (Pset_ManufacturerTypeInformation — van có), các Pset khác có giá trị thật (bỏ ô "Please record at
    commissioning"), vị trí (toạ độ cục bộ + lon/lat), cao độ đáy / mặt đất / chiều sâu (hố ga, cửa xả, ống), chiều dài (ống, cáp),
    trạng thái thi công (đã làm / đang làm / chưa làm). Mặt nước: diện tích, chu vi, kích thước bao, cao độ mặt nước (từ hình IFC).
  - *Minh hoạ — sinh có quy tắc, hạt giống cố định, nhãn "minh hoạ":* ngày lắp (theo trạng thái thi công: đã làm 2024–2025, đang làm
    2026, chưa làm → "chưa lắp"), đơn vị lắp đặt, chu kỳ bảo trì theo loại (bảng ở §6), lần bảo trì gần nhất, hạn kế tiếp, tình trạng
    (tốt / cần kiểm tra / quá hạn), 3–5 dòng lịch sử (lắp đặt, kiểm tra định kỳ, thay bóng / thay gioăng / nạo vét…). Riêng đèn: công
    suất bóng (LED 150 W / 250 W theo loại cột), giờ chạy, lần thay bóng. Chạy lại ra đúng kết quả cũ.
- **Mọi đối tượng bấm chọn được** trên cảnh 3D: hiện đã chọn được đối tượng hạ tầng ngầm + thiết bị nổi; **cột đèn và cây** (lớp
  `cay-den`) và **kênh / hồ** chưa chọn được — bổ sung.
- **Thẻ đối tượng** (thay `DoiTuongInfo` hiện có, giữ chỗ trong Dashboard): tiêu đề loại + mã, nhóm "Thông số (IFC)", "Vị trí &
  cao độ", "Lắp đặt & bảo trì (minh hoạ)", nút **"Xem mô hình BIM"** mở khung 360°.
- **Khung BIM 360°** (overlay toàn màn hình mờ nền, đóng bằng ✕ / Esc): trái là trình xem three.js riêng (OrbitControls, ánh sáng
  studio, nền trung tính, lưới sàn, thước kích thước hộp bao), phải là bảng thông số đầy đủ (cùng nội dung thẻ, mở rộng: mọi Pset,
  chất liệu từng phần). Nút đặt lại góc nhìn, bật/tắt khung dây, cắt lớp ngang (xem trong hố ga / cửa xả), tự xoay.
  Danh sách bộ phận (cây nút của GLB: thân cột, cần, chụp đèn…) bấm để làm nổi phần đó.
- **Màn 11 "Tài sản & Bảo trì"** (mẫu `sample_html/11-TaiSan.html`): cây danh mục *Bộ môn → Loại → Đối tượng* với số lượng đếm
  thật từ IFC; KPI (tổng tài sản, % đã lắp, số sắp đến hạn bảo trì 30 ngày, số quá hạn); danh sách "Sắp đến hạn bảo trì" và "Mới
  lắp"; lọc theo bộ môn / trạng thái. Bấm một dòng → bay tới đối tượng, chọn nó, mở thẻ.
- **Không làm trong phần này:** thêm / sửa / xoá; bốn màn 04–07 (để sau); lệnh bảo trì thật; đồng bộ CMMS.

## 4. Cách làm (đã chốt A) — luồng dữ liệu

```
IFC gốc ─┬─ scripts/ifc (mở rộng): Pset + chất liệu + thông số thật vào ifc/ha-tang/<bộ môn>.json (doiTuong[].thongSo)
         └─ scripts/ifc/xuat-bim.py (mới): mỗi loại → 1 GLB chi tiết (hình IFC thật, màu/chất liệu IFC, gốc tại tâm đáy,
             trục y lên, mét) → data/du-an/<id>/bim/<khoá loại>.glb + bim/danh-muc.json
script Node (mới, hạt giống cố định): hồ sơ minh hoạ → data/du-an/<id>/ho-so-tai-san.json (theo mã IFC)
bộ dựng tile: chép bim/ + ho-so-tai-san.json + danh mục tài sản rút gọn vào <bản>/ (như mang/*.json)
trang xem: chọn đối tượng → mã IFC → thẻ (thật + minh hoạ) → "Xem mô hình BIM" → nạp <bản>/bim/<khoá loại>.glb (lười, có bộ đệm)
```

- **Khoá loại** = bộ môn + `tenLoai` chuẩn hoá (vd. `chieu-sang/Cot2Den`, `cap-nuoc/Van cổng D250`). Hố ga thoát thải có 452 "loại"
  vì Revit đặt tên theo từng phần tử (`HG 1000x1000, D300- LOẠI 2:PH_TNM_1831947`) → chuẩn hoá bỏ hậu tố `:PH_…` / số phần tử, gom về
  loại thật (kỳ vọng ≤ 60 loại toàn dự án, trừ ống / cáp / cây).
- **Ống, cáp:** không cần GLB theo loại (hình là ống trụ đơn giản) — khung BIM dựng ống trụ theo DN + chiều dài đại diện ngay trong
  trình duyệt. **Cây:** dùng mẫu cây sẵn có của cảnh.
- **Kênh / hồ:** GLB riêng từng cái từ `04_HoDieuHoa_Kenh.ifc` (44 phần tử); diện tích / chu vi tính bằng shapely từ hình IFC.
- **Trạm / công trình lớn** (trạm XLNT, TBA 110 kV…): dùng GLB công trình sẵn có trong thư viện (đã là mô hình chi tiết theo lô).

## 5. Ràng buộc

- Máy demo MacBook M1 Pro, không mạng: mọi GLB BIM và hồ sơ nằm trong bản dựng; mở khung BIM < 1 s sau lần đầu; GLB mỗi loại
  ≤ 2 MB (nén meshopt như tile), tổng thư mục `bim/` ≤ 60 MB. Khung BIM tạm dừng vòng vẽ cảnh 3D khi mở (không tranh GPU).
- Không đổi dữ liệu IFC gốc; `data/` không vào git; dựng tile `--giu 30`.
- Số minh hoạ ghi nhãn "minh hoạ" ở mọi chỗ hiện; nguồn thật ghi "IFC" + tên tệp.
- Bản dựng cũ không có `bim/` / `ho-so-tai-san.json`: thẻ hiện như hiện nay, nút "Xem mô hình BIM" mờ.

## 6. Chu kỳ bảo trì minh hoạ (người viết quyết, chủ dự án sửa được trong tệp cấu hình)

| Loại | Việc | Chu kỳ |
|---|---|---|
| Đèn chiếu sáng | kiểm tra / vệ sinh chụp; thay bóng LED | 6 tháng; 5 năm |
| Tủ điện, TBA, RMU | kiểm tra định kỳ, đo cách điện | 6 tháng; 1 năm |
| Van, trụ cứu hoả | vận hành thử, thay gioăng | 6 tháng; 3 năm |
| Hố ga, cửa xả | nạo vét | trước mùa mưa (tháng 4) mỗi năm |
| Trạm bơm | bảo dưỡng bơm | 3 tháng |
| Cây xanh | cắt tỉa | 6 tháng |
| Kênh, hồ | nạo vét, vớt rác | 1 năm; 1 tháng |

## 6b. Quyết định sau vòng đọc của người dựng (người viết quyết, chủ dự án sửa được)

1. **Kênh / hồ:** `04_HoDieuHoa_Kenh.ifc` đã đo trùng khớp cảnh (≥ 90 % diện tích kênh IFC nằm trên lô K-* quy hoạch, sau sửa hệ
   toạ độ ellipsoid — dùng cùng `ifc_geo.make_local`, không cần độ dời riêng). Xuất 44 phần tử vào tệp bộ môn mới `mat-nuoc`
   (`ma`, `vt` = tâm, `vanh` 2D, `dienTich`, `chuVi`, `caoDo`, kích thước bao). Bấm lên mặt nước trên cảnh → tìm phần tử IFC chứa
   điểm bấm (2D) → hồ sơ của phần tử đó. Số diện tích / chu vi là **của hình IFC** (ghi nguồn IFC). Không vẽ thêm hình nước.
2. **Danh mục tài sản:** tài sản *điểm* = thiết bị có `vt` (đèn, tủ điện, TBA, RMU, cột, van, trụ cứu hoả, trạm bơm, hộp tưới, hố ga,
   cửa xả, cây; kênh / hồ); tài sản *tuyến* = ống, cáp, ống luồn (đếm theo km, có hồ sơ theo đoạn). **Không** vào danh mục: phụ kiện
   `co` (cút / tê), bụi cây. KPI "tổng tài sản" chỉ đếm tài sản điểm; cây đếm riêng một dòng (không đưa vào danh sách bảo trì từng
   cây — chỉ "lượt cắt tỉa tháng này" gộp). `chua-lam` vẫn trong danh mục (trạng thái "chưa lắp"); "% đã lắp" = đã làm / tổng.
   Loại không có trong §6 (ống, cáp, cống, hố ga thông tin, cột trung thế, hộp tưới): chu kỳ mặc định "kiểm tra 1 năm".
3. **"Hôm nay" của số minh hoạ:** cố định = **ngày dựng bản tile** (ghi trong tệp hồ sơ), mọi KPI hiện "tính đến <ngày>". Ổn định
   cho buổi demo; dựng lại thì số trượt theo ngày dựng.
4. **TBA / trạm:** đối tượng IFC nhỏ (`tba` khách hàng, `tram-bom`, `rmu`, `tu-dien`) → Cách A (GLB loại từ IFC). Công trình lớn trên
   lô (TBA 110 kV, trạm XLNT, trạm cấp nước, hồ điều hoà…) → chọn bằng cách bấm công trình như hiện nay, hồ sơ theo **mã lô**, khung
   BIM mở **GLB công trình sẵn có** trong thư viện. Khoá hồ sơ: `ifc:<GlobalId>` hoặc `lo:<mã lô>`.
5. **Kích thước trong khung BIM:** GLB đại diện được co giãn theo hộp bao `kt` của chính đối tượng được bấm (không đều theo trục
   khi cần, ví dụ chiều cao cột đèn); thước hiện `kt` của đối tượng — hai số luôn khớp.
6. **Chọn cột đèn / cây:** không đổi định dạng tile. Tia chọn trúng lớp `cay-den` → tìm đối tượng IFC (đèn / cây) gần điểm trúng nhất
   trong bán kính 3 m qua chỉ mục lưới phía trình duyệt (từ danh mục tài sản rút gọn). **Cây ước tính** (không phải IFC) không chọn
   được.
7. **Dung lượng gửi xuống trình duyệt:** danh mục rút gọn (mã, bộ môn, loại, vt, trạng thái) một tệp; thông số đầy đủ (Pset, chất
   liệu) tách **theo bộ môn**, nạp khi mở thẻ của bộ môn đó lần đầu. Giới hạn: tổng thêm vào bản dựng ≤ 60 MB (gồm `bim/`).

## 7. Để người dựng quyết

Bố cục chi tiết khung BIM và màn 11 theo mẫu; thuật toán chọn "đối tượng đại diện" của loại (đề xuất: phần tử có hình đầy đủ nhất,
nhiều tam giác nhất trong giới hạn); cách gom tên loại; tên tệp / thư mục cụ thể.

## 8. Xong khi

Bấm một cột đèn, van, hố ga, RMU, TBA, trụ cứu hoả, cây, kênh trên cảnh → thẻ hiện thông số IFC thật + hồ sơ minh hoạ; "Xem mô hình
BIM" mở khung 360° đúng loại; màn 11 có cây danh mục đếm thật và danh sách bảo trì bấm bay tới được; e2e kiểm các bước đó; chủ dự án
duyệt ảnh chụp khung BIM của 6 loại tiêu biểu.
