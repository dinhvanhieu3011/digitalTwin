// Trình xem BIM 360° của khung BIM (KhungBim.jsx nạp bằng import() động → chunk riêng, không vào gói đầu). Chỉ vẽ khi khung mở (cảnh
// chính tạm dừng — Stage.tamDung). GLB BIM nén meshopt, KHÔNG có NORMAL (R9) → flatShading.
// MỘT WebGLRenderer cho cả phiên (cùng cảnh, môi trường PMREM, đèn có bóng, sàn): tạo ở lần mở đầu, mỗi lần mở chỉ gắn canvas vào vùng
// vẽ mới; đóng chỉ dừng vòng vẽ + gỡ canvas + dispose đồ của lần mở (camera, điều khiển, vật liệu bản sao, hình tự dựng, lưới, thước,
// nhãn). Shader đã biên dịch còn nóng → mở lại nhanh; không tạo / huỷ context WebGL mỗi lần.
// Bộ đệm gltf sống suốt phiên (mở lại nhanh): mỗi lần mở dùng bản sao cảnh + bản sao vật liệu (tô sáng / khung dây / cắt lớp không
// rò vào bộ đệm); hình học của bộ đệm dùng chung, không dispose.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { heSoCoGian, cacBoPhan, thongSoKhung, kichThuocOng, nhanThuoc, ktHienThi, SO_VONG_PHUT, tocDoTuXoay } from './bim-logic.js';

const NEN = '#2a2e33', CAM_CHON = '#ff7a45', MAU_THUOC = '#ffb38a', MAU_ONG = '#8f9aa6';
const FOV = 35;
const HUONG_NHIN = new THREE.Vector3(1, 0.62, 1.35).normalize(); // 3/4 từ trước-phải, nhìn hơi xuống
const HUONG_DEN = new THREE.Vector3(0.55, 1, 0.4).normalize();

/** Bộ đệm gltf theo url: Map<url, Promise<gltf>> — sống suốt phiên; lỗi → xoá để lần sau thử lại. */
const demGltf = new Map();
let boNap = null;
function napGltf(url) {
  let p = demGltf.get(url);
  if (!p) {
    boNap ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    p = boNap.loadAsync(url);
    p.catch(() => { if (demGltf.get(url) === p) demGltf.delete(url); });
    demGltf.set(url, p);
  }
  return p;
}

// ---------------- phần dùng chung cả phiên ----------------
let chung = null, soRendererDaTao = 0, chuHienTai = null;
/** Số WebGLRenderer khung BIM đã tạo trong phiên (kiểm thử: mở lại phải giữ 1). */
export const soRenderer = () => soRendererDaTao;
function layChung() {
  if (chung) return chung;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  soRendererDaTao++;
  renderer.setClearColor(NEN, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  const cv = renderer.domElement;
  cv.className = 'db-bim__cv';
  cv.style.width = '100%';
  cv.style.height = '100%';
  // context mất (trình duyệt thu hồi): lần mở sau dựng lại từ đầu
  cv.addEventListener('webglcontextlost', () => { if (chung?.renderer === renderer) chung = null; }, { once: true });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NEN);
  const pm = new THREE.PMREMGenerator(renderer);
  const phong = new RoomEnvironment();
  scene.environment = pm.fromScene(phong, 0.04).texture;
  pm.dispose();
  phong.dispose();
  scene.environmentIntensity = 0.9;

  const den = new THREE.DirectionalLight(0xffffff, 2.1);
  den.castShadow = true;
  den.shadow.mapSize.set(2048, 2048);
  den.shadow.bias = -0.0008;
  den.shadow.radius = 4; // PCF lọc rộng → bóng mềm
  scene.add(den, den.target);

  // sàn nhận bóng (chỉ bóng, trong suốt) — cỡ theo vật mỗi lần mở
  const san = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.25 }));
  san.receiveShadow = true;
  scene.add(san);
  chung = { renderer, cv, scene, den, san };
  return chung;
}

/**
 * @param {{ host: HTMLElement }} o — vùng vẽ (canvas + nhãn thước gắn vào đây; `data-san-sang="1"` khi vật đã hiện).
 */
export function taoKhungBim({ host }) {
  chuHienTai?.huy(); // một khung tại một thời điểm: khung cũ chưa đóng → trả renderer trước
  const { renderer, cv, scene, den, san } = layChung();
  host.appendChild(cv);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 100);
  const controls = new OrbitControls(camera, cv);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = tocDoTuXoay(SO_VONG_PHUT);
  controls.screenSpacePanning = true;

  let luoi = null, thuoc = null, vienCat = null;

  const matPhangCat = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const nhan = ['x', 'y', 'z'].map(tr => {
    const e = document.createElement('div');
    e.className = `db-bim__thuoc db-bim__thuoc--${tr}`;
    e.hidden = true;
    host.appendChild(e);
    return e;
  });

  /** Trạng thái lần mở hiện hành. */
  let vat = null; // { goc: Group, boPhan: Map<uuid, Object3D>, vatLieu: [{ m, goc }], soHuu: [geometry | material], hop: Box3 }
  let nha = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  let khungDay = false, ti = null, chon = null, phien = 0, choSanSang = false, daHuy = false;

  // ---------------- cỡ canvas: DPR ≤ 2, theo cỡ hiện trên màn (khung Dashboard bị scale) ----------------
  function doCo() {
    const r = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(doCo);
  ro.observe(host);
  window.addEventListener('resize', doCo);
  doCo();

  // ---------------- vật liệu ----------------
  function apVatLieu() {
    if (!vat) return;
    const chonO = chon ? vat.boPhan.get(chon) : null;
    const trongChon = new Set();
    chonO?.traverse(o => { if (o.material) for (const m of [].concat(o.material)) trongChon.add(m); });
    for (const { m, goc } of vat.vatLieu) {
      m.wireframe = khungDay;
      m.clippingPlanes = ti == null ? null : [matPhangCat];
      m.clipShadows = ti != null;
      const mo = !!chonO && !trongChon.has(m);
      m.transparent = mo || goc.transparent;
      m.opacity = mo ? 0.25 * goc.opacity : goc.opacity;
      m.depthWrite = mo ? false : goc.depthWrite;
      if (m.emissive) {
        if (chonO && trongChon.has(m)) { m.emissive.set(CAM_CHON); m.emissiveIntensity = 0.35; } else { m.emissive.copy(goc.emissive); m.emissiveIntensity = goc.emissiveIntensity; }
      }
      m.needsUpdate = true;
    }
  }
  /** Bản sao vật liệu riêng lần mở cho mọi mesh của `goc`, nhớ giá trị gốc. */
  function rieng(goc, soHuu) {
    const ds = [];
    goc.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const phang = !o.geometry?.attributes?.normal; // R9: GLB không có NORMAL → bề mặt phẳng từng tam giác
      const doi = m => {
        const c = m.clone();
        if (phang && 'flatShading' in c) c.flatShading = true;
        soHuu.push(c);
        ds.push({ m: c, goc: { transparent: c.transparent, opacity: c.opacity, depthWrite: c.depthWrite, emissive: c.emissive?.clone() ?? null, emissiveIntensity: c.emissiveIntensity ?? 1 } });
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(doi) : doi(o.material);
    });
    return ds;
  }

  // ---------------- dựng vật theo kiểu ----------------
  async function dungVat(nguon, { kt, dn, dai }) {
    const soHuu = [];
    let goc, coGian = false;
    if (nguon?.kieu === 'glb') {
      const gltf = await napGltf(nguon.url);
      goc = gltf.scene.clone(true);
      // gốc GLB: node mang tên loại, con = bộ phận; cảnh có đúng một node đó → lấy nó
      if (goc.children.length === 1 && goc.children[0].children.length) goc = goc.children[0];
      coGian = nguon.coGian !== false && !String(nguon.url).startsWith('/mo-hinh/'); // lô, mặt nước: GLB là chính đối tượng
    } else if (nguon?.kieu === 'ong') {
      const { banKinh, dai: L } = kichThuocOng({ dn, dai });
      const geo = new THREE.CylinderGeometry(banKinh, banKinh, L, 40, 1, false);
      geo.rotateZ(Math.PI / 2);
      geo.translate(0, banKinh, 0);
      const m = new THREE.MeshStandardMaterial({ color: MAU_ONG, metalness: 0.35, roughness: 0.45 });
      soHuu.push(geo, m);
      goc = new THREE.Group();
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = 'Ống';
      goc.add(mesh);
    } else if (nguon?.kieu === 'cay') {
      const { buildTrees } = await import('../../scene/builders.js');
      const ds = buildTrees([{ x: 0, y: 0, s: 1, kind: 'yard' }], 7, false); // [tán tròn, tán hai tầng, tán cao, thân]; một dáng có cây
      goc = new THREE.Group();
      ds.forEach((m, i) => {
        soHuu.push(m.geometry, m); // InstancedMesh.dispose(): bộ đệm instanceMatrix / instanceColor
        if (i === ds.length - 1) soHuu.push(m.material); // vật liệu tán dùng chung ba mesh, thân riêng
        else if (i === 0) soHuu.push(m.material);
        if (m.count === 0) return;
        m.name = i === ds.length - 1 ? 'Thân cây' : 'Tán cây';
        m.frustumCulled = false;
        m.computeBoundingBox();
        goc.add(m);
      });
      coGian = true;
    } else {
      throw new Error(nguon?.lyDo || 'Không có mô hình BIM');
    }
    const boc = new THREE.Group(); // bọc: co giãn + đặt tâm đáy về gốc toạ độ
    const model = new THREE.Group();
    model.add(goc);
    boc.add(model);
    const vatLieu = rieng(goc, soHuu);
    // hộp đo theo đỉnh thật (precise; InstancedMesh của cây vẫn theo hộp hình học)
    const hop = new THREE.Box3().setFromObject(boc, true);
    const kt0 = hop.getSize(new THREE.Vector3());
    if (coGian && ktHienThi(kt)) model.scale.set(...heSoCoGian(kt0.toArray(), kt));
    boc.updateMatrixWorld(true);
    hop.setFromObject(boc, true);
    const tam = hop.getCenter(new THREE.Vector3());
    model.position.set(-tam.x, -hop.min.y, -tam.z);
    boc.updateMatrixWorld(true);
    hop.setFromObject(boc, true);
    const boPhan = new Map();
    const ds = cacBoPhan(goc);
    for (const b of ds) boPhan.set(b.uuid, goc.children.find(c => c.uuid === b.uuid));
    return { goc: boc, boPhan, ds, vatLieu, soHuu, hop };
  }

  function boVat() {
    if (!vat) return;
    scene.remove(vat.goc);
    for (const x of vat.soHuu) x.dispose();
    vat = null;
  }

  // ---------------- khung: lưới, sàn, đèn, camera, thước theo cỡ vật ----------------
  function datKhung(hop) {
    const size = hop.getSize(new THREE.Vector3());
    const k = thongSoKhung(size.toArray(), { fov: FOV });
    if (luoi) { scene.remove(luoi); luoi.geometry.dispose(); luoi.material.dispose(); }
    luoi = new THREE.GridHelper(k.luoi.kichThuoc, k.luoi.soO, 0x6b737d, 0x454c54);
    luoi.material.transparent = true;
    luoi.material.opacity = 0.45;
    luoi.material.depthWrite = false;
    luoi.position.y = k.kichThuoc[1] * 0.0005;
    scene.add(luoi);
    san.scale.set(k.luoi.kichThuoc * 3, 1, k.luoi.kichThuoc * 3);

    const target = new THREE.Vector3(0, size.y * 0.5, 0);
    nha = { target, pos: target.clone().addScaledVector(HUONG_NHIN, k.camera.khoangCach) };
    camera.near = k.camera.gan;
    camera.far = k.camera.xa;
    camera.updateProjectionMatrix();
    controls.minDistance = k.quyDao.min;
    controls.maxDistance = k.quyDao.max;
    datLaiGoc();

    den.target.position.copy(target);
    den.position.copy(target).addScaledVector(HUONG_DEN, k.bong.khoangDen);
    const sc = den.shadow.camera;
    sc.left = -k.bong.nua; sc.right = k.bong.nua; sc.top = k.bong.nua; sc.bottom = -k.bong.nua;
    sc.near = Math.max(0.01, k.bong.khoangDen - k.bong.nua * 2.5);
    sc.far = k.bong.khoangDen + k.bong.nua * 2.5;
    sc.updateProjectionMatrix();

    if (thuoc) { scene.remove(thuoc); thuoc.geometry.dispose(); thuoc.material.dispose(); }
    thuoc = new THREE.Box3Helper(hop.clone(), MAU_THUOC);
    thuoc.material.transparent = true;
    thuoc.material.opacity = 0.7;
    scene.add(thuoc);

    if (vienCat) { scene.remove(vienCat); vienCat.geometry.dispose(); vienCat.material.dispose(); }
    const p = 0.02 * Math.max(size.x, size.z);
    vienCat = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(hop.min.x - p, 0, hop.min.z - p), new THREE.Vector3(hop.max.x + p, 0, hop.min.z - p),
      new THREE.Vector3(hop.max.x + p, 0, hop.max.z + p), new THREE.Vector3(hop.min.x - p, 0, hop.max.z + p),
    ]), new THREE.LineBasicMaterial({ color: CAM_CHON, toneMapped: false }));
    vienCat.visible = false;
    scene.add(vienCat);
  }

  function datCatNoiBo() {
    if (!vat) return;
    const y = vat.hop.min.y + (vat.hop.max.y - vat.hop.min.y) * (ti ?? 1);
    matPhangCat.constant = y; // giữ phần y ≤ mặt cắt
    if (vienCat) { vienCat.visible = ti != null; vienCat.position.y = y; }
  }

  // ---------------- nhãn thước: ba cạnh gần camera của hộp bao ----------------
  const _v = new THREE.Vector3();
  function datNhan() {
    if (!vat || !thuoc) { for (const e of nhan) e.hidden = true; return; }
    const b = vat.hop, w = host.clientWidth, h = host.clientHeight;
    const cx = camera.position.x >= 0 ? b.max.x : b.min.x, cz = camera.position.z >= 0 ? b.max.z : b.min.z;
    const mx = (b.min.x + b.max.x) / 2, my = (b.min.y + b.max.y) / 2, mz = (b.min.z + b.max.z) / 2;
    const diem = [[mx, b.min.y, cz], [cx, b.min.y, mz], [cx, my, cz]];
    nhan.forEach((e, i) => {
      if (!e.textContent) { e.hidden = true; return; }
      _v.set(...diem[i]).project(camera);
      const an = _v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05;
      e.hidden = an;
      if (!an) e.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * h}px) translate(-50%, -50%)`;
    });
  }

  // ---------------- vòng vẽ riêng (chỉ khi khung mở) ----------------
  let truoc = performance.now();
  function ve(now = performance.now()) {
    const dt = Math.min(0.1, Math.max(0, (now - truoc) / 1000));
    truoc = now;
    controls.update(dt);
    renderer.render(scene, camera);
    datNhan();
    if (choSanSang && vat) { choSanSang = false; host.dataset.sanSang = '1'; }
  }
  renderer.setAnimationLoop(ve);
  const viec = {};
  chuHienTai = viec;

  function datLaiGoc() {
    camera.position.copy(nha.pos);
    controls.target.copy(nha.target);
    camera.lookAt(nha.target);
    controls.update(0);
  }

  Object.assign(viec, {
    /**
     * Mở vật: `nguon` = bimCua(...); `kt` = chiTiet.kt (IFC [x, y, z lên]) — vắng (công trình lớn trên lô) hoặc `nguon.coGian` = false
     * (mặt nước) → không co giãn; thước theo hộp bao đã vẽ, ghi số `kt` khi hộp khớp `kt` (nhanThuoc); `dn`, `dai` cho kiểu ống (dai = chiều dài thật, hiện trên nhãn). → { boPhan: [{ ten, uuid }] }.
     */
    async mo({ nguon, kt, dn, dai } = {}) {
      if (daHuy) return { boPhan: [] };
      const ma = ++phien;
      delete host.dataset.sanSang;
      const moi = await dungVat(nguon, { kt, dn, dai });
      if (daHuy || ma !== phien) { for (const x of moi.soHuu) x.dispose(); return { boPhan: [] }; }
      boVat();
      vat = moi;
      chon = null;
      scene.add(vat.goc);
      datKhung(vat.hop);
      const n = nhanThuoc({ kieu: nguon.kieu === 'ong' ? 'ong' : 'glb', kt, hop: vat.hop.getSize(new THREE.Vector3()).toArray(), dn, dai });
      nhan[0].textContent = n.x ?? '';
      nhan[1].textContent = n.y ?? '';
      nhan[2].textContent = n.z ?? '';
      apVatLieu();
      datCatNoiBo();
      choSanSang = true;
      return { boPhan: vat.ds, thuoc: n.tong };
    },
    /** Làm nổi bộ phận (các phần khác mờ 0,25, phần chọn phát sáng cam); null → bỏ. */
    chonBoPhan(uuid) { chon = uuid && vat?.boPhan.has(uuid) ? uuid : null; apVatLieu(); },
    datKhungDay(bat) { khungDay = !!bat; apVatLieu(); },
    /** Cắt lớp ngang: ti 0 = đáy, 1 = đỉnh (giữ phần dưới mặt cắt); null → tắt. */
    datCat(t) {
      const moi = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : null;
      const doiBat = (moi == null) !== (ti == null);
      ti = moi;
      if (doiBat) apVatLieu(); // bật / tắt cắt: đổi clippingPlanes (biên dịch lại shader); kéo thanh trượt: chỉ dời mặt phẳng
      datCatNoiBo();
    },
    datTuXoay(bat) { controls.autoRotate = !!bat; },
    datLaiGoc,
    /** Đóng lần mở này: dừng vòng vẽ, gỡ canvas, dispose đồ của lần mở. Renderer / cảnh / môi trường / đèn dùng chung giữ lại. */
    huy() {
      if (daHuy) return;
      daHuy = true;
      if (chuHienTai === viec) { chuHienTai = null; renderer.setAnimationLoop(null); }
      ro.disconnect();
      window.removeEventListener('resize', doCo);
      controls.dispose();
      boVat();
      for (const o of [luoi, thuoc, vienCat]) { if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } }
      if (cv.parentNode === host) cv.remove();
      for (const e of nhan) e.remove();
      delete host.dataset.sanSang;
    },
  });
  return viec;
}
