# Digital Twin KCN Amata Sông Khoai — thiết kế tổng thể

Ngày: 2026-12-11 · Thư mục dự án: `e:\Work\digitalTwin` · Tham khảo mã: `E:\Work\tinymap\tinymap` (nhánh `feat/xem-dashboard`)

Tài liệu này mô tả toàn bộ sản phẩm và cách chia đợt. Mỗi đợt ở mục 9 sẽ có kế hoạch thực hiện riêng.

## 1. Mục đích

Chủ dự án cần một trang web digital twin của KCN Amata Sông Khoai (Quảng Yên, Quảng Ninh) để demo cho doanh nghiệp hạ tầng
(chủ đầu tư và đơn vị vận hành KCN). Người xem phải thấy được: đây là khu của họ, dựng 3D sát thực tế, và mỗi nghiệp vụ họ
quan tâm (đất đai, khách thuê, điện, nước, thoát nước, xử lý nước thải, môi trường, an ninh, giao thông, tài sản) đều có một
màn hình làm việc gắn trực tiếp lên mô hình đó.

Bộ mẫu `sample_html/` (11 màn HTML tĩnh 2520×1080, nền là ảnh render, số liệu của một KCN giả "Phú An Tây") là chuẩn về phạm vi
và bố cục. Sản phẩm thay ảnh nền bằng cảnh 3D thật của Sông Khoai và thay đối tượng giả bằng đối tượng thật (lô, tuyến ống, van,
hố ga, trạm biến áp, đèn).

## 2. Mục tiêu

1. Đủ 11 phân hệ như mẫu, cùng bố cục: thanh menu, thanh chỉ số, bảng trái, bảng phải, bảng dưới, cảnh 3D ở giữa.
2. Cảnh 3D sát thực tế nhất mà dữ liệu trong thư mục cho phép: lô và đường theo quy hoạch + hiện trạng, nhà xưởng theo khảo sát
   ảnh, cao độ theo IFC, cây và đèn đúng vị trí IFC, 7 mạng hạ tầng ngầm theo IFC.
3. Bốn chế độ nhìn của mẫu hoạt động thật: **2D**, **3D**, **Ngầm**, **Mặt cắt**.
4. Mỗi con số, cảnh báo, kịch bản trên dashboard trỏ tới một đối tượng có thật trên 3D: bấm vào thì camera bay tới và đối tượng
   sáng lên; bấm đối tượng trên 3D thì bảng thông tin mở ra.
5. Số liệu vận hành tách khỏi giao diện, đi qua một lớp lấy dữ liệu duy nhất, để sau thay bằng nguồn thật (SCADA, IoT, ERP)
   mà không sửa component.

## 3. Không làm

- Kết nối nguồn vận hành thật (SCADA, IoT, camera, ERP, hợp đồng). Chỉ chừa chỗ nối.
- Đăng nhập, phân quyền, lưu thao tác người dùng, máy chủ ghi dữ liệu.
- Công cụ soạn sa bàn (đặt, dời, xoay công trình) của tinymap. Dữ liệu nhà và công trình sửa tại đây bằng script (mục 7.6, 7.7).
- Bố cục cho điện thoại, máy tính bảng. Màn đích là màn rộng phòng điều hành hoặc máy chiếu.
- Mô phỏng thuỷ lực, điện, khuếch tán có độ chính xác kỹ thuật. Các kịch bản là minh hoạ có logic đúng hướng (xem mục 7).
- Đưa lên mạng công khai. Bản demo chạy trên máy trình bày hoặc mạng nội bộ.

## 4. Phản mục tiêu (làm ra mà dính những điều này là hỏng)

- **Số mô phỏng trông như số thật.** Mọi màn có nhãn "Dữ liệu minh hoạ"; từng nhóm số mô phỏng trong bảng có thẻ "minh hoạ".
- **Gán điều tiêu cực mô phỏng cho doanh nghiệp có thật.** Tên khách thuê thật (lấy từ nguồn công khai) chỉ đi kèm thông tin
  công khai (tên, ngành, quốc gia). Công nợ, vi phạm, sự cố, quá hạn chỉ gắn cho khách thuê hư cấu, tên hư cấu rõ ràng.
- **Còn sót "Phú An Tây"** hay mã lô, tên đường, mã lộ điện của mẫu. Mọi mã lấy từ dữ liệu Sông Khoai.
- **Dashboard mâu thuẫn với 3D.** Ví dụ lô ghi "trống" mà trên 3D đã có nhà xưởng; van ghi "đóng" ở chỗ không có van; trạm
  quan trắc nằm giữa kênh.
- **3D "đẹp giả":** thêm nhà, đường, cây không có trong dữ liệu để cho giống ảnh mẫu. Chỗ chưa xây thì để trống.
- **Giật khi trình bày.** Dưới 30 khung hình/giây trên máy demo là hỏng.

## 5. Dữ liệu đang có và độ tin cậy

| Nguồn | Nội dung | Ghi chú |
|---|---|---|
| `data/du-an/songkhoai/lo.json` | 293 lô quy hoạch (mã, loại đất, mật độ, tầng cao, diện tích) | Từ PostGIS `kcnsongkhoai`, thật |
| `data/du-an/songkhoai/nen.json` | Ranh, tim đường, mép đường, mặt cắt ngang, mặt nước | Quy hoạch; phần nước không có thật đã đánh dấu ẩn trong `du-an.json` |
| `data/du-an/songkhoai/khao-sat.json` | Nhà xưởng khoanh trên ảnh vệ tinh: chân nhà, chiều cao ước, màu mái | Một số mục `can_khoanh_lai: true` |
| `data/du-an/songkhoai/cong-trinh.json` | Công trình đã đặt trên lô (mô hình + vị trí) | Phần lớn `nguon: demo-tu-dong` |
| `data/mo-hinh/` | 98 mô hình GLB + ảnh xem trước | Xưởng mẫu, trạm 110 kV, XLNT, cấp nước, trạm bơm, nhà điều hành |
| `data/du-an/songkhoai/ifc/goc/*.ifc` | 11 file Revit IFC4, 258 MB | Thiết kế hạ tầng, xem bảng dưới |
| `data/du-an/songkhoai/ifc/giao-thong-hien-trang.json` | Lòng đường hiện trạng, có cao độ | Đã duyệt bằng ảnh ở tinymap |
| `data/tiles/songkhoai/v18/` | 3D Tiles: `lo`, `duong-nuoc`, `cong-trinh`, `cay-den`, `mat-phang`, `tat-ca` | Bản đang dùng; chưa có ngầm, mặt đất phẳng |
| `models/*.glb` | 13 mẫu gốc + 2 bản toàn khu | `kcn_song_khoai_full/masterplan.glb` chưa đánh giá chất lượng |
| `sample_html/` | 11 màn mẫu + 11 ảnh nền | Chuẩn bố cục, không dùng số |

**IFC theo bộ môn** (đếm trực tiếp trong file):

| File | Đối tượng chính |
|---|---|
| 02_GiaoThong | 12 slab (1 mặt đường, 11 hè) |
| 02_CayXanh | 8.321 đối tượng, đo lại 2026-12-11: ~5.700 cây (vỉa hè 4.289, giao thông 729, `Fan Palm` 651) + 2.604 bụi (`LVF-PL-043`, cao 1,2 m) + vài thảm cỏ; chỉ 12 hình gốc dùng chung |
| 03_ThoatNuocMua | 1.822 proxy: cống, hố ga thăm/thu (`HoGaTham_TNM_D1000_…`), cửa xả (`CuaXa_D1000`) |
| 04_CapNuoc | 550 đoạn ống (`HDPE_DN225`…), 526 phụ kiện, 94 van; có `InvertElevation` |
| 04_HoDieuHoa_Kenh | 44 proxy: các kênh, trạm bơm |
| 05_CapNuocTaiSuDung | 434 đoạn ống, 296 phụ kiện, 159 van |
| 06_ThoatNuocThai | 612 đoạn ống, 548 proxy (hố ga `HG 1000x1000…`, `HG_D400_…`), 112 phụ kiện |
| 07_CapDienTrungThe | 712 đoạn máng cáp, 36 `RMU`, 15 `TBA` |
| 08_CapDienHaThe | 292 đoạn máng cáp |
| 09_ChieuSang | 1.281 đèn, 1.567 đoạn máng cáp |
| 10_ThongTinLienLac | 2.500 đoạn máng cáp, 310 hố ga `HoGa_TTLL` |

Đã kiểm ở tinymap (spec `2026-12-09-nguon-ifc-quy-hoach-design.md`): toạ độ IFC là VN-2000 TM3 kinh tuyến 107°45′, k = 0,9999,
7 tham số TT 973, lệch trung vị 0,00 m so với PostGIS; đơn vị mm; cao độ IFC là cao độ thật (mặt đường trung vị 2,13 m, dải
1,76–4,3 m). Chuỗi proj nằm trong `scripts/ifc/ifc_geo.py` của tinymap.

**Chưa kiểm** (người dựng phải kiểm ở đợt tương ứng, không được giả định): chất lượng hình học 10 file IFC còn lại; đường kính
và vật liệu có đọc được ở mọi đoạn ống hay chỉ nằm trong tên loại; mạng ống có nối liền thành đồ thị hay đứt; hai bản GLB toàn
khu trong `models/`.

**Thông tin công khai đã tra** (2026-12-11, các nguồn mâu thuẫn nhau ở vài số; ghi nguồn cạnh từng số trong
`du-lieu/cong-khai.json`):

- Chủ đầu tư: CTCP Đô thị Amata Hạ Long. Quy hoạch 714 ha, khoảng 470 ha đất công nghiệp, 5 giai đoạn.
- Điện: trạm 110 kV số 1 gồm 3 × 63 MVA (189 MVA); trạm số 2 theo quy hoạch.
- Cấp nước: 27.000 m³/ngày đêm (có nguồn ghi 20.000 nâng lên 27.000), nước thô từ hồ Yên Lập.
- XLNT số 1: nguồn ghi 12.000 m³/ngày thiết kế với 8.000 đang chạy; nguồn khác ghi 16.000 và 24.000. Dùng 12.000 / 8.000 và
  ghi rõ là số chưa đối chiếu.
- Khách thuê: 18–22 dự án FDI tuỳ nguồn; tên đã thấy trong nguồn: Jinko Solar, Autoliv. Danh sách đầy đủ phải tra thêm ở đợt 4.

## 6. Các hướng đã cân nhắc

| Hướng | Được | Mất | Kết luận |
|---|---|---|---|
| **A. Dự án mới tại `digitalTwin`, mang lõi từ tinymap sang** | Sạch; không vướng 11 file đang sửa dở và ràng buộc "một file HTML", "chỉ GET" của tinymap; phạm vi đúng một sản phẩm | Hai bản mã lõi tách nhau; sửa công trình vẫn ở tinymap | **Chủ dự án chọn** |
| B. Làm tiếp trong tinymap | Không nhân đôi mã, dùng luôn test và bộ dựng tile | Gánh ràng buộc cũ; digitalTwin chỉ còn là thư mục dữ liệu | Loại |
| C. CesiumJS | Địa cầu, địa hình, ảnh vệ tinh sẵn | Viết lại chọn lô, tô màu, xe chạy, ánh sáng | Loại |

## 7. Thiết kế

Các mục đánh dấu *(người viết quyết)* là lựa chọn của người viết tài liệu, chủ dự án chưa nói tới; sửa được.

### 7.1. Kiến trúc

```
IFC (Python, chạy tay) ─┐
lo/nen/khao-sat/cong-trinh ─┼─> bộ dựng tile (Node) ─> data/tiles/songkhoai/v<N>/  ─┐
mo-hinh GLB ────────────┘                                                            ├─> web tĩnh (three + React)
script sinh số liệu (Node, hạt giống cố định) ─> src/du-lieu/*.json ─────────────────┘
```

- **Web:** three 0.186.1, `3d-tiles-renderer` 0.5.4, React 18, ECharts 5 (import theo phần), esbuild. Giữ đúng phiên bản của
  tinymap để mã mang sang chạy ngay.
- **Mang từ tinymap sang** (chép, rồi sửa tại đây): `src/xem/` (trang xem, cầu nối, dashboard và 15 component), phần
  `src/scene/` và `src/saban/` mà trang xem dùng (`stage`, `traffic`, `basemap`, `imagery`, `proj`, `exposure`), bộ dựng tile
  `server/tiles/` cùng mã nó phụ thuộc, `scripts/ifc/`, và các test đi kèm. Không mang: app OSM, trang sa bàn, máy chủ ghi.
- *(người viết quyết)* **Một trang duy nhất** `index.html`, luôn ở chế độ Dashboard; bỏ chế độ Sa bàn và tham số
  `?che-do=`. Giữ `?phan-he=<mã>` để mở thẳng một màn.
- *(người viết quyết)* **Build ra nhiều file** (`dist/index.html` + JS/CSS tách, có chia theo màn) thay cho một file HTML.
  Máy chủ tĩnh nhỏ bằng Node phục vụ `dist/` và `data/tiles/`, `data/mo-hinh/`; không có API ghi.
- *(người viết quyết)* **Font Inter gói kèm** trong dự án, không gọi Google Fonts: demo phải chạy được khi không có mạng.
  Ảnh vệ tinh nền cần mạng; khi mất mạng, nền chuyển sang sơ đồ (đã có cơ chế ở tinymap).
- **Màn đích:** khung 2520×1080 co theo `min(vw/2520, vh/1080)` như tinymap; cửa sổ hẹp hơn 1600 px CSS hiện thông báo cần
  màn rộng.
- **Hiệu năng:** ≥ 30 khung hình/giây ở 2520×1080 trên máy có card đồ hoạ rời, khi bật đồng thời mặt đất và một mạng ngầm;
  khung hình đầu dưới 10 giây khi chạy tại chỗ; mỗi lá tile ≤ 8 MB.

### 7.2. Cảnh 3D sát thực tế

**Cao độ.** Hiện tile đặt mặt đất ở 0 (`sanNen = 0`, ghi là tạm). Thay bằng:

- Mốc: giữ quy ước của tinymap `y = z_thật − ifc.caoDoGoc` (`caoDoGoc = 2,1`), nên mọi lớp cũ không lệch.
- Mặt đường và hè: cao độ từng mảnh theo IFC giao thông (đã có ở `giao-thong-hien-trang.json`).
- Mặt lô: trước hết tìm lớp san nền / cao độ thiết kế trong PostGIS (`kcnsongkhoai`, schema `geogis`, các bảng tên chứa
  `cbkt`, `sannen`, `caodo`; chỉ đọc; chuỗi kết nối qua biến môi trường `PGURL`, không ghi vào file). Có thì dùng. Không có thì
  *(người viết quyết)* nội suy mặt lô từ cao độ mép đường IFC bao quanh lô, cộng bậc vỉa 0,15 m, và ghi nguồn là "nội suy".
- Mạng ngầm: đặt đúng cao độ IFC (đáy ống theo `InvertElevation` nơi có), nên nằm dưới mặt đất đúng độ sâu thiết kế.
- Kênh, hồ: đáy và mép theo `04_HoDieuHoa_Kenh.ifc` nơi có; nơi không có giữ như v18.

**Cây và đèn.** Thay cây, đèn ước tính bằng vị trí IFC: 2.604 cây và 1.281 đèn, dựng bằng instancing từ vài mẫu. Chỉ áp cho
tuyến đường đã làm hoặc đang làm theo `giao-thong-hien-trang.json`; tuyến chưa làm không trồng cây, không dựng đèn.

**Nhà xưởng và công trình.**

- Nhà theo `khao-sat.json`: chân nhà, chiều cao ước, màu mái thật; mục `can_khoanh_lai` phải khoanh lại theo ảnh trước khi dùng.
- Công trình đặc biệt dùng mô hình GLB đặt đúng lô: trạm 110 kV, XLNT số 1 (lô HT-04), nhà máy cấp nước, trạm bơm nước thô,
  nhà điều hành Amata, Tamagawa.
- Lô đã có nhà theo ảnh mà chưa có mô hình riêng: khối nhà theo chân khảo sát, mái dốc, màu mái theo ảnh. Không đặt "xưởng
  mẫu" vào lô mà ảnh cho thấy còn trống.
- *(người viết quyết)* Ảnh vệ tinh phủ lên mặt đất là nền mặc định; nền sơ đồ là lựa chọn thứ hai.

**Mạng ngầm.** Bảy lớp, mỗi bộ môn một lớp bật tắt riêng: thoát nước mưa, cấp nước, nước tái sử dụng, thoát nước thải, điện
trung thế, điện hạ thế + chiếu sáng, thông tin liên lạc.

- Pipeline: Python (IfcOpenShell, chạy tay ở máy dev) đọc IFC, đổi toạ độ, xuất hình học và một bảng thuộc tính cho từng đối
  tượng; Node gom thành 3D Tiles cùng định dạng các lớp sẵn có (mỗi đối tượng một mã, chọn được, tra được thuộc tính).
- Thuộc tính tối thiểu mỗi đối tượng: mã (GlobalId), bộ môn, loại (ống / van / hố ga / cửa xả / cống / RMU / TBA / đèn / hố
  ga TTLL), tên loại Revit, kích thước danh định đọc từ tên loại (`DN225`, `D1000`), cao độ đáy, chiều dài (ống).
- **Đồ thị mạng** cho cấp nước, tái sử dụng, thoát thải, thoát mưa: nút là van, hố ga, điểm nối; cạnh là đoạn ống. Xuất
  `mang-<bo-mon>.json`. Các kịch bản ở 7.4 chạy trên đồ thị này. Nếu IFC không nối liền, ghép các đầu ống cách nhau dưới một
  ngưỡng và báo cáo số chỗ phải ghép.
- Màu theo bộ môn, theo quy ước bản vẽ hạ tầng Việt Nam (cấp nước xanh dương, thoát thải nâu, thoát mưa xanh lục lam, điện đỏ,
  thông tin cam).

### 7.3. Chế độ nhìn

- **3D:** phối cảnh, như hiện có.
- **2D:** camera trực giao nhìn thẳng xuống, khoá xoay nghiêng; nhà hiện dạng chân nhà.
- **Ngầm:** mặt đất, lô, đường trong mờ còn khoảng 25 %; nhà ẩn hoặc chỉ còn viền; mạng ngầm của phân hệ đang xem sáng lên.
  Camera được phép xuống dưới mặt đất.
- **Mặt cắt:** người dùng bấm hai điểm trên mặt bằng; một mặt phẳng cắt đứng xoá phần phía trước, lộ lớp đất và ống cắt
  ngang. Bảng dưới hiện trắc dọc 2D của tuyến ống gần mặt cắt (cao độ đáy, hố ga, mặt đất), vẽ từ dữ liệu IFC.

Bốn nút này nằm cùng chỗ với mẫu và có mặt ở mọi màn.

### 7.4. Mười một màn

Bố cục và danh mục panel lấy theo file mẫu tương ứng trong `sample_html/`. Bảng dưới chỉ ghi phần gắn với đối tượng thật và
kịch bản tương tác; mọi thứ khác theo mẫu.

| # | Màn | Đối tượng thật trên 3D | Tương tác chính |
|---|---|---|---|
| 01 | Tổng quan | Tất cả; nhãn nổi tại trạm 110 kV, XLNT, cổng, điểm cảnh báo | Bấm cảnh báo → bay tới đối tượng và chuyển sang phân hệ liên quan. **Đã có ở tinymap**, thêm nhãn nổi |
| 02 | Đất đai & Quy hoạch | 293 lô | Tô màu theo trạng thái; lọc; chọn lô → chỉ tiêu thật + thương mại minh hoạ; kích thước cạnh lô vẽ trên 3D. **Đã có**, thêm kích thước cạnh và hạ tầng sẵn sàng tính từ mạng ngầm thật (khoảng cách lô tới ống, cáp gần nhất) |
| 03 | Khách hàng & Hợp đồng | Lô đã thuê | Danh sách khách thuê; chọn → bay tới lô; tô màu theo hạn hợp đồng, công nợ |
| 04 | Cấp điện | Trạm 110 kV (GLB), tuyến trung thế, 36 RMU, 15 TBA | Tô màu tuyến theo mức tải; chọn lộ → các TBA và lô được cấp sáng lên |
| 05 | Cấp nước | Mạng ống + 94 van, trạm bơm, nhà máy nước | **Mô phỏng cô lập:** chọn đoạn nghi rò → tìm trên đồ thị các van phải đóng → tô đoạn bị cô lập và các lô mất nước; trắc dọc đoạn ống |
| 06 | Thoát nước | Cống, hố ga, cửa xả, kênh, hồ điều hoà | **Mô phỏng mưa:** thanh thời gian; mực nước hố ga theo thời gian; vùng ngập tô trên mặt đất nơi cao độ thấp; mặt cắt hố ga với cao độ đáy và nắp thật |
| 07 | Xử lý nước thải | XLNT số 1 (GLB): từng bể, nhà là một nút chọn được | Sơ đồ quy trình trên mô hình; chọn bể → thông số; chất lượng đầu ra so giới hạn |
| 08 | Môi trường | Trạm quan trắc đặt tại vị trí hợp lý trên bản đồ thật | Bản đồ nhiệt PM2,5 phủ mặt đất (nội suy từ các trạm, lệch theo gió); hoa gió |
| 09 | An ninh & CCTV | Camera đặt tại cổng, nút giao, trạm; hàng rào theo ranh | Vùng phủ camera dạng hình nón trên 3D; chọn camera → khung hình là ảnh chụp từ chính cảnh 3D tại vị trí và hướng đó |
| 10 | Giao thông & Logistics | Mạng đường `mang-duong.json`, xe chạy (đã có), cổng | Tô mật độ theo đoạn đường; chọn xe → lộ trình tới lô đích tính trên mạng đường |
| 11 | Tài sản & Bảo trì | Mọi đối tượng IFC + công trình | Cây tài sản GIS → BIM → thiết bị; chọn nút → bay tới; số lượng tài sản đếm thật từ IFC; lệnh bảo trì minh hoạ |

*(người viết quyết)* Menu có mục "Báo cáo" như mẫu nhưng để mờ: mẫu không có màn này.

*(người viết quyết)* Nút nghiệp vụ của mẫu ("Tạo báo giá", "Giữ chỗ", "Tạo lệnh sửa chữa", "Báo cáo ca") bấm được và hiện
thông báo ngắn "Chức năng minh hoạ", không lưu gì.

### 7.5. Số liệu vận hành

- **Ba tầng**, hiện rõ trên giao diện: *thật* (đọc từ lô, IFC, tile), *công khai* (tra trên mạng, có nguồn), *minh hoạ* (sinh
  bằng script).
- `du-lieu/cong-khai.json`: từng số kèm URL nguồn và ngày tra. Công suất danh định (điện, nước, XLNT) lấy ở đây, nên các tỉ lệ
  phần trăm trên màn hình có mẫu số đúng.
- Số minh hoạ sinh bằng script Node, **hạt giống cố định**, đầu vào là đối tượng thật: danh sách lô và trạng thái xây dựng, đồ
  thị mạng, danh sách TBA, van, hố ga. Chạy lại ra đúng kết quả cũ. Quy tắc nhất quán:
  - lô có nhà trên 3D → "đã thuê"; lô chưa xây → "trống" hoặc "giữ chỗ"; lô `HT-…` → "hạ tầng";
  - tổng tiêu thụ của khách thuê cộng lại khớp số tổng ở KPI (điện, nước, nước thải), sai khác chính là "thất thoát";
  - cảnh báo ở màn Tổng quan chính là sự kiện ở màn phân hệ (cùng mã, cùng đối tượng, cùng giờ).
- *(người viết quyết)* **"Trực tiếp" là mô phỏng chạy trong trình duyệt:** đồng hồ theo giờ máy; các chỉ số dao động nhẹ quanh
  giá trị gốc theo hàm xác định của thời gian (không ngẫu nhiên, tải lại cùng phút ra cùng số). Có một **kịch bản demo** cố
  định gồm vài sự kiện nối nhau (rò rỉ cấp nước, lộ điện quá tải, mưa lớn, DO thấp ở XLNT, xe dừng sai chỗ) phát lại được từ
  đầu bằng một nút, để người trình bày chủ động.
- Component không đọc JSON trực tiếp; đi qua `layDuLieu(ten)` như tinymap. Thay nguồn thật sau này là thay đúng module đó.

### 7.6. Bổ sung sau vòng đọc của reviewer (đều là *người viết quyết*)

- **Mang mã tinymap theo working tree hiện tại**, không theo HEAD: tile v18 dựng bằng bản đang sửa dở, và `scripts/ifc/`,
  `layer-giao-thong.mjs` chưa commit. Việc đầu tiên của đợt 0 là chạy bộ test bên tinymap để biết test nào đang hỏng sẵn;
  tiêu chí "test mang sang đều qua" tính trên danh sách test đang qua ở đó.
- **Lộ điện:** IFC trung thế chỉ có 712 đoạn ống luồn cáp, 36 RMU, 15 TBA, không có mạch hay `IfcSystem`. Thư mục không có sơ
  đồ một sợi. Người dựng dựng thêm đồ thị điện từ liên thông hình học (trạm 110 kV → RMU → TBA), tự chia lộ theo nhánh từ trạm,
  mã lộ là minh hoạ và ghi rõ như vậy. TBA → lô: lô gần nhất.
- **Thoát nước mưa nặng hơn các mạng khác:** `03_ThoatNuocMua.ifc` toàn proxy, không có `IfcPipeSegment`, `InvertElevation`
  hay quan hệ nối port. Đồ thị và cao độ đáy/nắp hố ga phải suy từ hình học (hộp bao) và tên loại. Cấp nước và thoát thải có
  port và `IfcRelConnectsPorts` (1.100 và 1.206 quan hệ) nên dựng đồ thị từ đó. Tên `IfcDistributionSystem` trong IFC không
  đáng tin, không dùng làm ngữ nghĩa.
- **Thư viện mô hình:** `data/mo-hinh/` có 350 file GLB cho 98 mô hình (bản gốc và bản tối ưu); chỉ dùng file ghi trong
  `thu-vien.json`.
- **Sửa dữ liệu tại đây:** khác mục 3, việc khoanh lại nhà trong `khao-sat.json` làm ngay ở dự án này (script + ảnh vệ tinh,
  có ảnh chồng để chủ dự án duyệt), không quay về tinymap.

### 7.7. Chủ dự án đã chốt (2026-12-11, theo đề xuất của người viết)

Các điểm dưới đây thay cho mọi chỗ khác trong tài liệu nếu mâu thuẫn.

1. **Bỏ 60 xưởng mẫu tự điền** (`nguon: demo-tu-dong`, quy tắc `khop-lo`). Khoanh lại toàn bộ nhà theo ảnh vệ tinh ngay tại
   dự án này; chủ dự án duyệt bằng ảnh chồng trước khi đưa vào tile. Số lô "đã thuê" là số lô có nhà sau khi khoanh, dù ít hơn
   18–22 dự án công khai; không bù bằng nhà giả.
2. **Mạng ngầm có trạng thái thi công.** Mỗi đối tượng IFC nhận trạng thái theo đoạn đường phía trên trong
   `giao-thong-hien-trang.json`: `da-lam` / `hien-huu` → đã làm; `dang-lam` → đang làm; không có mảnh đường → chưa làm. Mặc
   định chỉ hiện phần đã làm. Công tắc **Quy hoạch** hiện thêm phần đang làm và chưa làm ở dạng mờ. Đồ thị mạng, mô phỏng, "hạ
   tầng sẵn sàng" của lô và số tài sản ở màn 11 chỉ tính phần đã làm (màn 11 ghi riêng số theo thiết kế).
3. **Công trình đặc biệt:** chủ dự án chưa có danh sách. Đầu đợt 2, người dựng đối chiếu ảnh vệ tinh từng lô `HT-…` và `CC-…`,
   lập bảng "có thật / đang xây / chưa có" kèm ảnh, chủ dự án duyệt rồi mới đặt mô hình. Trước khi có bảng đó, coi phần khoanh
   từ ảnh trong dữ liệu (trạm 110 kV ở HT-06, XLNT ở HT-01, trạm cấp nước HT-02, khu điều hành CC-01) là hiện trạng và phần
   `demo-tu-dong` là chưa có. Số thứ tự trạm ("số 1", "số 2") trên giao diện theo bảng đã duyệt, không theo tên mẫu GLB.
   Tamagawa và trạm bơm nước thô: chỉ đặt khi xác định được vị trí trên ảnh.
4. **Khách thuê trên dashboard toàn bộ là hư cấu** (tên hư cấu rõ ràng, ngành hợp với KCN). Tên doanh nghiệp thật chỉ xuất
   hiện ở mục giới thiệu KCN kèm nguồn, không gắn vào lô, không mang số liệu nào.
5. **Buổi demo:** chưa có máy, mạng, hạn chót cụ thể. Giả định: máy có card đồ hoạ rời, màn rộng hoặc máy chiếu, có thể không
   có mạng. Không tải sẵn ảnh vệ tinh; mất mạng thì rơi về nền sơ đồ, và nền sơ đồ phải đủ đẹp để demo. Thứ tự đợt giữ như
   mục 9.
6. **PostGIS:** không có chuỗi kết nối. Cao độ mặt lô nội suy từ mép đường IFC (mục 7.2), ghi nguồn "nội suy". Có `PGURL`
   sau này thì bổ sung bước dò lớp san nền.

### 7.8. Chủ dự án chốt thêm (2026-12-12)

Thay cho mọi chỗ khác trong tài liệu nếu mâu thuẫn; các điểm 1–3 sửa mục 4 và 7.7 như ghi từng điểm. Điểm 1 và 2 là chủ dự án
chốt; điểm 3 và 4 là đề xuất của người viết đi kèm câu hỏi phong cách (chủ dự án chỉ trả lời "A."), chưa được xác nhận riêng.

1. **Máy demo là MacBook M1 Pro, và phải mượt.** Thay giả định "máy có card đồ hoạ rời" ở 7.7 điểm 5 và ngưỡng "dưới 30 khung hình/giây"
   ở mục 4. Máy dev không có card rời (Intel UHD 630) nên số đo ở đây chỉ là cận dưới; chủ dự án tự đo trên M1 Pro theo đoạn mã ở
   `Readme.Md` (ngưỡng mượt ≥ 50 khung hình/giây). Màn Retina bị kẹp tỉ lệ điểm ảnh ở 1,5.
2. **Ưu tiên đẹp hơn chính xác, phong cách giống ảnh thật** (giờ mặc định 8:30, bóng mềm, sương, tông màu, nước phản chiếu trời, mái
   biến thể). Thay phản mục tiêu "3D đẹp giả" ở mục 4 trong phạm vi: ánh sáng, vật liệu và các thứ làm đẹp ở dưới (xưởng mẫu, cây ước
   tính) được phép; mô hình hạ tầng ngầm và cao độ vẫn đọc từ IFC.
3. **Đề xuất của người viết (chủ dự án chỉ chọn phong cách A; chưa xác nhận riêng điểm này): giữ 60 xưởng mẫu tự điền** (đảo 7.7 điểm 1; tắt được bằng cờ dựng `--khong-xuong-mau`). Số lô "đã thuê" trên dashboard vẫn là số
   minh hoạ.
4. **Đề xuất của người viết (chủ dự án chỉ chọn phong cách A; chưa xác nhận riêng điểm này): cây ước tính dọc mọi đường quy hoạch** (tắt bằng `--khong-cay-uoc-tinh`); cây trong lô chỉ ở lô có công trình. Thay quyết định
   cũ của đợt 1 "bỏ toàn bộ cây ước tính": cây IFC (đã làm / đang làm) vẫn là nguồn chính, cây ước tính chỉ bù dọc đường chưa có cây IFC.

### 7.9. Giao thông theo thiết kế, dải giữa theo ảnh (chủ dự án duyệt 2026-12-12)

Thay cho mọi chỗ khác trong tài liệu nếu mâu thuẫn (kể cả lớp "giao thông hiện trạng" đo trên ảnh của đợt 1).

Chủ dự án chốt:

1. **Bỏ hẳn xe chạy** khỏi cảnh, khỏi bảng lớp hiển thị và khỏi bản dựng tile (không còn `mang-duong.json`).
2. **Mặt đường dựng đủ theo thiết kế, kể cả đoạn chưa xây:** nguồn là các slab mặt đường (`Duong`) và hè (`Hè`) của
   `02_GiaoThong.ifc`, cao độ IFC. Lớp hiện trạng `ifc/giao-thong-hien-trang.json` không còn vẽ (vẫn dùng để gán trạng thái
   hạ tầng ngầm).
3. **Không vẽ đường từ nguồn khác IFC:** không đường làng, không OSM, không đoạn chỉ có trên ảnh. Đoạn tim quy hoạch nằm ngoài
   mặt IFC (đều ở ngoài ranh khu) để trống.
4. **Dải giữa trục chính theo ảnh vệ tinh:** giữ hào nước (`duAn.hienTrang.dai`, trừ `vungBoNuoc` và mặt ngã giao).
   4b. **Kênh quy hoạch dưới mặt đường IFC:** lô Sông, kênh (`phanLop` có `Songsuoi`) nằm ≥ 50 % dưới mặt đường IFC (chưa khoét) là dải giữa hai đường một chiều: vẽ nước (kể cả lô đang ẩn nước ở `hienTrang.nuocAn`), khoét khỏi mặt đường, bỏ cây trong kênh (chủ dự án báo khi duyệt v28, 2026-12-13), và lô cây xanh chuyên dụng (`Cayxanhchuyendung`) rộng ≥ 20 m (`RONG_HAO_CXCD`, bề rộng ước tính 4·diện tích / chu vi) dưới mặt đường IFC (chủ dự án, 2026-12-14): cùng xử lý như kênh (`loai: 'cxcd'`), nước thắng mảng xanh / cây trong viên thuốc.
   4c. Ngã giao trên trục có hào: mặc định có đường vượt hào; hộp `hienTrang.haoLien` cho hào liền (n4, chủ dự án gạch, 2026-12-13).
   4d. Đầu hào luôn bo nửa tròn bán kính = nửa bề rộng hào (chủ dự án, 2026-12-13): `src/saban/hao-bo-cong.js` thay mảnh hào bị cắt vuông/xiên (mặt ngã giao, `vungBoNuoc`, đầu tim) bằng "viên thuốc" dọc tim lệch tâm; đầu lùi cho khỏi hộp `vungBoNuoc`; kể cả kênh giữa đường (điểm 4b): viên thuốc trong phạm vi lô (`vienThuocKenh`), phần lô còn lại là mặt đường (chủ dự án, 2026-12-13). Quanh hào (hành lang ±12 m ngoài mép) không có nước nào khác ngoài hào (chủ dự án, 2026-12-14): `gonHao` = hành lang − hào đã bo tròn, trừ khỏi `plan.waters` / `nen.nuoc` / `osm0.waterAreas` và khỏi kênh giữa đường (phần đuôi là mặt đường).
   4e. Hào giữa đường nhánh liền mạch giữa các ngã giao (chủ dự án, 2026-12-14): trên cùng một tim đường nhánh (kể cả khi đường gồm nhiều tim quy hoạch nối đuôi nhau: `ghepTim` ghép hai tim có đầu mút cách ≤ 8 m, tiếp tuyến lệch ≤ 35° và điểm nối không trong / cách ≤ 2 m mặt ngã giao nào; ghép MỘT lần, dùng chung cho viên thuốc của từng lô — `vienThuocKenh` dựng trên tim ghép nên lô trải qua hai tim nối đuôi vẫn được phủ hết chiều dài, đầu tròn ở hai đầu lô, không chỉ nửa theo tim gần trọng tâm — và cho nối hào), hai viên thuốc kênh giữa liên tiếp (lệch tâm ngang ≤ 6 m) cách nhau khe dọc tim < `KHE_NOI_TOI_DA = 120` m và trong khe KHÔNG có mặt ngã giao (`M.osm.junctions`, `ring` / `rings`, nới 2 m) → nối thành MỘT viên thuốc liên tục (`noiKenhLienTiep` trong `src/saban/hao-bo-cong.js`: hợp hai viên + dải nối bề rộng nội suy; chỉ hai đầu ngoài cùng bo tròn; mục `loai: 'noi'`, `rings` = lô gốc + khe); khe có ngã giao giữ hai đầu tròn (xe qua được); hào trục chính không đổi, hành lang ±12 m (`gonHao`) vẫn áp sau cùng. Nước khe thêm như nước kênh ẩn, khe khoét khỏi mặt đường, mảng xanh / cây trong khe bỏ; `meta.giaoThong.kenhNoi` = số khe đã nối.

Người viết đề xuất, chủ dự án duyệt ("ok"):

5. Slab mặt đường IFC phủ kín cả hành lang (không có mép trong), nên khoét bỏ phần trùng hào nước và phần trùng dải phân cách cỏ
   dựng từ mép đường quy hoạch (`nen.longDuong`).
6. Cây, bụi, cột đèn IFC hiện ở **mọi** trạng thái (đã làm, đang làm, chưa làm), trừ: mọi đối tượng nằm trong mặt nước; cây và
   bụi nằm trên mặt đường (sau khi khoét). Cây trên hè giữ.
7. Chế độ Ngầm mặc định **bật** "Hiện phần theo quy hoạch" (vẫn tắt được).
8. Cây ước tính dọc đường chỉ bù đoạn không có cây IFC: bỏ cây ước tính cách cây / bụi IFC < 25 m; cũng bỏ nếu nằm trong nước hoặc
   trên mặt đường.

Không làm trong đợt này: vạch kẻ đường, đèn tín hiệu, sửa hình nút giao.

### 7.10. Đợt 2 rút gọn: công trình đặc biệt, nhãn nổi, so ảnh vệ tinh (chủ dự án duyệt 2026-12-14)

Thay hàng "Đợt 2" ở mục 9. Mục đích: cảnh đủ "đọc được" khi demo cho khách hạ tầng mà không phải bấm.

Chủ dự án chốt: làm theo đề xuất của người viết ("theo đề xuất của bạn", rồi "ok" cho thiết kế dưới đây).

**Không làm:** khoanh lại nhà theo ảnh, bỏ xưởng mẫu (giữ 60 xưởng mẫu, đảo 7.8 điểm 3 thành quyết định); tên doanh nghiệp
thuê trên nhãn (đợt 4, màn Khách hàng).

1. **Bảng công trình đặc biệt.** Tệp dữ liệu `data/du-an/<id>/cong-trinh-dac-biet.json` (không vào git) + bảng tóm tắt trong
   `Readme.Md` để chủ dự án duyệt. Một dòng mỗi lô hạ tầng / dịch vụ (`phanLop` HTKT_Hatangkhac, Dichvu) và sân bóng CX-08:
   mã lô, tên hiển thị, công năng (`xlnt` | `dien` | `cap-nuoc` | `ho-dieu-hoa` | `dieu-hanh` | `dich-vu` | `the-thao` | `khac`),
   mô hình (id thư viện hoặc null), nguồn (`hien-trang` khi công trình có trên ảnh vệ tinh, `minh-hoa` khi chỉ là đặt mẫu).
   Sông Khoai: 8 lô đã có mô hình (HT-01, 02, 04, 06, 07, 08, CC-01, CX-08) lấy tên từ `cong-trinh.json`; 4 lô chưa có
   (HT-03, HT-05, CC-02, CC-03): người viết đặt tên theo loại đất và gán mô hình mẫu phù hợp có sẵn trong thư viện nếu có
   (nguồn `minh-hoa`), chủ dự án sửa trên bảng.
2. **Nhãn nổi** trên cảnh 3D: phần tử HTML phủ trên canvas, mỗi khung hình chiếu toạ độ 3D → màn hình (không vẽ chữ thành vật
   thể 3D, không nướng vào tile). Kiểu ghim như mẫu `sample_html/01-TongQuan.html`: chấm tròn trên que + chữ.
   - Luôn hiện: tên 12 công trình đặc biệt (màu chấm theo công năng), "Cổng chính", tên trục chính.
   - Chỉ khi camera gần (khoảng cách camera–điểm < 800 m): mã lô công nghiệp (CN-…), tại điểm trong lô.
   - Ẩn nhãn nằm sau camera / ngoài khung; nhãn chồng nhau → giữ nhãn ưu tiên cao (công trình > trục > lô), ẩn nhãn kia.
   - Bấm nhãn → bay tới và chọn đối tượng (công trình → lô của nó; lô → chọn lô như bấm lô).
   - Công tắc "Nhãn" trong "Lớp hiển thị", mặc định bật. Chế độ Ngầm / Mặt cắt: chỉ nhãn công trình.
   - Hiệu năng: tụt khung hình/giây ≤ 5 % so với tắt nhãn (đo bằng `scripts/do-hieu-nang/fps3.mjs`).
3. **So ảnh vệ tinh**: script chụp 6 vị trí cố định; mỗi vị trí hai ảnh cùng góc (cảnh 3D đầy đủ; chỉ nền ảnh vệ tinh, ẩn tile)
   ghép vào `tests/out/so-anh.html` cho chủ dự án duyệt.

**Xong khi:** chủ dự án duyệt bảng công trình đặc biệt và 6 cặp ảnh; e2e có phần kiểm nhãn (hiện, ẩn khi tắt, bấm nhãn bay tới).

### 7.11. Lấp 17 lô xây dựng trống (chủ dự án chọn C rồi "đặt công trình cho cả 17 lô", 2026-12-14)

Mục đích: mọi lô xây dựng (CN, HT, CC) đều có công trình 3D; 17 lô đang trống được đặt mô hình khớp lô, có ghi chú hiện trạng.

Cách làm: mang (chép, không sửa nguồn) đường ống "mẫu khớp lô" của tinymap sang `scripts/lap-lo/`: cắt mẫu GLB theo lô (lõi giữ
nguyên; sân, rào, cây, đường nội bộ dựng lại theo lô; mặt tiền ra đường). Một script ghi thẳng vào `data/` (không qua HTTP): sinh GLB
khớp lô, thêm mẫu vào `mo-hinh/thu-vien.json`, thêm chỗ đặt vào `du-an/<id>/cong-trinh.json` (rev tăng), bổ sung `hienTrang` vào bảng
công trình đặc biệt; rồi dựng tile. Thẻ thông tin lô hiện "Hiện trạng" cho lô minh hoạ.

Ràng buộc chung:

- Thư mục tinymap chỉ đọc. `data/` không vào git; trước khi ghi `cong-trinh.json` / `thu-vien.json` phải chép bản lưu
  `*.bak-2026-12-14.json` (không ghi đè bản lưu đã có); dựng tile luôn `--giu 30`; không xoá bản cũ.
- Chỗ đặt có định dạng giống 60 xưởng mẫu: tên "<mẫu gốc> — <mã lô>", trạng thái `da-dat`, xoay 0, tỉ lệ 1, gắn đúng một lô,
  `thuocTinh` gồm `nguon: 'demo-tu-dong'`, quy tắc, `thayLo: true`, mã lô, mẫu gốc, xoay / tỉ lệ mẫu, đáy, `hienTrang`. Mẫu thư viện
  loại `cong-trinh`, hệ số 1, tệp GLB lưu theo băm sha256 trong `data/mo-hinh/`.
- `hienTrang` nhận hai giá trị: `da-san-lap` (đất đã san lấp, trống) hoặc `chua-gpmb` (đầm nuôi / làng / rừng, chưa giải phóng mặt bằng).
- 17 lô và hiện trạng (đã xem ảnh vệ tinh, 2026-12-14):
  - `da-san-lap` (8): CN-L-03, CN-L-04, CN-M-03, CN-M-07, CN-S-09, CN-S-10, CN-S-11, CN-S-12.
  - `chua-gpmb` (9): CN-XL-01, CN-XL-02, CN-XL-03, CN-XL-04, CN-L-01, HT-03, HT-05, CC-02, CC-03.
- Chọn mẫu: lô CN dùng "Xưởng mẫu <hạng theo mã>", không vừa thì hạng nhỏ hơn (như `factoryClassesFor` của tinymap); HT-03 dùng
  "Trạm bơm nước thô"; HT-05 dùng "Trạm cấp nước sạch"; CC-02, CC-03 dùng "Nhà điều hành Amata" (khối dịch vụ). Không vừa ở tỉ lệ
  tối thiểu 0,5 thì báo lô đó, không bỏ im lặng.
- Lô lớn (CN-XL-01, CN-XL-02 chỉ lấp 59–63 % hình chữ nhật bao): một GLB khớp lô là đủ, không cần nhiều xưởng mỗi lô.
- Chạy lại script lần hai không nhân đôi chỗ đặt / mẫu (tất định, bỏ qua lô đã có chỗ đặt); không đụng chỗ đặt và mẫu hiện có.
- Công trình trên lô nâng theo cao độ lô như các xưởng khác. Thẻ "Hiện trạng" chỉ hiện cho lô có `hienTrang`. Nhãn công trình đặc
  biệt của HT-03, HT-05, CC-02, CC-03 giữ tên trong bảng (chủ dự án sửa được), không đổi sang tên mẫu.

## 8. Kiểm thử

- Test đơn vị (Node, không cần trình duyệt) cho: hàm thuần của từng màn, script sinh số liệu (tính nhất quán ở 7.5), đồ thị
  mạng và thuật toán cô lập van, đổi toạ độ IFC (điểm đã biết), đọc thuộc tính IFC.
- Tile dựng xong phải qua `3d-tiles-validator`.
- E2E Playwright: mở từng màn trong 11 màn, chụp ảnh, kiểm không có `undefined` / `NaN` / "Phú An Tây", kiểm bốn chế độ nhìn
  đổi được, kiểm một lượt chọn đối tượng và bay tới ở mỗi màn.
- So ảnh với mẫu bằng mắt: mỗi màn một ảnh đặt cạnh ảnh mẫu tương ứng, chủ dự án duyệt.

## 9. Chia đợt

Mỗi đợt kết thúc bằng một bản chạy được và trình cho chủ dự án xem. Mỗi đợt có kế hoạch riêng.

| Đợt | Nội dung | Xong khi |
|---|---|---|
| 0 | Khung dự án: mang mã sang, build mới, máy chủ tĩnh, một trang; hai màn sẵn có (01, 02) chạy trên `data/tiles` v18; menu đủ 11 mục; test mang sang đều qua | Mở `index.html` thấy Sông Khoai 3D với màn Tổng quan và Đất đai |
| 1 — **xong 2026-12-12** | IFC → 7 lớp ngầm + thuộc tính + đồ thị mạng; cây, đèn theo IFC; cao độ mặt đất; bốn chế độ nhìn | Bật Ngầm thấy đủ 7 mạng đúng vị trí dưới đường; chọn một ống ra thuộc tính; mặt cắt cho trắc dọc |
| 2 | Bỏ xưởng tự điền, khoanh lại nhà theo ảnh; bảng công trình đặc biệt được duyệt; nhãn nổi; rà cảnh so ảnh vệ tinh | Ảnh chụp cảnh đặt cạnh ảnh vệ tinh ở 6 vị trí được chủ dự án duyệt |
| 3 | Màn 04 Cấp điện, 05 Cấp nước, 06 Thoát nước, 07 XLNT + số liệu công khai | Kịch bản cô lập van và mô phỏng mưa chạy trên mạng thật |
| 4 | Màn 03 Khách hàng, 08 Môi trường, 09 An ninh, 10 Giao thông, 11 Tài sản; hoàn thiện 01, 02 | Đủ 11 màn |
| 5 | Kịch bản demo, mô phỏng "trực tiếp", hiệu năng, E2E đủ 11 màn, hướng dẫn chạy | Chạy trọn kịch bản demo không lỗi trên máy trình bày |

Đợt 1 là đợt rủi ro nhất (chất lượng IFC chưa kiểm), nên làm ngay sau khung. **Đã xong** (tile v26, e2e H–N qua; từ đợt sửa giao thông dưới đây, bản hiện hành là v28; số đo hiệu năng và giới hạn ở `Readme.Md`).

Đợt 2 rút gọn (mục 7.10) **đã xong 2026-12-14**: tile **v42** có bảng công trình đặc biệt và nhãn nổi (102 nhãn, tụt khung hình/giây 0,4 % so với tắt nhãn), ảnh so cảnh dựng với ảnh vệ tinh ở 6 vị trí (`node scripts/so-anh/chup.mjs`, chờ chủ dự án duyệt); khoanh lại nhà xưởng theo ảnh để đợt sau.

Lấp 17 lô xây dựng trống (mục 7.11) **đã xong 2026-12-14**: tile **v43** có thêm 17 công trình minh hoạ khớp lô (8 lô đất đã san lấp, 9 lô chưa giải phóng mặt bằng); thẻ thông tin lô hiện nhóm "Hiện trạng" (đọc `<bản>/hien-trang-lo.json` do publish ghi); bảng công trình đặc biệt có cột `hienTrang` tuỳ chọn cho HT-03, HT-05, CC-02, CC-03 (tên giữ nguyên); 12 ảnh `tests/out/lap-lo-<mã>-{nghieng,xuong}.png` (`node scripts/lap-lo/chup.mjs`) chờ chủ dự án duyệt.

Hồ sơ tài sản hạ tầng + trình xem BIM 360° (spec `2026-12-15-ho-so-tai-san-design.md`) **đã xong 2026-12-15**: tile **v49** có `tai-san/` (16.955 mục, hồ sơ bảo trì minh hoạ) và `bim/` (97 GLB, 1,6 MB); thẻ tài sản, khung BIM, màn 11 Tài sản & Bảo trì; e2e phần P; 6 ảnh khung BIM (`node scripts/tai-san/chup-bim.mjs`) chờ chủ dự án duyệt.

Đợt sửa giao thông theo thiết kế (mục 7.9) **đã xong 2026-12-13**: tile **v28**, mặt đường + hè theo `02_GiaoThong.ifc`, cây / bụi / đèn IFC bỏ trong nước và trên đường, bỏ xe chạy, sửa lệch toạ độ IFC 0,54 % (hệ cục bộ Python = hệ ellipsoid của cảnh); `scripts/do-giao-thong/kiem.mjs` đạt.

## 10. Ràng buộc

- Node ≥ 22; Python 3.12 chỉ ở máy dev (`ifcopenshell`, `pyproj`, `shapely`, `numpy`, `trimesh`), chạy được trên Windows, UTF-8.
- `data/` (504 MB) và IFC gốc không đưa vào git. Mật khẩu PostGIS không ghi vào bất kỳ file nào.
- PostGIS chỉ đọc.
- Thư mục chưa là kho git; khởi tạo git ở đợt 0.

## 11. Để người dựng quyết

Cách chia tile và mức đơn giản hoá hình học ống; cách ghép đầu ống thành đồ thị và ngưỡng ghép; quản trạng thái React; chia
CSS; tên file và component; hiệu ứng camera; công thức dao động của số "trực tiếp"; vị trí cụ thể của trạm quan trắc và camera
(miễn hợp lý trên bản đồ thật); chi tiết thuật toán vùng ngập và bản đồ nhiệt (miễn đúng hướng: chỗ thấp ngập trước, khói bay
theo gió).

## 12. Rủi ro

- **IFC chưa kiểm ngoài lớp giao thông.** Proxy không có ngữ nghĩa ngoài tên; ống có thể không nối liền. Giảm thiểu: đầu đợt 1
  làm một bước khảo sát từng file và báo lại trước khi dựng tiếp.
- **Dung lượng.** 258 MB IFC có thể ra hàng trăm nghìn tam giác mỗi lớp. Giảm thiểu: thay ống bằng hình trụ dựng lại từ trục
  và đường kính, instancing cho hố ga, đèn, cây.
- **Cao độ lô** có thể không có nguồn; khi đó là nội suy và phải ghi rõ.
- **Thông tin công khai mâu thuẫn** (công suất XLNT 12.000 / 16.000 / 24.000). Ghi nguồn; chủ dự án hoặc Amata chốt sau.
- **Hai bản mã lõi** (tinymap và đây) sẽ lệch dần. Chấp nhận theo hướng A.
- **Ảnh vệ tinh cần mạng** lúc demo.
