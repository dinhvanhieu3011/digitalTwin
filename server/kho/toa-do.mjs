// Hệ toạ độ của dự án và của từng ô. Kho giữ mét cục bộ (x Đông, y Bắc) quanh gốc dự án: quy đổi tuyến tính của kinh độ, vĩ độ.
//   phang: true   mọi ô chung hệ cảnh sa bàn, một phép đặt ở gốc (khu vài km, khớp với các lớp nền dựng sẵn)
//   phang: false  mỗi ô một gốc riêng, từng đỉnh đặt đúng trên ellipsoid WGS 84 (cách tâm 18 km mặt đất thấp hơn mặt phẳng 25 m)
import * as THREE from 'three';
import { enuToEcef, geodeticToEcef } from '../tiles/georef.mjs';
import { makeEllipsoidProjection } from '../../src/saban/proj.js';

const D2R = Math.PI / 180;
const tron = (v, k) => Math.round(v * k) / k;

export function heToaDo({ goc, doCao = 0, phang = false }) {
  const pr = makeEllipsoidProjection(goc.lat, goc.lon);
  const datGoc = enuToEcef(goc.lon, goc.lat, doCao);
  const dat = phang ? () => datGoc : (x, y) => { const [lon, lat] = pr.toLL(x, y); return enuToEcef(lon, lat, doCao); };
  return {
    phang, toLL: pr.toLL, toXY: pr.toXY, kx: pr.kx, ky: pr.ky, // mét mỗi độ kinh, độ vĩ
    /** Ma trận đặt (cột chính) của ô có tâm (x, y): hệ của ô → ECEF. */
    dat,
    /** Đổi tại chỗ các điểm [x, cao, −y] từ hệ cảnh sang hệ của ô có ma trận `T`. */
    doi(p, T) {
      if (phang) return p;
      for (let i = 0; i < p.length; i += 3) {
        const [lon, lat] = pr.toLL(p[i], -p[i + 2]), e = geodeticToEcef(lon, lat, doCao + p[i + 1]);
        const a = e[0] - T[12], b = e[1] - T[13], c = e[2] - T[14];
        p[i] = a * T[0] + b * T[1] + c * T[2];
        p[i + 1] = a * T[8] + b * T[9] + c * T[10];
        p[i + 2] = -(a * T[4] + b * T[5] + c * T[6]);
      }
      return p;
    },
    /** boundingVolume của hộp [x0, y0, x1, y1, thấp, cao] (mét cục bộ). */
    vung([x0, y0, x1, y1, thap, cao]) {
      const m = v => tron(v, 1e3), r = v => tron(v * D2R, 1e10); // mm và 0,6 mm: mục lục gọn đi một phần ba
      if (phang) return { box: [m((x0 + x1) / 2), m((y0 + y1) / 2), m((thap + cao) / 2), m((x1 - x0) / 2 + 0.001), 0, 0, 0, m((y1 - y0) / 2 + 0.001), 0, 0, 0, m((cao - thap) / 2 + 0.01)] };
      const [t, n] = pr.toLL(x0 - 0.01, y0 - 0.01), [d, b] = pr.toLL(x1 + 0.01, y1 + 0.01);
      return { region: [r(t), r(n), r(d), r(b), m(doCao + thap - 0.01), m(doCao + cao + 0.01)] };
    },
    /** Ma trận của ô con so với ô cha; `cha` null: ô gốc. Hệ phẳng: chỉ gốc có. */
    tuongDoi(con, cha) {
      if (!cha) return con;
      return phang ? null : new THREE.Matrix4().fromArray(cha).invert().multiply(new THREE.Matrix4().fromArray(con)).toArray().map((v, i) => tron(v, i < 12 ? 1e12 : 1e4));
    },
  };
}
