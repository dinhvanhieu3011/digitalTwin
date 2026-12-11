# Digital Twin KCN Amata Sông Khoai

Trang web digital twin của khu công nghiệp Amata Sông Khoai (Quảng Yên, Quảng Ninh): cảnh 3D dựng từ dữ liệu quy hoạch, ảnh vệ
tinh và mô hình IFC hạ tầng, phủ bên trên là dashboard vận hành theo 11 phân hệ. Bản này dùng để demo cho doanh nghiệp hạ tầng;
số liệu vận hành là minh hoạ, đối tượng trên 3D (lô, đường, công trình) là thật.

- Thiết kế tổng thể: [docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md](docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md)
- Kế hoạch từng đợt: [docs/superpowers/plans/](docs/superpowers/plans/)
- Mã lõi chép từ dự án tinymap, danh sách ở [MANG-SANG.md](MANG-SANG.md)

## Yêu cầu

- Node.js 22 trở lên.
- Thư mục `data/` (khoảng 500 MB: tile 3D, lô, công trình, mô hình GLB, IFC gốc). Thư mục này **không nằm trong git**; chép tay
  vào gốc dự án. Tối thiểu để trang chạy: `data/tiles/songkhoai/`.
- Trình duyệt Chrome hoặc Edge trên máy có card đồ hoạ. Màn hình rộng từ 1600 px; bố cục thiết kế cho 2520×1080.

## Chạy

```bash
npm install
npm start          # build rồi mở máy chủ
```

Mở `http://127.0.0.1:8080/`.

| Tham số địa chỉ | Ý nghĩa |
|---|---|
| `?phan-he=tong-quan` \| `dat-dai` | Mở thẳng một phân hệ (mặc định Tổng quan). Giá trị lạ hoặc phân hệ chưa làm: về Tổng quan |
| `?nen=ve-tinh` \| `so-do` | Nền ảnh vệ tinh (mặc định) hoặc nền sơ đồ |
| `?du-an=<mã>` | Dự án khác trong `data/tiles/` (mặc định `songkhoai`) |

Khi sửa mã: `npm run dev` (build lại mỗi lần tải trang, có sourcemap).

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `8080` | Cổng máy chủ |
| `HOST` | `127.0.0.1` | Địa chỉ lắng nghe |
| `TWIN_DATA` | `data` | Thư mục dữ liệu |

**`HOST=0.0.0.0` mở trang cho cả mạng LAN, và trang không có đăng nhập.** Máy chủ chỉ đọc (chỉ nhận GET/HEAD), nhưng ai vào được
địa chỉ đó đều xem được toàn bộ cảnh và số liệu.

Ảnh vệ tinh tải từ Esri nên cần mạng. Mất mạng thì trang tự chuyển sang nền sơ đồ và báo một dòng; mọi thứ khác chạy tại chỗ.

## Kiểm thử

```bash
npm test                         # test đơn vị, không cần trình duyệt
npx playwright install chromium  # một lần
npm run test:e2e                 # mở trang thật trên dữ liệu thật, ảnh chụp ra tests/out/
```

`npm run test:e2e` kiểm hai màn hiện có và các tình huống dễ gặp lúc demo: mất mạng, thiếu bản tile, tham số địa chỉ lạ, đổi
cỡ cửa sổ qua ngưỡng 1600 px. Chạy bằng bộ dựng hình phần mềm nên chậm hơn máy thật nhiều lần.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `index.html`, `build.mjs` | Mẫu trang và bộ đóng gói (esbuild → `dist/index.html` + `dist/assets/`) |
| `server/index.mjs` | Máy chủ tĩnh chỉ đọc: `dist/`, `/3d/<dự án>/…` (tile theo `hien-hanh.json`), `/mo-hinh/…` |
| `src/xem/main.js` | Điểm vào của trang: cảnh 3D, nạp tile, chọn lô, cầu nối sang dashboard |
| `src/xem/dashboard/` | Dashboard React: `logic.js` (danh sách phân hệ), `man/` (mỗi phân hệ một màn), `components/`, `du-lieu/` (JSON minh hoạ) |
| `src/scene/`, `src/saban/` | Ánh sáng, vật liệu, xe chạy, ảnh vệ tinh, phép chiếu |
| `server/tiles/` | Bộ dựng 3D Tiles từ `data/du-an/` (`npm run tiles:build -- --du-an <id> [--giu <n>]`; `--giu` = số bản giữ lại, mặc định 3, dựng trên dữ liệu thật nên dùng `--giu 20`) |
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
.venv-ifc/Scripts/python scripts/ifc/xuat_ha_tang.py --du-an songkhoai [--bo-mon cap-nuoc thoat-mua] [--ngo-ghep 0.5]
```

## Tiến độ

| Đợt | Nội dung | Trạng thái |
|---|---|---|
| 0 | Khung dự án, hai màn Tổng quan và Đất đai trên tile v18 | Xong |
| 1 | IFC → 7 mạng ngầm, cao độ mặt đất, cây và đèn theo IFC, bốn chế độ nhìn 2D / 3D / Ngầm / Mặt cắt | Chưa làm |
| 2 | Nhà xưởng và công trình đặc biệt khoanh lại theo ảnh vệ tinh | Chưa làm |
| 3 | Cấp điện, Cấp nước, Thoát nước, Xử lý nước thải | Chưa làm |
| 4 | Khách hàng, Môi trường, An ninh, Giao thông, Tài sản | Chưa làm |
| 5 | Kịch bản demo, số liệu "trực tiếp", hiệu năng | Chưa làm |

## Giới hạn đã biết của đợt 0

- Cảnh 3D là bản tile v18 dựng ở tinymap: mặt đất phẳng ở cao độ 0, chưa có mạng ngầm, phần lớn nhà xưởng là mẫu tự điền chứ
  chưa theo ảnh. Các đợt 1 và 2 xử lý.
- Số liệu trên hai màn là minh hoạ; số lô "đã cho thuê" đang tính cả các xưởng tự điền nên cao hơn thực tế.
- Một test của bộ dựng tile (`tiles-cong-trinh`, "dữ liệu thật Sông Khoai") hỏng sẵn ở nguồn và đang bị bỏ qua; xem
  [MANG-SANG.md](MANG-SANG.md).
