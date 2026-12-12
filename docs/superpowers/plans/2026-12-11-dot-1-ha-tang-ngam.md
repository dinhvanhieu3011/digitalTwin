# Đợt 1 — Hạ tầng ngầm từ IFC, cao độ, cây đèn, bốn chế độ nhìn: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bật chế độ Ngầm thấy 7 mạng hạ tầng của KCN Sông Khoai đúng vị trí và cao độ IFC, bấm một ống ra thuộc tính, cắt mặt cắt ra trắc dọc; cây và đèn theo IFC; mặt lô theo cao độ đường.

**Architecture:** Python (IfcOpenShell, chạy tay) đọc 9 file IFC và xuất dữ liệu trung gian dạng JSON nhỏ (trục ống + bán kính, vị trí + kích thước thiết bị, đồ thị mạng) vào `data/du-an/songkhoai/ifc/ha-tang/`. Bộ dựng tile (Node) dựng lại hình từ dữ liệu đó (ống là hình trụ, thiết bị là khối đơn giản, cây và đèn là instancing), ghi thành các lớp 3D Tiles mới có bảng thuộc tính từng đối tượng. Trang web nạp các lớp đó theo chế độ nhìn và công tắc lớp.

**Tech Stack:** Python 3.12 + ifcopenshell 0.9.0.post1, pyproj, shapely, numpy, pytest; Node ≥ 22, three 0.186.1, @gltf-transform 4.5.1, 3d-tiles-renderer 0.5.4, React 18, ECharts 5; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` — mục 5, 7.2, 7.3, 7.6, 7.7 (điểm 2, 6), 9 (đợt 1), 12.

## Kết quả khảo sát IFC (đo ngày 2026-12-11, thay cho các ước đoán trong spec)

Đo bằng IfcOpenShell trên cả 11 file; mẫu 25 phần tử mỗi lớp, không phần tử nào hỏng hình (trừ 1/25 ở file kênh).

| File | Đối tượng có hình | Điều quyết định cách làm |
|---|---|---|
| 03_ThoatNuocMua | 1.822 proxy, 78 tên loại: `Cong:D1000` 495, `Cong:D600` 69, `Cong:D1200` 57, `Cong:D400` 39, `CONG_D600` 117, `HoGaTham_*`, `HoGaThu_*`, `CuaXa_D1000` 273, `Than_Cong_*` | **Không có `IfcPipeSegment`, không `InvertElevation`, 0 `IfcRelConnectsPorts`**; có 1.365 cổng (`IfcDistributionPort`) gắn vào proxy. Trục cống và đồ thị phải suy từ hình học + vị trí cổng. z từ −1,56 đến 3,86 m |
| 04_CapNuoc | 550 ống, 526 phụ kiện, 94 van (`Van cổng D250` 75, `VanXaKhi` 19), 186 proxy (`HongCuuHoa` 163, `VanXaCan` 21, `TRẠM BƠM NƯỚC CẤP` 2) | Ống là `IfcExtrudedAreaSolid` tiết diện tròn (bán kính 37,5–315 mm); 1.100 quan hệ nối cổng; `InvertElevation` có ở 100 % ống. z 0,85–1,46 m |
| 05_CapNuocTaiSuDung | 434 ống, 296 phụ kiện, 159 van (`HopVoiTuoiCay` 123…), 14 proxy | Như cấp nước; 889 quan hệ nối cổng |
| 06_ThoatNuocThai | 612 ống, 112 phụ kiện, 548 proxy (hố ga, 452 tên loại do tên mang mã riêng) | 1.206 quan hệ nối cổng; z −4,05 đến 4,42 m |
| 07_CapDienTrungThe | 712 ống luồn (bán kính 75 mm), 615 co, 36 `RMU`, 15 `TBA`, 1 cột | 1.237 quan hệ nối cổng; không có `IfcSystem` |
| 08_CapDienHaThe | 292 ống luồn, 262 co, 16 `TBA`, 16 `TuDien` | 513 quan hệ nối cổng |
| 09_ChieuSang | 1.567 ống luồn, 1.359 co, **1.281 đèn** (`CotDen` 1.050, `Cot2Den` 227, `Dien3Den` 4), 15 `TuDien`, 8 `TBA` | Mỗi đèn ~12.400 tam giác (tổng ~15,8 triệu): không dùng hình IFC, chỉ lấy vị trí, hướng, chiều cao |
| 10_ThongTinLienLac | 2.500 ống luồn, 1.244 co, 310 `HoGa_TTLL` | 4.996 quan hệ nối cổng |
| 02_CayXanh | 8.321: `Cây xanh vỉa hè` 4.289, `Cây xanh giao thông` 729, `Fan Palm` 651, bụi `LVF-PL-043` 2.604 (cao 1,2 m), vài thảm cỏ | **Spec ghi nhầm "2.604 cây"**: thật ra ~5.700 cây và 2.604 bụi. Chỉ 12 hình gốc dùng chung: lấy vị trí + kích thước |
| 04_HoDieuHoa_Kenh | 44 khối kênh, hồ | Không làm ở đợt 1 (xem Quyết định) |
| 02_GiaoThong | 12 slab | Đã dùng ở tinymap (`giao-thong-hien-trang.json`) |

Chung cho mọi file: IFC4, đơn vị mm, toạ độ VN-2000 (E ≈ 400.7–406.8 km, N ≈ 2.319,7–2.322,4 km), không có `IfcMapConversion`. Thiết bị nặng (van ~8.500 tam giác, trụ cứu hoả 19.500, TBA 11.000) dùng chung rất ít hình gốc (`IfcMappedItem`): tính hộp bao **một lần mỗi hình gốc** rồi nhân theo vị trí từng phần tử, không dựng hình từng phần tử (3,5 s mỗi cái).

## Quyết định của người viết kế hoạch (chủ dự án sửa được)

1. **Trạng thái thi công của đối tượng ngầm.** Ống chạy dưới hè và dải cây, không nằm đúng dưới lòng đường, nên không thể "chồng lên mảnh đường" như spec 7.7.2 viết. Quy tắc: lấy mảnh đường gần nhất trong `giao-thong-hien-trang.json` trong bán kính **30 m** (đo từ trung điểm ống hoặc tâm thiết bị); `da-lam` / `hien-huu` → `da-lam`, `dang-lam` → `dang-lam`, không có mảnh nào → `chua-lam`.
2. **Hai lớp tile cho mỗi bộ môn:** `ngam-<bộ môn>` (đã làm) và `qh-<bộ môn>` (đang làm + chưa làm, vẽ mờ, chỉ tải khi bật công tắc Quy hoạch). Không lọc theo thuộc tính lúc chạy.
3. **Hình ngầm dựng lại, không dùng lưới IFC:** ống và co là hình trụ 8 cạnh theo trục + bán kính; hố ga, van, tủ, TBA, RMU, trụ cứu hoả là khối hộp hoặc trụ đúng kích thước hộp bao. Lý do: dung lượng (≈ 30 triệu tam giác nếu dùng lưới gốc) và tốc độ khung hình.
4. **Điện hạ thế và chiếu sáng gộp một lớp** (`dien-ha-the`) như spec; file trung gian vẫn tách.
5. **Cây, đèn:** bỏ toàn bộ cây và đèn ước tính của bộ dựng; chỉ còn cây, bụi, đèn theo IFC, và chỉ ở nơi `da-lam` hoặc `dang-lam`. Thảm cỏ IFC bỏ qua (đã có mảng xanh).
6. **Cao độ mặt lô:** mỗi lô một cao độ phẳng = trung vị cao độ mặt đường IFC tại các điểm trên ranh lô cách đường ≤ 40 m, cộng 0,15 m; lô không gần đường IFC giữ như cũ. Nhà và công trình trên lô nâng theo. Nguồn ghi "nội suy".
7. **Kênh và hồ điều hoà từ IFC để sang đợt 2** (cùng lúc rà mặt nước theo ảnh): spec 7.2 cho phép "nơi không có giữ như v18".
8. **Đồ thị điện trung thế xuất luôn ở đợt này** (rẻ, cùng mã với mạng nước); chia lộ để đợt 3.

## Global Constraints

- IFC gốc và `data/` không vào git. `data/` chỉ được **thêm** file dưới `data/du-an/songkhoai/ifc/ha-tang/`, `data/du-an/songkhoai/ifc/cao-do-lo.json` và bản tile mới; không sửa `lo.json`, `nen.json`, `cong-trinh.json`, `khao-sat.json`, `giao-thong-hien-trang.json`.
- Toạ độ trung gian: mét cục bộ, x Đông, y Bắc theo `make_local` của `scripts/ifc/ifc_geo.py` (chuỗi proj `VN2000` ở đó, không sửa); z là cao độ thật (m). Trong tile: `y_cảnh = z − du-an.json.ifc.caoDoGoc` (2,1), `z_cảnh = −y_Bắc`.
- Python chỉ chạy tay ở máy dev, Windows, UTF-8 (`sys.stdout.reconfigure(encoding='utf-8')`); môi trường ảo `.venv-ifc/` ở gốc dự án (gitignore). Máy chủ và build web không cần Python.
- Mỗi lá tile ≤ 8 MB; tile dựng xong phải qua `3d-tiles-validator` (đã có trong `publish.mjs`).
- Không có file `ifc/ha-tang/*` → bộ dựng tile chạy như v18, không lỗi.
- Tên lớp tile và mã bộ môn (cố định, dùng ở mọi task): `thoat-mua`, `cap-nuoc`, `tai-su-dung`, `thoat-thai`, `dien-trung-the`, `dien-ha-the`, `thong-tin`; file trung gian có thêm `chieu-sang`, `cay-xanh`.
- Màu bộ môn: thoát mưa `#2BB3B1`, cấp nước `#3B82F6`, tái sử dụng `#8B5CF6`, thoát thải `#8B5E3C`, trung thế `#E5484D`, hạ thế + chiếu sáng `#F59E0B`, thông tin `#F97316`.
- Hiệu năng: ≥ 30 khung hình/giây ở 2520×1080 trên máy có card rời khi bật mặt đất + cả 7 mạng; tổng tam giác các lớp ngầm (đã làm + quy hoạch) ≤ 600.000.
- Giao diện tiếng Việt; số mô phỏng không xuất hiện ở đợt này: mọi thuộc tính hiển thị đều đọc từ IFC.
- Commit kết thúc bằng dòng `Co-Authored-By` theo cấu hình phiên làm việc. Làm trên nhánh `dot-1-ha-tang-ngam`.

## Review Focus

1. **Ống thẳng đứng hoặc rất ngắn** (ống đứng lên trụ, đoạn 5 cm giữa hai co): hình trụ không suy biến, không NaN, vẫn chọn được.
2. **Đối tượng thiếu dữ liệu:** tên loại không có `DN`/`D` (ví dụ `uPVC_Tien Phong - PN8`), thiếu `InvertElevation`, hộp bao rỗng → thuộc tính hiện "—", không hiện `−1`, `NaN`, `undefined`; đối tượng vẫn được xuất.
3. **Mạng không nối liền:** đồ thị thoát mưa suy từ hình học có nhiều thành phần rời → trắc dọc và các lệnh trên đồ thị không treo, không ném lỗi; số thành phần được báo ra.
4. **Mặt cắt đặt ở chỗ không có ống, hoặc hai điểm trùng nhau** → bảng trắc dọc báo "Không có tuyến ống gần mặt cắt", cảnh không bị cắt mất hết.
5. **Đổi chế độ nhìn liên tục và giữa chừng lúc đang tải** (3D → Ngầm → 2D → Mặt cắt → 3D, đổi phân hệ, thu hẹp cửa sổ): vật liệu mặt đất trở lại đục hoàn toàn, nhà hiện lại, mặt phẳng cắt được gỡ, camera không kẹt dưới đất.

---

## Cấu trúc file

```
scripts/ifc/ha_tang.py            # MỚI: IFC → doiTuong (trục, vị trí, thuộc tính) — đọc và phân loại
scripts/ifc/trang_thai.py         # MỚI: gán trạng thái thi công theo mảnh đường
scripts/ifc/mang.py               # MỚI: đồ thị mạng từ cổng nối / hình học
scripts/ifc/cao_do_lo.py          # MỚI: cao độ từng lô
scripts/ifc/xuat_ha_tang.py       # MỚI: lệnh chạy cả chuỗi, ghi file
scripts/ifc/tests/test_*.py       # MỚI: mỗi module một file test
server/tiles/ha-tang-doc.mjs      # MỚI: đọc + kiểm file trung gian
server/tiles/layer-ha-tang.mjs    # MỚI: lớp ngam-*, qh-*, thiet-bi
server/tiles/layer-cay-den-ifc.mjs# MỚI: cây, bụi, đèn theo IFC
server/tiles/publish.mjs, io.mjs, layer-sources.mjs, layers.mjs   # SỬA: nối các lớp mới, cao độ lô, chép đồ thị
src/xem/che-do-nhin.js            # MỚI: hàm thuần của bốn chế độ nhìn
src/xem/ngam.js                   # MỚI: nạp/gỡ lớp ngầm, vật liệu, chọn đối tượng
src/xem/mat-cat.js                # MỚI: mặt phẳng cắt + trắc dọc (hàm thuần + phần gắn cảnh)
src/xem/main.js, adopt.js, features.js, dashboard/cau-noi.js      # SỬA
src/xem/dashboard/components/{CheDoNhin,LopNgam,DoiTuongInfo,TracDoc}.jsx   # MỚI
src/xem/dashboard/man/{TongQuan,DatDai}.jsx, logic.js             # SỬA: gắn component mới
tests/ha-tang-doc.test.mjs, tiles-ha-tang.test.mjs, tiles-cay-den-ifc.test.mjs,
tests/che-do-nhin.test.mjs, mat-cat.test.mjs                      # MỚI
tests/e2e/dashboard.mjs                                           # SỬA: thêm phần H–L
```

## Định dạng file trung gian (mọi task dùng chung)

`data/du-an/<id>/ifc/ha-tang/<bộ môn>.json`:

```jsonc
{
  "boMon": "cap-nuoc", "nguon": "04_CapNuoc.ifc", "ngayXuat": "2026-12-11T…Z",
  "doiTuong": [
    // loại có trục: ong | co | cong (cống thoát mưa) | ong-luon
    { "ma": "<GlobalId>", "lop": "IfcPipeSegment", "loai": "ong", "tenLoai": "HDPE_DN225",
      "dn": 225, "vatLieu": "HDPE", "trangThai": "da-lam",
      "truc": [[x, y, z], [x, y, z]],          // tâm hai đầu, luôn đúng 2 điểm; co ≥ 3 cổng và cống nhiều khúc tách thành nhiều đối tượng cùng mã gốc: "ma#1", "ma#2"…
      "banKinh": 0.1125, "dai": 12.31, "caoDoDay": 1.101 },
    // loại điểm: van | ho-ga | cua-xa | tru-cuu-hoa | hop-tuoi | tram-bom | rmu | tba | tu-dien | den | cot | cay | bui | khac
    { "ma": "<GlobalId>", "lop": "IfcValve", "loai": "van", "tenLoai": "Van cổng D250", "dn": 250,
      "trangThai": "da-lam", "vt": [x, y, zDay], "kt": [dx, dy, dz], "xoay": 0.52 }
  ],
  "thongKe": { "tong": 1356, "theoLoai": { "ong": 550 }, "theoTrangThai": { "da-lam": 0 }, "boQua": 0, "phanPhu": 0 /* đầu nối cống bị bỏ khi tách khúc */, "canhBao": [] }
}
```

- `caoDoDay` luôn tính từ hình: `min(z hai đầu trục) − banKinh` (không đọc `InvertElevation`: ở mạng thoát thải số đó lệch 2,525 m so với hình).
- `dn`, `vatLieu`: `null` khi không suy ra được. `dn` đọc từ tên loại bằng `(?:DN|D)\s*(\d{2,4})`; không khớp thì lấy `round(2 × bán kính × 1000)` cho loại có trục, còn lại `null`.
- `vatLieu`: `HDPE` | `uPVC` | `BTCT` (cống, hố ga thoát mưa) | `Thép` | `PVC` (ống luồn) | `null`, suy từ tên loại.
- `xoay`: góc quay quanh trục đứng (rad, 0 = trục x cục bộ của vật trùng hướng Đông, dương ngược chiều kim đồng hồ nhìn từ trên).
- `kt`: kích thước hộp bao theo trục riêng của vật (trước khi xoay), mét; `vt` là tâm mặt đáy.

`data/du-an/<id>/ifc/ha-tang/mang-<bộ môn>.json` (5 file: 4 mạng nước + `dien-trung-the`), **mọi mạng dựng từ hình học** (quan hệ cổng của Revit đo được là vỡ vụn: cấp nước 255 thành phần theo cổng, 5 theo hình học):

```jsonc
{ "boMon": "cap-nuoc", "nguon": "hinh-hoc", "ngoGhep": 1.0, "ngoThietBi": 1.0 /* + nửa đường chéo đáy, tối đa 5 m; thiết bị cạnh đáy > 20 m không nối */,
  "nut":  [{ "id": 0, "loai": "noi" /* noi | cuoi | van | ho-ga | cua-xa | tru-cuu-hoa | hop-tuoi | tram-bom | rmu | tba */,
             "ma": null /* GlobalId thiết bị nếu nút là thiết bị */, "maKhac": [] /* thiết bị khác cùng nút */, "x": 0, "y": 0, "z": 0,
             "zMat": 2.31 /* cao độ mặt đất thật tại nút (m): mặt đường IFC nếu nút trên slab, không thì cao độ lô chứa nút (cao-do-lo.json), không thì du-an.json ifc.caoDoGoc; đồ thị cũ không có */ }],
  "canh": [{ "id": 0, "ma": "<ma đối tượng ống, có thể kèm #i>", "a": 0, "b": 1, "dn": 225, "dai": 12.31, "zA": 1.10, "zB": 1.09, "trangThai": "da-lam" }],
  "thanhPhan": 5        /* số thành phần liên thông có ít nhất một cạnh */,
  "tach": 0             /* số chỗ một đầu ống nối vào THÂN ống khác (ống bị tách thành hai cạnh cùng `ma`) */,
  "thietBiRoi": 0       /* thiết bị không chạm ống nào: vẫn là nút, bậc 0, không tính vào thanhPhan */,
  "vong": 0             /* cạnh bị bỏ vì hai đầu rơi vào cùng một nút */ }
```

Hiệu chỉnh toạ độ theo file: `scripts/ifc/hieu-chinh.json` (`{ "<bộ môn>": { "dx": m, "dy": m, "ghiChu": … } }`), cộng vào toạ độ cục bộ khi xuất. Hiện chỉ `cap-nuoc`: dx +15,5, dy −203,0 (file 04_CapNuoc.ifc lệch so với 8 file còn lại; đo bằng khớp ống với các mạng khác).

`data/du-an/<id>/ifc/cao-do-lo.json`: `{ "nguon": "nội suy từ mặt đường IFC, bán kính 40 m", "caoDoGoc": 2.1, "lo": { "CN-L-01": { "z": 2.31, "n": 14 } } }`.

---

### Task 1: Đọc IFC thành danh sách đối tượng

**Files:**
- Create: `scripts/ifc/ha_tang.py`, `scripts/ifc/tests/test_ha_tang.py`, `scripts/ifc/tests/conftest.py`
- Modify: `scripts/ifc/requirements.txt` (thêm `pytest`), `.gitignore` (thêm `.venv-ifc/`), `README.md` (mục cài Python)

**Interfaces:**
- Consumes: `make_local(goc)` từ `scripts/ifc/ifc_geo.py`.
- Produces (trong `ha_tang.py`):
  - `BO_MON: dict[str, str]` — mã bộ môn → tên file IFC: `thoat-mua → 03_ThoatNuocMua.ifc`, `cap-nuoc → 04_CapNuoc.ifc`, `tai-su-dung → 05_CapNuocTaiSuDung.ifc`, `thoat-thai → 06_ThoatNuocThai.ifc`, `dien-trung-the → 07_CapDienTrungThe.ifc`, `dien-ha-the → 08_CapDienHaThe.ifc`, `chieu-sang → 09_ChieuSang.ifc`, `thong-tin → 10_ThongTinLienLac.ifc`, `cay-xanh → 02_CayXanh.ifc`.
  - `phan_loai(bo_mon: str, lop: str, ten: str) -> str | None` — loại theo bảng dưới; `None` = bỏ qua.
  - `doc_dn(ten_loai: str) -> int | None`, `doc_vat_lieu(bo_mon: str, ten_loai: str) -> str | None`.
  - `doc_doi_tuong(ifc_path: str, bo_mon: str, local) -> tuple[list[dict], dict]` — danh sách đối tượng đúng định dạng trên (chưa có `trangThai`) và `thongKe`.
  - `cong_cua(f) -> dict[int, list[tuple[float, float, float]]]` — id phần tử → toạ độ thế giới (mm IFC) các cổng của nó, qua `IfcRelNests`.

Bảng phân loại (so khớp không phân biệt hoa thường trên tên trước dấu `:` đầu tiên, trừ khi ghi khác):

| Bộ môn | Điều kiện | `loai` |
|---|---|---|
| mọi | `IfcPipeSegment` | `ong` |
| mọi | `IfcPipeFitting`, `IfcCableCarrierFitting` | `co` |
| mọi | `IfcCableCarrierSegment` | `ong-luon` |
| mọi | `IfcValve` tên chứa `HopVoiTuoiCay` | `hop-tuoi`; còn lại `van` |
| thoat-mua | tên bắt đầu `Cong` hoặc `Than_Cong`, `ThanCong` | `cong` |
| thoat-mua | tên bắt đầu `HoGa` | `ho-ga` |
| thoat-mua | tên bắt đầu `CuaXa`, `CuaRa` | `cua-xa` |
| thoat-thai | tên bắt đầu `HG` | `ho-ga`; `Ong_HDPE` → `cong`; `TB` → `tram-bom` |
| cap-nuoc, tai-su-dung | `HongCuuHoa` → `tru-cuu-hoa`; `VanXaCan` → `van`; chứa `TRẠM BƠM` → `tram-bom` |
| điện | `RMU` → `rmu`; `TBA` → `tba`; `TuDien` hoặc chứa `Feed Unit` → `tu-dien`; `Cot` → `cot` |
| chieu-sang | `IfcLightFixture` | `den` |
| thong-tin | `HoGa_TTLL` | `ho-ga` |
| cay-xanh | tên chứa `Thảm cỏ` → `None`; `LVF-PL-043` → `bui`; còn lại → `cay` |
| mọi | proxy không khớp dòng nào | `khac` |

Cách lấy hình:

- **`ong`, `ong-luon`** (`IfcExtrudedAreaSolid`, tiết diện `IfcCircleProfileDef`): trục = hai đầu của phép đùn trong toạ độ thế giới (ma trận `ifcopenshell.util.placement.get_local_placement(el.ObjectPlacement)` × `Position` của solid × `ExtrudedDirection` × `Depth`); `banKinh = Radius`. Tiết diện chữ nhật (40 máng cáp): `banKinh` = nửa cạnh lớn. `caoDoDay` = `Pset_PipeSegmentOccurrence.InvertElevation / 1000` nếu có, không thì `min(z hai đầu) − banKinh`.
- **`co`**: trục nối các cổng của phần tử qua trọng tâm các cổng (2 cổng → 2 điểm thẳng; ≥ 3 cổng → mỗi cổng một đoạn về trọng tâm, ghi thành nhiều đối tượng cùng `ma` có hậu tố `#1`, `#2`…). `banKinh` = bán kính ống nối vào (tra qua cổng nối) hoặc nửa cạnh nhỏ nhất của hộp bao. Phần tử không có cổng: bỏ, đếm vào `boQua`.
- **`cong`** (proxy thoát mưa, thoát thải): trục = trục dài nhất của hộp bao có hướng (PCA trên đỉnh của hình gốc dùng chung, rồi nhân ma trận vị trí); `banKinh` = `dn / 2000` nếu đọc được `dn`, không thì nửa cạnh ngang nhỏ nhất. Cống hộp (`Than_Cong_*`, `ThanCong_2200x2700`): vẫn ghi `truc`, `banKinh` = nửa cạnh ngang.
- **Loại điểm**: hộp bao của **hình gốc dùng chung** (`IfcMappedItem.MappingSource`, tính một lần và nhớ theo id) × ma trận phần tử. `vt` = tâm mặt đáy, `kt` = ba cạnh, `xoay` = góc của trục x cục bộ.
- Đổi toạ độ: mm → m, rồi `local(E, N)`; z giữ nguyên (m).

- [ ] **Step 1: Môi trường và khung test**

`python -m venv .venv-ifc && .venv-ifc/Scripts/pip install -r scripts/ifc/requirements.txt`. `conftest.py` cung cấp fixture `ifc_mau(tmp_path)` dựng một file IFC4 nhỏ bằng `ifcopenshell.api`: đơn vị mm; 1 `IfcPipeSegment` tên `Pipe Types:HDPE_DN225:1` đùn 12.000 mm theo hướng Đông từ (401200000, 2320300000, 1101.1+112.5), bán kính 112,5, pset `InvertElevation = 1101.1`, 2 cổng ở hai đầu; 1 ống thẳng đứng dài 800 mm; 1 ống dài 50 mm; 1 `IfcValve` tên `Van cổng D250:250mm:2` dùng `IfcMappedItem` hộp 550×560×790 mm xoay 30°; 1 `IfcBuildingElementProxy` tên `HoGaTham_TNM_D1000_Loai1:…:3`; 1 proxy tên `Thảm cỏ trồng tập trung GD5:…`; 1 proxy không có `Representation`.

- [ ] **Step 2: Viết test hỏng** (`test_ha_tang.py`)

```python
def test_phan_loai_bang():            # 14 dòng (bo_mon, lop, ten) → loai lấy từ bảng trên, gồm 'Thảm cỏ…' → None, proxy lạ → 'khac'
def test_doc_dn():                    # 'HDPE_DN225'→225, 'Cong:D1000'→1000, 'CuaXa_D1200'→1200, 'Van cổng D250'→250,
                                      # 'uPVC_Tien Phong - PN8'→None, 'HG 1000x1000, D300- LOẠI 2'→300, ''→None
def test_doc_vat_lieu():              # HDPE, uPVC, cống thoát mưa → 'BTCT', ống luồn → 'PVC', lạ → None
def test_ong_nam_ngang(ifc_mau):      # truc dài 12,0 ± 0,001 m, hướng +x; banKinh 0,1125; dn 225; caoDoDay 1,1011; dai 12,0
def test_ong_dung_va_ong_ngan(ifc_mau):   # ống đứng: |Δz| = 0,8, Δxy < 1e-6; ống 50 mm: dai 0,05; không NaN ở trường nào
def test_van_hop_bao_va_goc_xoay(ifc_mau):# kt ≈ [0.55, 0.56, 0.79] ± 1e-3; xoay ≈ radians(30) ± 1e-3; vt[2] = z đáy
def test_bo_qua_va_thong_ke(ifc_mau):     # thảm cỏ và proxy không hình không có trong doiTuong; thongKe['boQua'] == 1 (proxy không hình)
def test_moi_doi_tuong_du_truong(ifc_mau):# mỗi dict có đúng bộ khoá của định dạng; giá trị số hữu hạn hoặc None
```

- [ ] **Step 3: Chạy, xác nhận hỏng** — `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests/test_ha_tang.py -q` → lỗi import `ha_tang`.

- [ ] **Step 4: Viết `ha_tang.py`** theo Interfaces và "Cách lấy hình".

- [ ] **Step 5: Chạy lại** → PASS. Chạy cả `scripts/ifc/tests/` → PASS (test cũ của giao thông không hỏng).

- [ ] **Step 6: Thử trên dữ liệu thật** (không ghi file)

Run: `.venv-ifc/Scripts/python -c "…doc_doi_tuong cho 04_CapNuoc.ifc, in thongKe…"`
Expected: `ong` 550, `van` 94 + 21, `tru-cuu-hoa` 163, `tram-bom` 2; mọi `truc` nằm trong hộp cục bộ x ∈ [−3300, 3400], y ∈ [−1700, 1700]; z ∈ [0,5; 3,5]; thời gian < 60 s.

- [ ] **Step 7: Commit** — `feat(ifc): đọc IFC hạ tầng thành danh sách đối tượng có trục, vị trí, thuộc tính`

---

### Task 2: Trạng thái thi công, đồ thị mạng, cao độ lô, lệnh xuất

**Files:**
- Create: `scripts/ifc/trang_thai.py`, `scripts/ifc/mang.py`, `scripts/ifc/cao_do_lo.py`, `scripts/ifc/xuat_ha_tang.py`, và `scripts/ifc/tests/test_trang_thai.py`, `test_mang.py`, `test_cao_do_lo.py`
- Modify: `README.md` (lệnh xuất)

**Interfaces:**
- Consumes: `doc_doi_tuong`, `cong_cua`, `BO_MON` (Task 1); `ZSampler`, `_slabs`, `make_local` (`ifc_geo.py`).
- Produces:
  - `trang_thai.gan(doi_tuong: list[dict], manh: list[tuple[Polygon, str]], ban_kinh: float = 30.0) -> None` — thêm khoá `trangThai` vào từng dict (`da-lam` | `dang-lam` | `chua-lam`); `manh` là (đa giác mét cục bộ, `trang_thai` gốc). Nhiều mảnh trong bán kính: lấy mảnh gần nhất; hoà nhau: ưu tiên `da-lam` > `dang-lam`.
  - `mang.tu_cong(f, doi_tuong, local) -> dict` — đồ thị từ `IfcRelConnectsPorts` (định dạng `mang-*.json`, `nguon: "cong"`).
  - `mang.tu_hinh_hoc(doi_tuong, ngo_ghep: float = 0.5) -> dict` — đồ thị ghép đầu trục với nhau và với tâm thiết bị điểm trong `ngo_ghep` mét (3D); `nguon: "hinh-hoc"`.
  - `mang.thanh_phan(g: dict) -> int`.
  - `cao_do_lo.tinh(lo: list[dict], zs: ZSampler, to_xy, ban_kinh: float = 40.0, buoc: float = 10.0) -> dict[str, dict]` — mã lô → `{z, n}`; lấy mẫu ranh lô mỗi `buoc` mét, mỗi mẫu tra cao độ đường tại điểm đường gần nhất trong `ban_kinh`; `z` = trung vị; lô có < 3 mẫu hợp lệ không có trong kết quả.
  - CLI: `python scripts/ifc/xuat_ha_tang.py --du-an songkhoai [--data data] [--bo-mon <mã>…]` → ghi `ifc/ha-tang/<bộ môn>.json` (9 file), `ifc/ha-tang/mang-<bộ môn>.json` (5 file), `ifc/cao-do-lo.json`; in bảng thống kê; ghi qua file tạm rồi đổi tên. Thoát mã 1 nếu một file IFC không mở được; file IFC không tồn tại: bỏ qua bộ môn đó kèm cảnh báo.

Quy tắc đồ thị:
- Nút `noi` tại mỗi cặp cổng nối; thiết bị điểm (`van`, `ho-ga`, `cua-xa`, `tru-cuu-hoa`, `tram-bom`, `rmu`, `tba`) là một nút mang `ma`; đầu ống không nối gì là nút `cuoi`.
- Cạnh = một `ong` / `ong-luon` / `cong`. `co` không thành cạnh riêng: hai (hoặc ba) ống nối qua một co gặp nhau tại **một** nút `noi` đặt ở trọng tâm cổng của co.
- `thoat-mua` dùng `tu_hinh_hoc` (không có quan hệ cổng); bốn mạng còn lại dùng `tu_cong`. Cạnh thừa hưởng `trangThai` của ống.

- [ ] **Step 1: Viết test hỏng**

```python
# test_trang_thai.py — mảnh: hình vuông 10×10 'da-lam' tại gốc, hình vuông 'dang-lam' cách 100 m
def test_trong_ban_kinh_lay_manh_gan_nhat():   # ống trung điểm cách mảnh 'da-lam' 12 m → 'da-lam'
def test_ngoai_30m_la_chua_lam():              # cách 31 m → 'chua-lam'; cách 29,9 m → theo mảnh
def test_hien_huu_tinh_la_da_lam():
def test_hoa_nhau_uu_tien_da_lam():
def test_khong_co_manh_nao():                  # manh=[] → mọi đối tượng 'chua-lam', không ném
def test_doi_tuong_diem_dung_vt():             # van dùng vt, ống dùng trung điểm truc

# test_mang.py
def test_tu_cong_ba_ong_qua_te(ifc_te):        # fixture: 3 ống nối một co chữ T + 1 van trên một nhánh
                                               # → 3 cạnh; đúng 1 nút 'noi' bậc 3; 1 nút 'van' bậc 2; thanhPhan == 1
def test_tu_hinh_hoc_ghep_trong_nguong():      # 2 cống đầu cách nhau 0,3 m + 1 hố ga cách đầu 0,4 m → 1 thành phần, ghep == 2
def test_tu_hinh_hoc_khong_ghep_ngoai_nguong():# đầu cách 0,6 m → 2 thành phần
def test_thanh_phan_do_thi_rong():             # {'nut': [], 'canh': []} → 0, không ném
def test_canh_co_dn_dai_z():                   # dn, dai, zA, zB khớp ống; a != b

# test_cao_do_lo.py — ZSampler giả: mặt phẳng z = 2 + 0,001·x trên dải đường y ∈ [0, 10]
def test_lo_sat_duong():                       # lô vuông 100×100 cạnh nam cách đường 5 m → z ≈ trung vị theo x, sai < 0,02
def test_lo_xa_duong_khong_co():               # lô cách đường 200 m → không có khoá
def test_lo_it_mau():                          # chỉ 2 mẫu hợp lệ → không có khoá
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Viết bốn module.**

- [ ] **Step 4: Chạy lại** → PASS toàn bộ `scripts/ifc/tests/`.

- [ ] **Step 5: Chạy thật**

Run: `.venv-ifc/Scripts/python scripts/ifc/xuat_ha_tang.py --du-an songkhoai`
Expected: 15 file ghi ra; tổng thời gian < 15 phút; bảng thống kê có, cho mỗi bộ môn, số đối tượng theo loại và theo trạng thái, `boQua`, số thành phần đồ thị và số chỗ ghép. Kiểm bằng mắt các con số sau và **ghi lại vào thông điệp commit**:
- số ống mỗi bộ môn khớp bảng khảo sát (550 / 434 / 612 / 712 / 292 / 1.567 / 2.500);
- `den` = 1.281; `cay` ≈ 5.700; `bui` = 2.604;
- tỉ lệ `da-lam` : `dang-lam` : `chua-lam` của từng bộ môn (chưa biết trước; nếu một bộ môn ra 100 % `chua-lam` thì quy tắc 30 m sai, dừng lại và xét);
- số thành phần của `mang-thoat-mua` (chưa biết trước; > 50 thì thử `ngo_ghep` 1,0 và báo cả hai số).

- [ ] **Step 6: Commit** — `feat(ifc): trạng thái thi công, đồ thị mạng, cao độ lô, lệnh xuat_ha_tang`

---

### Task 3: Lớp tile hạ tầng ngầm và thiết bị

**Files:**
- Create: `server/tiles/ha-tang-doc.mjs`, `server/tiles/layer-ha-tang.mjs`, `tests/ha-tang-doc.test.mjs`, `tests/tiles-ha-tang.test.mjs`
- Modify: `server/tiles/publish.mjs`, `server/tiles/io.mjs`

**Interfaces:**
- Consumes: file trung gian (định dạng trên); `writeLayer(sources, { bounds, dir, features })` (`layer-tiles.mjs`), `clipToRing` không dùng (đối tượng ngầm không cắt theo ranh).
- Produces:
  - `ha-tang-doc.mjs`: `export const BO_MON_LOP = { 'thoat-mua': ['thoat-mua'], 'cap-nuoc': ['cap-nuoc'], 'tai-su-dung': ['tai-su-dung'], 'thoat-thai': ['thoat-thai'], 'dien-trung-the': ['dien-trung-the'], 'dien-ha-the': ['dien-ha-the', 'chieu-sang'], 'thong-tin': ['thong-tin'] }` (lớp tile → file trung gian); `export const MAU_BO_MON` (bảng màu ở Global Constraints); `export async function docHaTang(dataRoot, duAn): Promise<{ [boMonFile]: { doiTuong: object[] } } | null>` — `null` khi thư mục không có; file hỏng JSON hoặc thiếu `doiTuong` → `Error` tiếng Việt nêu tên file; đối tượng thiếu `ma`/`loai`, toạ độ không hữu hạn, hoặc `truc` < 2 điểm bị bỏ và đếm.
  - `layer-ha-tang.mjs`:
    - `export const LOAI_NOI = new Set(['tru-cuu-hoa', 'hop-tuoi', 'tram-bom', 'rmu', 'tba', 'tu-dien', 'cot'])` — thiết bị nổi trên mặt đất, vào lớp `thiet-bi` / `qh-thiet-bi` thay vì lớp ngầm.
    - `export const LOAI_BO = new Set(['den', 'cay', 'bui'])` — không thuộc các lớp này (Task 4 dùng).
    - `export const HA_TANG_FEATURES` — lớp thuộc tính `ha_tang`: `ma` (chuỗi), `bo_mon` (chuỗi), `loai` (chuỗi), `ten_loai` (chuỗi), `dn` (số, thiếu = −1), `vat_lieu` (chuỗi, thiếu = ''), `cao_do_day` (số m, thiếu = −9999), `chieu_dai` (số m, thiếu = −1), `trang_thai` (chuỗi).
    - `export function hinhTru(a, b, r, canh = 8): Float32Array` — tam giác (không index) của hình trụ kín hai đầu từ `a` tới `b` (toạ độ cảnh); `a ≈ b` (< 1 mm) → trụ đứng cao `2r` tại `a`; `r` tối thiểu 0,03 m (để ống luồn 36 mm còn nhìn thấy).
    - `export function hinhKhoi(o, caoDoGoc): Float32Array` — hộp theo `vt`, `kt`, `xoay`; `ho-ga` tròn (tên loại chứa `D`+số và `kt[0] ≈ kt[1]`) vẫn dùng hộp.
    - `export async function buildHaTangLayers(haTang, { outDir, caoDoGoc, bounds }): Promise<{ layers: { [lop]: LayerInfo }, stats: { doiTuong, tamGiac, boQua } }>` — ghi các lớp `ngam-<bộ môn>`, `qh-<bộ môn>` (7 + 7), `thiet-bi`, `qh-thiet-bi`; lớp không có đối tượng thì không có thư mục. Mỗi đối tượng một mã đối tượng (`_FEATURE_ID_0`) và một hàng bảng; đối tượng tách nhiều đoạn (`ma#1`, `ma#2`) dùng chung một hàng theo `ma` gốc. Màu đỉnh theo `MAU_BO_MON`; vật liệu tên `ngam` (lớp `ngam-*`, `thiet-bi`) hoặc `ngam-qh` (lớp `qh-*`).
  - `publish.mjs`: gọi `docHaTang` + `buildHaTangLayers` sau lớp công trình; `TAT_CA_LAYERS` thêm `thiet-bi`; chép `ifc/ha-tang/mang-*.json` vào `<bản>/mang/<bộ môn>.json`; `meta.json` thêm `haTang: { boMon: [...lớp ngầm có mặt], quyHoach: [...lớp qh có mặt], mang: [...bộ môn có đồ thị], stats }`.
  - `io.mjs` `inputRels`: thêm 9 file `ifc/ha-tang/<bộ môn>.json`, 5 file `mang-*.json`, `ifc/cao-do-lo.json`.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/ha-tang-doc.test.mjs
test('không có thư mục ha-tang → null', …)
test('file hỏng JSON → lỗi nêu tên file', …)                 // /cap-nuoc\.json/
test('đối tượng hỏng bị bỏ, đếm vào boQua', …)               // thiếu ma; truc 1 điểm; vt có NaN; kt âm
test('BO_MON_LOP: dien-ha-the gộp chieu-sang', …)

// tests/tiles-ha-tang.test.mjs
test('hinhTru: 8 cạnh → 32 tam giác, mọi đỉnh cách trục đúng r, hữu hạn', …)
test('hinhTru: ống thẳng đứng và ống dài 5 cm không suy biến', …)     // diện tích mọi tam giác > 0, không NaN
test('hinhTru: a trùng b → trụ đứng cao 2r', …)
test('hinhTru: r nhỏ hơn 0,03 được nâng lên 0,03', …)
test('hinhKhoi: xoay 90° đổi chỗ hai cạnh ngang; đáy ở z − caoDoGoc', …)
test('buildHaTangLayers: chia ngam-/qh- theo trangThai', …)           // da-lam → ngam-cap-nuoc; dang-lam, chua-lam → qh-cap-nuoc
test('thiết bị nổi vào thiet-bi / qh-thiet-bi, không vào lớp ngầm', …)
test('den, cay, bui không vào lớp nào', …)
test('y cảnh = z − caoDoGoc; z cảnh = −y Bắc', …)                     // ống z 1,1 với caoDoGoc 2,1 → y ≈ −1,0
test('bảng thuộc tính: một hàng mỗi mã gốc, đủ 9 cột, thiếu → giá trị thiếu quy ước', …)
                                                                      // đọc lại GLB bằng gltf-transform; ma#1 và ma#2 cùng hàng
test('dn null → −1; caoDoDay null → −9999; vatLieu null → ""', …)
test('lớp không có đối tượng: không có thư mục, không có khoá', …)
test('lá tile ≤ 8 MB với 20.000 ống giả', …)
test('cùng đầu vào → cùng byte ra', …)
test('không có ha-tang: buildProject cho kết quả như trước (không lớp ngam-*)', …)   // dùng fixture dự án nhỏ trong tests/fixtures/saban
test('có ha-tang: meta.haTang liệt kê lớp, mang/<bo-mon>.json được chép, tat-ca có thiet-bi', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Viết `ha-tang-doc.mjs`, `layer-ha-tang.mjs`; nối vào `publish.mjs`, `io.mjs`.**

Mỗi lớp gom thành nguồn kiểu `triSource` (lưới tam giác có `_FEATURE_ID_0`) như lớp `lo` trong `layer-sources.mjs`; đối tượng được chia vào ô theo tâm của nó. `bounds` lấy hộp bao đối tượng của chính lớp đó.

- [ ] **Step 4: Chạy lại** → PASS; `npm test` toàn bộ → PASS.

- [ ] **Step 5: Dựng bản tile thật**

Run: `npm run tiles:build -- --du-an songkhoai` (= `node server/tiles/worker.mjs --du-an songkhoai`, dữ liệu mặc định `data/`; dừng máy chủ và đóng tab đang mở trang trước khi chạy)
Expected: bản `v19` được công bố; `data/tiles/songkhoai/v19/` có 7 thư mục `ngam-*`, các thư mục `qh-*` tương ứng với bộ môn có đối tượng chưa làm, `thiet-bi`, `mang/` với 5 file; `meta.json.haTang.stats.tamGiac` ≤ 600.000; không lỗi validator. Ghi số tam giác và dung lượng từng lớp vào thông điệp commit.

- [ ] **Step 6: Commit** — `feat(tiles): lớp hạ tầng ngầm ngam-*, qh-*, thiet-bi có bảng thuộc tính; chép đồ thị mạng`

---

### Task 4: Cây, bụi, đèn theo IFC và cao độ mặt lô

**Files:**
- Create: `server/tiles/layer-cay-den-ifc.mjs`, `tests/tiles-cay-den-ifc.test.mjs`
- Modify: `server/tiles/layer-sources.mjs`, `server/tiles/layers.mjs`, `server/tiles/layer-cong-trinh.mjs`, `server/tiles/publish.mjs`, `tests/tiles-layers.test.mjs`, `tests/tiles-cong-trinh.test.mjs`

**Interfaces:**
- Consumes: `docHaTang` (Task 3) → `cay-xanh.json`, `chieu-sang.json`; `cao-do-lo.json`.
- Produces:
  - `layer-cay-den-ifc.mjs`: `export function cayDenIfcSources(haTang, { caoDoGoc }): Source[] | null` — nguồn cho lớp `cay-den`: cây, bụi, cột đèn là `InstancedMesh` (mẫu hình lấy từ bộ dựng hiện có: cây và cột đèn của `src/scene/builders.js`; bụi = cây thu nhỏ), mỗi đối tượng IFC `loai ∈ {cay, bui, den}` có `trangThai ≠ 'chua-lam'` một bản sao tại `vt`, cao theo `kt[2]`, xoay theo `xoay`. `null` khi không có cả hai file.
  - `engineSources(canh, { …, cayDenIfc })`: có `cayDenIfc` → **không** thêm nguồn cây ước tính (`treeSource`) và cột đèn ước tính; pin mặt trời và xe đỗ của nguồn `chunkSource` giữ nguyên hành vi hiện tại.
  - `publish.mjs`: đọc `ifc/cao-do-lo.json` → `caoDoLo: Map<maLo, yCanh>` với `yCanh = z − caoDoGoc` ; truyền vào `buildEngineLayers(canh, { …, caoDoLo })` và `buildCongTrinhLayer(canh, { …, caoDoLo })`.
  - Lớp `lo`: mặt lô có mã trong `caoDoLo` đặt ở `yCanh + LO_Y`; lô khác giữ `LO_Y`. Lớp `mat-phang`: mảng nền của lô tương tự. Lớp `nha` và `cong-trinh`: nhà / công trình thuộc lô có mã trong `caoDoLo` cộng thêm `yCanh` vào cao độ đặt; công trình có `z` riêng khác 0 trong `cong-trinh.json` giữ nguyên `z` đó (người đặt đã chỉnh tay).
  - `meta.json` thêm `caoDoLo: { nguon, soLo }` và `cayDen: { nguon: 'ifc', cay, bui, den }`.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/tiles-cay-den-ifc.test.mjs
test('không có cay-xanh.json và chieu-sang.json → null', …)
test('mỗi cay/bui/den đã làm hoặc đang làm một bản sao; chua-lam không có', …)   // 3 cây (1 chua-lam), 2 đèn → 2 + 2 bản sao
test('vị trí bản sao: x, y cảnh = z − caoDoGoc, z cảnh = −y', …)
test('chiều cao bản sao theo kt[2]; kt thiếu hoặc 0 → cao mặc định (cây 8 m, bụi 1,2 m, đèn 12 m)', …)
test('đèn xoay theo xoay', …)
// tests/tiles-layers.test.mjs (thêm)
test('có cayDenIfc: không còn nguồn cây và cột đèn ước tính; xe đỗ, pin giữ như cũ', …)
test('không có cayDenIfc: lớp cay-den giống hệt trước (so byte với kết quả không truyền tuỳ chọn)', …)
test('caoDoLo: mặt lô có mã nằm ở yCanh + LO_Y, lô khác ở LO_Y', …)
test('caoDoLo rỗng hoặc không truyền: lớp lo và mat-phang giống hệt trước', …)
// tests/tiles-cong-trinh.test.mjs (thêm)
test('công trình z = 0 trên lô có cao độ: nâng theo yCanh; z ≠ 0: giữ nguyên', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Viết và nối.**

- [ ] **Step 4: Chạy lại** → PASS; `npm test` → PASS.

- [ ] **Step 5: Dựng bản tile thật** → bản `v20`. `meta.json.cayDen` cho số cây, bụi, đèn (ghi vào commit); `meta.json.caoDoLo.soLo` > 0. So `cay-den` v20 với v18: dung lượng không tăng quá 2 lần (ghi số).

- [ ] **Step 6: Commit** — `feat(tiles): cây, bụi, đèn theo IFC; mặt lô, nhà, công trình theo cao độ đường`

---

### Task 5: Trang web nạp lớp ngầm, chọn đối tượng, bốn chế độ nhìn

**Files:**
- Create: `src/xem/che-do-nhin.js`, `src/xem/ngam.js`, `tests/che-do-nhin.test.mjs`
- Modify: `src/xem/main.js`, `src/xem/adopt.js`, `src/xem/features.js`, `src/xem/dashboard/cau-noi.js`, `src/scene/stage.js`, `tests/dashboard-cau-noi.test.mjs`, `tests/xem-features.test.mjs`

**Interfaces:**
- Consumes: `meta.json.haTang` (Task 3); lớp `ngam-*`, `qh-*`, `thiet-bi`.
- Produces:
  - `che-do-nhin.js` (thuần, không THREE, không DOM):
    - `export const CHE_DO_NHIN = ['3d', '2d', 'ngam', 'mat-cat']`
    - `export const BO_MON = [{ ma, nhan, mau }]` — 7 mục theo thứ tự và màu ở Global Constraints; nhãn: Thoát nước mưa, Cấp nước, Nước tái sử dụng, Thoát nước thải, Điện trung thế, Điện hạ thế & chiếu sáng, Thông tin liên lạc.
    - `export function cauHinhCanh(cheDoNhin): { matDatMo: number, hienNha: boolean, trucGiao: boolean, gocNghiengToiDa: number, hienNgam: boolean, catPhang: boolean }` — `3d`: `{1, true, false, 1.38, false, false}`; `2d`: `{1, true, true, 0, false, false}`; `ngam`: `{0.25, false, false, 1.75, true, false}`; `mat-cat`: `{1, true, false, 1.38, true, true}`; giá trị lạ → như `3d`.
    - `export function lopCanTai({ cheDoNhin, lopNgam, quyHoach }, haTang): string[]` — tên lớp tile cần có trong cảnh: khi `cauHinhCanh(cheDoNhin).hienNgam`, mỗi bộ môn bật trong `lopNgam` và có trong `haTang.boMon` → `ngam-<ma>`; thêm `qh-<ma>` nếu `quyHoach` và có trong `haTang.quyHoach`; `qh-thiet-bi` nếu `quyHoach` (mọi chế độ). `haTang` thiếu → `[]`.
    - `export function hangDoiTuong(row): { tieuDe: string, dong: [string, string][] }` — thẻ thông tin của lớp `ha_tang`: tiêu đề `<tên loại tiếng Việt> · <ten_loai>`; các dòng Bộ môn, Đường kính (`DN 225`), Vật liệu, Cao độ đáy (`+1,10 m`), Chiều dài (`12,3 m`), Trạng thái (Đã thi công / Đang thi công / Theo quy hoạch), Mã IFC. Giá trị thiếu (−1, −9999, '', null) → `—`; dòng Chiều dài chỉ có ở loại có trục.
  - `cau-noi.js`: trạng thái thêm `cheDoNhin: '3d'`, `lopNgam: { 'thoat-mua': true, …cả 7: true }`, `quyHoach: false`, `doiTuongChon: null` (`{ cls, row }`), `haTang: null` (từ meta), `matCat: null`; lệnh thêm `datCheDoNhin(ma)`, `batLopNgam(ma, bat)`, `batQuyHoach(bat)`, `chonDoiTuong(null)`.
  - `stage.js`: `setTopDown(on: boolean)` — bật camera trực giao nhìn thẳng xuống, khoá nghiêng và xoay; tắt thì trả camera phối cảnh về đúng tâm và khoảng cách tương đương. `setTiltLimit(rad)`.
  - `ngam.js`: `export function taoNgam({ stage, makeTiles, mats, cauNoi })` → `{ dongBo(state, haTang), lopDangCo(): string[], apDungMatDat(mo, hienNha) }` — thêm/gỡ `TilesRenderer` theo `lopCanTai`; vật liệu `ngam` đục, `ngam-qh` trong suốt 0,35; ở chế độ Ngầm các vật liệu mặt đất, đường, lô, ảnh vệ tinh chuyển trong suốt theo `matDatMo` và tắt ghi chiều sâu, nhà ẩn; thoát chế độ thì khôi phục đúng giá trị gốc đã nhớ.
  - `features.js`: `cardOf` bỏ (đã chết từ đợt 0); thêm nhận lớp `ha_tang` ở `featureOf` (không đổi chữ ký).
  - `main.js`: `pick()` — khi `hienNgam`, tia chọn xét lớp ngầm **trước** mặt đất; trúng → `cauNoi.set({ doiTuongChon })` và tô sáng đối tượng (lớp phủ tam giác theo mã đối tượng, như `hiliteMesh`); thiết bị trong `thiet-bi` chọn được ở mọi chế độ. Bấm chỗ trống → bỏ chọn. `xem.ngam` lộ ra cho e2e.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/che-do-nhin.test.mjs
test('cauHinhCanh: bốn chế độ đúng bảng; giá trị lạ như 3d', …)
test('lopCanTai: 3d không tải lớp ngầm nào', …)
test('lopCanTai: ngam + 2 bộ môn bật → đúng 2 lớp ngam-', …)
test('lopCanTai: quyHoach thêm qh- của bộ môn bật và qh-thiet-bi', …)
test('lopCanTai: bộ môn không có trong meta bị bỏ; haTang null → []', …)
test('hangDoiTuong: ống đủ thuộc tính', …)     // 'Ống · HDPE_DN225', 'DN 225', 'HDPE', '+1,10 m', '12,3 m', 'Đã thi công'
test('hangDoiTuong: thiếu dn, vật liệu, cao độ → "—"; không có "-1", "-9999", "NaN", "undefined"', …)
test('hangDoiTuong: van không có dòng Chiều dài', …)
test('hangDoiTuong: cao độ âm hiện dấu trừ: "−3,39 m"', …)
// tests/dashboard-cau-noi.test.mjs (thêm)
test('trạng thái mặc định: cheDoNhin 3d, 7 lớp ngầm bật, quyHoach false, doiTuongChon null', …)
test('lệnh mới chưa đăng ký: không ném', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Viết `che-do-nhin.js`; sửa `cau-noi.js`** → hai file test PASS.

- [ ] **Step 4: Viết `ngam.js`, sửa `stage.js`, `adopt.js`, `main.js`.**

Đồng bộ một chiều: `cauNoi.subscribe` → `ngam.dongBo(state, meta.haTang)` + `stage.setTopDown` + `stage.setTiltLimit` + `ngam.apDungMatDat`. Tile mặt đất nạp sau khi đã vào chế độ Ngầm cũng phải nhận độ mờ hiện hành (xử lý ở `load-model`, như `apDungNha`). Thu hẹp cửa sổ dưới 1600 px: trả về như chế độ `3d` (vì không còn nút để thoát), rộng lại thì áp lại chế độ đang nhớ.

- [ ] **Step 5: Chạy `npm test`** → PASS. Chạy tay: `npm start`, trong console trình duyệt gọi `xem.cauNoi.lenh.datCheDoNhin('ngam')` → mặt đất mờ, thấy các tuyến ống màu; `datCheDoNhin('2d')` → nhìn thẳng xuống; `datCheDoNhin('3d')` → như ban đầu.

- [ ] **Step 6: Commit** — `feat: nạp lớp ngầm, chọn đối tượng hạ tầng, chế độ nhìn 2D / 3D / Ngầm`

---

### Task 6: Mặt cắt và trắc dọc

**Files:**
- Create: `src/xem/mat-cat.js`, `tests/mat-cat.test.mjs`
- Modify: `src/xem/main.js`, `src/xem/ngam.js`

**Interfaces:**
- Consumes: `/3d/<dự án>/mang/<bộ môn>.json` (Task 3); trạng thái `cheDoNhin`, `lopNgam` (Task 5).
- Produces (trong `mat-cat.js`):
  - `export function matPhang(a, b): { normal: [x, y, z], constant: number } | null` — mặt phẳng đứng qua hai điểm cảnh `a`, `b` (`[x, z]` mặt bằng); `|ab| < 1 m` → `null`. Phần bị cắt bỏ là phía **gần camera** (người gọi lật dấu theo vị trí camera).
  - `export function tuyenGan(mang, a, b, { banKinh = 15 } = {}): { canh: number[], dai: number } | null` — chuỗi cạnh liên tiếp của đồ thị nằm gần đoạn `ab` nhất: lấy mọi cạnh có trung điểm cách đoạn `ab` ≤ `banKinh` và lệch hướng ≤ 30°, giữ thành phần liên thông dài nhất, sắp theo hình chiếu lên `ab`. Không có → `null`. Đồ thị nhiều thành phần rời hoặc rỗng: không ném, không lặp vô hạn.
  - `export function tracDoc(mang, tuyen, caoDoGoc): { diem: { s: number, zDay: number, zDinh: number, dn: number | null }[], nut: { s: number, loai: string, ma: string | null, z: number }[] }` — `s` là lý trình (m) dọc tuyến; mỗi cạnh hai điểm; nút thiết bị (hố ga, van…) nằm trên tuyến.
  - `main.js`: ở chế độ `mat-cat`, hai lần bấm lên mặt đất đặt `a`, `b` (lần bấm thứ ba bắt đầu lại); vẽ đoạn `ab` trên mặt đất; áp `renderer.clippingPlanes = [plane]` cho cảnh; tải đồ thị của các bộ môn đang bật (nhớ lại sau lần đầu); `cauNoi.set({ matCat: { a, b, boMon, tracDoc | null, thongBao | null } })` với bộ môn có tuyến dài nhất. Rời chế độ `mat-cat`: `clippingPlanes = []`, xoá đoạn vẽ, `matCat: null`.

- [ ] **Step 1: Viết test hỏng**

```js
test('matPhang: hai điểm đông–tây → pháp tuyến bắc–nam, đứng (y = 0), đi qua cả hai điểm', …)
test('matPhang: hai điểm trùng hoặc cách < 1 m → null', …)
test('tuyenGan: tuyến thẳng 5 cạnh song song cách 8 m → đủ 5 cạnh, đúng thứ tự', …)
test('tuyenGan: tuyến cách 20 m → null', …)
test('tuyenGan: tuyến vuông góc với mặt cắt bị loại (lệch > 30°)', …)
test('tuyenGan: hai đoạn rời nhau → chọn đoạn dài hơn', …)
test('tuyenGan: đồ thị rỗng, đồ thị có chu trình, đồ thị 300 thành phần rời → không ném, xong trong 200 ms', …)
test('tracDoc: lý trình tăng dần từ 0; zDinh − zDay = dn/1000; dn null → zDinh = zDay + 0,3', …)
test('tracDoc: hố ga và van trên tuyến xuất hiện trong nut với đúng lý trình', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**
- [ ] **Step 3: Viết `mat-cat.js`** → PASS.
- [ ] **Step 4: Nối vào `main.js`.** Ô nhập điểm chỉ nhận lần bấm trúng mặt đất hoặc mặt lô (không phải nhà, không phải panel).
- [ ] **Step 5: `npm test`** → PASS. Chạy tay: vào Mặt cắt, bấm hai điểm dọc một đường đã làm → cảnh bị cắt, `xem.cauNoi.get().matCat.tracDoc.diem.length > 0`.
- [ ] **Step 6: Commit** — `feat: mặt cắt đứng và trắc dọc tuyến ống gần mặt cắt`

---

### Task 7: Giao diện: nút chế độ nhìn, lớp ngầm, thông tin đối tượng, bảng trắc dọc

**Files:**
- Create: `src/xem/dashboard/components/CheDoNhin.jsx`, `LopNgam.jsx`, `DoiTuongInfo.jsx`, `TracDoc.jsx`
- Modify: `src/xem/dashboard/App.jsx`, `src/xem/dashboard/components/LayerToggles.jsx`, `src/xem/dashboard/man/TongQuan.jsx`, `src/xem/dashboard/man/DatDai.jsx`, `src/xem/dashboard/dashboard.css`, `src/xem/dashboard/components/LotInfo.jsx`

**Interfaces:**
- Consumes: trạng thái và lệnh cầu nối của Task 5–6; `BO_MON`, `hangDoiTuong` (`che-do-nhin.js`); `Seg`, `Toggle`, `Panel`, `Chart` sẵn có.
- Produces:
  - `CheDoNhin` — nhóm 4 nút `2D | 3D | Ngầm | Mặt cắt` (dùng `Seg`), đặt trong `App.jsx` để **mọi màn** đều có, ở mép trái trên của vùng cảnh 3D, đúng vị trí của mẫu (`sample_html/01-TongQuan.html`: bốn nút ngay dưới thanh chỉ số, sát bảng trái). `Ngầm` và `Mặt cắt` mờ khi `tt.haTang` rỗng, `title="Bản dựng chưa có hạ tầng ngầm"`.
  - `LopNgam` — danh sách 7 bộ môn (ô màu + nhãn + `Toggle`) và công tắc "Hiện phần theo quy hoạch"; thay cho dòng mờ "Mạng ngầm" trong `LayerToggles`; bộ môn không có trong bản dựng thì mờ. Bật một bộ môn khi đang ở `3d`/`2d` **không** tự đổi chế độ nhìn.
  - `DoiTuongInfo` — panel nổi 360 px, góc phải dưới thanh chỉ số, bên trái bảng phải; hiện khi `tt.doiTuongChon?.cls === 'ha_tang'`; tiêu đề và các dòng từ `hangDoiTuong`; nút ✕ gọi `chonDoiTuong(null)`; chấm màu bộ môn.
  - `TracDoc` — panel đáy, **thay** bảng dưới của màn khi `tt.cheDoNhin === 'mat-cat'`: chưa đủ hai điểm → "Bấm hai điểm trên mặt bằng để đặt mặt cắt"; `matCat.tracDoc == null` → "Không có tuyến ống gần mặt cắt"; có dữ liệu → biểu đồ ECharts: trục ngang lý trình (m), trục đứng cao độ (m); dải ống (từ `zDay` tới `zDinh`) tô màu bộ môn; đường mặt đất ngang tại `caoDoGoc`; vạch đứng + nhãn loại tại mỗi nút thiết bị; tiêu đề "Trắc dọc · <nhãn bộ môn> · dài <n> m".
  - `LotInfo.jsx`: sửa câu "Không có quyền xem lớp lô đất" thành "Bản dựng không có lớp lô đất" (sót từ đợt 0).
- Mọi chuỗi hiển thị là dữ liệu thật từ IFC nên **không** gắn thẻ "minh hoạ"; nhãn "Dữ liệu minh hoạ" ở góc giữ nguyên cho phần còn lại của màn.

- [ ] **Step 1: Viết bốn component và gắn vào `App.jsx`, hai màn.** (Phần logic đã có test ở Task 5–6; component chỉ hiển thị. Kiểm chứng ở Task 8 bằng e2e.)

- [ ] **Step 2: `npm test`** → PASS (không test nào hỏng vì đổi `LayerToggles`).

- [ ] **Step 3: Chạy tay ở 2520×1080**

Run: `npm start`. Bấm lần lượt `Ngầm`, tắt/bật ba bộ môn, bật Quy hoạch, bấm một ống, bấm một hố ga, bấm `Mặt cắt` rồi hai điểm, bấm `2D`, bấm `3D`.
Expected: không panel nào đè nhau ở cả hai màn; `DoiTuongInfo` không che bảng phải; bảng trắc dọc nằm đúng chỗ bảng dưới.

- [ ] **Step 4: Commit** — `feat(dashboard): nút chế độ nhìn, lớp mạng ngầm, thông tin đối tượng, trắc dọc`

---

### Task 8: Kiểm thử trình duyệt, đo hiệu năng, tài liệu

**Files:**
- Modify: `tests/e2e/dashboard.mjs`, `README.md`, `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` (chỉ mục 5: sửa số cây theo khảo sát; mục 9: đánh dấu)

**Interfaces:**
- Consumes: mọi thứ ở trên; bản tile `v20`.

- [ ] **Step 1: Thêm vào `tests/e2e/dashboard.mjs`** (chỉ chạy các phần này khi `meta.haTang` có; không có → in "Bỏ qua H–L: bản dựng chưa có hạ tầng ngầm")

```
H. Ngầm      → bấm nút Ngầm; chờ xem.ngam.lopDangCo() có 7 lớp ngam-*; số tam giác vẽ tăng so với 3D;
               vật liệu mặt đất opacity 0,25; nhà ẩn; chụp dashboard-ngam.png.
               Tắt "Cấp nước" → lớp ngam-cap-nuoc bị gỡ; bật lại → có lại.
               Bật Quy hoạch → có ít nhất một lớp qh-*; chụp dashboard-ngam-quy-hoach.png.
I. Chọn      → gọi xem.pick tại điểm chiếu của một ống lấy từ mang/cap-nuoc.json (cạnh đầu tiên 'da-lam',
               chiếu trung điểm ra màn hình bằng camera) → doiTuongChon.cls === 'ha_tang',
               doiTuongChon.row.ma === ma của cạnh; panel hiện 'DN', 'Cao độ đáy'; chữ không chứa
               '-1', '-9999', 'NaN', 'undefined'. Bấm ✕ → panel ẩn.
J. Mặt cắt   → bấm Mặt cắt; đặt hai điểm dọc cùng cạnh đó (hai đầu cạnh, dời ngang 5 m);
               renderer.clippingPlanes.length === 1; matCat.tracDoc.diem.length ≥ 2; panel có canvas và
               tiêu đề chứa 'Trắc dọc'; chụp dashboard-mat-cat.png.
               Đặt hai điểm ở giữa một lô xa đường → panel hiện 'Không có tuyến ống gần mặt cắt'.  (Review Focus 4)
K. 2D        → bấm 2D: camera trực giao (xem.stage.camera.isOrthographicCamera), hướng nhìn thẳng xuống;
               chụp dashboard-2d.png.
L. Khôi phục → 3D → Ngầm → 2D → Mặt cắt → 3D, đổi phân hệ ở giữa, thu hẹp 1440 rồi rộng lại:
               cuối cùng ở 3D mọi vật liệu mặt đất opacity 1 và depthWrite như ban đầu, nhà hiện,
               clippingPlanes rỗng, lopDangCo() không còn lớp ngam-/qh- (trừ qh-thiet-bi nếu Quy hoạch bật),
               camera phối cảnh, độ cao camera > 0.                                              (Review Focus 5)
M. Cây, đèn  → meta.cayDen.nguon === 'ifc'; trong lớp cay-den có bản sao (đếm instance > 1000).
```

- [ ] **Step 2: Chạy** `npm run test:e2e` → mọi kiểm tra qua, kể cả A–G của đợt 0. Hỏng thì sửa ở mã, chạy lại `npm test` và e2e.

- [ ] **Step 3: Xem năm ảnh chụp bằng mắt:** tuyến ống chạy dọc theo đường (không lệch sang lô, không lơ lửng trên mặt đất), màu bộ môn phân biệt được, trắc dọc đọc được.

- [ ] **Step 4: Đo hiệu năng trên máy thật** (không phải SwiftShader)

Run: `npm start`, mở Chrome thật ở cửa sổ tối đa, vào Ngầm với cả 7 lớp + Quy hoạch; trong console: đo số khung hình trong 5 giây bằng `requestAnimationFrame`.
Expected: ≥ 30 khung hình/giây. Ghi số đo, tên card đồ hoạ, độ phân giải vào README. Dưới 30: giảm `canh` của `hinhTru` xuống 6 cho ống `dn ≤ 110`, dựng lại tile, đo lại; vẫn dưới thì dừng và báo chủ dự án kèm số đo.

- [ ] **Step 5: Cập nhật tài liệu**

`README.md`: mục "Dựng lại dữ liệu hạ tầng từ IFC" (tạo `.venv-ifc`, lệnh `xuat_ha_tang.py`, lệnh `tiles:build`, thời gian chạy đo được); bảng tiến độ đánh dấu đợt 1 xong; mục giới hạn: hình ngầm là hình dựng lại (trụ, hộp), trạng thái thi công suy theo đường gần nhất 30 m, cao độ lô là nội suy, kênh hồ chưa theo IFC. Spec mục 5: sửa dòng `02_CayXanh` thành số đúng.

- [ ] **Step 6: Commit** — `test(e2e): Ngầm, chọn đối tượng, mặt cắt, 2D, khôi phục; README và số đo hiệu năng`

---

## Xong đợt 1 khi

- `pytest scripts/ifc/tests`, `npm test`, `npm run test:e2e` đều qua.
- Bật Ngầm thấy đủ 7 mạng dọc theo đường; bấm một ống ra đường kính, vật liệu, cao độ đáy, chiều dài, trạng thái; Mặt cắt cho trắc dọc; 2D nhìn thẳng xuống.
- Cây và đèn theo IFC; mặt lô theo cao độ đường.
- Số khung hình đo trên máy thật ≥ 30.
- Chủ dự án xem bản chạy và năm ảnh chụp, duyệt riêng hai điểm: quy tắc trạng thái thi công 30 m (xem bằng công tắc Quy hoạch) và việc bỏ cây ước tính trong lô.
