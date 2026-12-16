# Dashboard nhiều khung thiết kế — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dashboard hiện và dùng được trên màn siêu rộng, màn trình chiếu, laptop, máy tính bảng ngang / dọc bằng 5 khung thiết kế cố định tự chọn theo cửa sổ.

**Architecture:** Hàm thuần `chonKhung(w, h)` → mã khung + kiểu; cầu nối giữ `khung` thay `rong`. `App.jsx` dựng khung theo kích thước của khung được chọn và thu phóng như cũ. Mỗi màn lấy toạ độ panel từ một bảng bố trí `BO_TRI[man][khung]` (file riêng); kiểu "rộng" giữ cấu trúc panel hiện có; kiểu "bảng ngang" bọc cột trái / phải vào ngăn kéo và panel dưới vào dải gập; kiểu "bảng dọc" gom các panel vào tấm thẻ có tab. Khung `k2520` dùng đúng toạ độ hiện nay.

**Tech Stack:** React 18.3.1 (JSX qua esbuild), CSS thuần (`dashboard.css`), Node ≥ 22 `node --test`, Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-16-dashboard-nhieu-khung-design.md`

## Global Constraints

- Khung (rộng × cao, px thiết kế): `k2520` 2520×1080 (rộng), `k1920` 1920×1080 (rộng), `k1440` 1440×900 (rộng), `k1180` 1180×820 (bảng ngang), `k820` 820×1180 (bảng dọc).
- Chọn khung: h > w → `k820`; ngang → khung lớn nhất trong `k2520, k1920, k1440, k1180` có `min(w/W, h/H) ≥ 0,85`; không có → `k1180`.
- `k2520` giữ y như hiện nay (toạ độ, CSS) — mọi toạ độ hiện có trong `TongQuan.jsx`, `DatDai.jsx`, `TaiSan.jsx`, `dashboard.css` là bố trí `k2520`.
- Bỏ ngưỡng 1600 px và băng `#hep`: dashboard luôn hiện.
- Vùng chạm ≥ 36 px thiết kế ở `k1180`, `k820`.
- Không thêm việc mỗi khung hình; đổi khung chỉ khi `resize` / `orientationchange`.
- Panel không tràn khung, không chồng nhau ở mọi khung (trừ ngăn kéo / tấm thẻ đè cảnh có chủ đích).
- Tiếng Việt cho chữ và chú thích, định danh ASCII. Commit theo đường dẫn, kết thúc `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Không push.
- Máy chủ người dùng: không đụng cổng 8090/8097; thử ở cổng tự chọn.

## Review Focus

1. **Xoay máy tính bảng / kéo cỡ cửa sổ qua ranh giới khung** khi đang có đối tượng chọn, khung BIM đang mở hoặc ngăn kéo đang mở: không mất lựa chọn, khung BIM vẫn mở, không lỗi. Test ở Task 1 (cầu nối) + Task 5 (e2e đổi cỡ).
2. **Nhãn nổi trên cảnh** ở khung nhỏ: tránh panel và ngăn kéo đang mở, không tránh ngăn kéo đã đóng. Test ở Task 5.
3. **Chạm trên cảnh 3D ở k1180 / k820** (pointer type touch): chạm chọn đối tượng, kéo xoay — ngăn kéo / tấm thẻ không nuốt sự kiện ngoài vùng của nó. Test ở Task 5 (Playwright `hasTouch`).
4. **Màn Đất đai và Tài sản ở k820**: chọn lô / đối tượng tự chuyển tab "Thông tin"; danh sách dài cuộn được trong tấm thẻ. Test ở Task 4.
5. **Mặt cắt** (TracDoc thay panel dưới) ở k1180 / k820: dải dưới / tab "Dưới" hiện TracDoc. Test ở Task 3, 4.

---

### Task 1: Chọn khung + cầu nối + App dựng theo khung

**Files:**
- Create: `src/xem/dashboard/khung.js`, `tests/dashboard-khung.test.mjs`
- Modify: `src/xem/dashboard/logic.js` (bỏ `NGUONG_RONG`, `duRong`), `src/xem/dashboard/cau-noi.js` (`rong` → `khung`), `src/xem/main.js:83-119, 299, 336, 815, 995-1004` (mọi chỗ `duRong` / `dashboardHien` / `#hep`), `src/xem/dashboard/App.jsx:17, 73-90` (kích thước khung theo `KHUNG[tt.khung]`, class `db-khung--<kieu>`), `index.html:28` (xoá `#hep`), `src/xem/xem.css` (xoá `.xm-hep`), `tests/dashboard-cau-noi.test.mjs`, `tests/dashboard-logic.test.mjs`

**Interfaces:**
- Produces: `KHUNG = { k2520: { w: 2520, h: 1080, kieu: 'rong' }, k1920: {1920, 1080, 'rong'}, k1440: {1440, 900, 'rong'}, k1180: {1180, 820, 'bang-ngang'}, k820: {820, 1180, 'bang-doc'} }` (đóng băng); `chonKhung(w, h) → mã`; `tyLeKhung(ma, w, h) → số`. Cầu nối: `khung: 'k2520' | …` (mặc định `chonKhung(innerWidth, innerHeight)`); `main.js` `dashboardHien(t) → true` luôn (giữ hàm để giảm thay đổi, hoặc gỡ các nhánh hẹp — người làm quyết, ghi trong báo cáo).

- [ ] **Step 1: Test hỏng** `tests/dashboard-khung.test.mjs`: bảng 9 cỡ của spec §4 → mã đúng (2520×1080→k2520; 1920×1080→k1920; 1512×860→k1440; 1366×768→k1440; 1280×720→k1180; 1180×820→k1180; 1024×768→k1180; 820×1180→k820; 768×1024→k820); 3840×2160 → k2520; 600×400 → k1180; `tyLeKhung('k1440', 1512, 860)` ≈ 0,9556. `tests/dashboard-cau-noi.test.mjs`: trạng thái mặc định có `khung`, không còn `rong`.
- [ ] **Step 2: Chạy** `node --test tests/dashboard-khung.test.mjs tests/dashboard-cau-noi.test.mjs` → FAIL.
- [ ] **Step 3: Cài đặt** như Interfaces. `App.jsx`: `const K = KHUNG[tt.khung]`, khung `width: K.w, height: K.h`, `scale(min(innerWidth/K.w, innerHeight/K.h))`, class `db-khung db-khung--${K.kieu} db-khung--${tt.khung}`; truyền `khung` xuống màn qua prop `khung`. `main.js`: `resize` + `orientationchange` → `cauNoi.set({ khung: chonKhung(innerWidth, innerHeight) })`. Mọi nhánh "cửa sổ hẹp → 3D, ẩn dashboard, đóng khung BIM" bỏ (dashboard luôn hiện).
- [ ] **Step 4: Chạy** test → PASS; `npm test`; `npm run build`.
- [ ] **Step 5: Commit** `feat(dashboard): chọn khung thiết kế theo cửa sổ (5 khung), bỏ ngưỡng 1600 px`.

---

### Task 2: Bố trí kiểu rộng cho k1920, k1440

**Files:**
- Create: `src/xem/dashboard/bo-tri.js` (bảng toạ độ), `tests/dashboard-bo-tri.test.mjs`
- Modify: `src/xem/dashboard/man/TongQuan.jsx`, `DatDai.jsx`, `TaiSan.jsx` (đọc toạ độ từ `BO_TRI`), `src/xem/dashboard/App.jsx` (thanh trên: k1920 / k1440 gom phân hệ chưa làm vào "Phân hệ khác ▾"; k1440 ẩn đồng hồ), `src/xem/dashboard/dashboard.css` (`.db-khung--k1920 …`, `.db-khung--k1440 …`: vị trí `.db-ts--noi`, `.db-cdn`, cỡ thanh chỉ số), `src/xem/dashboard/components/KpiBar.jsx` (ô thừa cuộn ngang khi hẹp)

**Interfaces:**
- Consumes: `KHUNG`, prop `khung` (Task 1).
- Produces: `BO_TRI = { 'tong-quan': { k2520: { kpi, trai, lop, phai, duoi, duoiMatCat }, k1920: …, k1440: … }, 'dat-dai': { … kpi, trai, lopNgam, phai, duoi, duoiMatCat }, 'tai-san': { … kpi, trai, phai, duoi } }` — mỗi mục là object style `{ left|right, top|bottom, width, height|maxHeight }`. `k2520` = đúng số hiện có trong 3 tệp màn. `hopCua(style, khung) → { x0, y0, x1, y1 }` (hàm thuần, dùng trong test và e2e).

- [ ] **Step 1: Test hỏng** `tests/dashboard-bo-tri.test.mjs`: với mọi màn × khung kiểu rộng, mọi hộp nằm trong `[0, 0, W, H]` và nằm dưới thanh trên (y0 ≥ 56); các hộp không chồng nhau (trừ `duoi` / `duoiMatCat` thay nhau); `k2520` khớp đúng số cũ (liệt kê cứng trong test: kpi `{left:16, top:64, width:2052, height:80}` …).
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt.** k1920: trái 300, phải 380, panel dưới cao ~0,85× cũ, thanh chỉ số rộng tới trước cột phải. k1440: trái 280, phải 340, thẻ tài sản nổi rộng 320; thanh chỉ số ≤ 5 ô thấy được, còn lại cuộn ngang. Ba màn đọc `BO_TRI[man][khung]`.
- [ ] **Step 4: Chạy** test → PASS; `npm test`; `npm run build`. Chụp tay (Playwright, cổng tự chọn) 3 màn ở 1920×1080 và 1512×860 → `tests/out/khung-<man>-<k>.png`; tự xem: không tràn, không chồng.
- [ ] **Step 5: Commit** `feat(dashboard): bố trí khung 1920 và 1440 cho 3 màn; thanh trên gọn`.

---

### Task 3: Kiểu bảng ngang k1180 — ngăn kéo + dải dưới

**Files:**
- Create: `src/xem/dashboard/components/NganKeo.jsx`, `src/xem/dashboard/components/DaiDuoi.jsx`, `src/xem/dashboard/components/ThanhTrenGon.jsx`
- Modify: 3 màn (kiểu `bang-ngang`: bọc panel trái vào `<NganKeo ben="trai">`, phải vào `<NganKeo ben="phai" mo={coChon}>`, dưới vào `<DaiDuoi>`), `App.jsx` (thanh trên gọn ở kiểu bảng), `bo-tri.js` (k1180), `dashboard.css`, `tests/dashboard-bo-tri.test.mjs`

**Interfaces:**
- Consumes: `BO_TRI`, `KHUNG`.
- Produces: `NganKeo({ ben: 'trai' | 'phai', tieuDe, mo, onDoi, children })` — nút tay cầm ≥ 36 px ở mép; mở → panel đè cảnh, chạm ngoài (trên cảnh) đóng; `DaiDuoi({ tieuDe, children, mo, onDoi })` — gập cao 44 px, mở cao 40 % khung; `ThanhTrenGon` — thương hiệu rút gọn, nút "☰ Phân hệ", nút ⚙ (Nền, Giờ, Toàn cảnh). Hàm thuần `nganPhaiTuMo(doiTuongChon, loChon) → bool` trong `khung.js`.

- [ ] **Step 1: Test hỏng**: `nganPhaiTuMo` (có chọn → true; bỏ chọn → false); `BO_TRI` k1180 hộp trong khung; thanh chỉ số k1180 ≤ 4 ô thấy.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt.** Ngăn kéo trái: "Lớp & danh mục" (Tổng quan: StatusList + LayerToggles; Đất đai: Quỹ đất + LopNgam; Tài sản: CayTaiSan). Ngăn phải: AlertList / LotInfo / thẻ tài sản (thẻ nổi `kieu="noi"` ở kiểu bảng vào ngăn phải). Dải dưới: Timeline / LotGrid / DsBaoTri / TracDoc. Chọn đối tượng / lô → ngăn phải mở. Ngăn kéo không chặn sự kiện ngoài hình chữ nhật của nó (pointer-events chỉ trên ngăn + tay cầm).
- [ ] **Step 4: Chạy** test → PASS; `npm test`; build. Chụp 3 màn ở 1180×820 (ngăn đóng, ngăn mở) → `tests/out/khung-<man>-k1180[-mo].png`.
- [ ] **Step 5: Commit** `feat(dashboard): khung máy tính bảng ngang — ngăn kéo trái / phải, dải dưới, thanh trên gọn`.

---

### Task 4: Kiểu bảng dọc k820 — tấm thẻ có tab

**Files:**
- Create: `src/xem/dashboard/components/TamThe.jsx`
- Modify: 3 màn (kiểu `bang-doc`), `App.jsx`, `bo-tri.js` (k820), `khung.js` (`tabTuChon`), `dashboard.css`, tests
- Khung BIM: `src/xem/dashboard/dashboard.css` (`.db-khung--bang-doc .db-bim`: trình xem trên, bảng thông số dưới)

**Interfaces:**
- Produces: `TamThe({ tabs: [{ ma, nhan, noiDung }], tab, onTab })` — chiếm ~45 % dưới khung, tab ≥ 36 px; hàm thuần `tabTuChon(doiTuongChon, loChon, tabHienTai) → mã tab` ('thong-tin' khi vừa chọn).

- [ ] **Step 1: Test hỏng**: `tabTuChon` (chọn mới → 'thong-tin'; bỏ chọn → giữ tab); `BO_TRI` k820 hộp trong khung.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Cài đặt.** Tab: "Chỉ số" (KpiBar dạng lưới 2 cột), "Danh sách" (cột trái của màn), "Thông tin" (cột phải / thẻ), "Dưới" (panel dưới; TracDoc khi Mặt cắt). Nút chế độ nhìn trên cảnh (góc trên phải). Khung BIM bảng dọc: trình xem 55 % trên, bảng thông số cuộn dưới.
- [ ] **Step 4: Chạy** test → PASS; `npm test`; build. Chụp 3 màn ở 820×1180 (tab Thông tin sau khi chọn) + khung BIM dọc.
- [ ] **Step 5: Commit** `feat(dashboard): khung máy tính bảng dọc — tấm thẻ có tab, khung BIM dọc`.

---

### Task 5: e2e nhiều khung, ảnh duyệt, tài liệu

**Files:**
- Modify: `tests/e2e/dashboard.mjs` (phần **E** đổi cỡ: bỏ kiểm băng hẹp; thêm phần **Q. Nhiều khung**; mọi chỗ `NARROW` / "hẹp 1440" cũ cập nhật theo hành vi mới), `Readme.Md` (mục "Chạy": cỡ màn hình; bảng khung), `scripts/do-hieu-nang/fps3.mjs` nếu cần đo k1440
- Create: `scripts/khung/chup.mjs` (3 màn × 5 cỡ → `tests/out/khung/<man>-<cỡ>.png` + `tests/out/khung.html`)

- [ ] **Step 1: Q.** Với 5 cỡ (2520×1080, 1920×1080, 1512×860, 1180×820 `hasTouch`, 820×1180 `hasTouch`) × 3 màn: `cauNoi.get().khung` đúng; mọi `.db-khung > *` hiện (trừ ngăn đóng) có hộp (getBoundingClientRect, đổi về px thiết kế) trong khung, không chồng nhau (trừ ngăn / tấm thẻ có chủ đích); chọn một thiết bị bằng `xem.pick` → thẻ hiện (ngăn phải mở / tab Thông tin); mở khung BIM → `xem.bim.sanSang()`; đổi cỡ 2520→820 khi đang chọn + khung BIM mở → vẫn chọn, khung BIM còn (Review Focus 1); chạm (touchscreen.tap) lên cảnh ngoài ngăn đóng chọn được đối tượng (Review Focus 3); nhãn nổi không nằm dưới ngăn đang mở (Review Focus 2).
- [ ] **Step 2: Chạy** `npm run test:e2e` → "Mọi kiểm tra qua" (toàn bộ A–Q).
- [ ] **Step 3: Ảnh duyệt** `node scripts/khung/chup.mjs` → 15 ảnh + `khung.html`; tự xem từng ảnh.
- [ ] **Step 4: Đo** khung hình/giây 1512×860 (k1440) trước / sau ở Tổng quan: tụt ≤ 5 %.
- [ ] **Step 5: Readme** + `npm test` cuối.
- [ ] **Step 6: Commit** `test+docs(dashboard): e2e Q nhiều khung, ảnh 3 màn × 5 cỡ, Readme`.
