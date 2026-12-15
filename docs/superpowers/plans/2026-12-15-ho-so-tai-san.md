# Hồ sơ tài sản hạ tầng + trình xem BIM 360° — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bấm mọi đối tượng hạ tầng (đèn, van, hố ga, RMU, TBA, trụ cứu hoả, cây, kênh/hồ, công trình lớn) → thẻ thông số IFC thật + hồ sơ bảo trì minh hoạ; nút "Xem mô hình BIM" mở khung 360° với GLB theo loại trích từ IFC; màn 11 "Tài sản & Bảo trì".

**Architecture:** Python (ifcopenshell) mở rộng file trung gian `ifc/ha-tang/<bộ môn>.json` bằng `thongSo` + `khoaLoai`, thêm tệp `mat-nuoc.json` (44 phần tử kênh/hồ), và xuất một GLB thô mỗi khoá loại vào `data/du-an/<id>/bim/`. Bộ dựng tile (Node) nén meshopt các GLB đó vào `<bản>/bim/`, sinh hồ sơ minh hoạ có hạt giống cố định với "hôm nay" = ngày dựng, ghi `<bản>/tai-san/danh-muc.json` (rút gọn) + `<bản>/tai-san/chi-tiet-<bộ môn>.json` (nạp lười). Trang xem: kho tài sản phía trình duyệt (chỉ mục lưới, tra mặt nước), thẻ `TheTaiSan` thay `DoiTuongInfo`, khung BIM là renderer three.js riêng trong overlay (vòng vẽ cảnh tạm dừng), màn `TaiSan.jsx`.

**Tech Stack:** Python 3.12 + ifcopenshell 0.9 + shapely + numpy (`.venv-ifc`, pytest); Node ≥ 22 (`node --test`), three 0.186.1, @gltf-transform 4.5.1 + meshoptimizer 1.3.0, React 18.3.1, Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-15-ho-so-tai-san-design.md` (toàn bộ; §6b là quyết định ràng buộc). Bối cảnh chung: `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` §7.4, 7.5, 7.8.

**Lệch nhỏ so với sơ đồ §4 của spec (người viết kế hoạch quyết):** hồ sơ minh hoạ sinh **trong bộ dựng tile** (hàm thuần, hạt giống cố định) thay vì script Node riêng ghi `ho-so-tai-san.json` vào `data/` — vì §6b.3 buộc "hôm nay" = ngày dựng bản tile, nên sinh lúc dựng là một nguồn duy nhất. Chu kỳ bảo trì chủ dự án sửa trong `data/du-an/<id>/chu-ky-bao-tri.json` (tuỳ chọn, ghi đè mặc định). GLB BIM nén meshopt lúc dựng (Python chỉ ghi GLB thô).

## Global Constraints

- Máy demo MacBook M1 Pro, không mạng: mọi GLB BIM, danh mục, chi tiết nằm trong bản dựng `<bản>/` (công trình lớn dùng `/mo-hinh/<băm>.glb` cùng máy chủ).
- Mở khung BIM < **1 s** sau lần đầu (bộ đệm); GLB mỗi loại ≤ **2 MB** sau nén meshopt; tổng `bim/` ≤ **60 MB**; tổng thêm vào bản dựng (bim + tai-san) ≤ **60 MB**.
- Khung BIM mở → vòng vẽ cảnh 3D **tạm dừng**; đóng → chạy lại.
- Không đổi IFC gốc; `data/` không vào git; dựng tile luôn `--giu 30`; chỉ thêm tệp mới trong `data/` (bản lưu `*.bak-2026-12-15` trước khi ghi đè tệp trung gian).
- Số minh hoạ mang nhãn **"minh hoạ"** ở mọi chỗ hiện; số thật mang nhãn nguồn **"IFC · <tên tệp>"**.
- Bản dựng cũ không có `tai-san/` / `bim/`: thẻ hiện như hiện nay (`hangDoiTuong`), nút "Xem mô hình BIM" mờ (`disabled`), không lỗi, không toast.
- Khoá hồ sơ: `ifc:<GlobalId gốc>` (bỏ hậu tố `#n`) hoặc `lo:<mã lô>`.
- Không vào danh mục: loại `co`, `bui`. Cây trong danh mục để chọn được, nhưng **không** vào KPI tổng / sắp hạn / quá hạn (chỉ dòng "cây xanh" + "lượt cắt tỉa tháng này").
- Chọn cột đèn / cây qua lớp `cay-den`: đối tượng IFC (`den`, `cay`) gần điểm trúng nhất trong bán kính **3 m**; không thấy → không chọn.
- Python chạy bằng `.venv-ifc/Scripts/python -I -X utf8`; test Python: `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests -q`. Test Node: `npm test` (hiện 776 qua). Build: `npm run build`. e2e: `npm run test:e2e`.
- Màn hình demo 2520×1080; máy chủ của người dùng ở cổng 8090 và 8097 — không tắt.
- Commit theo đường dẫn rõ ràng, message tiếng Việt kiểu `feat(tai-san): …`, kết thúc `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Không push, không merge.

## Review Focus

1. **Bản dựng cũ (v47, không `tai-san/`, `bim/`)**: bấm thiết bị → thẻ cũ, nút BIM mờ, màn 11 báo "Bản dựng chưa có danh mục tài sản", không `console.error`. Test: Task 6 (kho trả null khi 404) + Task 10 e2e mở `v47`.
2. **Loại không có GLB** (ống, cáp, cây, loại xuất BIM hỏng): nút BIM vẫn mở được (ống trụ dựng trong trình duyệt / mẫu cây) hoặc mờ kèm `title` lý do — không bao giờ mở khung trống. Test: Task 6 (`bimCua`) + Task 8.
3. **Bấm cây ước tính** (không phải IFC; ≥ 25 m tới cây IFC gần nhất): không chọn gì, thẻ không mở, lựa chọn trước bị bỏ như bấm vào chỗ trống. Test: Task 6 (`timGan` ngoài 3 m → null) + Task 10 e2e.
4. **Esc khi khung BIM đang mở**: chỉ đóng khung (cảnh chạy lại), đối tượng vẫn chọn, thẻ vẫn hiện; Esc lần nữa mới bỏ chọn. Test: Task 9 + Task 10 e2e.
5. **Gom tên loại hố ga**: chuẩn hoá bỏ hậu tố phần tử nhưng **không** gộp hai cỡ khác nhau (D1000 ≠ D600, `HG_GOC` ≠ `HG_Tee`); toàn dự án ≤ 60 khoá loại điểm. Test: Task 1 + kiểm số ở Task 3 Step 4.

---

### Task 1: Thông số IFC + khoá loại trong tệp trung gian

**Files:**
- Create: `scripts/ifc/ho_so.py`, `scripts/ifc/tests/test_ho_so.py`
- Modify: `scripts/ifc/ha_tang.py` (`_diem`, `_doi_tuong_truc`: thêm `thongSo`, `khoaLoai`), `scripts/ifc/xuat_ha_tang.py:93-111` (`xuat_bo_mon`: thêm `zMat` cho đối tượng có `vt`), `scripts/ifc/tests/conftest.py` (van có `Pset_ManufacturerTypeInformation` + `Pset_ManufacturerOccurrence` "Please record at commissioning" + `IfcMaterialConstituentSet` hai chất liệu)

**Interfaces:**
- Produces:
  - `chuan_ten_loai(ten_loai: str) -> str` — bỏ hậu tố `:PH_…`, ` - Copy`, `_<n>_Đầu_rfa`, rồi hậu tố biến thể `Loai <n>[chữ]` / `LOẠI <n>` (regex không phân biệt hoa thường `[-_ ,]*(loai|loại)\s*\d[0-9a-z-]*$`, áp trên chuỗi NFC) và ký tự `-_ ,` thừa ở cuối; giữ nguyên mọi phần còn lại (kể cả cỡ `D1000`, `1000x1000`, `GOC`, `Tee`).
  - `khoa_loai(bo_mon: str, ten_loai: str) -> str` = `f'{bo_mon}/{chuan_ten_loai(ten_loai)}'`.
  - `thong_so(el) -> dict` = `{ 'pset': {tên pset: {khoá: giá trị}}, 'chatLieu': [tên], 'hangSX': str|None, 'namSX': str|None }` — bỏ khoá `id`, giá trị rỗng, giá trị `'Please record at commissioning'`, pset rỗng sau lọc; `chatLieu` từ `ifcopenshell.util.element.get_material` (IfcMaterial / ConstituentSet / LayerSet), bỏ `'<Unnamed>'` và trùng; `hangSX`/`namSX` từ `Pset_ManufacturerTypeInformation.Manufacturer` / `.ProductionYear`.
  - Mỗi đối tượng trong `ifc/ha-tang/<bộ môn>.json` có thêm `thongSo`, `khoaLoai`; đối tượng có `vt` có thêm `zMat` (m, `mang.z_mat`).

- [ ] **Step 1: Test hỏng** `test_ho_so.py`:
  - `chuan_ten_loai('HG 1000x1000, D300- LOẠI 2:PH_TNM_1831947') == 'HG 1000x1000, D300'`; `'HG_Tee_ 1000x1000 LOẠI 2  - Copy'` → `'HG_Tee_ 1000x1000'`; `'HG 1000x1000, D300- LOẠI 2_1_Đầu_rfa'` → `'HG 1000x1000, D300'`; `'HoGaThuTham_TNM_D1000_Loai3A'` → `'HoGaThuTham_TNM_D1000'`; `'HG_D400_Loai5-A'` → `'HG_D400'`; `'HoGaTham_TNM_D1000_Loai1'` và `'HoGaTham_TNM_D600_Loai1'` cho hai khoá khác nhau; `'HG_GOC_ 1000x1000 LOẠI 2'` ≠ `'HG_Tee_ 1000x1000 LOẠI 2'`; `'Cot2Den'`, `'VanXaKhi:DN200'` giữ nguyên.
  - `khoa_loai('chieu-sang', 'Cot2Den') == 'chieu-sang/Cot2Den'`.
  - Trên fixture `ifc_mau`: van có `thongSo['hangSX'] == 'Herz Valves UK Ltd'`, `namSX == '2015'`, `chatLieu == ['55555555', '777777']`, không pset nào chứa chuỗi `'Please record'`, không khoá `'id'`.
  - `ha_tang.doc_doi_tuong(ifc_mau, 'cap-nuoc', local)`: mọi đối tượng có `khoaLoai` bắt đầu `'cap-nuoc/'` và `thongSo` là dict.
- [ ] **Step 2: Chạy** `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests/test_ho_so.py -q` → FAIL (không có module `ho_so`).
- [ ] **Step 3: Cài đặt** `ho_so.py`; gọi trong `_diem` / `_doi_tuong_truc` (truyền `bo_mon`, `el`). `xuat_bo_mon`: sau `trang_thai.gan`, nếu `mat_dat` có → `zMat` cho mọi đối tượng có `vt` bằng `mang.z_mat([(x, y)], *mat_dat)`, gọi một lần cho cả danh sách.
- [ ] **Step 4: Chạy** toàn bộ `pytest scripts/ifc/tests -q` → PASS (test cũ không hỏng).
- [ ] **Step 5: Xuất lại dữ liệu thật**: chép `data/du-an/songkhoai/ifc/ha-tang/` → `ha-tang.bak-2026-12-15/`; chạy `.venv-ifc/Scripts/python -I -X utf8 scripts/ifc/xuat_ha_tang.py --du-an songkhoai`. Kiểm: số đối tượng theo loại khớp bản lưu (in bảng so sánh); số khoá loại điểm (trừ `ong`, `ong-luon`, `cong`, `co`, `cay`, `bui`) ≤ 60 (kỳ vọng ≈ 53); van `Van cổng D250` có `hangSX`.
- [ ] **Step 6: Commit** `feat(ifc): thông số IFC (Pset, chất liệu, hãng/năm SX), khoá loại, cao độ mặt đất của thiết bị`.

---

### Task 2: Mặt nước (kênh / hồ) từ IFC

**Files:**
- Create: `scripts/ifc/mat_nuoc.py`, `scripts/ifc/tests/test_mat_nuoc.py`
- Modify: `scripts/ifc/xuat_ha_tang.py` (`main`: xuất `mat-nuoc.json` khi có `04_HoDieuHoa_Kenh.ifc`; `--bo-mon` nhận thêm `mat-nuoc` trong `choices` và chạy riêng được), `scripts/ifc/tests/conftest.py` (fixture `ifc_mat_nuoc`: hai proxy hộp `Kênh 1` 100×10×2 m và `Hồ điều hoà số 1` 50×40×3 m, chất liệu `Water`), `server/tiles/ha-tang-doc.mjs:29` (`FILE_HA_TANG` thêm `'mat-nuoc'` cuối), `tests/tiles-io.test.mjs:19` (danh sách mới)

**Interfaces:**
- Produces: `doc_mat_nuoc(ifc_path, local) -> (list[dict], dict)`; tệp `ifc/ha-tang/mat-nuoc.json` = `{ boMon: 'mat-nuoc', nguon: '04_HoDieuHoa_Kenh.ifc', ngayXuat, doiTuong, thongKe }`, mỗi đối tượng `{ ma, lop, loai: 'kenh'|'ho'|'tram-bom'|'khac', ten, tenLoai (= ten), khoaLoai: 'mat-nuoc/<ten>', vt (tâm hộp bao 2D, z = đáy), kt (≥ 0,01 mỗi trục), xoay: 0, vanh: [[x, y], …] (vành ngoài, mét cục bộ, làm tròn 0,01), dienTich (m²), chuVi (m), caoDo (z lớn nhất = mặt nước), trangThai: 'da-lam', thongSo }`.

- [ ] **Step 1: Test hỏng** `test_mat_nuoc.py` trên `ifc_mat_nuoc`: 2 đối tượng; `Kênh 1` → `loai 'kenh'`, `dienTich ≈ 1000 ± 1`, `chuVi ≈ 220 ± 0,5`, `caoDo` = đỉnh hộp; `Hồ…` → `'ho'`, `dienTich ≈ 2000`; `vanh` khép kín hoặc ≥ 4 điểm; `thongSo.chatLieu == ['Water']`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt**: hình thế giới (`settings` `USE_WORLD_COORDS`), chiếu tam giác xuống 2D qua `local`, `shapely.union_all` các tam giác → đa giác lớn nhất; `dienTich = area`, `chuVi = length` của vành ngoài. Loại theo tiền tố tên: `Kênh` → kenh, `Hồ` → ho, `Trạm bơm` → tram-bom.
- [ ] **Step 4: Chạy** pytest → PASS; `node --test tests/tiles-io.test.mjs tests/ha-tang-doc.test.mjs` → PASS. Xuất thật: `xuat_ha_tang.py --du-an songkhoai --bo-mon mat-nuoc` → 44 đối tượng; in tổng diện tích kênh / hồ.
- [ ] **Step 5: Commit** `feat(ifc): mặt nước kênh / hồ từ 04_HoDieuHoa_Kenh.ifc — diện tích, chu vi, cao độ`.

---

### Task 3: Xuất GLB BIM thô theo loại

**Files:**
- Create: `scripts/ifc/xuat_bim.py`, `scripts/ifc/tests/test_xuat_bim.py`

**Interfaces:**
- Consumes: `ho_so.khoa_loai`, `ha_tang.phan_loai`, `ha_tang.ten_loai`, `ha_tang.BO_MON`.
- Produces:
  - `ten_tep(khoa: str) -> str` — `<bộ môn>--<chữ thường không dấu, [a-z0-9-]>-<8 hex sha1(khoa)>.glb`, duy nhất, ≤ 100 ký tự.
  - `luoi_phan(st, el) -> list[Phan]`, `Phan = { ten: str (tên style IFC hoặc tên chất liệu, không có → 'Phần <n>'), mau: (r, g, b, a), dinh: ndarray (N, 3) m, tamGiac: ndarray (M, 3) int }` — toạ độ **cục bộ của phần tử** (không placement), tách theo `geometry.item_ids` × `material_ids`.
  - `ve_goc(phan) -> list[Phan]` — dời tâm hộp bao 2D về 0, đáy về z = 0, đổi trục IFC (x, y, z) → glTF (x, z, −y).
  - `ghi_glb(phan, duong_dan, ten_goc)` — GLB 2.0 tối thiểu: một node gốc tên `ten_goc`, mỗi phần một node con + mesh (POSITION, NORMAL phẳng, indices uint32) + vật liệu PBR (baseColorFactor = mau, metallic 0, roughness 0,7; a < 1 → BLEND).
  - `chon_dai_dien(cac_el, dem_tam_giac) -> el` — phần tử nhiều tam giác nhất mà ≤ 300 000 tam giác.
  - CLI `xuat_bim.py --du-an <id> [--data data] [--bo-mon …]` → `data/du-an/<id>/bim/<ten_tep>.glb` + `bim/danh-muc.json` = `{ ngayXuat, loai: { <khoa>: { tep, nguon (tệp IFC), ma (GlobalId đại diện), soPhanTu, tamGiac, kt: [x, y, z] (m, hộp bao sau ve_goc), boPhan: [ten] } }, loi: [{ khoa, loi }] }`. Bỏ loại `ong`, `ong-luon`, `cong`, `co`, `cay`, `bui`; thêm mỗi phần tử của `04_HoDieuHoa_Kenh.ifc` một GLB (khoá `mat-nuoc/<tên>`). Một loại hỏng → ghi `loi`, làm tiếp.

- [ ] **Step 1: Test hỏng** `test_xuat_bim.py`: `ten_tep('cap-nuoc/Van cổng D250')` khớp `^cap-nuoc--van-cong-d250-[0-9a-f]{8}\.glb$`, hai khoá khác nhau → hai tên khác; trên `ifc_mau`: `ve_goc(luoi_phan(st, van))` có min y == 0 (±1e-6), tâm x, z == 0, cao (max y) ≈ 0,79; `ghi_glb` → tệp bắt đầu `b'glTF'`, version 2, JSON có `len(meshes) == len(phan)`, node gốc tên đúng; `chon_dai_dien` chọn phần tử nhiều tam giác hơn.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt** (mỗi tệp IFC mở một lần; nhóm phần tử theo `khoa_loai`; GLB không nén).
- [ ] **Step 4: Chạy** pytest → PASS. Chạy thật `xuat_bim.py --du-an songkhoai` → in bảng: khoá, tam giác, KB thô; số khoá điểm ≤ 60 + 44 mặt nước; `loi` rỗng hoặc liệt kê và báo lại người dùng. Mở 1 GLB (CotDen) bằng `node -e` gltf-transform `NodeIO().read` không lỗi.
- [ ] **Step 5: Commit** `feat(ifc): xuất GLB BIM thô mỗi loại thiết bị và mỗi kênh / hồ từ IFC`.

---

### Task 4: Hồ sơ minh hoạ (hàm thuần, hạt giống cố định)

**Files:**
- Create: `server/tiles/ho-so.mjs`, `tests/tiles-ho-so.test.mjs`

**Interfaces:**
- Consumes: `hashSeed`, `rng` (`src/geo.js:159-170`).
- Produces:
  - `CHU_KY_MAC_DINH` — khoá nhóm → `[{ viec, thang, thangMoc? }]` (việc đầu = việc chính tính hạn), đúng bảng spec §6:
    `den: [{viec:'Kiểm tra, vệ sinh chụp đèn', thang:6}, {viec:'Thay bóng LED', thang:60}]`;
    `dien: [{viec:'Kiểm tra định kỳ', thang:6}, {viec:'Đo cách điện', thang:12}]`;
    `van: [{viec:'Vận hành thử', thang:6}, {viec:'Thay gioăng', thang:36}]`;
    `ho-ga: [{viec:'Nạo vét trước mùa mưa', thang:12, thangMoc:4}]`;
    `tram-bom: [{viec:'Bảo dưỡng bơm', thang:3}]`; `cay: [{viec:'Cắt tỉa', thang:6}]`;
    `mat-nuoc: [{viec:'Vớt rác', thang:1}, {viec:'Nạo vét', thang:12}]` (việc chính: vớt rác); `khac: [{viec:'Kiểm tra', thang:12}]`.
  - `nhomBaoTri({ boMon, loai, congNang? }) → khoá nhóm`: `den`→den; `tu-dien|tba|rmu`→dien; `van|tru-cuu-hoa`→van; `ho-ga|cua-xa` của `thoat-mua|thoat-thai`→ho-ga (hố ga `thong-tin` → khac, spec §6b.2); `tram-bom`→tram-bom; `cay`→cay; bộ môn `mat-nuoc`→mat-nuoc; tài sản lô: `congNang` `dien`→dien, `xlnt|cap-nuoc`→tram-bom, `ho-dieu-hoa`→mat-nuoc; còn lại → khac.
  - `docChuKy(file | null) → bảng` — `{ ...CHU_KY_MAC_DINH, ...file }`, mục sai dạng (không phải mảng `{viec: chuỗi, thang: số > 0}`) → Error nêu `chu-ky-bao-tri.json` và khoá.
  - `sinhHoSo({ khoa, boMon, loai, tenLoai, trangThai, congNang? }, { homNay: 'YYYY-MM-DD', chuKy }) → HoSo`:
    `{ ngayLap: 'YYYY-MM-DD'|null, donViLap: string|null, viec: [{viec, thang}], lanGanNhat: date|null, hanKeTiep: date|null, tinhTrang: 'tot'|'can-kiem-tra'|'qua-han'|'chua-lap', lichSu: [{ngay, viec}], den?: { congSuat, gioChay, lanThayBong } }`.

  Thuật toán (r = `rng(hashSeed(khoa))`, gọi r() theo đúng thứ tự này):
  1. `ngayLap`: `da-lam` → ngày đều trong [2024-01-01, 2025-12-31]; `dang-lam` → đều trong [2026-01-01, homNay]; `chua-lam` → null, `tinhTrang 'chua-lap'`, `lichSu []`, `hanKeTiep null`, dừng.
  2. `donViLap` = phần tử r() của danh sách đơn vị theo nhóm (điện: `Điện lực Thái Bình`, `Công ty CP Xây lắp điện PCC1`; nước / hố ga / trạm bơm / mặt nước: `Công ty CP Cấp thoát nước Thái Bình`, `Tổng công ty Viwaseen`; cây: `Công ty Công viên cây xanh Thái Bình`; khác: `Ban QLDA KCN Sông Khoai`).
  3. Mốc việc chính: từ ngayLap cộng `thang` tháng lặp lại (có `thangMoc`: mốc là ngày 01 của tháng `thangMoc` đầu tiên sau ngayLap, rồi mỗi năm) — giữ mốc ≤ homNay. r() < 0,06 và có ≥ 1 mốc → bỏ mốc cuối: `lanGanNhat` = mốc kế cuối (hoặc null), `hanKeTiep` = mốc cuối (< homNay → `qua-han`). Ngược lại `lanGanNhat` = mốc cuối (hoặc null), `hanKeTiep` = (lanGanNhat ?? ngayLap) + chu kỳ.
  4. `tinhTrang`: đã `qua-han` giữ; không thì r() < 0,08 → `can-kiem-tra`; không thì `tot`.
  5. `lichSu`: `Lắp đặt` (ngayLap), `Nghiệm thu, bàn giao` (ngayLap + 7…20 ngày theo r()), rồi tối đa 3 mốc gần nhất đã làm (việc chính) — tăng dần theo ngày, tối đa 5 dòng.
  6. Chỉ `loai === 'den'`: `congSuat` = `'LED 150 W'` nếu `tenLoai` là `CotDen`, `'LED 250 W'` nếu `Cot2Den|Dien3Den`; `gioChay` = số ngày (homNay − ngayLap) × 11,5 làm tròn; `lanThayBong` = r() < 0,15 ? ngày đều trong (ngayLap, homNay] : null (có thì thêm dòng `Thay bóng LED` vào lịch sử).

- [ ] **Step 1: Test hỏng** `tests/tiles-ho-so.test.mjs`:
  - Cùng đầu vào hai lần → `deepStrictEqual`; khoá khác → kết quả khác (ít nhất ngayLap hoặc donViLap khác trên 20 khoá).
  - `da-lam` → ngayLap ∈ [2024-01-01, 2025-12-31]; `dang-lam` → năm 2026 và ≤ homNay; `chua-lam` → `tinhTrang 'chua-lap'`, `lichSu.length === 0`.
  - 1 000 đối tượng `da-lam` loại `van`, homNay `2026-12-15`: tỉ lệ `qua-han` trong [0,03, 0,10]; mọi `qua-han` có `hanKeTiep < homNay`; mọi khác có `hanKeTiep ≥ homNay`; `lichSu.length` ∈ [2, 5], ngày tăng dần.
  - Hố ga `thoat-mua` → mọi mốc trong lịch sử (trừ hai dòng đầu) là ngày `-04-01`; hố ga `thong-tin` → nhóm `khac`.
  - Đèn `CotDen` → `congSuat 'LED 150 W'`; `Cot2Den` → `'LED 250 W'`; `gioChay > 0`.
  - `nhomBaoTri({ boMon:'mat-nuoc', loai:'kenh' }) === 'mat-nuoc'`; lô `congNang 'dien'` → `dien`.
  - `docChuKy({ van: [{ viec: 'X', thang: 0 }] })` ném lỗi có `chu-ky-bao-tri.json` và `van`; `docChuKy({ van: [{ viec: 'X', thang: 4 }] }).van[0].thang === 4`, các nhóm khác giữ mặc định.
- [ ] **Step 2: Chạy** `node --test tests/tiles-ho-so.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** `server/tiles/ho-so.mjs` (ngày tính theo UTC, chuỗi `YYYY-MM-DD`; cộng tháng kẹp ngày cuối tháng).
- [ ] **Step 4: Chạy lại** → PASS.
- [ ] **Step 5: Commit** `feat(tai-san): hồ sơ lắp đặt & bảo trì minh hoạ — chu kỳ theo loại, hạt giống cố định`.

---

### Task 5: Bộ dựng tile — danh mục tài sản, chi tiết theo bộ môn, GLB BIM nén

**Files:**
- Create: `server/tiles/tai-san.mjs`, `tests/tiles-tai-san.test.mjs`
- Modify: `server/tiles/publish.mjs` (sau khối hạ tầng ngầm ~dòng 305: gọi `dungTaiSan`, `meta.taiSan`, log), `server/tiles/io.mjs:14-23` (`inputRels` thêm `du-an/${duAn}/bim/danh-muc.json`, `du-an/${duAn}/chu-ky-bao-tri.json`), `tests/tiles-io.test.mjs:15-23`, `tests/tiles-publish.test.mjs` (fixture có `ifc/ha-tang` + `bim/` nhỏ → bản dựng có `tai-san/danh-muc.json`; fixture không có → không có thư mục `tai-san/`, `meta.taiSan` vắng)

**Interfaces:**
- Consumes: `docHaTang` (Task 2: có `mat-nuoc`), `sinhHoSo`, `nhomBaoTri`, `docChuKy` (Task 4), `bim/danh-muc.json` (Task 3), bảng công trình đặc biệt (`docBangCongTrinh ?? lapBangCongTrinh`, đã có trong publish), `canh.congTrinh`, `canh.thuVien`, `lotToLocal(lot, proj).center`.
- Produces:
  - `NGUON_BO_MON` — bộ môn → tệp IFC (= `ha_tang.BO_MON` + `'mat-nuoc': '04_HoDieuHoa_Kenh.ifc'`).
  - `lapDanhMuc({ haTang, bimDm, bang, canh, proj, homNay, chuKy }) → { danhMuc, chiTiet }`:
    - `danhMuc` = `{ phienBan: 1, homNay, nguon: NGUON_BO_MON, taiSan: Muc[] }`, thứ tự: theo bộ môn (thứ tự `FILE_HA_TANG`), rồi theo `k`.
    - `Muc` (khoá ngắn, mọi trường có thể vắng khi không áp dụng): `{ k: 'ifc:<GlobalId gốc>' | 'lo:<mã>', b: bộ môn | 'cong-trinh', l: loai, t: tenLoai | tên, kl: khoaLoai, v: [x, y, z] (điểm: vt; lô: tâm lô, z = 0), s: trangThai, n: ngayLap, h: hanKeTiep, tt: tinhTrang, d: chiều dài m (tuyến, cộng dồn các đoạn `#n`), bim: tên tệp GLB | '/mo-hinh/<file>' | null, vanh (chỉ mat-nuoc), ten (lô, mat-nuoc), cd: ['ct-…'] (lô: id chỗ đặt có `thuocTinh.lo === mã`) }`.
    - Bỏ `co`, `bui`. Tuyến = `ong | ong-luon | cong` (không `v`). Đối tượng `#n` gộp vào mã gốc (một mục).
    - Lô: mỗi dòng của bảng công trình đặc biệt có `moHinh` → `{ k: 'lo:<ma>', b: 'cong-trinh', l: congNang, t: ten, ten, v, s: nguon 'hien-trang' → 'da-lam', `hienTrang 'chua-gpmb'` → 'chua-lam', còn lại 'dang-lam', bim: '/mo-hinh/' + file của mẫu trong thư viện }`.
    - `chiTiet` = `{ [bộ môn | 'cong-trinh']: { [k]: { thongSo, hoSo, kt, xoay, zMat, dn, vatLieu, caoDoDay, dienTich, chuVi, caoDo, nguon } } }` (trường vắng thì không ghi).
  - `nenBim({ srcDir, outDir, bimDm, toiDaTep = 2 * 2**20, toiDaTong = 60 * 2**20 }) → { tep: Map<khoa, tên tệp>, bytes, loi: [{ khoa, loi }] }` — mỗi GLB: `NodeIO` (đăng ký `EXTMeshoptCompression`, `KHRMeshQuantization`) đọc → `weld()` → `meshopt({ encoder: MeshoptEncoder, level: 'medium' })` → ghi; > `toiDaTep` thì `simplify({ simplifier: MeshoptSimplifier, ratio })` với ratio 0,5 → 0,25 → 0,1, vẫn quá → bỏ tệp, ghi `loi`. Tổng > `toiDaTong` → ném `Error('bim: tổng <n> MB vượt 60 MB')`. Giữ tên node (danh sách bộ phận).
  - `dungTaiSan({ dataRoot, duAn, outDir, haTang, bang, canh, proj, ngayDung, log }) → meta.taiSan | null` — không có `haTang` → null, không ghi gì. Ghi `<outDir>/tai-san/danh-muc.json`, `<outDir>/tai-san/chi-tiet-<bộ môn>.json`, `<outDir>/bim/*.glb` (chỉ khi có `data/du-an/<id>/bim/danh-muc.json`). `homNay` = `ngayDung.slice(0, 10)`. `meta.taiSan = { homNay, diem, tuyen, kmTuyen, lo, bim: { tep, bytes, loi } }`.

- [ ] **Step 1: Test hỏng** `tests/tiles-tai-san.test.mjs` (dữ liệu tự dựng trong test; GLB nhỏ bằng `tests/helpers/make-glb.mjs` `makeTinyNodes` + `toGlb`):
  - Đèn, van, hố ga, `co`, `bui`, ống hai đoạn `X#1`, `X#2`, kênh → danh mục có đèn, van, hố ga, kênh, một mục `ifc:X` có `d` = tổng hai đoạn, không có `co`/`bui`; mọi điểm có `v` 3 số, tuyến không có `v`.
  - Kênh có `vanh`, `ten`; `chiTiet['mat-nuoc']['ifc:…'].dienTich` đúng.
  - Bảng công trình `{ ma: 'HT-08', moHinh: 'mh-1', nguon: 'minh-hoa' }` + thư viện `mh-1 → file 'aa…a.glb'` + chỗ đặt `ct-1` (`thuocTinh.lo 'HT-08'`) → mục `lo:HT-08`, `bim '/mo-hinh/aa…a.glb'`, `cd ['ct-1']`, `v` = tâm lô.
  - `bim` của mục = tên tệp của khoá loại trong `bimDm`; khoá loại không có → `null`.
  - Chạy hai lần cùng `homNay` → JSON giống hệt.
  - `nenBim`: GLB ra bắt đầu `glTF`, `extensionsUsed` có `EXT_meshopt_compression`, tên node giữ nguyên; `toiDaTep: 10` (byte) → tệp bị bỏ, `loi` có khoá; `toiDaTong: 10` → ném lỗi có `60 MB`.
  - `tests/tiles-io.test.mjs`: danh sách `inputRels` mới (hai tệp thêm cuối, đúng thứ tự trên).
- [ ] **Step 2: Chạy** `node --test tests/tiles-tai-san.test.mjs tests/tiles-io.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** `tai-san.mjs`; `publish.mjs`: sau hạ tầng ngầm `const taiSan = await dungTaiSan({ …, outDir: tmp, ngayDung })` — `ngayDung` tạo một lần đầu `buildLocked` và dùng lại cho `meta.ngayDung` (thay `new Date()` ở dòng 354); `meta.taiSan` khi khác null; log `tài sản: <diem> điểm, <tuyen> tuyến, <lo> công trình; BIM <tep> tệp, <MB> MB`.
- [ ] **Step 4: Chạy** → PASS; `npm test` → không hỏng mới (776 + mới).
- [ ] **Step 5: Commit** `feat(tiles): danh mục tài sản, chi tiết theo bộ môn, GLB BIM nén meshopt trong bản dựng`.

---

### Task 6: Kho tài sản phía trình duyệt + nội dung thẻ

**Files:**
- Create: `src/xem/tai-san.js`, `tests/xem-tai-san.test.mjs`

**Interfaces:**
- Consumes: định dạng `danh-muc.json` / `chi-tiet-<bộ môn>.json` (Task 5); `TEN_LOAI`, `hangDoiTuong` (`src/xem/che-do-nhin.js`); `fmtSo` (`dashboard/logic.js`); `pointInRing` (`src/geo.js`).
- Produces:
  - `taoKhoTaiSan(danhMuc, { layChiTiet: async boMon => object }) → Kho`:
    - `kho.homNay`, `kho.ds` (mảng `Muc`), `kho.theoKhoa(k) → Muc | null`, `kho.theoChoDat(idChoDat) → Muc | null` (lô có `cd` chứa id).
    - `kho.timGan(x, y, loais: string[], banKinh = 3) → Muc | null` — chỉ mục lưới ô 10 m; gần nhất theo khoảng cách ngang, hoà → `k` nhỏ hơn.
    - `kho.timMatNuoc(x, y) → Muc | null` — mục `b === 'mat-nuoc'` có `vanh` chứa điểm; nhiều mục → diện tích `vanh` nhỏ nhất.
    - `kho.chiTiet(k) → Promise<object | null>` — nạp `chi-tiet-<b>.json` một lần mỗi bộ môn (giữ Promise), lỗi → null (lần sau thử lại).
  - `khoaCua(doiTuongChon) → string | null` — `doiTuongChon.khoa` nếu có; `cls 'ha_tang'` → `'ifc:' + row.ma.split('#')[0]`.
  - `bimCua(muc, base) → { kieu: 'glb', url } | { kieu: 'ong', dn, dai } | { kieu: 'cay' } | { kieu: 'khong', lyDo }` — `muc.bim` bắt đầu `/mo-hinh/` → url nguyên; có `bim` khác → `${base}/bim/${bim}`; tuyến → `ong`; `cay` → `cay`; còn lại → `khong`, `lyDo 'Chưa có mô hình BIM cho loại này'`; `muc` null → `khong`, `lyDo 'Bản dựng chưa có hồ sơ tài sản'`.
  - `kho.nguonTep(b) → string | null` (= `danhMuc.nguon[b]`).
  - `noiDungThe({ muc, chiTiet, row, lonLat: [lon, lat] | null, nguonTep: string | null }) → { tieuDe, phu, nhom: [{ ten, nguon, minhHoa, dong: [[nhãn, giá trị]] }] }`:
    - `muc` null → một nhóm từ `hangDoiTuong(row)` (giữ y như thẻ hiện nay), `nguon` null.
    - `tieuDe` = `<TEN_LOAI[l] ?? l> · <t>` (lô / mặt nước: `ten`); `phu` = mã IFC rút gọn 8 ký tự đầu hoặc mã lô.
    - Nhóm **"Thông số (IFC)"** (`nguon: 'IFC · <tệp>'`): Bộ môn, Loại, Tên loại, Mã IFC (đầy đủ), Lớp IFC, Kích thước (`a × b × c m`, 2 số lẻ), Đường kính `DN …`, Chất liệu (nối `, `), Hãng sản xuất, Năm sản xuất, Chiều dài (tuyến), Diện tích / Chu vi / Cao độ mặt nước (mặt nước), Trạng thái thi công.
    - Nhóm **"Vị trí & cao độ"** (`nguon` như trên): Toạ độ cục bộ `x; y m`, Kinh / vĩ độ (6 số lẻ từ `lonLat`), Cao độ đáy (`chiTiet.caoDoDay` của tuyến, không thì `v[2]` của điểm IFC), Cao độ mặt đất (`chiTiet.zMat`), Chiều sâu (= mặt đất − đáy, chỉ hố ga / cửa xả / tuyến có cả hai). Mục lô (`k` bắt đầu `lo:`): chỉ toạ độ + kinh / vĩ độ, không dòng cao độ.
    - Nhóm **"Lắp đặt & bảo trì"** (`minhHoa: true`, `nguon: 'minh hoạ'`): Ngày lắp (`dd/mm/yyyy` | `Chưa lắp`), Đơn vị lắp đặt, Chu kỳ (mỗi việc `viec · <n> tháng`), Lần bảo trì gần nhất, Hạn kế tiếp, Tình trạng (`Tốt` / `Cần kiểm tra` / `Quá hạn` / `Chưa lắp`), đèn: Công suất, Giờ chạy, Lần thay bóng; rồi `lichSu` mỗi dòng `[dd/mm/yyyy, việc]`.
    - Giá trị thiếu → dòng bị bỏ (không hiện `—`, không `-1`, `-9999`, `NaN`, `undefined`).

- [ ] **Step 1: Test hỏng** `tests/xem-tai-san.test.mjs`: `timGan` trúng đèn cách 2 m, không trúng cách 4 m, chọn cái gần hơn khi hai đèn trong 3 m, bỏ loại không trong `loais`; `timMatNuoc` trong / ngoài vành, chồng → nhỏ hơn; `theoChoDat('ct-1')` ra lô; `chiTiet` gọi `layChiTiet` đúng một lần cho hai khoá cùng bộ môn, lần đầu lỗi → null rồi lần sau gọi lại; `khoaCua({ cls:'ha_tang', row:{ ma:'A#2' } }) === 'ifc:A'`; `bimCua` bốn kiểu + `muc` null; `noiDungThe` van có `Herz Valves UK Ltd`, `2015`, nhóm thứ ba `minhHoa === true`, không chuỗi nào chứa `-1`/`-9999`/`NaN`/`undefined`; `muc` null → nhóm giống `hangDoiTuong(row).dong`.
- [ ] **Step 2: Chạy** `node --test tests/xem-tai-san.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** `src/xem/tai-san.js` (thuần JS, không THREE, không DOM).
- [ ] **Step 4: Chạy lại** → PASS.
- [ ] **Step 5: Commit** `feat(xem): kho tài sản phía trình duyệt — tìm đèn / cây gần điểm bấm, tra mặt nước, nội dung thẻ`.

---

### Task 7: Chọn mọi đối tượng trên cảnh + thẻ tài sản

**Files:**
- Create: `src/xem/chon-tai-san.js` (hàm thuần quyết định chọn), `tests/xem-chon-tai-san.test.mjs`, `src/xem/dashboard/components/TheTaiSan.jsx`
- Modify: `src/xem/main.js` (nạp danh mục, `pick`, lệnh mới, dấu chọn), `src/xem/dashboard/cau-noi.js` (trạng thái + lệnh mới), `src/xem/dashboard/App.jsx:5,101` (thay `DoiTuongInfo` bằng `TheTaiSan`), `src/xem/dashboard/dashboard.css` (kiểu `.db-ts*`, tái dùng chỗ của `.db-dt`), `tests/dashboard-cau-noi.test.mjs`
- Delete: `src/xem/dashboard/components/DoiTuongInfo.jsx` (không còn ai dùng)

**Interfaces:**
- Consumes: Task 6 (`taoKhoTaiSan`, `khoaCua`, `bimCua`, `noiDungThe`), `featureOf`, `hiliteMesh`, `chonHaTang` hiện có trong `main.js`.
- Produces:
  - `VAT_LIEU_CAY_DEN = { den: ['den'], cay: ['cay'] }` (tên vật liệu do bộ dựng đặt: `lampMaterial` 'den', tán / thân cây 'cay' — `src/scene/materials.js:318`, `src/scene/builders.js:1110-1112`; adopt.js giữ tên); `VAT_LIEU_NUOC = 'nuoc'`.
  - `viecChon({ f1, h1: { vatLieu, diem: [x, y] } | null, kho }) → { kieu: 'ha-tang' } | { kieu: 'tai-san', muc } | { kieu: 'bo-qua' } | { kieu: 'tiep' }`, xét theo thứ tự:
    `f1.cls === 'ha_tang'` → `ha-tang`; `f1.cls === 'cong_trinh'` → `kho.theoChoDat(row.ma_cho_dat)` có → `tai-san`, không → `tiep`; `vatLieu ∈ VAT_LIEU_CAY_DEN` → `kho.timGan(x, y, loais, 3)` có → `tai-san`, không → `bo-qua` (Review Focus 3); `vatLieu === 'nuoc'` và `kho.timMatNuoc` có → `tai-san`; còn lại → `tiep` (luồng nhà / lô như cũ). `kho` null → luôn `tiep` trừ `ha_tang` (bản dựng cũ giữ hành vi cũ).
  - `cauNoi` trạng thái mới: `taiSan: null | { homNay, soMuc }` (null = bản dựng không có danh mục), `bimMo: null | { k }`. `doiTuongChon` thêm trường `khoa` (string) — `{ cls: 'ha_tang' | 'tai-san', row?, lop, khoa }`; `cls 'tai-san'` luôn `lop 'tat-ca'`.
  - Lệnh mới (đăng ký trong `main.js`): `chiTietTaiSan(k) → Promise<{ muc, chiTiet, lonLat, nguonTep, bim } | null>` (`lonLat` qua `makeEllipsoidProjection(meta.goc.lat, meta.goc.lon).toLL(v[0], v[1])`, `bim = bimCua(muc, base)`; kho null hoặc không có khoá → null), `danhMucTaiSan() → Muc[] | null`, `bayToiTaiSan(k) → Promise<boolean>` (điểm: `stage.flyTo({ x: v[0], y: v[1], dist: 60, pitch: 55 })` rồi chọn; lô: `bayToiLo` rồi chọn theo khoá; tuyến: không bay, chỉ chọn), `chonTaiSan(k)`, `moBim(k)`, `dongBim()`. Mặc định của `goi(...)`: `Promise.resolve(null)` / `null` / `Promise.resolve(false)`.
  - `window.xem.taiSan` = kho (cho e2e).
  - `TheTaiSan({ cauNoi, doiTuongChon, kieu: 'noi' | 'panel', style })` — `kieu 'noi'`: chỗ `.db-dt` hiện nay (phải 452, trên 156, rộng 360, cao tối đa 760, cuộn); `'panel'`: dùng ở màn 11. Hiện khi `doiTuongChon?.khoa`; gọi `chiTietTaiSan` (hiện "Đang tải…" tới khi về); kết quả null (bản dựng cũ) → `noiDungThe({ muc: null, row: doiTuongChon.row })` và `bim = bimCua(null)`; vẽ `noiDungThe`; mỗi nhóm có chip nguồn (`IFC · 09_ChieuSang.ifc` xám, `minh hoạ` cam như `.db-li__mh`); nút **"Xem mô hình BIM"** (`.db-ts__bim`) gọi `moBim(k)`, `disabled` + `title = lyDo` khi `bimCua(...).kieu === 'khong'`; ✕ gọi `chonDoiTuong(null)`.

- [ ] **Step 1: Test hỏng**: `tests/xem-chon-tai-san.test.mjs` — bảng các trường hợp của `viecChon` ở trên (kho giả có một đèn tại (0, 0), một kênh vành vuông 10 m, một lô `cd: ['ct-1']`), gồm: trúng mesh `Cây` cách cây 5 m → `bo-qua`; `kho` null + mesh `Cột đèn` → `tiep`. `tests/dashboard-cau-noi.test.mjs` — mặc định `taiSan: null`, `bimMo: null`; sáu lệnh mới có mặc định không ném.
- [ ] **Step 2: Chạy** `node --test tests/xem-chon-tai-san.test.mjs tests/dashboard-cau-noi.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt**:
  - `main.js` `load()`: sau `napNhan()` gọi `napTaiSan()` — `getJson(${base}/tai-san/danh-muc.json)`, lỗi bất kỳ → im lặng (`taiSan` giữ null; Review Focus 1); có → `taoKhoTaiSan(dm, { layChiTiet: b => getJson(${base}/tai-san/chi-tiet-${encodeURIComponent(b)}.json) })`, `cauNoi.set({ taiSan: { homNay, soMuc } })`.
  - `pick()`: trong nhánh không phải Mặt cắt, thay dòng 544 bằng gọi `viecChon` với `h1` → `{ vatLieu: h1.object.material?.name, diem: [h1.point.x, -h1.point.z] }` (e2e Task 10 xác nhận tên vật liệu 'den' / 'cay' / 'nuoc' còn trên mesh tile thật; sai → sửa `VAT_LIEU_CAY_DEN` theo tên thật, không đoán); `ha-tang` → `chonHaTang` như cũ nhưng thêm `khoa: khoaCua(...)`; `tai-san` → `chonTaiSanMuc(muc, h1)`; `bo-qua` → `boChon()`; `tiep` → luồng cũ. Mặt cắt giữ nguyên (chỉ thêm `khoa` cho `ha_tang`).
  - `chonTaiSanMuc(muc, hit?)`: công trình (`hit` có feature `cong_trinh`) → `hiliteMesh(hit.object, f.id, { matran: hit.object.matrixWorld, nang: 0, vatLieu: hiNgamMat })`; mặt nước → lớp phủ từ `vanh` (THREE.Shape → ShapeGeometry ở y = `caoDo − caoDoGoc` + 0,05); đèn / cây → vòng tròn (RingGeometry r 1,6–2,2 m, nằm ngang, `HILITE`, `depthTest: false`) tại `v`. Mọi dấu chọn đi qua `clearHilite()` hiện có. `cauNoi.set({ doiTuongChon: { cls: 'tai-san', lop: 'tat-ca', khoa: muc.k }, loChon: null })`.
  - `App.jsx`: `<TheTaiSan cauNoi={cauNoi} doiTuongChon={tt.doiTuongChon} kieu="noi" />` khi `tt.phanHe !== 'tai-san'`.
- [ ] **Step 4: Chạy lại** → PASS; `npm test`; `npm run build` không lỗi.
- [ ] **Step 5: Commit** `feat(xem): chọn cột đèn, cây, kênh / hồ, công trình lớn; thẻ tài sản (IFC + minh hoạ) thay thẻ đối tượng`.

---

### Task 8: Khung BIM 360°

**Files:**
- Create: `src/xem/bim/bim-logic.js` (thuần), `tests/xem-bim-logic.test.mjs`, `src/xem/bim/khung-bim.js` (THREE + DOM canvas), `src/xem/dashboard/components/KhungBim.jsx`
- Modify: `src/scene/stage.js` (thêm `tamDung(bat)` + getter `dangTamDung`), `src/xem/main.js` (lệnh `moBim` / `dongBim`, Esc, `xem.soKhung`, `xem.bim`), `src/xem/dashboard/App.jsx` (gắn `KhungBim` khi `tt.bimMo`), `src/xem/dashboard/dashboard.css` (`.db-bim*`)

**Interfaces:**
- Consumes: `bimCua`, `noiDungThe`, `chiTietTaiSan` (Task 6–7); `buildTrees` (`src/scene/builders.js`) cho kiểu `cay`; `MeshoptDecoder` như `main.js:11`.
- Produces:
  - `heSoCoGian(ktGlb: [x, y, z] glTF (y lên), ktIfc: [x, y, z] IFC (z lên)) → [sx, sy, sz]` — `sx = ktIfc[0] / ktGlb[0]`, `sy = ktIfc[2] / ktGlb[1]`, `sz = ktIfc[1] / ktGlb[2]`; trục nào thiếu / ≤ 1e-6 → dùng trung bình hai hệ số còn lại (không có → 1); kẹp [0,2, 5] (spec §6b.5).
  - `ktHienThi(ktIfc) → 'a × b × c m'` (2 số lẻ, dấu phẩy vi-VN) — chính là chuỗi của thước và của thẻ (hai số luôn khớp).
  - `cacBoPhan(root) → [{ ten, uuid }]` — con trực tiếp của node gốc GLB có mesh, giữ thứ tự, bỏ tên trùng bằng hậu tố ` (2)`.
  - `taoKhungBim({ host: HTMLElement }) → { mo({ nguon: bimCua(...), kt?: chiTiet.kt, dn?, dai? }) → Promise<{ boPhan }>` (`kt` vắng — công trình lớn trên lô — → không co giãn, thước theo hộp bao GLB), chonBoPhan(uuid | null), datKhungDay(bat), datCat(ti: 0…1 | null), datTuXoay(bat), datLaiGoc(), huy() }` — renderer riêng (antialias, `localClippingEnabled`), `OrbitControls` (giảm chấn, tự xoay 1,2 vòng/phút mặc định bật), nền `#2a2e33`, `RoomEnvironment` + một đèn hướng có bóng, `GridHelper` theo cỡ vật, thước = `Box3Helper` + ba nhãn DOM (`ktHienThi`), cắt lớp = một `THREE.Plane` ngang (ti 0 = đáy, 1 = đỉnh), khung dây bật `wireframe` trên mọi vật liệu, chọn bộ phận = các phần khác `opacity 0,25` + phần chọn `emissive` cam `#ff7a45` 0,35. Bộ đệm `Map<url, Promise<gltf>>` sống suốt phiên (mở lại < 1 s). Kiểu `ong`: `CylinderGeometry(dn/2000, …, min(dai, 6))` nằm ngang, nhãn chiều dài thật; kiểu `cay`: một bản `buildTrees`. Vòng vẽ riêng chỉ chạy khi khung mở.
  - `Stage.tamDung(bat)`: `true` → `renderer.setAnimationLoop(null)`; `false` → đặt lại vòng và `_last = performance.now()` (không nhảy dt). `stage.dangTamDung` (bool).
  - `KhungBim({ cauNoi, k })` — overlay `.db-bim` phủ toàn khung Dashboard (nền `rgba(10,12,14,0.72)` + blur), trái: vùng vẽ (`data-tep` = url / `ong` / `cay`, `data-san-sang="1"` khi vật đã hiện), thanh nút: **Đặt lại góc nhìn**, **Khung dây**, **Cắt lớp** (thanh trượt), **Tự xoay**, **✕**; dưới trái: danh sách bộ phận (bấm → `chonBoPhan`, bấm lại → bỏ); phải (480 px): tiêu đề + mọi nhóm của `noiDungThe` mở rộng — thêm nhóm **"Mọi thuộc tính IFC"** liệt kê từng Pset trong `chiTiet.thongSo.pset` (nguồn IFC). `taoKhungBim` nạp bằng `import()` động (chunk riêng, không vào gói đầu).
  - `main.js`: `moBim(k)` → `cauNoi.set({ bimMo: { k } })`, `stage.tamDung(true)`; `dongBim()` → `bimMo: null`, `stage.tamDung(false)`. Esc: `bimMo` → `dongBim()` (đối tượng vẫn chọn); không → `boChon()` (Review Focus 4). `xem.soKhung` tăng trong `onFrame`; `xem.bim = { sanSang: () => !!document.querySelector('.db-bim [data-san-sang="1"]') }`. Chọn đối tượng khác / bỏ chọn khi khung đang mở → đóng khung.

- [ ] **Step 1: Test hỏng** `tests/xem-bim-logic.test.mjs`: `heSoCoGian([1, 12, 2], [4, 0.5, 13.5])` → `[4, 1.125, 0.25]`; trục 0 → trung bình hai trục còn lại; kẹp 0,2 và 5; `ktHienThi([3.9176, 0.5388, 13.5312]) === '3,92 × 0,54 × 13,53 m'`; `cacBoPhan` trên cây Object3D giả (hai con trùng tên) → tên thứ hai có ` (2)`, bỏ node không mesh.
- [ ] **Step 2: Chạy** `node --test tests/xem-bim-logic.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** như Interfaces.
- [ ] **Step 4: Chạy lại** → PASS; `npm test`; `npm run build` — kiểm chunk `khung-bim` tách khỏi gói đầu (gói đầu không lớn thêm quá 15 KB so với trước, đo `dist/assets/main-*.js`).
- [ ] **Step 5: Commit** `feat(xem): khung BIM 360° — xoay, khung dây, cắt lớp, thước khớp kích thước IFC, bộ phận; tạm dừng cảnh khi mở`.

---

### Task 9: Màn 11 "Tài sản & Bảo trì"

**Files:**
- Create: `src/xem/dashboard/tai-san.js` (thuần), `tests/dashboard-tai-san.test.mjs`, `src/xem/dashboard/man/TaiSan.jsx`, `src/xem/dashboard/components/CayTaiSan.jsx`, `src/xem/dashboard/components/DsBaoTri.jsx`
- Modify: `src/xem/dashboard/logic.js:27` (`tai-san` `coMan: true`), `src/xem/dashboard/App.jsx:8-11` (`'tai-san': lazy(() => import('./man/TaiSan.jsx'))`), `tests/dashboard-logic.test.mjs:14-16` (3 mục `coMan`), `src/xem/dashboard/dashboard.css` (`.db-ts-*`)

**Interfaces:**
- Consumes: `danhMucTaiSan()`, `bayToiTaiSan(k)`, `TheTaiSan` (`kieu 'panel'`), `TEN_LOAI`, `BO_MON` (che-do-nhin.js); nhãn bộ môn thêm `'chieu-sang': 'Chiếu sáng'`, `'cay-xanh': 'Cây xanh'`, `'mat-nuoc': 'Kênh, hồ'`, `'cong-trinh': 'Công trình hạ tầng'`.
- Produces:
  - `KHONG_KPI = new Set(['cay'])`.
  - `thongKeTaiSan(ds, homNay) → { tong, daLap, tyLeLap, sapHan30, quaHan, cay, catTiaThangNay, kmTuyen }` — `tong` = mục có `v` và `l ∉ KHONG_KPI`; `daLap` = trong đó `s === 'da-lam'`; `tyLeLap = daLap / tong` (0 khi tong 0); `sapHan30` = `h` ∈ [homNay, homNay + 30 ngày]; `quaHan` = `tt === 'qua-han'`; `cay` = số mục `l === 'cay'`; `catTiaThangNay` = cây có `h` cùng tháng-năm với homNay; `kmTuyen` = Σ `d` / 1000 (1 số lẻ).
  - `cayDanhMuc(ds, loc) → [{ b, nhan, so, loai: [{ l, t, kl, nhan, so, ma: [k] }] }]` — số đếm thật; `loc = { boMon: Set|null, trangThai: 'tat-ca'|'da-lam'|'dang-lam'|'chua-lam' }`; thứ tự bộ môn cố định (7 bộ môn của `BO_MON` + chieu-sang, cay-xanh, mat-nuoc, cong-trinh), loại giảm dần theo `so`.
  - `dsSapHan(ds, homNay, n = 50)` — mục không thuộc `KHONG_KPI`, `tt ∈ {qua-han}` hoặc `h ≤ homNay + 30`, sắp: quá hạn trước, rồi `h` tăng dần, rồi `k`.
  - `dsMoiLap(ds, n = 50)` — mục có `n`, sắp `n` giảm dần, rồi `k`.
  - `TaiSan({ cauNoi })` theo mẫu `sample_html/11-TaiSan.html`: `KpiBar` (trái 16, trên 64, 2052 × 80; tiêu đề "Tài sản & Bảo trì", phụ "GIS → BIM → thiết bị · tính đến dd/mm/yyyy"; ô: Tổng tài sản, % đã lắp (thanh), Sắp đến hạn 30 ngày, Quá hạn (`mucDo 'khan'` khi > 0), Cây xanh (phụ: "<n> lượt cắt tỉa tháng này"), Tuyến ống / cáp (km); ô số minh hoạ có phụ "minh hoạ"); `CayTaiSan` (trái 16, trên 156, rộng 352, đáy 16; lọc bộ môn dạng chip + Seg trạng thái; mở / đóng nhánh; bấm đối tượng lá → `bayToiTaiSan`; nhánh loại > 200 đối tượng chỉ hiện 200 đầu + dòng "và <n> nữa — dùng danh sách bảo trì"); `TheTaiSan kieu="panel"` (phải 16, trên 64, 420 × 1000; chưa chọn → "Bấm một đối tượng trên bản đồ hoặc trong cây tài sản"); `DsBaoTri` (trái 384, đáy 16, 1676 × 178; hai tab "Sắp đến hạn bảo trì" / "Mới lắp"; cột: Tài sản, Bộ môn, Hạn / Ngày lắp, Tình trạng; dòng bấm → `bayToiTaiSan`). `taiSan === null` → `KpiBar` không ô số, mọi panel hiện "Bản dựng chưa có danh mục tài sản — dựng lại tile".

- [ ] **Step 1: Test hỏng** `tests/dashboard-tai-san.test.mjs` (danh sách 12 mục giả, homNay `2026-12-15`): `thongKeTaiSan` đúng từng số (cây không vào `tong`, tuyến không vào `tong`, `chua-lam` vào `tong` nhưng không vào `daLap`); `sapHan30` gồm ngày `2027-01-14`, không gồm `2027-01-15`; `cayDanhMuc` lọc `trangThai 'da-lam'` giảm số đúng, tổng `so` các loại = `so` bộ môn; `dsSapHan` quá hạn đứng đầu, không có cây; `dsMoiLap` giảm dần. `tests/dashboard-logic.test.mjs`: `coMan` = `[true, true, …false, true]`.
- [ ] **Step 2: Chạy** `node --test tests/dashboard-tai-san.test.mjs tests/dashboard-logic.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** (hàm thuần trong `tai-san.js`; màn tính `useMemo` một lần mỗi `danhMucTaiSan()`; danh sách ảo hoá không cần — giới hạn 200 / 50 dòng).
- [ ] **Step 4: Chạy lại** → PASS; `npm test`; `npm run build`.
- [ ] **Step 5: Commit** `feat(dashboard): màn 11 Tài sản & Bảo trì — cây danh mục đếm thật từ IFC, KPI, sắp đến hạn / mới lắp, bấm bay tới`.

---

### Task 10: Dựng bản tile, e2e, đo, ảnh duyệt, tài liệu

**Files:**
- Create: `scripts/tai-san/chup-bim.mjs` (chụp khung BIM 6 loại)
- Modify: `tests/e2e/dashboard.mjs` (phần **P. Tài sản & BIM**; phần **I** nhận `.db-ts` thay `.db-dt`), `scripts/do-hieu-nang/fps3.mjs` (đo thêm "khung BIM mở"), `Readme.Md` (mục mới "Hồ sơ tài sản và trình xem BIM": cách chạy Task 1–3, cấu trúc `tai-san/`, `bim/`, `chu-ky-bao-tri.json`, bảng số đo), spec tổng thể `2026-12-11-…-design.md` §9 (một dòng: phần hồ sơ tài sản xong, số bản tile)

**Interfaces:**
- Consumes: Task 1–9.
- Produces: bản tile `v<N>` hiện hành có `tai-san/`, `bim/`; `tests/out/bim-<loại>.png` (6 ảnh); dòng số đo trong `Readme.Md`.

- [ ] **Step 1: Dựng** `node server/tiles/worker.mjs --du-an songkhoai --giu 30` → thành công; log `tài sản: …`; `meta.taiSan.bim.loi` rỗng (không rỗng → báo người dùng danh sách); `du -sh` của `v<N>/bim` ≤ 60 MB, `bim` + `tai-san` ≤ 60 MB; tệp GLB lớn nhất ≤ 2 MB; `tai-san/danh-muc.json` (ghi kích thước vào Readme).
- [ ] **Step 2: e2e phần P** (`tests/e2e/dashboard.mjs`, viewport `VIEW_NGAM`):
  1. `xem.taiSan.ds.length > 5000`; `cauNoi.get().taiSan.homNay` = `meta.ngayDung.slice(0, 10)`.
  2. Với mỗi loại **den, van, ho-ga, rmu, tba, tru-cuu-hoa, cay, kenh**: lấy mục đầu `da-lam` của loại (đèn / cây lấy mục không bị lọc khỏi lớp `cay-den`: thử tối đa 5 mục), `bayToiTaiSan(k)` → `.db-ts` hiện; chữ thẻ có `Thông số (IFC)` và `minh hoạ`; không chứa `-1`, `-9999`, `NaN`, `undefined` (bỏ dòng Mã IFC như phần I). Riêng đèn và cây: chọn bằng **bấm điểm màn hình** (`xem.pick` tại hình chiếu của `v` + 1 m chiều cao) → `doiTuongChon.khoa === k`; kênh: `xem.pick` tại một điểm trong `vanh` → khoá kênh.
  3. Bấm `.db-ts__bim` → chờ `xem.bim.sanSang()` (≤ 10 s); `data-tep` khớp `/bim/` (riêng TBA 110 kV `lo:HT-08` khớp `/mo-hinh/`); `stage.dangTamDung === true` và `xem.soKhung` không tăng sau 30 `requestAnimationFrame`; Esc → khung đóng, `doiTuongChon` còn nguyên, `xem.soKhung` tăng lại; Esc lần hai → `doiTuongChon === null` (Review Focus 4). Mở lại cùng loại: thời gian tới `sanSang` < 1 000 ms (bộ đệm).
  4. Bấm lên một cây ước tính: duyệt `InstancedMesh` vật liệu `cay` của các ô `tat-ca` đã nạp quanh camera, lấy instance đầu có `xem.taiSan.timGan(x, y, ['cay'], 3) === null` (x, y từ ma trận instance qua ma trận thế giới của mesh: x = Đông, y = −z cảnh), chiếu điểm giữa tán ra màn hình rồi `xem.pick` → không có `.db-ts`, `doiTuongChon === null` (Review Focus 3).
  5. Màn 11: `cauNoi.set({ phanHe: 'tai-san' })` → KPI "Tổng tài sản" = `thongKeTaiSan(...).tong`; cây danh mục có nhánh "Chiếu sáng" với số = số mục `b === 'chieu-sang'`; bấm dòng đầu "Sắp đến hạn bảo trì" → `doiTuongChon.khoa` = khoá dòng đó và camera đã dời (khoảng cách target trước / sau > 10 m).
  6. Bản cũ (Review Focus 1): mở trang với máy chủ trỏ `hien-hanh.json` tạm thời về `v47` (dùng thư mục dữ liệu tạm như phần F, không sửa `data/`) → bấm một thiết bị (`xem.pick` như phần I) → `.db-ts` hiện nhóm thẻ cũ, `.db-ts__bim` `disabled`; màn 11 hiện "Bản dựng chưa có danh mục tài sản"; không `console.error`.
  Chạy `npm run test:e2e` → mọi phần qua (A–P).
- [ ] **Step 3: Đo** `node scripts/do-hieu-nang/fps3.mjs` (2520×1080): khung hình/giây 3D trước / sau (thẻ mở) — tụt ≤ 5 %; khi khung BIM mở, cảnh 0 khung/giây và khung BIM ≥ 30 khung/giây (máy dev; ghi số). Không đạt → báo BLOCKED kèm số, không tự hạ yêu cầu.
- [ ] **Step 4: Ảnh duyệt** `node scripts/tai-san/chup-bim.mjs` → `tests/out/bim-{cot-den,van,ho-ga,rmu,tru-cuu-hoa,tba}.png` (khung BIM 2520×1080, đã chờ `sanSang`, tắt tự xoay, góc 3/4); ghép `tests/out/bim.html` một trang sáu ảnh; gửi người dùng để chủ dự án duyệt (spec §8).
- [ ] **Step 5: Tài liệu** Readme + dòng spec §9; `npm test` cuối.
- [ ] **Step 6: Commit** `docs+test(tai-san): bản tile v<N> có hồ sơ tài sản và BIM; e2e P; số đo; ảnh khung BIM 6 loại`.
