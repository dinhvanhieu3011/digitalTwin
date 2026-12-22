// Mốc "cảnh đã hiện" (khung hình đầu có nhà xưởng). Việc không cần cho khung đó — biểu đồ, danh mục tài sản, cây và đèn — chờ mốc này để
// không tranh CPU và băng thông. Cảnh hỏng hoặc quá lâu thì cũng thôi chờ.
let bao;
export const canhDaHien = new Promise(r => { bao = r; });
export const baoCanhDaHien = () => bao();
if (typeof window !== 'undefined') setTimeout(baoCanhDaHien, 5000);
