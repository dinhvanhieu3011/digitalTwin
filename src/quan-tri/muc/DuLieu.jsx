import { useEffect, useMemo, useState } from 'react';
import { GOC, goi } from '../goi.js';
import { giaTriHien, nhanCot, vn } from '../dinh-dang.js';
import { Hop, O, ONhapSo } from '../Chung.jsx';
import { ChoDat, datDoi } from './ChoDat.jsx';

const MOI_TRANG = 50;
/** Cột tên đứng đầu, mã đứng cuối nếu đã có tên: người xem nhận ra vật bằng tên trước. */
function xepCot(l) {
  const ten = l.cot.find(c => c.ten === l.cotTen), khoa = l.cot.filter(c => c.ten === 'khoa' || c.ten === l.nguon?.cotKhoa), con = l.cot.filter(c => c !== ten && !khoa.includes(c));
  return ten ? [ten, ...con, ...khoa] : [...khoa, ...con];
}

export function DuLieu({ l, t, goc, chay, dangLam, chon, setChon, vat, bay, sua, setSua, dat, setDat, them }) {
  const [go, setGo] = useState(''), [tim, setTim] = useState(''), [sap, setSap] = useState(null), [giam, setGiam] = useState(false), [tu, setTu] = useState(0), [r, setR] = useState(null), [loi, setLoi] = useState(null);
  const cot = useMemo(() => xepCot(l), [l]);
  useEffect(() => { const h = setTimeout(() => { setTim(go); setTu(0); }, 250); return () => clearTimeout(h); }, [go]);
  useEffect(() => {
    const ac = new AbortController(), q = new URLSearchParams({ tu, so: MOI_TRANG, ...(tim ? { tim } : {}), ...(sap ? { sap, ...(giam ? { giam: 1 } : {}) } : {}) });
    goi(`${goc}/dong?${q}`, undefined, { signal: ac.signal }).then(x => { setR(x); setLoi(null); }, e => { if (e.name !== 'AbortError') setLoi(e.message); });
    return () => ac.abort();
  }, [goc, tim, sap, giam, tu, t.moi, t.canXuLy]);
  const trongTrang = r?.dong.find(d => d.khoa === chon);
  useEffect(() => { if (!chon) setSua(false); }, [chon]);
  const moSua = d => { setChon(d.khoa); setSua(true); }, dongLai = () => { setSua(false); setChon(null); };
  const doiSap = c => { if (sap === c) { if (giam) { setSap(null); setGiam(false); } else setGiam(true); } else { setSap(c); setGiam(false); } setTu(0); };
  const khung = vat && vat.khoa === chon && <KhungVat key={vat.khoa} d={vat} l={l} cot={cot} sua={sua} setSua={setSua} dong={dongLai} bay={() => bay(vat)} chay={chay} dangLam={dangLam} canXuLy={t.canXuLy} dat={dat} setDat={setDat} setChon={setChon} them={them} />;
  return (
    <>
      <div className="thanh">
        <input className="tim" type="search" placeholder={`Tìm trong ${vn(t.soDoiTuong)} đối tượng`} aria-label="Tìm đối tượng" value={go} onChange={e => setGo(e.target.value)} />
        <span className="mo" role="status">{r ? (tim ? `${vn(r.tong)} đối tượng khớp` : 'Bấm một dòng, hoặc bấm vật trên hình, để xem và sửa') : ''}</span>
        <span className="day" />
        <a className="nut" href={`${GOC}${goc}/tai-ve`} download>Tải về GeoJSON</a>
      </div>
      {loi && <p className="loi" role="alert">{loi}</p>}
      {khung && !trongTrang /* chọn từ hình 3D: có thể không nằm trong trang bảng đang mở */ && <div className="vat-roi">{khung}</div>}
      {r && <div className="cuon"><table className="bang">
        <thead><tr>{cot.map(c => <th key={c.ten} aria-sort={sap === c.ten ? (giam ? 'descending' : 'ascending') : undefined}><button type="button" onClick={() => doiSap(c.ten)}>{nhanCot(c)}{sap === c.ten ? (giam ? ' ↓' : ' ↑') : ''}</button>{c.minhHoa && <small> minh hoạ</small>}</th>)}<th><span className="an">Việc</span></th></tr></thead>
        <tbody>{r.dong.map(d => [
          <tr key={d.khoa} className={d.khoa === chon ? 'dang' : ''} onClick={() => { if (d.khoa !== chon && !(dat && !dat.luu)) { setSua(false); setChon(d.khoa); bay(d); } }}>
            {cot.map(c => { const v = giaTriHien(c, d.tt[c.ten]); return <td key={c.ten} className={c.kieu === 'so' ? 'so' : ''} title={v.length > 40 ? v : undefined}>{v}</td>; })}
            <td className="nut-dong"><button type="button" className="nut" aria-label={`Sửa ${d.tt[l.cotTen] ?? d.khoa}`} disabled={!!dat && !dat.luu} onClick={e => { e.stopPropagation(); moSua(d); }}>Sửa</button></td>
          </tr>,
          d.khoa === chon && khung ? <tr key="khung" className="mo-ra"><td colSpan={cot.length + 1}>{khung}</td></tr> : null,
        ])}</tbody>
      </table></div>}
      {r && !r.dong.length && <p className="mo">Không có đối tượng nào khớp.</p>}
      {r && r.tong > MOI_TRANG && <div className="trang-so"><button type="button" className="nut" disabled={!tu} onClick={() => setTu(tu - MOI_TRANG)}>Trang trước</button><span className="mo">{vn(tu + 1)} đến {vn(Math.min(tu + MOI_TRANG, r.tong))} trong {vn(r.tong)}</span><button type="button" className="nut" disabled={tu + MOI_TRANG >= r.tong} onClick={() => setTu(tu + MOI_TRANG)}>Trang sau</button></div>}
    </>
  );
}

/** Một đối tượng: xem thuộc tính, sửa, dời, xoá. Mô hình 3D: thêm đặt chỗ trên hình, nhân bản, thay mô hình khác. */
function KhungVat({ d, l, cot, sua, setSua, dong, bay, chay, dangLam, canXuLy, dat, setDat, setChon, them }) {
  const [moi, setMoi] = useState({}), [dich, setDich] = useState([0, 0, 0]), [xoa, setXoa] = useState(false), [ban, setBan] = useState(false);
  useEffect(() => { if (!sua) { setMoi({}); setDich([0, 0, 0]); } }, [sua]);
  const cuDat = useMemo(() => d.dat && { ll: d.ll.map(v => Math.round(v * 1e8) / 1e8), huong: d.dat.huong, tiLe: d.dat.tiLe, lat: d.dat.lat, kieuCao: d.dat.kieuCao, soCao: d.dat.soCao }, [d]);
  const cotCao = new Set([l.cachVe?.doCao?.cot, l.cachVe?.doCao?.cotCuoi, l.cachVe?.diem.kieu === 'gieng' ? l.cachVe.diem.cotDay : null, l.cachVe?.diem.kieu === 'gieng' ? l.cachVe.diem.cotCao : null]);
  const mh = d.dat && l.ban?.moHinh?.find(m => m.ma === d.dat.mh);
  useEffect(() => { // mở phần sửa của một mô hình: hình 3D chuyển sang chế độ đặt chỗ. Bản nháp đổi giữa chừng (người khác sửa) thì chỗ đang đặt dở vẫn giữ
    if (!mh || !sua || canXuLy) return;
    setDat({ khoa: d.khoa, moHinh: mh, dat: cuDat, bam: false });
    return () => setDat(x => (x?.luu ? x : null));
  }, [sua, d.khoa, canXuLy, !!mh]);
  const cho = dat && !dat.luu && dat.khoa === d.khoa ? dat : null, doiDat = cuDat && cho ? datDoi(cho.dat, cuDat) : {}, coDat = Object.keys(doiDat).length > 0;
  const nhanBan = async () => { setBan(true); const r = await chay('sua', { ds: [{ banSaoCua: d.khoa, dich: [Math.ceil(mh.kichThuoc[0] * d.dat.tiLe + 3), 0, 0] }] }, `Đã nhân bản ${ten}, kéo bản mới tới chỗ cần đặt`); setBan(false); if (r?.khoa) { setChon(r.khoa[0]); setSua(true); } };
  const doi = Object.entries(moi).filter(([k, v]) => (v ?? null) !== (d.tt?.[k] ?? null)), coDich = dich.some(v => v), ten = d.tt?.[l.cotTen] ?? d.khoa, suaDuoc = c => !c.chiDoc;
  const luu = async () => {
    setBan(true);
    if (coDat) setDat(x => ({ ...x, luu: true, bam: false }));
    const r = await chay('sua', { ds: [{ khoa: d.khoa, ...(coDat ? { dat: doiDat, datCu: { vt: d.dat.vt, huong: d.dat.huong, tiLe: d.dat.tiLe } } : {}), ...(doi.length ? { thuocTinh: Object.fromEntries(doi), cu: Object.fromEntries(doi.map(([k]) => [k, d.tt?.[k] ?? null])) } : {}), ...(coDich ? { dich: dich.map(v => v ?? 0), dichCu: d.dich ?? null } : {}) }] }, `Đã sửa ${ten}`);
    setBan(false);
    if (r) { setSua(false); setMoi({}); setDich([0, 0, 0]); } else if (coDat) setDat(x => (x ? { ...x, luu: false } : x));
  };
  const boDi = async () => { setXoa(false); setBan(true); const r = await chay('sua', { ds: [{ khoa: d.khoa, xoa: true, cu: d.tt ?? {}, dichCu: d.dich ?? null }] }, `Đã xoá ${ten}`); setBan(false); if (r) dong(); };
  const o = c => {
    const v = moi[c.ten] !== undefined ? moi[c.ten] : d.tt?.[c.ten] ?? null, dat = x => setMoi(m => ({ ...m, [c.ten]: x }));
    if (c.chon) return <select value={v ?? ''} onChange={e => dat(e.target.value || null)}>{!c.batBuoc && <option value="">Để trống</option>}{c.chon.map(x => <option key={x} value={x}>{c.nhanChon?.[x] ?? x}</option>)}</select>;
    return c.kieu === 'so' ? <ONhapSo gia={v} doi={dat} /> : <input value={v ?? ''} onChange={e => dat(e.target.value === '' ? null : e.target.value)} />;
  };
  return (
    <div className="vat" onClick={e => e.stopPropagation()}>
      <div className="vat-dau"><b>{ten}</b>{d.phuKien && <span className="mo">phụ kiện, chỉ có hình</span>}<span className="day" />
        <button type="button" className="nut" onClick={bay}>Bay tới</button>
        {d.dat && !sua && <><button type="button" className="nut" onClick={nhanBan} disabled={canXuLy || ban || !mh}>Nhân bản</button><button type="button" className="nut" onClick={() => them({ thayVat: { lop: l.ma, khoa: d.khoa, ten } })} disabled={canXuLy || ban}>Thay mô hình</button></>}
        {!sua && <button type="button" className="nut" onClick={() => setSua(true)} disabled={canXuLy}>Sửa</button>}
        <button type="button" className="nut" onClick={dong} aria-label="Đóng">✕</button></div>
      {canXuLy && <p className="cho">Lớp cần được xử lý lại trước khi sửa từng đối tượng.</p>}
      {!sua ? <dl className="tt">{cot.filter(c => d.tt?.[c.ten] != null).map(c => <div key={c.ten}><dt>{nhanCot(c)}</dt><dd>{giaTriHien(c, d.tt[c.ten])}</dd></div>)}{!d.dat && <div><dt>Vị trí</dt><dd>{d.ll[1].toFixed(6)}, {d.ll[0].toFixed(6)}</dd></div>}{d.dich && <div><dt>Đã dời</dt><dd>{d.dich.map(v => vn(v)).join(', ')} m</dd></div>}</dl>
        : <form onSubmit={e => { e.preventDefault(); luu(); }}>
          {d.tt && <div className="luoi">{cot.filter(suaDuoc).map(c => <O key={c.ten} nhan={nhanCot(c)} ghi={c.duongKinh ? 'Đổi số này thì ống đổi cỡ' : c.chieuCao ? 'Đổi số này thì khối đổi chiều cao' : cotCao.has(c.ten) ? 'Đổi số này thì vật đổi độ cao' : null}>{o(c)}</O>)}</div>}
          {d.dat ? cho && <ChoDat dat={cho.dat} mat={cho.mat} cu={cuDat} doi={o => setDat(x => x && { ...x, dat: { ...x.dat, ...o } })} bam={cho.bam} setBam={bam => setDat(x => x && { ...x, bam })} /> : <fieldset className="dich"><legend>Dời vật (mét)</legend>{['Sang Đông', 'Lên Bắc', 'Lên cao'].map((n, i) => <O key={n} nhan={n}><ONhapSo gia={dich[i]} doi={v => setDich(x => x.map((y, k) => (k === i ? v : y)))} /></O>)}<p className="mo">Số âm là hướng ngược lại.</p></fieldset>}
          <div className="chan trai"><button type="submit" className="nut chinh" disabled={ban || (!doi.length && !coDich && !coDat)}>{ban ? 'Đang lưu…' : 'Lưu vào bản nháp'}</button><button type="button" className="nut" onClick={() => setSua(false)} disabled={ban}>Thôi</button><span className="day" /><button type="button" className="nut nguy" onClick={() => setXoa(true)} disabled={ban}>Xoá vật này</button></div>
          {dangLam && !ban && <p className="mo">Lớp đang có việc chạy; thay đổi sẽ được làm ngay sau đó.</p>}
        </form>}
      {xoa && <Hop ten={`Xoá ${ten}?`} dong={() => setXoa(false)}><p>Vật biến khỏi bản nháp. Bản đang công bố chưa đổi, và vẫn quay lại được từ mục Lịch sử.</p><div className="chan"><button type="button" className="nut" onClick={() => setXoa(false)} autoFocus>Thôi</button><button type="button" className="nut nguy" onClick={boDi}>Xoá</button></div></Hop>}
    </div>
  );
}
