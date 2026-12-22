// Sân khấu 3D dùng chung: renderer, camera, điều khiển, ánh sáng theo giờ, trời/sương, mưa, bay máy quay, vòng khung hình, xuất ảnh.
// Không phụ thuộc OSM/giao thông/nhà: trang nào cũng dựng cảnh riêng trên đó (World cho trang OSM, sa bàn cho trang lô).
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { U } from './materials.js';
import { sunPosition } from './sun.js';
import { Basemap } from './basemap.js';
import { luoiNen } from './be-mat.js';
import { tiLeDiemAnh, BONG_MEM, khoangSuong, khungBong, MAU_NEN_NGOAI_SO_DO, NANG, bongCay, taoSoCay } from './khong-khi.js';
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lâu nhất giữ khung cũ để chờ biên dịch shader (ms), xem giuKhungCu. */
const CHO_SHADER = 6000;
/** Trong lúc ô đang nạp dồn dập, bản đồ bóng chỉ vẽ lại tối đa mỗi quãng này (ms): mỗi lần vẽ lại tốn gần bằng một khung hình. */
const CACH_BONG = 250;
/** Mặt đổ bóng ứng với mặt vẽ, như WebGLShadowMap của three.js. */
const MAT_BONG = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

export class Stage {
  constructor(host, { onFrame, environment } = {}) {
    this.host = host;
    this.onFrame = onFrame;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(tiLeDiemAnh(window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98; // task 10: mái sáng không cháy trắng
    this.renderer.setClearColor(0x000000, 0);
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // môi trường phản chiếu (kính, kim loại) + sương xa cho chiều sâu như ảnh phối cảnh
    if (environment) {
      this.scene.environment = environment;
    } else {
      const pm = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.scene.environment = pm.fromScene(room, 0.04, 0.1, 100, { size: 64 }).texture;
      room.dispose();
      pm.dispose();
    }
    this.scene.environmentIntensity = 0.55;
    this.scene.fog = new THREE.Fog(0xd9ecfb, 3000, 12000);
    this.persp = new THREE.PerspectiveCamera(34, 1, 1, 20000);
    this.ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, -5000, 20000);
    this.camera = this.persp;
    this.persp.position.set(600, 600, 600);

    this.controls = new MapControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = 1.38;
    this.controls.minDistance = 25;
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    this._dangKeo = false;
    this._hangDich = new Set();
    this._choHien = [];
    this._giuTu = this._giu = null;
    this._mauBong = new Map(); // kiểu đổ bóng → vật liệu mẫu, xem _vatBong
    this._choBong = [];
    this._bongLuc = -Infinity;
    this._bongHen = false;
    /** Trả true khi ô đang nạp dồn dập: giãn nhịp vẽ lại bóng. */
    this.dangNap = null;
    /** Trả true thì chưa vẽ khung này (ảnh chờ còn che kín cảnh). */
    this.chuaCanVe = null;
    this.controls.addEventListener('start', () => { this._dangKeo = true; });
    this.controls.addEventListener('end', () => { this._dangKeo = false; });

    // ánh sáng
    this.hemi = new THREE.HemisphereLight(0xdbe9ff, 0x8a7d66, 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = true;
    this._bongBat = true; // false: tắt đổ bóng (chế độ Ngầm); setTime vẫn tự tắt ban đêm
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.6;
    this.sun.shadow.radius = BONG_MEM; // PCF (đĩa Vogel) với bán kính lọc → bóng mềm, không răng cưa ở tầm 400 m
    this.scene.add(this.sun, this.sun.target);
    this.moon = new THREE.DirectionalLight(0x9db4ff, 0.0);
    this.moon.position.set(-300, 500, 200);
    this.scene.add(this.moon);

    this.model = new THREE.Group();
    this.scene.add(this.model);
    this.basemap = new Basemap(this.scene);
    this.radius = 400;
    this.nang = { ...NANG }; // cường độ đèn ban ngày (khong-khi.js)
    this.soCay = taoSoCay(); // mesh cây (adopt.js đăng ký khi tile nạp, main.js bỏ khi dỡ): bóng cây theo tầm nhìn
    this.soDo = false;
    this.style = 'default';
    this.weather = { kind: 'clear', cloud: 0 };
    this._last = performance.now();
    this._initRain();

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Bán kính khu R (m): tầm xa camera, khung bóng đổ, giới hạn lùi xa, hộp mưa. */
  setBounds(R) {
    this.radius = R;
    this.persp.far = Math.max(20000, R * 14); this.persp.updateProjectionMatrix();
    this.ortho.near = -R * 10; this.ortho.far = R * 20;

    // khung bóng đổ: theo tầm nhìn, đặt lại mỗi khung hình (_datKhungBong)
    this._khungBong = null;
    this.sun.shadow.mapSize.set(R > 900 ? 4096 : 3072, R > 900 ? 4096 : 3072);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }

    this.controls.maxDistance = R * 6;
    this._rainBox(R);
  }

  // ---------------- thời gian, thời tiết ----------------
  /** t: { utcMs, lat, lon, hour (giờ địa phương thập phân) } */
  setTime(t) {
    this._lastTime = t;
    const { altitude, bearing } = sunPosition(t.utcMs, t.lat, t.lon);
    const sinA = Math.sin(altitude);
    const night = 1 - ss(-0.1, 0.05, sinA);
    const low = 1 - ss(0.05, 0.45, sinA); // nắng chiều/sáng sớm
    U.uNight.value = night;

    const cloud = this.weather.kind === 'rain' || this.weather.kind === 'storm' ? 0.75 : Math.min(1, (this.weather.cloud || 0) / 100) * 0.6;
    const az = bearing * Math.PI / 180;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(altitude), Math.max(0.05, Math.sin(altitude)), -Math.cos(az) * Math.cos(altitude)).normalize();
    const R = this.radius;
    this._sunDir = dir;
    this._khungBong = null;
    this._datKhungBong();
    this.sun.intensity = this.nang.mat * ss(-0.02, 0.25, sinA) * (1 - cloud * 0.75);
    this.sun.color.setRGB(1, lerp(0.96, 0.62, low), lerp(0.89, 0.4, low));
    this.sun.castShadow = this.sun.intensity > 0.05 && this._bongBat;
    this.moon.intensity = 0.32 * night;
    this.hemi.intensity = lerp(this.nang.banCau, 0.3, night) * (1 - cloud * 0.15) * (1 + cloud * 0.8); // mây: bớt nắng, thêm sáng tán xạ
    this.hemi.color.setRGB(lerp(0.88, 0.26, night), lerp(0.91, 0.34, night), lerp(0.96, 0.78, night));
    this.hemi.groundColor.setRGB(lerp(0.55, 0.06, night), lerp(0.5, 0.06, night), lerp(0.42, 0.14, night));
    U.uRain.value = this.weather.kind === 'rain' || this.weather.kind === 'storm' ? 1 : 0;

    // nền trời (gradient CSS sau canvas trong suốt)
    const top = new THREE.Color(), bot = new THREE.Color();
    const day = [new THREE.Color('#8ec3f0'), new THREE.Color('#d9ecfb')];
    const dusk = [new THREE.Color('#3f4f8f'), new THREE.Color('#f2a36f')];
    const nt = [new THREE.Color('#06113a'), new THREE.Color('#123175')];
    const grey = [new THREE.Color('#8d99a8'), new THREE.Color('#c9d0d8')];
    top.copy(day[0]).lerp(grey[0], cloud).lerp(dusk[0], low * (1 - night)).lerp(nt[0], night);
    bot.copy(day[1]).lerp(grey[1], cloud).lerp(dusk[1], low * (1 - night)).lerp(nt[1], night);
    this._troi = { tren: '#'+top.getHexString(), duoi: '#'+bot.getHexString(), chan: bot,
      xa: this.soDo ? bot.clone().lerp(new THREE.Color('#365b75'), .85) : bot };
    this._cloud = cloud;
    this._datSuong();
    if (this._nenNgoai) this._nenNgoai.material.color.set(MAU_NEN_NGOAI_SO_DO).multiplyScalar(lerp(1, 0.18, night));
    this.scene.environmentIntensity = lerp(this.nang.moiTruong, 0.08, night);
    return { altitudeDeg: altitude * 180 / Math.PI, bearing, night };
  }

  /**
   * Khung bóng đổ theo tầm nhìn (task 10, khong-khi.js khungBong): gần thì hẹp → bóng cây / mép nhà rõ, xa thì phủ cả khu. Tâm khung
   * = điểm nhìn bắt lưới điểm ảnh bóng TRONG HỆ ÁNH SÁNG (bóng không nhấp nháy khi kéo); bias theo độ sâu thật của khung.
   */
  _datKhungBong() {
    const dir = this._sunDir;
    if (!dir) return;
    const c = this.controls, t = c.target;
    const dist = this._topDown ? this._khoangCachTuongDuong() : this.camera.position.distanceTo(t);
    // hệ ánh sáng (như lookAt: z = dir, x = up × z, y = z × x)
    const z = dir, x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const u = t.dot(x), v = t.dot(y);
    const k = khungBong({ dist, R: this.radius, mapSize: this.sun.shadow.mapSize.x, tam: [u, v] });
    // Không dời nguồn sáng theo từng điểm ảnh khi lia. So với tâm đã vẽ
    // (không cộng dồn sai số). setTime và setBounds đặt lại _khungBong.
    const cu = this._khungBong;
    if (cu && cu.half === k.half && cu.tam.distanceToSquared(t) < (.09*k.half)**2) return;
    this._khungBong = { half: k.half, tam: t.clone() };
    this.sun.shadow.needsUpdate = true;
    const tam = t.clone().addScaledVector(x, k.tam[0] - u).addScaledVector(y, k.tam[1] - v);
    const sc = this.sun.shadow.camera;
    // cây đổ bóng khi khung bóng hẹp; xa: bóng cây nhỏ hơn điểm ảnh bóng, bỏ khỏi lượt vẽ bóng. three lọc lượt bóng theo lớp của camera
    // VẼ (không phải camera bóng) nên đổi castShadow từng mesh cây — qua sổ cây (cả tile đang ẩn, không nằm trong cảnh), chỉ khi ngưỡng đổi
    this.soCay.dat(bongCay(k.half));
    if (sc.right !== k.half || sc.far !== k.far) {
      sc.left = -k.half; sc.right = k.half; sc.top = k.half; sc.bottom = -k.half;
      sc.near = k.near; sc.far = k.far;
      sc.updateProjectionMatrix();
    }
    this.sun.shadow.bias = k.bias;
    this.sun.shadow.normalBias = k.normalBias;
    this.sun.target.position.copy(tam);
    this.sun.position.copy(tam).addScaledVector(z, k.dSun);
    this.sun.target.updateMatrixWorld();
  }

  /** Sương (khong-khi.js khoangSuong): nền Sơ đồ theo khoảng cách camera — gọi mỗi khung hình khi ở Sơ đồ. */
  _datSuong() {
    const dist = this._topDown ? this._khoangCachTuongDuong() : this.camera.position.distanceTo(this.controls.target);
    const sg = khoangSuong(this.radius, this._cloud ?? 0, { soDo: this.soDo, dist });
    // Khi lùi để nhìn trọn khu giữa hai bảng, giữ vùng trung tâm rõ nét.
    const bu = this.soDo ? 0 : Math.max(0, dist - this.radius * .6 - sg.near);
    this.scene.fog.near = sg.near + bu;
    this.scene.fog.far = sg.far + bu;
    if (!this._troi) return;
    // Phối cảnh tầm thấp. Chiếu đường chân trời vào khung hình, để sương
    // trên công trình xa tiệp màu với trời. Giữ bản đồ 2D và toàn cảnh rõ.
    const eye = this.camera.position, at = this.controls.target;
    const dy = Math.max(0, eye.y-at.y);
    const slope = dy / Math.max(.01, Math.hypot(eye.x-at.x, eye.z-at.z));
    const haze = this._topDown || !this.camera.isPerspectiveCamera ? 0 :
      (1-ss(.255,.52,slope)) * (1-ss(400,1650,dist));
    const sky = this._troi, fog = this.scene.fog;
    fog.color.copy(sky.xa).lerp(sky.chan, haze);
    if (haze > 0) {
      fog.near = lerp(fog.near,dist*.65,haze);
      fog.far = lerp(fog.far,Math.max(1460,dist*4.2),haze);
    }
    const p = this.camera.projectionMatrix.elements;
    const stop = Math.round(100*lerp(1,Math.max(.03,Math.min(1,(1-slope*p[5]+p[9])*.5)),haze));
    if (sky.stop !== stop) {
      sky.stop = stop;
      this.host.style.background = `linear-gradient(180deg, ${sky.tren} 0%, ${sky.duoi} ${stop}%)`;
    }
  }

  setWeather(w) {
    this.weather = w || { kind: 'clear', cloud: 0 };
    this.rain.visible = this.weather.kind === 'rain' || this.weather.kind === 'storm';
    if (this._lastTime) this.setTime(this._lastTime);
  }

  // ---------------- nền Sơ đồ ----------------
  /**
   * on: nền Sơ đồ (không ảnh vệ tinh) — vẽ một mặt đất trầm rộng 12 R làm phông (vẽ trước mọi thứ, không thử / ghi chiều sâu như ảnh
   * vệ tinh: không che hạ tầng ngầm), sương gần hơn: ngoài ranh khu không còn mặt be trống, mép khu không lơ lửng. Một lệnh vẽ.
   */
  setSoDo(on) {
    this.soDo = !!on;
    if (this.soDo && !this._nenNgoai) {
      const g = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
      const m = new THREE.MeshLambertMaterial({ color: MAU_NEN_NGOAI_SO_DO, depthWrite: false, depthTest: false });
      m.name = '_nen-ngoai';
      luoiNen(m);
      this._nenNgoai = new THREE.Mesh(g, m);
      this._nenNgoai.name = '_nen-ngoai';
      this._nenNgoai.renderOrder = -1000;
      this._nenNgoai.position.y = -0.6;
      this._nenNgoai.receiveShadow = false;
      this.scene.add(this._nenNgoai);
    }
    if (this._nenNgoai) {
      this._nenNgoai.visible = this.soDo;
      this._nenNgoai.scale.setScalar(this.radius * 12);
    }
    if (this._lastTime) this.setTime(this._lastTime);
  }

  // ---------------- phong cách ----------------
  setStyle(name) {
    this.style = name;
    const cv = this.renderer.domElement;
    cv.style.filter = name === 'illustration' ? 'saturate(0.78) sepia(0.3) contrast(1.05) brightness(1.04) hue-rotate(-6deg)' : '';
    cv.style.imageRendering = name === 'pixel' ? 'pixelated' : '';
    this.renderer.setPixelRatio(name === 'pixel' ? 0.32 : tiLeDiemAnh(window.devicePixelRatio));
    const wantOrtho = name === 'isometric';
    if (wantOrtho !== (this.camera === this.ortho)) {
      const target = this.controls.target.clone();
      if (wantOrtho) {
        const d = this.radius * 3;
        const az = Math.PI / 4;
        this.ortho.position.set(target.x + d * Math.sin(az) * 0.8165, target.y + d * 0.5774, target.z + d * Math.cos(az) * 0.8165);
        this.ortho.zoom = 1;
        this.camera = this.ortho;
        this.controls.minPolarAngle = this.controls.maxPolarAngle = Math.acos(0.5774);
      } else {
        this.persp.position.copy(target).add(new THREE.Vector3(1, 1.1, 1).normalize().multiplyScalar(this.radius * 1.6));
        this.camera = this.persp;
        this.controls.minPolarAngle = 0; this.controls.maxPolarAngle = 1.38;
      }
      this.controls.object = this.camera;
      this.camera.lookAt(target);
      this.controls.update();
    }
    this.resize();
  }


  // ---------------- nhìn thẳng xuống (2D), giới hạn nghiêng ----------------
  /** Khoảng cách camera phối cảnh cho cùng khung nhìn với camera trực giao ở mức zoom `zoom` (nửa chiều cao khung = ortho.top / zoom). */
  _khoangCachTuongDuong(zoom = this.ortho.zoom) {
    return this.ortho.top / (Math.max(1e-6, zoom) * Math.tan((this.persp.fov * Math.PI) / 360));
  }
  _zoomTuongDuong(d) {
    return this.ortho.top / (Math.max(1e-6, d) * Math.tan((this.persp.fov * Math.PI) / 360));
  }
  /**
   * on: camera trực giao (`ortho`, dùng chung với setStyle('isometric')) nhìn thẳng xuống, Bắc lên trên, cùng tâm và cùng khung nhìn
   * với camera phối cảnh; khoá nghiêng (góc cực 0) và xoay, vẫn kéo / cuộn được. off: camera phối cảnh về đúng tâm, khoảng cách
   * tương đương mức zoom hiện tại, hướng và độ nghiêng như trước khi bật (kẹp theo setTiltLimit). Đổi camera: bộ nạp tile tự nhận
   * camera mới ở khung hình sau (trang xem: tick), các phép chọn dùng this.camera.
   */
  setTopDown(on) {
    on = !!on;
    if (on === !!this._topDown) return;
    this._fly?.done();
    const c = this.controls, target = c.target.clone();
    if (on) {
      const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(target));
      this._topDown = { phi: sph.phi, theta: sph.theta };
      this.resize();
      this.ortho.zoom = this._zoomTuongDuong(sph.radius);
      this.ortho.updateProjectionMatrix();
      this.camera = this.ortho;
      c.object = this.ortho;
      c.minPolarAngle = c.maxPolarAngle = 0;
      c.enableRotate = false;
      this._datTopDown();
    } else {
      const { phi, theta } = this._topDown;
      this._topDown = null;
      const d = Math.max(c.minDistance, Math.min(c.maxDistance, this._khoangCachTuongDuong()));
      this.camera = this.persp;
      c.object = this.persp;
      c.minPolarAngle = 0;
      c.maxPolarAngle = this._tilt ?? 1.38;
      c.enableRotate = true;
      this.persp.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(d, Math.min(phi, c.maxPolarAngle), theta));
      this.persp.lookAt(target);
      this.persp.updateMatrixWorld();
      c.update();
    }
  }
  /** Camera trực giao ngay trên tâm, ở độ cao = khoảng cách tương đương (ảnh vệ tinh, sương chọn mức chi tiết theo khoảng cách). */
  _datTopDown() {
    const c = this.controls, o = this.ortho;
    o.zoom = Math.max(this._zoomTuongDuong(c.maxDistance), Math.min(this._zoomTuongDuong(c.minDistance), o.zoom));
    o.updateProjectionMatrix();
    const d = this._khoangCachTuongDuong();
    o.position.set(c.target.x, c.target.y + d, c.target.z + d * 1e-6); // góc cực ≈ 0, Bắc (−z) lên trên
    o.up.set(0, 1, 0);
    o.lookAt(c.target);
    o.updateMatrixWorld();
  }
  /** Bật / tắt đổ bóng của mặt trời (chế độ Ngầm tắt). Chỉ đổi `sun.castShadow`: three bỏ qua cả lượt vẽ bản đồ bóng khi không có đèn nào đổ bóng; bản đồ bóng giữ nguyên nên bật lại không dựng lại. */
  setBong(bat) {
    this._bongBat = !!bat;
    this.sun.castShadow = this._bongBat && this.sun.intensity > 0.05;
  }
  /** Góc cực lớn nhất của camera (rad; 1,38 = mặc định, > π/2 = được xuống dưới mặt đất). Áp ngay: camera vượt giới hạn bị kéo về. */
  setTiltLimit(rad) {
    if (!Number.isFinite(rad)) return;
    this._tilt = rad;
    if (this._topDown) return; // đang nhìn thẳng xuống: khoá 0, giới hạn áp khi tắt
    const c = this.controls;
    c.maxPolarAngle = rad;
    const off = this.camera.position.clone().sub(c.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    if (sph.phi > rad) {
      this._fly?.done();
      sph.phi = rad;
      this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph));
      this.camera.lookAt(c.target);
    }
    c.update();
  }

  // ---------------- bay máy quay ----------------
  /** Bay tới (x, y): dist = khoảng cách camera, pitch = độ nghiêng (độ, 0 = nhìn thẳng xuống). Người dùng kéo/cuộn ⇒ resolve sớm. */
  flyTo({ x, y, dist, pitch, azimuth, ms = 1200, luot = false }) {
    this._fly?.done();
    const c = this.controls, sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
    const from = { t: c.target.clone(), r: sph.radius, phi: sph.phi };
    const to = {
      t: new THREE.Vector3(x, 0, -y),
      r: Math.max(c.minDistance, Math.min(c.maxDistance, dist ?? sph.radius)),
      phi: Math.min(c.maxPolarAngle, Math.max(0.01, pitch == null ? sph.phi : pitch * Math.PI / 180)),
    };
    return new Promise(resolve => {
      const turn = azimuth == null ? 0 : azimuth * Math.PI / 180 - sph.theta;
      const f = { from, to, theta: sph.theta, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), t0: performance.now(), ms: Math.max(1, ms) };
      f.luot = luot;
      f.done = end => { if (this._fly === f) this._fly = null; c.removeEventListener('start', f.done); resolve(end === true); };
      c.addEventListener('start', f.done);
      this._fly = f;
    });
  }
  _stepFly() {
    const f = this._fly, k = Math.min(1, (performance.now() - f.t0) / f.ms);
    const e = f.luot ? k*k*(3-2*k) : k < .5 ? 4*k**3 : 1-(-2*k+2)**3/2;
    const c = this.controls;
    c.target.lerpVectors(f.from.t, f.to.t, e);
    const r = lerp(f.from.r, f.to.r, e);
    if (this._topDown) { this.ortho.zoom = this._zoomTuongDuong(r); this._datTopDown(); }
    else {
      this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSphericalCoords(r, lerp(f.from.phi, f.to.phi, e), f.theta + e * f.turn));
      this.camera.lookAt(c.target);
    }
    if (k >= 1) f.done(true);
  }

  // ---------------- camera ----------------
  resetView() {
    this._fly?.done(); // huỷ chuyến bay đang chạy, nếu không nó ghi đè camera
    const R = this.radius;
    this.controls.target.set(0, 0, 0);
    if (this.camera === this.ortho) {
      this.ortho.zoom = 1;
      this.ortho.position.set(R * 3 * 0.577, R * 3 * 0.577, R * 3 * 0.577);
      this.ortho.updateProjectionMatrix();
    } else {
      const d = R * 1.75, pol = 0.95, az = -0.5;
      this.persp.position.set(d * Math.sin(pol) * Math.sin(az), d * Math.cos(pol), d * Math.sin(pol) * Math.cos(az));
    }
    this.camera.lookAt(0, 0, 0);
    this.controls.update();
  }
  zoom(f) {
    if (this.camera === this.ortho) { this.ortho.zoom = Math.max(0.3, Math.min(12, this.ortho.zoom / f)); this.ortho.updateProjectionMatrix(); }
    else {
      const off = this.persp.position.clone().sub(this.controls.target);
      const len = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, off.length() * f));
      this.persp.position.copy(this.controls.target).add(off.setLength(len));
    }
    this.controls.update();
  }
  rotate(deg) {
    const off = this.camera.position.clone().sub(this.controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg * Math.PI / 180);
    this.camera.position.copy(this.controls.target).add(off);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }
  faceNorth() {
    const off = this.camera.position.clone().sub(this.controls.target);
    const horiz = Math.hypot(off.x, off.z);
    off.set(0, off.y, horiz);
    this.camera.position.copy(this.controls.target).add(off);
    this.controls.update();
  }
  /** Hướng nhìn (độ, 0 = Bắc) và độ nghiêng camera (0 = nhìn thẳng xuống). */
  heading() {
    const off = this.camera.position.clone().sub(this.controls.target);
    const bearing = (Math.atan2(-off.x, off.z) * 180 / Math.PI + 360) % 360; // hướng camera đang nhìn tới
    const tilt = Math.acos(Math.max(-1, Math.min(1, off.y / off.length()))) * 180 / Math.PI;
    return { bearing, tilt };
  }

  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.persp.aspect = w / h;
    const R = this.radius * 1.15;
    this.ortho.left = -R * w / h; this.ortho.right = R * w / h; this.ortho.top = R; this.ortho.bottom = -R;
    const lech = Math.round(this._lechTam ?? 0);
    for (const c of [this.persp, this.ortho]) {
      if (lech) c.setViewOffset(w, h, 0, lech, w, h); else c.clearViewOffset();
      c.updateProjectionMatrix();
    }
  }
  /**
   * Dời tâm hình chiếu lên trên `px` px (màn hình) — phần dưới cảnh bị panel che cố định (tấm thẻ khung bảng dọc): tâm điều khiển (bay tới,
   * toàn cảnh, xoay) nằm giữa phần cảnh còn thấy. Chỉ đổi ma trận chiếu (setViewOffset), tia chọn / chiếu nhãn dùng chung ma trận nên vẫn đúng.
   */
  setLechTam(px) {
    const v = Math.max(0, Math.round(px || 0));
    if (v === Math.round(this._lechTam ?? 0)) return;
    this._lechTam = v;
    this.resize();
  }

  // ---------------- mưa ----------------
  _initRain() {
    const N = 4000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 6), 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbcd3f0, transparent: true, opacity: 0.45 }));
    this.rain.visible = false;
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    this._rainBox(400);
  }
  _rainBox(R) {
    const a = this.rain.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 6) {
      const x = (Math.random() * 2 - 1) * R, z = (Math.random() * 2 - 1) * R, y = Math.random() * R * 0.6;
      a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = x + 0.3; a[i + 4] = y - 2.2; a[i + 5] = z;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }
  _stepRain(dt) {
    const a = this.rain.geometry.attributes.position.array, top = this.radius * 0.6;
    for (let i = 0; i < a.length; i += 6) {
      a[i + 1] -= 70 * dt; a[i + 4] -= 70 * dt;
      if (a[i + 4] < 0) { a[i + 1] = top; a[i + 4] = top - 2.2; }
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }

  // ---------------- chọn điểm trên màn hình ----------------
  _ray(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return ray;
  }
  /** Giao điểm gần nhất của tia qua điểm màn hình (clientX, clientY) với objects (không duyệt con), hoặc null. */
  raycast(clientX, clientY, objects) {
    return this._ray(clientX, clientY).intersectObjects(objects, false)[0] ?? null;
  }
  /** Điểm trên mặt đất y = 0 dưới (clientX, clientY): { x Đông, y Bắc } (m), hoặc null. */
  groundAt(clientX, clientY) {
    const g = this._ray(clientX, clientY).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return g ? { x: g.x, y: -g.z } : null;
  }

  // ---------------- vòng khung hình ----------------
  /**
   * Tạm dừng / chạy lại vòng vẽ (khung BIM 360° mở: cảnh không tranh GPU). Chạy lại: đặt `_last` = bây giờ → khung đầu không nhảy dt
   * (bay máy quay, mưa, sóng nước tiếp tục từ chỗ dừng).
   */
  tamDung(bat) {
    const b = !!bat;
    if (b === this.dangTamDung) return;
    this._tamDung = b;
    if (b) { this.renderer.setAnimationLoop(null); return; }
    this._last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }
  get dangTamDung() { return !!this._tamDung; }

  // ---------------- biên dịch shader không chặn trang ----------------
  // Để tới lúc vẽ mới biên dịch thì three.js chờ trình điều khiển đồ hoạ và cả trang đứng hình (0,9–1,7 s ở lần mở đầu và khi đổi chế độ
  // nhìn). Trình duyệt không có KHR_parallel_shader_compile: chương trình luôn được coi là sẵn sàng, mọi thứ chạy như bình thường.
  /**
   * Vật vừa nạp: bắt đầu biên dịch ngay; mesh nào chưa có shader thì tạm ẩn (bằng layers, không đụng `visible` của trang) và hiện khi xong.
   * Phần còn lại của cảnh vẽ bình thường. Các lời gọi trong cùng khung hình gộp làm một.
   */
  bienDichTruoc(vat) { this._hangDich.add(vat); }
  /** Đổi chế độ nhìn làm đổi shader của cả cảnh: giữ khung hình cũ tới khi xong, tối đa CHO_SHADER ms; người xem kéo cảnh thì thôi giữ. */
  giuKhungCu() { this._giuTu = performance.now(); this._giu = null; }
  /** Còn shader đang chờ biên dịch. */
  get dangDichShader() { return this._hangDich.size > 0 || this._choHien.length > 0 || this._giuTu != null; }

  /**
   * Vật liệu có mọi chương trình đã biên dịch xong (hỏi trạng thái, không chờ). Xong thì đọc luôn danh sách uniform: để tới lần vẽ đầu mới đọc
   * thì trang phải chờ card đồ hoạ làm hết việc đang xếp hàng (0,2–0,4 s).
   */
  _sanShader(m) {
    const ds = this.renderer.properties.get(m).programs;
    if (!ds) return true;
    for (const p of ds.values()) if (!p.isReady()) return false;
    for (const p of ds.values()) p.getUniforms();
    return true;
  }
  _dich(duyet) {
    // traverseVisible rỗng: đèn đã lấy từ this.scene, không đếm hai lần
    const r = this.renderer, dich = f => [...r.compile({ traverse: f, traverseVisible() {} }, this.camera, this.scene)].filter(m => !this._sanShader(m));
    const cho = dich(duyet), bong = [];
    if (this.sun.castShadow) duyet(o => { const b = this._vatBong(o); if (b) bong.push(b); });
    if (bong.length) {
      // Chương trình của lượt đổ bóng: three.js vẽ nó vào một đích riêng, cảnh không sương. Đặt đúng như vậy để chương trình trùng nhau.
      const suong = this.scene.fog, rt = r.getRenderTarget();
      this.scene.fog = null;
      r.setRenderTarget(this._rtBong ??= new THREE.WebGLRenderTarget(1, 1));
      try { this._choBong.push(...dich(f => bong.forEach(f))); } finally { this.scene.fog = suong; r.setRenderTarget(rt); }
    }
    return cho;
  }
  /** Bản của mesh `o` mang vật liệu đổ bóng, chọn như WebGLShadowMap.getDepthMaterial. */
  _vatBong(o) {
    const m = o.material;
    if (!o.isMesh || !o.castShadow || !m || Array.isArray(m)) return null;
    let v = o.customDepthMaterial;
    if (!v) {
      const side = m.shadowSide ?? MAT_BONG[m.side], k = [side, !!m.map, !!m.alphaMap, m.alphaTest > 0].join();
      v = this._mauBong.get(k);
      if (!v) { v = new THREE.MeshDepthMaterial({ side, map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest }); this._mauBong.set(k, v); }
    }
    return Object.create(o, { material: { value: v } });
  }
  /** Shader đổ bóng đã sẵn sàng. */
  get sanBong() { return !this._choBong.length && !this._hangDich.size; }
  /** Hoãn vẽ lại bóng khi shader của nó chưa xong, hoặc khi vừa vẽ mà ô vẫn đang nạp dồn dập. */
  _henBong(now) {
    const s = this.sun.shadow;
    if (s.needsUpdate) this._bongHen = true;
    s.needsUpdate = this._bongHen && !this._choBong.length && (now - this._bongLuc >= CACH_BONG || !this.dangNap?.());
    if (s.needsUpdate) { this._bongHen = false; this._bongLuc = now; }
  }
  /** Gọi mỗi khung, trước khi vẽ. → true: giữ khung cũ. */
  _lamShader(now) {
    if (this._hangDich.size) {
      const ds = [...this._hangDich];
      this._hangDich.clear();
      const cho = new Set(this._dich(f => { for (const v of ds) v.traverse(f); }));
      if (cho.size) for (const v of ds) v.traverse(o => {
        const m = [].concat(o.material ?? []).filter(x => cho.has(x));
        if (m.length && o.layers.mask) { this._choHien.push({ o, m, mask: o.layers.mask }); o.layers.mask = 0; }
      });
    }
    if (this._choHien.length) {
      const xong = new Map(), san = m => { if (!xong.has(m)) xong.set(m, this._sanShader(m)); return xong.get(m); };
      const con = this._choHien.filter(c => { if (!c.m.every(san)) return true; c.o.layers.mask = c.mask; return false; });
      if (con.length < this._choHien.length) this.sun.shadow.needsUpdate = true;
      this._choHien = con;
    }
    if (this._choBong.length) this._choBong = this._choBong.filter(m => !this._sanShader(m));
    if (this._giuTu == null) return false;
    this._giu = this._giu ? this._giu.filter(m => !this._sanShader(m)) : this._dich(f => this.scene.traverseVisible(f));
    if (this._giu.length && now - this._giuTu < CHO_SHADER && !this._dangKeo && !this._fly) return true;
    this._giuTu = this._giu = null;
    return false;
  }

  /** Việc riêng mỗi khung hình của lớp con (trước khi vẽ). */
  tick(dt) {} // eslint-disable-line no-unused-vars

  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    U.uTime.value += dt;
    if (this._fly) this._stepFly();
    this.controls.update();
    if (this._topDown) this._datTopDown();
    if (this.sun.castShadow) this._datKhungBong();
    this._datSuong();
    if (this.rain.visible) this._stepRain(dt);
    this.tick(dt);
    const giu = this._lamShader(now);
    if (this.chuaCanVe?.() || giu) return;
    this._henBong(now);
    this.renderer.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame(dt);
  }

  // ---------------- xuất ----------------
  async exportPNG() {
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height;
    const g = cv.getContext('2d');
    // vẽ nền trời giống trên màn hình
    const grad = g.createLinearGradient(0, 0, 0, cv.height*(this._troi?.stop ?? 100)/100);
    grad.addColorStop(0, this._troi?.tren ?? '#8ec3f0'); grad.addColorStop(1, this._troi?.duoi ?? '#d9ecfb');
    g.fillStyle = grad; g.fillRect(0, 0, cv.width, cv.height);
    if (src.style.filter) g.filter = src.style.filter;
    g.drawImage(src, 0, 0);
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }
}
