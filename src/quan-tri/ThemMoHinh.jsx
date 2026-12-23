import { dungLuong, vn } from './dinh-dang.js';
import { kichThuocCua } from '../../server/kho/dat-mo-hinh.mjs';
import { Cong, O, Seg } from './Chung.jsx';

const DON_VI = [[1, 'Mét'], [0.01, 'Xăng-ti-mét'], [0.001, 'Mi-li-mét'], [0.3048, 'Feet'], [0.0254, 'Inch']], m1 = v => vn(Math.round(v * (v < 10 ? 100 : 10)) / (v < 10 ? 100 : 10));
export const LOP_MOI = ':lop-moi';
/** Các lựa chọn ban đầu cho mô hình vừa đọc thử. `lopCo`: các lớp mô hình đang có của dự án, `vaoLop`: mở hộp từ trang của lớp nào. */
export const chonMoHinh = (thu, { ten, lopCo, vaoLop, cu = {} }) => ({ ten: cu.ten ?? ten, lop: cu.lop ?? vaoLop ?? lopCo[0]?.ma ?? LOP_MOI, tenLop: cu.tenLop ?? 'Công trình', ngam: cu.ngam ?? false, tiLe: thu.tiLe, lat: thu.lat, theoTep: !!thu.viTri });

/** Hai hình phẳng của khối bao, cạnh một người cao 1,7 m: sai đơn vị hay sai trục đứng là thấy ngay. */
function HinhCo({ co: [d, b, c] }) {
  const lon = Math.max(d, c, 1.7), W = lon * 1.35, H = Math.max(c, 1.7) * 1.12, w2 = Math.max(d, b) * 1.12, nguoi = Math.max(1.7, H * 0.012);
  return <div className="hinh-co">
    <figure><svg viewBox={`${-W / 2} ${-H} ${W} ${H * 1.04}`} role="img" aria-label="Nhìn từ trước, có một người đứng cạnh"><rect x={-d / 2 - lon * 0.05} y={-c} width={d} height={c} fill="var(--nhan2)" stroke="var(--nhan)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <g transform={`translate(${d / 2 + lon * 0.08} 0) scale(${nguoi / 1.7})`} fill="var(--cho)"><circle cx={0} cy={-1.58} r={0.13} /><rect x={-0.17} y={-1.42} width={0.34} height={0.75} rx={0.1} /><rect x={-0.14} y={-0.72} width={0.11} height={0.72} /><rect x={0.03} y={-0.72} width={0.11} height={0.72} /></g>
      <line x1={-W / 2} x2={W / 2} y1={0} y2={0} stroke="var(--chu2)" vectorEffect="non-scaling-stroke" /></svg><figcaption>Nhìn từ trước</figcaption></figure>
    <figure><svg viewBox={`${-w2 / 2} ${-w2 / 2} ${w2} ${w2}`} role="img" aria-label="Nhìn từ trên xuống"><rect x={-d / 2} y={-b / 2} width={d} height={b} fill="var(--nhan2)" stroke="var(--nhan)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" /></svg><figcaption>Nhìn từ trên</figcaption></figure>
  </div>;
}

/** Xem lại một mô hình vừa đọc: cỡ, đơn vị, trục đứng, vào lớp nào. `thayVat`: đang thay mô hình của một vật có sẵn. */
export function XemMoHinh({ thu, chon, setChon, lopCo, thayVat, tep, docLai }) {
  const dat = o => setChon(c => ({ ...c, ...o }));
  if (thu.nhieu) return <O nhan={`Tệp có ${thu.nhieu.length} mô hình, chọn một`}><select defaultValue="" onChange={e => docLai({ trong: e.target.value })}><option value="" disabled>Chọn mô hình…</option>{thu.nhieu.map(n => <option key={n}>{n}</option>)}</select></O>;
  const co = kichThuocCua(thu.coTep, chon), lon = Math.max(...co), la = lon > 2000 || lon < 0.2, laO = thu.dinhDang === 'obj';
  return <>
    <p>Mô hình {thu.dinhDang === 'gltf' ? 'glTF' : thu.dinhDang.toUpperCase()}, <b>{vn(thu.tamGiac)} tam giác</b>, {thu.soAnh ? `${vn(thu.soAnh)} ảnh` : 'không có ảnh'}, {dungLuong(tep.co)}.</p>
    {thu.anhThieu.length > 0 && <div className="loi-dong"><p><b>Thiếu {thu.anhThieu.length} tệp đi kèm</b></p><ul>{thu.anhThieu.slice(0, 5).map(x => <li key={x}>{x}</li>)}{thu.anhThieu.length > 5 && <li>và {thu.anhThieu.length - 5} tệp nữa</li>}</ul><p className="mo">Chỗ đó sẽ là màu trơn. Muốn đủ ảnh, hãy nén mô hình cùng các tệp ảnh (PNG, JPG) vào một tệp .zip rồi tải lại.</p></div>}
    <div className="xem-lai">
      <HinhCo co={co} />
      <div>
        <p>Rộng <b>{m1(co[0])}</b> m, sâu <b>{m1(co[1])}</b> m, cao <b>{m1(co[2])}</b> m.</p>
        {la && <p className="cho nho">Cỡ này lạ so với một công trình. Kiểm lại đơn vị.</p>}
        <O nhan="Đơn vị trong tệp" ghi={laO ? 'OBJ không ghi đơn vị, máy đoán theo cỡ' : 'Theo chuẩn thì luôn là mét'}><select value={chon.tiLe} onChange={e => dat({ tiLe: Number(e.target.value) })}>{!DON_VI.some(([v]) => v === chon.tiLe) && <option value={chon.tiLe}>{vn(chon.tiLe)} m</option>}{DON_VI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></O>
        <div className="o"><span>Trục nào hướng lên trời</span><Seg nhan="Trục hướng lên" gia={chon.lat} doi={lat => dat({ lat })} ds={[[0, 'Y'], [270, 'Z']]} /><small>Mô hình nằm nghiêng thì đổi sang trục kia</small></div>
      </div>
    </div>
    {!thayVat && <div className="luoi">
      <O nhan="Tên"><input value={chon.ten} maxLength={200} required onChange={e => dat({ ten: e.target.value })} /></O>
      <O nhan="Đưa vào lớp"><select value={chon.lop} onChange={e => dat({ lop: e.target.value })}>{lopCo.map(l => <option key={l.ma} value={l.ma}>{l.ten}</option>)}<option value={LOP_MOI}>Lớp mới…</option></select></O>
      {chon.lop === LOP_MOI && <O nhan="Tên lớp mới"><input value={chon.tenLop} maxLength={120} required onChange={e => dat({ tenLop: e.target.value })} /></O>}
    </div>}
    {!thayVat && chon.lop === LOP_MOI && <Cong checked={chon.ngam} onChange={e => dat({ ngam: e.target.checked })}>Lớp ngầm <span className="mo">(bể, hầm, cống: người xem thấy trong nhóm Mạng ngầm)</span></Cong>}
    {thayVat ? <p className="mo">Mô hình mới đứng đúng chỗ của mô hình cũ. Lệch thì sửa lại chỗ đặt sau.</p>
      : thu.viTri ? <Cong checked={chon.theoTep} onChange={e => dat({ theoTep: e.target.checked })}>Đặt theo toạ độ có sẵn trong tệp <span className="mo">({thu.viTri.ll[1].toFixed(6)}, {thu.viTri.ll[0].toFixed(6)}, cao độ {vn(thu.viTri.caoDo)} m)</span></Cong>
        : <p className="mo">Mô hình hiện ở giữa hình đang xem. Bước sau bạn kéo nó tới chỗ cần đặt, hoặc gõ toạ độ.</p>}
  </>;
}
