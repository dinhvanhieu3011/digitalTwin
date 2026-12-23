import { useEffect, useMemo, useState } from 'react';
import { choViec, goi, lam, taiLen, useViec } from './goi.js';
import { dungLuong, tomTatHinh, vn } from './dinh-dang.js';
import { Cong, Hop, O } from './Chung.jsx';
import { tamNhin } from './Canh.jsx';
import { chonMoHinh, LOP_MOI, XemMoHinh } from './ThemMoHinh.jsx';
import { CachVe } from './muc/HienThi.jsx';
import { duongRanh, useRanh } from './muc/O.jsx';

const MAU = ['#e5484d', '#0b6b70', '#f59e0b', '#8b5cf6', '#3b82f6', '#2f9e44', '#c2410c', '#be185d'], MOI = ':moi';
const tenTuTep = t => { const s = t.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'Lớp mới'; };
/** Thay dữ liệu: giữ cách vẽ cũ, bỏ những phần dựa vào cột không còn trong tệp mới (máy chủ cũng làm vậy: nap-tep.mjs giuCot). */
function giuCachVe(cu, cot) {
  const ra = Object.fromEntries(Object.entries(cu).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([c, v]) => !c.startsWith('cot') || cot.includes(v)))]));
  if (ra.doCao?.nguon === 'cot' && !ra.doCao.cot) delete ra.doCao;
  return ra;
}

/**
 * Thả tệp → tải lên → máy chủ đọc thử → xem lại và chỉnh → thêm lớp (hoặc thay dữ liệu của lớp `thay`). Tệp là mô hình 3D thì thành một vật trong lớp mô hình: `lopMoHinh`: các lớp
 * mô hình của dự án đang mở, `vaoLop`: lớp chọn sẵn, `thayVat`: { lop, khoa, ten } vật được thay mô hình. `xong(dự án, lớp, { khoa, sua: mở luôn phần đặt chỗ } | undefined)`.
 */
export function ThemDuLieu({ thay, thayVat, vaoLop, lopMoHinh = [], tepDau, chung, duAn, dsDuAn, dong, xong }) {
  const [buoc, setBuoc] = useState('chon'), [tienDo, setTienDo] = useState(0), [tep, setTep] = useState(null), [thu, setThu] = useState(null), [chon, setChon] = useState({}), [loi, setLoi] = useState(null), [da, setDa] = useState(duAn ?? MOI), [viecId, setViecId] = useState(null);
  const viec = useViec().find(v => v.id === viecId), ten = thay ? `Thay dữ liệu lớp ${thay.ten}` : thayVat ? `Thay mô hình của ${thayVat.ten}` : vaoLop ? 'Thêm mô hình' : 'Thêm dữ liệu', laMoHinh = thu?.kieu === 'mo-hinh', lopCo = da === duAn ? lopMoHinh : [];

  /** `t`: tệp đã tải lên; `cu`: các lựa chọn đang có; `them`: cách đọc mới (hệ toạ độ, cột toạ độ, lớp trong tệp zip). */
  const docThu = async (t, cu, them, duAnDoc = da) => {
    const doc = { ...cu.doc, ...them };
    setBuoc('doc'); setLoi(null);
    try {
      const { ketQua: r } = await lam('/api/doc-thu', { duAn: duAnDoc === MOI ? null : duAnDoc, tep: t.tep, ...doc });
      if (r.kieu === 'mo-hinh') {
        if (duAnDoc === MOI) throw new Error('mô hình cần một dự án để đặt vào: hãy thêm một tệp bản đồ của khu trước');
        if (thay) throw new Error('đây là mô hình 3D, còn lớp này chứa dữ liệu bản đồ');
        setThu(r); setChon({ ...(r.nhieu ? cu : chonMoHinh(r, { ten: tenTuTep(doc.trong?.split('/').pop() ?? t.ten), lopCo, vaoLop, cu })), doc }); setBuoc('xem');
        return;
      }
      if (thayVat || vaoLop) throw new Error('đây không phải là mô hình 3D: chọn tệp GLB, OBJ, hoặc .zip chứa mô hình và ảnh');
      const cot = r.cot?.map(x => x.ten) ?? [], giu = (truoc, goiY) => (truoc !== undefined && (truoc === null || cot.includes(truoc)) ? truoc : goiY ?? null);
      setThu(r);
      setChon({ ten: cu.ten ?? tenTuTep(t.ten), tenDuAn: cu.tenDuAn ?? tenTuTep(t.ten), mau: cu.mau ?? thay?.mau ?? MAU[Math.floor(Math.random() * MAU.length)], boLoi: false, congBo: cu.congBo ?? chung.macDinh.congBo, ngam: cu.ngam ?? r.goiY?.ngam ?? false, doc,
        cachVe: thay ? giuCachVe(thay.cachVe, cot) : r.cachVe, cotKhoa: giu(cu.cotKhoa ?? thay?.nguon?.cotKhoa, r.goiY?.khoa), cotTen: giu(cu.cotTen ?? thay?.cotTen, r.goiY?.ten) });
      setBuoc('xem');
    } catch (e) { setLoi(e.message); setBuoc('chon'); }
  };
  const nhanTep = async f => {
    if (!f) return;
    if (f.size > chung.tepMB * 1048576) { setLoi(`Tệp lớn hơn ${chung.tepMB} MB.`); return; }
    setBuoc('tai'); setTienDo(0); setLoi(null);
    try { const t = await taiLen(f, setTienDo); setTep(t); await docThu(t, {}, {}); } catch (e) { setLoi(e.message); setBuoc('chon'); }
  };
  useEffect(() => { if (tepDau) nhanTep(tepDau); }, []); // chỉ một lần, lúc mở
  const guiMoHinh = async () => {
    const vat = thayVat ? { lop: thayVat.lop, thay: thayVat.khoa } : { ten: chon.ten, ...(chon.lop === LOP_MOI ? { tenLop: chon.tenLop, ngam: chon.ngam } : { lop: chon.lop }), ...(thu.viTri && chon.theoTep ? {} : { dat: { ll: tamNhin() ?? undefined, kieuCao: 'dat', soCao: 0, huong: 0 } }) };
    const r = await goi(`/api/du-an/${da}/nap-mo-hinh`, { tep: tep.tep, tenTep: tep.ten, ...chon.doc, tiLe: chon.tiLe, lat: chon.lat, ...vat });
    setViecId(r.viec);
    const v = await choViec(r.viec);
    if (v.trangThai === 'xong') xong(da, r.ma, { khoa: v.ketQua.khoa, sua: !thayVat }); else { setLoi(v.loi ?? 'Việc đã bị huỷ.'); setBuoc('xem'); }
  };
  const doiDuAn = v => { setDa(v); docThu(tep, chon, { he: undefined, daoTruc: undefined }, v); };

  const gui = async e => {
    e.preventDefault(); setLoi(null); setBuoc('lam'); setViecId(null);
    try {
      if (laMoHinh) { await guiMoHinh(); return; }
      let ma = da;
      if (da === MOI) { const [t, n, d, b] = thu.hop; ma = (await lam('/api/du-an', { ten: chon.tenDuAn, goc: { lon: (t + d) / 2, lat: (n + b) / 2 } })).ma; setDa(ma); }
      const r = await goi(`/api/du-an/${ma}/nap`, { tep: tep.tep, tenTep: tep.ten, ...(thay ? { thay: thay.ma } : { ten: chon.ten, ngam: chon.ngam, tuDong: { congBo: chon.congBo } }), mau: chon.mau, cachVe: chon.cachVe, cotKhoa: chon.cotKhoa, cotTen: chon.cotTen, boLoi: chon.boLoi, ...chon.doc, he: thu.he.ma, daoTruc: thu.he.daoTruc });
      setViecId(r.viec);
      const v = await choViec(r.viec);
      if (v.trangThai === 'xong') xong(ma, r.ma); else { setLoi(v.loi ?? 'Việc đã bị huỷ.'); setBuoc('xem'); }
    } catch (x) { setLoi(x.message); setBuoc('xem'); }
  };

  return (
    <Hop ten={buoc === 'xem' && tep ? tep.ten : ten} dong={dong} khoa={buoc === 'tai'} rong={buoc === 'xem'}>
      {buoc === 'chon' && <Tha chung={chung} nhan={nhanTep} loi={loi} dong={dong} chiMoHinh={!!(vaoLop || thayVat)} chiDuLieu={!!thay} />}
      {(buoc === 'tai' || buoc === 'doc') && <div role="status">{buoc === 'tai' ? <>Đang tải lên… <progress value={tienDo} /></> : 'Máy chủ đang đọc tệp…'}</div>}
      {buoc === 'xem' && laMoHinh && <form onSubmit={gui}>
        <XemMoHinh {...{ thu, chon, setChon, lopCo, thayVat, tep }} docLai={o => docThu(tep, chon, o)} />
        {loi && <p className="loi" role="alert">{loi}</p>}
        <div className="chan"><button type="button" className="nut" onClick={() => { setThu(null); setBuoc('chon'); }}>Chọn tệp khác</button>{!thu.nhieu && <button type="submit" className="nut chinh" disabled={!thayVat && (!chon.ten?.trim() || (chon.lop === LOP_MOI && !chon.tenLop?.trim()))}>{thayVat ? 'Thay mô hình' : 'Thêm vào cảnh'}</button>}</div>
      </form>}
      {buoc === 'xem' && !laMoHinh && <form onSubmit={gui}>
        <XemLai {...{ thu, chon, setChon, chung, thay, da, dsDuAn, doiDuAn, tep }} docLai={o => docThu(tep, chon, o)} />
        {loi && <p className="loi" role="alert">{loi}</p>}
        <div className="chan"><button type="button" className="nut" onClick={() => { setThu(null); setBuoc('chon'); }}>Chọn tệp khác</button><button type="submit" className="nut chinh" disabled={!thu?.tong || !!thu.he?.hong || (thu.loi.so > 0 && !chon.boLoi) || (!thay && !chon.ten?.trim())}>{thay ? 'Thay dữ liệu' : 'Thêm lớp'}</button></div>
      </form>}
      {buoc === 'lam' && <>
        <p role="status">{viec?.trangThai === 'cho' ? 'Đang chờ việc khác xong…' : 'Máy chủ đang xử lý…'}</p>
        <ol className="viec">{(viec?.nhatKy ?? []).map((d, i, a) => <li key={i} className={i === a.length - 1 ? 'dang' : 'roi'}>{d.trim()}</li>)}</ol>
        <div className="chan"><button type="button" className="nut" onClick={dong}>Đóng, để máy chủ làm tiếp</button></div>
      </>}
    </Hop>
  );
}

function Tha({ chung, nhan, loi, dong, chiMoHinh, chiDuLieu }) {
  const [tren, setTren] = useState(false);
  return <>
    <label className={`tha${tren ? ' tren' : ''}`} onDragOver={e => { e.preventDefault(); setTren(true); }} onDragLeave={() => setTren(false)} onDrop={e => { e.preventDefault(); e.stopPropagation(); setTren(false); nhan(e.dataTransfer.files[0]); }}>
      <b>Thả tệp vào đây, hoặc bấm để chọn</b>{!chiMoHinh && <span className="mo">Bản đồ: GeoJSON, CSV có cột toạ độ, Shapefile nén .zip.</span>}{!chiDuLieu && <span className="mo">Mô hình 3D: GLB, OBJ, hoặc .zip gồm mô hình và ảnh.</span>}<span className="mo">Tối đa {vn(chung.tepMB)} MB.</span>
      <input type="file" accept={[...(chiMoHinh ? [] : ['.geojson', '.json', '.csv', '.txt', '.tsv']), ...(chiDuLieu ? [] : ['.glb', '.gltf', '.obj']), '.zip'].join()} onChange={e => nhan(e.target.files[0])} />
    </label>
    {loi && <p className="loi" role="alert">{loi}</p>}
    <p className="mo nho">{chiMoHinh ? 'Máy chủ dựng ba mức chi tiết: nhìn xa thì nhẹ, lại gần thì đủ nét.' : 'Máy chủ tự nhận hệ toạ độ (kinh vĩ độ, VN-2000, UTM), tự dựng hình 3D và chọn cách hiển thị nhanh nhất. Bạn xem lại trước khi thêm.'}</p>
    <div className="chan"><button type="button" className="nut" onClick={dong}>Đóng</button></div>
  </>;
}

function XemLai({ thu, chon, setChon, chung, thay, da, dsDuAn, doiDuAn, docLai, tep }) {
  const dat = o => setChon(c => ({ ...c, ...o })), loai = Object.keys(thu.loaiHinh ?? {}).filter(k => thu.loaiHinh[k]);
  if (thu.nhieu) return <O nhan={`Tệp có ${thu.nhieu.length} lớp, chọn một`}><select defaultValue="" onChange={e => docLai({ trong: e.target.value })}><option value="" disabled>Chọn lớp…</option>{thu.nhieu.map(n => <option key={n}>{n}</option>)}</select></O>;
  if (thu.thieuToaDo) return <ChonCot cot={thu.cotTep} docLai={docLai} />;
  const lo = thu.loi;
  return <>
    <p>{thu.tong ? <>Tìm thấy <b>{tomTatHinh(thu.loaiHinh)}</b>, {thu.cot.length} cột, {dungLuong(tep.co)}.</> : 'Không có đối tượng nào dùng được.'}{thu.cao && <> {vn(thu.cao.so)} đối tượng có cao độ, từ {vn(thu.cao.thap)} đến {vn(thu.cao.cao)} m.</>}</p>
    {!!thu.tong && <div className="xem-lai">
      <BanDo thu={thu} duAn={da === MOI ? null : da} goc={dsDuAn.find(d => d.ma === da)?.goc} mau={chon.mau} />
      <div>
        <O nhan="Hệ toạ độ"><select value={thu.he.ma} onChange={e => docLai({ he: e.target.value, daoTruc: undefined })}>{!chung.he.some(h => h.ma === thu.he.ma) && <option value={thu.he.ma}>{thu.he.ma}</option>}{chung.he.map(h => <option key={h.ma} value={h.ma}>{h.ten}</option>)}</select></O>
        <p className={thu.he.chac && !thu.he.hong ? 'mo nho' : 'cho nho'}>{thu.he.hong ? `${vn(thu.he.hong)} đối tượng rơi ra ngoài Trái đất: chọn hệ khác.` : thu.he.ghi?.la ? `Lưu ý: ${thu.he.ghi.la}. Đang dùng hệ đoán được, hãy nhìn bản đồ để kiểm.` : thu.he.chac ? 'Máy chủ tự nhận.' : 'Máy chủ đoán, hãy nhìn bản đồ để kiểm.'}</p>
        <Cong checked={thu.he.daoTruc} onChange={e => docLai({ he: thu.he.ma, daoTruc: e.target.checked })}>Đảo hai trục <span className="mo">(tệp ghi hướng Bắc trước)</span></Cong>
        {thu.xa?.so > 0 && <p className="cho nho">{vn(thu.xa.so)} đối tượng cách khu hơn 10 km, xa nhất {vn(thu.xa.km)} km. Kiểm lại hệ toạ độ{dsDuAn.length ? ' hoặc dự án' : ''}.</p>}
      </div>
    </div>}
    {lo.so > 0 && <div className="loi-dong"><p><b>{vn(lo.so)} dòng lỗi</b></p><ul>{lo.ds.slice(0, 5).map(x => <li key={x.so}>{thu.donVi} {x.so}: {x.loi}</li>)}{lo.so > 5 && <li>và {vn(lo.so - 5)} dòng nữa</li>}</ul>{!!thu.tong && <Cong checked={chon.boLoi} onChange={e => dat({ boLoi: e.target.checked })}>Bỏ qua các dòng này</Cong>}</div>}
    {!!thu.tong && <>
      {thay && <p className="cho">Toàn bộ đối tượng cũ được thay bằng tệp này; các chỗ đã sửa tay không còn. Bản đang công bố giữ nguyên tới khi bạn công bố.</p>}
      <div className="luoi">
        {!thay && <O nhan="Tên lớp"><input value={chon.ten} maxLength={120} required onChange={e => dat({ ten: e.target.value })} /></O>}
        {!thay && <O nhan="Dự án"><select value={da} onChange={e => doiDuAn(e.target.value)}>{dsDuAn.map(d => <option key={d.ma} value={d.ma}>{d.ten}</option>)}<option value={MOI}>Dự án mới…</option></select></O>}
        {!thay && da === MOI && <O nhan="Tên dự án"><input value={chon.tenDuAn} maxLength={120} required onChange={e => dat({ tenDuAn: e.target.value })} /></O>}
        <O nhan="Màu"><input type="color" value={chon.mau} onChange={e => dat({ mau: e.target.value })} /></O>
        <O nhan="Cột mã" ghi={chon.cotKhoa ? 'Mỗi vật một mã, không trùng' : 'Không có mã thì lần thay tệp sau không khớp lại được từng vật'}><select value={chon.cotKhoa ?? ''} onChange={e => dat({ cotKhoa: e.target.value || null })}><option value="">Tự đánh số</option>{thu.cot.map(c => <option key={c.ten}>{c.ten}</option>)}</select></O>
        <O nhan="Cột tên"><select value={chon.cotTen ?? ''} onChange={e => dat({ cotTen: e.target.value || null })}><option value="">Không có</option>{thu.cot.map(c => <option key={c.ten}>{c.ten}</option>)}</select></O>
        <CachVe cv={chon.cachVe} doi={cachVe => dat({ cachVe })} loai={loai} cot={thu.cot} coZ={thu.coCao} />
      </div>
      <details className="nang-cao"><summary>Các cột trong tệp</summary><div className="cuon"><table><thead><tr><th>Cột</th><th>Kiểu</th><th>Ví dụ</th><th className="so">Có giá trị</th></tr></thead><tbody>{thu.cot.map(c => <tr key={c.ten}><td>{c.ten}</td><td>{c.kieu === 'so' ? 'số' : 'chữ'}</td><td>{c.mau.join(', ')}</td><td className="so">{vn(c.co)}</td></tr>)}</tbody></table></div></details>
      {!thay && <Cong checked={chon.ngam} onChange={e => dat({ ngam: e.target.checked })}>Lớp ngầm <span className="mo">(người xem thấy trong nhóm Mạng ngầm, ở chế độ nhìn dưới đất)</span></Cong>}
      {!thay && <Cong checked={chon.congBo} onChange={e => dat({ congBo: e.target.checked })}>Công bố ngay khi xử lý xong</Cong>}
    </>}
  </>;
}

function ChonCot({ cot, docLai }) {
  const [x, setX] = useState(''), [y, setY] = useState(''), ds = <><option value="" disabled>Chọn cột…</option>{cot.map(c => <option key={c}>{c}</option>)}</>;
  return <><p>Máy chủ chưa biết cột nào là toạ độ. Bạn chỉ giúp:</p><div className="luoi"><O nhan="Kinh độ, hoặc X (hướng Đông)"><select value={x} onChange={e => setX(e.target.value)}>{ds}</select></O><O nhan="Vĩ độ, hoặc Y (hướng Bắc)"><select value={y} onChange={e => setY(e.target.value)}>{ds}</select></O></div><p><button type="button" className="nut" disabled={!x || !y || x === y} onClick={() => docLai({ cotX: x, cotY: y })}>Đọc lại</button></p></>;
}

/** Chỗ dữ liệu rơi xuống so với ranh các lô của dự án: sai hệ toạ độ là thấy ngay. */
function BanDo({ thu, duAn, goc, mau }) {
  const ranh = useRanh(duAn), d = useMemo(() => duongRanh(ranh), [ranh]);
  if (!thu.hop) return <div className="ban-do" />;
  const g = goc ?? { lon: (thu.hop[0] + thu.hop[2]) / 2, lat: (thu.hop[1] + thu.hop[3]) / 2 }, kx = 111320 * Math.cos(g.lat * Math.PI / 180), P = thu.mau.map(([a, b]) => [(a - g.lon) * kx, -(b - g.lat) * 110574]);
  const h = [Infinity, Infinity, -Infinity, -Infinity], gop = (x, y) => { h[0] = Math.min(h[0], x); h[1] = Math.min(h[1], y); h[2] = Math.max(h[2], x); h[3] = Math.max(h[3], y); };
  for (const p of P) gop(...p);
  for (const v of ranh ?? []) for (let i = 0; i < v.length; i += 2) gop(v[i], -v[i + 1]);
  const w = Math.max(h[2] - h[0], (h[3] - h[1]) * 1.6, 40), c = Math.max(h[3] - h[1], w / 1.6), cx = (h[0] + h[2]) / 2, cy = (h[1] + h[3]) / 2;
  return <svg className="ban-do" viewBox={`${cx - w * 0.54} ${cy - c * 0.54} ${w * 1.08} ${c * 1.08}`} role="img" aria-label="Vị trí dữ liệu so với ranh các lô"><path d={d} fill="#e6ecee" stroke="#9fb0b7" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />{P.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={w * 0.006} fill={mau} />)}</svg>;
}
