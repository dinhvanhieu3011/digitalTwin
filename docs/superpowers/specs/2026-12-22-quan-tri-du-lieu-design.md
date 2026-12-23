# Trang quản trị dữ liệu và tối ưu tải FE — Thiết kế

Ngày: 2026-12-22. Dự án: Digital Twin KCN Amata Sông Khoai. Thiết kế tổng thể: `2026-12-11-digital-twin-song-khoai-design.md`.
Trạng thái: chủ dự án đồng ý làm ngay đợt A, thêm mức nhìn xa, máy chủ lớp và cách FE dùng lớp đơn giản (2026-12-22). Đợt B–D được thay bằng `2026-12-23-may-chu-3d-design.md`.

Tài liệu này thay đổi mục 3 "Không làm" của thiết kế tổng thể: dự án có thêm đăng nhập và máy chủ ghi dữ liệu, nhưng **chỉ trong
trang quản trị**. Trang công khai vẫn chỉ đọc, không đăng nhập.

Các mục đánh dấu *(người viết quyết)* là lựa chọn của người viết, chủ dự án chưa nói tới; sửa được.

## 1. Mục tiêu

Chủ dự án đã chốt (2026-12-21 và 22):

1. Một trang quản trị **riêng**, kiểu GeoServer: xem dữ liệu đang có và quản lý việc đưa dữ liệu lên bản đồ.
2. Đích cuối là **FE tải nhanh**.
3. Trang quản trị chạy trên **server 105**.
4. Có **máy chủ lớp** như các bên lớn, và FE dùng lớp **thật đơn giản** (mục 7.2, 7.3).

Đích đo được:

| Kịch bản | Hiện tại | Bản thử (mục 2.2) | Đích |
|---|---|---|---|
| Mở trang lần đầu: nhà xưởng hiện | 1,9 s | 2,2 s | ≤ 2,2 s |
| Mở trang lần đầu: cảnh hết khựng | 4,0 s | 2,4 s | ≤ 2,5 s |
| Mở lại trang | 0,96 s | 0,92 s | ≤ 1,0 s |
| Bật chế độ Ngầm lần đầu | 6,8 s | 1,2 s | ≤ 1,5 s |
| Bật chế độ Ngầm khi mở lại | 4,5 s | 0,65 s | ≤ 0,8 s |
| Máy yếu: bật Ngầm lần đầu / mở lại | 18,3 / 16,6 s | 5,0 / 4,1 s | ≤ 6 / 5 s |

"Hết khựng" là lúc kết thúc tác vụ cuối cùng làm trang đứng từ 100 ms trở lên. Điều kiện đo ở mục 2.3.

## 2. Số đo hiện trạng (2026-12-22, tile v53)

### 2.1. FE chậm ở đâu

1. **Biên dịch shader làm đứng trang ở lần mở đầu.** three.js chờ card đồ hoạ biên dịch xong ngay lúc vẽ lần đầu: 0,88 s trong 1,83 s
   trước khi nhà hiện. Sau đó thêm khoảng 11 shader nữa, gây một lần đứng hình 0,9 s. Từ lần mở thứ hai, trình duyệt dùng lại
   shader đã biên dịch nên hết khựng.
2. **Quá nhiều ô nhỏ ở chế độ Ngầm.** `planLayer` (`server/tiles/layer-tiles.mjs`) gọi `partition` với `maxLeafBytes: 0`, nên mọi lớp
   bị chia tới ô 350 m dù nhẹ hay nặng. 14 lớp `ngam-*`, `qh-*` thành **556 tệp**, trung bình 22 KB. Bật Ngầm sinh 570 yêu cầu; mở lại
   vẫn hỏi máy chủ 570 lần (556 phản hồi 304) vì URL không chứa số bản. Kể cả khi mạng không có độ trễ vẫn mất hơn 4 s, vì mỗi
   lúc chỉ giải mã khoảng 10 ô, lượt sau phải chờ khung hình kế tiếp.
3. **Danh mục tài sản** 3,9 MB (344 KB khi nén) tải ngay khi mở trang, dù chỉ cần khi bấm vào một
   tài sản hoặc mở màn Tài sản.
4. **Mỗi khung hình nặng.** Toàn cảnh vẽ 899 lệnh, tốn 11 ms JS trên máy đo. Máy yếu gấp 4 lần thì mỗi khung vượt 100 ms, kể cả sau
   khi đã tải xong. Đây là vấn đề khung hình, không phải vấn đề tải (mục 14, đợt D).

Màn đầu không bị nghẽn ở tile: gói "cảnh nhanh" đã gom sẵn ô, mở lại chỉ còn 8 yêu cầu phải hỏi máy chủ.

### 2.2. Bản thử

Dựng trong một bản sao tách riêng, không sửa mã dự án. Ba thay đổi: gộp ô nhẹ, gom ô vào gói, biên dịch shader trước khi vẽ.

| Bật chế độ Ngầm | Lần đầu | Mở lại | Đứng hình lâu nhất | Yêu cầu | Lệnh vẽ |
|---|---|---|---|---|---|
| Hiện tại | 6,8 s | 4,5 s | 1,7 s | 570 | 1.597 |
| Gộp ô + gói | 2,6 s | 0,62 s | 1,8 s | 28 | 850 |
| Gộp ô + gói + shader trước | **1,2 s** | **0,65 s** | **0,14 s** | 28 | 850 |

Các cách khác đã thử và kém hơn: chỉ gom gói mà không gộp ô (7,5 → 5,8 s); chỉ bật HTTP/2 (7,7 → 5,2 s); chỉ tăng số ô giải mã cùng
lúc lên 100 (không nhanh hơn khi mạng có độ trễ).

Gộp ô có đúng không:

- Tổng 570.474 tam giác và 13.929 mã đối tượng **khớp hoàn toàn**; dung lượng 14 lớp giảm từ 12,1 MB xuống khoảng 6,3 MB.
- Ảnh cận cảnh ba chỗ lệch dưới 0,2 % điểm ảnh. Bấm thử 1.323 điểm, lệch 5 điểm, đều ở sát mép ống.
- Vị trí lệch tối đa **1,1 cm** khi cạnh ô ≤ 1.400 m (2,2 cm khi ≤ 2.800 m), do toạ độ lưu 16 bit trên ô rộng hơn. Đo trên
  4.859 đối tượng của 4 lớp.
- **Cái giá:** một lần bấm chọn chậm từ 1,6 ms lên 22 ms (lâu nhất 42 ms), vì mỗi ô có nhiều tam giác hơn.

Ba phép kiểm khớp số lượng, ảnh và bấm chọn làm trên biến thể 79 ô. Cấu hình chốt (cạnh ≤ 1.400 m) có 109 ô, đã đo thời gian và sai
lệch vị trí; đợt A phải chạy lại đủ các phép kiểm trên cấu hình này.

### 2.3. Điều kiện và giới hạn của số đo

- Chromium không giao diện, 1920 × 1080, i5-10400F + RTX 3050. Trung vị 3 lượt (Ngầm) hoặc 5 lượt (màn đầu), hồ sơ trình duyệt mới.
- Bảng so sánh chạy với máy chủ tại chỗ, giả lập trễ 30 ms và 50 Mbps. "Máy yếu" là giả lập CPU chậm 4 lần, **vẫn dùng card RTX 3050**.
- Trên `bansaoso.c2tech.vn` từ cùng máy: nhà hiện 1,85 s và 0,97 s; bật Ngầm 4,4 s và 2,8 s.
- Chưa đo trên laptop dùng card tích hợp và điện thoại. Theo nhật ký 17–22/12, khoảng 1/8 lượt mở trang đến từ điện thoại.
- Script đo và số thô: `tests/out/thu-nghiem-2026-12-22/` (không nằm trong git).

### 2.4. Kết quả đợt A (tile v54, máy dev, 2026-12-22)

Cùng điều kiện đo như bảng ở mục 1 (`node tests/e2e/do-tai.mjs`, trung vị 5 lượt; máy yếu 3 lượt):

| Kịch bản | Trước | Đích | Đạt được |
|---|---|---|---|
| Mở trang lần đầu: nhà xưởng hiện / hết khựng | 1,9 / 4,0 s | 2,2 / 2,5 s | **1,4 / 1,5 s** |
| Mở lại trang | 0,96 s | 1,0 s | **0,72 s** |
| Bật Ngầm lần đầu / mở lại | 6,8 / 4,5 s | 1,5 / 0,8 s | **0,54 / 0,26 s** |
| Máy yếu: bật Ngầm lần đầu / mở lại | 18,3 / 16,6 s | 6 / 5 s | **1,7 / 1,8 s** |

Bật Ngầm ở toàn cảnh còn 1 yêu cầu, 55 KB (trước: 570 yêu cầu, 6 MB). Khác bản thử ở ba điểm:

1. **Không giữ khung cũ khi ô nạp**, mà ẩn riêng mesh chưa có shader rồi hiện khi xong; chỉ giữ khung cũ khi đổi chế độ nhìn. Giữ cả cảnh làm trang chờ cả
   những ô không liên quan.
2. **Đọc danh sách uniform ngay khi shader vừa xong**. Để tới lần vẽ đầu mới đọc thì trang phải chờ card đồ hoạ làm hết hàng đợi, đứng 0,2–0,4 s.
3. **Không vẽ khi ảnh chờ còn che kín**, và biểu đồ dựng sau khi cảnh hiện, mỗi biểu đồ một nhịp.

Hình ở năm góc nhìn trùng bản cũ (lệch rõ dưới 0,05 % điểm ảnh, đều ở mặt nước đang gợn). Đo khi máy đang bận thì số tuyệt đối tăng gần gấp đôi ở cả hai bản, tỉ
lệ hơn kém giữ nguyên; muốn so thì phải đo xen kẽ hai bản.

## 3. Ý chính: phiên bản tự chứa

Nút "Công bố" chỉ an toàn khi mỗi phiên bản chứa **đủ mọi thứ** FE cần. Hiện chưa được như vậy:

| Chỗ gắn cứng | Hậu quả khi công bố v54 |
|---|---|
| Gói cảnh nhanh do `build.mjs` sinh và ghi số bản vào JS | Phải build và deploy lại FE, nếu không trang rơi về đường tải chậm |
| `rev === 53` trong `toan-canh.mjs` (hai chỗ) | **Mất bản đồ Cao độ và Ngập 3D**, kể cả khi đã build lại. Đã thử: cùng dữ liệu v53, chỉ đổi tên thành v54 |
| URL tile không có số bản | Không cache lâu được. Trang đang mở lúc công bố sẽ nhận lẫn tệp của hai bản |
| `buildProject` dựng xong là công bố ngay | Không có bản nháp để xem trước |
| Chỉ giữ 3 bản có số lớn nhất | Vài lần dựng là mất bản ổn định để quay lại. Khi có bản nháp, quy tắc này còn xoá cả bản đang dùng |

Sau thay đổi, **công bố và quay lại đều chỉ là đổi một con trỏ**: không build lại FE, không khởi động lại máy chủ.

## 4. Kiến trúc

```
                                  SERVER 105
 ┌────────────────────────────────────────────────────────────────────────┐
 │ Máy chủ quản trị (tiến trình riêng, có đăng nhập)                      │
 │   xem dữ liệu · công thức · dựng · so sánh · công bố                   │
 │      │ đọc                       │ gọi tiến trình con, có trần RAM     │
 │      ▼                           ▼                                     │
 │   data/du-an/*.json      ① dựng từ nguồn   → tho-55/  (ô thô)          │
 │   data/mo-hinh/*.glb     ② gộp ô nhẹ                                   │
 │   PostGIS (chỉ đọc)      ③ gói + sản phẩm dẫn xuất                     │
 │                          ④ nén, kiểm, báo cáo → nhap-55/               │
 │                          ⑤ người bấm Công bố  → v55/ + hien-hanh.json  │
 │                                                    ▲ chỉ đọc           │
 │ Máy chủ công khai (như hiện nay: chỉ GET) ─────────┘                   │
 └────────────────────────────────────────────────────────────────────────┘
      ▲ quantri.bansaoso.c2tech.vn              ▲ bansaoso.c2tech.vn
```

- Hai máy chủ không gọi nhau. Trang quản trị tắt hay hỏng thì trang công khai vẫn chạy.
- Các bước ①–⑤ là hàm trong `server/tiles/`, gọi được từ dòng lệnh. Trang quản trị chỉ là giao diện gọi đúng các hàm đó.
- Các bước dựng ①–④ chạy ngay trên 105 *(người viết quyết, chủ dự án chưa chốt)*. RAM không đủ thì theo mục 17, rủi ro 2.
- IFC → JSON (Python) vẫn chạy ở máy dev; IFC hiếm khi đổi.

## 5. Phiên bản: nháp, công bố, quay lại

```
data/tiles/songkhoai/
  hien-hanh.json        { rev, ngayDung, congBoLuc, nguoi }   con trỏ, no-cache
  so-phien-ban.jsonl    mỗi dòng một việc: dựng, công bố, quay lại, ghim, xoá
  tho-55/               ô thô của bước ①, để tối ưu lại mà không cần dựng từ nguồn
  nhap-55/              bản nháp, chỉ máy chủ quản trị phục vụ
  v54/                  đã công bố, không sửa nữa
    meta.json           thêm "dang": 2, "tho": "v53", "goi": { đường dẫn tương đối }
    <lớp>/ tai-san/ bim/ mang/ nhan.json …
    goi/                gói cảnh nhanh, cao độ, ngập
    cong-thuc.json      công thức đã dùng
    bao-cao.json        số đo và cảnh báo
```

- **Số bản** = số lớn nhất trong mọi `v*`, `nhap-*`, `tho-*` và con trỏ, cộng 1.
- **Công bố:** đổi tên `nhap-55` → `v55`, rồi ghi con trỏ kiểu nguyên tử. Dừng giữa chừng thì con trỏ vẫn trỏ bản cũ; bấm lại là tiếp được.
- **Quay lại:** đổi con trỏ về một `v<N>` còn trên đĩa.
- **Dọn** *(người viết quyết)*: giữ 5 bản công bố gần nhất, mọi bản được ghim và **luôn giữ bản đang dùng**. Nháp quá 14 ngày thì xoá. Ô
  thô (`tho-<N>`, v53) xoá khi không còn bản nào dùng.
- **Khởi đầu:** v53 chính là ô thô. v54 = v53 tối ưu lại, cùng nội dung, `"tho": "v53"`. Không cần dữ liệu nguồn.
- FE mới đọc được cả bản cũ không có `goi` (chạy chậm như đường dự phòng hiện nay). Gặp `dang` lớn hơn mức hỗ trợ thì mời tải lại trang.

## 6. Dây chuyền dựng và công thức

| Bước | Mã | Cần gì | Thời gian, RAM đo được |
|---|---|---|---|
| ① Dựng từ nguồn | `publish.mjs` (sửa: ghi `tho-<N>`, không công bố) | `data/du-an/` đầy đủ | 37 s gồm cả kiểm (máy dựng v53); RAM chưa đo |
| ② Gộp ô nhẹ, mức nhìn xa | `gop-o.mjs`, `muc-xa.mjs` (mới) | chỉ ô thô | 3–4 s, khoảng 190 MB |
| ③ Gói, sản phẩm dẫn xuất | `toan-canh.mjs` (dời khỏi `build.mjs`) | chỉ ô | 6 s, 446 MB |
| ④ Nén `.br`, kiểm, báo cáo | `kiem.mjs` + `bao-cao.mjs` (mới) | chỉ ô | kiểm 7–18 s, 224 MB; nén chưa đo |
| ⑤ Công bố | `phien-ban.mjs` (mới) | người bấm | tức thì |

Hai lối vào: **Dựng từ nguồn** (①–④) khi dữ liệu đổi, **Tối ưu lại** (②–④) khi chỉ đổi công thức. Khoá dựng `.khoa` hiện có dùng chung cho cả
hai.

**Gộp ô (②).** Đi từ lá lên. Nút nào có tổng dung lượng ô thô ≤ `tranKB` **và** cạnh ≤ `canhToiDaM` thì gộp các ô con thành một, nối bảng thuộc
tính và đánh lại mã. Áp dụng cho `ngam-*` và `qh-*` trừ `qh-thiet-bi` (bước ③ cần cấu trúc gốc của lớp này). Sau khi gộp, tổng số tam giác
và tập mã đối tượng phải bằng bản thô; khác thì dừng.

**Mức nhìn xa (②).** Đứng nhìn toàn khu ở chế độ Ngầm, trang hiện tải 6 MB đường ống và vẽ thêm hơn 1.000 lệnh, nhưng chỉ 0,03 % điểm ảnh đổi rõ,
vì ống mảnh hơn một điểm ảnh. Mỗi lớp `ngam-*`, `qh-*` có thêm một ô gốc `xa.glb` chứa đường tim của mọi tuyến (cả 14 lớp: 330 km, 7.578 đoạn), vẽ bằng
nét có bề rộng cố định trên màn hình. Bộ nạp tự đổi sang ống thật khi camera cách lớp dưới `doiOM` mét, theo đúng cơ chế sai số hình học của 3D
Tiles. Đường tim lấy từ `tai-san/chi-tiet-*.json` nên làm được ngay từ v53. Nét nhìn xa không bấm chọn được; lại gần mới chọn được ống.

**Sản phẩm dẫn xuất (③)**: bờ kè và trụ, bản đồ Cao độ, Ngập 3D, chi tiết thiết bị, chỉnh mẫu CN-XL-08. Bỏ điều kiện `rev === 53`, thay bằng cờ
trong công thức. Mỗi sản phẩm trả về "được" hoặc "hỏng, vì sao" thay cho `console.warn` như hiện nay. `cap-nuoc/dau-noi.json` của thiết kế màn
Cấp nước cũng tạo ở bước này, vì thư mục phiên bản không được sửa sau khi dựng.

**Công thức** (`data/du-an/songkhoai/cong-thuc.json`, mỗi lần lưu giữ lại bản trước):

```json
{
  "phienBan": 1,
  "gop": [{ "lop": ["ngam-*", "qh-*"], "tru": ["qh-thiet-bi"], "tranKB": 512, "canhToiDaM": 1400 }],
  "mucXa": { "lop": ["ngam-*", "qh-*"], "tru": ["qh-thiet-bi"], "doiOM": 1000, "boDoanNganM": 2 },
  "goi": ["cong-trinh", "duong-nuoc", "cay-den", "lo", "mat-phang", "thiet-bi", "qh-thiet-bi"],
  "danXuat": { "pho": true, "caoDo": true, "ngap": true, "chiTietThietBi": true, "chinhMauXuong": true },
  "nganSach": { "oLonNhatKB": 1024, "ngamYeuCau": 60, "ngamKB": 5000, "manDauKB": 2500 }
}
```

**Báo cáo** (`bao-cao.json`): theo lớp có số ô, dung lượng thô và nén, tỉ lệ phần mô tả JSON, tam giác, số đối tượng; theo ô có hộp bao và dung
lượng; theo kịch bản có số yêu cầu và KB; kèm danh sách vượt ngân sách và so sánh với bản đang dùng.

**Điều kiện công bố:**

- *Chặn*: validator báo lỗi, mất đối tượng sau khi gộp, thiếu tệp được tham chiếu.
- *Phải xác nhận và ghi lý do*: vượt ngân sách, hoặc một sản phẩm dẫn xuất hỏng (giao diện nói rõ "trang sẽ mất Ngập 3D").

## 7. FE và máy chủ công khai

### 7.1. FE nhanh hơn

1. **Biên dịch shader trước.** Khi ô nạp xong hoặc khi đổi chế độ nhìn, gọi `renderer.compileAsync` và giữ khung hình cũ (lần đầu là ảnh chờ) tới
   khi xong, tối đa 6 s rồi vẽ bình thường. Bản thử làm nhà hiện muộn hơn 0,3 s; đợt A thử biên dịch sớm hơn, lúc tile còn đang tải, để bù lại.
   Shader của bóng đổ không nằm trong `compileAsync`, phải đo riêng.
2. **URL có số bản.** Đọc `meta.json` xong, mọi đường dẫn đi qua `/3d/songkhoai/v54/…`. Máy chủ trả
   `Cache-Control: public, max-age=31536000, immutable` và dùng tệp `.br` nén sẵn. Đường dẫn cũ không có số bản vẫn giữ cho các trang đang mở.
3. **Gói đọc từ `meta.goi`**, bỏ `__CANH_NHANH__`. `build.mjs` không còn cần dữ liệu.
4. **Danh mục tài sản tải sau khi cảnh đã hiện.** Người xem bấm vào tài sản hoặc mở màn Tài sản trước lúc đó thì tải ngay
   rồi xử lý tiếp.
5. **`?chon=<khoá tài sản>`** mở trang và bay tới đối tượng (dùng lại `bayToiTaiSan`), để trang quản trị dẫn sang 3D.

### 7.2. Máy chủ lớp

Máy chủ công khai trả lời được ba câu mà GeoServer, ArcGIS, Cesium ion đều trả lời: **đang có những lớp nào, mỗi lớp ở địa chỉ nào, trong lớp có gì**.
Dùng chuẩn **OGC API – Features** (kế nhiệm WFS, JSON thuần) thay vì tự đặt ra một kiểu riêng, để QGIS và phần mềm GIS khác nối thẳng vào được.

| Địa chỉ | Trả về |
|---|---|
| `/ogc/songkhoai` | Trang gốc, liên kết tới các mục dưới |
| `/ogc/songkhoai/collections` | Danh mục lớp |
| `/ogc/songkhoai/collections/{lớp}` | Tên, nhóm, màu, hộp bao, số đối tượng, danh sách cột, địa chỉ tile 3D |
| `…/{lớp}/items?bbox=&limit=&offset=&<cột>=` | Đối tượng dạng GeoJSON, lọc theo vùng và theo cột |
| `…/{lớp}/items/{khoá}` | Một đối tượng kèm hồ sơ đầy đủ |

- Vẫn **chỉ đọc**. Dữ liệu lấy từ thư mục phiên bản đang dùng; mọi thứ này hiện đã công khai qua các tệp JSON tĩnh nên không lộ thêm gì.
- Phần vẽ 3D vẫn là tile tĩnh (nhanh). Chỉ phần tra cứu đi qua các địa chỉ trên.
- Mỗi bản có sẵn `lop.json` do bước dựng tạo: danh mục này là tệp tĩnh, FE đọc một lần khi mở trang.

### 7.3. FE dùng lớp

Mọi việc phức tạp (tìm bản đang dùng, gói, mức xa / gần, đặt đúng toạ độ, biên dịch shader trước) nằm trong `src/lop/`. Trang nào muốn dùng lớp chỉ cần:

```js
import { moKhoLop } from '../lop/index.js';

const kho = await moKhoLop({ canh, camera, renderer });
kho.bat('ngam-cap-nuoc');                                   // hiện lớp
kho.tat('ngam-cap-nuoc');                                   // tắt lớp
kho.danhSach({ nhom: 'ngam' });                             // có những lớp nào
await kho.tim('cap-nuoc', { loc: { loai: 'van' } });        // tra đối tượng
// trong vòng vẽ: kho.capNhat();
```

Trang chính dùng chính bộ này, không có đường riêng. Trang mẫu `/vi-du/lop.html` là ví dụ nhỏ nhất chạy được.

## 8. Trang quản trị

Trang riêng `quan-tri.html`, gói JS riêng, React như dashboard. Bản đồ 2D dùng MapLibre GL *(người viết quyết)*; thư viện này không nằm trong gói
của trang công khai.

| Màn | Tương ứng GeoServer | Nội dung | Việc làm được |
|---|---|---|---|
| **Tổng quan** | Server Status | Bản đang dùng, tốc độ FE thực tế, cảnh báo, ổ đĩa và RAM | Đi tới chỗ có cảnh báo |
| **Nguồn** | Stores | PostGIS, tệp JSON, GLB: còn đọc được không, sửa lần cuối, **đã đổi so với bản đang dùng chưa** (so với `meta.dauVao`). Đợt B chỉ có PostGIS, tệp nguồn có từ đợt C | Kiểm tra kết nối; tải tệp lên (đợt C) |
| **Dữ liệu** | Layers + Layer Preview | Danh sách lớp, bảng thuộc tính, bản đồ | Lọc, sắp xếp, tìm, xuất CSV / GeoJSON, mở trong 3D |
| **Hiển thị** | Tile Layers | Từng lớp tile: số ô, dung lượng, ngân sách; **bản đồ ô** tô màu theo độ nặng | Sửa công thức, chạy "Tối ưu lại" (đợt C) |
| **Phiên bản** | — | Nháp, đang dùng, cũ; so sánh hai bản | Xem trước 3D, công bố, quay lại, ghim, xoá |
| **Nhật ký** | Logs | Ai làm gì, lúc nào; nhật ký dựng | Lọc |

```
┌ Quản trị Sông Khoai ─────────────────────────────────────────────────────────┐
│ Tổng quan   │ Bản đang dùng  v54   công bố 22/12 bởi …      [So với v53]     │
│ Nguồn       │ ┌ Mở lần đầu ┐ ┌ Mở lại ┐ ┌ Bật Ngầm ┐   (người xem thật,      │
│ Dữ liệu     │ │   2,3 s    │ │ 1,0 s  │ │  1,4 s   │    7 ngày, 143 lượt)    │
│ Hiển thị    │ └────────────┘ └────────┘ └──────────┘                         │
│ Phiên bản   │ ! Nguồn cong-trinh.json đã đổi sau khi dựng v54  [Dựng lại]    │
│ Nhật ký     │ ! cong-trinh: 1 ô vượt 1 MB                      [Xem trên bản đồ]│
└─────────────┴────────────────────────────────────────────────────────────────┘
```

(Số trong khung trên là ví dụ.)

Màn **Hiển thị** có hai cách nhìn: theo lớp (bảng) và theo ô (bản đồ). Bấm vào một chỗ trên bản đồ thì thấy mỗi lớp góp bao nhiêu KB ở đó. Ghép ô
giữa các lớp **theo toạ độ hộp bao**, không theo tên: số trong tên ô chỉ là thứ tự các ô con có dữ liệu.

**API** (JSON, chỉ nghe ở 127.0.0.1): `GET /api/tong-quan`, `/api/nguon`, `/api/lop`, `/api/lop/:ma/dong?loc=&sap=&trang=`, `/api/lop/:ma/hinh`,
`/api/ban`, `/api/ban/:n/bao-cao`, `/api/ban/:a/so-voi/:b`, `/api/cong-thuc`, `/api/nhat-ky`; `PUT /api/cong-thuc`;
`POST /api/dung` (`{ loai: "toi-uu" | "tu-nguon" }`), `/api/dung/huy`, `/api/ban/:n/cong-bo`, `/api/ban/:n/ghim`; `DELETE /api/ban/:n`.
Tiến độ dựng đẩy qua `GET /api/dung/tien-do` (Server-Sent Events).

## 9. Xem dữ liệu

Mọi nguồn quy về một dạng lớp: tên, nguồn, loại hình học, số dòng, danh sách cột, hộp bao, lần sửa cuối; đọc theo trang 100 dòng.

| Nguồn | Lớp ban đầu |
|---|---|
| Phiên bản tile (có ngay) | Tài sản 16.955 mục thuộc 11 bộ môn kèm hồ sơ chi tiết; lô đất 293; công trình; 5 đồ thị mạng (3.828 nút, 3.551 cạnh); 102 nhãn |
| PostGIS `kcnsongkhoai`, schema `geogis` | Mọi bảng trong `geometry_columns`: lô quy hoạch, ranh, tim đường, mép đường, mặt cắt, mặt nước |
| Tệp nguồn `data/du-an/` (đợt C) | `lo`, `nen`, `cong-trinh`, `khao-sat`, `ifc/ha-tang/*` |

- **Chỉ đọc.** Muốn sửa hình học thì dùng QGIS nối PostGIS, hoặc sửa tệp nguồn rồi tải lên.
- Lớp từ tệp đọc vào bộ nhớ khi mở, giữ 3 lớp gần nhất. Khoảng 17 nghìn dòng thì lọc trong bộ nhớ là đủ, không cần thêm cơ sở dữ liệu.
- PostGIS phân trang bằng SQL. Tên bảng và cột chỉ lấy từ danh mục của máy chủ, giá trị lọc luôn truyền bằng tham số. Phiên kết nối đặt
  `default_transaction_read_only` và hạn 10 s mỗi truy vấn.
- Bảng và bản đồ đi đôi: bấm dòng thì bản đồ bay tới, bấm hình thì bảng cuộn tới dòng đó.
- Số liệu minh hoạ (hồ sơ bảo trì, hiện trạng) giữ nhãn "minh hoạ" như trên dashboard.

## 10. Đo trên máy người xem

Số đo ở mục 2 chỉ từ một máy. Để biết FE nhanh thật hay không, trang công khai tự gửi số đo sau khi cảnh ổn định và sau lần bật Ngầm đầu tiên:

- `GET /do?b=54&k=mo&l=1&t1=1850&t2=2400&m=may-tinh&g=intel`: số bản, kịch bản, lần đầu hay mở lại, thời gian nhà hiện, thời gian hết khựng, loại
  thiết bị, nhóm card đồ hoạ.
- nginx trả 204 và ghi vào **một tệp nhật ký riêng, không có địa chỉ IP**. Trang công khai vì vậy không cần đường ghi dữ liệu nào.
- Không gửi thông tin định danh: tên card chỉ gửi theo nhóm hãng, không gửi chuỗi đầy đủ.
- Máy chủ quản trị kiểm từng tham số, gộp theo ngày và theo bản, hiện trung vị **kèm số lượt**. Lượt xem mỗi ngày còn ít nên số theo ngày sẽ dao động.

## 11. Vận hành trên server 105

- **Địa chỉ:** `quantri.bansaoso.c2tech.vn`, tách khỏi trang công khai để phiên đăng nhập và lỗi JS của trang này không chạm
  trang kia.
- **Đăng nhập** *(người viết quyết)*: xác thực HTTP Basic của nginx trên HTTPS, giới hạn số lần thử. Ít mã nhất và không phải tự lưu mật khẩu. nginx
  chuyển tên người dùng sang máy chủ quản trị để ghi nhật ký. Mọi người có tài khoản đều có đủ quyền; cần chia quyền thì thêm sau.
- Lệnh ghi chỉ nhận khi `Sec-Fetch-Site: same-origin` và thân là JSON, để trang khác không mượn phiên đăng nhập.
- **Tiến trình:** unit systemd riêng, người dùng riêng, chỉ ghi được vào `data/`. RAM tối đa 1,5 GB tính cả tiến trình dựng, ưu tiên CPU thấp,
  `OOMPolicy=continue` để dựng quá tải thì chỉ tiến trình dựng bị dừng. Máy còn khoảng 2,3 GB RAM trống và **đã dùng 1,1 GB swap**, nên trần này
  là bắt buộc.
- **Node 24 LTS** cài riêng ở `/opt`, không thay Node của hệ thống vì dịch vụ khác đang dùng. Node 20 hiện chạy trang công khai đã hết hỗ trợ;
  chuyển trang công khai sang Node 24 trong cùng đợt.
- `3d-tiles-validator` và `pg` chuyển từ `devDependencies` sang `dependencies`.
- **Mật khẩu PostGIS** nằm trong tệp môi trường trên server, chỉ root đọc, không vào git.
- **Sao lưu:** hằng đêm nén `data/du-an/`, công thức và sổ phiên bản, giữ 14 ngày, chép ra ngoài máy 105. Từ đợt C, 105 giữ bản gốc của dữ liệu nên
  việc này là bắt buộc.
- **Git:** từ v54 không đưa tile vào git nữa (v53 đang có 1.310 tệp). Máy dev lấy bản cần dùng từ 105.

## 12. Khi có lỗi

| Tình huống | Hệ thống làm gì |
|---|---|
| Dựng hỏng, bị huỷ, hết RAM | Xoá thư mục tạm, ghi nhật ký kèm bước hỏng. Bản đang dùng không đổi |
| Hai người cùng bấm dựng | Người sau nhận "đang dựng, bắt đầu lúc …" (khoá `.khoa`) |
| Ổ đĩa còn dưới 5 GB | Không cho dựng |
| Bản vừa công bố có lỗi | Bấm Quay lại. Trang đang mở vẫn dùng bản cũ vì URL có số bản |
| Gói cảnh nhanh thiếu hoặc hỏng | FE tải ô rời như hiện nay |
| Biên dịch shader trước quá 6 s, hoặc trình duyệt không hỗ trợ | Vẽ bình thường như hiện nay |
| PostGIS không nối được | Màn Nguồn báo đỏ; các lớp từ tệp vẫn xem được |
| Máy chủ quản trị dừng | Trang công khai không bị ảnh hưởng |

## 13. Kiểm thử

- **Đơn vị:** gộp ô giữ tổng tam giác, mã và thuộc tính; cạnh và dung lượng đúng trần; tính số bản; công bố dừng giữa chừng; dọn không bao giờ xoá
  bản đang dùng; kiểm tham số API và `/do`; chặn đường dẫn `..`.
- **Tích hợp trên v53:** tối ưu lại ra v54 có đủ Cao độ, Ngập 3D và 7 gói hiện có; đổi số bản không làm mất gì.
- **E2E:** toàn bộ bài hiện có chạy trên v54; thêm công bố, quay lại, và trang đang mở lúc công bố.
- **Tốc độ:** `tests/e2e/do-tai.mjs` đo các kịch bản ở mục 1 bằng hồ sơ trình duyệt mới, trung vị 5 lượt, chạy trước và sau mỗi đợt.
- **Linux:** bộ dựng tới nay mới chạy trên Windows. Chạy trọn bộ test trên Linux trước khi bật ở 105.

## 14. Chia đợt

Mỗi đợt có kế hoạch riêng và kết thúc bằng một bản chạy được.

| Đợt | Nội dung | Xong khi |
|---|---|---|
| **A. FE nhanh** | Biên dịch shader trước; gộp ô; mức nhìn xa; phiên bản tự chứa; URL có số bản; danh mục tải sau; máy chủ lớp; bộ dùng lớp cho FE; báo cáo; công bố và quay lại bằng dòng lệnh | v54 chạy trên `bansaoso.c2tech.vn`, đạt đích mục 1, không mất tính năng nào |
| **B. Trang quản trị bản 1** | Đăng nhập; Tổng quan, Nguồn, Dữ liệu, Hiển thị (xem), Phiên bản, Nhật ký; đo trên máy người xem | Xem được mọi lớp trên bảng và bản đồ; công bố và quay lại từ web |
| **C. Dựng trên web** | Dữ liệu đầy đủ lên 105; sửa công thức; Tối ưu lại; Dựng từ nguồn; tải tệp nguồn; sao lưu | Đổi một nguồn, dựng, xem nháp, công bố, tất cả từ web |
| **D. Máy yếu** | Giảm số lệnh vẽ mỗi khung; thiết kế sau khi có số đo thật từ đợt B | Chốt đích khi thiết kế đợt này |

Đợt A đứng trước vì người xem được lợi ngay, và đợt B cần phiên bản tự chứa thì nút Công bố mới an toàn. Đợt A và B không cần dữ liệu nguồn đầy đủ.
Trong hai đợt này, bản nháp dựng bằng dòng lệnh ở máy dev rồi chép lên 105; từ đợt C mới dựng được trên web.

## 15. Không làm, và vì sao

- **PostGIS hay GeoServer trên 105.** Dữ liệu khoảng 17 nghìn dòng, chỉ đọc, và RAM đang chật. Xem lại khi cần sửa hình học trên web, khi có bên khác
  cần WMS/WFS, hoặc khi dữ liệu lên hàng trăm nghìn đối tượng.
- **FE đọc thẳng từ cơ sở dữ liệu.** Tile dựng sẵn nhanh hơn, và Cesium, ArcGIS, Bentley iTwin đều dựng sẵn.
- **Dựng riêng từng lớp.** Dựng cả bản chỉ mất 37 s.
- **HTTP/2.** Gộp ô đã giảm 570 yêu cầu còn 28. Ngoài ra nginx 1.18 dùng chung cổng 443 cho 17 site; bật cho một site nhiều khả năng bật cho cả 17
  (chưa kiểm chứng).
- **Texture KTX2.** Cả khu chỉ có 20 ảnh khác nhau, 1,2 MB.
- **CDN, bố cục điện thoại, sửa hình học trên web.**

## 16. Cần chủ dự án cung cấp

| Việc | Cho đợt |
|---|---|
| Một laptop dùng card đồ hoạ tích hợp để chạy bài đo | A |
| Bản ghi DNS `quantri.bansaoso.c2tech.vn` trỏ về server 105 | B |
| Tài khoản PostGIS **chỉ đọc** trên schema `geogis`, thay cho tài khoản quản trị | B |
| Danh sách người được vào trang quản trị | B |
| `du-lieu-day-du.tar.gz` từ máy đã dựng v53 | C |
| Nơi chứa bản sao lưu ngoài máy 105 | C |

## 17. Rủi ro và điều chưa biết

1. **Sản phẩm dẫn xuất viết khớp theo cấu trúc v53.** Tối ưu lại từ v53 thì an toàn. Dựng từ nguồn mới có thể làm Cao độ hoặc Ngập 3D hỏng; báo cáo
   phải nói rõ và người công bố phải xác nhận.
2. **RAM khi dựng từ nguồn chưa đo.** Vượt 1,5 GB thì bước ① chạy ở máy khác rồi tải `tho-<N>` lên; các bước ②–⑤ vẫn ở 105.
3. **Card đồ hoạ khác có thể biên dịch shader chậm hơn nhiều.** Đợt A phải đo thêm trên ít nhất một laptop dùng card tích hợp.
4. **Bấm chọn ở chế độ Ngầm chậm hơn** (mục 2.2). Trên máy yếu có thể tới khoảng 0,1–0,2 s. Nếu thấy rõ thì hạ `canhToiDaM` hoặc thêm chỉ mục không gian
   cho phép bấm.
5. **Máy yếu vẫn giật sau đợt A**, vì nguyên nhân là số lệnh vẽ (đợt D).
