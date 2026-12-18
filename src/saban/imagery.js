// Nền ẢNH VỆ TINH của sa bàn (Esri World Imagery) — lớp riêng của trang sa bàn, không dùng Basemap chung (một mức zoom, mờ dần,
// tối đa 160 ô — ở khu 8 × 5 km chỉ được z15, nhoè khi nhìn gần).
//   - nhiều tầng (imagery-plan.js): z13/z15 tĩnh quanh khu, z16–z18 động quanh điểm nhìn (z18 = mức cao nhất Esri có ở đây);
//   - ĐỤC hoàn toàn, không mờ dần trong khu; vẽ TRƯỚC mọi thứ (renderOrder âm), không ghi/không thử chiều sâu → không "đánh
//     nhau" chiều sâu với mặt đất/đường/sân của cảnh (nguyên nhân sọc trắng răng cưa ở mép khu khi ảnh nằm dưới nền 0,4 m và
//     camera ở xa ~8 km: sai số chiều sâu ~ vài mét). Tầng chi tiết vẽ sau tầng thô (renderOrder theo z).
//   - chiếu sáng như mái nhà (MeshStandard nhám, nhận bóng đổ): mặt phẳng nằm ngang có cùng hệ số sáng với mái bằng → mái lấy màu
//     từ ảnh (mau_mai) hiện ra đúng tông với ảnh xung quanh.
//   - ô đã tải giữ lại (tối đa MAX_DYN ô động, bỏ ô cũ nhất ngoài kế hoạch hiện tại); trình duyệt đệm HTTP (Esri max-age 1 ngày).
import * as THREE from 'three';
import { defaultLevels, planTiles, tx2lon, ty2lat } from './imagery-plan.js';

const MAX_DYN = 700;
const PARALLEL = 6;

// Giữ ô thô làm nền dự phòng, nhưng bỏ phần đã có ảnh chi tiết. Mỗi ô
// vẫn chỉ cần một lượt vẽ. Tầng 13 → 15 chia 4×4, các tầng kế tiếp 2×2.
function matAnh(t, proj) {
  const n = t.z === 13 ? 4 : t.z === 18 ? 1 : 2;
  const g = new THREE.PlaneGeometry(1, 1, n, n).rotateX(-Math.PI/2);
  for (let j=0; j<=n; j++) for (let i=0; i<=n; i++) {
    // Mọi mức dùng cùng kinh, vĩ độ ở đường biên, tránh khe hở khi phóng sát.
    const [x, y] = proj.toXY(tx2lon(t.x+i/n, t.z), ty2lat(t.y+j/n, t.z));
    g.attributes.position.setXYZ(j*(n+1)+i, x, 0, -y);
  }
  return g;
}

function capNhatPhu(s) {
  s.dirty = false;
  for (const r of s.tiles.values()) {
    if (!r.mesh) continue;
    // Khi lùi xa, giữ ô động trong bộ đệm. Chỉ ẩn nó nếu đã có ảnh
    // nền thay thế, kể cả lúc mất mạng hoặc chuyển góc nhìn rất nhanh.
    r.show = !r.dyn || s.want.has(r.key) || !s.tiles.get(r.coarse)?.mesh;
    r.cover = 0;
  }
  for (const r of s.tiles.values()) {
    if (!r.show || !r.parent) continue;
    const parent = s.tiles.get(r.parent);
    if (parent?.show) parent.cover |= r.bit;
  }
  for (const r of s.tiles.values()) {
    if (!r.mesh) continue;
    const g = r.mesh.geometry;
    if (r.last !== r.cover) {
      r.last = r.cover;
      const ix = g.index;
      let count = 0;
      for (let i=0; i<ix.count/6; i++) if (!(r.cover & (1 << i))) {
        ix.array.set(r.indices.subarray(6*i,6*i+6), count);
        count += 6;
      }
      ix.needsUpdate = true;
      g.setDrawRange(0, count);
    }
    r.mesh.visible = r.show && g.drawRange.count > 0;
  }
}

export function createImagery(stage) {
  const group = new THREE.Group();
  group.name = '_anh-ve-tinh';
  stage.scene.add(group);
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const maxAniso = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy?.() || 1);

  let st = null; // { provider, proj, levels, tiles: Map key → { mesh, dyn, used } , queue, inflight, token }
  let token = 0;
  const stats = { requested: 0, loaded: 0, failed: 0, maxZ: 0 };
  let lastKey = '', lastPlanAt = 0;
  let onError = null;
  // Báo lỗi nền (một lần cho mỗi lần show): 4 ô đầu đều hỏng (mất mạng từ đầu), hoặc LOI_LIEN_TIEP ô hỏng liền nhau sau khi đã
  // có ô tải được (mạng rớt giữa chừng). Lỗi lẻ tẻ xen giữa các ô tải được (máy chủ ảnh thiếu vài ô) không tính.
  const LOI_LIEN_TIEP = 8;
  let lienTiep = 0, daBao = false;

  function material(tex) {
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0, envMapIntensity: 0.9, depthWrite: false, depthTest: false });
    return m;
  }

  function clear() {
    token++;
    for (const t of st?.tiles.values() || []) {
      if (!t.mesh) continue; // ô đang tải dở (pending): chưa có mesh; bản tải về sau sẽ tự huỷ vì token đã đổi
      group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.map?.dispose(); t.mesh.material.dispose();
    }
    st = null;
    lastKey = '';
    lienTiep = 0; daBao = false;
    Object.assign(stats, { requested: 0, loaded: 0, failed: 0, maxZ: 0 });
  }

  /** provider: { url (mẫu {z}/{x}/{y}), maxZoom }; proj; siteBB: hộp khu (mét cục bộ). */
  function show(provider, proj, siteBB) {
    clear();
    const maxZ = provider.maxZoom ?? 18;
    st = { provider, proj, levels: defaultLevels(siteBB).filter(l => l.z <= maxZ), tiles: new Map(), queue: [], inflight: 0, token };
    update(true);
  }

  function viewOf() {
    const c = stage.controls.target, cam = stage.camera;
    const d = cam.isOrthographicCamera
      ? (cam.top - cam.bottom) / (cam.zoom * 2 * Math.tan(stage.persp.fov * Math.PI / 360))
      : cam.position.distanceTo(c);
    return { x: c.x, y: -c.z, d };
  }

  // Ảnh Esri chỉ tải ở phần mặt đất lọt khung nhìn, có vùng đệm cho thao tác kéo.
  // Giữ ô đã nạp trong bộ đệm hiện có để quay lại không phải tải lần nữa.
  const pv = new THREE.Matrix4(), frustum = new THREE.Frustum(), box = new THREE.Box3();
  function trongKhung(plan, d) {
    const cam = stage.camera;
    if (!cam.isCamera) return plan;
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const le = Math.max(30, d * .14);
    return plan.filter(t => {
      box.min.set(t.x0 - le, -1, -t.y1 - le);
      box.max.set(t.x1 + le, 1, -t.y0 + le);
      return frustum.intersectsBox(box);
    });
  }

  function pump() {
    if (!st) return;
    while (st.inflight < PARALLEL && st.queue.length) {
      const t = st.queue.shift();
      if (st.tiles.has(t.key)) continue;
      const tok = token, s = st;
      s.inflight++;
      stats.requested++;
      const url = s.provider.url.replaceAll('{z}', t.z).replaceAll('{x}', t.x).replaceAll('{y}', t.y);
      const n = t.z === 15 ? 4 : 2;
      const keyAt = z => [z,t.x >> (t.z-z),t.y >> (t.z-z)].join('/');
      s.tiles.set(t.key, { mesh: null, dyn: t.dyn, used: performance.now(), pending: true,
        key: t.key, coarse: t.dyn ? keyAt(15) : null, parent: t.z > 13 ? keyAt(t.z === 15 ? 13 : t.z-1) : null,
        bit: 1 << ((t.y % n)*n + t.x % n) });
      loader.load(url, tex => {
        s.inflight--;
        if (tok !== token) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        const g = matAnh(t, s.proj);
        const mesh = new THREE.Mesh(g, material(tex));
        mesh.name = 'Ảnh ' + t.key;
        mesh.receiveShadow = true;
        mesh.renderOrder = -100 + t.z; // thô trước, chi tiết sau; tất cả trước cảnh
        group.add(mesh);
        const rec = s.tiles.get(t.key);
        if (rec) {
          rec.mesh = mesh;
          rec.indices = g.index.array.slice();
          rec.pending = false;
          s.dirty = true;
        } else { group.remove(mesh); g.dispose(); mesh.material.dispose(); tex.dispose(); }
        stats.loaded++;
        lienTiep = 0;
        stats.maxZ = Math.max(stats.maxZ, t.z);
        pump();
      }, undefined, () => {
        s.inflight--;
        if (tok !== token) return;
        s.tiles.delete(t.key);
        stats.failed++;
        lienTiep++;
        if (!daBao && ((stats.loaded === 0 && stats.failed >= 4) || lienTiep >= LOI_LIEN_TIEP)) { daBao = true; onError?.(); }
        pump();
      });
    }
  }

  /** Gọi mỗi khung hình: điểm nhìn đổi đáng kể (≥ 15 % khoảng cách hoặc dời ≥ 8 % khoảng cách) → lập lại kế hoạch ô. */
  function update(force = false) {
    if (!st) return;
    const v = viewOf();
    const q = Math.max(20, v.d * 0.08);
    const cam = stage.camera;
    const key = [Math.round(v.x / q), Math.round(v.y / q), Math.round(Math.log(v.d) / 0.15),
      cam.type, cam.aspect, cam.left, cam.view?.offsetY, ...cam.quaternion?.toArray().map(x => Math.round(x * 32)) ?? []].join();
    const now = performance.now();
    if (!force && (key === lastKey || now - lastPlanAt < 250)) {
      if (st.dirty) capNhatPhu(st);
      return;
    }
    lastKey = key; lastPlanAt = now;
    const plan = trongKhung(planTiles(st.levels, v, st.proj), v.d);
    const want = new Set(plan.map(t => t.key));
    st.want = want;
    for (const k of want) { const r = st.tiles.get(k); if (r) r.used = now; }
    st.queue = plan.filter(t => !st.tiles.has(t.key));
    // giới hạn ô động: bỏ ô động cũ nhất không thuộc kế hoạch hiện tại
    const dyn = [...st.tiles.entries()].filter(([k, r]) => r.dyn && !r.pending && !want.has(k));
    const nDyn = [...st.tiles.values()].filter(r => r.dyn).length;
    if (nDyn > MAX_DYN) {
      dyn.sort((a, b) => a[1].used - b[1].used);
      for (const [k, r] of dyn.slice(0, nDyn - MAX_DYN)) {
        group.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.map?.dispose(); r.mesh.material.dispose(); st.tiles.delete(k);
      }
    }
    capNhatPhu(st);
    pump();
  }

  return {
    group, show, clear, update,
    get stats() { return { ...stats, tiles: st ? [...st.tiles.values()].filter(r => r.mesh).length : 0, queued: st?.queue.length ?? 0, inflight: st?.inflight ?? 0 }; },
    /** Ô đã tải của mức z (kiểm thử). */
    tilesAt: z => (st ? [...st.tiles.entries()].filter(([k, r]) => r.mesh && k.startsWith(z + '/')).length : 0),
    set onError(fn) { onError = fn; },
    get active() { return !!st; },
    dispose() { clear(); stage.scene.remove(group); },
  };
}
