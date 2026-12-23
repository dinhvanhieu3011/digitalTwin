// Dây chuyền tối ưu trên v53 thật: bản nháp tự chứa, đủ sản phẩm dẫn xuất, không phụ thuộc số bản (spec 2026-12-22 mục 3, 6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canToiUu, toiUu } from '../server/tiles/toi-uu.mjs';
import { congBo } from '../server/tiles/phien-ban.mjs';
import { CONG_THUC_MAC_DINH } from '../server/tiles/cong-thuc.mjs';
import { moGoi } from '../src/lop/goi.js';

const V53 = 'data/tiles/songkhoai/v53', skip = !existsSync(V53);
const doc = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const lietKe = async d => (await fs.readdir(d, { recursive: true, withFileTypes: true })).filter(x => x.isFile()).map(x => path.relative(d, path.join(x.parentPath, x.name)).split(path.sep).join('/')).sort();
let root, dir, kq;

before(async () => {
  if (skip) return;
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'dc-'));
  dir = path.join(root, 'tiles', 'songkhoai');
  await fs.mkdir(dir, { recursive: true });
  await fs.cp(V53, path.join(dir, 'v53'), { recursive: true });
  await fs.writeFile(path.join(dir, 'hien-hanh.json'), '{"rev":53}');
  kq = await toiUu({ dataRoot: root, duAn: 'songkhoai', tu: 'v53' });
});
after(() => root && fs.rm(root, { recursive: true, force: true }));

test('ra bản nháp 54 sạch lỗi kiểm, đủ Cao độ và Ngập 3D dù không còn mang số 53', { skip }, async () => {
  assert.equal(kq.loi, undefined);
  assert.deepEqual([kq.rev, path.basename(kq.dir)], [54, 'nhap-54']);
  assert.deepEqual([kq.baoCao.chan, kq.baoCao.hong, kq.baoCao.vuot], [[], [], []]);
  const m = await doc(path.join(kq.dir, 'meta.json'));
  assert.deepEqual([m.rev, m.dang, m.tho, m.banDo], [54, 2, 'v53', { caoDo: 'goi/cao-do.json', ngap: 'goi/ngap.json' }]);
  assert.equal((await doc(path.join(kq.dir, m.banDo.caoDo))).rev, 54);
  assert.equal(m.goi['ngam-cap-nuoc'], m.goi['qh-thong-tin']); // tuyến nhìn xa chung một gói
  assert.ok((await fs.stat(path.join(kq.dir, m.goi['ngam-cap-nuoc'] + '.br'))).size < 80 * 1024);
  assert.equal((await doc(path.join(dir, 'hien-hanh.json'))).rev, 53, 'chưa công bố');
});

test('bản tự chứa: mọi tệp được trỏ tới đều nằm trong thư mục, gói giống hệt tệp rời', { skip }, async () => {
  const co = new Set(await lietKe(kq.dir));
  const m = await doc(path.join(kq.dir, 'meta.json'));
  const di = async (lop, n) => { if (n.content?.uri && !n.content.uri.endsWith('.json')) assert.ok(co.has(`${lop}/${n.content.uri}`), `${lop}/${n.content.uri}`); for (const c of n.children ?? []) await di(lop, c); };
  for (const lop of Object.keys(m.layers)) await di(lop, (await doc(path.join(kq.dir, lop, 'tileset.json'))).root);
  for (const f of [...co].filter(x => x.startsWith('cong-trinh/t-') && x.endsWith('.glb'))) {
    const b = await fs.readFile(path.join(kq.dir, f)), j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    for (const i of j.images ?? []) assert.ok(i.uri && co.has(`cong-trinh/${i.uri}`), `${f}: ${i.uri}`);
  }
  for (const g of new Set(Object.values(m.goi))) {
    const b = await fs.readFile(path.join(kq.dir, g));
    for (const [ten, buf] of moGoi(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))) assert.ok(Buffer.from(buf).equals(await fs.readFile(path.join(kq.dir, ten))), ten);
  }
  for (const f of [...co].filter(x => /\.json$/.test(x) && !x.startsWith('tai-san/'))) assert.ok(!(await fs.readFile(path.join(kq.dir, f), 'utf8')).includes('/assets/'), `${f} còn trỏ ra ngoài`);
});

test('không còn đồ mẫu: 20 công trình theo hiện trạng, cây khớp IFC, không hồ sơ tự sinh', { skip }, async () => {
  const m = await doc(path.join(kq.dir, 'meta.json')), lop = (await doc(path.join(kq.dir, 'lop.json'))).lop;
  assert.deepEqual([m.boMau.congTrinh, m.boMau.cay, m.cayDen.uocTinh], [{ bo: 80, giu: 20 }, 42, 0]);
  const ct = (await doc(path.join(kq.dir, 'doi-tuong', 'cong-trinh.geojson'))).features.map(f => f.properties.ten);
  assert.equal(ct.length, 20);
  assert.ok(!ct.some(t => /Xưởng mẫu|Sân bóng|số 1/.test(t)), ct.join('; '));
  for (const l of lop) assert.ok(!(l.cot ?? []).some(c => ['tinhTrang', 'ngayLapDat', 'hanBaoTri'].includes(c.ten)), l.ma);
  const ts = (await doc(path.join(kq.dir, 'tai-san', 'danh-muc.json'))).taiSan;
  assert.deepEqual(ts.filter(x => x.b === 'cong-trinh').map(x => x.k).sort(), ['lo:CC-01', 'lo:HT-01', 'lo:HT-02', 'lo:HT-06', 'lo:HT-07']);
  assert.ok(ts.every(x => !('n' in x || 'h' in x || 'tt' in x)));
  for (const f of (await fs.readdir(path.join(kq.dir, 'tai-san'))).filter(x => /^chi-tiet.*json$/.test(x))) assert.ok(!(await fs.readFile(path.join(kq.dir, 'tai-san', f), 'utf8')).includes('"hoSo"'), f);
  const nhan = (await doc(path.join(kq.dir, 'nhan.json'))).nhan;
  assert.deepEqual([nhan.length, nhan.filter(n => n.loai === 'cong-trinh').length, nhan.find(n => n.ma === 'HT-04').ten], [101, 5, 'HT-04']);
  // bản cao độ lấy số từ nhãn: lô đổi nhãn vẫn giữ cao độ
  const cao = (await doc(path.join(kq.dir, 'goi', 'cao-do.json'))).lo;
  assert.ok(Number.isFinite(cao.find(l => l.ma === 'HT-04')?.cao));
});

test('ô thô không bị đụng tới; mở máy: chưa tối ưu thì dùng bản nháp sẵn có, công bố rồi thì thôi', { skip }, async () => {
  assert.deepEqual(await lietKe(path.join(dir, 'v53')), await lietKe(V53));
  assert.deepEqual(await canToiUu(root, 'songkhoai'), { nhap: 54 });
  await congBo(root, 'songkhoai', 54);
  assert.equal(await canToiUu(root, 'songkhoai'), null);
  await fs.writeFile(path.join(dir, 'hien-hanh.json'), '{"rev":53}'); // git đưa con trỏ về bản thô: dùng lại v54, không dựng thêm
  assert.deepEqual(await canToiUu(root, 'songkhoai'), { quayLai: 54 });
  await fs.writeFile(path.join(dir, 'hien-hanh.json'), '{"rev":99}');
  assert.deepEqual(await canToiUu(root, 'songkhoai'), { quayLai: 54 });
  assert.match((await canToiUu(path.join(root, 'trong'), 'songkhoai')).loi, /chưa có bản tile/);
});

test('tắt một sản phẩm: báo rõ phần nào mất; hỏng giữa chừng: dọn thư mục tạm, nhả khoá', { skip }, async () => {
  const ct = JSON.parse(JSON.stringify(CONG_THUC_MAC_DINH));
  ct.danXuat.pho = false;
  const r = await toiUu({ dataRoot: root, duAn: 'songkhoai', tu: 'v54', congThuc: ct, kiem: async () => ({ errors: ['x: sai'] }) }); // v54 → lấy lại ô thô v53
  assert.equal((await doc(path.join(r.dir, 'meta.json'))).tho, 'v53');
  assert.deepEqual(r.baoCao.hong.map(h => h.ten), ['bản đồ Cao độ', 'Ngập 3D']);
  assert.deepEqual(r.baoCao.chan, ['kiểm tile: x: sai']);
  await assert.rejects(congBo(root, 'songkhoai', r.rev, { lyDo: 'x' }), /không công bố được/);
  const h = await toiUu({ dataRoot: root, duAn: 'songkhoai', tu: 'v53', kiem: async () => { throw new Error('validator chết'); } });
  assert.deepEqual(h, { loi: 'validator chết' });
  assert.deepEqual((await fs.readdir(dir)).filter(f => f.startsWith('.')), []);
  assert.match((await toiUu({ dataRoot: root, duAn: 'songkhoai', tu: 'v77' })).loi, /không có bản v77/);
});
