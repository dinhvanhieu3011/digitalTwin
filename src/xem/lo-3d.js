// Lô trên 3D (trang xem, Dashboard): chỉ mục mã lô → { mesh, id, hàng } của các tile lớp `lo`, tâm lô để bay tới, và lớp phủ tô màu
// theo bảng mã lô → màu. Thuần THREE (không DOM) để test trong Node; main.js gắn vào load-model / dispose-model của lớp `lo`.
import * as THREE from 'three';
import { featureTriangles, rowsOf as rowsOfMesh } from './features.js';

const LIFT = 0.1;      // lớp phủ cao hơn mặt lô 0,1 m (viền lô 0,07; chọn lô 0,12)
const OPACITY = 0.35;

function lotMeshes(root) {
  const out = [];
  root.traverse(o => { if (o.isMesh && o.material?.name === 'lo') out.push(o); });
  return out;
}

// Ma trận thế giới của mesh tile. Lúc 'load-model' scene của tile CHƯA nằm trong group của TilesRenderer (parent null) và khi tile
// không hiện cũng có thể rời group → matrixWorld thiếu phép đặt nhóm (frame.js). Nên nhân tay chuỗi matrix, rồi nhân matrixWorld của
// `nhom` nếu mesh chưa thuộc nhom.
function matranThe(mesh, nhom) {
  const m = new THREE.Matrix4();
  let trongNhom = false;
  for (let o = mesh; o; o = o.parent) { o.updateMatrix(); m.premultiply(o.matrix); if (o === nhom) trongNhom = true; }
  if (nhom && !trongNhom) { nhom.updateMatrixWorld(); m.premultiply(nhom.matrixWorld); }
  return m;
}

export function taoLo3d({ scene, rowsOf = rowsOfMesh, nhom: nhom0 = null }) {
  let nhom = nhom0;
  const muc = new Map();     // ma → { mesh, id, hang }
  const phu = new Map();     // mesh → Group (lớp phủ đang có)
  const vatLieu = new Map(); // '#hex' → MeshBasicMaterial dùng chung
  let bang = null;           // bảng đang tô | null

  const vatLieuMau = hex => {
    const k = String(hex).toLowerCase();
    let m = vatLieu.get(k);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: k, transparent: true, opacity: OPACITY, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, side: THREE.DoubleSide });
      vatLieu.set(k, m);
    }
    return m;
  };

  function goPhu(mesh) {
    const g = phu.get(mesh);
    if (!g) return;
    scene.remove(g);
    g.traverse(o => o.geometry?.dispose());
    phu.delete(mesh);
  }

  function dungPhu(mesh) {
    goPhu(mesh);
    if (!bang) return;
    const theoMau = new Map(); // màu → mảng Float32Array tam giác
    for (const [ma, e] of muc) {
      if (e.mesh !== mesh || !bang[ma]) continue;
      const tris = featureTriangles(mesh.geometry, e.id);
      if (!tris.length) continue;
      const k = String(bang[ma]).toLowerCase();
      if (!theoMau.has(k)) theoMau.set(k, []);
      theoMau.get(k).push(tris);
    }
    if (!theoMau.size) return;
    const g = new THREE.Group();
    g.name = '_lo-to-mau';
    g.matrixAutoUpdate = false;
    g.matrix.copy(matranThe(mesh, nhom)).premultiply(new THREE.Matrix4().makeTranslation(0, LIFT, 0));
    for (const [hex, parts] of theoMau) {
      const n = parts.reduce((s, a) => s + a.length, 0), pos = new Float32Array(n);
      let o = 0;
      for (const a of parts) { pos.set(a, o); o += a.length; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.Mesh(geo, vatLieuMau(hex));
      m.renderOrder = 4;
      m.raycast = () => {}; // lớp phủ không cản bấm chọn
      g.add(m);
    }
    scene.add(g);
    phu.set(mesh, g);
  }

  return {
    themTile(root) {
      for (const mesh of lotMeshes(root)) {
        const rows = rowsOf(mesh);
        if (!rows) continue;
        const bi = new Set([mesh]);
        rows.forEach((hang, id) => {
          const ma = hang?.ma_lo;
          if (ma == null || ma === '') return;
          const cu = muc.get(ma);
          if (cu && cu.mesh !== mesh) bi.add(cu.mesh); // bản cũ nhường bản mới → lớp phủ của mesh cũ dựng lại
          muc.set(ma, { mesh, id, hang });
        });
        for (const m of bi) dungPhu(m);
      }
    },
    boTile(root) {
      for (const mesh of lotMeshes(root)) {
        goPhu(mesh);
        for (const [ma, e] of [...muc]) if (e.mesh === mesh) muc.delete(ma);
      }
    },
    tim: ma => muc.get(ma) ?? null,
    hang: ma => muc.get(ma)?.hang ?? null,
    tamLo(ma) {
      const e = muc.get(ma);
      if (!e) return null;
      const tris = featureTriangles(e.mesh.geometry, e.id);
      if (!tris.length) return null;
      const mw = matranThe(e.mesh, nhom);
      const v = new THREE.Vector3(), box = new THREE.Box3();
      for (let i = 0; i < tris.length; i += 3) box.expandByPoint(v.set(tris[i], tris[i + 1], tris[i + 2]).applyMatrix4(mw));
      return { x: (box.min.x + box.max.x) / 2, y: -(box.min.z + box.max.z) / 2, r: Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 };
    },
    toMau(b) {
      bang = b && Object.keys(b).length ? b : null;
      if (!bang) { for (const m of [...phu.keys()]) goPhu(m); return; }
      const meshes = new Set([...muc.values()].map(e => e.mesh));
      for (const m of [...phu.keys()]) meshes.add(m);
      for (const m of meshes) dungPhu(m);
    },
    soLopPhu: () => phu.size,
    /** Số lô đã nạp (có trong bảng tra) — 0 nghĩa là lớp lô chưa / không nạp được. */
    soLo: () => muc.size,
    /** Nhóm của TilesRenderer lớp lô (main.js đặt ngay khi dựng) — để tính matrixWorld khi tile chưa/không nằm trong nhóm. */
    datNhom(g) { nhom = g; },
    /** Ma trận thế giới của mesh lô, có phép đặt nhóm kể cả khi tile chưa/không nằm trong nhóm. */
    matranThe: mesh => matranThe(mesh, nhom),
  };
}

/**
 * Lệnh bayToiLo của main.js: bay camera tới lô `ma`. Lô chưa nạp (tile chưa về / đã dỡ) → toast + false, không ném.
 * deps: { lo3d, stage, toast }.
 */
export async function bayToi({ lo3d, stage, toast }, ma) {
  const c = lo3d.tamLo(ma);
  if (!c) { toast(`Lô ${ma} chưa nạp xong — thử lại sau giây lát.`); return false; }
  try {
    await stage.flyTo({ x: c.x, y: c.y, dist: Math.max(180, c.r * 3.2), pitch: 45 });
    return true;
  } catch {
    return false;
  }
}
