# Máy chủ 3D — Thiết kế

Ngày: 2026-12-23. Trạng thái: **đợt 1 và đợt 2 xong, đang chạy trên server 105** (2026-12-23, kết quả ở mục 17, 18); đợt 3–4 duyệt khi tới. Thay cho đợt B, C, D của `2026-12-22-quan-tri-du-lieu-design.md`; đợt A (v54) đã chạy.
Bản phác thảo bấm thử được: `docs/phac-thao-may-chu-3d.html`.

## 1. Mục tiêu

Một trang máy chủ như GeoServer (2D) hoặc Cesium ion: thả dữ liệu vào, máy tự xử lý thành lớp 3D tải nhanh, xem trước, công bố, lấy địa chỉ dùng trong
trang web. Không cần lập trình viên hay AI cho việc thêm và sửa lớp thông thường.

Chủ dự án đã chốt (2026-12-22, 23):

1. Trang riêng kiểu GeoServer / Cesium ion, chạy trên server 105, đích là trang web tải nhanh.
2. Phải hợp cả với cỡ thành phố, không chỉ Sông Khoai.
3. **Kết hợp nhiều phương án** chia và hiển thị; máy tự chọn, và người dùng **chọn tay được** khi không muốn tự động.

Các mục còn lại là lựa chọn của người viết, sửa được.

## 2. Số đo làm căn cứ

### 2.1. Thành phố giả 1.000.000 nhà, 36 × 36 km

| | Cách của v54 | Cấu trúc trong tài liệu này |
|---|---|---|
| Mở cả thành phố | chưa xong sau 121 s, 9.725 yêu cầu | 0,7 s, 3–4 yêu cầu, dưới 1 MB |
| Một quận / khu phố / quận khác cách 12 km | không đo được | 1,0–1,3 s / 0,5–0,6 s / 0,6 s, 60 khung/s |
| Dựng | 87 s, 2,5 GB RAM, 10.609 tệp | 27 s, 0,9 GB (6 luồng) hoặc 38 s, 0,4 GB (2 luồng), 1.084 tệp; ảnh từ trên thêm 32 s |
| Sửa một nhà | dựng lại cả lớp | dựng lại một ô và mục lục: dưới 0,1 s |
| Tra cứu | 1,1 GB RAM | 60 MB RAM; vùng 400 m 35 ms, theo khoá 0,04 ms |

Nhà là khối hộp, không ảnh bề mặt, không địa hình. Máy i5-10400F, RTX 3050, mạng giả lập trễ 30 ms, 50 Mbps. Sửa một nhà chưa gồm nén, kiểm và cập
nhật ảnh nhìn xa.

### 2.2. Không phương án nào thắng mọi lớp

Dựng 6 phương án cho từng lớp thật, chấm ở ba tầm nhìn. "Thấy" là phần của lớp hiện đủ rõ trên màn hình, tính theo cỡ đối tượng.

| Lớp | Máy chọn | Nhìn toàn khu | Phương án khác ở cùng tầm nhìn |
|---|---|---|---|
| 7 mạng ngầm | Lưới + nét từ xa | 4–14 KB, thấy 85–100 % | Lưới: 259–1.008 KB, thấy 0–19 % (riêng thoát mưa 65 %) |
| Lô đất, thiết bị | Một tệp | 36 KB và 29 KB, 1 yêu cầu | Lưới: 6–7 yêu cầu |
| Cây và đèn | Lặp mẫu | 457 KB | Hình riêng từng cây: 2.124 KB |
| Thành phố 1 triệu nhà | Lưới + ảnh từ trên | 339 KB | Lưới: 114 MB, 9.888 yêu cầu |

Với thành phố, "Vật to trước + ảnh từ trên" nhanh gần bằng (quận: 1,3 s so với 1,0 s) nhưng **nhà cao tầng nổi khối từ xa**. Máy đo được tốc độ và độ
thấy, không đo được đẹp. Đó là lý do phải cho chọn tay.

### 2.3. So với hai bộ dữ liệu quốc gia công khai

Cùng trình xem, cùng tầm nhìn. Thành phố của mình là nhà giả nên nhẹ hơn nhà thật; hàng cuối mới là cùng dữ liệu.

| | PLATEAU (Nhật, Tokyo) | 3DBAG (Hà Lan, Amsterdam) | Cấu trúc này |
|---|---|---|---|
| Nhìn 46 km | 118,8 MB | 13,6 MB, chỉ hiện vài mảng rời | dưới 1 MB, thấy đủ |
| Nhìn 9 km | hơn 1 GB, sau 111 s chưa xong | 43,5 MB | 3,5–4,8 MB |
| 14.718 nhà thật của 3DBAG | — | 681 byte mỗi nhà | 185 byte mỗi nhà, giữ đủ 42 cột |

Bộ ghi tệp của v54 nặng hơn 3DBAG (567 byte mỗi nhà) vì gửi pháp tuyến. Vật có mặt phẳng thì trình xem tự tính được: **không ghi pháp tuyến**, hình không
đổi, 7 mạng ngầm của Sông Khoai giảm từ 2.393 xuống 1.131 KB. Vật có mặt cong (mô hình GLB) vẫn giữ.

Script và số thô: `tests/out/thu-nghiem-thanh-pho/`, `thu-nghiem-phuong-an/`, `thu-nghiem-so-sanh/` trong `tests/out/` (không nằm trong git).

### 2.4. So về cách làm

Hà Lan và Nhật: đọc thẳng mục lục và ô của bộ dữ liệu công khai (script `cau-truc.mjs`, `plateau-muc.mjs` trong `tests/out/thu-nghiem-so-sanh/`). Các bên khác: theo tài liệu
của họ. Chưa xem được bên trong Google 3D Tiles, Cesium ion, ArcGIS vì cần tài khoản.

| Bên | Chia ô và nhìn xa | Ai chọn cách làm | Khi dữ liệu đổi |
|---|---|---|---|
| 3DBAG | Lưới nhiều cỡ (0,6–19 km); chỉ ô lá có hình, các ô trên rỗng nên từ xa gần như không thấy gì ([tyler](https://github.com/3DGI/tyler)) | Cố định trong công cụ | Ra cả bộ mới theo đợt |
| PLATEAU | Ô trên giữ vài nhà to nhất (Chiyoda: 97 trên 12.558), lại gần thì thay bằng toàn bộ | Cố định trong công cụ | Ra cả bộ mới theo năm |
| Cesium | Vật quan trọng nhất ở ô gốc, lại gần thêm dần ([2015](https://cesium.com/blog/2015/08/10/introducing-3d-tiles/)) | ion: chọn loại dữ liệu, nén, ảnh bề mặt, bám địa hình; không có mục chọn cách chia ô ([tài liệu](https://cesium.com/learn/3d-tiling/tiler-data-formats/)) | Tải tệp mới lên, ra một bộ mới; giữ phiên bản mới chỉ có cho BIM/CAD ([tài liệu](https://cesium.com/learn/bim-cad/bim-cad-versions/)) |
| Mapbox (2D) | Theo mức thu phóng; ô quá cỡ thì bỏ bớt theo thứ tự người dùng đặt ([recipe](https://docs.mapbox.com/mapbox-tiling-service/recipe-specification/vector/)) | Người dùng tự viết luật | Gửi phần thay đổi, không làm lại cả bộ ([tài liệu](https://docs.mapbox.com/mapbox-tiling-service/guides/incremental-updates/)) |
| Esri | Cây ô, mỗi ô có ngưỡng hiển thị | Theo loại lớp | Sửa được thuộc tính và hình dạng 3D (trong ArcGIS Pro); chỉ dựng lại phần bị ảnh hưởng, thỉnh thoảng phải dựng lại cả bộ. Lớp không gắn lớp đối tượng thì thay cả lớp, giữ bản cũ để quay lại ([tài liệu](https://doc.esri.com/en/arcgis-online/latest/manage-data/manage-hosted-scene-layers.html)) |
| GeoServer | Bản đồ 2D. Phần 3D là mô-đun cộng đồng, chỉ phát lại bộ ô đã dựng sẵn ở nơi khác ([tài liệu](https://docs.geoserver.org/main/en/user/community/ogc-api/3dgeovolumes/index.html)) | Người dùng đặt kiểu vẽ | 2D vẽ thẳng từ dữ liệu; 3D phải dựng lại ở nơi khác |
| Máy chủ này | Lưới (như 3DBAG), vật to trước (như Cesium), một tệp; nhìn xa bằng nét hoặc ảnh từ trên | Máy đo sáu phương án rồi chọn, người dùng đổi được | Chỉ dựng lại ô chứa đối tượng, giữ phiên bản từng lớp |

Từng mảnh đều đã có người làm; phần khác là ghép chúng lại, đo cả tốc độ lẫn **độ thấy** rồi mới chọn cho từng lớp.

Đề xuất học thêm, chưa duyệt: (1) cột **độ ưu tiên** do người dùng đặt, để vật nhỏ mà quan trọng (trụ cứu hoả, camera) cũng hiện từ xa; hiện chỉ xếp theo cỡ. (2) Hẹn giờ
dựng lại cả lớp vào ban đêm khi đã sửa nhiều, như Esri.

## 3. Khái niệm

| Tên | Là gì |
|---|---|
| **Dự án** | Một khu hoặc một thành phố. Có tên, gốc toạ độ, hệ toạ độ mặc định, danh sách lớp |
| **Lớp** | Một loại đối tượng: cấp nước, nhà, camera. Có nguồn, cách hiển thị, phương án, mức tự động |
| **Kho đối tượng** | Mọi đối tượng của một lớp, trong một tệp SQLite: khoá, hình, thuộc tính, cỡ, ô chứa nó |
| **Phương án** | Cách chia ô, cách nhìn từ xa, cách vẽ (mục 5) |
| **Ô** | Một tệp hình. Tên tệp là mã băm nội dung, nên ô không đổi thì tên không đổi |
| **Bản của lớp** | Một mục lục trỏ tới các ô. Các bản dùng chung ô giống nhau |
| **Bản đồ đang dùng** | Con trỏ của dự án: mỗi lớp đang dùng bản nào |

Điểm khác lớn nhất so với v54: **phiên bản theo từng lớp**, không phải cả khu. Sửa một ống thì chỉ lớp đó có bản mới, và người xem chỉ tải lại ô đã đổi cùng
mục lục của lớp.

## 4. Lưu trữ và địa chỉ

```
data/kho/<dự án>/
  du-an.json                tên, gốc toạ độ, mặt phẳng hay mặt đất cong
  hien-hanh.json            { so: 12, lop: { "cap-nuoc": 3, … }, địa chỉ mục lục, gói tải một lượt }
  nhap.json                 như trên nhưng tính cả bản nháp, để xem thử (TWIN_NHAP=1)
  lich-su.jsonl             ai làm gì, lúc nào
  goi/, danh-muc/           gói tải một lượt; danh mục lớp để tra cứu
  lop/<lớp>/
    lop.json                tên, nhóm, màu, cột, phương án, mức tự động
    kho.db                  kho đang sửa
    ban/3.json              bản 3: phương án, bảng chấm, cây ô, tạo từ bản nào
    ban/3.db                kho chỉ đọc của bản 3, cho tra cứu công khai
    o/ab/ab12….glb          ô (kèm .br)
    muc-luc/cd/cd34….json   mục lục 3D Tiles (kèm .br)
    thay-doi/…json          hồ sơ các đối tượng đã sửa, đè lên hồ sơ của bản dựng
```

| Địa chỉ | Bộ nhớ đệm |
|---|---|
| `/3d/<dự án>/meta.json`: như v54, thêm mục `kho` (địa chỉ mục lục, gói của từng lớp) | hỏi lại mỗi lần mở |
| `/3d/<dự án>/lop/<lớp>/muc-luc/…`, `/o/…`, `/goi/…` | giữ một năm |
| `/ogc/<dự án>/collections/<lớp>/items` | như v54, đọc `ban/<n>.db` |

- **Công bố lớp:** ghi `ban/<n>.db`, rồi đổi `hien-hanh.json` kiểu nguyên tử. **Quay lại:** đổi số bản của lớp đó.
- **Dọn:** giữ 5 bản gần nhất mỗi lớp, bản đang dùng, bản ghim. Ô không còn bản nào trỏ tới thì xoá.
- Kho dùng `node:sqlite` có sẵn của Node, không thêm máy chủ cơ sở dữ liệu. Bản SQLite này không có R-tree, nên tìm theo vùng đi qua cây ô.

## 5. Phương án

### 5.1. Ba phần ghép lại

| Phần | Lựa chọn |
|---|---|
| Chia ô | `mot-tep` · `luoi` (lưới đều, gộp ô nhẹ) · `to-truoc` (vật to ở ô trên, mỗi ô có trần số lượng) |
| Nhìn từ xa | `khong` · `net` (đường tim) · `anh` (ảnh nhìn từ trên) · `khoi-gon` (mô hình rút gọn) |
| Cách vẽ | `rieng` · `lap-mau` (một mẫu, nhiều vị trí) · `mo-hinh` (tệp GLB có sẵn) |

Giao diện chỉ hiện các tổ hợp có tên:

| Tên | Tổ hợp | Hợp với |
|---|---|---|
| Một tệp | `mot-tep` | Lớp nhỏ |
| Lưới + nét từ xa | `luoi` + `net` | Ống, cáp, đường |
| Lưới + ảnh từ trên | `luoi` + `anh` | Nhiều vật dày đặc |
| Vật to trước + ảnh từ trên | `to-truoc` + `anh` | Thành phố, cần thấy nhà cao tầng nổi khối |
| Lặp mẫu | `luoi` + `lap-mau` | Cây, đèn, camera |
| Mô hình nhiều mức | `luoi` + `khoi-gon` + `mo-hinh` | Nhà xưởng, trạm có mô hình chi tiết |

"Lưới" và "Vật to trước" không kèm mức nhìn xa vẫn chọn được, để so sánh. Người rành có mục nâng cao: trần KB và số đối tượng mỗi ô, cạnh ô, khoảng cách
đổi mức.

### 5.2. Máy tự chọn thế nào

1. Lấy các phương án hợp với loại hình (điểm, đường, vùng, mô hình).
2. Dựng thử bốn ô (nặng, khá, vừa, nhẹ) để biết mỗi đơn vị ước lượng nặng bao nhiêu KB thật, rồi lập cây ô của từng phương án. Dưới 20.000 đối tượng thì tính
   độ thấy bằng hình thật, nhiều hơn thì bằng hộp bao. Một mạng ngầm mất khoảng 1 giây, một triệu nhà 10 giây.
3. Chấm ở ba tầm nhìn (toàn khu, vừa, gần) trên chính cây ô sẽ công bố: số yêu cầu, KB kể cả mục lục, độ thấy.
4. **Loại phương án có độ thấy dưới 90 %** của phương án thấy rõ nhất ở bất kỳ tầm nào. Thiếu bước này máy sẽ chọn phương án nhẹ nhất vì nó không hiện gì.
5. Ước tính thời gian: `0,03 × (1 + ⌈yêu cầu / 6⌉) + KB × 8 / 50.000 + 0,003 × yêu cầu` giây; trọng số 50 % toàn khu, 25 % vừa, 25 % gần.
6. Trong nhóm chênh không quá 15 % so với nhanh nhất, lấy phương án đơn giản nhất.
7. Lưu bảng chấm và lý do để hiện lên giao diện.

**Độ thấy:** chia mặt đất thành ô bằng một điểm ảnh, cộng diện tích các đối tượng đã tải. Đối tượng ở chỗ phủ từ 15 % trở lên là thấy; đường tim tính là
thấy; ảnh từ trên tính là thấy khi một điểm của ảnh không quá 2 điểm màn hình. Tam giác dài phải rải dọc theo chiều dài, nếu không ống mảnh bị tính nhầm là
thấy. Đổi ngưỡng 15 % thành 30 % hoặc 50 % không làm đổi lựa chọn nào trong 10 lớp đã thử.

Mỗi lần xử lý cả lớp thì chấm lại, nhưng phương án đang dùng được giữ nếu vẫn nằm trong nhóm nhanh nhất. Giữ phương án thì các ô không đổi nội dung giữ nguyên
tên, người xem ít phải tải lại. Sửa từng đối tượng thì không chấm lại.

### 5.3. Chọn tay và mức tự động

Mỗi lớp có ba công tắc riêng; dự án đặt mặc định cho lớp mới.

| Công tắc | Mặc định | Tắt thì |
|---|---|---|
| Để máy chủ chọn phương án | bật | Người dùng chọn; bảng chấm vẫn hiện, phương án khó thấy có cảnh báo |
| Dữ liệu đổi thì tự xử lý lại | bật | Chờ bấm "Xử lý" |
| Tự công bố khi không có lỗi | **tắt** | Dừng ở bản nháp, chờ bấm "Công bố" |

Tự công bố có phanh: mất hơn 10 % số đối tượng, phải đổi phương án, hoặc vượt ngân sách thì vẫn dừng ở bản nháp và báo.

## 6. Xử lý dữ liệu

```
nhận dữ liệu → kho đối tượng → chọn phương án → dựng ô → kiểm, nén → bản nháp → công bố
                    ▲                               ▲
              sửa một đối tượng ────────────── chỉ ô chứa nó
```

| Nguồn | Cách nhận | Đợt |
|---|---|---|
| Ô thô v53 | Tách hình của từng đối tượng từ ô, ghép thuộc tính từ hồ sơ tài sản | 1 |
| GeoJSON, CSV, Shapefile (.zip) | Tải lên; tự nhận cột toạ độ, hỏi hệ toạ độ khi không chắc (WGS 84, VN-2000) | 3 |
| Bảng PostGIS | Nối bằng tài khoản chỉ đọc, kiểm định kỳ | 3 |
| GLB | Đặt theo toạ độ, hướng, độ cao | 3 |
| IFC | Vẫn đổi bằng script Python ở máy dev rồi tải lên | sau |
| Đám mây điểm (LAS, LAZ) | Đã thử được, xem dưới bảng; đề xuất, chưa duyệt | 3 |

- **Mô hình công trình (GLB, IFC):** trang đang có 100 công trình GLB và gần 500 mô hình chi tiết đổi từ IFC, nhưng đều qua bộ dựng cũ. Kho mới chỉ giữ một màu cho mỗi
  đối tượng, chưa giữ ảnh bề mặt và chưa có mức rút gọn, nên chưa nhận được loại này.
- **Đám mây điểm:** thử 2026-12-23 với bộ quét laser mở Autzen (10,6 triệu điểm, 1,0 × 1,4 km, script trong `tests/out/thu-diem/`). Chia theo đúng ý "vật to trước": ô trên
  giữ điểm rải thưa đều, điểm còn lại xuống ô con. Được 923 ô, 64 MB gửi đi (6,3 byte mỗi điểm), dựng 52 giây, đỉnh RAM 1 GB. Mở bằng `src/lop/` không sửa gì: toàn cảnh
  1,6 giây, vào gần 2,8 giây với 2,6 triệu điểm, 60 khung/s. Khi làm thật: điểm để trong tệp, không cho vào SQLite; đọc từng phần vì bộ quét thật có thể tới hàng tỉ điểm;
  thêm cỡ điểm và đổi hệ màu ở trình xem.
- **Dựng hình:** điểm thành mẫu 3D hoặc biểu tượng; đường thành ống hoặc dải; vùng thành mặt hoặc khối theo cột chiều cao.
- **Kiểm khi nhận:** đối tượng nằm ngoài khu, trùng khoá, thiếu hình thì liệt kê ra; không im lặng bỏ qua.
- **Sửa một đối tượng:** ghi vào kho, dựng lại ô chứa nó, ra bản nháp. Vật dời sang ô khác thì dựng lại hai ô. Ô vượt trần thì chia lại nhánh đó.
- **Kiểm sau khi dựng:** số đối tượng trong các ô phải bằng số trong kho; `3d-tiles-validator` không lỗi. Bộ gộp ô hiện nay làm mất thuộc tính với lớp
  không phải mạng ngầm mà không báo; bộ mới phải giữ nguyên mọi cột và có test cho việc này.
- **Hàng đợi:** mỗi lúc một việc, chạy ở tiến trình con có trần bộ nhớ, việc sửa nhỏ được ưu tiên.

**Lớp đặc thù của Sông Khoai.** Đường, kênh, nền sơ đồ do bộ dựng riêng tạo, chưa đổi phương án được. Bờ kè, Cao độ, Ngập 3D phụ thuộc nhiều lớp: khai báo lớp
đầu vào, lớp nào công bố bản mới thì phần phụ thuộc dựng lại trong cùng lần công bố.

## 7. Hai máy chủ

| | Công khai | Quản lý |
|---|---|---|
| Địa chỉ | `bansaoso.c2tech.vn` | `bansaoso.c2tech.vn/quan-tri` (chủ dự án chọn 2026-12-23, thay cho tên miền riêng) |
| Quyền | chỉ đọc, không đăng nhập | đăng nhập, ghi được vào `data/kho/` |
| Việc | gửi tệp tĩnh, tra cứu lớp | giao diện, hàng đợi, dựng, công bố |

- Giới hạn RAM, Node 24, sao lưu: theo mục 11 của thiết kế ngày 2026-12-22. Đăng nhập làm sẵn trong máy chủ quản lý (mục 18), không dùng HTTP Basic của nginx.
- API quản lý (`server/quan-tri/api.mjs`). Đọc thì trả ngay; mọi việc đổi dữ liệu trả `{ viec }` rồi theo dõi qua `/api/su-kien`:
  - `GET /api/du-an`, `/api/du-an/:da`, `…/lop/:lop`, `…/lop/:lop/dong[/:khoa]`, `…/ban`, `…/tai-ve`, `/api/viec[/:id]`, `/api/may`, `/api/chung`
  - `POST /api/tep` (tải tệp), `/api/doc-thu`, `/api/du-an`, `/api/du-an/:da/nap`, `…/cong-bo`, `…/don`, `…/lop/:lop/{sua, dat, xu-ly, quay-lai, go}`, `/api/viec/:id/huy`
- Xem trước bản nháp ngay trong trang quản lý bằng đúng bộ `src/lop/` mà trang công khai dùng.

**Giao diện** theo bản phác thảo: danh sách lớp bên trái; mỗi lớp có hình 3D và các mục Dữ liệu, Phương án, Cách hiển thị, Ô và dung lượng, Lịch sử, Dùng lớp; nút
Thêm dữ liệu; trang Máy chủ (hàng đợi, nguồn, mặc định, tình trạng).

## 8. Trang web dùng lớp

Cách dùng không đổi: `kho.bat('cap-nuoc')`, `kho.tim(…)`, `kho.xem(…)`. Bên trong `src/lop/` lấy địa chỉ từng lớp từ mục `kho` của `meta.json`, và hiểu thêm hai
mức nhìn xa mới (ảnh từ trên, vật to trước). Trang đang mở giữ nguyên bản đã tải tới khi mở lại.

Mở nhiều lớp một lúc (chế độ Ngầm: 14 lớp tile) vẫn chỉ một yêu cầu: khi công bố, máy ghép mức nhìn xa của các mạng thành một gói.

## 9. Cỡ thành phố

Có ngay từ đợt 1, vì sửa sau rất tốn:

- Mỗi ô có gốc toạ độ riêng, chân đối tượng hạ theo độ cong mặt đất. Cách tâm 18 km, mặt đất thấp hơn mặt phẳng khoảng 25 m.
- Đọc và dựng theo từng ô, không nạp cả lớp vào bộ nhớ.
- Mục lục quá 1.500 nút (khoảng 600 KB) thì tách nhánh.
- Thành phố giả là bài kiểm bắt buộc của mỗi đợt.

Làm khi có dữ liệu thành phố thật (đợt 4): địa hình, ảnh vệ tinh theo ô, máy xử lý riêng lấy việc từ hàng đợi, kho chứa ngoài server 105. Mô hình lưới chụp từ
flycam hoặc máy bay cần bộ cắt lưới khác; chừa chỗ như một loại nguồn mới.

## 10. Chuyển từ v54

1. Nhập từ ô thô v53: tách được hình của cả 13.929 đối tượng mạng ngầm, 293 lô, cây, đèn, thiết bị. **Không cần bộ dữ liệu gốc** để bắt đầu.
2. Ống có đường tim và đường kính trong hồ sơ nên đổi được kích thước; đối tượng chỉ có hình sẵn (phụ kiện, cống theo IFC) thì sửa thuộc tính, dời, xoá.
3. Trang chính đọc cấu trúc mới. v54 giữ nguyên trên đĩa tới khi đợt 1 chạy ổn; quay lại bằng cách đổi con trỏ và bản trang.

## 11. Khi có lỗi

| Tình huống | Hệ thống làm gì |
|---|---|
| Tệp tải lên sai hoặc thiếu toạ độ | Báo dòng nào, cột nào; không tạo lớp |
| Dựng hỏng hoặc hết bộ nhớ | Việc dừng, bản đang dùng không đổi, nhật ký nêu bước hỏng |
| Không phương án nào đạt độ thấy | Lấy phương án thấy rõ nhất, gắn cảnh báo, chờ người duyệt |
| Hai người sửa cùng đối tượng | Người lưu sau được báo dữ liệu đã đổi và xem lại trước khi ghi |
| Công bố dừng giữa chừng | Con trỏ vẫn ở bản cũ, bấm lại là tiếp được |
| Trang quản lý hỏng | Trang công khai không bị ảnh hưởng |

## 12. Kiểm thử

- **Đơn vị:** từng cách chia ô giữ đủ đối tượng và mọi cột; vật mặt phẳng không ghi pháp tuyến, vật mặt cong thì có; độ thấy của ống mảnh, nhà dày, nhà thưa; luật chọn ra đúng bảng mục 2.2; phanh tự công bố.
- **Phiên bản:** sửa một đối tượng chỉ sinh ô mới cho ô đó; quay lại một lớp không đụng lớp khác; dọn không xoá ô còn được dùng.
- **Trình duyệt:** bộ e2e hiện có chạy trên cấu trúc mới; hình ở 5 góc nhìn trùng v54.
- **Tốc độ:** `npm run test:toc-do` không chậm hơn v54. Thành phố giả: mở ≤ 1,5 s, bay sang quận khác ≤ 1 s, sửa một nhà tới bản nháp ≤ 5 s, RAM khi dựng ≤ 1 GB.

## 13. Chia đợt

| Đợt | Nội dung | Xong khi |
|---|---|---|
| **1. Lõi** | Kho đối tượng, phương án (tự chọn và chọn tay), ô theo mã băm, phiên bản từng lớp, dòng lệnh; nhập Sông Khoai; trang chính chạy trên đó | Trang chính nhanh bằng v54; sửa một ống thì người xem chỉ tải lại ô đó; thành phố giả đạt mục 12 |
| **2. Trang quản lý** (xong) | Đăng nhập, danh sách lớp, xem 3D, bảng dữ liệu và sửa, chọn phương án, lịch sử, công bố; **lấy từ đợt 3 lên:** thêm lớp từ tệp, tự công bố có phanh | Đổi phương án, sửa đối tượng, công bố, quay lại, thêm lớp từ tệp đều làm trên web |
| **3. Thêm nguồn và loại dữ liệu** | Nối PostGIS; mô hình GLB, IFC; quét laser; lặp mẫu (cây, đèn, camera) | Bảng PostGIS đổi thì lớp tự có bản nháp; thả một mô hình công trình vào là xem được |
| **4. Thành phố** | Địa hình, ảnh vệ tinh theo ô, máy xử lý riêng, kho chứa ngoài | Chốt khi có dữ liệu thật |

## 14. Không làm

- Vẽ và sửa hình học trực tiếp trên bản đồ: dùng QGIS rồi tải lên.
- Phân quyền nhiều mức, tính phí, nhiều khách hàng dùng chung một máy chủ: dự án đã tách riêng nên thêm sau được.
- Chọn phương án khác nhau cho từng vùng trong cùng một lớp.

## 15. Cần chủ dự án cung cấp

| Việc | Đợt |
|---|---|
| Danh sách người được vào trang quản lý (hiện chỉ có `admin`) | 2 |
| Tài khoản PostGIS chỉ đọc | 3 |
| Nơi chứa bản sao lưu ngoài server 105 | 2 |
| Dữ liệu mẫu của một thành phố: loại gì, bao nhiêu, nguồn nào | 4 |

## 16. Rủi ro

1. **Công thức ước tính thời gian** chỉ đúng thứ hạng, không đúng số tuyệt đối. Đợt 1 đã đối chiếu với trình duyệt: hai phương án của thành phố, mọi phương án của
   lô đất và mạng thông tin. Dung lượng phần lớn lệch trong 30 %; phương án có ảnh thì lúc nhìn gần tải
   nhiều hơn ước lượng khoảng 40 KB vì gói đầu tiên luôn kèm ảnh. Phương án đứng đầu vẫn đúng ở cả hai lớp.
2. **`node:sqlite`** còn mới. Trên Node 23.8 câu truy vấn bị dọn giữa chừng khi không giữ tham chiếu. Đã chạy 55 test của kho trên Node 24.24:
   đạt cả. Chưa chạy trên Linux.
3. **Trang chính gắn chặt với 5 lớp nền** (`tat-ca`, kè, trụ đèn). Đây là phần tốn công nhất của đợt 1.
4. **RAM server 105** còn khoảng 2,3 GB. Trên máy dev, xử lý một mạng ngầm cần khoảng 0,25 GB, lớp một triệu đối tượng 0,8–0,9 GB với 4 luồng (đổi bằng biến
   môi trường `KHO_LUONG`). Chưa thử trên server.

## 17. Kết quả đợt 1 (2026-12-23)

| Điều kiện ở mục 12, 13 | Đo được |
|---|---|
| Trang chính nhanh bằng v54 | Mở lần đầu 1,17–1,19 s (v54: 1,14); mở lại 0,61–0,63 s (0,62–0,64); bật Ngầm 0,46–0,47 s (0,44–0,45). Lại gần: 31 lượt tải, 1,9 MB (v54: 40 lượt, 2,5 MB) |
| Sửa một ống, người xem chỉ tải lại ô đó | 4 tệp, 75 KB: `meta.json`, ô vừa đổi, gói nhìn xa 52 KB (chứa mục lục mới), hồ sơ đã sửa. Quay lại bản cũ: chỉ `meta.json` |
| Hình trùng v54 | 6 góc nhìn, lệch 0,001–0,12 % điểm ảnh |
| Thành phố một triệu nhà: mở ≤ 1,5 s, bay ≤ 1 s | Mở 0,9 s; quận 0,9 s; khu phố 0,2 s; 60 khung/s. Cả hai phương án "Lưới + ảnh từ trên" và "Vật to trước + ảnh từ trên" đều đạt |
| Sửa một nhà tới bản nháp ≤ 5 s | 0,2–0,4 s; công bố 4–10 s |
| RAM khi dựng ≤ 1 GB | 0,8–0,9 GB với 4 luồng; 49–54 s; cả thành phố gửi đi 35 MB |
| Tra cứu trên lớp một triệu đối tượng | theo khoá 1 ms, vùng 400 m 10 ms, vùng 4 km 80 ms; máy chủ công khai tốn 66 MB RAM |

Máy chọn đúng như bảng mục 2.2: 7 mạng ngầm lấy "Lưới + nét từ xa", lô đất "Một tệp", thành phố "Lưới + ảnh từ trên".

**Khác với thiết kế ban đầu**

- Chỉ 7 mạng ngầm và lô đất vào kho. Cây, đèn, thiết bị, công trình vẫn dùng bản dựng v54, nên **"Lặp mẫu" và "Mô hình nhiều mức" chưa có trong kho**; làm ở đợt 3
  cùng lúc với nhận dữ liệu điểm và GLB.
- Bản đồ Cao độ, Ngập, trắc dọc vẫn tính từ bản dựng: sửa cao độ hố ga trong kho thì ba phần này chưa đổi theo.
- Ảnh nhìn từ xa không vẽ lại sau mỗi lần sửa một nhà, chỉ vẽ lại khi xử lý cả lớp; kho đếm số lần sửa và nhắc khi đã nhiều.
- Mỗi lần công bố giữ một bản chụp kho để tra cứu và quay lại. Mạng ngầm thì vài MB, lớp một triệu đối tượng thì 0,4 GB mỗi bản, giữ 5 bản là 2 GB. Đợt 4 cần
  cách lưu tiết kiệm hơn.
- Dùng thêm `sharp` để nén ảnh (đã có sẵn trong cây phụ thuộc của `@gltf-transform/functions`).

**Gặp khi làm, cần nhớ**

- Ngay dưới một mức nhìn xa phải là ô có hình. Nút trung gian rỗng làm trình xem giữ mãi mức nhìn xa bên dưới hình thật.
- Viền lô không được ghi chiều sâu: từ vài km bộ đệm chiều sâu chỉ phân biệt được khoảng 4 m, viền lô cắt nét tuyến ngầm thành đứt đoạn.
- SQLite đoán sai chỉ mục khi thống kê được lập trước lúc chia ô (chậm gấp 7 lần); truy vấn theo ô và theo vùng phải nói rõ chỉ mục.
- Ô rộng hơn 2,6 km ghi toạ độ số thực: 16 bit trên 36 km lệch tới 0,3 m.

**Đưa lên server 105:** Node của hệ thống là 20, không có `node:sqlite`, nên cài Node 24 riêng ở `/opt/node24` cho hai dịch vụ của dự án. Thiếu Node mới thì trang vẫn
chạy bằng v54, không có kho.

## 18. Kết quả đợt 2 (2026-12-23)

Trang quản lý chạy bằng `npm run quan-tri`. Vòng đầy đủ kiểm trên trình duyệt thật (`tests/e2e/quan-tri.mjs`, 26 mục): đăng nhập → sửa một ống bằng cách bấm vào hình →
xem nháp → công bố → quay lại → thả tệp CSV → công bố → trang chính tự có lớp mới, bấm vào đọc được thông tin → thay dữ liệu → tạo dự án mới → xoá lớp.

| Việc | Đo được (máy dev) |
|---|---|
| Sửa một ống trên web, từ lúc bấm Lưu tới lúc có bản nháp | 0,3–0,7 giây |
| Thêm lớp 12 điểm từ CSV | 0,3 giây; người xem tải thêm 1–2 KB khi nhìn toàn khu |
| Tệp GeoJSON 268 MB, một triệu nhà | Đọc thử 9 giây (173 MB RAM); nạp, chọn phương án, dựng xong 2 phút (đỉnh 852 MB); công bố 5 giây; sửa một nhà 0,3 giây |
| Trang quản lý với lớp một triệu dòng | Mở 1,4 giây; tìm chữ không dấu 1,6 giây, chạy ở luồng riêng nên không làm đứng máy chủ |
| Đổi hệ toạ độ VN-2000, UTM, Web Mercator | Lệch PROJ dưới 1 mm |

**Bảo mật.** Mật khẩu băm scrypt; phiên trong bộ nhớ, cookie `HttpOnly; SameSite=Strict` (thêm `Secure` khi sau HTTPS); sai 5 lần thì phải chờ 1–15 phút; mọi yêu cầu ghi phải có
đầu mục riêng nên trang lạ không giả được; mặc định đóng: chưa đăng nhập chỉ tải được trang và tệp JS, CSS. Máy chủ công khai không có đường nào dẫn tới trang quản lý, tài
khoản hay bản nháp. Mọi người đăng nhập có quyền như nhau.

**Khác với thiết kế ban đầu**

- Đăng nhập nằm trong máy chủ quản lý thay cho HTTP Basic của nginx: chạy được ở máy dev, có nút thoát, đổi mật khẩu.
- Lớp nền của bản dựng v54 (công trình, đường, cây) có trong danh sách nhưng chỉ xem.
- Mỗi bản giữ cả cách vẽ, màu, bảng cột của mình: quay lại bản cũ thì mọi thứ về đúng bản đó. Tên lớp, công tắc "hiện sẵn khi mở trang" là nhãn, đổi là người xem thấy ngay.
- Mức nhìn xa ghép chung một gói chỉ cho mạng ngầm; mỗi lớp thêm có gói riêng, bật lớp nào tải lớp đó.
- Vật dạng điểm đứng lẻ mà nhỏ hơn 5 điểm màn hình thì tính là khó thấy, nên máy chọn vẽ chấm khi nhìn xa.
- Mỗi lớp có địa chỉ 3D Tiles cố định `/3d/<dự án>/<lớp>/tileset.json`, công bố bản mới thì phần mềm đang nối tự thấy.

**Chưa có:** PostGIS, GLB, IFC, quét laser, lặp mẫu; tô màu theo giá trị của một cột; dùng cao độ có trong tệp; lấy lại lớp đã xoá trên web (thư mục còn trong `da-xoa/` 30 ngày).

**Đang chạy trên server 105 (đưa lên 2026-12-23).** Tệp cấu hình ở `scripts/may-chu-105/`.

| | |
|---|---|
| Trang công khai | `digitaltwin.service`, Node 24, cổng 8140, chỉ đọc |
| Trang quản lý | `digitaltwin-quan-tri.service`, cổng 8142, người dùng riêng `digitaltwin-qt`, chỉ ghi được `data/kho` và `data/quan-tri`, trần 1,5 GB RAM |
| nginx | `/quan-tri/` trong tệp cấu hình của `bansaoso.c2tech.vn`; các đường dẫn khác vẫn chỉ nhận GET |
| Sao lưu | `digitaltwin-sao-luu.timer`, 02:15 giờ Việt Nam mỗi đêm, giữ 14 bản ở `/var/backups/digitaltwin`. **Chưa có nơi chép ra ngoài server 105** |

Đo trên server: thêm lớp 5.000 điểm mất 4,4 giây kể cả tải tệp lên, công bố 0,2 giây; trang chính hiện nhà sau 1,3 giây.

Hai trang chung một tên miền nên về lý thuyết, lỗi JS ở trang công khai có thể mượn phiên của người đang đăng nhập. Đã giảm bằng cách: cookie chỉ gửi cho `/quan-tri/`, trang
công khai không nhận dữ liệu từ người xem, mọi chữ từ tệp tải lên đều hiện dưới dạng chữ thường. Tách tên miền riêng thì hết hẳn.

## 19. Đợt 3a: độ cao, lớp ngầm, mô hình 3D (duyệt 2026-12-23)

Chủ dự án hỏi "dữ liệu 3D mà sao toàn shapefile", "độ cao", "nạp OBJ vào một vị trí", "còn ngầm thì sao" và đồng ý làm bước này trước PostGIS. Tham khảo: Cesium ion (đặt mô hình bằng
trình chỉnh vị trí), ArcGIS Pro (chọn tệp, bấm vào cảnh, ba kiểu độ cao, công tắc trục đứng cho OBJ), Google Maps 3D (bốn kiểu độ cao).

### 19.1. Mặt đất

Mặt đất trong cảnh không phẳng: đường cao hơn mốc chung tới 3,06 m, 52 trên 245 lô cao hơn 0,5 m. Trước đợt này vật thêm từ tệp đều đặt ở cao độ 0 của cảnh nên phía Đông bị chìm.
`server/kho/mat-dat.mjs` đọc bản đồ cao độ của bản dựng đang dùng (`goi/cao-do.json`): đường, rồi lô, không có thì chỗ gần nhất trong 40 m, không có nữa thì 0. Dự án không có lớp nền: luôn 0.

### 19.2. Ba kiểu độ cao

| Kiểu | Cao độ trong cảnh |
|---|---|
| `dat` nằm trên mặt đất | mặt đất tại chỗ đó |
| `cach-dat` cách mặt đất một khoảng | mặt đất + số (âm: xuống dưới) |
| `moc` cao độ theo mốc quốc gia | số − `caoDoGoc` của dự án (Sông Khoai: 2,1 m) |

Số lấy từ: một số chung, một cột, hoặc Z trong tệp. Đường lấy hai cột (đầu, cuối) thì nội suy theo chiều dài. Đường phải nói số đo ở **đáy, tim hay đỉnh** ống. Hình gốc trong kho giữ cả Z nên
đổi kiểu sau này không cần tệp.

### 19.3. Lớp ngầm

Lớp thêm có công tắc `ngam`: vào nhóm Mạng ngầm, chỉ tải ở chế độ Ngầm và Mặt cắt, bấm được qua mặt đất mờ. Điểm có thêm kiểu vẽ **hố ga** (`gieng`): từ cao độ nắp xuống tới đáy theo cột cao độ
đáy hoặc độ sâu. Mặt cắt, trắc dọc, Ngập vẫn tính từ bản dựng, chưa đổi theo kho.

### 19.4. Mô hình 3D

- **Nhận:** GLB; OBJ; `.zip` chứa OBJ + MTL + ảnh hoặc glTF + bin + ảnh. Định dạng khác (FBX, SKP, 3DS, IFC) thì báo hãy xuất ra GLB.
- **Lớp mô hình:** mỗi vật một dòng trong kho, `kieu = 'mo-hinh'`, `dang` = { mô hình nào, chỗ đặt, hướng, cỡ, lật, kiểu độ cao }. Mô tả mô hình nằm ở bảng `ghi_chu` nên theo bản, quay lại được.
- **Ba mức:** gần (tới 800 nghìn tam giác; ảnh tới 4.096 điểm, tổng 16,7 triệu điểm), vừa (rút gọn, ảnh 512, dùng khi vật chiếm dưới 280 điểm màn hình), xa (khoảng 1.500 tam giác,
  màu nướng vào đỉnh, không ảnh, một lần vẽ, dùng khi dưới 45 điểm). Mỗi mức một tệp GLB theo mã băm. Mô hình nhỏ thì ít mức hơn. Vật liệu không ảnh chỉ khác màu thì gộp thành một lần vẽ;
  toàn mặt phẳng thì không ghi pháp tuyến. Rút gọn xong so bóng ba hướng với bản đủ: mất dáng (lá cây, lan can, hàng nghìn mảnh rời) thì giữ một phần các mảnh và phóng to bù diện tích.
- **Tệp trong kho luôn là mét, Y hướng lên, gốc ở tâm đáy:** đơn vị và trục đứng của tệp gốc được đổi hẳn lúc nhập, nên tệp dùng được ở phần mềm khác.
- **Đặt chỗ nằm ở mục lục, không nằm trong tệp hình:** mỗi vật là một nhánh tile có `transform`, trỏ tới tệp của mô hình. Dời, xoay, đổi cỡ thì chỉ mục lục đổi (vài KB); nhiều vật dùng chung một tệp.
- **Bấm chọn:** `extras.khoa` của tile.
- **`geometricError` ghi theo mét của mô hình, chưa nhân cỡ:** chuẩn 3D Tiles nói `transform` nhân luôn sai số. Bộ nạp 3d-tiles-renderer 0.5.4 chưa làm, nên `src/lop/kho-lop.js` tự nhân.
- **Thêm vật mới không bao giờ tự công bố,** kể cả lớp bật "tự công bố": còn phải kéo vào đúng chỗ. Lưu chỗ đặt rồi mới theo công tắc.
- **Trục đứng, đơn vị:** GLB luôn là mét, Y hướng lên. OBJ không ghi: máy đoán theo cỡ và diện tích mặt nằm ngang, người dùng đổi được bằng nút Lật và ô Cỡ, không phải tải lại.
- **OBJ có sẵn toạ độ lớn** (xuất từ Civil 3D, Revit, quét ảnh): nhận ra VN-2000 hoặc UTM và đặt luôn đúng chỗ.
- **Giới hạn:** 2 triệu tam giác (đỉnh 0,8–1,1 GB RAM, vừa trần 1,5 GB của dịch vụ trên server 105); hơn thì từ chối và nêu số.

Chưa làm: vẽ hàng nghìn điểm bằng cùng một mô hình (lặp mẫu; hiện mỗi vật một bản trong bộ nhớ hình), bỏ phần khuất bên trong nhà, giữ lại tệp gốc người dùng tải lên, IFC, PostGIS, quét laser.

### 19.5. Xong khi

Thả một OBJ có ảnh vào, đặt lên một lô, công bố, trang chính thấy đúng chỗ, bấm vào đọc được thông tin; dời vật thì người xem chỉ tải lại mục lục; tệp ống có cao độ hai đầu ra ống dốc đúng; hố ga đúng
nắp và đáy; điểm "trên mặt đất" ở phía Đông không chìm.

### 19.6. Kết quả (2026-12-23)

| Đo | Kết quả |
|---|---|
| Nhà xưởng mẫu 693 KB, 5.838 tam giác, 6 ảnh | ba mức 5 / 31 / 96 KB gửi đi, dựng 0,5 giây |
| Cả khu 11 MB, 219 nghìn tam giác, 43 ảnh | ba mức 26 / 373 / 1.511 KB trên đĩa, 4 giây |
| OBJ 2 triệu tam giác, ảnh 8.192 điểm | đọc và dựng 15–25 giây, đỉnh 0,8 GB RAM (hàng trăm nghìn mảnh rời: 1,1 GB) |
| Dời một vật | 0,1 giây; người xem tải lại 7 KB (mục lục, gói mở đầu, danh mục) |
| 2.002 vật dùng chung một mô hình | nhân bản 4 giây; mục lục 18 tệp; dời một vật 0,15 giây |
| 3d-tiles-validator | 0 lỗi, 0 cảnh báo (cảnh phẳng, mặt đất cong, có ảnh, 2.002 vật) |

Lỗi cũ tìm thấy và đã sửa trong đợt này:

- Tên cột tiếng Việt có dấu bị cắt vụn khi đoán cột ("Đường kính" thành "d", "uong", "k", "inh"), nên cột đường kính, số tầng có dấu chưa bao giờ tự nhận được.
- Lớp phủ tô sáng gắn vào ô đã tải nằm sai chỗ: bấm vào vật của lớp thêm trên trang công khai mà không thấy sáng lên.
- Thay dữ liệu của lớp mà tệp mới thiếu một cột thì cả cách vẽ cũ bị bỏ, thay vì chỉ bỏ phần dựa vào cột đó.

Đưa lên server 105 ngày 2026-12-23, 11:20 UTC:

- Trước khi thay: 38 test chạy ngay trên server; cả vòng trình duyệt qua SSH trên một bản sao của kho (33 mục); mô hình gần 2 triệu tam giác xong trong 15 giây, đỉnh 788 MB, dưới trần 1,5 GB.
- Lần thay đầu tự quay về bản cũ: bước kiểm chỉ chờ 2 giây, trang quản lý lúc đó chưa sẵn sàng (thường 0,5–1,5 giây; vì sao lần đó lâu hơn thì chưa rõ, máy có Kaspersky quét tệp). Bước kiểm nay chờ
  tới 40 giây và ghi rõ từng mục; lần thay thứ hai sẵn sàng sau 1,2 giây.
- Kho và tài khoản trên server không đổi tệp nào. Triển khai chỉ thay mã: kho ở đó là bản gốc, không bao giờ chép đè từ máy dev.
