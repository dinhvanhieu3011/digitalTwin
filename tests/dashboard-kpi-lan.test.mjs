// KpiBar: lăn chuột dọc trên dải chỉ số tràn ngang → cuộn ngang (khung k1920 / k1440 ẩn thanh cuộn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { doiLanNgang } from '../src/xem/dashboard/logic.js';

const dai = { scrollLeft: 0, scrollWidth: 1400, clientWidth: 900 };

test('doiLanNgang: lăn dọc khi dải tràn → scrollLeft mới, kẹp trong [0, tràn]', () => {
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: 120 }), 120);
  assert.equal(doiLanNgang({ ...dai, scrollLeft: 450 }, { deltaX: 0, deltaY: 120 }), 500);
  assert.equal(doiLanNgang({ ...dai, scrollLeft: 60 }, { deltaX: 0, deltaY: -120 }), 0);
});

test('doiLanNgang: deltaMode dòng (Firefox) → ×16 px', () => {
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: 3, deltaMode: 1 }), 48);
});

test('doiLanNgang: không đổi (null) khi không tràn, lăn ngang trội (bàn di), đã tới mép, hoặc giữ Shift / Ctrl', () => {
  assert.equal(doiLanNgang({ scrollLeft: 0, scrollWidth: 900, clientWidth: 900 }, { deltaX: 0, deltaY: 120 }), null);
  assert.equal(doiLanNgang(dai, { deltaX: 40, deltaY: 10 }), null);
  assert.equal(doiLanNgang({ ...dai, scrollLeft: 500 }, { deltaX: 0, deltaY: 120 }), null);
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: -120 }), null);
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: 120, shiftKey: true }), null);
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: 120, ctrlKey: true }), null);
  assert.equal(doiLanNgang(dai, { deltaX: 0, deltaY: 0 }), null);
});
