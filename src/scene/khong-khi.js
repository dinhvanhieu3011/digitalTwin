// Ánh sáng và không khí của sân khấu 3D (task 10, phong cách "giống ảnh thật"): hằng số và hàm thuần, stage.js dùng.

/** Trần devicePixelRatio của renderer: màn Retina (dpr 2, máy trình bày M1 Pro) vẽ ở 1,5 — mượt hơn, mắt gần như không thấy khác. */
export const TI_LE_DIEM_ANH_TOI_DA = 1.5;

/** devicePixelRatio → tỉ lệ điểm ảnh của renderer (kẹp ở TI_LE_DIEM_ANH_TOI_DA; thiếu / sai → 1). */
export function tiLeDiemAnh(dpr) {
  const v = Number(dpr);
  return Number.isFinite(v) && v > 0 ? Math.min(v, TI_LE_DIEM_ANH_TOI_DA) : 1;
}

/** Giờ mặc định của trang xem: 8:30 sáng — nắng xiên, bóng dài vừa phải. */
export const GIO_MAC_DINH = 8.5;

/** Bán kính lọc bóng (shadow.radius, điểm ảnh bản đồ bóng): PCF của three 0.186 lấy mẫu đĩa Vogel theo bán kính này → bóng mềm. */
export const BONG_MEM = 3;

/**
 * Sương xa (THREE.Fog tuyến tính) theo bán kính khu R (m) và độ mây `cloud` (0–0,75): bắt đầu ngoài khu, chân trời hoà vào trời.
 * soDo: nền Sơ đồ (không ảnh vệ tinh) — sương theo khoảng cách camera `dist`, gần hơn: mép khu không lơ lửng trên mặt trống, đất
 * xa nhạt vào trời. → { near, far } (m).
 */
export function khoangSuong(R, cloud = 0, { soDo = false, dist = 0 } = {}) {
  const c = Math.max(0, Math.min(1, cloud || 0));
  // Sơ đồ: theo khoảng cách camera `dist` (m) — không có ảnh vệ tinh làm chân trời, mặt đất ngoài khu phải nhạt dần vào trời
  if (soDo) return { near: dist + R * (0.5 - c * 0.1), far: dist + R * (2.6 - c * 0.9) };
  return { near: R * (1.8 - c * 0.6), far: R * (6.5 - c * 3) };
}

/** Màu mặt đất ngoài ranh khu ở nền Sơ đồ: xanh xám trầm như đồng ruộng nhìn xa (không còn mặt be trống). */
export const MAU_NEN_NGOAI_SO_DO = '#243f50';

/**
 * Khung bóng đổ của mặt trời (OrthographicCamera vuông) theo tầm nhìn: nửa cạnh ≈ 1,4 × khoảng cách camera (tối thiểu 150 m, tối đa
 * phủ cả khu 1,15 R), lượng tử theo bậc 12 % để cuộn nhẹ không đổi khung; tâm = điểm nhìn bắt lưới điểm ảnh bóng. Ở tầm 400 m một
 * điểm ảnh bóng ≈ 0,26 m (bản đồ 4096) thay vì ≈ 1,9 m khi khung phủ cả khu → bóng cây, mép nhà rõ, lọc PCF làm mềm.
 * bias (đơn vị sâu [0, 1] của khung) ≈ 0,15 m; normalBias (m) = 1,5 điểm ảnh bóng.
 * → { half, texel, tam: [x, z] (toạ độ cảnh), dSun (khoảng cách mặt trời tới tâm), near, far, bias, normalBias }.
 */
export function khungBong({ dist, R, mapSize = 4096, tam = [0, 0] }) {
  const max = R * 1.15, min = 150;
  let half = Math.max(min, (Number.isFinite(dist) ? dist : max) * 1.4);
  half = half >= max ? max : Math.min(max, min * Math.pow(1.12, Math.ceil(Math.log(half / min) / Math.log(1.12) - 1e-9)));
  const texel = (2 * half) / mapSize;
  const snap = v => Math.round(v / texel) * texel;
  const dSun = Math.max(half * 2, 800);
  const near = 1, far = dSun + half * 2.5;
  return { half, texel, tam: [snap(tam[0]), snap(tam[1])], dSun, near, far, bias: -0.15 / (far - near), normalBias: 1.5 * texel };
}

/**
 * Cường độ đèn ban ngày: mặt trời / bán cầu / môi trường. Trước task 10: 2,6 / 1,05 / 0,55 — ánh sáng tán xạ quá mạnh nên bóng đổ
 * gần như không thấy (vùng bóng chỉ tối hơn ~10 %; phần lớn do môi trường RoomEnvironment). Nay vùng bóng ≈ 0,63 × vùng nắng như ảnh chụp; trang xem cân phơi sáng lúc trưa
 * (exposure.js) nên độ sáng chung giữ nguyên.
 */
export const NANG = Object.freeze({ mat: 3.15, banCau: 0.53, moiTruong: 0.085 });

/**
 * Bóng cây theo tầm nhìn (hiệu năng): ~20.000 cây × 2–3 mesh instancing nhân đôi lệnh vẽ và tam giác của lượt vẽ bóng. Mesh cây
 * (vật liệu cay) mang thêm lớp LOP_CAY; stage.js chỉ để chúng đổ bóng khi khung bóng hẹp (nhìn gần) — xa thì một bóng cây
 * nhỏ hơn một điểm ảnh bóng, bỏ đi không ai thấy.
 */
export const LOP_CAY = 1;
export const NUA_KHUNG_BONG_CAY = 2000; // m
export const bongCay = half => half <= NUA_KHUNG_BONG_CAY;

/**
 * Sổ mesh cây (bóng theo tầm nhìn): mesh cây đăng ký khi tile nạp (adopt), bỏ đăng ký khi tile dỡ. `dat(bat)` đặt castShadow cho MỌI
 * mesh đã đăng ký — kể cả mesh của tile đang ẩn mà TilesRenderer đã tách khỏi cảnh (duyệt cảnh sẽ sót chúng). Mesh mới đăng ký nhận
 * trạng thái hiện hành. → { dangKy(mesh), boDangKy(mesh), dat(bat) → true nếu đổi, bat, soLuong }.
 */
export function taoSoCay() {
  const ds = new Map();
  let bat = true;
  return {
    dangKy(m, doiTan, huy) {
      ds.set(m, { doiTan, huy });
      m.castShadow = bat;
      doiTan?.(bat);
    },
    boDangKy(m) { ds.get(m)?.huy?.(); ds.delete(m); },
    dat(v) {
      v = !!v;
      if (v === bat) return false;
      bat = v;
      for (const [m, { doiTan }] of ds) { m.castShadow = v; doiTan?.(v); }
      return true;
    },
    get bat() { return bat; },
    get soLuong() { return ds.size; },
  };
}
