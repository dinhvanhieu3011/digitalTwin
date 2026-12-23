// Kho đối tượng của một lớp (spec 2026-12-23 mục 3, 4): một tệp SQLite, dùng `node:sqlite` có sẵn của Node (≥ 22.13). Toạ độ mét cục bộ quanh
// gốc dự án: x Đông, y Bắc; `cao` là mét so với mặt đất của cảnh.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const LUOC_DO = `
CREATE TABLE IF NOT EXISTS dt(
  id INTEGER PRIMARY KEY, khoa TEXT NOT NULL UNIQUE,
  phan INTEGER NOT NULL,                                    -- phần hiển thị (cấu hình lớp: phan[]) | −1: chỉ tra cứu, hình nằm ở lớp khác
  x REAL NOT NULL, y REAL NOT NULL,                         -- tâm
  x0 REAL, y0 REAL, x1 REAL, y1 REAL, cao REAL,             -- hộp bao, đỉnh cao nhất
  co REAL NOT NULL,                                         -- cỡ: cạnh dài nhất (m)
  nang INTEGER NOT NULL,                                    -- ước lượng byte trong ô
  kieu TEXT NOT NULL, dang BLOB NOT NULL,                   -- hình: xem hinh.mjs
  mau TEXT,                                                 -- [r, g, b] tuyến tính | NULL: màu của lớp
  hang TEXT,                                                -- JSON: hàng thuộc tính ghi trong ô | NULL: lấy từ cột tt
  tt TEXT,                                                  -- JSON: thuộc tính để tra cứu | NULL: phụ kiện, không tra
  hinh TEXT,                                                -- JSON: hình GeoJSON để tra cứu | NULL: suy từ hình 3D
  truc TEXT,                                                -- JSON: đường tim [[[x, y, cao], …], …] cho mức nhìn xa | NULL
  dich TEXT,                                                -- JSON: tổng độ dời [x, y, cao] so với lúc nhập | NULL
  o INTEGER                                                 -- nút trong cây ô của phần đó
);
CREATE INDEX IF NOT EXISTS theo_o ON dt(phan, o);
CREATE INDEX IF NOT EXISTS theo_vung ON dt(x, y);
CREATE TABLE IF NOT EXISTS sua(luc TEXT NOT NULL, nguoi TEXT, khoa TEXT NOT NULL, truoc TEXT, sau TEXT, bo INTEGER NOT NULL DEFAULT 0); -- bo: 1 = đã bị bỏ vì quay lại bản cũ
CREATE TABLE IF NOT EXISTS ghi_chu(khoa TEXT PRIMARY KEY, gia_tri TEXT);
`;
const COT = ['khoa', 'phan', 'x', 'y', 'x0', 'y0', 'x1', 'y1', 'cao', 'co', 'nang', 'kieu', 'dang', 'mau', 'hang', 'tt', 'hinh', 'truc', 'dich'];
const JSON_COT = new Set(['mau', 'hang', 'tt', 'hinh', 'truc', 'dich']);
const raHang = r => { for (const k of JSON_COT) if (typeof r[k] === 'string') r[k] = JSON.parse(r[k]); return r; };
const vaoO = (k, v) => (v === undefined ? null : JSON_COT.has(k) && v !== null ? JSON.stringify(v) : v?.length === 0 ? '' : v); // node:sqlite ghi mảng byte rỗng thành NULL

export class Kho {
  constructor(tep, { chiDoc = false } = {}) {
    if (chiDoc && !fs.existsSync(tep)) throw new Error(`không có kho ${tep}`);
    this.db = new DatabaseSync(tep, { readOnly: chiDoc });
    this._cau = new Map(); // giữ tham chiếu mọi câu truy vấn: Node 23 dọn câu không ai giữ ngay cả khi đang duyệt
    // cache 16 MB: mặc định 2 MB làm việc đọc theo vùng phải nạp đi nạp lại cùng trang. Chờ khoá tối đa 5 giây: máy chủ xem thử có thể đang đọc cùng tệp.
    this.db.exec('PRAGMA cache_size=-16000; PRAGMA busy_timeout=5000');
    if (!chiDoc) { this.db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=NORMAL'); this.db.exec(LUOC_DO); if (!this.db.prepare("SELECT 1 FROM pragma_table_info('sua') WHERE name='bo'").get()) this.db.exec('ALTER TABLE sua ADD COLUMN bo INTEGER NOT NULL DEFAULT 0'); }
  }
  cau(sql) { let c = this._cau.get(sql); if (!c) this._cau.set(sql, c = this.db.prepare(sql)); return c; }
  dong() { this._cau.clear(); this.db.close(); }
  /** Mọi lệnh ghi trong `f` cùng thành công hoặc cùng bị bỏ. Gọi lồng nhau thì tính là một lượt. */
  trongMotLuot(f) {
    if (this._dangGhi) return f();
    this.db.exec('BEGIN'); this._dangGhi = true;
    try { const r = f(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } finally { this._dangGhi = false; }
  }
  /** Ghi chú của kho, vd 'cay': số bản có cây ô khớp với cột `o`. */
  ghiChu(khoa, giaTri) {
    if (giaTri !== undefined) this.cau('INSERT OR REPLACE INTO ghi_chu VALUES(?,?)').run(khoa, JSON.stringify(giaTri));
    return JSON.parse(this.cau('SELECT gia_tri FROM ghi_chu WHERE khoa=?').get(khoa)?.gia_tri ?? 'null');
  }

  /** Ghi nhiều đối tượng (mảng hoặc iterator). Trùng khoá → ném lỗi nêu khoá, không ghi gì. → số đã ghi. */
  ghi(ds) {
    const c = this.cau(`INSERT INTO dt(${COT.join(',')}) VALUES(${COT.map(() => '?').join(',')})`);
    return this.trongMotLuot(() => {
      let n = 0;
      for (const d of ds) {
        try { c.run(...COT.map(k => vaoO(k, d[k]))); } catch (e) { throw /UNIQUE/.test(e.message) ? new Error(`trùng khoá ${d.khoa}`) : e; }
        n++;
      }
      return n;
    });
  }
  so(phan = null) { return phan == null ? this.cau('SELECT count(*) n FROM dt').get().n : this.cau('SELECT count(*) n FROM dt WHERE phan=?').get(phan).n; }
  lay(khoa) { const r = this.cau('SELECT * FROM dt WHERE khoa=?').get(khoa); return r ? raHang(r) : null; }
  /** Các cột số của một phần, đủ để chia ô và chấm phương án mà không giữ cả đối tượng trong bộ nhớ (≈ 60 byte mỗi đối tượng). `net`: 0 không có mức nhìn xa riêng, 1 đường, 2 điểm. */
  docCot(phan) {
    const n = this.so(phan), c = { n, id: new Int32Array(n), nang: new Int32Array(n), net: new Uint8Array(n), x: new Float64Array(n), y: new Float64Array(n) };
    for (const k of ['x0', 'y0', 'x1', 'y1', 'cao', 'co']) c[k] = new Float32Array(n);
    let i = 0;
    for (const r of this.cau("SELECT id, nang, x, y, x0, y0, x1, y1, cao, co, CASE WHEN truc IS NULL THEN 0 WHEN json_array_length(truc, '$[0]')=1 THEN 2 ELSE 1 END net FROM dt WHERE phan=? ORDER BY id").iterate(phan)) { for (const k in r) c[k][i] = r[k]; i++; }
    return c;
  }
  /** Đối tượng của một ô, thứ tự cố định để dựng lại ra đúng tệp cũ. */
  cuaO(phan, o) { return this.cau('SELECT * FROM dt INDEXED BY theo_o WHERE phan=? AND o=? ORDER BY id').all(phan, o).map(raHang); } // nói rõ chỉ mục: SQLite tự đoán thì có lúc quét cả bảng
  /** Ghi nút của từng đối tượng: id[i] thuộc nút gan[i]. */
  ganO(id, gan) { const c = this.cau('UPDATE dt SET o=? WHERE id=?'); this.trongMotLuot(() => { for (let i = 0; i < id.length; i++) c.run(gan[i], id[i]); }); }

  /** Ghi đè một đối tượng, không ghi nhật ký (việc của máy, không phải của người). `moi`: đủ cột như `ghi`, thêm `o`. */
  ghiLai(khoa, moi) { const cot = [...COT.filter(k => k !== 'khoa'), 'o']; this.cau(`UPDATE dt SET ${cot.map(k => `${k}=?`).join(',')} WHERE khoa=?`).run(...cot.map(k => vaoO(k, moi[k])), khoa); }
  /** Thêm một đối tượng vào lớp đang có, ghi nhật ký. */
  them(moi, { nguoi = null } = {}) {
    this.trongMotLuot(() => {
      this.ghi([moi]);
      this.cau('UPDATE dt SET o=? WHERE khoa=?').run(moi.o ?? null, moi.khoa);
      this.cau('INSERT INTO sua VALUES(?,?,?,NULL,?,0)').run(new Date().toISOString(), nguoi, moi.khoa, JSON.stringify(moi.tt));
    });
  }
  /** Thay một đối tượng, ghi nhật ký. */
  thay(khoa, moi, { nguoi = null } = {}) {
    const cu = this.lay(khoa);
    if (!cu) throw new Error(`không có đối tượng ${khoa}`);
    this.trongMotLuot(() => {
      this.ghiLai(khoa, moi);
      this.cau('INSERT INTO sua VALUES(?,?,?,?,?,0)').run(new Date().toISOString(), nguoi, khoa, JSON.stringify({ ...cu.tt, dich: cu.dich ?? undefined }), JSON.stringify({ ...moi.tt, dich: moi.dich ?? undefined }));
    });
    return cu;
  }
  xoa(khoa, { nguoi = null } = {}) {
    const cu = this.lay(khoa);
    if (!cu) throw new Error(`không có đối tượng ${khoa}`);
    this.trongMotLuot(() => {
      this.cau('DELETE FROM dt WHERE khoa=?').run(khoa);
      this.cau('INSERT INTO sua VALUES(?,?,?,?,NULL,0)').run(new Date().toISOString(), nguoi, khoa, JSON.stringify(cu.tt));
    });
    return cu;
  }
  /** Mọi đối tượng, đủ cột, lần lượt. Đọc hết hoặc dừng giữa chừng đều được. */
  *tatCa() { for (const r of this.cau('SELECT * FROM dt ORDER BY id').iterate()) yield raHang(r); }
  /** Nhật ký sửa: đọc cả, hoặc chép nguyên sang kho khác (dựng lại kho từ hình gốc, quay lại bản cũ). */
  nhatKy() { return this.cau('SELECT * FROM sua ORDER BY rowid').all(); }
  chepNhatKy(ds) { this.trongMotLuot(() => { this.db.exec('DELETE FROM sua'); for (const s of ds) this.cau('INSERT INTO sua VALUES(?,?,?,?,?,?)').run(s.luc, s.nguoi, s.khoa, s.truoc, s.sau, s.bo ?? 0); }); }
  /** Khoá của mọi đối tượng từng được sửa hoặc xoá, không kể các lần đã bị bỏ. */
  daSua() { return this.cau('SELECT DISTINCT khoa FROM sua WHERE bo=0 ORDER BY khoa').all().map(r => r.khoa); }
  /** Chép thành bản chỉ đọc (gọn, không có tệp kèm). Ghi vào tệp tạm rồi đổi tên. */
  chup(tep) {
    const tam = `${tep}.tmp-${process.pid}`;
    fs.rmSync(tam, { force: true });
    this.db.exec(`VACUUM INTO '${tam.replaceAll("'", "''")}'`);
    fs.renameSync(tam, tep);
  }
}
