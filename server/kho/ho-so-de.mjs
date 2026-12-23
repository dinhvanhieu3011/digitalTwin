// Hồ sơ tài sản dựng sẵn (tai-san/danh-muc.json, chi-tiet-*.json) + các đối tượng đã sửa trong kho lớp. Thuần JS, trang web và máy chủ cùng dùng.
// `de`: { [khoá]: { muc?, chiTiet?, dich?: [x Đông, y Bắc, cao] } | null (đã xoá) } — server/kho/doi-tuong.mjs hoSoDe.

const laObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
const tron = v => Math.round(v * 100) / 100;
/** Gộp `b` vào bản sao của `a`: object gộp từng nhánh, giá trị khác thì thay; null → bỏ trường đó. */
function gop(a, b) {
  const ra = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) if (v === null) delete ra[k]; else ra[k] = laObj(v) ? gop(laObj(ra[k]) ? ra[k] : {}, v) : v;
  return ra;
}
const doi = (p, d) => p.map((v, i) => (i < 3 ? tron(v + (d[i] ?? 0)) : v));

/** Chi tiết của một đối tượng sau khi sửa. */
export function apChiTiet(ct, de) {
  if (!de) return ct;
  const ra = gop(ct ?? {}, de.chiTiet);
  if (de.dich && Array.isArray(ra.truc)) ra.truc = ra.truc.map(t => t.map(p => doi(p, de.dich)));
  return ra;
}
/** Danh mục sau khi sửa (mảng mới; mục không đổi giữ nguyên tham chiếu). */
export function apDanhMuc(ds, de) {
  return ds.flatMap(m => {
    if (!Object.hasOwn(de, m.k)) return [m];
    const d = de[m.k];
    if (!d) return [];
    const ra = gop(m, d.muc);
    if (d.dich) for (const k of ['v', 'g']) if (Array.isArray(ra[k])) ra[k] = doi(ra[k], d.dich);
    return [ra];
  });
}
