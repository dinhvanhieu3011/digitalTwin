// Tính mép toàn mạng ở bước build, trước khi gán lại cho từng ô. Mọi
// cạnh đi theo chiều có nhựa ở trái, hè hoặc đất ở phải trong mặt XZ.
const cm = v => Math.round(v * 100);
const khoa = ([x, , z]) => cm(x) * 1e6 + cm(z);

function canhBien(mepDuong) {
  const bang = new Map();
  for (const [ten, tri] of mepDuong) {
    const [a, b, c] = tri;
    const det = (b[0]-a[0])*(c[2]-a[2]) - (b[2]-a[2])*(c[0]-a[0]);
    if (Math.abs(det) < .0001) continue;
    for (let i = 0; i < 3; i++) {
      const p = tri[i], q = tri[(i+1)%3], u = khoa(p), v = khoa(q);
      if (u === v) continue;
      const key = u < v ? u+':'+v : v+':'+u;
      if (bang.has(key)) bang.set(key, null); // cạnh chung, kể cả khác tile
      else bang.set(key, { ten, a: det > 0 ? p : q, b: det > 0 ? q : p });
    }
  }
  return bang.values();
}

// Đáy bó vỉa nằm trong dải từ -22 đến +24 cm. Kiểm tra dọc cạnh
// thay vì chỉ xét trung điểm, vì các nhánh rẽ có thể chồng một phần
// lên tam giác đường. Chừa bờ đã có mũ kè và những khe rất hẹp.
function laLe(pho, a, b, nx, nz, dai) {
  const n = Math.ceil(dai / .7);
  for (let i = -1; i <= n; i++) {
    const t = i < 0 ? .025/n : i === n ? 1-.025/n : (i+.5)/n;
    const x = a[0]+(b[0]-a[0])*t, z = a[2]+(b[2]-a[2])*t;
    if (!pho.nhua.tai(x-.14*nx, z-.14*nz) ||
        pho.nhua.tai(x+.10*nx, z+.10*nz) || pho.nhua.tai(x+.35*nx, z+.35*nz) ||
        pho.mat.tai(x+.43*nx, z+.43*nz) || pho.mat.tai(x-.14*nx, z-.14*nz)) return false;
  }
  return true;
}

// Giao hai đường song song cách mép một bề rộng bó vỉa. Giới hạn
// góc nhọn để đoạn cong không bị lật mặt ở các ngã rẽ.
const songSong = (p, q) => p.nx*q.nx + p.nz*q.nz;
function goc(p, q) {
  const k = Math.max(.8, 1 + songSong(p,q));
  return [cm((p.nx+q.nx)/k), cm((p.nz+q.nz)/k)];
}

/** Map tên GLB → các đường gấp khúc [x,z,cao,pháp tuyến X,Z,...], cm. */
export function boVia(pho) {
  const ra = new Map(), vao = new Map(), ds = [], ketQua = new Map();
  // Khi có hơn một hướng tiếp tại một đỉnh, không ghép chéo hai lề.
  const gan = (map, key, e) => map.set(key, map.has(key) ? null : e);
  const dinh = p => [cm(p[0]), cm(p[2]), cm(pho.muc(...p))];
  for (const e of canhBien(pho.mepDuong)) {
    if (!e) continue;
    const { a, b } = e;
    const dx = b[0]-a[0], dz = b[2]-a[2], dai = Math.hypot(dx,dz);
    if (dai < .055) continue;
    e.nx = dz/dai;
    e.nz = -dx/dai;
    if (!laLe(pho,a,b,e.nx,e.nz,dai)) continue;
    e.p = dinh(a);
    e.q = dinh(b);
    gan(ra,e.p.join(),e);
    gan(vao,e.q.join(),e);
    ds.push(e);
  }
  for (const e of ds) {
    const k = e.q.join(), sau = ra.get(k);
    if (vao.get(k) === e && sau && songSong(e,sau) > -.20) {
      e.sau = sau;
      sau.truoc = e;
    }
  }
  for (const e of ds) {
    if (!(e.truoc && songSong(e,e.truoc) > .45 || e.sau && songSong(e,e.sau) > .45)) {
      // Không dựng gờ chắn ngang đầu tuyến cụt thiếu vỉa hè.
      const x = (e.a[0]+e.b[0])*.5, z = (e.a[2]+e.b[2])*.5;
      if (!pho.he.tai(x+.4*e.nx, z+.4*e.nz)) continue;
    }
    e.giu = true;
  }
  for (const e of ds) {
    if (!e.giu || e.daGhi) continue;
    let dau = e;
    while (dau.truoc?.giu && dau.truoc !== e && dau.truoc.ten === e.ten) dau = dau.truoc;
    const dong = [...dau.p, ...goc(dau.truoc?.giu ? dau.truoc : dau,dau)];
    for (let v = dau; v?.giu && !v.daGhi && v.ten === e.ten; v = v.sau) {
      dong.push(...v.q, ...goc(v,v.sau?.giu ? v.sau : v));
      v.daGhi = true;
    }
    if (!ketQua.has(e.ten)) ketQua.set(e.ten, []);
    ketQua.get(e.ten).push(dong);
  }
  return ketQua;
}
