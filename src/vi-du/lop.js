// Trang mẫu nhỏ nhất: hiện lớp, tắt lớp, tra đối tượng, bay tới. Mọi việc với dữ liệu 3D chỉ là các lời gọi `kho.…`.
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
const kho = await moKhoLop({ canh, camera, renderer });
for (const ma of ['mat-phang', 'duong-nuoc', 'cong-trinh', 'cap-nuoc']) kho.bat(ma);

function nhin(tam, xa) { dieuKhien.target.copy(tam); camera.position.set(tam.x, xa * 0.75, tam.z + xa * 0.75); dieuKhien.update(); }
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
  $('ten').textContent = `${l.ten}: ${tong.toLocaleString('vi')} đối tượng`;
  for (const d of doiTuong) {
    const li = document.createElement('li'), nut = document.createElement('button');
    nut.textContent = `${d.ten ?? d.khoa}${d.dn ? `, DN${d.dn}` : ''}`;
    nut.onclick = () => nhin(kho.viTri(...d.hinh.coordinates.flat(4).slice(0, 2)), 160);
    li.append(nut);
    $('doi-tuong').append(li);
  }
}
lietKe(kho.danhSach().find(l => l.ma === 'cap-nuoc'));

renderer.setAnimationLoop(() => {
  const { clientWidth: w, clientHeight: h } = renderer.domElement;
  if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  dieuKhien.update();
  camera.near = Math.max(1, camera.position.y / 20); // nhìn từ cao: tăng độ chính xác chiều sâu, các mặt sát nhau không nhấp nháy
  camera.updateProjectionMatrix();
  kho.capNhat();
  renderer.render(canh, camera);
});
window.kho = kho; // để thử nhanh trong bảng điều khiển trình duyệt
