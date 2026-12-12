# Giao thông theo thiết kế, dải giữa theo ảnh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mặt đường và hè dựng đủ theo `02_GiaoThong.ifc` (kể cả đoạn chưa xây), khoét hào nước giữa trục chính theo ảnh; cây, bụi, đèn IFC
mọi trạng thái trừ chỗ trong nước / trên mặt đường; bỏ xe chạy; Ngầm mặc định bật Quy hoạch.

**Architecture:** Python đọc slab IFC → `ifc/giao-thong-thiet-ke.json` (mảnh 20 m, đỉnh có z, `loai` duong|he). Bộ dựng tile (Node)
khoét các mảnh theo hào + dải cỏ giữa của `buildRoadNet` (`M.daiGiua`), thay mesh 'Đường' và vỉa hè tự sinh; cùng đa giác mặt đường đó và
mặt nước của mô hình dùng để lọc cây / bụi / đèn. Trang xem bỏ `Traffic` và `mang-duong.json`.

**Tech Stack:** Python 3.12 (`.venv-ifc`: ifcopenshell, shapely, pyproj, pytest), Node ≥ 22 (`node --test`), three 0.186.1,
polygon-clipping (`safeOp` trong `src/saban/flat.js`), Playwright (e2e, chụp ảnh).

**Spec:** `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` — mục **7.9** (binding), 7.8, 10.

## Global Constraints

- `E:/Work/tinymap` chỉ đọc. `data/` không vào git; chỉ thêm file / bản tile mới; dựng tile luôn kèm `--giu 30`; không xoá bản cũ.
- Python chạy bằng `.venv-ifc/Scripts/python -I -X utf8 …` (Windows); test Python: `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests -q`.
- Test Node: `npm test` (hiện 645 qua, 1 bỏ qua; `tests/store.test.mjs` "thiếu du-an.json → CORRUPT" chập chờn sẵn — chạy lại thì qua).
- Toạ độ cục bộ: x Đông, y Bắc (mét, `make_local` / `makeProjection`, R = 6378137; từ Task 3b: hệ ellipsoid WGS84 như `src/saban/proj.js`, `ifc_geo.xy_ll`). Cảnh: x = Đông, y = z − caoDoGoc (2.1), z cảnh = −Bắc.
- Không vẽ đường / hè từ nguồn khác IFC khi có `giao-thong-thiet-ke.json` (spec 7.9 điểm 3). Không làm vạch kẻ, đèn tín hiệu mới, sửa nút giao.
- Màu: mặt đường `#7d7f82`, hè `#cfccc4`. Bán kính bù cây ước tính quanh cây / bụi IFC: **25 m** (spec 7.9 điểm 8).
- Tên vật liệu mesh mặt đường giữ `'duong-ht'` (khoá `src/xem/adopt.js` đang gắn vật liệu theo tên này — không đổi).
- Commit theo đường dẫn rõ ràng (không `git add -A`), message kết thúc bằng dòng `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- Không push, không merge.

## Review Focus

1. **Ngã giao trên trục chính:** hào bị trừ mặt ngã giao (`minusJ`) và `vungBoNuoc` → khoét chỉ theo `M.daiGiua.nuoc` (đã trừ), nên mặt
   đường phải liền qua ngã giao, không có lỗ. Test ở Task 2 (khoét có vùng chừa).
2. **`safeOp('difference')` hỏng trả nguyên mảnh** → mặt đường nổi trên hào mà không ai biết. Phải đếm vào `stats.khoetLoi` và ghi log /
   meta. Test ở Task 2.
3. **Cây trên hè sát mép đường** (hè không phải mặt đường) phải giữ; cây trên mặt đường bỏ. Test ở Task 3.
4. **Thiếu `giao-thong-thiet-ke.json`** (dự án khác): bộ dựng chạy như trước (mesh 'Đường' của roadnet, vỉa hè roadnet giữ), cây chỉ lọc
   theo nước. Test ở Task 2 và Task 3.
5. **Trang xem với `cauNoi.quyHoach` mặc định true:** chế độ 3D cũng nạp `qh-thiet-bi` (lopCanTai) — phải đo khung hình/giây 3D ở Task 5,
   không chỉ Ngầm.

---

### Task 1: Python — mảnh mặt đường / hè thiết kế từ IFC

**Files:**
- Create: `scripts/ifc/giao_thong_thiet_ke.py`
- Test: `scripts/ifc/tests/test_giao_thong_thiet_ke.py`
- Modify: `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` (đã có mục 7.9 trong cây làm việc — commit cùng task này nếu chưa commit)

**Interfaces:**
- Consumes: `ifc_geo.load(ifc_path, local) → (slab_footprints, ZSampler)` (slab: `{loai: 'duong'|'he', poly}`), `ifc_geo.make_local`,
  `giao_thong_hien_trang.tims_from_nen(nen, to_xy)`.
- Produces: file `data/du-an/<id>/ifc/giao-thong-thiet-ke.json` = GeoJSON FeatureCollection, mỗi feature Polygon lon/lat, đỉnh
  `[lon, lat, z]` (z m IFC; đỉnh thiếu z lấy trung vị mảnh; mảnh không có z → 2D), `properties: { loai: 'duong'|'he', cao_do, dien_tich_m2 }`,
  thêm khoá gốc `ghi_chu`. Thứ tự: mọi mảnh `duong` rồi `he`, trong mỗi loại theo (tâm x, tâm y) làm tròn 0,1 m.

- [ ] **Step 1: Viết test hỏng** — `test_giao_thong_thiet_ke.py` (unittest, import như `test_giao_thong_hien_trang.py`):
  - `test_cat_luoi`: `build([{'loai':'duong','poly':box(0,0,50,10)}])` → mọi mảnh `loai=='duong'`, mỗi mảnh nằm trọn trong một ô 20 m
    (`bounds` trong `[k*20,(k+1)*20]`), tổng diện tích = 500 ± 0,5.
  - `test_he_tru_duong`: slab duong `box(0,0,40,10)` + he `box(0,8,40,14)` → hợp các mảnh `he` có diện tích 240 ± 1 (phần chồng thuộc đường),
    giao với hợp `duong` < 0,01.
  - `test_thu_tu_on_dinh`: gọi `build` hai lần với slab đảo thứ tự → cùng danh sách (loai, tâm làm tròn); mọi `duong` đứng trước mọi `he`.
  - `test_bo_vun`: slab duong `box(0,0,20.3,10)` → mảnh vụn x 20–20,3 (3 m² ≥ 0,5) giữ; slab `box(0,0,20.03,10)` → vụn 0,3 m² bỏ;
    mọi mảnh `area >= 0.5`.
  - `test_to_geojson_z`: một mảnh `box(0,0,10,10)`, `zs` trả `[2.0, None, 2.2, …]` → đỉnh thiếu z lấy trung vị; `zs=None` → toạ độ 2 số;
    properties có đủ `loai, cao_do, dien_tich_m2`.
  - `test_tim_ngoai_mat`: tim `LineString([(0,0),(100,0)])`, mặt `box(-5,-5,60,5)`, ranh `box(-10,-10,200,10)` → `tim_ngoai_mat(...)` ≈ 40 m
    (± 4, sai số buffer 3 m); ranh `box(70,-10,200,10)` → vẫn ≈ 40; ranh `box(-10,-10,50,10)` → 0.
- [ ] **Step 2: Chạy** `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests/test_giao_thong_thiet_ke.py -q` → FAIL (module chưa có).
- [ ] **Step 3: Viết `giao_thong_thiet_ke.py`:**
  - `CELL = 20.0`; `build(slabs, cell=CELL) -> list[{'loai', 'geom'}]`: hợp slab duong; hè = hợp slab he − hợp duong; mỗi loại
    `simplify(0.2)` rồi cắt lưới `cell` (như vòng lưới cuối `giao_thong_hien_trang.build`), bỏ mảnh không phải Polygon hoặc `area < 0.5`; sắp
    xếp như Interfaces.
  - `to_geojson(pieces, to_ll, zs=None)`: cùng quy tắc z như `giao_thong_hien_trang.to_geojson`, properties như Interfaces.
  - `tim_ngoai_mat(tims, mat, ranh, tol=3.0) -> float`: tổng chiều dài phần tim (`tims[i]['line']`) không nằm trong `mat.buffer(tol)` và
    có tâm phần đó nằm trong `ranh.buffer(30)` (m).
  - `main(argv)`: `--du-an` (bắt buộc), `--data` (mặc định `data`), `--ifc` (mặc định `02_GiaoThong.ifc`); đọc `du-an.json`, `nen.json`;
    `to_xy`/`to_ll` như `giao_thong_hien_trang.main`; `ranh` = `nen.ranh` đổi sang mét cục bộ; ghi file nguyên tử (`.tmp` + `os.replace`),
    `ghi_chu` = `'Sinh bởi scripts/ifc/giao_thong_thiet_ke.py; đỉnh [lon, lat, z IFC (m)]; không sửa tay'`; in số mảnh mỗi loại, diện
    tích (ha) mỗi loại và `tim quy hoạch trong ranh không có mặt IFC: <n> m`.
  - Docstring đầu file nêu đầu vào, đầu ra, lệnh chạy, và spec 7.9.
- [ ] **Step 4: Chạy test** → PASS; chạy cả `scripts/ifc/tests -q` → mọi test qua.
- [ ] **Step 5: Sinh dữ liệu thật:** `.venv-ifc/Scripts/python -I -X utf8 scripts/ifc/giao_thong_thiet_ke.py --du-an songkhoai`.
  Kỳ vọng: diện tích duong ≈ 94 ha, he ≈ 22,7 ha (± 1), `tim quy hoạch trong ranh không có mặt IFC` < 50 m. Ghi số in ra vào báo cáo.
- [ ] **Step 6: Commit** `scripts/ifc/giao_thong_thiet_ke.py`, `scripts/ifc/tests/test_giao_thong_thiet_ke.py` (+ spec nếu chưa commit):
  `feat(ifc): mảnh mặt đường + hè thiết kế từ 02_GiaoThong.ifc (giao-thong-thiet-ke.json)`.

---

### Task 2: Bộ dựng — mặt đường thiết kế thay đường tự sinh, khoét dải giữa

**Files:**
- Modify: `server/tiles/layer-giao-thong.mjs` (viết lại), `server/tiles/layer-sources.mjs:24-36,319-366`, `server/tiles/io.mjs:17`,
  `src/saban/engine-model.js:259-282`, `server/tiles/publish.mjs:249-252` (log), `server/tiles/publish.mjs:340-361` (meta)
- Test: `tests/tiles-giao-thong.test.mjs` (viết lại), `tests/tiles-layers.test.mjs:537-579`, `tests/tiles-io.test.mjs:15-20`,
  `tests/engine-model.test.mjs`

**Interfaces:**
- Consumes: file Task 1; `safeOp` (`src/saban/flat.js`), `triangulateMp` (`src/saban/duong-noi-bo-mesh.js`), `clipToRing`, `pointInPolygon`.
- Produces:
  - `docGiaoThong(dataRoot, duAn) → fc | null` — đọc `ifc/giao-thong-thiet-ke.json` (lỗi nêu tên tệp này).
  - `manhThietKe(fc, proj, caoDoGoc, { khoet = [] } = {}) → { manh: [{ loai, polys: number[][][][] (MultiPolygon mét cục bộ), y }], stats: { khoetLoi, dienTichKhoet } }`
    — `khoet`: `number[][][][]` (danh sách đa giác `[vành ngoài, lỗ…]`, mét cục bộ); `y = zTrungBình − caoDoGoc + LO_Y_ROAD (+0.002 nếu he)`.
  - `giaoThongMesh(manh, ring) → THREE.Mesh | null` — tên mesh `'Đường thiết kế'`, vật liệu tên `'duong-ht'`, màu theo `loai`.
  - `duongTai(manh) → (x, y) => boolean` — true khi điểm nằm trong một mảnh `loai === 'duong'` (sau khoét); lưới chỉ mục, không quét hết.
  - `buildEngineModel` trả thêm `daiGiua: { nuoc: rings[], co: rings[] }` (= `net.waters` sau `vungBoNuoc`, `net.greens` của roadnet); mỗi
    mục `net.paved` đưa vào `osm.greens` mang thêm `nguon: 'roadnet'`.
  - `engineSources(..., { giaoThong })` khi có: trả thêm `duongTai` (predicate) và `stats.khoetLoi`; khi không: `duongTai: null`.
  - `meta.giaoThong = { nguon: 'ifc-thiet-ke', manh, dienTich: { duong, he } (m²), khoetLoi }` khi có file.

- [ ] **Step 1: Viết test hỏng** (`tests/tiles-giao-thong.test.mjs`, giữ khung tmpDir/proj/ring của file cũ; feature mới có `properties.loai`):
  - `docGiaoThong`: không file → null; JSON hỏng / thiếu features → lỗi khớp `/giao-thong-thiet-ke\.json/`.
  - `cao độ`: mảnh duong z 4.1, caoDoGoc 2.1 → mọi y = 2.0 + LO_Y_ROAD (± 1e-4); he cùng z → y cao hơn duong đúng 0,002; caoDoGoc thiếu → không NaN.
  - `khoet`: mảnh duong 20×20 tại (0,0), khoét đa giác x 5–15 (phủ hết chiều y) → diện tích mesh 200 ± 0,5; `duongTai(manh)(10,10) === false`,
    `(2,10) === true`.
  - `khoet có chừa (ngã giao)`: khoét = hai đa giác x 5–15 × y 0–8 và y 12–20 (dải 8–12 chừa) → `duongTai(10,10) === true`, diện tích 200 + 40 ± 0,5.
  - `khoetLoi`: khoét bằng đa giác hỏng (vành 2 điểm) → không ném; mảnh giữ nguyên; `stats.khoetLoi` ≥ 0 là số (không NaN). Thêm test dùng
    stub: nếu `safeOp` trả nguyên đầu vào trong khi bbox giao nhau và đa giác khoét có diện tích > 0 → `khoetLoi === 1`.
  - `he không bị duongTai nhận`: mảnh he → `duongTai` false tại tâm của nó.
  - `polygon có lỗ`, `mảnh vắt qua areaRing bị cắt`, `rỗng / mảnh hỏng → null`: giữ ý như test cũ, đổi sang API mới.
  - `inputRels('songkhoai')` có `du-an/songkhoai/ifc/giao-thong-thiet-ke.json`, không còn `giao-thong-hien-trang.json` (sửa cả `tests/tiles-io.test.mjs`).
  - `tests/tiles-layers.test.mjs`: đổi hai test giaoThong — có giaoThong → không còn nguồn `'Đường'`, có `'Đường thiết kế'`; nguồn `'Mảng xanh'`
    không còn tam giác màu `#cfccc4` / `#b9b6ae` của roadnet (đếm theo `osm.greens` có `nguon: 'roadnet'` = 0 được vẽ); không giaoThong →
    nguồn duong-nuoc y như cũ và `duongTai === null`; các lớp khác duong-nuoc, mat-phang giống từng byte.
  - `tests/engine-model.test.mjs`: fixture có `hienTrang.dai` nuoc → `M.daiGiua.nuoc.length ≥ 1`; mọi `osm.greens` từ `net.paved` có `nguon === 'roadnet'`.
- [ ] **Step 2: Chạy** `node --test tests/tiles-giao-thong.test.mjs tests/tiles-layers.test.mjs tests/tiles-io.test.mjs tests/engine-model.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt.**
  - `layer-giao-thong.mjs`: `FILE = 'ifc/giao-thong-thiet-ke.json'`; `COLOR = { duong: '#7d7f82', he: '#cfccc4' }`; khoét từng mảnh: chọn đa giác
    khoét có bbox giao bbox mảnh, `safeOp('difference', [mảnh], gần)`; kết quả rỗng → bỏ mảnh; kết quả `===` đầu vào (safeOp hỏng) trong khi
    có giao → `khoetLoi++`. y mảnh = trung bình z vành ngoài gốc (như cũ). Tam giác hoá từng polygon kết quả bằng `triangulateMp`.
    Header comment cập nhật (nguồn thiết kế, spec 7.9).
  - `engine-model.js`: thêm `nguon: 'roadnet'` vào map `net.paved`; trả `daiGiua`.
  - `layer-sources.mjs`: `STATIC_LAYER` / `FLAT` thay `'Đường hiện trạng'` bằng `'Đường thiết kế'`. Khi `giaoThong`: `composeStatic` nhận
    `osm: { ...M.osm, greens: M.osm.greens.filter(g => g.nguon !== 'roadnet') }`; bỏ mục `'Đường'`; `manhThietKe(giaoThong.fc, proj,
    giaoThong.caoDoGoc, { khoet: [...M.daiGiua.nuoc, ...M.daiGiua.co] })`; mesh qua `giaoThongMesh`; trả `duongTai`, cộng `khoetLoi` vào stats.
  - `io.mjs`: thay đường dẫn hiện trạng bằng thiết kế.
  - `publish.mjs`: log `giao thông thiết kế: <n> mảnh (<duong> m² đường, <he> m² hè), khoét lỗi <k>`; `meta.giaoThong` như Interfaces.
- [ ] **Step 4: Chạy lại** các test ở Step 2 → PASS; `npm test` → không hỏng mới.
- [ ] **Step 5: Commit** các file trên: `feat(tiles): mặt đường + hè theo IFC thiết kế, khoét hào và dải cỏ giữa; bỏ vỉa hè tự sinh khi có IFC`.

---

### Task 3: Cây, bụi, đèn IFC mọi trạng thái; lọc nước và mặt đường

**Files:**
- Modify: `server/tiles/layer-cay-den-ifc.mjs:28-45,164-187`, `server/tiles/layer-sources.mjs:392-405`, `server/tiles/publish.mjs:259,355`
- Test: `tests/tiles-cay-den-ifc.test.mjs:44-58,184`, `tests/tiles-layers.test.mjs:605-780`

**Interfaces:**
- Consumes: `engineSources` có `duongTai` (Task 2, null khi không có file), `M.osm.waterAreas` (`[{ rings }]`).
- Produces:
  - `cayDenIfcSources` / `demCayDenIfc`: nhận **mọi** `trangThai` (bỏ `daLam`).
  - `locCayDen(sources, { trongNuoc, trenDuong }) → { sources, boNuoc, boDuong }` (export từ `layer-cay-den-ifc.mjs`): bỏ đơn vị bất kỳ
    loại trong nước; bỏ đơn vị `cay` / `bui` trên đường (`trenDuong` null → không bỏ theo đường); đèn trên đường giữ.
  - `themCayUocTinh(sources, trees, { …, banKinh = 25, trongNuoc = null, trenDuong = null })`: cây ước tính cách cây/bụi IFC < `banKinh`
    bị bỏ; cây trong nước / trên đường bị bỏ.
  - `engineSources` trả thêm `cayDen: { boNuoc, boDuong }`; `meta.cayDen` thêm `boNuoc`, `boDuong`.

- [ ] **Step 1: Viết test hỏng:**
  - `tests/tiles-cay-den-ifc.test.mjs`: test "chua-lam không có" đổi thành "mọi trạng thái một bản sao": c1, c2 (dang-lam), c3 (chua-lam) →
    `demCayDenIfc` = `{ cay: 3, bui: 2, den: 3 }` với fixture hiện có.
  - `locCayDen`: cây ở (0,0) trong nước, bụi ở (10,0) trên đường, cây ở (20,0) trên hè (không nước, không đường), đèn ở (30,0) trên đường,
    đèn ở (40,0) trong nước → giữ đúng cây (20,0) và đèn (30,0); `boNuoc === 2`, `boDuong === 1`. `trenDuong: null` → bụi (10,0) giữ.
  - `themCayUocTinh`: cây IFC ở (0,0); ước tính ở (20,0) và (30,0) → chỉ (30,0) còn (banKinh 25); ước tính trong nước bị bỏ.
  - `tests/tiles-layers.test.mjs`: sửa các test dùng `chua-lam` / bán kính 6 m cho khớp; thêm test: canh mẫu có `hienTrang.dai` nuoc + cây IFC
    đặt giữa dải → không đơn vị nào của nguồn `cay-den` nằm trong `M.osm.waterAreas`.
- [ ] **Step 2: Chạy** `node --test tests/tiles-cay-den-ifc.test.mjs tests/tiles-layers.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt.** `trongNuoc` dựng trong `engineSources` từ `M.osm.waterAreas` (bbox mỗi vùng + `pointInPolygon`, bỏ `pool`);
  áp `locCayDen` lên `cayDenIfc` trước `themCayUocTinh`; truyền `trongNuoc`, `trenDuong: duongTai`, `banKinh: 25` cho `themCayUocTinh`.
  Cập nhật comment đầu `layer-cay-den-ifc.mjs` (mọi trạng thái, spec 7.9 điểm 6, 8). `publish.mjs`: log thêm `bỏ <boNuoc> trong nước,
  <boDuong> trên mặt đường`.
- [ ] **Step 4: Chạy lại** → PASS; `npm test` → không hỏng mới.
- [ ] **Step 5: Commit:** `feat(tiles): cây, bụi, đèn IFC mọi trạng thái, bỏ chỗ trong nước / trên mặt đường; cây ước tính chỉ bù quanh 25 m`.

---

### Task 4: Trang xem — bỏ xe chạy; Ngầm mặc định bật Quy hoạch

**Files:**
- Modify: `src/xem/main.js:1-2,16,55,72,242-260,291,338-361,407-417,611`, `src/xem/dashboard/cau-noi.js:9,18`,
  `src/xem/dashboard/components/LayerToggles.jsx:6-10,27`, `src/xem/dashboard/App.jsx:59`, `server/tiles/publish.mjs:308`,
  `tests/e2e/dashboard.mjs:59,305-312`, `scripts/do-hieu-nang/fps3.mjs:11`, `scripts/do-hieu-nang/fps-ngam.mjs:11`
- Test: `tests/dashboard-cau-noi.test.mjs:44-91`, `tests/tiles-publish.test.mjs:106,438-447,537`

**Interfaces:**
- Produces: bản dựng không còn `mang-duong.json`; `cauNoi` mặc định `lopBat: { lo: true, nha: true }`, `quyHoach: true`; `window.xem`
  không còn `traffic`. `src/scene/traffic.js` và `buildEngineLayers().network` giữ nguyên (test roadnet dùng) — chỉ không công bố / không nạp.

- [ ] **Step 1: Sửa test cho hành vi mới (hỏng):** `dashboard-cau-noi.test.mjs` — mặc định `lopBat` `{ lo: true, nha: true }`, `quyHoach === true`;
  các lệnh `batLop('xe', …)` đổi sang `batLop('nha', …)`. `tiles-publish.test.mjs` — danh sách thư mục không còn `'mang-duong.json'`; test (k)
  đổi thành "bản dựng không có mang-duong.json".
- [ ] **Step 2: Chạy** `node --test tests/dashboard-cau-noi.test.mjs tests/tiles-publish.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt:** bỏ import / khởi tạo / cập nhật `Traffic`, tải `mang-duong.json`, toast "tắt xe chạy", `w.xe`; giữ `xem.areaRing`
  + `stage.setBounds` (vẫn cần cho khung). `LayerToggles` bỏ dòng "Xe chạy". `App.jsx` title giờ: `"Giờ trong ngày (nắng, đèn đêm)"`.
  `publish.mjs` bỏ ghi `mang-duong.json`. e2e + hai script đo: điều kiện chờ bỏ `!!x.traffic &&`. e2e phần H: Quy hoạch đã bật sẵn → kiểm
  `qh === true` và có `qh-*` ngay khi vào Ngầm (ghi số lệnh vẽ "Ngầm + Quy hoạch"), bấm tắt → kiểm gỡ `qh-*` (giữ trạng thái tắt cho phần I
  như cũ), đo số lệnh "Ngầm"; đổi thứ tự hai lần chụp cho khớp.
- [ ] **Step 4: Chạy** `npm test` → qua; `npm run build`; `npm run test:e2e` (máy chủ dùng bản tile hiện hành) → mọi phần A–N qua.
- [ ] **Step 5: Commit:** `feat(xem): bỏ xe chạy và mang-duong.json; Ngầm mặc định bật Quy hoạch`.

---

### Task 5: Dựng bản tile mới, kiểm số liệu, đo, chụp, cập nhật tài liệu

**Files:**
- Create: `scripts/do-giao-thong/kiem.mjs`, `scripts/do-giao-thong/chup.mjs`
- Modify: `Readme.Md` (mục dựng lại dữ liệu IFC: thêm lệnh Task 1; bỏ "xe chạy"; bảng số đo hiệu năng; giới hạn), spec mục 9 (một dòng ghi đợt
  sửa giao thông xong, số bản tile)

**Interfaces:**
- Consumes: mọi thứ ở Task 1–4.
- Produces: bản tile `v<N>` mới là hiện hành; ảnh `tests/out/gt-*.png`.

- [ ] **Step 1: Dựng:** `node server/tiles/worker.mjs --du-an songkhoai --giu 30` → thành công; log có dòng giao thông thiết kế, `khoét lỗi 0`,
  số cây/bụi/đèn bỏ trong nước / trên mặt đường.
- [ ] **Step 2: Viết `scripts/do-giao-thong/kiem.mjs`** (độc lập với logic lọc của bộ dựng — dùng đa giác của chính nó): đọc `canh`,
  `buildEngineModel`, `giao-thong-thiet-ke.json`, chạy `engineSources` với đúng tuỳ chọn như `publish.mjs`, rồi in và thoát mã 1 nếu sai:
  (a) số đơn vị nguồn `cay-den` có (x, y) trong `M.osm.waterAreas` = 0; (b) tổng diện tích tam giác mesh 'Đường thiết kế' có trọng tâm
  trong `M.daiGiua.nuoc` < 1 m²; (c) `meta.giaoThong.khoetLoi === 0` trong `meta.json` của bản mới. Chạy → mã 0, dán kết quả vào báo cáo.
- [ ] **Step 3: Kiểm:** `npm test`, `.venv-ifc/Scripts/python -m pytest scripts/ifc/tests -q`, `npm run build`, `npm run test:e2e` → qua.
- [ ] **Step 4: Đo** `node scripts/do-hieu-nang/fps3.mjs` và `node scripts/do-hieu-nang/fps-ngam.mjs` (2520×1080) — ghi 3D, Ngầm (mặc định
  có Quy hoạch), Ngầm tắt Quy hoạch, lệnh vẽ; so với số cũ (3D 26,7; Ngầm 34,7; Ngầm + Quy hoạch 27,6). Cập nhật bảng trong `Readme.Md`.
- [ ] **Step 5: Viết `scripts/do-giao-thong/chup.mjs`** (theo mẫu `.superpowers/dieu-tra/chup-truc.mjs`: máy chủ tạm, Chromium có GPU, ẩn
  dashboard) và chụp 8 ảnh `tests/out/gt-<n>-<ten>.png`: toàn cảnh, trục chính phía đông `{x: 900, y: -560, dist: 420, pitch: 58}`, nút giữa
  `{x: -600, y: -60, dist: 380, pitch: 50}`, nhìn thẳng xuống đầu tây `{x: -2380, y: 330, dist: 500, pitch: 3}`, đoạn xa
  `{x: 1700, y: -700, dist: 300, pitch: 62}`, một ngã giao cắt trục chính (chọn từ `M.daiGiua` / junction gần hào nhất), một đường nhánh đoạn
  "chưa làm", một góc thấp nhìn dọc hào. Liệt kê đường dẫn ảnh trong báo cáo.
- [ ] **Step 6: Cập nhật** `Readme.Md` và spec mục 9 (giữ LF). Commit `scripts/do-giao-thong/*.mjs`, `Readme.Md`, spec:
  `docs+chore(giao-thong): bản tile v<N> theo IFC thiết kế; script kiểm + chụp; số đo hiệu năng`.
