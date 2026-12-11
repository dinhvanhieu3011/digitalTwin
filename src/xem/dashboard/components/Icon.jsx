// Biểu tượng SVG 24×24 (nét), path chép từ KCN_Digital_Twin_HTML. Tên lạ → không vẽ gì.
const P = (d) => <path d={d} />;

const HINH = {
  'tong-quan': P('M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z'),
  'dat-dai': P('M4 5h7v6H4zM13 5h7v14h-7zM4 13h7v6H4z'),
  'khach-hang': <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></>,
  'ha-tang': <><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  'moi-truong': P('M5 19C5 10 11 5 20 5c0 9-5 15-14 14ZM5 19l7-7'),
  'an-ninh': P('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z'),
  'giao-thong': <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6" /></>,
  'tai-san': P('M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 0-2-2Z'),
  'bao-cao': P('M4 20V10M10 20V4M16 20v-7M22 20H2'),
  dien: P('M13 3 5 14h6l-1 7 8-11h-6l1-7Z'),
  nuoc: P('M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z'),
  'thoat-nuoc': <><path d="M7 15a4 4 0 1 1 1-7.9A5 5 0 0 1 18 9a3.5 3.5 0 0 1 0 7H7Z" /><path d="M9 19l-1 2M13 19l-1 2M17 19l-1 2" /></>,
  xlnt: <><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" /><path d="M7 15h10" /></>,
  cctv: P('M3 7h12v10H3zM15 10l6-3v10l-6-3'),
  xe: <><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></>,
  chuong: P('M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 21h4'),
  'dinh-vi': <><path d="M12 21s-6-6.5-6-11a6 6 0 0 1 12 0c0 4.5-6 11-6 11Z" /><circle cx="12" cy="10" r="2.2" /></>,
  phat: P('M21 3 3 10l7 3 3 7 8-17Z'),
  // Dùng thêm trong màn hình
  dong: P('M6 6l12 12M18 6 6 18'),
  'tai-xuong': P('M12 4v11M7 10l5 5 5-5M5 20h14'),
  tick: P('m5 12 5 5 9-10'),
  'canh-bao': <><path d="M12 4 2 20h20L12 4Z" /><path d="M12 10v4M12 17v.5" /></>,
  tim: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>,
  'dong-ho': <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  khoa: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  'xu-huong': <><path d="M4 18 9 11l4 4 7-9" /><path d="M15 6h5v5" /></>,
  'mui-ten-phai': P('m9 6 6 6-6 6'),
  'mui-ten-xuong': P('m6 9 6 6 6-6'),
  'dong-lenh': <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></>,
  'chi-so': <path d="M4 16a8 8 0 1 1 16 0M12 16l4-5" />,
  'hoat-dong': P('M3 12h4l3-8 4 16 3-8h4'),
};
// Tên trong JSON dữ liệu (kiểu Feather) và biệt danh khác → tên chuẩn ở trên.
const BIET_DANH = {
  zap: 'dien', droplet: 'nuoc', 'cloud-rain': 'thoat-nuoc', filter: 'xlnt', leaf: 'moi-truong', truck: 'xe',
  camera: 'cctv', shield: 'an-ninh', gauge: 'chi-so', activity: 'hoat-dong', bell: 'chuong', pin: 'dinh-vi',
};

export default function Icon({ ten, size = 15 }) {
  const hinh = HINH[BIET_DANH[ten] ?? ten];
  if (!hinh) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {hinh}
    </svg>
  );
}
