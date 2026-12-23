// Dây chuyền tối ưu (spec 2026-12-22 mục 6, bước ②–④): ô thô → bản nháp tự chứa `nhap-<N>`. Chỉ cần ô thô, không cần dữ liệu nguồn hay IFC.
//   node server/tiles/toi-uu.mjs [--tu v53] [--du-an songkhoai] [--data data]     dựng một bản nháp
//   … --neu-can --cong-bo     chỉ làm khi bản đang dùng chưa tối ưu, rồi công bố luôn (npm start ở máy dev)
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { renameWithRetry } from '../store.mjs';
import { acquireLock, defaultValidate, DANG_DUNG } from './publish.mjs';
import { docCongThuc, lopKhop } from './cong-thuc.mjs';
import { boMau } from './bo-mau.mjs';
import { gopLop } from './gop-o.mjs';
import { doanTheoLop, themMucXa } from './muc-xa.mjs';
import { lamDanXuat } from './toan-canh.mjs';
import { lapDanhMucLop } from './danh-muc-lop.mjs';
import { lapBaoCao } from './bao-cao.mjs';
import { congBo, danhSach, soBanMoi, thuMucTile } from './phien-ban.mjs';
import { MAU_BO_MON } from './ha-tang-doc.mjs';

const docJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const nenBr = promisify(brotliCompress);
const NEN = /\.(json|geojson|glb|tiles)$/;

/** Nén sẵn mọi tệp từ 1 KB (bỏ tệp nén không lợi): máy chủ chỉ việc gửi, không tốn CPU mỗi lượt xem. */
async function nenThuMuc(dir) {
  const ds = (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter(d => d.isFile() && NEN.test(d.name)).map(d => path.join(d.parentPath, d.name));
  const chay = async () => {
    for (let f; (f = ds.pop());) {
      const src = await fs.readFile(f);
      if (src.length < 1024) continue;
      const br = await nenBr(src, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: src.length } });
      if (br.length < .96 * src.length) await fs.writeFile(`${f}.br`, br);
    }
  };
  await Promise.all([chay(), chay(), chay(), chay()]);
}

/**
 * Dựng bản nháp từ ô thô `tu` ('v53', 'tho-55'; bản đã tối ưu → lấy ô thô của nó). → { rev, dir, baoCao } | { loi }.
 * Hỏng ở bất kỳ bước nào: xoá thư mục tạm, bản đang dùng không bị đụng tới. `kiem`: thay validator trong test.
 */
export async function toiUu({ dataRoot, duAn, tu, congThuc, log = () => {}, kiem = defaultValidate }) {
  const dir = thuMucTile(dataRoot, duAn);
  const khoa = await acquireLock(dir);
  if (!khoa) return { loi: DANG_DUNG };
  let tmp = null;
  try {
    const metaTu = await docJson(path.join(dir, tu, 'meta.json')).catch(() => { throw new Error(`không có bản ${tu}`); });
    const tho = metaTu.dang === 2 ? metaTu.tho : tu;
    const ct = congThuc ?? await docCongThuc(dataRoot, duAn);
    const rev = await soBanMoi(dir), t0 = Date.now();
    const buoc = ten => log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${ten}`);
    tmp = path.join(dir, `.tmp-${rev}`);
    await fs.rm(tmp, { recursive: true, force: true });
    await fs.cp(path.join(dir, tho), tmp, { recursive: true, filter: f => !f.endsWith('.br') });
    buoc('bỏ công trình mẫu, cây ước tính, hồ sơ tự sinh');
    await boMau(tmp);
    const fMeta = path.join(tmp, 'meta.json'), meta = await docJson(fMeta);
    Object.assign(meta, { rev, dang: 2, tho, toiUuLuc: new Date().toISOString() });
    const ghiMeta = () => fs.writeFile(fMeta, JSON.stringify(meta));
    await ghiMeta(); // bản đồ cao độ ghi số bản này

    buoc('danh mục lớp và đối tượng'); // đọc ô thô: sau bước dẫn xuất, ảnh công trình đã tách thành tệp riêng
    await lapDanhMucLop(tmp);
    buoc(`gộp ô nhẹ và thêm mức nhìn xa (từ ${tho})`);
    const gop = {}, mucXa = {};
    for (const lop of Object.keys(meta.layers)) {
      const g = ct.gop.find(x => lopKhop(lop, x));
      if (g) { const r = await gopLop(path.join(tmp, lop), g); gop[lop] = { tu: r.truoc, con: r.sau }; }
    }
    if (ct.mucXa) for (const [lop, doan] of await doanTheoLop(tmp, { caoDoGoc: meta.caoDoGoc ?? 0, boDoanNganM: ct.mucXa.boDoanNganM })) {
      if (!meta.layers[lop] || !lopKhop(lop, ct.mucXa)) continue;
      const r = await themMucXa(path.join(tmp, lop), doan, { mau: MAU_BO_MON[lop.replace(/^(ngam|qh)-/, '')], doiOM: ct.mucXa.doiOM });
      mucXa[lop] = { doan: r.soDoan, km: Math.round(r.km * 10) / 10 };
    }
    buoc('kè, cao độ, ngập, chi tiết thiết bị, gói');
    const dx = await lamDanXuat(tmp, ct);
    for (const h of dx.hong) log(`        không làm được ${h.ten}: ${h.loi}`);
    for (const [lop, L] of Object.entries(meta.layers)) {
      const tep = (await fs.readdir(path.join(tmp, lop))).filter(f => f.endsWith('.glb'));
      L.files = tep.length;
      L.bytes = (await Promise.all(tep.map(f => fs.stat(path.join(tmp, lop, f))))).reduce((s, x) => s + x.size, 0);
      delete L.tiles;
    }
    Object.assign(meta, { goi: dx.goi, banDo: dx.banDo });
    await ghiMeta();
    await fs.writeFile(path.join(tmp, 'cong-thuc.json'), JSON.stringify(ct, null, 2));
    buoc('kiểm tile');
    const { errors = [] } = await kiem(tmp);
    buoc('nén sẵn');
    await nenThuMuc(tmp);
    const baoCao = await lapBaoCao(tmp, { nganSach: ct.nganSach, hong: dx.hong, gop, mucXa, chan: errors.slice(0, 20).map(e => `kiểm tile: ${e}`) });
    await fs.writeFile(path.join(tmp, 'bao-cao.json'), JSON.stringify(baoCao));
    const dich = path.join(dir, `nhap-${rev}`);
    await renameWithRetry(tmp, dich);
    tmp = null;
    buoc(`xong: nhap-${rev}`);
    return { rev, dir: dich, baoCao };
  } catch (e) {
    if (process.env.TILES_STACK) console.error(e?.stack);
    return { loi: e?.message ?? String(e) };
  } finally {
    if (tmp) await fs.rm(tmp, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
    await khoa.release();
  }
}

/**
 * Việc cần làm khi mở máy ở máy dev: null nếu bản đang dùng đã tối ưu; { quayLai } nếu trên đĩa có sẵn bản đã tối ưu từ đúng ô thô đó (con
 * trỏ trong git hay bị đưa về bản thô); { nhap } nếu có bản nháp; { tu } nếu phải dựng; { loi } nếu không có gì.
 */
export async function canToiUu(dataRoot, duAn) {
  const { hienHanh, ban } = await danhSach(dataRoot, duAn), dung = ban.find(b => b.dangDung);
  if (dung?.loai === 'cong-bo') return null;
  const san = ban.find(b => b.loai === 'cong-bo' && (!dung || b.tho === dung.thuMuc)); // !dung: con trỏ chỉ tới bản không có trên đĩa
  if (san) return { quayLai: san.rev };
  const tho = dung ?? ban.find(b => b.loai === 'tho');
  if (!tho) return { loi: `chưa có bản tile nào trong ${thuMucTile(dataRoot, duAn)}${hienHanh ? ` (con trỏ: v${hienHanh})` : ''}` };
  const nhap = ban.find(b => b.loai === 'nhap' && b.tho === tho.thuMuc);
  return nhap ? { nhap: nhap.rev } : { tu: tho.thuMuc };
}

async function main(argv) {
  const { values: v } = parseArgs({ args: argv, options: { tu: { type: 'string' }, 'du-an': { type: 'string', default: 'songkhoai' }, data: { type: 'string', default: process.env.TWIN_DATA ?? 'data' }, 'neu-can': { type: 'boolean' }, 'cong-bo': { type: 'boolean' } } });
  const [dataRoot, duAn] = [v.data, v['du-an']];
  let tu = v.tu, rev = null;
  if (v['neu-can']) {
    const c = await canToiUu(dataRoot, duAn);
    if (!c) return;
    if (c.loi) { console.warn(`Bỏ qua tối ưu tile: ${c.loi}`); return; }
    if (c.quayLai) { const { quayLai } = await import('./phien-ban.mjs'); await quayLai(dataRoot, duAn, c.quayLai); console.log(`Đang dùng v${c.quayLai} (bản đã tối ưu có sẵn).`); return; }
    ({ tu, nhap: rev = null } = c);
  }
  if (rev == null) {
    tu ??= (await danhSach(dataRoot, duAn)).ban.find(b => b.dangDung)?.thuMuc;
    if (!tu) throw new Error('không biết tối ưu từ bản nào, thêm --tu v<N>');
    console.log(`Tối ưu tile từ ${tu}…`);
    const r = await toiUu({ dataRoot, duAn, tu, log: m => console.log(m) });
    if (r.loi) throw new Error(r.loi);
    rev = r.rev;
    const { tinhHuong: th, vuot, hong, chan } = r.baoCao;
    console.log(`  màn đầu ${th.manDau.kb} KB / ${th.manDau.yeuCau} yêu cầu; bật Ngầm ${th.batNgamToanCanh.kb} KB / ${th.batNgamToanCanh.yeuCau}; Ngầm lại gần tối đa ${th.ngamLaiGan.kb} KB / ${th.ngamLaiGan.yeuCau}`);
    for (const x of chan) console.log(`  LỖI ${x}`);
    for (const x of hong) console.log(`  MẤT ${x.ten}: ${x.loi}`);
    for (const x of vuot) console.log(`  vượt ngân sách: ${x.ten} ${x.giaTri} ${x.donVi} (trần ${x.tran})`);
  }
  if (v['cong-bo']) { await congBo(dataRoot, duAn, rev, { nguoi: 'may-dev', lyDo: 'tự công bố ở máy dev' }); console.log(`Đang dùng v${rev}.`); } else console.log(`Bản nháp ${rev}. Xem thử: TWIN_BAN=${rev} node server/index.mjs · Công bố: npm run tiles:cong-bo -- ${rev}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(`lỗi: ${e.message}`); process.exitCode = 1; });
