// Trang mẫu nhỏ nhất: hiện lớp, tắt lớp, tra đối tượng, bay tới, bấm vào vật để xem hồ sơ. Mọi việc với dữ liệu 3D chỉ là các lời gọi `kho.…`. Dự án khác: /vi-du/lop.html?du-an=<mã>
import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { moKhoLop } from '../lop/index.js';
import './lop.css';

// ---- cảnh three.js thông thường ----
const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('canh'), antialias: true });
const canh = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 1, 40000), dieuKhien = new MapControls(camera, renderer.domElement);
canh.background = new THREE.Color('#dfe7ea');
const nang = new THREE.DirectionalLight('#fff6e8', 2.4);
nang.position.set(-1, 2, 1.2);
canh.add(nang, new THREE.HemisphereLight('#ffffff', '#8a9484', 1.6));

// ---- dùng lớp ----
const kho = await moKhoLop({ canh, camera, renderer, duAn: new URL(location.href).searchParams.get('du-an') ?? undefined });
const BAT_SAN = ['mat-phang', 'duong-nuoc', 'cong-trinh', 'cap-nuoc'], coSan = kho.danhSach().filter(l => BAT_SAN.includes(l.ma));
for (const { ma } of coSan.length ? coSan : kho.danhSach().slice(0, 3)) kho.bat(ma);
if (!coSan.length) canh.add(matDat(kho.nguon.meta.vung)); // dự án không có lớp nền

/** Mặt đất trơn phủ vùng `v` (kinh vĩ) và phần viền quanh nó, cong theo Trái đất như các lớp. */
function matDat({ tay, nam, dong, bac }, n = 80) {
  const g = new THREE.PlaneGeometry(1, 1, n, n), p = g.attributes.position, [w, h] = [dong - tay, bac - nam];
  for (let i = 0; i < p.count; i++) { const v = kho.viTri((tay + dong) / 2 + p.getX(i) * w * 2, (nam + bac) / 2 + p.getY(i) * h * 2, -1); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#7f8a72', roughness: 1 }));
}
function nhin(tam, xa) { dieuKhien.target.copy(tam); camera.position.set(tam.x, tam.y + xa * 0.75, tam.z + xa * 0.75); dieuKhien.update(); }
const khu = kho.khu();
nhin(khu.tam, khu.banKinh * 2.6);

for (const l of kho.danhSach()) {
  const o = document.createElement('label');
  o.innerHTML = '<input type="checkbox"><i></i><span></span><small></small>';
  o.querySelector('span').textContent = l.ten;
  o.querySelector('small').textContent = l.soDoiTuong ? l.soDoiTuong.toLocaleString('vi') : '';
  if (l.mau) o.style.setProperty('--mau', l.mau);
  const chon = o.querySelector('input');
  chon.checked = kho.dangBat(l.ma);
  chon.name = l.ma;
  chon.onchange = () => { if (chon.checked) { kho.bat(l.ma, { quyHoach: $('quy-hoach').checked }); lietKe(l); } else kho.tat(l.ma); };
  $('lop').append(o);
}
$('quy-hoach').onchange = e => { for (const { ma } of kho.danhSach()) if (kho.dangBat(ma)) { kho.tat(ma); kho.bat(ma, { quyHoach: e.target.checked }); } };

async function lietKe(l) {
  $('ten').textContent = l.ten;
  $('doi-tuong').replaceChildren();
  if (!l.soDoiTuong) return;
  const { tong, doiTuong } = await kho.tim(l.ma, { toiDa: 12 });
  $('ten').textContent = `${l.ten}: ${tong?.toLocaleString('vi') ?? 'rất nhiều'} đối tượng`;
  for (const d of doiTuong) {
    const li = document.createElement('li'), nut = document.createElement('button');
    nut.textContent = `${d[l.cotTen] ?? d.ten ?? d.khoa}${d.dn ? `, DN${d.dn}` : ''}`;
    nut.onclick = () => nhin(kho.viTri(...d.hinh.coordinates.flat(4).slice(0, 2)), 160);
    li.append(nut);
    $('doi-tuong').append(li);
  }
}
lietKe(kho.danhSach().find(l => l.ma === 'cap-nuoc') ?? kho.danhSach()[0]);

// ---- bấm vào một vật: biết là vật nào, tô sáng, đọc hồ sơ ----
let xuong = [0, 0];
renderer.domElement.addEventListener('pointerdown', e => { xuong = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', async e => {
  if (Math.hypot(e.clientX - xuong[0], e.clientY - xuong[1]) > 4) return; // đang kéo bản đồ
  const r = renderer.domElement.getBoundingClientRect(), vat = kho.chonTai((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
  if (!vat) { kho.toSang(null); return; }
  const d = await kho.xem(vat.lop, vat.khoa), l = kho.danhSach().find(x => x.ma === vat.lop);
  if (!d) return; // phụ kiện, không có hồ sơ
  kho.toSang(vat.lop, vat.khoa, d.hinh);
  $('ten').textContent = `${l.ten}: ${d[l.cotTen] ?? d.khoa}`;
  $('doi-tuong').replaceChildren(...l.cot.filter(c => d[c.ten] != null).map(c => Object.assign(document.createElement('li'), { textContent: `${c.ten}: ${d[c.ten]}` })));
});

renderer.setAnimationLoop(() => {
  const { clientWidth: w, clientHeight: h } = renderer.domElement;
  if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  dieuKhien.update();
  camera.near = Math.max(1, camera.position.y / 20); // nhìn từ cao: tăng độ chính xác chiều sâu, các mặt sát nhau không nhấp nháy
  camera.far = Math.max(40000, camera.position.y * 6);
  camera.updateProjectionMatrix();
  kho.capNhat();
  renderer.render(canh, camera);
});
Object.assign(window, { kho, nhin }); // để thử nhanh trong bảng điều khiển trình duyệt: nhin(kho.viTri(106.82, 20.98), 500)
