import { useState } from 'react';
import { Cong, O, ONhapSo } from '../Chung.jsx';

/**
 * Vật nằm ở độ cao nào (spec mục 19.2): trên mặt đất, cách mặt đất, hay theo cao độ quốc gia; số lấy từ một số chung, từ cột, hoặc Z trong tệp. Lớp cũ chưa có luật này thì hiện đúng
 * cái đang áp dụng: điểm, vùng nằm trên mặt đất, đường cách mặt đất `duong.cao`.
 */
function DoCao({ cv, doi, loai, so, coZ }) {
  const chiDuong = loai.length === 1 && loai[0] === 'duong', coDuong = loai.includes('duong'), c = cv.doCao ?? (chiDuong ? { kieu: 'cach-dat', nguon: 'so', so: cv.duong.cao, doi: 'tim' } : { kieu: 'dat', nguon: 'so', so: 0, doi: 'tim' });
  const dat = o => { const m = { ...c, ...o }; if (m.nguon !== 'cot') { delete m.cot; delete m.cotCuoi; } if (m.kieu !== 'cach-dat') delete m.nguoc; doi({ ...cv, doCao: m }); }, moc = c.kieu === 'moc', gieng = loai.includes('diem') && cv.diem.kieu === 'gieng';
  const cotSo = (f, trong) => <select value={c[f] ?? ''} onChange={e => dat({ [f]: e.target.value || undefined })}>{trong && <option value="">{trong}</option>}{so.map(x => <option key={x}>{x}</option>)}</select>;
  return <div className="nhom-o"><h4>Độ cao</h4><div className="luoi">
    <O nhan={gieng ? 'Nắp nằm ở' : 'Vật nằm ở'}><select value={c.kieu} onChange={e => dat({ kieu: e.target.value, ...(e.target.value === 'dat' ? { nguon: 'so', so: 0 } : {}) })}><option value="dat">Nằm trên mặt đất</option><option value="cach-dat">Cách mặt đất một khoảng</option><option value="moc">Theo cao độ quốc gia</option></select></O>
    {c.kieu !== 'dat' && <>
      <O nhan="Lấy số từ"><select value={c.nguon} onChange={e => dat({ nguon: e.target.value, ...(e.target.value === 'cot' ? { cot: c.cot ?? so[0] } : {}) })}><option value="so">Một số chung</option>{so.length > 0 && <option value="cot">Cột trong bảng</option>}{coZ && <option value="z">Cao độ có sẵn trong tệp</option>}</select></O>
      {c.nguon === 'cot' && <O nhan={coDuong ? 'Cột cao độ đầu ống' : moc ? 'Cột cao độ' : 'Cột khoảng cách'}>{cotSo('cot')}</O>}
      {c.nguon === 'cot' && coDuong && <O nhan="Cột cao độ cuối ống" ghi="Có hai cột thì ống dốc đều từ đầu tới cuối">{cotSo('cotCuoi', 'Cả ống một độ cao')}</O>}
      {c.nguon === 'so' ? <O nhan={moc ? 'Cao độ (m)' : 'Cách mặt đất (m)'} ghi={moc ? null : 'Số âm: chìm dưới đất'}><ONhapSo gia={c.so} doi={v => v != null && dat({ so: v })} /></O>
        : <O nhan="Chỗ thiếu số: cách mặt đất (m)" ghi={c.nguoc ? 'Số dương: chìm dưới đất' : 'Số âm: chìm dưới đất'}><ONhapSo gia={c.so} doi={v => v != null && dat({ so: v })} /></O>}
      {c.kieu === 'cach-dat' && c.nguon !== 'so' && <Cong checked={!!c.nguoc} onChange={e => dat({ nguoc: e.target.checked || undefined })}>Số này là độ sâu <span className="mo">(số dương là xuống dưới)</span></Cong>}
      {coDuong && <O nhan="Số đo ở"><select value={c.doi} onChange={e => dat({ doi: e.target.value })}><option value="day">Đáy ống</option><option value="tim">Giữa ống</option><option value="dinh">Đỉnh ống</option></select></O>}
    </>}
  </div></div>;
}

/** Các ô chọn cách vẽ, dùng chung cho mục "Cách hiển thị" và hộp thêm dữ liệu. `loai`: các loại hình có trong lớp, `cot`: bảng cột, `coZ`: hình gốc có cao độ. */
export function CachVe({ cv, doi, loai, cot, coZ = false }) {
  const so = cot.filter(c => c.kieu === 'so').map(c => c.ten), dat = (k, o) => doi({ ...cv, [k]: { ...cv[k], ...o } }), chonCot = (k, f, trong) => <select value={cv[k][f] ?? ''} onChange={e => dat(k, { [f]: e.target.value || undefined })}><option value="">{trong}</option>{so.map(c => <option key={c}>{c}</option>)}</select>;
  return <>
    {loai.includes('diem') && <>
      <O nhan="Vẽ điểm bằng"><select value={cv.diem.kieu} onChange={e => dat('diem', { kieu: e.target.value })}><option value="ghim">Ghim</option><option value="tru">Trụ tròn</option><option value="khoi">Khối vuông</option><option value="gieng">Hố ga, giếng</option></select></O>
      {cv.diem.kieu === 'gieng' && <O nhan="Cột cao độ đáy" ghi="Theo mốc quốc gia">{chonCot('diem', 'cotDay', 'Không có, dùng độ sâu')}</O>}
      <O nhan={cv.diem.kieu === 'gieng' ? 'Cột độ sâu (m)' : 'Chiều cao theo cột'}>{chonCot('diem', 'cotCao', cv.diem.kieu === 'gieng' ? 'Một độ sâu chung' : 'Một chiều cao chung')}</O>
      <O nhan={cv.diem.kieu === 'gieng' ? 'Sâu khi thiếu số (m)' : cv.diem.cotCao ? 'Cao khi cột trống (m)' : 'Chiều cao (m)'}><ONhapSo gia={cv.diem.cao} doi={v => v != null && dat('diem', { cao: v })} /></O>
      {cv.diem.kieu !== 'ghim' && <O nhan="Bề rộng (m)"><ONhapSo gia={cv.diem.rong} doi={v => v != null && dat('diem', { rong: v })} /></O>}
    </>}
    {loai.includes('duong') && <>
      <O nhan="Cột đường kính (mm)">{chonCot('duong', 'cotDuongKinh', 'Một cỡ chung')}</O>
      <O nhan={cv.duong.cotDuongKinh ? 'Bán kính khi cột trống (m)' : 'Bán kính ống (m)'}><ONhapSo gia={cv.duong.banKinh} doi={v => v != null && dat('duong', { banKinh: v })} /></O>
    </>}
    {loai.includes('vung') && <>
      <O nhan="Vẽ vùng thành"><select value={cv.vung.kieu} onChange={e => dat('vung', { kieu: e.target.value })}><option value="mat">Mặt phẳng</option><option value="khoi">Khối theo chiều cao</option></select></O>
      {cv.vung.kieu === 'khoi' && <>
        <O nhan="Chiều cao theo cột">{chonCot('vung', 'cotCao', 'Một chiều cao chung')}</O>
        {cv.vung.cotCao && <O nhan="Mỗi đơn vị của cột cao (m)" ghi="Cột là số tầng thì khoảng 3,3"><ONhapSo gia={cv.vung.heSo} doi={v => v != null && dat('vung', { heSo: v })} /></O>}
        <O nhan={cv.vung.cotCao ? 'Cao khi cột trống (m)' : 'Chiều cao (m)'}><ONhapSo gia={cv.vung.cao} doi={v => v != null && dat('vung', { cao: v })} /></O>
      </>}
    </>}
    <DoCao {...{ cv, doi, loai, so, coZ }} />
  </>;
}

export function HienThi({ l, chay, dangLam }) {
  const [ten, setTen] = useState(l.ten), [mau, setMau] = useState(l.mau ?? '#7a9cc6'), [cv, setCv] = useState(l.cachVe);
  const doiMau = mau !== (l.mau ?? '#7a9cc6'), doiVe = JSON.stringify(cv) !== JSON.stringify(l.cachVe);
  return (
    <>
      <form className="hang-o" onSubmit={e => { e.preventDefault(); chay('dat', { ten }, 'Đã đổi tên, người xem thấy ngay'); }}>
        <O nhan="Tên lớp"><input value={ten} maxLength={120} required onChange={e => setTen(e.target.value)} /></O>
        <button type="submit" className="nut" disabled={dangLam || !ten.trim() || ten === l.ten}>Đổi tên</button>
      </form>
      {!l.moHinh && <div className="luoi">
        <O nhan="Màu"><input type="color" value={mau} onChange={e => setMau(e.target.value)} /></O>
        {l.cachVe && <CachVe cv={cv} doi={setCv} loai={l.loaiHinh} cot={l.cot} coZ={!!l.nguon?.coCao} />}
      </div>}
      {l.moHinh && <p className="mo">Màu và hình của mô hình lấy từ chính tệp mô hình. Chỗ đặt, hướng, cỡ thì sửa ở mục Dữ liệu.</p>}
      {!l.cachVe && !l.moHinh && <p className="mo">Hình của lớp này lấy sẵn từ thiết kế, nên chỉ đổi được màu, và chỉ với vật chưa có màu riêng.</p>}
      {l.nhom === 'them' && <Cong checked={l.batSan !== false} disabled={dangLam} onChange={e => chay('dat', { batSan: e.target.checked }, e.target.checked ? 'Lớp sẽ hiện sẵn khi mở trang' : 'Người xem tự bật lớp này khi cần')}>Hiện sẵn khi người xem mở trang <span className="mo">(đổi là có hiệu lực ngay)</span></Cong>}
      {l.nhom === 'them' && <Cong checked={!!l.ngam} disabled={dangLam} onChange={e => chay('dat', { ngam: e.target.checked }, e.target.checked ? 'Lớp đã vào nhóm Mạng ngầm' : 'Lớp đã về nhóm Lớp thêm')}>Lớp ngầm <span className="mo">(người xem thấy trong nhóm Mạng ngầm, ở chế độ nhìn dưới đất; đổi là có hiệu lực ngay)</span></Cong>}
      {(doiMau || doiVe) && <p><button type="button" className="nut chinh" disabled={dangLam} onClick={() => chay('dat', { ...(doiMau ? { mau } : {}), ...(doiVe ? { cachVe: cv } : {}) }, 'Đã dựng bản nháp với cách hiển thị mới')}>Dựng bản nháp</button></p>}
    </>
  );
}
