# Đợt 0 — Khung dự án Digital Twin Sông Khoai: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mở `http://127.0.0.1:8080/` thấy KCN Sông Khoai 3D (tile v18) với hai màn Tổng quan và Đất đai, menu đủ 11 phân hệ, trong một dự án độc lập tại `e:\Work\digitalTwin`.

**Architecture:** Chép phần mã trang xem + dashboard + bộ dựng tile + script IFC từ working tree của tinymap sang, giữ nguyên đường dẫn tương đối để import không phải sửa. Thay máy chủ sa bàn bằng một máy chủ tĩnh nhỏ chỉ đọc. Thay build "một file HTML" bằng build nhiều file có chia chunk. Trang xem bỏ chế độ Sa bàn và khoá xem, luôn là Dashboard.

**Tech Stack:** Node ≥ 22, esbuild 0.25.0, three 0.186.1, 3d-tiles-renderer 0.5.4, React 18.3.1, ECharts 5.6.0, Playwright (e2e), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` (mục 7.1, 7.6, 9 đợt 0, 10). Đợt 1–5 có kế hoạch riêng, viết sau khi đợt trước xong.

## Global Constraints

- `E:\Work\tinymap\tinymap` là nguồn **chỉ đọc**: không sửa, không commit, không `npm install`, không build ở đó.
- Nguồn chép là **working tree hiện tại** của tinymap (nhánh `feat/xem-dashboard`, có file sửa dở và file chưa track), không phải HEAD.
- Phiên bản thư viện giữ đúng như `package.json` của tinymap: three 0.186.1, 3d-tiles-renderer 0.5.4, react / react-dom 18.3.1, echarts 5.6.0, @gltf-transform/* 4.5.1, meshoptimizer 1.3.0, polygon-clipping 0.15.7, shpjs ^6.1.0, esbuild 0.25.0.
- `data/` (504 MB), `node_modules/`, `dist/`, `tests/out/`, `.env` không vào git. Đợt 0 **không sửa gì trong `data/`**.
- Không gọi Google Fonts hay CDN nào; ngoại lệ duy nhất là ô ảnh vệ tinh.
- Máy chủ chỉ GET/HEAD, không có route ghi.
- Giao diện tiếng Việt. Không còn chuỗi "Phú An Tây". Tên hiển thị: **KCN Amata Sông Khoai**, dòng phụ **Quảng Yên, Quảng Ninh**.
- Màn đích 2520×1080; cửa sổ hẹp hơn 1600 px CSS hiện băng "Dashboard cần màn hình rộng ≥ 1600 px".
- Thư mục chưa là kho git: Task 1 khởi tạo, nhánh `main`. Commit kết thúc bằng dòng `Co-Authored-By` theo cấu hình phiên làm việc.

## Review Focus

1. **Mất mạng lúc demo:** ô ảnh vệ tinh lỗi → trang tự chuyển nền Sơ đồ, không màn đen, không `console.error` chặn. (Task 5)
2. **Thiếu hoặc lệch tile:** `data/tiles/songkhoai/hien-hanh.json` không có, hoặc trỏ tới `v<N>` không tồn tại → máy chủ trả 404 JSON, trang hiện thông báo lỗi đọc được, không trắng. (Task 2, Task 5)
3. **Đường dẫn độc:** `/3d/songkhoai/../../du-an/songkhoai/lo.json`, `%2e%2e`, dấu `\` → 400/404, không bao giờ đọc ra ngoài thư mục bản tile. (Task 2)
4. **Tham số lạ:** `?phan-he=khong-co`, `?phan-he=cap-nuoc` (màn chưa làm) → mở Tổng quan, không lỗi. (Task 4)
5. **Đổi cỡ cửa sổ qua ngưỡng 1600 px khi đang mở:** băng thông báo hiện/ẩn đúng, cảnh 3D không nạp lại, không mất lô đang chọn. (Task 5)

---

## Cấu trúc file sau đợt 0

```
package.json  build.mjs  index.html  .gitignore  README.md  MANG-SANG.md
scripts/mang-sang.mjs          # chép từ tinymap theo bao đóng import (chạy lại được)
scripts/ifc/…                  # chép nguyên (Python, đợt 1 dùng)
scripts/saban/dashboard-du-lieu.mjs   # chép: sinh số liệu quỹ đất
server/index.mjs               # MỚI: máy chủ tĩnh chỉ đọc
server/store.mjs  server/tiles/…      # chép: bộ dựng tile (đợt 1 dùng)
src/geo.js  src/scene/…  src/saban/…  # chép: phần trang xem và bộ dựng tile cần
src/xem/…                      # chép rồi sửa: trang chính + dashboard
src/font/                      # MỚI: Inter gói kèm
tests/*.test.mjs  tests/helpers  tests/fixtures   # chép: test có bao đóng nằm trong phần đã chép
tests/may-chu.test.mjs  tests/build.test.mjs      # MỚI
tests/e2e/dashboard.mjs        # MỚI (dựa trên tests/e2e/xem-dashboard.mjs của tinymap)
```

---

### Task 1: Khởi tạo kho và chép mã từ tinymap

**Files:**
- Create: `.gitignore`, `package.json`, `scripts/mang-sang.mjs`, `MANG-SANG.md` (script sinh)
- Create (chép): mọi file script liệt kê
- Test: các `tests/*.test.mjs` được chép

**Interfaces:**
- Produces: cây `src/`, `server/tiles/`, `server/store.mjs`, `scripts/ifc/`, `tests/` giữ **nguyên đường dẫn tương đối** như tinymap. Lệnh `npm test` = `node --test "tests/**/*.test.mjs"`.

- [ ] **Step 1: `git init -b main`, viết `.gitignore`**

Nội dung: `node_modules/`, `dist/`, `data/`, `tests/out/`, `.env`, `__pycache__/`, `*.bak-*`, `.playwright-mcp/`, `.superpowers/`. Lưu ý `models/` (32 MB GLB gốc) và `sample_html/` **có** vào git.

- [ ] **Step 2: Viết `package.json`**

`name: "kcn-digital-twin"`, `private: true`, `type: "module"`, `engines.node: ">=22"`. `dependencies` và `devDependencies` chép đúng phiên bản từ tinymap, **bỏ** `leaflet`, `hyparquet`, `hyparquet-compressors`, `3d-tiles-validator` chuyển sang `devDependencies`; thêm `@fontsource-variable/inter` (bản npm cài, khoá bằng lockfile). Scripts:

```json
{
  "build": "node build.mjs",
  "dev": "node server/index.mjs --dev",
  "start": "node build.mjs && node server/index.mjs",
  "test": "node --test \"tests/**/*.test.mjs\"",
  "test:e2e": "node tests/e2e/dashboard.mjs",
  "tiles:build": "node server/tiles/worker.mjs",
  "mang-sang": "node scripts/mang-sang.mjs"
}
```

- [ ] **Step 3: Viết `scripts/mang-sang.mjs`**

`node scripts/mang-sang.mjs --nguon <đường dẫn tinymap> [--thu]`. Hành vi:

1. Tính bao đóng import tương đối (`import … from './x'`, `import './x'`, `import('./x')`, kể cả `.json`, `.css`, `.jsx`) từ các điểm vào: `src/xem/main.js`, `server/tiles/worker.mjs`, `server/tiles/kiem.mjs`, `scripts/saban/dashboard-du-lieu.mjs`.
2. Thêm nguyên thư mục `scripts/ifc/` (bỏ `__pycache__`), `tests/helpers/`, `tests/fixtures/`.
3. Với mỗi `tests/*.test.mjs` của nguồn: chép **khi và chỉ khi** mọi import tương đối của nó (đệ quy) nằm trong tập đã chọn ở bước 1–2.
4. Chép giữ nguyên đường dẫn tương đối. **Không ghi đè** file đích đã tồn tại và khác nội dung, trừ khi có `--ghi-de`; in danh sách file bị bỏ qua vì lý do này.
5. Ghi `MANG-SANG.md`: commit HEAD của nguồn, danh sách file nguồn đang sửa dở (`git status --short`), danh sách file đã chép, danh sách test **không** chép kèm import thiếu.
6. `--thu`: chỉ in, không chép.

Import không phân giải được → thoát mã 1, in file và chuỗi import.

- [ ] **Step 4: Chạy thử rồi chạy thật**

Run: `node scripts/mang-sang.mjs --nguon E:/Work/tinymap/tinymap --thu`
Expected: liệt kê khoảng 52 file từ `src/xem/main.js`, khoảng 37 file từ `worker.mjs`, không có `MISSING`.

Run: `node scripts/mang-sang.mjs --nguon E:/Work/tinymap/tinymap`
Expected: `MANG-SANG.md` được tạo; `src/xem/dashboard/App.jsx`, `server/tiles/layer-giao-thong.mjs`, `scripts/ifc/ifc_geo.py` tồn tại.

- [ ] **Step 5: `npm install`, chạy test đã chép**

Run: `npm install && npm test`
Expected: mọi test qua. Test nào hỏng: chạy đúng file đó ở tinymap (`node --test tests/<tên>.test.mjs`, lệnh này không ghi file được track). Hỏng cả hai nơi → ghi vào `MANG-SANG.md` mục "Hỏng sẵn ở nguồn" và đánh dấu `test.skip` kèm lý do. Chỉ hỏng ở đây → sửa nguyên nhân (thường là đường dẫn tới `data/`, `models/`, `dist/`), không skip.

- [ ] **Step 6: Commit**

`git add -A && git commit -m "chore: khởi tạo dự án, chép lõi trang xem và bộ dựng tile từ tinymap"`

---

### Task 2: Máy chủ tĩnh chỉ đọc

**Files:**
- Create: `server/index.mjs`
- Test: `tests/may-chu.test.mjs`

**Interfaces:**
- Produces: `export function createServer({ dataRoot, distRoot, dev = false, log = console.error }): http.Server`. CLI: `node server/index.mjs [--dev]`, biến môi trường `PORT` (mặc định 8080), `HOST` (mặc định `127.0.0.1`), `TWIN_DATA` (mặc định `data`).
- Đường dẫn phục vụ:
  - `/` và `/index.html`, `/assets/*` → `distRoot`. Với `dev: true`: trước mỗi lần trả `/`, gọi `(await import('../build.mjs')).build({ dev: true })` (import động; `build.mjs` có từ Task 3, nên nhánh này chỉ chạy tay sau Task 3, test của Task 2 không dùng `dev`).
  - `/3d/<du-an>/<đường dẫn>` → `<dataRoot>/tiles/<du-an>/v<rev>/<đường dẫn>`, `rev` đọc từ `<dataRoot>/tiles/<du-an>/hien-hanh.json` ở **mỗi** yêu cầu `meta.json` và nhớ lại cho các yêu cầu khác.
  - `/mo-hinh/<tên file>` → `<dataRoot>/mo-hinh/<tên file>` (chỉ `.glb`, `.png`; tên khớp `^[0-9a-f]{64}\.(glb|png)$`).
- Content-Type: `.html`, `.js`, `.css`, `.json`, `.glb` (`model/gltf-binary`), `.png`, `.jpg`, `.woff2`. `Cache-Control: no-cache` cho `/`, `hien-hanh`, `meta.json`; `public, max-age=31536000, immutable` cho `/assets/*` và file tile `.glb`.

- [ ] **Step 1: Viết test hỏng** (`tests/may-chu.test.mjs`, dựng `dataRoot`/`distRoot` trong thư mục tạm, `listen(0)`)

```js
test('GET /3d/<du-an>/meta.json đọc đúng bản trong hien-hanh.json', …)   // hien-hanh rev 18, có v17 và v18 → body của v18
test('hien-hanh.json không có → 404 JSON {loi:"chua-dung-tile"}', …)
test('hien-hanh trỏ tới v<N> không tồn tại → 404 JSON {loi:"thieu-ban-tile"}', …)
test('đường dẫn độc không ra khỏi thư mục bản tile', …)
//  '/3d/sk/../../du-an/sk/lo.json', '/3d/sk/%2e%2e/%2e%2e/x', '/3d/sk/..%5c..%5cx', '/3d/sk/v17/meta.json' (không lộ bản khác)
//  → trạng thái 400 hoặc 404, body không chứa nội dung file ngoài
test('mã dự án sai dạng → 404', …)            // '/3d/SK!/meta.json', '/3d/k/meta.json'
test('POST, PUT, DELETE → 405 với Allow: GET, HEAD', …)
test('/mo-hinh chỉ nhận tên băm 64 hex .glb/.png', …)
test('/ trả index.html; /assets/a.js đúng Content-Type; file không có → 404', …)
test('HEAD trả header, không body', …)
test('thư mục dữ liệu có dấu cách trong đường dẫn vẫn phục vụ được', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng**

Run: `node --test tests/may-chu.test.mjs` → FAIL (`createServer` chưa có).

- [ ] **Step 3: Viết `server/index.mjs`**

Chỉ `node:http`, `node:fs`, `node:path`. Chống thoát thư mục: giải mã từng đoạn, từ chối đoạn rỗng, `.`, `..`, chứa `\` hoặc `\0`; sau khi ghép, `fs.realpath` phải nằm dưới thư mục gốc cho phép. Trả file bằng stream. Mã dự án khớp `^[a-z0-9][a-z0-9-]{0,63}$` và khác `k`.

- [ ] **Step 4: Chạy lại** → PASS.

- [ ] **Step 5: Commit** — `feat(server): máy chủ tĩnh chỉ đọc cho dist, tile và mô hình`

---

### Task 3: Build nhiều file, font gói kèm

**Files:**
- Create: `build.mjs`, `index.html`, `src/font/inter.css`
- Test: `tests/build.test.mjs`
- Xoá: `tests/build.test.mjs` bản chép từ tinymap nếu có (nó kiểm build một file)

**Interfaces:**
- Produces: `export async function build({ dev = false, out = 'dist' } = {}): Promise<{ files: string[] }>`. Kết quả: `<out>/index.html` và `<out>/assets/*` (JS dạng ESM có chia chunk, CSS, `.woff2`). Điểm vào JS: `src/xem/main.js`.
- `index.html` (mẫu ở gốc dự án) chứa `<!--ASSETS-->`; build thay bằng thẻ `<link rel="stylesheet">` và `<script type="module">` trỏ tới file có băm trong `assets/`.

- [ ] **Step 1: Viết test hỏng**

```js
test('build ra index.html trỏ tới file có thật trong assets/', …)   // mọi href/src tương đối trong index.html đều tồn tại
test('không gọi Google Fonts hay CDN', …)                          // không file nào trong out chứa 'fonts.googleapis', 'fonts.gstatic', 'cdn.'
test('font Inter là file .woff2 trong assets/', …)
test('không còn chỗ giữ <!--ASSETS-->', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Viết `build.mjs`**

esbuild: `bundle`, `format: 'esm'`, `splitting: true`, `outdir: <out>/assets`, `entryNames: '[name]-[hash]'`, `chunkNames: 'c-[hash]'`, `assetNames: '[name]-[hash]'`, `metafile: true`, `jsx: 'automatic'`, `target: ['es2022']`, `minify: !dev`, `sourcemap: dev`, loader `{ '.png': 'file', '.svg': 'file', '.jpg': 'file', '.woff2': 'file' }`, `define: { 'process.env.NODE_ENV': … }`. Xoá `<out>` trước khi build. Đọc metafile để lấy tên file điểm vào và CSS, chèn vào `index.html`.

`src/font/inter.css`: `@import '@fontsource-variable/inter';` và đặt `--font: 'Inter Variable', Inter, system-ui, 'Segoe UI', sans-serif`. `src/xem/main.js` import file này trước `xem.css`.

`index.html`: lấy thân từ `xem.html` của tinymap (Task 4 sửa nội dung), `<title>KCN Amata Sông Khoai — Digital Twin</title>`, `lang="vi"`, giữ `<meta name="referrer" content="no-referrer">`.

- [ ] **Step 4: Chạy lại** → PASS. Chạy `npm test` toàn bộ → PASS.

- [ ] **Step 5: Commit** — `build: esbuild nhiều file có chia chunk, font Inter gói kèm`

---

### Task 4: Trang một chế độ, menu 11 phân hệ

**Files:**
- Modify: `tests/build.test.mjs`, `src/xem/main.js`, `src/xem/dashboard/logic.js`, `src/xem/dashboard/App.jsx`, `src/xem/dashboard/cau-noi.js`, `src/xem/dashboard/du-lieu/du-an.json`, `src/xem/xem.css`, `src/xem/dashboard/dashboard.css`, `index.html`
- Test: `tests/dashboard-logic.test.mjs`, `tests/dashboard-cau-noi.test.mjs` (sửa bản đã chép)

**Interfaces:**
- Consumes: `/3d/<du-an>/meta.json`, `/3d/<du-an>/<lớp>/tileset.json` từ Task 2.
- Produces (trong `logic.js`):
  - `export const PHAN_HE: readonly { ma: string, nhan: string, coMan: boolean }[]` — 11 mục theo thứ tự mẫu: `tong-quan`, `dat-dai`, `khach-hang`, `cap-dien`, `cap-nuoc`, `thoat-nuoc`, `xlnt`, `moi-truong`, `an-ninh`, `giao-thong`, `tai-san`. `coMan: true` chỉ cho hai mục đầu. Các đợt sau bật từng mục ở đây.
  - `export function docPhanHe(search: string): string` — mã phân hệ từ `?phan-he=`; giá trị lạ hoặc mục `coMan: false` → `'tong-quan'`.
  - `docCheDo` bị xoá.
- `window.xem` giữ nguyên các trường `ready`, `error`, `tiles`, `stage`, `cauNoi`, `stats()` (e2e dựa vào).
- Trạng thái cầu nối bỏ `cheDo`; giữ `phanHe`, `rong`, `loChon`, `lopLo`, `lopBat`, `ten`, `phu`, `thongBao`. Lệnh bỏ `doiCheDo`.

- [ ] **Step 1: Sửa test trước**

```js
// tests/dashboard-logic.test.mjs
test('PHAN_HE có 11 mục đúng thứ tự mẫu, chỉ 2 mục đầu coMan', …)
test('docPhanHe: dat-dai → dat-dai', …)
test('docPhanHe: giá trị lạ, rỗng, hoặc màn chưa làm (cap-nuoc) → tong-quan', …)
test('không còn export docCheDo', …)
// tests/build.test.mjs (thêm)
test('có ít nhất một chunk JS tách ngoài điểm vào', …)   // assets/ có file c-*.js: hai màn nạp động bằng lazy()
// tests/dashboard-cau-noi.test.mjs
test('trạng thái mặc định không có cheDo; lenh không có doiCheDo', …)
```

- [ ] **Step 2: Chạy, xác nhận hỏng.**

- [ ] **Step 3: Sửa `logic.js`, `cau-noi.js`, `App.jsx`**

`App.jsx`: `ModuleNav` đọc `PHAN_HE` từ `logic.js` (xoá hằng `MUC`, `LAM_DUOC` tại chỗ); thêm mục thứ 12 "Báo cáo" luôn mờ (`title="Chưa có trong đợt này"`); bỏ nút "Sa bàn". Màn nạp động: `const TongQuan = lazy(() => import('./man/TongQuan.jsx'))`, tương tự `DatDai`, bọc `Suspense` (đây là chỗ tạo chunk cho test Task 3).

- [ ] **Step 4: Sửa `src/xem/main.js`**

- Bỏ: chế độ Sa bàn (`apDungCheDo` nhánh sa-ban, `CO_DASHBOARD`, nút `#btn-dashboard`), thanh trên `.xm-top`, thẻ `#card`, toàn bộ xử lý khoá (`khoa`, `KHOA_RE`, `KHOA_HOLDER`, `khoaThat`, tiền tố `/3d/k/`, `preprocessURL`).
- `?du-an=` không có → mặc định `songkhoai`.
- `ghiUrl` chỉ giữ `phan-he`.
- Chọn nền (Vệ tinh / Sơ đồ) và thanh giờ chuyển vào góc dưới trái của lớp dashboard, cạnh dòng "Bản v… · dựng lúc …"; giữ nguyên `setNen`, `applyHour`.
- Dashboard dựng ngay khi `xem.ready`, khi `duRong(innerWidth)`; hẹp hơn thì hiện `#hep` và **không** gỡ cảnh 3D; lắng nghe `resize` để dựng/ẩn lớp React mà không gọi lại `load()`.
- Lỗi nạp (`failLoad`) hiện trong `#status` với câu theo mã lỗi của Task 2: `chua-dung-tile` → "Chưa có bản dựng 3D cho dự án này"; `thieu-ban-tile` → "Bản dựng 3D đang chỉ tới không còn trên máy chủ".
- `document.title` = `KCN Amata Sông Khoai — Digital Twin`.

- [ ] **Step 5: Sửa `du-an.json`**: `{ "ten": "KCN Amata Sông Khoai", "phu": "Quảng Yên, Quảng Ninh" }` (giữ các khoá khác nếu có).

- [ ] **Step 6: Chạy `npm test`** → PASS. Test đã chép nào dựa vào `docCheDo`, chế độ Sa bàn hay khoá xem (`xem-*.test.mjs`, `dashboard-*.test.mjs`): sửa theo hành vi mới; test chỉ kiểm phần đã xoá thì xoá test đó và ghi tên vào thông điệp commit.

- [ ] **Step 7: Chạy tay**

Run: `npm start`, mở `http://127.0.0.1:8080/`.
Expected: thấy cảnh 3D Sông Khoai, màn Tổng quan, menu 11 mục + "Báo cáo" (9 + 1 mờ), tiêu đề "KCN Amata Sông Khoai". `?phan-he=dat-dai` mở màn Đất đai; bấm một lô ra bảng thông tin.

- [ ] **Step 8: Commit** — `feat: trang một chế độ Dashboard, menu 11 phân hệ, bỏ Sa bàn và khoá xem`

---

### Task 5: E2E hai màn, các tình huống Review Focus, README

**Files:**
- Create: `tests/e2e/dashboard.mjs`, `README.md`
- Modify: `src/xem/main.js` (chỉ khi e2e lộ lỗi)

**Interfaces:**
- Consumes: `createServer` (Task 2), `build` (Task 3), `window.xem` (Task 4).
- Produces: `npm run test:e2e` thoát mã 0 khi mọi kiểm tra qua, mã 1 khi có `pageerror`, `console.error` hoặc kiểm tra hỏng; ảnh ở `tests/out/dashboard-*.png`. Không có `data/tiles/songkhoai/hien-hanh.json` → in "Bỏ qua" và thoát 0.

- [ ] **Step 1: Viết `tests/e2e/dashboard.mjs`**

Dựa trên `tests/e2e/xem-dashboard.mjs` của tinymap (cách mở Chromium với SwiftShader, `idle()`, `settle()`, bấm bằng `element.click()`, thay ô ảnh vệ tinh bằng PNG 1×1). Máy chủ: `createServer({ dataRoot: 'data', distRoot: 'dist' })` trên cổng 0, sau khi gọi `build()`. Kiểm:

```
A. 2520×1080, '/'                     → xem.ready; menu có 12 mục, 2 mục bấm được; tiêu đề 'KCN Amata Sông Khoai';
                                        chữ trên trang không chứa 'undefined', 'NaN', 'Phú An Tây'; có nhãn 'Dữ liệu minh hoạ'
                                        → chụp dashboard-tong-quan.png
B. '/?phan-he=dat-dai'                → bảng Quỹ đất có số; bấm thẻ lô trống đầu tiên → xem.cauNoi.get().loChon.ma khớp,
                                        camera đổi vị trí → chụp dashboard-dat-dai.png
C. '/?phan-he=khong-co', '/?phan-he=cap-nuoc' → màn Tổng quan, không lỗi                       (Review Focus 4)
D. chặn mọi yêu cầu arcgisonline (abort) → nền chuyển 'so-do', xem.error rỗng, không pageerror   (Review Focus 1)
E. đổi viewport 2520→1440→2520 khi đã chọn lô ở B → băng '#hep' hiện rồi ẩn; số tile đã nạp
   (xem.stats()) không về 0; loChon còn nguyên                                                  (Review Focus 5)
F. máy chủ thứ hai với dataRoot tạm: hien-hanh.json trỏ v99 không có → trang hiện câu
   'Bản dựng 3D đang chỉ tới không còn trên máy chủ', không trắng                                (Review Focus 2)
G. đo: thời gian tới xem.ready < 10 s (in ra; vượt thì cảnh báo, không tính hỏng vì SwiftShader chậm)
```

Tình huống D cho phép `console.error` của riêng lỗi mạng ô ảnh; mọi `console.error` khác vẫn tính hỏng.

- [ ] **Step 2: Chạy**

Run: `npx playwright install chromium` (một lần), rồi `npm run test:e2e`
Expected: bảng ✓ cho A–F, hai ảnh trong `tests/out/`. Kiểm hỏng → sửa ở `src/xem/main.js` hoặc `server/index.mjs`, chạy lại `npm test` và `npm run test:e2e`.

- [ ] **Step 3: Xem hai ảnh bằng mắt**, đặt cạnh `sample_html/01-TongQuan.html` và `02-DatDai.html`: bố cục panel cùng vị trí, không panel nào đè nhau, không chữ tràn.

- [ ] **Step 4: Viết `README.md`**

Nội dung: mục đích một đoạn; yêu cầu (Node ≥ 22, thư mục `data/` chép tay vì không nằm trong git); `npm install`, `npm start`, địa chỉ mở, tham số `?phan-he=`, `?nen=`; `npm test`, `npm run test:e2e`; biến môi trường `PORT`, `HOST`, `TWIN_DATA`; cảnh báo `HOST=0.0.0.0` mở cho cả mạng LAN và trang không có đăng nhập; trỏ tới spec và `MANG-SANG.md`; bảng 6 đợt với đợt 0 đánh dấu xong.

- [ ] **Step 5: Commit** — `test(e2e): hai màn Dashboard và các tình huống mất mạng, thiếu tile, đổi cỡ; README`

---

## Xong đợt 0 khi

- `npm test` và `npm run test:e2e` đều thoát mã 0.
- `npm start` rồi mở `/` thấy Sông Khoai 3D, hai màn chạy, menu đủ 11 phân hệ.
- Chủ dự án xem bản chạy và hai ảnh chụp, đồng ý chuyển sang viết kế hoạch đợt 1 (IFC → mạng ngầm, cao độ, bốn chế độ nhìn).
