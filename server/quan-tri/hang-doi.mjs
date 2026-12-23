// Hàng đợi việc nặng. Mỗi làn một tiến trình con riêng (tho-viec.mjs), mỗi lúc một việc, có trần bộ nhớ: việc hỏng hay hết bộ nhớ thì chỉ việc đó hỏng, máy chủ và bản
// đang công bố không ảnh hưởng. Làn 'ghi' cho mọi việc đổi dữ liệu, làn 'doc' cho việc đọc thử tệp, để đang xử lý lớp to vẫn xem trước tệp được.
import { EventEmitter } from 'node:events';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const THO = fileURLToPath(new URL('./tho-viec.mjs', import.meta.url));
const GIU = 200, RAM_DOI = 400; // giữ chừng này việc gần nhất; tiến trình con phình quá RAM_DOI MB thì thay sau khi xong việc

/** Phát 'viec' (việc vừa đổi trạng thái hoặc có dòng nhật ký mới). */
export class HangDoi extends EventEmitter {
  constructor({ dataRoot, ramMB = 1536, nghiMs = 5 * 60e3, tho = THO } = {}) {
    super();
    Object.assign(this, { dataRoot, ramMB, nghiMs, tho, dem: 0, viec: new Map(), lan: new Map(['ghi', 'doc'].map(t => [t, { cho: [], dang: null, con: null, hen: null }])), daDong: false });
  }

  /** `nhe`: việc nhỏ, được chen lên trước việc nặng của lớp khác. → việc { id, trangThai: 'cho' | 'chay' | 'xong' | 'hong' | 'huy', nhatKy, ketQua, loi, … } */
  them({ loai, moTa, duAn = null, lop = null, nguoi = null, thamSo = {}, lan = 'ghi', nhe = false }) {
    const v = { id: `v${++this.dem}-${Date.now().toString(36)}`, loai, moTa, duAn, lop, nguoi, lan, nhe, trangThai: 'cho', taoLuc: new Date().toISOString(), nhatKy: [] };
    Object.defineProperty(v, 'thamSo', { value: thamSo });
    this.viec.set(v.id, v);
    for (const [id, c] of this.viec) { if (this.viec.size <= GIU) break; if (!['cho', 'chay'].includes(c.trangThai)) this.viec.delete(id); }
    this.lan.get(lan).cho.push(v);
    this.emit('viec', v);
    this._chay(lan);
    return v;
  }
  lay(id) { return this.viec.get(id) ?? null; }
  ds() { return [...this.viec.values()].reverse(); }
  /** Chờ một việc xong → việc đó (dù xong, hỏng hay huỷ). */
  cho(id) {
    const v = this.lay(id);
    if (!v) return Promise.reject(new Error(`không có việc ${id}`));
    if (!['cho', 'chay'].includes(v.trangThai)) return Promise.resolve(v);
    return new Promise(ok => { const nghe = x => { if (x === v && !['cho', 'chay'].includes(v.trangThai)) { this.off('viec', nghe); ok(v); } }; this.on('viec', nghe); });
  }
  huy(id) {
    const v = this.lay(id), L = v && this.lan.get(v.lan);
    if (!v || !['cho', 'chay'].includes(v.trangThai)) return false;
    if (v.trangThai === 'cho') { L.cho.splice(L.cho.indexOf(v), 1); this._ket(v, 'huy'); } else { v.biHuy = true; L.con?.kill('SIGKILL'); }
    return true;
  }

  _ket(v, trangThai, them = {}) { Object.assign(v, { trangThai, ketThuc: new Date().toISOString(), ...them }); delete v.biHuy; this.emit('viec', v); }
  /** Việc kế tiếp: việc nhẹ đứng trước, trừ khi lớp đó còn việc tới trước nó (thứ tự trong một lớp luôn giữ nguyên). */
  _keTiep(L) {
    const cung = (a, b) => a.duAn === b.duAn && (a.lop === b.lop || a.lop === null || b.lop === null);
    const i = L.cho.findIndex((v, k) => v.nhe && !L.cho.slice(0, k).some(t => cung(t, v)));
    return L.cho.splice(Math.max(0, i), 1)[0];
  }
  _chay(ten) {
    const L = this.lan.get(ten);
    if (L.dang || !L.cho.length || this.daDong) return;
    clearTimeout(L.hen);
    const v = L.dang = this._keTiep(L), con = L.con ??= this._moCon(ten);
    Object.assign(v, { trangThai: 'chay', batDau: new Date().toISOString() });
    this.emit('viec', v);
    con.send({ id: v.id, loai: v.loai, duAn: v.duAn, lop: v.lop, nguoi: v.nguoi, thamSo: v.thamSo }, e => { if (e) con.kill('SIGKILL'); }); // kênh đã đứt: coi như tiến trình chết
  }
  _moCon(ten) {
    const L = this.lan.get(ten), con = fork(this.tho, [], { execArgv: ['--no-warnings', `--max-old-space-size=${this.ramMB}`], env: { ...process.env, TWIN_DATA: this.dataRoot }, serialization: 'advanced', stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let duoi = '';
    con.stderr.on('data', d => { duoi = (duoi + d).slice(-4000); });
    con.on('message', m => {
      const v = L.dang;
      if (!v || m.id !== v.id) return;
      if (m.dong != null) { v.nhatKy.push(m.dong); this.emit('viec', v); return; }
      L.dang = null;
      if (m.rss > RAM_DOI * 1048576) { L.con = null; con.disconnect(); }
      if (m.loi != null) this._ket(v, 'hong', { loi: m.loi }); else this._ket(v, 'xong', { ketQua: m.xong });
      if (L.cho.length) this._chay(ten); else L.hen = setTimeout(() => { if (L.con === con && !L.dang) { L.con = null; con.disconnect(); } }, this.nghiMs).unref();
    });
    let het = false;
    const dung = (ma, tinHieu) => {
      if (het) return;
      het = true;
      const laCuaMinh = L.con === con || !L.con; // tiến trình cũ vừa được thay thì việc đang chạy thuộc tiến trình mới
      if (L.con === con) L.con = null;
      const v = L.dang;
      if (!v || !laCuaMinh) return;
      L.dang = null;
      if (v.biHuy) this._ket(v, 'huy'); else this._ket(v, 'hong', { loi: /heap out of memory|allocation failed/i.test(duoi) ? `hết ${this.ramMB} MB bộ nhớ dành cho việc xử lý` : `tiến trình xử lý dừng đột ngột (${tinHieu ?? `mã ${ma}`})`, chiTiet: duoi.trim().slice(-2000) || undefined });
      this._chay(ten);
    };
    con.on('exit', dung);
    con.on('error', e => { duoi += `\n${e.message}`; if (con.pid === undefined) dung(null, 'không khởi động được'); });
    return con;
  }
  async dong() {
    this.daDong = true;
    await Promise.all([...this.lan.values()].map(L => { clearTimeout(L.hen); const c = L.con; return c && c.exitCode === null && c.signalCode === null ? new Promise(r => { c.once('exit', r); c.kill('SIGKILL'); }) : null; }));
  }
}
