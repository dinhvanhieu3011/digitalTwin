// Máy chủ lớp (spec 2026-12-22 mục 7.2) theo chuẩn OGC API – Features phần 1 (kế nhiệm WFS): danh mục lớp và tra đối tượng, chỉ đọc.
// Lớp trong kho (server/kho/) đọc từ SQLite; lớp nền đọc `lop.json`, `doi-tuong/<lớp>.geojson` của bản dựng. Hồ sơ đầy đủ: `tai-san/chi-tiet-*.json` của bản
// dựng, phần đã sửa trong kho đè lên. Chỉ dùng built-in của Node.
//   /ogc/<dự án>                                trang gốc
//   /ogc/<dự án>/conformance · /api             lớp chuẩn hỗ trợ · mô tả OpenAPI
//   /ogc/<dự án>/collections[/<lớp>]            danh mục lớp · một lớp
//   /ogc/<dự án>/collections/<lớp>/items        đối tượng (GeoJSON): bbox, limit, offset, <cột>=<giá trị>
//   /ogc/<dự án>/collections/<lớp>/items/<khoá> một đối tượng kèm hồ sơ đầy đủ
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { apChiTiet } from './kho/ho-so-de.mjs';

const JSON_LOAI = 'application/json; charset=utf-8', GEO = 'application/geo+json; charset=utf-8', OPENAPI = 'application/vnd.oai.openapi+json;version=3.0';
const GIOI_HAN = 100, GIOI_HAN_MAX = 1000, NHO_TOI_DA = 4;
const CHUAN = ['core', 'oas30', 'geojson'].map(c => `http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/${c}`);
const nenBr = promisify(brotliCompress), nenGz = promisify(gzip);

class Loi extends Error { constructor(status, code, description) { super(description); Object.assign(this, { status, code }); } }

/** Hộp bao kinh vĩ của một hình GeoJSON. */
function hopCua(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const di = c => { if (typeof c[0] === 'number') { if (c[0] < b[0]) b[0] = c[0]; if (c[1] < b[1]) b[1] = c[1]; if (c[0] > b[2]) b[2] = c[0]; if (c[1] > b[3]) b[3] = c[1]; } else for (const x of c) di(x); };
  if (g) di(g.coordinates);
  return b;
}
const soNguyen = (v, ten, min, max) => { if (!/^\d{1,9}$/.test(v) || Number(v) < min) throw new Loi(400, 'InvalidParameterValue', `${ten} phải là số nguyên từ ${min}`); return Math.min(Number(v), max); };

/** → (req, res, { ban: thư mục bản dựng | null, rev, duAn, con: các đoạn đường dẫn sau /ogc/<dự án>, kho: moKhoCongKhai().doc() | null }) */
export function taoMayChuLop() {
  const nho = new Map(); // tệp → Promise; giữ vài tệp gần nhất (mỗi tệp vài MB)
  function docNho(f, doi = x => x) {
    let p = nho.get(f);
    if (p) nho.delete(f); else { p = fsp.readFile(f, 'utf8').then(s => doi(JSON.parse(s))); p.catch(() => nho.delete(f)); }
    nho.set(f, p);
    while (nho.size > NHO_TOI_DA) nho.delete(nho.keys().next().value);
    return p;
  }
  const docLop = ban => fsp.readFile(path.join(ban, 'lop.json'), 'utf8').then(JSON.parse, () => { throw new Loi(404, 'NotFound', 'bản tile này chưa có danh mục lớp'); });
  const docDoiTuong = (ban, ma) => docNho(path.join(ban, 'doi-tuong', `${ma}.geojson`), j => {
    const theoKhoa = new Map(j.features.map(d => [String(d.id), d]));
    return { ds: j.features, hop: j.features.map(d => hopCua(d.geometry)), theoKhoa };
  });

  async function tra({ ban, rev, duAn, con, kho = null }, url, goc) {
    const cs = `${goc}/ogc/${duAn}`, lien = (href, rel, type, title) => ({ href, rel, type, ...(title ? { title } : {}) });
    const thamSo = [...url.searchParams.keys()], chiF = () => { const la = thamSo.find(k => k !== 'f'); if (la) throw new Loi(400, 'InvalidParameterValue', `tham số lạ: ${la}`); };
    if (!con.length) {
      chiF();
      return { body: { title: `Dữ liệu 3D ${duAn}`, description: `Các lớp đang dùng${rev == null ? '' : ` (bản dựng v${rev}${kho ? `, kho lần ${kho.hh.so}` : ''})`}. Chỉ đọc.`, links: [
        lien(cs, 'self', JSON_LOAI, 'Trang này'), lien(`${cs}/api`, 'service-desc', OPENAPI, 'Mô tả API'),
        lien(`${cs}/conformance`, 'conformance', JSON_LOAI, 'Chuẩn hỗ trợ'), lien(`${cs}/collections`, 'data', JSON_LOAI, 'Danh mục lớp')] } };
    }
    if (con[0] === 'conformance' && con.length === 1) { chiF(); return { body: { conformsTo: CHUAN } }; }
    const cuaKho = (await kho?.tra.danhMuc()) ?? [], theoMa = new Map(cuaKho.map(l => [l.ma, l]));
    const nen = ban ? (await docLop(ban)).lop : [], lop = [...nen.map(l => theoMa.get(l.ma) ?? l), ...cuaKho.filter(l => !nen.some(n => n.ma === l.ma))].filter(l => l.soDoiTuong);
    if (con[0] === 'api' && con.length === 1) { chiF(); return { body: moTaApi(cs, duAn, kho ? `${rev ?? 0}.${kho.hh.so}` : rev, lop), loai: OPENAPI }; }
    if (con[0] !== 'collections') throw new Loi(404, 'NotFound', 'không có địa chỉ này');

    const moTa = l => ({
      id: l.ma, title: l.ten, itemType: 'feature',
      description: `${l.soDoiTuong} đối tượng.${l.cot.some(c => c.minhHoa) ? ` Cột ${l.cot.filter(c => c.minhHoa).map(c => c.ten).join(', ')} là số liệu minh hoạ.` : ''}`,
      extent: { spatial: { bbox: [l.hop], crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' } }, crs: ['http://www.opengis.net/def/crs/OGC/1.3/CRS84'],
      nhom: l.nhom, mau: l.mau, soDoiTuong: l.soDoiTuong, hinh: l.hinh, cot: l.cot,
      links: [lien(`${cs}/collections/${l.ma}`, 'self', JSON_LOAI, l.ten), lien(`${cs}/collections/${l.ma}/items`, 'items', GEO, 'Đối tượng'),
        ...l.tile.map(t => lien(`${goc}/3d/${duAn}/${t.ma}/tileset.json`, 'alternate', 'application/json+3dtiles', t.trangThai === 'da-lam' ? '3D Tiles' : '3D Tiles, theo quy hoạch'))],
    });
    if (con.length === 1) { chiF(); return { body: { links: [lien(`${cs}/collections`, 'self', JSON_LOAI)], collections: lop.map(moTa) } }; }
    const l = lop.find(x => x.ma === con[1]);
    if (!l) throw new Loi(404, 'NotFound', `không có lớp ${con[1]}`);
    if (con.length === 2) { chiF(); return { body: moTa(l) }; }
    if (con[2] !== 'items' || con.length > 4) throw new Loi(404, 'NotFound', 'không có địa chỉ này');
    const day = `${cs}/collections/${l.ma}`, trongKho = theoMa.has(l.ma);
    const { ds, hop, theoKhoa } = trongKho ? {} : await docDoiTuong(ban, l.ma);

    if (con.length === 4) {
      chiF();
      const d = trongKho ? await kho.tra.mot(l.ma, con[3]) : theoKhoa.get(con[3]);
      if (!d) throw new Loi(404, 'NotFound', `lớp ${l.ma} không có đối tượng ${con[3]}`);
      const khoa = d.properties.hoSo ?? d.id;
      let chiTiet = null;
      if (ban) for (const b of l.hoSo ?? []) { chiTiet = (await docNho(path.join(ban, 'tai-san', `chi-tiet-${b}.json`)).catch(() => null))?.[khoa] ?? null; if (chiTiet) break; }
      if (chiTiet && trongKho) chiTiet = apChiTiet(chiTiet, (await kho.tra.thayDoi(l.ma))?.[khoa]);
      return { loai: GEO, body: { ...d, properties: { ...d.properties, ...(chiTiet ? { chiTiet } : {}) }, links: [lien(`${day}/items/${encodeURIComponent(d.id)}`, 'self', GEO), lien(day, 'collection', JSON_LOAI, l.ten)] } };
    }

    const q = url.searchParams, loc = [];
    let limit = GIOI_HAN, offset = 0, khung = null;
    for (const [k, v] of q) {
      if (k === 'f' || k === 'datetime') continue; // dữ liệu không có trường thời gian: mọi đối tượng đều khớp
      if (k === 'limit') limit = soNguyen(v, 'limit', 1, GIOI_HAN_MAX);
      else if (k === 'offset') offset = soNguyen(v, 'offset', 0, 1e9);
      else if (k === 'bbox') {
        const b = v.split(',').map(Number);
        if (![4, 6].includes(b.length) || !b.every(Number.isFinite) || v.split(',').some(x => !x.trim())) throw new Loi(400, 'InvalidParameterValue', 'bbox phải là tây,nam,đông,bắc (độ)');
        khung = b.length === 6 ? [b[0], b[1], b[3], b[4]] : b;
      } else {
        const c = l.cot.find(x => x.ten === k);
        if (!c) throw new Loi(400, 'InvalidParameterValue', `lớp ${l.ma} không có cột ${k}`);
        loc.push([k, c.kieu === 'so' ? Number(v) : v]);
      }
    }
    let tong, trang;
    if (trongKho) {
      const r = await kho.tra.tim(l, { khung, loc, limit, offset });
      if (r.chuaDuoc) throw new Loi(400, 'InvalidParameterValue', `lớp ${l.ma} đông đối tượng: lọc theo ${r.chuaDuoc} phải kèm bbox`);
      ({ tong, ds: trang } = r);
    } else {
      const khop = [];
      for (let i = 0; i < ds.length; i++) {
        if (khung && (hop[i][0] > khung[2] || hop[i][2] < khung[0] || hop[i][1] > khung[3] || hop[i][3] < khung[1])) continue;
        if (loc.every(([k, v]) => ds[i].properties[k] === v)) khop.push(ds[i]);
      }
      tong = khop.length;
      trang = khop.slice(offset, offset + limit);
    }
    const tu = o => { const u = new URLSearchParams(q); u.set('offset', o); u.set('limit', limit); return `${day}/items?${u}`; };
    return { loai: GEO, body: {
      type: 'FeatureCollection', features: trang, ...(tong == null ? {} : { numberMatched: tong }), numberReturned: trang.length, timeStamp: new Date().toISOString(),
      links: [lien(tu(offset), 'self', GEO), ...((tong == null ? trang.length === limit : offset + limit < tong) ? [lien(tu(offset + limit), 'next', GEO)] : []), lien(day, 'collection', JSON_LOAI, l.ten)],
    } };
  }

  return async function (req, res, ngu) {
    const host = /^[\w.:[\]-]+$/.test(req.headers.host ?? '') ? req.headers.host : 'localhost';
    const goc = `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`;
    let kq;
    try { kq = { status: 200, ...await tra(ngu, new URL(req.url, goc), goc) }; } catch (e) {
      if (!(e instanceof Loi)) throw e;
      kq = { status: e.status, body: { code: e.code, description: e.message } };
    }
    let body = Buffer.from(JSON.stringify(kq.body));
    const nhan = req.headers['accept-encoding'] ?? '', head = { 'Content-Type': kq.loai ?? JSON_LOAI, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
    if (body.length >= 1024) {
      if (/\bbr\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/.test(nhan)) { body = await nenBr(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }); head['Content-Encoding'] = 'br'; }
      else if (/\bgzip\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/.test(nhan)) { body = await nenGz(body); head['Content-Encoding'] = 'gzip'; }
    }
    res.writeHead(kq.status, { ...head, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}

function moTaApi(cs, duAn, rev, lop) {
  const ok = (mo, loai) => ({ 200: { description: mo, content: { [loai]: { schema: { type: 'object' } } } } });
  const p = (name, schema, description) => ({ name, in: 'query', required: false, schema, description, style: 'form', explode: false });
  const paths = {
    '/': { get: { summary: 'Trang gốc', operationId: 'getLandingPage', responses: ok('Trang gốc', 'application/json') } },
    '/conformance': { get: { summary: 'Chuẩn hỗ trợ', operationId: 'getConformance', responses: ok('Chuẩn', 'application/json') } },
    '/collections': { get: { summary: 'Danh mục lớp', operationId: 'getCollections', responses: ok('Danh mục', 'application/json') } },
  };
  for (const l of lop) {
    paths[`/collections/${l.ma}`] = { get: { summary: l.ten, operationId: `describe.${l.ma}`, responses: ok(l.ten, 'application/json') } };
    paths[`/collections/${l.ma}/items`] = { get: { summary: `Đối tượng của lớp ${l.ten}`, operationId: `get.${l.ma}`, responses: ok('Đối tượng', 'application/geo+json'), parameters: [
      p('limit', { type: 'integer', minimum: 1, maximum: GIOI_HAN_MAX, default: GIOI_HAN }, 'Số đối tượng mỗi trang'), p('offset', { type: 'integer', minimum: 0, default: 0 }, 'Bỏ qua bao nhiêu đối tượng đầu'),
      p('bbox', { type: 'array', minItems: 4, maxItems: 6, items: { type: 'number' } }, 'tây,nam,đông,bắc (độ, WGS 84)'), p('datetime', { type: 'string' }, 'Không có trường thời gian: không lọc'),
      ...l.cot.map(c => p(c.ten, { type: c.kieu === 'so' ? 'number' : 'string', ...(c.giaTri ? { enum: c.giaTri } : {}) }, c.minhHoa ? 'Số liệu minh hoạ' : 'Lọc bằng đúng giá trị'))] } };
    paths[`/collections/${l.ma}/items/{featureId}`] = { get: { summary: 'Một đối tượng kèm hồ sơ', operationId: `get.${l.ma}.one`, responses: ok('Đối tượng', 'application/geo+json'), parameters: [{ name: 'featureId', in: 'path', required: true, schema: { type: 'string' } }] } };
  }
  return { openapi: '3.0.3', info: { title: `Dữ liệu 3D ${duAn}`, version: String(rev) }, servers: [{ url: cs }], paths };
}
