# Lấp 17 lô xây dựng trống — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mọi lô xây dựng (CN, HT, CC) đều có công trình 3D; 17 lô đang trống được đặt mô hình khớp lô, có ghi chú hiện trạng.

**Architecture:** Mang (chép, không sửa nguồn) đường ống "mẫu khớp lô" của tinymap — `fit-template.mjs` / `fit-template-lib.mjs` (cắt
mẫu GLB theo lô: lõi giữ nguyên, sân / rào / cây / đường nội bộ dựng lại theo lô, mặt tiền ra đường) — sang
`scripts/lap-lo/`. Một script mới ghi thẳng vào `data/` (không qua HTTP): sinh GLB khớp lô, thêm mẫu vào `mo-hinh/thu-vien.json`,
thêm chỗ đặt vào `du-an/<id>/cong-trinh.json` (rev tăng), bổ sung `hienTrang` vào bảng công trình đặc biệt; rồi dựng tile.
Thẻ thông tin lô hiện "Hiện trạng" cho lô minh hoạ.

**Tech Stack:** Node ≥ 22, @gltf-transform 4.5.1, meshoptimizer, polygon-clipping, three 0.186.1.

**Spec:** `docs/superpowers/specs/2026-12-11-digital-twin-song-khoai-design.md` — mục **7.11** (binding, thêm ở Task 1), 7.8, 7.10.

## Global Constraints

- `E:/Work/tinymap` chỉ đọc. `data/` không vào git; trước khi ghi `cong-trinh.json` / `thu-vien.json` phải chép bản lưu
  `*.bak-2026-12-14.json` (không ghi đè bản lưu đã có); dựng tile luôn `--giu 30`; không xoá bản cũ.
- Định dạng chỗ đặt giống 60 xưởng mẫu: `{ id, moHinh, ten: "<mẫu gốc> — <mã lô>", trangThai: 'da-dat', lon, lat, z, xoay: 0, tiLe: 1,
  lo: [loId], thuocTinh: { nguon: 'demo-tu-dong', quyTac, thayLo: true, lo: <mã>, mau_goc, xoay_mau, tiLe_mau, day, hienTrang } }`.
  Mẫu thư viện: `{ id, ten, loai: 'cong-trinh', file: <sha256>.glb, anh, bbox, heSo: 1, dungLuong, nodes, tris, ngayNhap, ghiChu }`,
  tệp GLB lưu ở `data/mo-hinh/<sha256>.glb`.
- `hienTrang` ∈ `da-san-lap` (đất đã san lấp, trống) | `chua-gpmb` (đầm nuôi / làng / rừng — chưa giải phóng mặt bằng).
- 17 lô và hiện trạng (đã xem ảnh vệ tinh, 2026-12-14):
  - `da-san-lap`: CN-L-03, CN-L-04, CN-M-03, CN-M-07, CN-S-09, CN-S-10, CN-S-11, CN-S-12
  - `chua-gpmb`: CN-XL-01, CN-XL-02, CN-XL-03, CN-XL-04, CN-L-01, HT-03, HT-05, CC-02, CC-03
- Mẫu: lô CN → "Xưởng mẫu <hạng theo mã>", không vừa thì hạng nhỏ hơn (như tinymap `factoryClassesFor`); HT-03 → "Trạm bơm nước thô";
  HT-05 → "Trạm cấp nước sạch"; CC-02, CC-03 → "Nhà điều hành Amata" (khối dịch vụ). Không vừa ở tỉ lệ ≥ 0,5 → báo lô đó, không bỏ im lặng.
- Lô lớn (CN-XL-01, CN-XL-02 chỉ lấp 59–63 % hình chữ nhật bao): một GLB khớp lô là đủ; không cần nhiều xưởng mỗi lô.
- Commit theo đường dẫn rõ ràng; message kết thúc `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Không push, không merge.

## Review Focus

1. Chạy lại script lần hai không được nhân đôi chỗ đặt / mẫu (tất định, bỏ qua lô đã có chỗ đặt). Test ở Task 2.
2. Không đụng 83 chỗ đặt và 98 mẫu hiện có (so sánh trước/sau). Test ở Task 2.
3. Công trình đặt trên lô được nâng theo cao độ lô (caoDoLo) như các xưởng khác — kiểm trên ảnh. Task 3.
4. Thẻ "Hiện trạng" chỉ hiện cho lô có `hienTrang`; lô khác không đổi. Test ở Task 3.
5. Nhãn công trình đặc biệt cho HT-03/HT-05/CC-02/CC-03 giữ tên trong bảng (chủ dự án sửa được), không đổi sang tên mẫu. Task 3.

---

### Task 1: Mang đường ống khớp lô + spec 7.11

**Files:**
- Create: `scripts/lap-lo/fit-template.mjs`, `scripts/lap-lo/fit-template-lib.mjs` (chép từ `E:/Work/tinymap/tinymap/scripts/saban/`,
  sửa import cho đúng đường dẫn repo này; phụ thuộc `orientedRectOf` của `auto-fill-lib.mjs` → chép riêng hàm cần thiết vào
  `scripts/lap-lo/hinh-hoc.mjs`, không chép cả auto-fill), `tests/lap-lo-fit-template.test.mjs` (chép / thích nghi
  `E:/Work/tinymap/tinymap/tests/fit-template.test.mjs`)
- Modify: spec — thêm mục 7.11 (nội dung: Goal + Global Constraints của kế hoạch này, "chủ dự án chọn C rồi 'đặt công trình cho cả 17 lô', 2026-12-14")

- [ ] Kiểm `src/saban/duong-noi-bo.js` của repo này có đủ `planInternalRoad`, `vergeTrees`, `yardTrees`, `inMp`, `ringWidthOf` (có). Thiếu hàm nào → chép từ tinymap, ghi rõ trong báo cáo.
- [ ] Chép, sửa import; chạy test chép sang → PASS (10 test của tinymap, thích nghi đường dẫn fixture; fixture GLB nhỏ dựng trong test như bản gốc).
- [ ] Commit `feat(lap-lo): mang đường ống khớp mẫu GLB theo lô từ tinymap; spec 7.11`.

### Task 2: Script lấp lô trống

**Files:**
- Create: `scripts/lap-lo/lap-lo-trong.mjs` (CLI `--du-an <id> [--data data] [--chay-thu]`), `scripts/lap-lo/ke-hoach.mjs` (hàm thuần), `tests/lap-lo-ke-hoach.test.mjs`

**Interfaces:**
- `keHoachLapLo(canh, thuVien, { hienTrang }) → [{ ma, loId, tries: [tên mẫu…], hienTrang, quyTac }]` — chỉ lô `phanLop` ∈
  `loXayDung` của `du-an.json` không có chỗ đặt nào (`thuocTinh.lo === ma` hoặc `lo` chứa loId); thứ tự theo mã.
- `ganVaoDuLieu({ congTrinh, thuVien }, ketQua) → { congTrinh', thuVien' }` — thuần, chỉ thêm.

- [ ] Test hỏng: kế hoạch đúng 17 lô trên dữ liệu giả lập 20 lô (3 đã có chỗ đặt); `tries` CN theo hạng giảm dần; HT/CC theo bảng
  Global Constraints; `hienTrang` theo danh sách; chạy lại với dữ liệu đã gắn → kế hoạch rỗng; `ganVaoDuLieu` giữ nguyên mọi mục cũ
  (deepEqual phần đầu) và thêm đúng n mục.
- [ ] Cài đặt; CLI: bản lưu `.bak-2026-12-14`, sinh GLB bằng `fitTemplateGlb` (Task 1), lưu `data/mo-hinh/<sha256>.glb`, ảnh `anh`
  dùng lại ảnh của mẫu gốc, `rev` của hai tệp tăng 1, ghi nguyên tử. `--chay-thu`: in kế hoạch + kết quả khớp, không ghi.
  In bảng tóm tắt: lô, mẫu, xoay, tỉ lệ, hiện trạng, lý do nếu bỏ.
- [ ] Chạy thật cho `songkhoai`; kỳ vọng 17 lô có chỗ đặt (lô nào không khớp → báo, kế hoạch dự phòng: thử mẫu nhỏ hơn / tỉ lệ 0,5).
- [ ] Commit `feat(lap-lo): script lấp lô xây dựng trống bằng mẫu khớp lô, ghi hiện trạng`.

### Task 3: Hiện trạng trên thẻ lô + bảng, dựng tile, chụp

**Files:**
- Modify: `server/tiles/cong-trinh-dac-biet.mjs` (cột `hienTrang` tuỳ chọn, đọc từ chỗ đặt), `src/xem/dashboard/dat-dai.js`
  (`dongThongTinLo`: nhóm "Hiện trạng" với dòng "Công trình: minh hoạ theo quy hoạch" và "Mặt bằng: đã san lấp | chưa giải phóng mặt bằng"
  khi lô có `hienTrang` — nguồn: tệp `<bản>/hien-trang-lo.json` do publish ghi từ chỗ đặt `{ <mã>: hienTrang }`), `server/tiles/publish.mjs`,
  tests tương ứng, `Readme.Md`, spec mục 9.

- [ ] Test hỏng: `dongThongTinLo` với lô có hiện trạng → có nhóm "Hiện trạng" đúng chữ; lô không có → như cũ; publish ghi `hien-trang-lo.json` (17 mục trên dữ liệu thật).
- [ ] Cài đặt; regenerate bảng công trình đặc biệt **giữ tên đã có** (CLI không ghi đè; thêm trường `hienTrang` cho 4 lô HT/CC bằng cập nhật có chọn lọc, không `--ghi-de`).
- [ ] Dựng `node server/tiles/worker.mjs --du-an songkhoai --giu 30`; `npm test`; `npm run build`; `npm run test:e2e`; `node scripts/do-giao-thong/kiem.mjs`; đo `node scripts/do-hieu-nang/fps3.mjs` (so với v42: 26,1 / 26,8 fps toàn cảnh).
- [ ] Chụp nghiêng (pitch 50) và nhìn xuống 6 lô: CN-XL-01, CN-XL-03, CN-L-03, CN-S-11, HT-03, CC-02 → `tests/out/lap-lo-*.png`; xem từng ảnh: công trình nằm trong lô, mặt tiền ra đường, không chìm dưới đất, không đè đường / hào.
- [ ] Commit `feat(lap-lo): hiện trạng lô minh hoạ trên thẻ lô; tile v<N>`.
