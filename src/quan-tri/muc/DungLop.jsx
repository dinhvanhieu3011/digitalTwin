import { bao } from '../Chung.jsx';

function Ma({ children }) {
  const chep = () => navigator.clipboard?.writeText(children).then(() => bao('Đã chép'), () => bao('Trình duyệt không cho chép, hãy bôi đen rồi chép tay', true));
  return <div className="ma"><pre tabIndex={0}>{children}</pre><button type="button" className="nut" onClick={chep}>Chép</button></div>;
}
/** Cách trang web và phần mềm khác lấy lớp này. Địa chỉ cố định: công bố bản mới thì các nơi đang nối tự thấy. */
export function DungLop({ l, t, duAn, chung }) {
  const g = chung.congKhai.replace(/\/$/, ''), khac = duAn === 'songkhoai' ? '' : `, duAn: '${duAn}'`;
  return (
    <>
      {t.dangDung == null && <p className="cho">Lớp chưa công bố nên các địa chỉ dưới đây chưa chạy.</p>}
      <h3>Trong trang web của mình</h3>
      <Ma>{`import { moKhoLop } from './src/lop/index.js';\n\nconst kho = await moKhoLop({ canh, camera, renderer${khac} });\nkho.bat('${l.ma}');                       // hiện, tắt: kho.tat('${l.ma}')\nconst vat = kho.chonTai(x, y);            // bấm trúng vật nào: { lop, khoa }\nconst hoSo = await kho.xem('${l.ma}', vat.khoa);\n// mỗi khung hình: kho.capNhat();`}</Ma>
      <h3>Tra dữ liệu, nối từ QGIS</h3>
      <p className="mo">Trong QGIS: thêm nguồn "OGC API - Features" với địa chỉ thứ nhất.</p>
      <Ma>{`${g}/ogc/${duAn}`}</Ma>
      <Ma>{`${g}/ogc/${duAn}/collections/${l.ma}/items?limit=100`}</Ma>
      <h3>Hình 3D cho Cesium, QGIS và phần mềm đọc 3D Tiles</h3>
      {l.tile.map(x => <Ma key={x}>{`${g}/3d/${duAn}/${x}/tileset.json`}</Ma>)}
      <h3>Trang mẫu</h3>
      <p><a href={`${g}/vi-du/lop.html${duAn === 'songkhoai' ? '' : `?du-an=${duAn}`}`} target="_blank" rel="noreferrer">Mở trang mẫu dùng lớp</a></p>
    </>
  );
}
