# Digital Twin KCN Amata Sông Khoai

Trang web digital twin của khu công nghiệp Amata Sông Khoai (Quảng Yên, Quảng Ninh): cảnh 3D dựng từ dữ liệu quy hoạch, ảnh vệ
tinh và mô hình IFC hạ tầng, phủ bên trên là dashboard theo 11 phân hệ. Mọi số trên trang đếm từ quy hoạch, IFC hoặc có ghi nguồn; chưa có số
vận hành thật thì trang nói là chưa có (xem "Chỉ dùng số thật" ngay dưới).

- Thiết kế tổng thể: [docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md](docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md)
- Kế hoạch từng đợt: [docs/superpowers/plans/](docs/superpowers/plans/)
- Mã lõi chép từ dự án tinymap, danh sách ở [MANG-SANG.md](MANG-SANG.md)

## Yêu cầu

- Node.js 22.13 trở lên (kho lớp dùng SQLite có sẵn trong Node). Node cũ hơn vẫn chạy được trang bằng bản dựng, không có kho lớp.
- Thư mục `data/` (khoảng 500 MB: tile 3D, lô, công trình, mô hình GLB, IFC gốc). Thư mục này **không nằm trong git**; chép tay
  vào gốc dự án. Tối thiểu để trang chạy: `data/tiles/songkhoai/`. Để chép sang máy khác dùng
  `node scripts/dong-goi-du-lieu.mjs` (xem "Chép dữ liệu sang máy khác" dưới).
- Trình duyệt Chrome hoặc Edge trên máy có card đồ hoạ. Dashboard hiện ở mọi cỡ cửa sổ: màn siêu rộng, màn trình chiếu, laptop, máy tính bảng
  ngang / dọc có cảm ứng (xem "Cỡ màn hình" dưới). Điện thoại dùng khung máy tính bảng dọc, chưa tối ưu.

## Chạy

```bash
npm install
npm start          # build; lần đầu tối ưu tile (khoảng 40 giây) và nhập kho lớp (khoảng 20 giây); rồi mở máy chủ
```

Mở `http://127.0.0.1:8080/`.

| Tham số địa chỉ | Ý nghĩa |
|---|---|
| `?phan-he=tong-quan` \| `dat-dai` \| `tai-san` | Mở thẳng một phân hệ (mặc định Tổng quan). Giá trị lạ hoặc phân hệ chưa làm sẽ về Tổng quan |
| `?nen=ve-tinh` \| `so-do` | Nền ảnh vệ tinh (mặc định) hoặc nền sơ đồ |
| `?du-an=<mã>` | Dự án khác trong `data/tiles/` (mặc định `songkhoai`) |

Khi sửa mã: `npm run dev` (build lại mỗi lần tải trang, có sourcemap).

### Chỉ dùng số thật (từ tile v55, 2026-12-23)

Chủ dự án yêu cầu bỏ hết thứ tự đặt ra cho đẹp. Từ bản này:

- **Dashboard** không còn số bịa (phụ tải điện, doanh thu, tỷ lệ lấp đầy, giá thuê, cảnh báo, lịch bảo trì, chỉ tiêu nước thải…). Số còn lại do
  `node scripts/saban/dashboard-du-lieu.mjs` đếm từ bản dựng đang dùng, ghi vào `src/xem/dashboard/du-lieu/`. **Chạy lại lệnh này mỗi khi đổi bản dựng**;
  một test so tệp trong mã với bản dựng đã đếm.
- **Bảng "Nguồn số liệu"** ở Tổng quan nói rõ phần nào theo hồ sơ, phần nào ước tính, phần nào chưa có. Có thêm nguồn thì sửa `NGUON_SO_LIEU` trong
  `src/xem/dashboard/tong-quan.js`.
- **Cảnh 3D** bỏ 80 công trình mẫu (73 xưởng mẫu, sân bóng, trạm và khu dịch vụ đặt minh hoạ), 42 cây ước tính, đèn tín hiệu, vạch kẻ đường, lan can,
  phụ kiện mái. Còn 20 công trình dựng theo ảnh vệ tinh. Bước này (`server/tiles/bo-mau.mjs`) nằm trong `npm run tiles:toi-uu`, nên dựng lại từ
  nguồn cũng tự bỏ; kết quả ghi ở `meta.json` → `boMau`. Bản v54 trở về trước giữ nguyên.
- **Kho lớp** nhập trước ngày này còn ba cột tự sinh (tình trạng, ngày lắp, hạn bảo trì): `npm run kho -- bo-minh-hoa --cong-bo`. Sửa đổi khác giữ nguyên.
- Vẫn là hình dựng để nhìn, không phải số liệu: dáng bờ kè và độ trũng của kênh, đầu hào bo tròn, cỏ ven kè, chất liệu bề mặt.

Các mục cũ bên dưới còn nhắc xưởng mẫu, hồ sơ bảo trì minh hoạ là để giải thích bộ dựng; trang không còn hiện các thứ đó.

### Trình diễn 3D tại Sông Khoai

Từ màn 3D, mở **Tiện ích ▾** trên thanh trên và chọn **Trình diễn** để ẩn bảng điều khiển và nhãn. Chọn **Toàn cảnh**, **Trục chính**,
**Nhà xưởng**, **Ven kênh** hoặc **Xử lý nước**. Bấm giờ để chuyển giữa sáng, chiều và đêm. Bấm **Thoát** hoặc
phím **Esc** để trở về góc nhìn và giờ trước đó. Ảnh chờ được chụp từ cảnh v55 ở chế độ Sơ đồ.
Ở màn Tài sản trên máy tính, khi chưa chọn đối tượng, bảng bên phải cho phép mở trình diễn
và đến thẳng hồ sơ các công trình nổi bật có trong danh mục.

Tại góc **Ven kênh**, bấm **Bay dọc kênh** để hạ máy quay và bay dọc mặt nước trong 17 giây.
Bấm **Dừng bay**, kéo cảnh hoặc chọn góc khác để ngắt. Khi thiết bị bật giảm chuyển động,
máy quay đi thẳng tới điểm cuối. Đèn và tán cây phản chiếu trên kênh được ước lượng từ vị trí
cây và đèn đang hiển thị, dùng chung dữ liệu chiếu sáng mặt đường.

Trình duyệt tạo chất liệu mái, vách xưởng, tán cây, bóng cây, ánh đèn và gợn nước từ dữ liệu sẵn có. Khi đến gần, cảnh hiển thị thân phân nhánh,
gờ vát bó vỉa, cỏ và cửa xả dọc kè. Các chi tiết này không dùng để đo đạc và không thay đổi hồ sơ tài sản.

### Tra cao độ và so mực nước tại Sông Khoai v53

Mở **Cao độ** trên thanh công cụ. Chọn mốc cao hoặc thấp của mặt đường, tìm mã lô,
bật lớp hố ga hoặc bấm lên bản đồ. Từ chế độ 3D, chọn **Xem 3D** để bay đến điểm đang tra.
Gói dữ liệu chỉ tải khi mở công cụ. Cảnh 3D tạm dừng trong lúc xem bản đồ.

- Cao độ đường là trung bình từng mảnh thiết kế IFC. Cao độ lô nội suy từ đường trong bán kính 40 m.
  Bộ dựng loại phần nâng lớp để hiển thị, ưu tiên giá trị chưa lượng tử hóa của nhãn lô và bỏ trống
  giá trị không phân biệt được với nền mặc định. Mặt hố ga lấy từ `zMat` trong hồ sơ thoát mưa.
- **So mực nước** dùng cao độ nước giả định theo cùng mốc IFC. Thống kê đếm các lô công nghiệp
  và mặt hố ga có cao độ thấp hơn mốc, kể cả hố ga chưa thi công. So sánh làm tròn đến cm.
  Không dùng độ trũng minh họa 1,6 m của kênh, lượng mưa hoặc cao độ đáy hố ga làm mực nước.
- Đây là phép so tĩnh. Mô phỏng ngập theo thời gian còn cần địa hình và cao độ san nền đã kiểm chứng
  cùng mốc, kết nối dòng chảy, tiết diện thoát nước, mưa và mực nước biên.

Sau khi build v53, chạy `node tests/e2e/cao-do.mjs` để kiểm tra tải theo yêu cầu, các mốc cao độ,
so mực nước, tra lô và quay lại cảnh 3D trên màn hình ngang và dọc.

### Mô phỏng ngập trên cảnh 3D Sông Khoai v53

Chọn **Ngập 3D** trên thanh công cụ hoặc chuyển từ **Cao độ → So mực nước** để giữ mốc đang xem.
Để mở thẳng ở mực nước 2,20 m theo mốc IFC, dùng `/?phan-he=tai-san&nen=so-do&ngap=2.20`.

- Chọn **Từ đầu** để đến đoạn đường thấp nhất, rồi **Tự dâng** để quan sát thứ tự ngập.
  Dùng thanh trượt hoặc nút **− / +** để chỉnh từng cm. Tốc độ phát chỉ để minh họa.
- Bấm vào cảnh để ghim một điểm. Khi nước cao hơn mặt đất, độ sâu bằng mực nước trừ cao độ mặt đất.
  Màu mặt nước thể hiện độ sâu theo cm. Kênh và hồ được vẽ riêng vì chưa có cao độ đáy.
- Chọn lô theo thứ tự cao độ, dùng **Ẩn xưởng** để xem mặt bằng. Thống kê gồm số lô công nghiệp
  và diện tích mặt đường dưới mốc. Cao độ lô là giá trị nội suy cho cả lô, không cho biết nước
  đã vào nhà xưởng hay chưa. Vùng thiếu số liệu để trống. Nhấn **Esc** hoặc **Thoát** để trở về.

Đây là so sánh tĩnh theo cùng một mực nước trên toàn khu. Vùng trũng bị ngăn cách vẫn có thể hiện màu.
Chưa tính đường truyền nước, mưa hay khả năng thoát nước nên không dùng để dự báo ngập thực tế.

Khi dựng bản v53, các mặt được cắt chồng lấn và chia tam giác trước. Trình xem chỉ tải gói dữ liệu
khi mở công cụ, rồi thay đổi phạm vi vẽ trên cùng một bộ đệm. Sau khi build, chạy
`node tests/e2e/ngap.mjs` để kiểm tra màu ngập, điểm đo, điều khiển, giao diện di động và thời gian
khung hình khi vừa di chuyển camera vừa kéo mực nước. Kết quả ghi ở `tests/out/ngap-hieu-nang.json`.

### Kiểm tra tải và hiển thị

Sau khi build, chạy `node tests/e2e/chi-tiet.mjs can-canh` để chụp các góc nhìn và ghi số liệu trong
`tests/out/can-canh.json`. Đặt biến môi trường `CHROME_PATH` nếu dùng Chrome cài sẵn thay cho Chromium
của Playwright. Bài đo dùng nền Sơ đồ để loại ảnh hưởng của tốc độ tải ảnh vệ tinh.

Chạy `node tests/e2e/di-chuyen.mjs lia` để đo ba tuyến lia máy. Mỗi tuyến nạp trước các ô
liên quan, sau đó đo 120 khung hình và lưu kết quả tại `tests/out/lia.json`.

Khi build bản phát hành và khi tối ưu tile, các tệp trong `dist/assets/` và trong thư mục phiên bản có thêm
bản nén Brotli đi kèm. Chép cả thư mục khi triển khai. Máy chủ Node chọn bản nén theo `Accept-Encoding`, hỗ trợ
gzip và tệp gốc nếu trình duyệt không nhận Brotli hoặc thiếu bản nén sẵn.

Ảnh phản chiếu môi trường cố định `src/xem/phong.pmrem` được gói cùng mã trang xem. Chạy
`node scripts/tao-phan-chieu.mjs` khi đổi phiên bản Three.js hoặc thay đổi `RoomEnvironment`, rồi build lại.
Nếu trình duyệt không giải nén được hoặc phiên bản không khớp, trang tự tạo lại môi trường khi mở.

### Chép dữ liệu sang máy khác

`data/` không nằm trong git. Ở máy đã có dữ liệu:

```bash
node scripts/dong-goi-du-lieu.mjs            # → du-lieu-chay.tar.gz (~20 MB): tile hiện hành + các GLB mà tile tham chiếu, đủ để chạy trang
node scripts/dong-goi-du-lieu.mjs --day-du   # → du-lieu-day-du.tar.gz (~500 MB): cả data/ (IFC gốc, thư viện GLB, bản tile cũ) để dựng lại tile
```

Muốn máy kia lấy dữ liệu qua `git clone`: `node scripts/dong-goi-du-lieu.mjs --git` (`git add -f` đúng bộ "chạy" ≈ 56 MB, nén ≈ 20 MB, và gỡ khỏi git
bản tile / GLB cũ đã track) rồi commit. Chạy lại sau mỗi lần dựng tile mới; mỗi bản mới thêm ≈ 20 MB vào lịch sử git.

Tuỳ chọn: `--du-an <mã>` (dự án khác trong `data/tiles/`), `--ra <đường dẫn>`. Ở máy đích: `git clone`, `npm install`, giải nén ở gốc dự án
(`tar -xzf du-lieu-chay.tar.gz`), `npm start`. Gói "chạy" chỉ có bản tile ghi trong `hien-hanh.json`; muốn dựng tile mới thì cần gói đầy đủ.

### Cỡ màn hình

Dashboard có **5 khung thiết kế**; trang chọn khung theo cỡ cửa sổ rồi thu phóng khung (`src/xem/dashboard/khung.js`, toạ độ panel từng màn × khung ở
`bo-tri.js`). Cửa sổ dọc (cao > rộng) → `k820` (căn giữa). Cửa sổ ngang: khung giữ nguyên **chiều cao** thiết kế (`s = cao / H`), còn **chiều rộng giãn ra
cho kín cửa sổ** — thanh trên, ngăn kéo / cột phải chạm sát mép cửa sổ, thanh chỉ số và dải dưới giãn theo (`--db-dw` = phần rộng thêm, px thiết kế; hộp có cờ
`gian` ở `bo-tri.js`). Chọn khung ngang lớn nhất có `s ≥ 0,85` (chữ không nhỏ hơn ~85 % cỡ thiết kế) và `rộng / s ≥ W` (cửa sổ đủ rộng cho khung); không
khung nào đạt → `k1180`. Kéo cỡ cửa sổ / xoay máy tính bảng thì chọn lại khung; đối tượng đang chọn, khung BIM, chế độ nhìn giữ nguyên.

| Khung | Cỡ thiết kế | Kiểu | Ví dụ cửa sổ | Bố trí |
|---|---|---|---|---|
| `k2520` | 2520×1080 | rộng | màn siêu rộng 21:9 (≥ ~2142×918) | Như mẫu đã duyệt: đủ 11 phân hệ trên thanh trên, cột trái / phải, panel dưới, thẻ tài sản nổi |
| `k1920` | 1920×1080 | rộng | màn trình chiếu 1920×1080, màn 24" | Cột trái 300, phải 380; đủ 11 phân hệ + Báo cáo, tên ngắn (tên đủ khi rê chuột); Nền / Giờ / Toàn cảnh vào ⚙; thanh chỉ số vuốt ngang |
| `k1440` | 1440×900 | rộng (gọn) | MacBook 14" ~1512×860, laptop 1366×768 | Cột trái 280, phải 340; thanh trên như k1920; ẩn đồng hồ |
| `k1180` | 1180×820 | bảng ngang | iPad ngang, màn chiếu 1280×720, 1024×768 | Cảnh 3D chiếm chỗ chính. Thanh trên gọn (dải phân hệ tên ngắn, vuốt ngang; ⚙ công cụ cảnh); cột trái → **ngăn kéo trái**; cột phải / thẻ tài sản → **ngăn kéo phải** (tự mở khi chọn); panel dưới → **dải dưới** gập 44 px, chạm mở ~40 % |
| `k820` | 820×1180 | bảng dọc | iPad dọc 820×1180, 768×1024 | Cảnh 3D phần trên; **tấm thẻ** có tab Chỉ số / Danh sách / Thông tin / Dưới đè ~45 % phía dưới (chọn đối tượng → tab Thông tin; ▾ thu gọn); tâm cảnh dời lên trên tấm thẻ |

Mọi khung: **Cao độ**, **Ngập 3D** và **Trình diễn** nằm trong nút **Tiện ích ▾** trên thanh trên (mục chỉ hiện khi dùng được, ví dụ Ngập 3D và Trình diễn chỉ ở chế độ 3D).

Khung bảng (k1180, k820): vùng chạm ≥ 36 px; chạm lên cảnh = chọn, kéo một ngón = xoay, chụm = thu phóng. Ngăn kéo **trái** đang mở: chạm lên
cảnh chỉ đóng ngăn (lần chạm đó không chọn). Ngăn kéo **phải** (thông tin, tự mở khi chọn) không đóng khi chạm cảnh: chạm đối tượng khác chọn ngay
đối tượng đó; đóng bằng ‹ / ✕, Esc hoặc bỏ chọn. Kéo / chụm vẫn xoay / thu phóng, ngăn giữ nguyên; Esc đóng ngăn trước rồi mới bỏ chọn (Esc khi
menu thanh trên đang mở chỉ đóng menu). Nhãn nổi tránh panel,
ngăn và tấm thẻ đang mở (ngăn đóng không chặn nhãn). Khung BIM phủ cả khung ở mọi kiểu (bảng dọc: trình xem trên, thông số dưới).
Ảnh duyệt 3 màn × 5 cỡ: `node scripts/khung/chup.mjs` → `tests/out/khung/<màn>-<rộng>x<cao>.png` + `tests/out/khung.html` (GPU thật; không vào git).

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `8080` | Cổng máy chủ |
| `HOST` | `127.0.0.1` | Địa chỉ lắng nghe |
| `TWIN_DATA` | `data` | Thư mục dữ liệu |
| `TWIN_BAN` | — | Xem thử bản nháp số N (`nhap-<N>`) thay cho bản đang dùng |

**`HOST=0.0.0.0` mở trang cho cả mạng LAN, và trang không có đăng nhập.** Máy chủ chỉ đọc (chỉ nhận GET/HEAD), nhưng ai vào được
địa chỉ đó đều xem được toàn bộ cảnh và số liệu.

Ảnh vệ tinh tải từ Esri nên cần mạng. Mất mạng thì trang tự chuyển sang nền sơ đồ và báo một dòng; mọi thứ khác chạy tại chỗ.

## Kiểm thử

```bash
npm test                         # test đơn vị, không cần trình duyệt
npx playwright install chromium  # một lần
npm run test:e2e                 # mở trang thật trên dữ liệu thật, ảnh chụp ra tests/out/
npm run test:toc-do              # đo tốc độ người xem cảm nhận được, so với đích (cần Chrome có card đồ hoạ)
node tests/e2e/lop-mau.mjs       # trang mẫu dùng lớp
node tests/e2e/kho-lop.mjs       # sửa một ống trong kho: người xem chỉ tải lại ô đã đổi
node tests/e2e/quan-tri.mjs      # trang quản lý: đăng nhập, sửa, công bố, quay lại, thả tệp thành lớp mới, trang công khai tự có lớp đó
node tests/e2e/mo-hinh.mjs       # mô hình 3D: thả vào, đặt chỗ, nhân bản, thay; ống dốc, hố ga; trang công khai hiện đúng chỗ
```

`npm run test:e2e` có nhiều nhóm. A–G (đợt 0): hai màn hiện có và các tình huống dễ gặp lúc demo (mất mạng, thiếu bản tile, tham số địa chỉ
lạ, đổi cỡ cửa sổ 2520 → 1512 → 1180 → 820 → 2520 giữ lô đang chọn, Dashboard luôn hiện). H–N (đợt 1, chỉ chạy khi `meta.json` có `haTang`, không thì in "Bỏ qua H–N"): Ngầm và Quy hoạch,
bấm chọn ống, Mặt cắt + trắc dọc, 2D, khôi phục vật liệu / camera sau khi đổi chế độ, cây và đèn, giờ mặc định và tỉ lệ điểm ảnh.
Các nhóm này bấm nút thật trên giao diện. Chạy bằng bộ dựng hình phần mềm (SwiftShader) nên chậm hơn máy thật nhiều lần: H–N dùng cửa sổ
1680×860 (khung `k1440`; L đổi sang 1180×820 khi đang có mặt cắt) và cả lượt chạy A–Q mất khoảng 69 phút (đo 2026-12-17, tile v53, 359 kiểm tra; `E2E_CHI_HN=1` bỏ A–F để lặp nhanh khi sửa H–N). Ảnh: `tests/out/dashboard-ngam.png`, `-ngam-quy-hoach`, `-mat-cat`, `-2d`.
Hai nhóm sau chỉ chạy khi bản dựng có dữ liệu tương ứng: O kiểm nhãn nổi (cần `nhan.json`), P kiểm hồ sơ tài sản và khung BIM (cần `tai-san/danh-muc.json`;
xem "Hồ sơ tài sản và trình xem BIM"). Q (cần `tai-san/danh-muc.json`) kiểm nhiều khung: 5 cỡ cửa sổ (2520×1080, 1920×1080, 1512×860, 1180×820 và
820×1180 có cảm ứng) × 3 màn — khung đúng; hộp mọi khối của Dashboard (cả thẻ tài sản nổi, nút chế độ nhìn, ngăn kéo, dải dưới, tấm thẻ) nằm trong
khung, không chồng nhau, khi trống / đang chọn cột đèn / chọn + Mặt cắt; vùng chạm ≥ 36 px ở khung bảng; thẻ hiện đúng chỗ; khung BIM mở được và còn
nguyên khi kéo cỡ cửa sổ 2520 → 820 → 2520; chạm chọn, kéo / chụm xoay, chạm đóng ngăn không chọn (k1180); nhãn không nằm dưới ngăn / tấm thẻ đang mở;
k820: Mặt cắt bằng hai lần chạm → tab "Dưới" có Trắc dọc. `E2E_CHI_O=1` / `E2E_CHI_P=1` / `E2E_CHI_Q=1` chỉ chạy một nhóm.

## Phiên bản tile: nháp, công bố, quay lại

Mỗi phiên bản là một thư mục tự chứa trong `data/tiles/<dự án>/`: `nhap-<N>` là bản nháp, `v<N>` là bản đã công bố (không bao giờ sửa nữa),
`hien-hanh.json` là con trỏ tới bản đang dùng. Công bố và quay lại chỉ đổi con trỏ, không build lại trang, không khởi động lại máy chủ.

```bash
npm run tiles:toi-uu -- --tu v53   # ô thô → bản nháp tự chứa (khoảng 40 giây)
TWIN_BAN=54 node server/index.mjs  # xem thử (PowerShell: $env:TWIN_BAN=54; node server/index.mjs)
npm run tiles:cong-bo -- 54        # người xem chuyển sang v54
npm run tiles:quay-lai -- 54       # dùng lại một bản còn trên đĩa
npm run tiles:ban                  # các bản đang có
npm run tiles:don                  # xoá bản cũ; không bao giờ xoá bản đang dùng, bản ghim, ô thô còn được dùng
```

Bước tối ưu gộp các ô quá nhỏ của lớp ngầm, thêm **mức nhìn xa** (từ toàn cảnh, tuyến ngầm là nét rộng cố định; camera cách dưới khoảng 1 km thì đổi
sang ống thật), tạo bản đồ Cao độ, Ngập 3D, kè, gói tải một lượt, danh mục lớp và nén sẵn. Công thức chỉnh được ở
`data/du-an/<dự án>/cong-thuc.json`; không có tệp thì dùng mặc định trong `server/tiles/cong-thuc.mjs`. Mỗi bản có `bao-cao.json`: dung lượng từng
lớp, từng ô, chỗ vượt ngân sách, phần làm không được. Tile hỏng thì không công bố được; mất một tính năng hoặc vượt ngân sách thì phải ghi `--ly-do`.

## Kho lớp 3D: sửa đối tượng, chọn phương án, công bố từng lớp

7 mạng ngầm và lô đất nằm trong **kho** `data/kho/<dự án>/`, mỗi lớp một tệp SQLite và phiên bản riêng. Sửa một ống thì chỉ dựng lại ô chứa nó (khoảng 0,2
giây), và người đã mở trang trước đó chỉ tải lại khoảng 75 KB. Các lớp nền (đường, công trình, cây, thiết bị, kè) vẫn lấy từ bản dựng `v<N>`.

```bash
npm run kho -- tinh-trang                                 # các lớp, bản đang dùng, bản nháp
npm run kho -- phuong-an cap-nuoc                         # bảng chấm: mỗi phương án tải bao nhiêu, thấy được bao nhiêu
npm run kho -- phuong-an cap-nuoc luoi+anh                # chọn tay rồi xử lý lại; `tu-dong`: trả lại cho máy chọn
npm run kho -- sua cap-nuoc "ifc:00xLFs…" dn=315 trangThai=da-lam    # sửa một đối tượng → bản nháp
TWIN_NHAP=1 node server/index.mjs                         # xem thử mọi bản nháp (PowerShell: $env:TWIN_NHAP=1; …)
npm run kho -- cong-bo cap-nuoc --ly-do "đổi ống"         # người xem thấy ngay, không khởi động lại máy chủ
npm run kho -- quay-lai cap-nuoc 1                        # dùng lại bản 1 của riêng lớp này
npm run kho -- bo-minh-hoa --cong-bo                      # bỏ ba cột số tự sinh của kho nhập trước 2026-12-23
npm run kho -- nhap-ban-dung --cong-bo                    # nhập lại từ bản dựng đang dùng (sau khi dựng lại dữ liệu IFC)
```

`npm run kho` không kèm gì in ra mọi lệnh. Máy tự chọn phương án bằng cách chấm từng cách ở ba tầm nhìn: loại cách nào thấy ít hơn 90 % so với cách thấy rõ
nhất, rồi lấy cách nhanh nhất; nhanh ngang nhau thì lấy cách đơn giản nhất.

| Phương án | Hợp với |
|---|---|
| Một tệp (`mot-tep`) | Lớp nhỏ |
| Lưới + nét từ xa (`luoi+net`) | Ống, cáp, đường |
| Lưới + ảnh từ trên (`luoi+anh`) | Nhiều vật dày đặc |
| Vật to trước + ảnh từ trên (`to-truoc+anh`) | Thành phố, cần thấy nhà cao tầng nổi khối từ xa |
| Lưới (`luoi`), Vật to trước (`to-truoc`) | Để so sánh |

Cùng mã này đã thử với thành phố giả một triệu nhà trên 36 × 36 km (máy dev, mạng giả lập 30 ms, 50 Mbps): mở 0,9 giây, bay tới một quận 0,9 giây, tới một khu
phố 0,2 giây; xử lý cả lớp 49 giây với 0,9 GB RAM; sửa một nhà 0,3–0,4 giây; tra cứu 1–90 ms.

Chưa làm được trong kho: nối PostGIS, IFC, quét laser, lặp mẫu (hàng nghìn cây, đèn dùng chung một hình). Bản đồ Cao độ, Ngập và trắc dọc vẫn tính từ bản dựng nên không đổi
theo khi sửa đối tượng trong kho.

## Trang quản lý

Mọi việc ở trên làm được trên web, kiểu GeoServer hoặc Cesium ion, không cần dòng lệnh:

```bash
npm run quan-tri                       # mở http://127.0.0.1:8090/ ; lần đầu in ra tài khoản admin và mật khẩu, chỉ một lần
npm run quan-tri:mat-khau -- <tên>     # thêm người, hoặc đặt lại mật khẩu
```

Chạy song song với `npm start`: hai máy chủ dùng chung `data/`, công bố ở trang quản lý thì trang công khai thấy ngay ở lần mở kế tiếp.

- **Thêm lớp:** thả tệp GeoJSON, CSV có cột toạ độ hoặc Shapefile nén `.zip`. Máy tự nhận dấu ngăn cách, bảng mã, cột toạ độ, hệ toạ độ (kinh vĩ độ, VN-2000 mọi kinh
  tuyến trục, UTM, Web Mercator), nêu từng dòng hỏng, cho xem trước vị trí trên bản đồ. Công bố xong thì lớp tự có trong "Lớp hiển thị" của trang chính, bấm vào vật thì
  đọc được các cột của tệp.
- **Thêm mô hình 3D:** thả tệp GLB, OBJ, hoặc `.zip` gồm mô hình và ảnh. Máy đoán đơn vị (mét, mm…) và trục đứng, nêu ảnh thiếu, dựng ba mức chi tiết (xa vài KB, lại gần mới đủ nét).
  Sau đó đặt vào chỗ: kéo mũi tên, xoay vòng tròn, bấm một điểm trên hình, hoặc gõ kinh vĩ độ. Mô hình có sẵn toạ độ VN-2000 thì tự nằm đúng chỗ. Nhân bản, thay mô hình khác được;
  dời một vật chỉ mất 0,1 giây và người xem chỉ tải lại vài KB. FBX, SKP, 3DS, IFC: xuất ra GLB trước.
- **Độ cao:** vật nằm trên mặt đất, cách mặt đất một khoảng, hoặc theo cao độ quốc gia; số lấy từ một số chung, một cột, hai cột (đầu và cuối ống, ra ống dốc) hoặc cao độ có sẵn trong
  tệp. Ống phải nói số đo ở đáy, giữa hay đỉnh. Điểm vẽ được thành hố ga, từ nắp xuống đáy.
- **Lớp ngầm:** bật công tắc này thì trên trang chính lớp nằm trong nhóm Mạng ngầm, chỉ tải ở chế độ Ngầm và Mặt cắt, bấm được qua mặt đất.
- **Sửa:** bấm vào vật trên hình 3D hoặc trong bảng; sửa thuộc tính, dời, xoá. Ra bản nháp, xem thử ngay trong trang, công bố khi vừa ý. Hai người cùng sửa một vật thì
  người lưu sau phải xem lại.
- **Mỗi lớp** có bảng dữ liệu, phương án (máy chọn hoặc tự chọn), cách hiển thị, bản đồ ô, lịch sử và quay lại, địa chỉ để dùng ở nơi khác.
- **Trang Máy chủ:** hàng đợi, bản nháp đang chờ, dọn tệp cũ, ổ đĩa, RAM.

Việc nặng chạy ở tiến trình con có trần bộ nhớ, mỗi lúc một việc: việc hỏng thì chỉ việc đó hỏng, bản đang công bố không đổi. Đo trên máy dev: tệp GeoJSON 268 MB có một
triệu nhà, đọc thử 9 giây, từ lúc bấm Thêm lớp tới lúc xem được 2 phút, đỉnh 0,85 GB RAM; tìm chữ trong một triệu dòng 1,6 giây.

| Biến môi trường | Mặc định | |
|---|---|---|
| `PORT`, `HOST` | 8090, 127.0.0.1 | Chỉ mở ra ngoài qua nginx có HTTPS |
| `TWIN_CONG_KHAI` | `http://127.0.0.1:8080` | Địa chỉ trang công khai, hiện trong mục Dùng lớp |
| `QUAN_TRI_RAM_MB` | 1536 | Trần bộ nhớ của tiến trình xử lý |
| `QUAN_TRI_TEP_MB` | 500 | Tệp tải lên lớn nhất; nginx cũng phải nới `client_max_body_size` |
| `QUAN_TRI_DUONG` | trống | Đường dẫn con khi đứng chung tên miền, vd `/quan-tri` |

Tài khoản (mật khẩu băm scrypt) và tệp đang tải lên nằm ở `data/quan-tri/`, không vào git và không vào gói `dong-goi-du-lieu.mjs`. Xem, xoá người:
`node server/quan-tri/index.mjs ds-nguoi`, `… xoa-nguoi <tên>`.

**Bản đang chạy thật:** <https://bansaoso.c2tech.vn/quan-tri/>, trên server 105. Từ 2026-12-23 server giữ bản gốc của kho lớp; `data/kho` ở máy dev chỉ để thử, đừng chép đè lên server.
Tệp systemd và nginx ở `scripts/may-chu-105/`. Lệnh trên server phải chạy bằng đúng người dùng của dịch vụ, ví dụ:

```bash
cd /opt/digitaltwin && runuser -u digitaltwin-qt -- env TWIN_DATA=/opt/digitaltwin/data /opt/node24/bin/node --no-warnings server/kho/lenh.mjs tinh-trang
```

Sao lưu: `npm run kho -- sao-luu <thư mục> [--giu 14]` nén kho của mọi dự án và tài khoản; trên server chạy tự động lúc 02:15 vào `/var/backups/digitaltwin`. Khôi phục: dừng
dịch vụ quản lý, giải nén vào `data/kho`, chạy lại.

## Máy chủ lớp

Theo chuẩn **OGC API – Features** nên QGIS (Add WFS / OGC API – Features Layer) và phần mềm GIS khác nối thẳng vào được. Chỉ đọc.

| Địa chỉ | Trả về |
|---|---|
| `/ogc/songkhoai/collections` | Danh mục lớp: tên, hộp bao, cột, số đối tượng, địa chỉ 3D Tiles |
| `/ogc/songkhoai/collections/cap-nuoc/items?loai=van&limit=10` | Đối tượng (GeoJSON), lọc theo cột; `bbox=tây,nam,đông,bắc`, `offset` |
| `/ogc/songkhoai/collections/cap-nuoc/items/<khoá>` | Một đối tượng kèm hồ sơ |
| `/3d/songkhoai/<lớp>/tileset.json` | Hình 3D (3D Tiles 1.1) cho Cesium, QGIS. Địa chỉ cố định: công bố bản mới thì nơi đang nối tự thấy |

Lớp trong kho đọc từ bản chụp SQLite của bản đang dùng; lớp nền đọc
`lop.json`, `doi-tuong/<lớp>.geojson` của bản dựng. Lớp trên 20.000 đối tượng chỉ lọc được theo cột ít giá trị khác nhau, hoặc phải kèm `bbox`.

## Dùng lớp trong trang web

```js
import { moKhoLop } from '../lop/index.js';

const kho = await moKhoLop({ canh, camera, renderer });   // THREE.Scene, camera, WebGLRenderer có sẵn của trang
kho.bat('cap-nuoc');                                      // hiện lớp; thêm { quyHoach: true } để kèm phần đang làm và chưa làm
kho.tat('cap-nuoc');
kho.danhSach({ nhom: 'ngam' });                           // có những lớp nào
const { tong, doiTuong } = await kho.tim('cap-nuoc', { loc: { loai: 'van' }, toiDa: 20 });
const van = await kho.xem('cap-nuoc', doiTuong[0].khoa);  // kèm hồ sơ
const cho = kho.viTri(106.8151679, 20.9786256);           // kinh, vĩ độ → vị trí trong cảnh
const vat = kho.chonTai(x, y);                            // bấm trúng vật nào (toạ độ màn hình −1…1) → { lop, khoa } ; lớp trong kho
kho.toSang('cap-nuoc', van.khoa, van.hinh);               // tô sáng một vật; kho.toSang(null) để thôi
// mỗi khung hình, trước khi vẽ:
kho.capNhat();
```

Tìm bản đang dùng, tải theo gói, đổi mức xa / gần, đặt đúng toạ độ và biên dịch shader trước đều nằm trong `src/lop/`; trang chính cũng dùng bộ này. Ví dụ
chạy được: `src/vi-du/lop.js`, mở tại `/vi-du/lop.html` (dự án khác: `?du-an=<mã>`).

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `index.html`, `vi-du/lop.html`, `quan-tri.html`, `build.mjs` | Mẫu trang và bộ đóng gói (esbuild → `dist/`; `--quan-tri` → `dist-quan-tri/`). Không đọc dữ liệu |
| `server/index.mjs` | Máy chủ chỉ đọc: `dist/`, `/3d/<dự án>/…`, `/ogc/<dự án>/…` (`lop-ogc.mjs`), `/mo-hinh/…`. Chỉ dùng built-in của Node |
| `server/kho/` | Kho lớp: `csdl` (SQLite), `hinh`, `chia` (chia ô), `xa` (mức nhìn xa), `dung`, `tho` (dựng ô), `cham` (chấm phương án), `lop` (vòng đời của lớp), `ve-hinh` + `mat-dat` (tệp bản đồ → hình 3D, độ cao), `doc-obj`, `mo-hinh`, `dat-mo-hinh`, `lop-mo-hinh` (mô hình 3D: đọc, ba mức, phép đặt, mục lục), `lenh` (dòng lệnh), `phuc-vu` (phần máy chủ công khai dùng) |
| `server/quan-tri/` | Máy chủ quản lý: `index`, `api`, `tai-khoan`, `hang-doi` + `tho-viec` (hàng đợi và tiến trình xử lý), `tho-tra` (tra bảng), `doc-tep`, `he-toa-do`, `nap-tep` (tệp bản đồ → lớp), `doc-mo-hinh`, `nap-mo-hinh` (mô hình 3D → vật trong lớp) |
| `src/quan-tri/` | Giao diện trang quản lý (React); hình 3D trong trang dùng đúng `src/lop/` |
| `src/lop/` | Bộ dùng lớp cho trang web (xem "Dùng lớp trong trang web") |
| `src/xem/main.js` | Điểm vào của trang: cảnh 3D, nạp tile, chọn lô, cầu nối sang dashboard |
| `src/xem/dashboard/` | Dashboard React: `logic.js` (danh sách phân hệ), `man/` (mỗi phân hệ một màn), `components/`, `du-lieu/` (số đếm từ bản dựng) |
| `src/scene/`, `src/saban/` | Ánh sáng, vật liệu, ảnh vệ tinh, phép chiếu |
| `server/tiles/` | Bộ dựng 3D Tiles từ `data/du-an/` (xem "Dựng lại tile" bên dưới) |
| `scripts/ifc/` | Chuyển IFC sang dữ liệu trung gian (Python, chạy tay ở máy dev) |
| `sample_html/` | Bộ mẫu 11 màn dùng làm chuẩn bố cục |
| `models/` | Mô hình GLB gốc |

Thêm một phân hệ: viết màn trong `src/xem/dashboard/man/`, khai trong bảng `MAN` của `App.jsx`, đổi `coMan: true` cho mục đó
trong `PHAN_HE` (`logic.js`).

### Môi trường Python cho IFC

Chỉ cần khi chuyển IFC sang dữ liệu trung gian (`scripts/ifc/`), chạy tay ở máy dev:

```
python -m venv .venv-ifc
.venv-ifc/Scripts/pip install -r scripts/ifc/requirements.txt
.venv-ifc/Scripts/python -m pytest scripts/ifc/tests -q
```

Xuất file trung gian hạ tầng (ghi `data/du-an/<id>/ifc/ha-tang/*.json` và `ifc/cao-do-lo.json`, cần `ifc/giao-thong-hien-trang.json` có sẵn; ~2 phút):

```
.venv-ifc/Scripts/python scripts/ifc/xuat_ha_tang.py --du-an songkhoai [--bo-mon cap-nuoc thoat-mua]
```

## Chế độ nhìn và hạ tầng ngầm

Bốn nút **2D | 3D | Ngầm | Mặt cắt** ở cuối phải thanh chỉ số (mờ nếu bản dựng không có hạ tầng ngầm).

| Chế độ | Làm gì |
|---|---|
| 3D | Như đợt 0. Camera phối cảnh, không xuống dưới mặt đất |
| 2D | Camera trực giao nhìn thẳng xuống (bản đồ phẳng) |
| Ngầm | Mặt đất mờ còn 25 %, nhà ẩn, tắt đổ bóng (nhanh hơn ~1/3), hiện các mạng ngầm đang bật; camera được chui xuống dưới mặt đất |
| Mặt cắt | Mặt phẳng cắt đứng qua hai điểm bấm trên mặt đất; hiện bảng **Trắc dọc** thay bảng dưới của màn |

- **Mạng ngầm:** mục "Mạng ngầm" trong bảng "Lớp hiển thị" (gập sẵn, bấm để mở). 7 công tắc theo bộ môn, màu: thoát nước mưa `#2BB3B1`,
  cấp nước `#3B82F6`, nước tái sử dụng `#8B5CF6`, thoát nước thải `#8B5E3C`, điện trung thế `#E5484D`, điện hạ thế & chiếu sáng `#F59E0B`,
  thông tin liên lạc `#F97316`. Bật một bộ môn không đổi chế độ nhìn.
- **Quy hoạch:** công tắc "Hiện phần theo quy hoạch" thêm phần *đang làm* và *chưa làm* của mỗi mạng, vẽ mờ (lớp `qh-*`). **Mặc định bật ở mọi chế độ**
  (ở 3D cũng tải `qh-thiet-bi`); tắt thì chỉ còn phần *đã làm*. Trạng thái thi công của từng đối tượng suy theo mảnh đường gần nhất trong 30 m (xem Giới hạn).
- **Chọn đối tượng:** bấm vào ống, hố ga, van, tủ, trạm… (ở Ngầm hoặc Mặt cắt, hoặc thiết bị nổi ở mọi chế độ). Từ tile v49 mở **thẻ tài sản**
  (thông số IFC, xem "Hồ sơ tài sản và trình xem BIM"); bản dựng cũ không có hồ sơ thì thẻ chỉ hiện bộ môn, DN, vật liệu, cao độ đáy,
  chiều dài, trạng thái, mã IFC. Nút ✕ (hoặc phím Esc) bỏ chọn.
- **Mặt cắt + trắc dọc:** bấm hai điểm trên mặt đất (lần ba bắt đầu lại). Phía gần camera bị cắt bỏ. Bảng Trắc dọc vẽ **một tuyến**: trong các bộ môn
  đang bật, chọn mạng có tuyến ống đi liền dọc mặt cắt dài nhất (cách mặt cắt ≤ 15 m, lệch hướng ≤ 30°); trục ngang là lý trình, trục dọc là cao độ,
  dải ống giữa đáy và đỉnh, đường mặt đất nét đứt, vạch đứng tại hố ga / van. Tắt bớt mạng ở "Lớp hiển thị" để xem tuyến khác. Không có ống gần:
  "Không có tuyến ống gần mặt cắt".
- Bốn nút có ở mọi khung (xem "Cỡ màn hình"); bảng Trắc dọc ở khung bảng ngang nằm trong dải dưới, ở khung bảng dọc trong tab "Dưới".

## Dựng lại dữ liệu hạ tầng từ IFC

Chỉ cần khi có IFC mới hoặc đổi quy tắc. IFC gốc nằm ở `data/du-an/songkhoai/ifc/` (không vào git). Python chỉ chạy tay ở máy dev; máy chủ và build
web không cần Python.

1. Môi trường (một lần): xem "Môi trường Python cho IFC" ở trên (`python -m venv .venv-ifc`, `pip install -r scripts/ifc/requirements.txt`).
2. Xuất file trung gian (≈ 2 phút): `.venv-ifc/Scripts/python scripts/ifc/xuat_ha_tang.py --du-an songkhoai`. Ghi `ifc/ha-tang/<bộ môn>.json`,
   `ifc/ha-tang/mang-<bộ môn>.json` (đồ thị 5 mạng) và `ifc/cao-do-lo.json`.
3. Xuất mặt đường + hè theo thiết kế (≈ 1 phút): `.venv-ifc/Scripts/python -I -X utf8 scripts/ifc/giao_thong_thiet_ke.py --du-an songkhoai`. Đọc
   `ifc/goc/02_GiaoThong.ifc`, ghi `ifc/giao-thong-thiet-ke.json` (mảnh mặt đường và hè cắt lưới ≤ 20 m, đỉnh có cao độ IFC). Không có tệp này thì bộ dựng
   tile tự sinh đường như v18.
4. Dựng tile (≈ 17 giây trên dữ liệu thật, thêm kiểm bằng `3d-tiles-validator`): `npm run tiles:build -- --du-an songkhoai --giu 30`. Ra `data/tiles/songkhoai/v<n>/`;
   đây là **ô thô**: chạy tiếp `npm run tiles:toi-uu -- --tu v<n>` rồi công bố (xem "Phiên bản tile"), nếu không trang chạy chậm và thiếu Cao độ, Ngập 3D. Không có `ifc/ha-tang/` thì bộ dựng chạy như v18, không lỗi.
5. Kiểm số liệu giao thông (≈ 20 giây): `node scripts/do-giao-thong/kiem.mjs` — không đơn vị cây / bụi / đèn nào trong nước, không tam giác mặt đường
   nào có trọng tâm trong hào nước, `meta.giaoThong.khoetLoi = 0`; sai thì thoát mã 1. Chụp 8 ảnh kiểm: `node scripts/do-giao-thong/chup.mjs` (ra `tests/out/gt-*.png`).

Giao thông trong cảnh **theo thiết kế** (spec 7.9): mặt đường `#7d7f82` và hè `#cfccc4` lấy từ slab của `02_GiaoThong.ifc`; hào nước và dải cỏ giữa trục chính
khoét khỏi mặt đường; cây, bụi, đèn IFC bỏ bản nằm trong nước (mọi loại) hoặc trên mặt đường (cây, bụi); cây ước tính chỉ bù trong bán kính 25 m quanh cây / bụi IFC.
Cây ước tính giảm từ 2447 (v27) còn 44 (v28): cây, bụi IFC nay lấy mọi trạng thái; trong 3926 ứng viên có ~85 % rơi vào slab mặt đường IFC (phủ cả hành lang) nên bị bỏ theo spec 7.9 điểm 8; riêng quy tắc 25 m thì còn giữ ~504.
Kênh giữa đường: lô Sông, kênh (`Songsuoi`) nằm ≥ 50 % dưới mặt đường IFC là dải giữa hai đường một chiều — vẽ nước, khoét khỏi mặt đường, bỏ cây trong kênh (spec 7.9 điểm 4b).
Ngã giao trên trục có hào: mặc định có đường vượt hào; hộp `hienTrang.haoLien` (`[x0, y0, x1, y1]` m cục bộ, như `vungBoNuoc`) cho hào liền qua ngã giao (hiện có n4).
Đầu hào nước luôn bo nửa tròn (bán kính = nửa bề rộng hào): `src/saban/hao-bo-cong.js` (`boCongHao`) thay mảnh hào bị cắt vuông ở ngã giao / hộp `vungBoNuoc`. Kênh giữa đường (lô Songsuoi dưới mặt đường IFC) cũng bo tròn: `vienThuocKenh` — viên thuốc trong lô, phần lô còn lại là mặt đường. Quanh hào (hành lang ±12 m ngoài mép) không có nước nào khác ngoài hào: `gonHaoCuaHanhLang` / `gonHao` trừ các dải nước thò ra ngoài đầu hào bo tròn.

Lô cây xanh chuyên dụng (`Cayxanhchuyendung`) rộng ≥ 20 m (`RONG_HAO_CXCD`, bề rộng ước tính 4·diện tích / chu vi) nằm ≥ 50 % dưới mặt đường IFC cũng là hào giữa hai đường: `kenhGiuaDuong` trả `loai: 'cxcd'`, xử lý như kênh (bo tròn, khoét mặt đường, thêm nước, bỏ mảng xanh / cây trong nước), `meta.giaoThong.kenhGiuaCxcd`.

Hào giữa đường nhánh liền mạch (spec 7.9 điểm 4e): hai viên thuốc kênh liên tiếp trên cùng tim đường (kể cả khi đường gồm nhiều tim quy hoạch nối đuôi — `ghepTim`, dùng cả cho viên thuốc từng lô: lô trải qua hai tim vẫn phủ hết) cách nhau < 120 m và không có ngã giao trong khe được nối thành một hào (`noiKenhLienTiep`, `meta.giaoThong.kenhNoi`); khe có ngã giao giữ hai đầu tròn.
Xe chạy không còn trong trang xem (đã bỏ, kèm `mang-duong.json`).

Cờ của bộ dựng (`server/tiles/worker.mjs`):

| Cờ | Ý nghĩa |
|---|---|
| `--du-an <mã>` | Dự án trong `data/du-an/` (bắt buộc) |
| `--giu <n>` | Số bản tile giữ lại (mặc định 3; dữ liệu thật dùng `--giu 30`) |
| `--data <thư mục>` | Thư mục dữ liệu (mặc định `data`, hoặc `SABAN_DATA`) |
| `--khong-xuong-mau` | Tắt xưởng mẫu tự điền (`nguon: demo-tu-dong`; dữ liệu `songkhoai` 80: 63 cũ + 17 lô lấp; `hien-trang-lo.json` cũng bỏ các lô đó) |
| `--khong-cay-uoc-tinh` | Tắt cây ước tính dọc đường (chỉ còn cây IFC) |
| `--khong-bien-the-mai` | Tắt biến thể màu mái |

**Hiệu chỉnh toạ độ** `scripts/ifc/hieu-chinh.json`: cộng vào toạ độ cục bộ khi xuất, theo từng file. Hiện chỉ `04_CapNuoc.ifc` bị dời
**+15,5 m về Đông, −203,0 m về Bắc** (đo bằng khớp ống với các mạng khác). **Con số này chờ đơn vị thiết kế xác nhận**: nếu họ nói file gốc đúng
vị trí thì xoá mục `cap-nuoc` và chạy lại bước 2–4.

**Sửa hệ toạ độ cục bộ của IFC (2026-12-13):** từ đợt 1 đến v27, bộ xuất Python đổi toạ độ IFC sang mét cục bộ bằng phép chiếu cầu (R = 6378137), còn cảnh dùng
ellipsoid WGS84 (`src/saban/proj.js`) — mọi đối tượng IFC (ống, cây, đèn, cao độ lô) lệch Bắc–Nam khoảng 0,54 % so với cảnh, tới 6,4 m ở rìa khu. Nay
`scripts/ifc/ifc_geo.py` dùng đúng ellipsoid như cảnh; ống, cây, đèn từ v28 nằm đúng chỗ. Các tệp `ifc/ha-tang/*.json`, `mang-*.json`, `cao-do-lo.json`,
`giao-thong-thiet-ke.json` đã xuất lại (bản cũ giữ dạng `*.bak-2026-12-13`). **Hệ quả cho `hieu-chinh.json`:** độ dời cấp nước (−203 m Bắc) đo trong hệ cũ nên giờ
còn lệch khoảng 1,1 m; đơn vị thiết kế xác nhận vị trí cấp nước thì đo / quyết định lại.
**Lưu ý:** tâm ô trong `ifc/do-anh/o.json` và các vòng trong `sua.json` được đo tay trong hệ cầu cũ (lệch Bắc–Nam tới ~6 m); nếu chạy lại `giao_thong_hien_trang.py` thì phải đổi sang hệ mới trước.

## Hiệu năng

### Tải cảnh đầu tiên

Trang hỏi máy chủ đúng một câu "đang dùng bản nào" (`meta.json`); mọi tệp khác nằm dưới `/3d/<dự án>/v<N>/` và được trình duyệt giữ lâu dài.
Shader được biên dịch ngoài luồng vẽ (`src/scene/stage.js`): phần nào xong thì hiện trước, trang không đứng hình. Biểu đồ và danh mục tài sản tải
sau khi cảnh đã hiện. Đo 2026-12-22, trung vị 5 lượt, hồ sơ trình duyệt mới, i5-10400F + RTX 3050, giả lập trễ 30 ms và 50 Mbps
(`npm run test:toc-do`):

| | Trước (v53) | Sau (v54) |
|---|---|---|
| Mở trang lần đầu: nhà xưởng hiện / hết khựng | 1,9 s / 4,0 s | 1,4 s / 1,5 s |
| Mở lại trang | 0,96 s | 0,72 s |
| Bật Ngầm lần đầu | 6,8 s, 570 yêu cầu, 6 MB | 0,54 s, 1 yêu cầu, 55 KB |
| Bật Ngầm khi mở lại | 4,5 s | 0,26 s |
| Máy yếu (CPU chậm 4 lần): bật Ngầm lần đầu | 18,3 s | 1,7 s |

Máy yếu vẫn giật sau khi tải xong vì mỗi khung hình phải vẽ khoảng 900 lệnh; chưa xử lý.

Để kiểm tra bằng Playwright, chạy `npm run build` rồi `node tests/e2e/first-view.mjs sau`.
Có thể đặt `CHROME_PATH` trỏ đến Chrome đã cài. Kịch bản dùng trang Tài sản với nền Sơ đồ ở 1280 × 720,
không tải ảnh Esri. Nhật ký ghi số byte tài nguyên cùng nguồn sau nén, số yêu cầu, thời gian đến khi thấy
công trình và đến khi các lớp ban đầu tải xong. Ảnh chụp nằm trong `tests/out/sau-*.png`.

Đo bằng `scripts/do-hieu-nang/fps3.mjs` (3D) và `scripts/do-hieu-nang/fps-ngam.mjs` (Ngầm), chạy từ gốc dự án (`npm run build` trước; cần `data/`): Chromium có cửa sổ, GPU thật,
2520×1080, camera xoay liên tục. (Các bản thử khung ảnh khác nằm ở `.superpowers/`, thư mục này **không vào git**.)
Máy dev **không có card rời** (Intel UHD 630 tích hợp); máy demo là MacBook M1 Pro nên đây chỉ là cận dưới.

Máy đo: **Intel(R) UHD Graphics 630**, **2520×1080**, `deviceScaleFactor` 1, mỗi mốc 4 giây, tile **v28**, ngày 2026-12-13. "Lệnh vẽ" và "tam giác" là `renderer.info.render`
của một khung hình, **gồm cả lượt vẽ bóng**. Chế độ Ngầm **tắt đổ bóng** (mặt đất mờ 25 %, nhà ẩn nên bóng không mang thông tin; `cauHinhCanh(...).bong`) và bật lại khi rời Ngầm.
Từ v28 công tắc **Quy hoạch mặc định bật** (ở 3D cũng tải lớp `qh-thiet-bi`); số "trước" là v26–v27 (Quy hoạch mặc định tắt) đo 2026-12-12.

| Cảnh | Lệnh vẽ | Tam giác | Khung hình/giây (trước) | Tệ nhất |
|---|---:|---:|---:|---:|
| 3D toàn cảnh, mặc định (Quy hoạch bật) | 2.370 | 1,54 triệu | 26,1 (25,5–26,7) | 17,5 |
| 3D, tắt Quy hoạch | 2.230 | — | 28,6 | — |
| 3D, **bật nhãn**, toàn cảnh (v42, 10 nhãn hiện) | — | — | 26,8 (6 lượt: 26,8 / 26,8 / 26,2) | — |
| 3D, **tắt nhãn**, toàn cảnh (v42) | — | — | 26,9 (26,8 / 26,9 / 26,9) | — |
| 3D, **bật nhãn**, bay gần dãy lô CN-L (600 m, nghiêng 70°, 5 nhãn hiện) | — | — | 11,8 (6 lượt: 10,7–13,7) | — |
| 3D, **tắt nhãn**, cùng góc | — | — | 11,3 (6 lượt: 9,3–13,6) | — |
| 3D toàn cảnh, mặc định (**v43**, +17 công trình lấp lô) | — | — | **24,2** (nhãn bật 24,9 / tắt 25,0; v42: 26,1 / 26,8 → −7–8 %) | — |
| 3D, bay gần dãy lô CN-L (v43) | — | — | **11,1** (v42: 11,8) | — |
| 3D, tắt bóng đổ | 1.385–1.468 | — | 37,6–39,1 (38,9) | — |
| 3D, tắt lớp Nhà xưởng | 1.475–1.489 | — | 28,8–30,6 (29,5) | — |
| **Ngầm**, 7 mạng đã làm, tắt Quy hoạch (bóng tắt) | 1.102 | 1,10 triệu | **34,3** (34,7) | 26,2 |
| **Ngầm + Quy hoạch** (mặc định), 15 lớp (bóng tắt) | 1.576 | 1,47 triệu | **26,7** (27,6) | 20,9 |
| Ngầm + Quy hoạch, ép bật bóng (so sánh) | 2.627 | 2,48 triệu | 18,1 (21,3) | 14,6 |
| Về 3D sau khi rời Ngầm (bóng bật lại) | 2.221 | 1,46 triệu | 27,1 (26,6) | 17,4 |

Nhãn nổi (v42, đo 2026-12-14, `fps3.mjs`: xen kẽ bật / tắt, đảo thứ tự mỗi lượt, trung vị; kiểm `xem.nhan.tat()` và số nhãn hiện sau mỗi lần đổi công tắc):
toàn cảnh **bật 26,8, tắt 26,9 khung/giây → tụt 0,4 %**; bay gần dãy lô CN-L **bật 11,8, tắt 11,3 → −4,4 %** (trong nhiễu đo ±2 fps: ở góc nặng này khung hình ~11 fps dao động lớn hơn mọi chênh do nhãn, nên con số này không chứng tỏ nhãn làm nhanh hơn).
Yêu cầu ≤ 5 % (spec 7.10 điểm 2): toàn cảnh đạt (0,4 %); góc gần lô nằm trong nhiễu đo, không phân biệt được với 0. Nhãn là phần tử DOM, chỉ đổi `transform` khi ma trận camera đổi, nên không thêm lệnh vẽ.
Cùng đợt đo (toàn cảnh): Quy hoạch tắt 27,1, bóng tắt 36,0, nhà tắt 27,7.

**v43 (lấp 17 lô, 2026-12-14):** lớp `cong-trinh` nặng thêm 12,5 → 15,9 MB trên đĩa (17 GLB khớp lô, nhiều texture lặp); tổng GLB nạp ~445 MB trong trần bộ nhớ đệm chung 0,7 GB (còn ~255 MB dự trữ). Chỉ lớp `lo` có bộ nhớ đệm riêng và cảnh báo khi bị từ chối; các lớp khác (kể cả `cong-trinh`) dùng bộ nhớ đệm chung **không có chốt chặn** — thêm công trình nữa thì phải đo lại `stats.refused`.
**Việc phải làm trước buổi demo:** đo lại trên M1 Pro (đoạn mã dưới; mục tiêu ≥ 50 khung/giây); nếu thấp thì cắt / chia sẻ texture lặp trong GLB khớp lô (~90 MB).

**Nhiều khung (2026-12-17, `scripts/do-hieu-nang/fps-khung.mjs`, Intel UHD 630, Tổng quan, camera xoay, xen kẽ bản `main` / nhánh, trung vị):**
1512×860 — `main` ẩn Dashboard (cửa sổ < 1600 px) **25,4**, nhánh hiện Dashboard khung `k1440` **25,9** khung/giây (5 lượt; −2 %, không tụt);
2520×1080 (`k2520` cả hai) **21,8 / 22,1** (3 lượt; −1,4 %). Đổi khung chỉ chạy khi `resize` / `orientationchange`, không thêm việc mỗi khung hình.

Đọc số: GPU tích hợp ở 2520×1080 chưa đạt 30 khung/giây ở 3D mặc định (bóng đổ chiếm gần 1/3 thời gian khung hình); Ngầm 7 mạng 34,3, Ngầm + Quy hoạch (nay là mặc định) 26,7.
Đợt sửa giao thông gần như không đổi hiệu năng: số tam giác giảm (bỏ vỉa hè tự sinh và gần 4.200 cây, bụi, đèn trong nước / trên đường; mặt đường IFC thêm 14.448 tam giác),
số lệnh vẽ ở 3D tăng nhẹ vì Quy hoạch mặc định bật (thêm `qh-thiet-bi`). Tổng tam giác
riêng của các lớp ngầm (đã làm + quy hoạch) là 561.928 (`meta.json` → `haTang.stats`), dưới trần 600.000. Số trên **không** thay cho số đo ở máy demo (MacBook M1 Pro, xem dưới).

### Đo trên MacBook M1 Pro

Mở trang ở Chrome toàn màn hình (`npm start`, vào `http://127.0.0.1:8080/`), chờ tile nạp xong (thanh trạng thái biến mất), rồi dán vào console
(F12; Chrome có thể đòi gõ `allow pasting` trước khi cho dán). Để đo Ngầm: bấm **Ngầm** (Quy hoạch đã bật sẵn), chờ ~10 giây rồi dán lại; muốn đo Ngầm 7 mạng thì tắt "Hiện phần theo quy hoạch" trước.

```js
(async () => { const x = window.xem, id = setInterval(() => x.stage.rotate(0.6), 16), ts = []; let t0 = performance.now(), last = t0;
  await new Promise(r => { const f = n => { ts.push(n - last); last = n; n - t0 < 5000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
  clearInterval(id); ts.shift(); const s = [...ts].sort((a, b) => a - b), i = x.stage.renderer.info.render;
  console.log(`fps TB ${(1000 / (ts.reduce((a, b) => a + b) / ts.length)).toFixed(1)} · tệ nhất 1% ${(1000 / s[Math.floor(s.length * 0.99)]).toFixed(1)} · ${i.calls} lệnh vẽ · ${i.triangles} tam giác`); })();
```

Đọc con số "fps TB": **≥ 50 khung hình/giây là mượt**; 30–50 chấp nhận được; dưới 30 báo lại kèm dòng in ra.

## Công trình đặc biệt

`data/du-an/<id>/cong-trinh-dac-biet.json` liệt kê các lô hạ tầng kỹ thuật (`DAT_HTKT_Hatangkhac_HT`), dịch vụ (`DAT_Dichvu_HT`) và sân bóng `CX-08`
kèm hai điểm của nền (Trục chính, Cổng chính) — nguồn cho nhãn nổi và bảng đối chiếu ảnh vệ tinh. Tệp được sinh một lần từ dữ liệu thật,
**sau đó chủ dự án sửa tay** (`ten`, `congNang`, `nguon`); bộ dựng tile coi nó là đầu vào (đổi tệp là dựng lại).

```bash
node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an songkhoai            # ghi tệp nếu chưa có, in bảng
node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an songkhoai --ghi-de   # sinh lại, ĐÈ lên bản đã sửa tay
```

`congNang`: `xlnt` | `dien` | `cap-nuoc` | `ho-dieu-hoa` | `dieu-hanh` | `dich-vu` | `the-thao` | `khac`. `nguon`: `hien-trang` (khoanh từ ảnh vệ tinh)
| `minh-hoa` (đặt minh hoạ). Lô chưa có chỗ đặt (`moHinh` —) lấy tên theo loại lô. Bảng sinh từ dữ liệu `songkhoai`:

| Mã lô | Tên | Công năng | Mô hình | Nguồn |
|---|---|---|---|---|
| CC-01 | Khu điều hành (hiện trạng) | `dieu-hanh` | `mh-206cbee4` | `hien-trang` |
| CC-02 | Khu dịch vụ CC-02 | `dich-vu` | — | `minh-hoa` |
| CC-03 | Khu dịch vụ CC-03 | `dich-vu` | — | `minh-hoa` |
| CX-08 | Sân bóng đá 7 người | `the-thao` | `mh-c9db3893` | `minh-hoa` |
| HT-01 | Trạm xử lý nước thải số 2 (hiện trạng) | `xlnt` | `mh-af45c6f8` | `hien-trang` |
| HT-02 | Trạm cấp nước sạch (hiện trạng) | `cap-nuoc` | `mh-0525abda` | `hien-trang` |
| HT-03 | Khu hạ tầng kỹ thuật HT-03 | `khac` | — | `minh-hoa` |
| HT-04 | Trạm xử lý nước thải số 1 | `xlnt` | `mh-25f48359` | `minh-hoa` |
| HT-05 | Khu hạ tầng kỹ thuật HT-05 | `khac` | — | `minh-hoa` |
| HT-06 | Trạm biến áp 110 kV số 2 (hiện trạng, đang hoàn thiện) | `dien` | `mh-c79b36fd` | `hien-trang` |
| HT-07 | Hồ điều hoà + cụm xử lý nước (hiện trạng) | `ho-dieu-hoa` | `mh-74048ac2` | `hien-trang` |
| HT-08 | Trạm biến áp 110 kV số 1 | `dien` | `mh-33905995` | `minh-hoa` |

Hai điểm nền: Cổng chính = chỗ tim 0 cắt `nen.ranh`, phía đầu mút gần ranh hơn; Trục chính = trung điểm theo chiều dài của đoạn tim 0 nằm trong ranh
(nhiều đoạn → đoạn dài nhất). Ở dữ liệu `songkhoai` tim 0 chạy trong khe ~20 m giữa 4 mảnh ranh nên không cắt ranh thô: bộ lập dùng bao lồi của ranh
(Cổng chính 106.796764, 20.988509; Trục chính 106.824218, 20.974861). Lệch thì sửa tay `diem` trong tệp.

## Lấp lô xây dựng trống

Từ tile **v43** 17 lô xây dựng trước đây trống (CN-L-01/03/04, CN-M-03/07, CN-S-09…12, CN-XL-01…04, HT-03, HT-05, CC-02, CC-03) có công trình 3D minh hoạ khớp lô (spec 7.11, `scripts/lap-lo/lap-lo-trong.mjs`). Thẻ "Thông tin lô đất" của các lô này có nhóm **Hiện trạng**: "Công trình: minh hoạ theo quy hoạch", "Mặt bằng: đã san lấp | chưa giải phóng mặt bằng". Dữ liệu: `hien-trang-lo.json` cạnh `meta.json` (`{ <mã lô>: 'da-san-lap' | 'chua-gpmb' }`, publish ghi từ `thuocTinh.hienTrang` của các chỗ đặt lớp công trình **thật sự dựng** — `--khong-xuong-mau`, `cho-dat`, thiếu mẫu thì lô không có mục); bản dựng cũ không có tệp → thẻ lô như trước. Bảng công trình đặc biệt có cột `hienTrang` tuỳ chọn; thêm `hienTrang` và điền `moHinh` (đang null) cho dòng đã có mà không đụng tên chủ dự án sửa, không đổi gì thì không ghi lại: `node scripts/dot-2/lap-cong-trinh-dac-biet.mjs --du-an songkhoai --cap-nhat-hien-trang`.

Bộ nhớ đệm tile (3d-tiles-renderer, trần mặc định 0,4 GB dùng chung mọi lớp): từ v43 tile dùng ~445 MB nên `src/xem/main.js` nâng trần các lớp chung lên 0,7 GB và cho lớp `lo` bộ nhớ đệm riêng (không bị lớp khác chiếm chỗ). Ô nào bị từ chối vì đầy được đếm ở `xem.tiles.<lớp>.stats.refused` (> 0 = đang thiếu bộ nhớ đệm; riêng lớp lô, không có lô nào nạp mà `refused > 0` thì console in `lớp lô: … LRU từ chối`). Kiểm: `Object.values(xem.tiles).map(t => t?.stats.refused)` và `xem.tiles['tat-ca'].lruCache.cachedBytes`; e2e phần B kiểm lớp lô nạp được và `refused === 0`.

```bash
node scripts/lap-lo/chup.mjs     # → tests/out/lap-lo-<mã>-{nghieng,xuong}.png cho 6 lô (không vào git)
```

### Làm đẹp nhà xưởng mẫu bằng Blender

Bốn mẫu `models/factory_template_{S,M,L,XL}.glb` có thêm chi tiết do Blender dựng (spec
`docs/superpowers/specs/2026-12-21-blender-lam-dep-xuong-design.md`):
- pin mặt trời phủ 51–59% mái;
- mái gió, quả cầu thông gió và máy lạnh trên mái dốc;
- cột thép, máng xối, ống thoát nước;
- mái che cửa, đệm chắn xe, cột chắn và biển tên.

Chi tiết là các nút con `factory_building_01_details_<nhóm>` của `factory_building_01`. Ngoài vật liệu mới
`solar_panel`, chúng dùng lại vật liệu có sẵn, nên web tô như phần còn lại của xưởng. Có ba bước:
1. `scripts/blender/khung-xuong.mjs` đo khung xưởng.
2. `scripts/blender/dung-chi-tiet.py` (chạy trong Blender) dựng chi tiết.
3. `scripts/blender/ghep-chi-tiet.mjs` ghép chi tiết vào mẫu.

Cần Blender 5.3 (mặc định `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`, hoặc đặt biến `BLENDER`):

```bash
node scripts/blender/lam-dep-xuong.mjs --chay-thu    # đo → Blender → ghép → in bảng ngân sách, không ghi
node scripts/blender/lam-dep-xuong.mjs [--mau M,XL]   # ghi đè models/ (chạy lại an toàn, không cộng dồn)
blender -b -P scripts/blender/xem-truoc.py -- <glb> <png> [factory_building_01]   # thống kê + ảnh xem trước (đường dẫn ảnh tuyệt đối)
```

Ngân sách mỗi mẫu: ≤ 8000 tam giác thêm, đúng 1 vật liệu mới, ≤ 250 KB thêm, pin phủ 50–60% mái. Vượt thì báo và
không ghi. Lần chạy 2026-12-21 thêm 1,2–2,9 nghìn tam giác và 88–205 KB mỗi mẫu. Test nằm ở
`tests/blender-*.test.mjs`; các test gọi Blender tự bỏ qua nếu máy không có Blender.

Cảnh web **chưa** dùng mẫu mới. Phải lắp lại các lô CN và dựng lại tile trước (giai đoạn 2, cần gói dữ liệu đầy
đủ `--day-du`).

## Nhãn nổi và so ảnh vệ tinh

Từ tile **v42** trang xem có lớp nhãn (`src/xem/nhan.js`, dữ liệu `nhan.json` cạnh `meta.json`, 102 nhãn: 12 công trình đặc biệt + Trục chính + Cổng chính + 88 lô công nghiệp):
chấm màu theo công năng và hộp chữ nổi trên cảnh. Nhãn công trình / trục / cổng hiện ở mọi khoảng cách (chồng thì công trình thắng), nhãn lô công nghiệp chỉ hiện khi camera cách < 800 m;
ở chế độ Ngầm và Mặt cắt chỉ có nhãn công trình. Bấm nhãn công trình / lô: bay tới lô, chọn lô và chuyển sang phân hệ Đất đai (như bấm lô trên cảnh); riêng Mặt cắt (cảnh không chọn lô) và khi lớp lô hỏng chỉ bay tới điểm nhãn; Trục chính / Cổng chính bay tới điểm đó. Lớp nhãn không bắt chuột (cuộn, chụm, kéo trên nhãn vẫn điều khiển camera; bấm nhãn kiểm theo toạ độ ở sự kiện thả chuột, kéo quá 4 px không tính là bấm). Công tắc **Nhãn** trong "Lớp hiển thị", mặc định bật. Bản dựng cũ (≤ v40) không có `nhan.json`: trang chạy như trước, chỉ không có nhãn.

So ảnh cảnh dựng với ảnh vệ tinh (spec 7.10 điểm 3), cần `dist/`, `data/` và Internet (nền vệ tinh Esri tải trực tiếp; ngoại tuyến thì ảnh vệ tinh trống):

```bash
node scripts/so-anh/chup.mjs     # → tests/out/so-anh.html + 12 ảnh tests/out/so-anh-<k>-{canh,ve-tinh}.png (không vào git)
```

6 vị trí: toàn cảnh, Cổng chính (toạ độ `diem` của bảng công trình đặc biệt), cụm XLNT HT-04, trạm biến áp HT-08, trục chính đoạn giữa, khu xưởng CN-L-12. Mỗi vị trí hai ảnh: cảnh đầy đủ (kèm nhãn) và chỉ nền vệ tinh
(mọi lớp tile, kể cả đường ranh lô, và nhãn đều ẩn; script kiểm trong trang trước khi chụp). Mở `tests/out/so-anh.html` để xem từng hàng hai ảnh cạnh nhau.

## Hồ sơ tài sản và trình xem BIM

Từ tile **v49** (kênh nhiều phần rời đủ số đo từ **v50**) mọi thiết bị, tuyến ống / cáp, cây, kênh / hồ và 12 công trình hạ tầng có hồ sơ: bấm trên cảnh (cột đèn, cây, kênh / hồ, công trình lớn,
ống / thiết bị như trước) mở **thẻ tài sản** — nhóm "Thông số (IFC)" và "Vị trí & cao độ" đọc từ IFC. Nút
**Xem mô hình BIM** mở khung 360° (xoay, khung dây, cắt lớp ngang, thước kích thước theo IFC, danh sách bộ phận); cảnh 3D tạm dừng khi khung mở,
✕ / Esc đóng khung (Esc lần nữa bỏ chọn). Màn **Tài sản & Bảo trì** (`?phan-he=tai-san`): KPI, cây Bộ môn → Loại → Đối tượng đếm thật từ IFC;
bấm một đối tượng thì bay tới (tuyến: điểm giữa theo chiều dài) và chọn nó. Bản dựng cũ (≤ v47) không có hồ sơ:
thẻ như trước, nút BIM mờ, màn Tài sản báo "Bản dựng chưa có danh mục tài sản — dựng lại tile".

**Đối tượng ngầm** (tile **v53**): chọn ống / cống / ống luồn hoặc hố ga chìm thì thẻ hiện ngay (camera bay sau) và dấu chọn **nhìn xuyên** đất,
nhà, cây (cam, vẽ đè): trụ theo trục thật của tuyến, hộp đúng kích thước của thiết bị điểm, kèm **cọc + nhãn "sâu X,X m"** từ mặt đất thật (`zMat`:
mặt đường IFC, không thì cao độ lô; tuyến lấy tại trung điểm trục) xuống đỉnh đối tượng. **Cống hộp / thân cống** (tên loại không có DN:
`CongNgang_*`, `Than_Cong*`… — 156 phần tử thoát nước mưa) vẽ **theo hình IFC thật** (GLB riêng từng phần tử, `bim/phan-tu/`), không còn
các trụ tròn chéo nhau; khung BIM của chúng mở đúng GLB đó, không co giãn. Từ tile **v53** cả **lớp ngầm** (`ngam-thoat-mua`, `qh-thoat-mua`)
cũng vẽ cống hộp theo hình IFC, bản **tối giản** (`server/tiles/hinh-cong-ifc.mjs`: GLB thô → hàn đỉnh → giản lược meshoptimizer tới ≤ 300 tam
giác hoặc sai số 0,3 m; 37 900 → 24 478 tam giác cho 156 cống) thay các trụ; chọn / khung BIM vẫn dùng GLB đầy đủ. Cống thiếu GLB giữ trụ. Thẻ tuyến có "Cao độ mặt đất", "Chiều sâu" (đỉnh ống tới mặt đất) và
nhóm **"Kết nối"** (suy từ hình học IFC — IFC không ghi quan hệ nối): hố ga / cửa xả / trạm bơm / van / trụ cứu hoả cùng bộ môn có tâm cách đầu
mút tuyến ≤ max(dài, rộng) / 2 + 1 m (không thì kênh / hồ chứa đầu mút); các tài sản đó tô hộp vàng nhìn xuyên trên cảnh, bấm dòng thì bay tới.
Nút **"Xem dưới đất"** sang chế độ Ngầm, bật lớp ngầm của bộ môn, nhìn chếch thấp tới đối tượng.

Dựng lại (máy dev, theo thứ tự; Python xem "Môi trường Python cho IFC"):

1. Thông số IFC (Pset, chất liệu, hãng / năm sản xuất, khoá loại, cao độ mặt đất) vào `ifc/ha-tang/<bộ môn>.json` và mặt nước 44 kênh / hồ vào
   `ifc/ha-tang/mat-nuoc.json` (≈ 2 phút): `.venv-ifc/Scripts/python scripts/ifc/xuat_ha_tang.py --du-an songkhoai` (thêm `--bo-mon mat-nuoc` để chỉ xuất mặt nước).
2. GLB BIM thô mỗi loại thiết bị + mỗi kênh / hồ (≈ 4 phút, 97 tệp, 42 MB thô) và mỗi phần tử cống hộp (156 tệp, 3,2 MB thô):
   `.venv-ifc/Scripts/python scripts/ifc/xuat_bim.py --du-an songkhoai` (`--chi-phan-tu`: chỉ cống, ≈ 1 phút) → `data/du-an/songkhoai/bim/*.glb`,
   `bim/phan-tu/*.glb` + `bim/danh-muc.json` (khoá loại → tệp, phần tử đại diện, kích thước, bộ phận, `loi`; `phanTu`: `ifc:<GlobalId>` → tệp, gốc
   [Đông, Bắc, cao độ] = tâm đáy hộp bao trong toạ độ cục bộ cảnh). Chạy sau bước 1: in bảng khớp GLB ↔ trục (trung điểm mọi đoạn trục phải nằm
   trong hộp bao GLB, ngưỡng 0,5 m; 2026-12-16: 156/156 khớp).
3. Dựng tile: `node server/tiles/worker.mjs --du-an songkhoai --giu 30` (log có dòng `tài sản: … điểm, … tuyến, … công trình; BIM … tệp, … MB`). Bộ dựng
   sinh hồ sơ minh hoạ (hạt giống cố định theo khoá: dựng lại ra đúng kết quả cũ; `homNay` = ngày dựng giờ Việt Nam) và nén GLB (meshopt, giản lược khi
   > 2 MB, tổng ≤ 60 MB; loại hỏng ghi ở `meta.taiSan.bim.loi`).

Trong bản dựng:

| Đường dẫn | Nội dung |
|---|---|
| `v<n>/tai-san/danh-muc.json` | Danh mục rút gọn, nạp một lần: `{ phienBan, homNay, nguon, taiSan: [{ k, b, l, t, kl, v \| d + g, s, n, h, tt, bim, vanh, vanhPhu, ten, cd }] }` — `k` khoá (`ifc:<GlobalId>` / `lo:<mã>`), `b` bộ môn, `l` loại, `v` toạ độ điểm, `d` chiều dài + `g` điểm giữa của tuyến, `s` trạng thái thi công, `n` / `h` / `tt` ngày lắp, hạn kế tiếp, tình trạng; mặt nước: `vanh` vành phần lớn nhất, `vanhPhu` vành các phần rời còn lại (6 kênh: 1, 2, 6, 8, 10, 12) — diện tích / chu vi / kích thước ở chi tiết là của cả phần tử (tổng các phần; kích thước theo hệ lưới IFC, khớp GLB BIM) |
| `v<n>/tai-san/chi-tiet-<bộ môn>.json` | Chi tiết nạp lười khi mở thẻ: thông số IFC (Pset), kích thước, DN, cao độ, hồ sơ minh hoạ (đơn vị lắp, chu kỳ, lịch sử, đèn: công suất / giờ chạy / lần thay bóng) |
| `v<n>/bim/*.glb` | GLB BIM đã nén theo khoá loại (công trình lớn dùng GLB thư viện `/mo-hinh/…`; ống sinh trụ theo DN, cây dùng mẫu cây của cảnh) |
| `v<n>/bim/phan-tu/*.glb` | GLB hình IFC thật của từng cống hộp / thân cống (mục danh mục `bim: 'phan-tu/<tệp>'`, chi tiết `bimGoc`) — dấu chọn trên cảnh và khung BIM |
| `meta.json` → `taiSan` | `{ homNay, diem, tuyen, kmTuyen, lo, bim: { tep, phanTu, bytes, loi } }` |

**Chu kỳ bảo trì** — chủ dự án sửa được: tạo `data/du-an/<id>/chu-ky-bao-tri.json` (không có thì dùng bảng mặc định trong `server/tiles/ho-so.mjs`), mỗi
nhóm một mảng `{ viec, thang, thangMoc? }` (việc đầu là việc chính, tính hạn kế tiếp; `thangMoc` 1–12 = mốc cố định hằng năm). Nhóm: `den`, `dien` (tủ điện,
TBA, RMU, trạm điện), `van` (van, trụ cứu hoả), `ho-ga` (hố ga, cửa xả thoát nước), `tram-bom`, `cay`, `mat-nuoc`, `khac`. Chỉ ghi nhóm muốn đổi; sai dạng
thì bộ dựng dừng và nêu khoá sai. Ví dụ:

```json
{
  "den": [{ "viec": "Kiểm tra, vệ sinh chụp đèn", "thang": 3 }, { "viec": "Thay bóng LED", "thang": 48 }],
  "ho-ga": [{ "viec": "Nạo vét trước mùa mưa", "thang": 12, "thangMoc": 4 }]
}
```

Đổi tệp là dựng lại tile (bước 3). Ảnh duyệt khung BIM 6 loại (cột đèn, van, hố ga, RMU, trụ cứu hoả, TBA; GPU thật, 2520×1080, tắt tự xoay, góc 3/4):
`node scripts/tai-san/chup-bim.mjs` → `tests/out/bim-*.png` + `tests/out/bim.html` (không vào git). e2e phần **P** kiểm chọn 8 loại, khung BIM, màn 11, bản cũ v47 và (P.7) Kênh 8 nhiều phần: diện tích cả phần tử, thước khung BIM = "Kích thước" của thẻ
(ảnh `tests/out/bim-kenh-8.png`), bấm phần phụ chọn đúng kênh, thẻ đèn có "Lần thay bóng"; (P.8) đối tượng ngầm: CongNgang_So11 hiện hình GLB
phần tử nhìn xuyên đúng chỗ trục IFC, nhãn sâu theo mặt đất thật, thẻ có "Chiều sâu" + "Kết nối", khung BIM mở GLB phần tử; ống Cong:D1000 có hai hố ga
nối (hộp vàng), bấm dòng Kết nối bay tới hố ga (ảnh `ngam-cong-3d`, `ngam-cong-ngam`, `ngam-ong-ketnoi`, `bim-cong-ngang-so11`).

Số đo (tile v49, 2026-12-15; v50 2026-12-16 chỉ đổi mặt nước — cùng số mục, cùng cỡ):

| Mục | Số |
|---|---|
| Danh mục | 16.955 mục: 9.287 điểm, 7.656 tuyến (330,2 km), 12 công trình; 5.710 cây; KPI "Tổng tài sản" 3.589 |
| `tai-san/danh-muc.json` | 4,0 MB (gzip 0,4 MB); `chi-tiet-*.json` 11 tệp, tổng 11,2 MB (nạp theo bộ môn khi mở thẻ) |
| `bim/` | 97 GLB, 1,6 MB (v52: + 156 GLB phần tử cống trong `bim/phan-tu/`, cả thư mục 2,6 MB) (lớn nhất `dien-trung-the/Cot2` 0,68 MB sau giản lược; thô 42 MB); `bim.loi` rỗng |
| Bản v49 / v50 cả thư mục | 53 MB (v47: 37 MB) |
| 3D toàn cảnh, thẻ tài sản mở / đóng (`fps3.mjs`, Intel UHD 630, 2520×1080, 3 lượt xen kẽ, trung vị) | 24,6 / 25,1 khung/giây → tụt **2,0 %** (yêu cầu ≤ 5 %) |
| Khung BIM mở (cột đèn Cot2Den) | cảnh **0** khung/giây (tạm dừng, `xem.soKhung` đứng yên); khung BIM **261,6** khung/giây (tắt vsync) |
| Mở khung BIM (tới `sanSang`) | GPU dev: 140–680 ms lần đầu, mở lại cùng loại 189 ms; SwiftShader (e2e): 1,8–5,5 s, mở lại 3,4 s. Yêu cầu mở lại < 1 000 ms **đo trên M1** (e2e chỉ kiểm GLB tải một lần và một WebGLRenderer cả phiên) |

Đo trên M1 Pro: chọn một cột đèn, bấm "Xem mô hình BIM", đóng, bấm lại; khung hiện gần như ngay lập tức (< 1 s) là đạt.

## Tiến độ

| Đợt | Nội dung | Trạng thái |
|---|---|---|
| 0 | Khung dự án, hai màn Tổng quan và Đất đai trên tile v18 | Xong |
| 1 | IFC → 7 mạng ngầm, cao độ mặt đất, cây và đèn theo IFC, bốn chế độ nhìn 2D / 3D / Ngầm / Mặt cắt | **Xong** (tile v26, e2e A–N) |
| 1b | Giao thông theo IFC thiết kế (mặt đường, hè; hào + dải cỏ giữa khoét), cây / bụi / đèn bỏ trong nước và trên đường, bỏ xe chạy, sửa lệch toạ độ IFC 0,54 % | **Xong** (tile v28) |
| 2 (rút gọn) | Bảng công trình đặc biệt, nhãn nổi, so ảnh vệ tinh 6 vị trí (khoanh lại nhà xưởng chưa làm) | **Xong** (tile v42) |
| Hồ sơ tài sản | Danh mục tài sản từ IFC, hồ sơ bảo trì minh hoạ, thẻ tài sản, khung BIM 360°, màn 11 Tài sản & Bảo trì; nhìn xuyên đối tượng ngầm, cống theo hình IFC (cả lớp ngầm, tối giản), kết nối hai đầu tuyến | **Xong** (tile v53, e2e P; 6 ảnh khung BIM chờ duyệt) |
| Nhiều khung | Dashboard xem được trên laptop, màn trình chiếu, máy tính bảng ngang / dọc (cảm ứng): 5 khung thiết kế, ngăn kéo, dải dưới, tấm thẻ có tab; bỏ ngưỡng 1600 px | **Xong** (e2e Q; 15 ảnh `tests/out/khung.html` chờ duyệt) |
| FE nhanh, máy chủ lớp | Phiên bản tile tự chứa, nháp / công bố / quay lại; mức nhìn xa cho lớp ngầm; biên dịch shader trước; máy chủ lớp OGC; bộ dùng lớp cho trang web ([spec](docs/superpowers/specs/2026-12-22-quan-tri-du-lieu-design.md), đợt A) | **Xong** (tile v54, đang chạy ở bansaoso.c2tech.vn) |
| Máy chủ 3D, đợt 1 | Kho đối tượng, phương án tự chọn hoặc chọn tay, phiên bản từng lớp, sửa từng đối tượng; thử với thành phố một triệu nhà ([spec](docs/superpowers/specs/2026-12-23-may-chu-3d-design.md)) | **Xong**, đang chạy ở bansaoso.c2tech.vn |
| Máy chủ 3D, đợt 2 | Trang quản lý trên web: tải tệp lên, sửa, công bố, quay lại | **Xong**, đang chạy ở bansaoso.c2tech.vn/quan-tri |
| Máy chủ 3D, đợt 3a | Độ cao thật, lớp ngầm, mô hình GLB và OBJ đặt vào một chỗ | **Xong**, đang chạy ở bansaoso.c2tech.vn từ 2026-12-23 |
| Chỉ dùng số thật | Bỏ số bịa trên dashboard, 80 công trình mẫu, hồ sơ bảo trì tự sinh; bảng nguồn số liệu | **Xong** (tile v55), đang chạy ở bansaoso.c2tech.vn từ 2026-12-23 |
| Máy chủ 3D, phần còn lại | Nối PostGIS; IFC; địa hình, ảnh vệ tinh cỡ thành phố | Chưa làm |
| 3 | Cấp điện, Cấp nước, Thoát nước, Xử lý nước thải | Chưa làm |
| 4 | Khách hàng, Môi trường, An ninh, Giao thông | Chưa làm |
| 5 | Kịch bản demo, số liệu "trực tiếp", hiệu năng | Chưa làm |

## Giới hạn đã biết của đợt 0 (lịch sử: phần lớn đã xử lý ở đợt 1; xem "Giới hạn đã biết của đợt 1" bên dưới)

- Cảnh 3D là bản tile v18 dựng ở tinymap: mặt đất phẳng ở cao độ 0, chưa có mạng ngầm, phần lớn nhà xưởng là mẫu tự điền chứ
  chưa theo ảnh. Các đợt 1 và 2 xử lý.
- Số liệu trên hai màn là minh hoạ; số lô "đã cho thuê" đang tính cả các xưởng tự điền nên cao hơn thực tế.
- Một test của bộ dựng tile (`tiles-cong-trinh`, "dữ liệu thật Sông Khoai") hỏng sẵn ở nguồn và đang bị bỏ qua; xem
  [MANG-SANG.md](MANG-SANG.md).

## Giới hạn đã biết của đợt 1 (cập nhật tới tile v53)

- **Hình ngầm là hình dựng lại, không phải lưới IFC:** ống và co là trụ 8 cạnh theo trục và bán kính (trừ cống hộp: lưới IFC tối giản); hố ga, van, tủ, TBA, RMU, trụ cứu hoả là
  khối hộp / trụ đúng hộp bao. Lý do: dung lượng và tốc độ (lưới gốc ≈ 30 triệu tam giác).
- **Trạng thái thi công suy ra, không có trong IFC:** lấy mảnh đường gần nhất trong `giao-thong-hien-trang.json` trong bán kính 30 m (đo từ trung
  điểm ống / tâm thiết bị): `da-lam` / `hien-huu` → đã làm, `dang-lam` → đang làm, không có mảnh → chưa làm. Ống chạy dưới hè và dải cây nên
  quy tắc này gần đúng. Xem bằng công tắc Quy hoạch; chủ dự án duyệt.
- **Cao độ mặt lô là nội suy:** mỗi lô một cao độ phẳng = trung vị cao độ mặt đường IFC trên ranh lô cách đường ≤ 40 m, cộng 0,15 m; lô không gần
  đường IFC giữ cao độ cũ. Nguồn ghi "nội suy".
- **Mạng thoát nước mưa nhiều lưu vực rời nhau** (không có quan hệ cổng nối trong file; đồ thị dựng từ hình học nên chia thành nhiều thành phần).
- **32/51 tủ RMU và trạm TBA chưa nối vào đồ thị điện trung thế** (không chạm ống nào trong ngưỡng ghép); vẫn hiện và chọn được.
- **Thiết bị dạng điểm** (van, hố ga, tủ…) hiện "Cao độ đáy —" khi IFC không cho cao độ đáy; chỉ đối tượng có trục luôn có cao độ đáy.
- **Trắc dọc chỉ vẽ một tuyến:** mạng có tuyến dài nhất dọc mặt cắt.
- **Nền Sơ đồ ngoài ranh khu còn trống** (sương mờ dần), chưa có nền ngoài ranh.
- **Vị trí mạng cấp nước chờ xác nhận** của đơn vị thiết kế (dời `hieu-chinh.json`, ở trên).
- **Giao thông theo thiết kế (tile v28):** mặt đường lấy nguyên từ slab `02_GiaoThong.ifc`, không có vạch kẻ, đèn tín hiệu mới hay chỉnh nút giao; đường nhánh "chưa làm"
  vẫn vẽ như đã làm (IFC không phân biệt). Hào nước và dải cỏ giữa vẫn theo roadnet / ảnh (spec 7.9), không theo IFC.
- **Xe chạy đã bỏ** khỏi trang xem (đợt sửa giao thông); mạng đường cho xe không còn trong tile.
- **Lệch toạ độ cấp nước còn lại ~1,1 m** do `hieu-chinh.json` đo trong hệ toạ độ cũ (xem "Sửa hệ toạ độ cục bộ"); chờ đơn vị thiết kế xác nhận.

## Giới hạn đã biết của hồ sơ tài sản (tile v53)

- **Chưa có hồ sơ lắp đặt & bảo trì thật.** Hồ sơ tự sinh của bộ dựng bị bỏ ở bước tối ưu tile, không hiện trên trang.
- **"Kết nối" suy từ hình học**, không phải quan hệ nối trong IFC (file không ghi): hố ga / thiết bị gần đầu mút tuyến ≤ nửa cạnh + 1 m.
- **Độ sâu tuyến** đo tại trung điểm trục so với mặt đất `zMat` (mặt đường IFC, không thì cao độ lô) — tuyến dài qua địa hình dốc có thể sâu
  khác nhau theo đoạn.
- **Lớp ngầm:** chỉ cống hộp vẽ theo hình IFC (tối giản, 13/156 cống dài vẫn > 300 tam giác, lớn nhất 2 974); ống, cống tròn là trụ; hố ga,
  van, tủ vẫn là hộp đúng kích thước. Hình đầy đủ khi chọn và trong khung BIM.
- **Khung BIM:** mỗi loại thiết bị một mô hình đại diện (co giãn theo kích thước của đối tượng), ống sinh trụ theo DN; mở lại < 1 s chưa đo trên
  M1. Chủ dự án chưa duyệt 6 ảnh khung BIM (`tests/out/bim.html`).
- **`tai-san/danh-muc.json` 4,0 MB** còn khoảng 0,4 MB khi trình duyệt nhận gzip từ máy chủ Node. Trình duyệt vẫn phải phân tích toàn bộ JSON sau giải nén.

## Giới hạn đã biết của Dashboard nhiều khung

- **Chủ dự án chưa duyệt 15 ảnh** 3 màn × 5 cỡ (`tests/out/khung.html`); chưa thử trên iPad thật (e2e giả lập cảm ứng bằng Playwright `hasTouch`).
- **Điện thoại** dùng khung bảng dọc `k820` thu nhỏ (chữ dưới 85 %), chưa tối ưu.
- **k1440:** thanh chỉ số thấy ~4–5 ô, còn lại vuốt / cuộn ngang; dòng chi tiết thứ hai của "Trạng thái hệ thống" và chú thích dài của dòng thời gian bị ẩn.
  Ở 1366×768 chữ còn ~85 % cỡ thiết kế.
- **k1180:** mở cả hai ngăn thì dải dưới hẹp lại; Quỹ đất + bộ lọc cần cuộn trong ngăn trái.
- **Trạng thái ngăn / tab** riêng mỗi màn: đổi phân hệ thì ngăn đóng, tấm thẻ về tab "Chỉ số" (trừ khi đang chọn: tab "Thông tin").
