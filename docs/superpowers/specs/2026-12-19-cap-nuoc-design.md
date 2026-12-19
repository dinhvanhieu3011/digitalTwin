# Màn 05 Cấp nước: mô phỏng cô lập rò rỉ và thủy lực — Thiết kế

Ngày: 2026-12-19. Dự án: Digital Twin KCN Amata Sông Khoai. Thiết kế tổng thể: `2026-12-11-digital-twin-song-khoai-design.md`
(mục 7.4 màn 05, 7.5 số liệu ba tầng, 9 đợt 3). Phần đầu tiên của đợt 3.

## 1. Chủ dự án đã chốt (2026-12-19)

1. **Đợt 3 tách 4 phần**, mỗi màn một spec → kế hoạch → bản chạy. Thứ tự: **Cấp nước** → Thoát nước → Cấp điện → XLNT. Cấp nước
   làm trước và dựng phần dùng chung (lớp tô sáng từ đồ thị, `cong-khai.json`).
2. **Bắt đầu mô phỏng:** màn mở sẵn một **sự cố mẫu**; ngoài ra bấm **bất kỳ đoạn ống cấp nước** nào để mô phỏng rò tại đó.
3. **Thủy lực:** giải mạng thật trong trình duyệt (kiểu EPANET thu gọn) trên DN, chiều dài, cao độ từ IFC; nhu cầu từng lô minh hoạ.
4. **Cách A:** tính trong trình duyệt; chỉ phần hình học lô ↔ ống tính sẵn bằng script.
5. Thiết kế phần 1 (kiến trúc, dữ liệu, thuật toán) và phần 2 (giao diện, 3D, lỗi, test) như tài liệu này.

## 2. Dữ liệu đang có (tile v53)

`v53/mang/cap-nuoc.json` (`nguon: "hinh-hoc"`): 692 nút (`van` 115, `noi` 388, `tru-cuu-hoa` 163, `cuoi` 24, `tram-bom` 2), 736 cạnh
(`dn`, `dai`, `zA`, `zB`, `trangThai`: đã làm 276 / đang làm 124 / chưa làm 336). Nút có `x`, `y` (mét cục bộ), `z` (cao độ ống),
`zMat` (mặt đất), `ma` (GlobalId IFC, có thể null). Thành phần liên thông lớn nhất: 669 nút, 47,6 km, chứa cả 115 van. DN: 75–630
(160: 276 cạnh, 500: 158, 225: 143, 315: 103, 400: 37, 630: 15). Van: 104 bậc 2, 9 bậc 4, 1 bậc 5, 1 bậc 1.

**Hai trạm bơm là nút rời** (không cạnh nào): nút 669 tại HT-02 Trạm cấp nước sạch, nút 668 gần (1421, −943). Nút ống gần nhất cách
16 m và 21 m.

Ranh lô chỉ có trong tile `v53/lo/*.glb` (bảng thuộc tính lớp `lo`, cột `ma_lo`). Máy dev hiện **không có `data/` đầy đủ** (chỉ
tile v53 + mô hình), nên **không dựng lại tile**: mọi phần tính thêm đọc từ v53.

## 3. Số liệu ba tầng

| Tầng | Nội dung |
|---|---|
| Thật | Đồ thị, DN, chiều dài, cao độ ống / mặt đất, van, trụ cứu hoả (IFC); ranh lô (tile) |
| Công khai | `src/xem/dashboard/du-lieu/cong-khai.json`: công suất trạm cấp nước (m³/ngày), mỗi số `{ giaTri, donVi, url, ngayTra }`. Không tra được thì `giaTri: null` → giao diện hiện "—" và ghi "chưa có nguồn công khai". Tệp dùng chung cho 3 màn sau |
| Minh hoạ | Nhu cầu từng lô, áp lực đặt tại trạm, lượng rò, NRW, cân bằng nước; ghi nhãn "minh hoạ" |
| Mô phỏng | Kết quả bộ giải thủy lực (áp lực nút, lưu lượng ống / trạm) — đầu vào thật + minh hoạ; ghi nhãn "mô phỏng" |

Quy tắc minh hoạ (hạt giống cố định, chạy lại ra đúng số cũ):

- Nhu cầu lô = diện tích (ha) × **30 m³/ha·ngày** × hệ số giờ **1,3** (giờ hiện tại coi là giờ cao điểm), chỉ lô `da-thue` theo
  `thong-tin-lo.json`; lô khác 0. Đổi ra m³/h.
- Áp lực đặt tại nút nguồn: **3,30 bar** (cột nước 33,65 m trên cao độ ống của nút nguồn).
- Lượng rò = **34 m³/h × (DN / 315)²**.
- NRW và cân bằng nước: nước vào mạng = tổng lưu lượng trạm (mô phỏng) × 24 h quy về "đến giờ hiện tại"; ghi thu = tổng nhu cầu lô
  cùng kỳ; thất thoát = hiệu hai số (gồm cả lượng rò). Tổng luôn khớp.

## 4. Kiến trúc

```
scripts/dot-3/lap-cap-nuoc.mjs ──► data/tiles/<dự án>/v<n>/cap-nuoc/dau-noi.json   (tính sẵn, hình học)
                                         │
v<n>/mang/cap-nuoc.json ─────────────────┤
                                         ▼
src/xem/cap-nuoc/do-thi.js    đọc + chuẩn hoá đồ thị (kề, nguồn, tên van)
src/xem/cap-nuoc/co-lap.js    cô lập: van phải đóng, đoạn bị cô lập, vùng mất nước, lô mất nước
src/xem/cap-nuoc/thuy-luc.js  bộ giải GGA Hazen-Williams
src/xem/cap-nuoc/kich-ban.js  ghép: (đồ thị, đấu nối, đoạn rò, số minh hoạ) → kết quả cho màn + lớp 3D
src/xem/lop-mang.js           lớp tô sáng 3D dựng từ đồ thị (dùng chung cho màn 04, 06)
src/xem/dashboard/man/CapNuoc.jsx + cap-nuoc.js (hàm thuần cho màn) + components mới
```

Các module `cap-nuoc/*.js` thuần JS, không THREE, không DOM; test bằng `node --test`. `lop-mang.js` thuần THREE. `main.js` nạp
`mang/cap-nuoc.json` và `cap-nuoc/dau-noi.json` lười (lần đầu vào màn Cấp nước), đăng ký lệnh qua cầu nối.

### 4.1. Script `scripts/dot-3/lap-cap-nuoc.mjs`

`node scripts/dot-3/lap-cap-nuoc.mjs --du-an songkhoai [--ban <n>]` (mặc định bản trong `hien-hanh.json`). Ghi
`v<n>/cap-nuoc/dau-noi.json`, in bảng tóm tắt. Đọc ranh lô từ `v<n>/lo/*.glb` bằng `@gltf-transform/core` (đỉnh theo `_FEATURE_ID_0`
→ `ma_lo`, lấy tile lá chi tiết nhất; ranh lô = bao lồi các đỉnh của lô, đủ cho đo khoảng cách). Bỏ lô nước (sông / hồ).

```json
{
  "phienBan": 1, "ban": 53,
  "nguon": [{ "tramBom": 669, "nut": 171, "kc": 15.9 }],
  "dauNoi": { "CN-L-01": { "canh": 412, "nut": 233, "kc": 8.4 } },
  "tenVan": { "<id nút van>": "V-001" },
  "suCoMau": { "ma": "SC-2026-118", "canh": 517 }
}
```

- **Nguồn:** mỗi trạm bơm → nút có cạnh gần nhất trong **50 m**; không có thì bỏ trạm đó (in cảnh báo). Không trạm nào có nguồn →
  script lỗi.
- **Đấu nối:** mỗi lô → cạnh có khoảng cách nhỏ nhất từ ranh lô tới đoạn thẳng của cạnh, nếu **≤ 30 m**; `nut` = đầu cạnh gần lô hơn
  (nhu cầu lô đặt ở nút này). Lô không có cạnh trong 30 m → không có mục (không cấp nước được, không tính mất nước).
- **Tên van:** `V-001…` theo thứ tự x tăng rồi y tăng.
- **Sự cố mẫu:** cạnh DN315 thuộc thành phần lớn nhất, đoạn bị cô lập có van ở mọi biên, dài 150–600 m, làm **≥ 3 lô `da-thue`**
  mất nước; nhiều ứng viên → nhiều lô `da-thue` mất nước nhất, rồi id cạnh nhỏ nhất. Không có ứng viên DN315 → nới sang mọi DN.
  Không có ứng viên nào → `suCoMau: null`.
- Hàm tính tách khỏi phần đọc / ghi tệp (test được). Sau này publish gọi cùng hàm để bản dựng mới tự có tệp.

`canh-bao.json` (cảnh báo "Nghi rò rỉ tuyến DN300 · đoạn W-B07") sửa theo sự cố mẫu: cùng mã sự cố, DN thật, tên đường gần nhất nếu
có (không có thì toạ độ đoạn), số khách thuê mất nước thật, lượng rò theo quy tắc mục 3. Thêm trường `suCo: "SC-2026-118"` để bấm
cảnh báo mở đúng sự cố.

### 4.2. Đồ thị (`do-thi.js`)

`taoDoThi(mang, dauNoi)` → `{ nut, canh, ke (id nút → [id cạnh]), nguon: [id nút], laVan(id), tenVan(id), canhTheoMa (GlobalId →
id cạnh) }`. Cạnh có `a === b` hoặc `dai <= 0` bị bỏ (đếm vào `boQua`). Không có `dauNoi` → nguồn lấy theo cùng quy tắc 50 m ngay
trong trình duyệt, lô đấu nối rỗng.

### 4.3. Cô lập (`co-lap.js`)

`coLap(doThi, idCanhRo)` → `{ canhCoLap: Set, vanDong: [id nút], canhMatNuoc: Set, nutMatNuoc: Set, loMatNuoc: [mã lô],
dungCaMang: boolean }`.

1. Loang từ hai đầu cạnh rò qua các cạnh; gặp nút van thì ghi van vào `vanDong` và **không đi tiếp qua van** (van ở ngã ba chặn mọi
   cạnh nối với nó). Cạnh đi qua → `canhCoLap`.
2. Không gặp van nào (thành phần không có van) → `dungCaMang = true`, `canhCoLap` = cả thành phần.
3. Mạng sau cô lập = bỏ `canhCoLap` và coi van trong `vanDong` là đóng. Loang từ các nguồn; cạnh / nút không tới được (ngoài
   `canhCoLap`) → `canhMatNuoc` / `nutMatNuoc`.
4. `loMatNuoc` = lô có `dauNoi.canh` thuộc `canhCoLap ∪ canhMatNuoc`, sắp theo mã.

### 4.4. Thủy lực (`thuy-luc.js`)

`giaiMang({ nut, canh, nguon, nhuCau, dong })` → `{ hoiTu, vong, apLuc: Float64Array (bar, theo id nút; NaN = không nối nguồn),
luuLuong: Float64Array (m³/h, theo id cạnh, dấu theo a → b), luuLuongNguon: [{ nut, q }] }`.

- Phương pháp gradient toàn cục (Todini–Pilati). Tổn thất Hazen-Williams, **C = 140**, đường kính trong = DN (mm). Nút nguồn: cột
  nước cố định. Nút khác: cột nước ẩn. Hệ tuyến tính đối xứng xác định dương giải bằng gradient liên hợp tiền điều kiện Jacobi.
- `dong`: tập cạnh bỏ khỏi mạng (đoạn bị cô lập). Nút không nối nguồn sau khi bỏ → loại khỏi hệ, áp lực NaN.
- Lượng rò: cộng vào nhu cầu của đầu cạnh rò gần trung điểm hơn (chỉ ở lần giải "hiện tại"; sau cô lập không còn rò).
- Hội tụ khi thay đổi lưu lượng lớn nhất < 0,001 m³/s; tối đa **50 vòng**. Không hội tụ → `hoiTu: false`.
- Áp lực (bar) = (cột nước − `z` nút) / 10,197.
- Ngân sách: mạng 669 nút giải < 100 ms trên máy dev (test đo).

### 4.5. Kịch bản (`kich-ban.js`)

`moPhong(doThi, idCanhRo, minhHoa)` → kết quả cho màn: đoạn rò (DN, vật liệu từ chi tiết tài sản nếu có, chiều dài, độ sâu =
`zMat − z` trung bình hai đầu), van đóng (tên, mã, toạ độ), lô mất nước (mã, trạng thái thuê), hai lần giải (hiện tại / sau cô lập),
chỉ số thanh trên, bảng "Kết quả mô phỏng thủy lực" (tối đa 5 nút cấp lô có áp lực giảm nhiều nhất + áp lực thấp nhất mạng + lưu lượng
từng trạm), dữ liệu trắc dọc (chuỗi cạnh của đoạn bị cô lập theo đường dài nhất giữa hai van). Thuần, ghi nhớ theo `idCanhRo`.

## 5. Màn `man/CapNuoc.jsx`

Bố cục theo `sample_html/05-CapNuoc.html`; toạ độ panel khai trong `bo-tri.js` cho cả 5 khung, theo cách 3 màn hiện có.
`logic.js`: `cap-nuoc` → `coMan: true`. Thêm vào bảng `MAN` của `App.jsx`.

- **Thanh chỉ số:** Lưu lượng trạm (m³/h, mô phỏng) · Áp lực đầu trạm (3,30 bar, minh hoạ) · Áp lực thấp nhất mạng (sau cô lập,
  mô phỏng; ngưỡng 2,50 bar tô cảnh báo) · Thất thoát NRW (%, minh hoạ) · Khách thuê mất nước (số lô `da-thue` trong `loMatNuoc`).
- **Cột trái:** "Cân bằng nước hôm nay" (mục 3) · "Lớp mạng cấp nước": tô ống theo **DN** | **Áp lực**, công tắc Van, Trụ cứu hoả;
  chú giải áp lực (≥ 3,0 / 2,9–3,0 / < 2,9 bar) hoặc DN theo chế độ tô. Công suất trạm từ `cong-khai.json` (hoặc "—").
- **Cột phải — thẻ sự cố:** tiêu đề "Cô lập rò rỉ tuyến DN… · đoạn …", 5 bước như mẫu:
  1. Định vị rò rỉ (toạ độ / đường, mã đoạn).
  2. Mô phỏng cô lập: danh sách van phải đóng (bấm → bay tới van). `dungCaMang` → "Không có van cô lập — phải dừng cả mạng".
  3. Thông báo khách thuê: danh sách lô mất nước (bấm → bay tới lô); thiếu `dau-noi.json` → "—" + "bản dựng chưa có bảng đấu nối".
  4. Phát lệnh đóng van qua SCADA — nút → "Chức năng minh hoạ".
  5. Tạo lệnh sửa chữa — nút → "Chức năng minh hoạ".

  Dưới thẻ: bảng "Kết quả mô phỏng thủy lực" (Hiện tại | Sau cô lập), rồi "Thông tin tuyến ống". Nút **"Về sự cố mẫu"** khi đang
  mô phỏng đoạn khác.
- **Panel dưới:** trắc dọc đoạn bị cô lập (dùng lại `TracDoc` / `trac-doc.js`).
- **Khung bảng ngang (k1180):** ngăn kéo trái "Lớp", ngăn kéo phải "Sự cố" (tự mở khi đổi đoạn rò), dải dưới "Trắc dọc".
  **Khung bảng dọc (k820):** tấm thẻ tab Chỉ số / Lớp / Sự cố / Trắc dọc.

## 6. Lớp tô sáng 3D (`src/xem/lop-mang.js`)

`taoLopMang({ stage, doThi })` → `{ datMau(fnMauCanh), datDanhDau([{ x, y, z, nhan, loai }]), nhapNhay(Set canh), cham(ray) → id
cạnh | null, hien(bool), huy() }`. Dùng chung cho màn 04, 06.

- Ống: **một** lưới gộp, mỗi cạnh một hộp / trụ 6 cạnh mảnh theo trục (bán kính hiển thị theo DN, tối thiểu 0,4 m), màu theo đỉnh;
  `datMau` chỉ ghi lại thuộc tính màu. Vẽ **xuyên đất** (dùng cách của vật liệu "nhìn xuyên" đang có ở `main.js`), nên thấy ở cả 3D
  và Ngầm, **không đổi chế độ nhìn**.
- Màu: theo DN hoặc theo áp lực; đoạn rò đỏ **nhấp nháy**; đoạn bị cô lập cam; vùng mất nước xám tím; nút mất nước không tô.
- Van cần đóng: vòng đánh dấu + nhãn "V-012 · đóng" (lớp nhãn HTML như `nhan.js`). Trụ cứu hoả / van khác: chấm nhỏ khi bật công tắc.
- Lô mất nước tô bằng `toMauLo` (màu xám tím); rời màn → gỡ lớp, trả màu lô như màn mới yêu cầu.
- Lưới dựng một lần khi vào màn lần đầu; rời màn chỉ ẩn.

## 7. Tương tác

- Vào màn: nạp đồ thị + đấu nối (lười), mô phỏng sự cố mẫu, bay tới đoạn rò.
- Ở màn Cấp nước, bấm trên cảnh: trúng lớp tô sáng (`cham`) **hoặc** ống cấp nước của lớp ngầm (GlobalId → `canhTheoMa`) → chọn đoạn
  ống đó (viền như chọn hạ tầng hiện nay), thẻ phải hiện thông tin ống + nút **"Mô phỏng rò tại đoạn này"**. Bấm nút mới tính lại
  (bấm ống không tự tính, để xem thông tin không làm mất sự cố). Trúng đối tượng khác → như màn khác.
- Ở Tổng quan, bấm cảnh báo có `suCo` → chuyển phân hệ Cấp nước, mở sự cố đó, bay tới đoạn rò.
- Cầu nối thêm trạng thái `capNuoc: { coDoThi, coDauNoi, idCanhRo, suCoMau, ketQua } | null` và lệnh `moPhongRo(idCanh)`,
  `veSuCoMau()`, `datToMauCapNuoc('dn' | 'ap-luc')`, `batLopCapNuoc(ten, bat)`.

## 8. Lỗi

| Tình huống | Xử lý |
|---|---|
| Không có `mang/cap-nuoc.json` (bản dựng cũ / không có hạ tầng) | Màn hiện "Bản dựng chưa có đồ thị cấp nước"; chỉ số "—"; không lớp 3D |
| Không có `cap-nuoc/dau-noi.json` | Nguồn tính trong trình duyệt; cô lập + thủy lực vẫn chạy; lô mất nước "—" + ghi chú; sự cố mẫu = cạnh DN315 đầu tiên có van ở mọi biên (không có thì màn chờ người bấm ống) |
| `dau-noi.json` khác `ban` với bản đang mở | Coi như không có tệp (in cảnh báo console) |
| Bộ giải không hội tụ | Áp lực / lưu lượng "—", ghi "mô phỏng không hội tụ"; kết quả cô lập vẫn hiện |
| Đoạn không có van biên | Bước 2 báo dừng cả mạng; vẫn tô vùng |
| Bấm ống không thuộc thành phần có nguồn | Cô lập vẫn tính; thủy lực báo "đoạn không nối nguồn" |

## 9. Kiểm thử

**Đơn vị (`node --test`, `tests/`):**
- `co-lap`: chuỗi hai van; vòng (đóng hai van, phía kia vẫn có nước); van bậc 4 ở ngã tư; không có van → `dungCaMang`; lô mất nước
  theo đấu nối.
- `thuy-luc`: một ống — tổn thất khớp công thức Hazen-Williams (sai số < 1 %); hai ống song song giống nhau chia đều lưu lượng; vòng
  tam giác thoả bảo toàn lưu lượng tại nút; bỏ cạnh → nút cắt rời có áp lực NaN; mạng thật v53 hội tụ < 50 vòng và < 100 ms; áp lực
  sau cô lập tại nút cạnh vùng cô lập không tăng.
- `lap-cap-nuoc`: lô cách ống 10 m có đấu nối, 40 m không; trạm bơm rời → nút gần nhất ≤ 50 m; chọn sự cố mẫu tất định.
- `cap-nuoc.js` (màn): chỉ số, cân bằng nước khớp tổng; `bo-tri.js` có đủ 5 khung cho `cap-nuoc`.

**E2E (nhóm R, chỉ chạy khi bản dựng có `mang/cap-nuoc.json`):**
- R.1 `?phan-he=cap-nuoc`: thẻ sự cố mẫu có đúng số van / lô như `dau-noi.json` + `co-lap` tính trong Node.
- R.2 Bấm một ống khác → "Mô phỏng rò tại đoạn này" → tiêu đề, danh sách van, chỉ số đổi.
- R.3 Tổng quan: bấm cảnh báo rò rỉ → phân hệ Cấp nước, sự cố mẫu.
- R.4 5 khung (2520 / 1920 / 1440 / 1180 / 820): panel không tràn, ngăn kéo / tab mở được.
- R.5 Chặn `cap-nuoc/dau-noi.json` (404) → màn chạy, lô mất nước "—"; chặn `mang/cap-nuoc.json` → thông báo thiếu đồ thị.
- Chụp 5 khung vào `tests/out/cap-nuoc.html` (chờ chủ dự án duyệt).

**Hiệu năng:** đo khung hình/giây màn Cấp nước ở 3D mặc định so với màn Tổng quan (cùng góc), ghi vào Readme; lớp tô sáng không làm
tụt quá 5 %.

## 10. Ngoài phạm vi

Đồng hồ AMI từng khách, vùng DMA, cảm biến áp lực / lưu lượng đặt trên bản đồ, phát lệnh SCADA thật, mô phỏng theo thời gian (EPS),
tên khách thuê (đợt 4, màn Khách hàng), kịch bản demo tự chạy (đợt 5), mạng tái sử dụng (`tai-su-dung`).

## 11. Giới hạn sẽ ghi vào Readme

- Mô phỏng trên **mạng thiết kế đầy đủ** (mọi trạng thái thi công): chỉ ống "đã làm" thì mạng vỡ vụn (276/736 cạnh), mà trạng thái
  vốn suy ra (Readme, giới hạn đợt 1).
- Nguồn là nút ống gần trạm bơm (trạm bơm không nối ống trong IFC); áp lực đặt và nhu cầu là minh hoạ; C Hazen-Williams một giá trị.
- Đấu nối lô ↔ ống theo khoảng cách ≤ 30 m (bao lồi lô), không theo hồ sơ đấu nối thật.
- Lệch toạ độ cấp nước ~1,1 m còn đó (chờ đơn vị thiết kế).
