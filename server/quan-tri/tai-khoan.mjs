// Tài khoản và phiên của trang quản lý. Mật khẩu băm scrypt trong <thư mục>/tai-khoan.json; phiên giữ trong bộ nhớ, khởi động lại máy chủ thì đăng nhập lại.
// Phiên gắn với đúng mật khẩu lúc đăng nhập: đặt lại mật khẩu hoặc xoá người từ dòng lệnh thì mọi phiên cũ của họ hết dùng được ngay.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { writeJsonAtomic } from '../tiles/io.mjs';

const scryptP = promisify(scrypt), THAM = { N: 1 << 15, r: 8, p: 1, maxmem: 64 << 20 };
const bamMk = (mk, muoi) => scryptP(mk.normalize('NFC'), Buffer.from(muoi, 'hex'), 32, THAM);
const TEN = /^[\p{L}\p{N}][\p{L}\p{N}._@-]{0,63}$/u;
const HAN = 12 * 36e5, HAN_TOI_DA = 7 * 24 * 36e5, SAI_CHO_PHEP = 5;
export class LoiDangNhap extends Error { constructor(m, cho = null) { super(m); this.cho = cho; } }

/** → { dangNhap, phien, thoat, doiMatKhau, datMatKhau, xoaNguoi, dsNguoi } */
export function moTaiKhoan(dir, { gio = Date.now } = {}) {
  const f = path.join(dir, 'tai-khoan.json'), phien = new Map(), sai = new Map();
  let dangBam = Promise.resolve(); // mỗi lúc băm một mật khẩu: scrypt cố ý tốn máy, không để nhiều yêu cầu cùng lúc làm nghẽn
  const lanLuot = v => { const p = dangBam.then(v); dangBam = p.catch(() => {}); return p; };
  let nho = { dau: null, nguoi: {} };
  const doc = async () => { // đọc lại khi tệp đổi: dòng lệnh có thể sửa nó trong lúc máy chủ đang chạy
    const st = await fs.stat(f).catch(e => { if (e.code === 'ENOENT') return null; throw e; }), dau = st && `${st.mtimeMs}-${st.size}`;
    if (!st) nho = { dau: null, nguoi: {} }; else if (nho.dau !== dau) nho = { dau, nguoi: JSON.parse(await fs.readFile(f, 'utf8')).nguoi };
    return nho.nguoi;
  };
  const luu = async nguoi => { await fs.mkdir(dir, { recursive: true, mode: 0o700 }); await writeJsonAtomic(f, { nguoi }); };
  const ghi = async (ten, mk) => { const muoi = randomBytes(16).toString('hex'), bam = (await bamMk(mk, muoi)).toString('hex'); await luu({ ...await doc(), [ten]: { muoi, bam, luc: new Date(gio()).toISOString() } }); return bam; };
  /** Mật khẩu đúng → mã băm đang dùng | null */
  const dung = async (ten, mk) => {
    const n = await doc(), u = Object.hasOwn(n, ten) ? n[ten] : null, b = await bamMk(mk, u?.muoi ?? '00'.repeat(16)); // tên không có vẫn băm: không lộ tên nào có thật qua thời gian trả lời
    return u && timingSafeEqual(b, Buffer.from(u.bam, 'hex')) ? u.bam : null;
  };
  const maPhien = t => createHash('sha256').update(t).digest('hex');
  return {
    dsNguoi: async () => Object.entries(await doc()).map(([ten, { luc }]) => ({ ten, luc })),
    /** Sai 5 lần thì địa chỉ `ip` phải chờ 1 phút, sai tiếp thì chờ gấp đôi, tới 15 phút. → mã phiên */
    async dangNhap(ten, mk, ip) {
      const s = sai.get(ip) ?? { so: 0, moLai: 0 };
      if (gio() < s.moLai) throw new LoiDangNhap(`sai quá nhiều lần, thử lại sau ${Math.ceil((s.moLai - gio()) / 1000)} giây`, Math.ceil((s.moLai - gio()) / 1000));
      const bam = typeof ten === 'string' && typeof mk === 'string' && mk.length <= 200 ? await lanLuot(() => dung(ten, mk)) : null;
      if (!bam) {
        s.so++;
        if (s.so >= SAI_CHO_PHEP) s.moLai = gio() + Math.min(15 * 60e3, 60e3 * 2 ** (s.so - SAI_CHO_PHEP));
        sai.set(ip, s);
        if (sai.size > 5000) for (const [k, v] of sai) if (gio() > v.moLai + 36e5) sai.delete(k);
        throw new LoiDangNhap('sai tên hoặc mật khẩu');
      }
      sai.delete(ip);
      const t = randomBytes(32).toString('base64url');
      phien.set(maPhien(t), { ten, bam, tu: gio(), het: gio() + HAN });
      return t;
    },
    /** Mã phiên → tên người dùng | null; còn dùng thì hạn tự dời, tối đa 7 ngày. */
    async phien(t) {
      const k = t && maPhien(t), p = k && phien.get(k);
      if (!p) return null;
      const n = await doc();
      if (gio() > p.het || gio() > p.tu + HAN_TOI_DA || !Object.hasOwn(n, p.ten) || n[p.ten].bam !== p.bam) { phien.delete(k); return null; }
      p.het = gio() + HAN;
      return p.ten;
    },
    thoat(t) { if (t) phien.delete(maPhien(t)); },
    async doiMatKhau(ten, cu, moi, giu) {
      if (!await lanLuot(() => dung(ten, String(cu)))) throw new LoiDangNhap('mật khẩu hiện tại không đúng');
      if (typeof moi !== 'string' || moi.length < 10 || moi.length > 200) throw new Error('mật khẩu mới phải có từ 10 ký tự');
      const bam = await ghi(ten, moi), p = giu && phien.get(maPhien(giu));
      if (p) p.bam = bam; // máy này vẫn ở lại; máy khác đang đăng nhập bằng mật khẩu cũ thì thoát hết
    },
    /** Tạo người dùng hoặc đặt lại mật khẩu ngẫu nhiên (chạy từ dòng lệnh) → mật khẩu, chỉ hiện một lần. */
    async datMatKhau(ten) {
      if (!TEN.test(ten)) throw new Error(`tên không hợp lệ: ${ten}`);
      const mk = randomBytes(12).toString('base64url');
      await ghi(ten, mk);
      return mk;
    },
    async xoaNguoi(ten) { const n = { ...await doc() }; if (!Object.hasOwn(n, ten)) throw new Error(`không có người dùng ${ten}`); delete n[ten]; await luu(n); },
  };
}
