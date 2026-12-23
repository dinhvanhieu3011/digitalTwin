// Dòng lệnh của kho lớp 3D (npm run kho -- <việc> …). Trang quản lý (đợt 2) gọi đúng các hàm trong lop.mjs mà tệp này gọi.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { layPhuongAn } from './phuong-an.mjs';

// Kho dùng node:sqlite. Nạp sau khi đã kiểm, để `npm start` trên Node cũ vẫn chạy được trang bằng bản dựng.
const coSqlite = await import('node:sqlite').then(() => true, () => false);
const { Kho } = coSqlite ? await import('./csdl.mjs') : {}, { TEN_TAM } = await import('./cham.mjs');
const { boCotMinhHoa, cacLop, congBo, datLop, docBan, docLop, don, moDuAn, napLop, quayLai, sua, taoDuAn, thuMucKho, tinhTrang, xuLy } = coSqlite ? await import('./lop.mjs') : {};

const DUNG = `dùng: npm run kho -- <việc> [--du-an songkhoai] [--data data] [--nguoi tên]
  tinh-trang                                 các lớp, bản đang dùng, bản nháp
  nhap-ban-dung [--ban v54] [--ten "…"]      nhập 7 mạng ngầm và lô đất từ bản dựng, xử lý   [--cong-bo] [--ghi-de: bỏ các sửa đổi trong kho]
  xu-ly <lớp>…                               chọn phương án, dựng ô, ra bản nháp
  phuong-an <lớp> [<mã> | tu-dong]           xem bảng chấm, hoặc chọn tay rồi xử lý lại   [--tham-so tranKB=256,canhM=700]
  xem <lớp> <khoá>                           một đối tượng
  sua <lớp> <khoá> cột=giá trị …             sửa thuộc tính   [--dich x,y,cao (m)] [--xoa]
  cong-bo [<lớp>…] [--ly-do "…"]             đưa bản nháp ra trang
  quay-lai <lớp> <bản> [--bo-nhap]           dùng lại một bản đã công bố
  lich-su [<lớp>]                            các lần công bố; kèm mã lớp: các lần sửa đối tượng
  bo-minh-hoa                                bỏ các cột số tự sinh (tình trạng, ngày lắp, hạn bảo trì) khỏi mọi lớp   [--cong-bo]
  don [--giu 5]                              xoá bản cũ và ô không còn dùng, giữ chừng này bản công bố của mỗi lớp
  sao-luu <thư mục> [--giu 14]               nén kho của mọi dự án và tài khoản trang quản lý, giữ chừng này bản mỗi dự án`;
const KB = b => `${Math.round(b / 1024).toLocaleString('vi-VN')} KB`;
const cot = (v, n) => String(v ?? '–').padEnd(n);

function inBang(cham, dangDung) {
  console.log(`  ${cot('phương án', 28)}${Object.entries(TEN_TAM).map(([, t]) => cot(`nhìn ${t}`, 28)).join('')}ước tính`);
  for (const b of cham.bang) console.log(`${b.ma === dangDung ? '→' : ' '} ${cot(layPhuongAn(b.ma).ten, 28)}${Object.keys(TEN_TAM).map(k => { const t = b.tam[k]; return cot(`${t.kb.toLocaleString('vi-VN')} KB, ${t.yeuCau} lượt, ${t.thay} %`, 28); }).join('')}${b.giay.toFixed(3)} s${b.dat ? '' : '  khó thấy'}`);
}

/** Số đối tượng đã sửa trong kho đang có của một lớp (0 nếu chưa có kho). */
async function soDaSua(da, ma) {
  const f = path.join(da.lopDir(ma), 'kho.db');
  if (!await fs.stat(f).then(() => true, () => false)) return 0;
  const kho = new Kho(f, { chiDoc: true });
  try { return kho.daSua().length; } finally { kho.dong(); }
}

async function nhap(data, duAn, { ban, ten, nguoi, ghiDe }) {
  const { docBanDung } = await import('./nhap-ban-dung.mjs');
  console.log(`Đọc bản dựng của ${duAn}…`);
  const r = await docBanDung(data, duAn, ban), cu = await moDuAn(data, duAn).catch(() => null);
  if (cu && !ghiDe) for (const { cauHinh: { ma } } of r.lop) { const n = await soDaSua(cu, ma); if (n) throw new Error(`lớp ${ma} có ${n} đối tượng đã sửa trong kho; nhập lại sẽ mất các sửa đổi đó (thêm --ghi-de nếu đồng ý)`); }
  ten ??= cu?.cauHinh.ten;
  const da = await taoDuAn(data, duAn, { ...r.cauHinh, ...(ten ? { ten } : {}) });
  for (const { cauHinh, ds, tomTat: t } of r.lop) {
    await napLop(da, cauHinh, ds);
    console.log(`${cot(cauHinh.ma, 16)}${ds.length} đối tượng${t.ong ? `, ${t.ong} ống sửa được kích thước` : ''}${t.chiHoSo ? `, ${t.chiHoSo} chỉ có hồ sơ (hình ở lớp khác)` : ''}`);
    const b = await xuLy(da, cauHinh.ma, { nguoi });
    console.log(`${cot('', 16)}${layPhuongAn(b.phuongAn).ten}, ${b.phan.reduce((s, p) => s + p.soO, 0)} ô, ${KB(b.phan.reduce((s, p) => s + p.br, 0))}`);
  }
  return da;
}

/** Máy dev và máy chủ khi khởi động: chưa có kho thì nhập từ bản dựng đang dùng rồi công bố; có rồi thì thôi. */
async function neuCan(data, duAn) {
  const docJson = f => fs.readFile(f, 'utf8').then(JSON.parse, () => null), tiles = path.join(data, 'tiles', duAn), ct = await docJson(path.join(tiles, 'hien-hanh.json'));
  if (await docJson(path.join(thuMucKho(data, duAn), 'hien-hanh.json'))) {
    const { nguon } = (await moDuAn(data, duAn)).cauHinh, tho = ct && (await docJson(path.join(tiles, `v${ct.rev}`, 'meta.json')))?.tho;
    if (nguon && tho && nguon.tho !== tho) console.warn(`Lưu ý: kho lớp nhập từ ô thô ${nguon.tho}, bản dựng đang dùng làm từ ${tho}. Mạng ngầm và lô đất trên trang vẫn theo kho; nhập lại: npm run kho -- nhap-ban-dung --cong-bo`);
    return;
  }
  if (!ct) { console.warn(`Bỏ qua kho lớp: chưa có bản dựng nào của ${duAn}.`); return; }
  try {
    const da = await nhap(data, duAn, { nguoi: 'may-dev' }); // kho có bản nháp đã sửa thì nhap() từ chối, không ghi đè
    await congBo(da, [], { nguoi: 'may-dev', lyDo: 'nhập lần đầu từ bản dựng' });
  } catch (e) { console.warn(`Chưa nhập được kho lớp: ${e.message}. Trang vẫn chạy bằng bản dựng.`); }
}

const doiSo = s => Object.fromEntries((s ?? '').split(',').filter(Boolean).map(x => { const [k, v] = x.split('='); return [k.trim(), Number(v)]; }));

export async function main(argv) {
  const { values: v, positionals: [viec, ma, ...con] } = parseArgs({ args: argv, allowPositionals: true, options: {
    'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: process.env.TWIN_DATA ?? 'data' }, nguoi: { type: 'string' }, 'ly-do': { type: 'string' },
    ban: { type: 'string' }, ten: { type: 'string' }, 'cong-bo': { type: 'boolean' }, 'tham-so': { type: 'string' }, dich: { type: 'string' }, xoa: { type: 'boolean' }, 'bo-nhap': { type: 'boolean' }, 'ghi-de': { type: 'boolean' }, giu: { type: 'string' } } });
  const nguoi = v.nguoi, log = m => console.log(m), can = (dk, noi) => { if (!dk) throw new Error(`${noi}\n${DUNG}`); };
  if (!viec) { console.log(DUNG); return; }
  if (!coSqlite) { const loi = `kho lớp cần Node từ 22.13, máy này chạy ${process.versions.node}`; if (viec !== 'neu-can') throw new Error(loi); console.warn(`Bỏ qua: ${loi}. Trang vẫn chạy bằng bản dựng.`); return; }
  if (viec === 'neu-can') return neuCan(v.data, v['du-an']);
  const giu = v.giu === undefined ? undefined : Number(v.giu);
  can(giu === undefined || (Number.isInteger(giu) && giu >= 1), '--giu phải là số nguyên từ 1');
  if (viec === 'sao-luu') {
    can(ma, 'thiếu thư mục chứa bản sao lưu');
    for (const k of await (await import('./sao-luu.mjs')).saoLuu(path.resolve(v.data), path.resolve(ma), { giu })) console.log(`${k.ma}: ${k.tep}, ${KB(k.bytes)}${k.xoa ? `, bỏ ${k.xoa} bản cũ` : ''}`);
    return;
  }
  if (viec === 'nhap-ban-dung') {
    const da = await nhap(v.data, v['du-an'], { ban: v.ban, ten: v.ten, nguoi, ghiDe: v['ghi-de'] });
    if (v['cong-bo']) { const r = await congBo(da, [], { nguoi, lyDo: v['ly-do'] }); console.log(`Đã công bố lần ${r.so}: ${r.lop.join(', ')}.`); } else console.log('Mới là bản nháp. Xem thử: TWIN_NHAP=1 node server/index.mjs · Đưa ra trang: npm run kho -- cong-bo');
    return;
  }
  const da = await moDuAn(v.data, v['du-an']);
  if (viec === 'tinh-trang') {
    const { so, lop } = await tinhTrang(da);
    console.log(`${da.cauHinh.ten}, lần công bố ${so}\n  ${cot('lớp', 16)}${cot('đang dùng', 11)}${cot('bản nháp', 10)}${cot('phương án', 28)}${cot('đối tượng', 11)}${cot('ô', 7)}gửi đi`);
    for (const l of lop) console.log(`  ${cot(l.ma, 16)}${cot(l.dangDung, 11)}${cot(l.nhap ? l.moi : '', 10)}${cot(l.phuongAn ? `${layPhuongAn(l.phuongAn).ten}${l.tuDong.phuongAn ? '' : ' (tay)'}` : 'chưa xử lý', 28)}${cot(l.soDoiTuong, 11)}${cot(l.soO, 7)}${KB(l.br)}`);
    return;
  }
  if (viec === 'xu-ly') { can(ma, 'thiếu mã lớp'); for (const m of [ma, ...con]) { console.log(m); const b = await xuLy(da, m, { nguoi, log }); console.log(`Bản nháp ${b.ban}. Đưa ra trang: npm run kho -- cong-bo ${m}`); } return; }
  if (viec === 'phuong-an') {
    can(ma, 'thiếu mã lớp');
    if (con[0] || v['tham-so']) { await datLop(da, ma, { phuongAn: con[0], thamSo: v['tham-so'] ? doiSo(v['tham-so']) : undefined }); const b = await xuLy(da, ma, { nguoi, log }); inBang(b.cham, b.phuongAn); console.log(`Bản nháp ${b.ban}. Đưa ra trang: npm run kho -- cong-bo ${ma}`); return; }
    const l = await docLop(da, ma), b = l.moi && await docBan(da, ma, l.moi);
    can(b, `lớp ${ma} chưa được xử lý`);
    can(b.cham, `lớp ${ma} chứa mô hình 3D, chỉ có một cách hiển thị`);
    inBang(b.cham, b.phuongAn);
    console.log(`${l.tuDong.phuongAn ? 'Máy chọn' : 'Chọn tay'}. ${b.cham.lyDo}`);
    return;
  }
  if (viec === 'xem') {
    can(con[0], 'thiếu khoá đối tượng');
    const kho = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true }), d = kho.lay(con[0]);
    kho.dong();
    can(d, `lớp ${ma} không có đối tượng ${con[0]}`);
    console.log({ khoa: d.khoa, ...d.tt, hinh: { ong: 'ống theo đường tim', luoi: 'hình có sẵn', khoi: 'khối', khong: 'nằm ở lớp khác', 'mo-hinh': 'mô hình 3D' }[d.kieu], ...(d.dich ? { dich: d.dich } : {}) });
    return;
  }
  if (viec === 'sua') {
    const [khoa, ...gan] = con;
    can(khoa && (gan.length || v.dich || v.xoa), 'thiếu khoá hoặc thứ cần sửa');
    const thuocTinh = Object.fromEntries(gan.map(g => { const i = g.indexOf('='); can(i > 0, `"${g}" không phải dạng cột=giá trị`); return [g.slice(0, i), g.slice(i + 1) || null]; }));
    const t = performance.now(), r = await sua(da, ma, [{ khoa, ...(v.xoa ? { xoa: true } : { thuocTinh, ...(v.dich ? { dich: v.dich.split(',').map(Number) } : {}) }) }], { nguoi });
    for (const n of r.nhac) console.log(`lưu ý: ${n}`);
    console.log(`Dựng lại ${r.soO} ô trong ${Math.round(performance.now() - t)} ms, bản nháp ${r.ban.ban}. Đưa ra trang: npm run kho -- cong-bo ${ma}`);
    return;
  }
  if (viec === 'cong-bo') { const r = await congBo(da, ma ? [ma, ...con] : [], { nguoi, lyDo: v['ly-do'] }); console.log(r.lop.length ? `Đã công bố lần ${r.so}: ${r.lop.join(', ')}.` : 'Không có bản nháp nào để công bố.'); return; }
  if (viec === 'quay-lai') { can(/^[1-9]\d*$/.test(con[0] ?? ''), 'thiếu số bản'); const r = await quayLai(da, ma, Number(con[0]), { nguoi, lyDo: v['ly-do'], boNhap: v['bo-nhap'] }); console.log(`Lớp ${ma} dùng lại bản ${con[0]} (lần công bố ${r.so}).`); return; }
  if (viec === 'lich-su') {
    if (!ma) { const s = await fs.readFile(path.join(da.dir, 'lich-su.jsonl'), 'utf8').catch(() => ''); for (const d of s.split('\n').filter(Boolean).slice(-30).map(x => JSON.parse(x))) console.log(`${d.luc}  ${cot(d.viec, 10)}${JSON.stringify(d.lop ?? {})}${d.nguoi ? `  ${d.nguoi}` : ''}${d.lyDo ? `  ${d.lyDo}` : ''}`); return; }
    const kho = new Kho(path.join(da.lopDir(ma), 'kho.db'), { chiDoc: true });
    for (const s of kho.cau('SELECT * FROM sua ORDER BY rowid DESC LIMIT 30').all()) { const a = JSON.parse(s.truoc ?? 'null') ?? {}, b = JSON.parse(s.sau ?? 'null'); console.log(`${s.luc}  ${s.khoa}  ${b ? Object.keys({ ...a, ...b }).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${JSON.stringify(a[k]) ?? '–'} → ${JSON.stringify(b[k]) ?? '–'}`).join(', ') : 'xoá'}${s.nguoi ? `  (${s.nguoi})` : ''}`); }
    kho.dong();
    return;
  }
  if (viec === 'bo-minh-hoa') {
    const doi = [];
    for (const lop of await cacLop(da)) { const bo = await boCotMinhHoa(da, lop); if (!bo.length) continue; await xuLy(da, lop, { nguoi }); doi.push(lop); console.log(`${cot(lop, 16)}bỏ ${bo.join(', ')}`); }
    if (!doi.length) console.log('Không lớp nào có cột số tự sinh.');
    else if (v['cong-bo']) { const r = await congBo(da, doi, { nguoi, lyDo: v['ly-do'] ?? 'bỏ số tự sinh' }); console.log(`Đã công bố lần ${r.so}.`); } else console.log('Mới là bản nháp. Đưa ra trang: npm run kho -- cong-bo');
    return;
  }
  if (viec === 'don') { const x = await don(da, { giu }); console.log(x.tep || x.ban ? `Đã xoá ${x.ban} bản cũ, ${x.tep} tệp, ${KB(x.bytes)}.` : 'Không có gì để xoá.'); return; }
  throw new Error(`không có việc "${viec}"\n${DUNG}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
