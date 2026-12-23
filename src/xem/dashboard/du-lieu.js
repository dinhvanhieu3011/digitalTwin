// Nguồn dữ liệu của Dashboard: JSON tĩnh (esbuild gói), không gọi mạng. Chỉ có số đếm từ quy hoạch, IFC (scripts/saban/dashboard-du-lieu.mjs)
// và số công khai có ghi nguồn. Chưa có số thật thì không hiện, không điền số tạm.
import duAn from './du-lieu/du-an.json' with { type: 'json' };
import quyHoach from './du-lieu/quy-hoach.json' with { type: 'json' };
import haTang from './du-lieu/ha-tang.json' with { type: 'json' };
import nuocThai from './du-lieu/nuoc-thai.json' with { type: 'json' };

const KHO = { 'du-an': duAn, 'quy-hoach': quyHoach, 'ha-tang': haTang, 'nuoc-thai': nuocThai };

export const DS_DU_LIEU = Object.keys(KHO);

export function layDuLieu(ten) {
  if (!Object.hasOwn(KHO, ten)) throw new Error(`không có dữ liệu: ${ten}`);
  return KHO[ten];
}
