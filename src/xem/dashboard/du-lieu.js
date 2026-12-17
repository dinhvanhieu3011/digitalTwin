// Nguồn dữ liệu của Dashboard: JSON tĩnh (esbuild gói), không gọi mạng.
import duAn from './du-lieu/du-an.json' with { type: 'json' };
import tongQuanKpi from './du-lieu/tong-quan-kpi.json' with { type: 'json' };
import trangThaiHeThong from './du-lieu/trang-thai-he-thong.json' with { type: 'json' };
import canhBao from './du-lieu/canh-bao.json' with { type: 'json' };
import dongThoiGian from './du-lieu/dong-thoi-gian.json' with { type: 'json' };
import datDaiKpi from './du-lieu/dat-dai-kpi.json' with { type: 'json' };
import quyDat from './du-lieu/quy-dat.json' with { type: 'json' };
import thongTinLoJson from './du-lieu/thong-tin-lo.json' with { type: 'json' };
import loTrong from './du-lieu/lo-trong.json' with { type: 'json' };
import quanTracNuocThai from './du-lieu/quan-trac-nuoc-thai.json' with { type: 'json' };

const KHO = {
  'du-an': duAn,
  'tong-quan-kpi': tongQuanKpi,
  'trang-thai-he-thong': trangThaiHeThong,
  'canh-bao': canhBao,
  'dong-thoi-gian': dongThoiGian,
  'dat-dai-kpi': datDaiKpi,
  'quy-dat': quyDat,
  'thong-tin-lo': thongTinLoJson,
  'lo-trong': loTrong,
  'quan-trac-nuoc-thai': quanTracNuocThai,
};

export const DS_DU_LIEU = Object.keys(KHO);

export function layDuLieu(ten) {
  if (!Object.hasOwn(KHO, ten)) throw new Error(`không có dữ liệu: ${ten}`);
  return KHO[ten];
}

const thieu = (v) => v === -1 || v === '' || v == null || (typeof v === 'number' && Number.isNaN(v));
const hoi = (v) => (thieu(v) ? null : v);

/**
 * Thông tin một lô cho bảng chi tiết: phần thật (hàng thuộc tính của tile; -1/''/NaN = thiếu → null)
 * và phần minh họa (thong-tin-lo.json, nếu có).
 */
export function thongTinLo(ma, that) {
  return {
    ma,
    that: that ? { loaiDat: hoi(that.loai_dat), matDo: hoi(that.mat_do), tangCao: hoi(that.tang_cao) } : null,
    minhHoa: Object.hasOwn(thongTinLoJson, ma) ? thongTinLoJson[ma] : null,
  };
}
