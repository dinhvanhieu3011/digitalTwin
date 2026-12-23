// Hàm thuần của màn Tổng quan — không DOM, không React.
import { layDuLieu } from './du-lieu.js';
import { quyDat } from './dat-dai.js';
import { fmtSo } from './logic.js';

/** Chỉ số đầu màn: quy hoạch, thiết kế IFC, và công suất xử lý nước thải chủ đầu tư công bố. */
export function kpiTongQuan() {
  const q = quyDat(), h = layDuLieu('ha-tang'), n = layDuLieu('nuoc-thai'), cn = q.nhom.find((x) => x.ma === 'cong-nghiep');
  return [
    { nhan: 'Tổng diện tích các lô', giaTri: q.tongHa, donVi: 'ha', phu: `${q.soLo} lô theo quy hoạch` },
    { nhan: 'Đất công nghiệp', giaTri: cn.ha, donVi: 'ha', phu: `${cn.soLo} lô` },
    { nhan: 'Tuyến ống và cáp', giaTri: h.km, donVi: 'km', phu: 'theo thiết kế IFC' },
    { nhan: 'Công suất xử lý nước thải', giaTri: n.congSuatToanKcm3Ngay, donVi: 'm³/ngày', phu: `theo ${n.nguon.ten}` },
    { nhan: 'Đèn chiếu sáng', giaTri: h.den, donVi: 'đèn', phu: 'theo thiết kế IFC' },
    { nhan: 'Cây xanh', giaTri: h.cay, donVi: 'cây', phu: 'theo thiết kế IFC' },
  ];
}

const TEN_MANG = {
  'cap-nuoc': ['Cấp nước', 'nuoc'], 'tai-su-dung': ['Nước tái sử dụng', 'nuoc'], 'thoat-mua': ['Thoát nước mưa', 'thoat-nuoc'], 'thoat-thai': ['Thoát nước thải', 'xlnt'],
  'dien-trung-the': ['Điện trung thế', 'dien'], 'dien-ha-the': ['Điện hạ thế', 'dien'], 'chieu-sang': ['Chiếu sáng', 'dien'], 'thong-tin': ['Thông tin liên lạc', 'hoat-dong'],
};
/** Từng mạng hạ tầng: { ma, ten, icon, dong, daLam (0…1) }. */
export const dsHaTang = () => layDuLieu('ha-tang').mang.map(({ ma, km, thietBi, daLam }) => ({ ma, ten: TEN_MANG[ma][0], icon: TEN_MANG[ma][1], dong: `${fmtSo(km)} km · ${fmtSo(thietBi, 0)} thiết bị`, daLam }));

/** Số liệu trên trang lấy từ đâu, phần nào còn phải xác nhận, phần nào chưa có. Sửa ở đây khi có thêm nguồn. */
export const NGUON_SO_LIEU = Object.freeze([
  { ma: 'co', ten: 'Theo hồ sơ', mau: '#7CC4A0', muc: [
    ['Lô đất', 'Quy hoạch'],
    ['Đường, hè, kênh, hồ', 'Thiết kế IFC'],
    ['Mạng ngầm, đèn, cây xanh', 'Thiết kế IFC'],
    [`${layDuLieu('quy-hoach').coCongTrinh.length} công trình`, 'Dựng theo ảnh vệ tinh'],
  ] },
  { ma: 'suy-ra', ten: 'Ước tính, cần xác nhận', mau: '#F2A93B', muc: [
    ['Phần đã thi công', 'Suy từ tiến độ đường'],
    ['Cao độ mặt lô', 'Suy từ mặt đường bên cạnh'],
    ['Chỗ nối giữa các ống', 'Suy từ vị trí đầu ống'],
    ['Vị trí mạng cấp nước', 'Chờ đơn vị thiết kế'],
  ] },
  { ma: 'chua-co', ten: 'Chưa có dữ liệu', mau: '#7D838B', muc: [
    ['Điện, nước, nước thải theo giờ', null],
    ['Môi trường, camera, giao thông', null],
    ['Khách thuê, hợp đồng, giá thuê', null],
    ['Ngày lắp đặt, lịch bảo trì', null],
    ['Công trình trên các lô còn lại', null],
  ] },
]);
