// Chia đối tượng vào ô (spec 2026-12-23 mục 5.1). Mọi cách đều cho: mỗi đối tượng nằm đúng MỘT nút. Đầu vào là các cột số (Kho.docCot) nên một
// triệu đối tượng chia trong khoảng một giây. → { nut: [{ cha: chỉ số | −1, x, y, c, co, so }], gan: Int32Array }
//   x, y, c: góc dưới trái và cạnh ô vuông · co: cỡ lớn nhất trong nút · so: số đối tượng (0: nút trung gian) · gan[i]: nút của đối tượng thứ i

const LA = 350;            // cạnh ô nhỏ nhất của lưới (m)
const MOT_TANG = 64;       // lưới nhiều ô hơn mức này thì thêm các nút trung gian, để trình xem loại cả vùng ngoài tầm nhìn một lần
const MOT_KHUNG = c => { // ô vuông cạnh LA · 2^k nhỏ nhất phủ các tâm
  let x = Infinity, y = Infinity, X = -Infinity, Y = -Infinity, canh = LA;
  for (let i = 0; i < c.n; i++) { x = Math.min(x, c.x[i]); X = Math.max(X, c.x[i]); y = Math.min(y, c.y[i]); Y = Math.max(Y, c.y[i]); }
  while (canh < Math.max(X - x, Y - y) + 1e-6) canh *= 2;
  return { x, y, c: canh };
};
const nutMoi = (cha, x, y, c) => ({ cha, x, y, c, co: 0, so: 0 });
const vao = (n, co) => { n.so++; if (co > n.co) n.co = co; };

function motTep(c) {
  const n = nutMoi(-1, ...Object.values(MOT_KHUNG(c)));
  for (let i = 0; i < c.n; i++) vao(n, c.co[i]);
  return { nut: [n], gan: new Int32Array(c.n) };
}

/** Lưới đều tới ô 350 m, rồi gộp ô nhẹ nằm cạnh nhau tới cạnh `canhM` và tổng ước lượng `tranKB`. Gốc luôn rỗng, trừ khi chỉ có một ô. */
function luoi(c, { canhM, tranKB }) {
  const k = MOT_KHUNG(c), m = k.c / LA, nang = new Float64Array(m * m), so = new Int32Array(m * m), cua = new Int32Array(c.n);
  for (let i = 0; i < c.n; i++) { const q = Math.floor((c.y[i] - k.y) / LA) * m + Math.floor((c.x[i] - k.x) / LA); cua[i] = q; nang[q] += c.nang[i]; so[q]++; }
  const nut = [], cho = new Int32Array(m * m).fill(-1);
  (function di(cha, i, j, s) { // khối s × s ô nhỏ, góc (i, j)
    let tong = 0, co = 0;
    for (let b = j; b < j + s; b++) for (let a = i; a < i + s; a++) { tong += nang[b * m + a]; co += so[b * m + a]; }
    if (!co) return;
    const t = nut.push(nutMoi(cha, k.x + i * LA, k.y + j * LA, s * LA)) - 1;
    if (s === 1 || (s * LA <= canhM && tong <= tranKB * 1024)) { for (let b = j; b < j + s; b++) cho.fill(t, b * m + i, b * m + i + s); return; }
    const h = s / 2;
    for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]]) di(t, i + a, j + b, h);
  })(-1, 0, 0, m);
  const gan = new Int32Array(c.n);
  for (let i = 0; i < c.n; i++) { gan[i] = cho[cua[i]]; vao(nut[gan[i]], c.co[i]); }
  if (nut.filter(n => n.so).length > MOT_TANG) return { nut, gan };
  // ít ô: gốc → các ô, bỏ nút trung gian
  const moi = nut.length === 1 ? [] : [nut[0]], so2 = nut.map(n => (n.so ? moi.push(Object.assign(n, { cha: nut.length === 1 ? -1 : 0 })) - 1 : 0));
  return { nut: moi, gan: gan.map(o => so2[o]) };
}

/** Vật to ở ô trên: xếp theo cỡ giảm dần, mỗi ô nhận tối đa `tranSo` đối tượng, đầy thì xuống một trong bốn ô con. */
function toTruoc(c, { tranSo }) {
  const k = MOT_KHUNG(c), nut = [nutMoi(-1, k.x, k.y, k.c)], con = [[-1, -1, -1, -1]], gan = new Int32Array(c.n);
  const thuTu = new Uint32Array(c.n).map((_, i) => i).sort((a, b) => c.co[b] - c.co[a] || a - b);
  for (const v of thuTu) {
    let i = 0;
    while (nut[i].so >= tranSo && nut[i].c > 1) {
      const n = nut[i], h = n.c / 2, q = (c.x[v] >= n.x + h ? 1 : 0) + (c.y[v] >= n.y + h ? 2 : 0);
      if (con[i][q] < 0) { con[i][q] = nut.push(nutMoi(i, n.x + (q & 1) * h, n.y + (q >> 1) * h, h)) - 1; con.push([-1, -1, -1, -1]); }
      i = con[i][q];
    }
    vao(nut[i], c.co[v]);
    gan[v] = i;
  }
  return { nut, gan };
}

const CACH = { 'mot-tep': motTep, luoi, 'to-truoc': toTruoc };
/** `cach`: 'mot-tep' | 'luoi' | 'to-truoc'; `c`: Kho.docCot(). Phần không có đối tượng → cây rỗng. */
export function chia(cach, c, thamSo) {
  if (!Object.hasOwn(CACH, cach)) throw new Error(`không có cách chia ô "${cach}"`);
  return c.n ? CACH[cach](c, thamSo) : { nut: [], gan: new Int32Array(0) };
}

/**
 * Ô nhận một đối tượng vừa sửa, dời hoặc thêm, mà không xếp lại các đối tượng khác. `cay`: mảng nút, có thể dài thêm một nút. `cu`: nút đang chứa nó.
 * → chỉ số nút.
 */
export function nutCho(cay, cach, { x, y, cu = -1 }, { tranSo }) {
  const phu = n => x >= n.x && x < n.x + n.c && y >= n.y && y < n.y + n.c;
  if (cu >= 0 && (cach === 'mot-tep' || phu(cay[cu]))) return cu;
  if (!cay.length) return cay.push(nutMoi(-1, x - LA / 2, y - LA / 2, LA)) - 1;
  if (cach === 'mot-tep') return 0;
  if (cach === 'luoi') {
    let i = -1; // ô nhỏ nhất đang phủ điểm này
    cay.forEach((n, j) => { if (phu(n) && (i < 0 || n.c < cay[i].c || (n.c === cay[i].c && n.cha === i))) i = j; });
    if (i >= 0 && (cay[i].so || !cay.some(n => n.cha === i))) return i;
    const g = cay[0], o = v => Math.floor(v / LA) * LA;
    return cay.push(nutMoi(Math.max(i, 0), g.x + o(x - g.x), g.y + o(y - g.y), LA)) - 1;
  }
  let i = 0; // vật to trước: đi xuống từ gốc tới ô còn chỗ
  while (cay[i].so >= tranSo && cay[i].c > 1) {
    const n = cay[i], h = n.c / 2, qx = x >= n.x + h ? 1 : 0, qy = y >= n.y + h ? 1 : 0;
    const j = cay.findIndex(m => m.cha === i && m.x === n.x + qx * h && m.y === n.y + qy * h);
    if (j < 0) return cay.push(nutMoi(i, n.x + qx * h, n.y + qy * h, h)) - 1;
    i = j;
  }
  return i;
}
