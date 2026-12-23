// Nhóm "Xử lý nước thải" của thẻ công trình XLNT — hàm thuần, không DOM. Chỉ có số chủ đầu tư công bố; chưa có số đo của trạm nên không hiện chỉ tiêu nào.
const fmt0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** `muc` = mục danh mục (khoá `lo:<mã>`, `l` = công năng), `du` = nội dung nuoc-thai.json → [{ ten, nguon, dong: [[nhãn, giá trị]] }]; không phải trạm có tên trong `du.tram` → []. */
export function nhomNuocThai(muc, du) {
  const ma = typeof muc?.k === 'string' && muc.k.startsWith('lo:') && muc.l === 'xlnt' ? muc.k.slice(3) : null;
  if (!ma || !Object.hasOwn(du?.tram ?? {}, ma)) return [];
  const dong = [['Trạm', du.tram[ma]]];
  if (typeof du.congSuatToanKcm3Ngay === 'number') dong.push(['Công suất xử lý toàn KCN', `${fmt0.format(du.congSuatToanKcm3Ngay)} m³/ngày`]);
  if (typeof du.tyLeNuocThaiTrenNuocCap === 'number') dong.push(['Lượng nước thải tính theo', `${fmt0.format(Math.round(du.tyLeNuocThaiTrenNuocCap * 100))} % lượng nước cấp sử dụng hàng tháng`]);
  return [{ ten: 'Xử lý nước thải', nguon: du.nguon?.ten ?? null, dong }];
}
