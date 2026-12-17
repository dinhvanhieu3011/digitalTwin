// bo-tri.js: bảng toạ độ panel theo màn × khung kiểu rộng (spec §5). Hộp nằm trong khung, dưới thanh trên, không chồng nhau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BO_TRI, hopCua, boTri, hopDaiDuoi, kieuHop, rongHop } from '../src/xem/dashboard/bo-tri.js';
import { KHUNG } from '../src/xem/dashboard/khung.js';

const RONG = ['k2520', 'k1920', 'k1440'];
const MAN = ['tong-quan', 'dat-dai', 'tai-san'];
const THAY_NHAU = new Set(['duoi', 'duoiMatCat']); // panel dưới và trắc dọc không cùng hiện

const chong = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

test('BO_TRI: 3 màn, mỗi màn đủ 3 khung kiểu rộng, cùng bộ khoá', () => {
  assert.deepEqual(Object.keys(BO_TRI), MAN);
  const khoa = {
    'tong-quan': ['kpi', 'trai', 'lop', 'phai', 'duoi', 'duoiMatCat'],
    'dat-dai': ['kpi', 'trai', 'lopNgam', 'phai', 'duoi', 'duoiMatCat'],
    'tai-san': ['kpi', 'trai', 'phai', 'duoi'],
  };
  for (const man of MAN) {
    for (const k of RONG) assert.deepEqual(Object.keys(BO_TRI[man][k]).sort(), [...khoa[man]].sort(), `${man} ${k}`);
  }
});

test('BO_TRI.k2520 khớp đúng toạ độ cũ của 3 màn (kể cả thứ tự khoá)', () => {
  const kpi = { left: 16, top: 64, width: 2052, height: 80 };
  const phai = { right: 16, top: 64, width: 420, height: 1000 };
  const cu = {
    'tong-quan': {
      kpi, phai,
      trai: { left: 16, top: 156, width: 352 },
      lop: { left: 16, bottom: 16, width: 352, maxHeight: 296 },
      duoi: { left: 384, bottom: 16, width: 1676, height: 128 },
      duoiMatCat: { left: 384, bottom: 16, width: 1676, height: 280 },
    },
    'dat-dai': {
      kpi, phai,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      lopNgam: { left: 384, top: 156, width: 300 },
      duoi: { left: 384, bottom: 16, width: 1676, height: 168 },
      duoiMatCat: { left: 384, bottom: 16, width: 1676, height: 280 },
    },
    'tai-san': {
      kpi, phai,
      trai: { left: 16, top: 156, width: 352, bottom: 16 },
      duoi: { left: 384, bottom: 16, width: 1676, height: 178 },
    },
  };
  for (const man of MAN) {
    for (const [ten, st] of Object.entries(cu[man])) {
      // cờ `gian` (hộp giãn theo khung rộng hơn thiết kế) là thêm mới; bỏ cờ thì còn đúng toạ độ cũ
      const { gian, ...con } = BO_TRI[man].k2520[ten];
      assert.equal(!!gian, ['kpi', 'duoi', 'duoiMatCat'].includes(ten), `${man} ${ten}: cờ gian`);
      assert.deepEqual(con, st, `${man} ${ten}`);
      assert.deepEqual(Object.keys(con), Object.keys(st), `${man} ${ten}: thứ tự khoá (style giữ y)`);
    }
  }
});

test('hopCua: left/right, top/bottom, height/maxHeight', () => {
  assert.deepEqual(hopCua({ left: 16, top: 64, width: 100, height: 80 }, 'k1920'), { x0: 16, y0: 64, x1: 116, y1: 144 });
  assert.deepEqual(hopCua({ right: 16, top: 64, width: 380, height: 1000 }, 'k1920'), { x0: 1524, y0: 64, x1: 1904, y1: 1064 });
  assert.deepEqual(hopCua({ left: 16, bottom: 16, width: 300, maxHeight: 296 }, 'k1920'), { x0: 16, y0: 768, x1: 316, y1: 1064 });
  assert.deepEqual(hopCua({ left: 16, top: 152, width: 280, bottom: 16 }, 'k1440'), { x0: 16, y0: 152, x1: 296, y1: 884 });
  // không có chiều cao: cao theo nội dung → hộp dẹt tại top (chỉ dùng cho k2520 giữ y cũ)
  assert.deepEqual(hopCua({ left: 16, top: 156, width: 352 }, 'k2520'), { x0: 16, y0: 156, x1: 368, y1: 156 });
});

test('mọi hộp nằm trong khung, dưới thanh trên (y0 ≥ 56), cách mép ≥ 16', () => {
  for (const man of MAN) {
    for (const k of RONG) {
      const { w, h } = KHUNG[k];
      for (const [ten, st] of Object.entries(BO_TRI[man][k])) {
        const b = hopCua(st, k);
        const ma = `${man} ${k} ${ten} ${JSON.stringify(b)}`;
        assert.ok(b.x0 >= 16 && b.x1 <= w - 16, `${ma}: ngang`);
        assert.ok(b.y0 >= 56 && b.y1 <= h - 16, `${ma}: dọc`);
        assert.ok(b.x1 > b.x0 && b.y1 >= b.y0, `${ma}: cỡ dương`);
      }
    }
  }
});

test('k1920 / k1440: mọi hộp có chiều cao xác định (height, maxHeight hoặc top + bottom)', () => {
  for (const man of MAN) {
    for (const k of ['k1920', 'k1440']) {
      for (const [ten, st] of Object.entries(BO_TRI[man][k])) {
        const b = hopCua(st, k);
        assert.ok(b.y1 > b.y0, `${man} ${k} ${ten}`);
      }
    }
  }
});

test('các hộp không chồng nhau (trừ panel dưới / trắc dọc thay nhau)', () => {
  for (const man of MAN) {
    for (const k of RONG) {
      const ds = Object.entries(BO_TRI[man][k]).map(([ten, st]) => [ten, hopCua(st, k)]);
      for (let i = 0; i < ds.length; i++) {
        for (let j = i + 1; j < ds.length; j++) {
          const [a, ha] = ds[i], [b, hb] = ds[j];
          if (THAY_NHAU.has(a) && THAY_NHAU.has(b)) continue;
          assert.ok(!chong(ha, hb), `${man} ${k}: ${a} ${JSON.stringify(ha)} chồng ${b} ${JSON.stringify(hb)}`);
        }
      }
    }
  }
});

test('cột trái / phải theo spec: k1920 300 / 380, k1440 280 / 340; panel dưới nằm giữa hai cột, thanh chỉ số tới trước cột phải', () => {
  const cot = { k1920: [300, 380], k1440: [280, 340] };
  for (const man of MAN) {
    for (const [k, [trai, phai]] of Object.entries(cot)) {
      const B = BO_TRI[man][k];
      assert.equal(B.trai.width, trai, `${man} ${k} trái`);
      assert.equal(B.phai.width, phai, `${man} ${k} phải`);
      const ht = hopCua(B.trai, k), hp = hopCua(B.phai, k), hd = hopCua(B.duoi, k), hk = hopCua(B.kpi, k);
      assert.equal(hd.x0, ht.x1 + 16, `${man} ${k}: dưới bắt đầu sau cột trái 16 px`);
      assert.equal(hd.x1, hp.x0 - 16, `${man} ${k}: dưới kết thúc trước cột phải 16 px`);
      assert.equal(hk.x1, hp.x0 - 16, `${man} ${k}: thanh chỉ số tới trước cột phải 16 px`);
    }
  }
});

test('boTri: khung có bố trí riêng → bảng của khung đó; khung lạ → k2520', () => {
  assert.equal(boTri('tong-quan', 'k1920'), BO_TRI['tong-quan'].k1920);
  assert.equal(boTri('dat-dai', 'k1180'), BO_TRI['dat-dai'].k1180);
  assert.equal(boTri('dat-dai', 'k820'), BO_TRI['dat-dai'].k820);
  assert.equal(boTri('tai-san', undefined), BO_TRI['tai-san'].k2520);
});

// ---- k1180 (bảng ngang): ngăn kéo trái / phải đè cảnh, dải dưới gập / mở, thanh chỉ số vuốt ngang ----
const BANG = ['nganTrai', 'nganPhai', 'duoi', 'duoiGap', 'kpi'];

test('k1180: 3 màn có kpi, ngăn trái / phải, dải dưới gập + mở; hộp trong khung, dưới thanh trên, cách mép 16', () => {
  const { w, h } = KHUNG.k1180;
  for (const man of MAN) {
    const B = BO_TRI[man].k1180;
    assert.ok(B, `${man} có k1180`);
    assert.deepEqual(Object.keys(B).sort(), [...BANG].sort(), man);
    for (const ten of BANG) {
      const b = hopCua(B[ten], 'k1180');
      const ma = `${man} ${ten} ${JSON.stringify(b)}`;
      assert.ok(b.x0 >= 16 && b.x1 <= w - 16, `${ma}: ngang`);
      assert.ok(b.y0 >= 56 && b.y1 <= h - 16, `${ma}: dọc`);
      assert.ok(b.x1 > b.x0 && b.y1 > b.y0, `${ma}: cỡ dương`);
    }
  }
});

test('k1180: ngăn kéo không chồng thanh chỉ số, không chồng dải dưới đang gập; hai ngăn không chồng nhau; dải mở cao 40 % khung', () => {
  for (const man of MAN) {
    const B = BO_TRI[man].k1180;
    const [kpi, tr, ph, gap, mo] = ['kpi', 'nganTrai', 'nganPhai', 'duoiGap', 'duoi'].map((t) => hopCua(B[t], 'k1180'));
    for (const [ten, n] of [['trái', tr], ['phải', ph]]) {
      assert.ok(!chong(n, kpi), `${man}: ngăn ${ten} chồng thanh chỉ số`);
      assert.ok(!chong(n, gap), `${man}: ngăn ${ten} chồng dải dưới gập`);
    }
    assert.ok(!chong(tr, ph), `${man}: hai ngăn chồng nhau`);
    assert.equal(gap.y1 - gap.y0, 44, `${man}: dải gập cao 44`);
    assert.equal(mo.y1 - mo.y0, Math.round(KHUNG.k1180.h * 0.4), `${man}: dải mở cao 40 %`);
    assert.equal(mo.y1, gap.y1, `${man}: dải mở / gập cùng đáy`);
  }
});

test('k1180: thanh chỉ số thấy tối đa 4 ô (ô rộng cố định, phần còn lại vuốt ngang)', () => {
  const px = (v) => Number.parseFloat(v);
  for (const man of MAN) {
    const k = BO_TRI[man].k1180.kpi;
    const o = px(k['--kpi-o']), dau = px(k['--kpi-dau']), chua = px(k['--kpi-chua']);
    assert.ok(o > 0 && dau > 0 && chua > 0, `${man}: đủ biến cỡ`);
    const thay = (k.width - dau - chua) / o;
    assert.ok(thay <= 4 && thay > 3, `${man}: ${thay.toFixed(2)} ô thấy`);
  }
});

test('hopDaiDuoi (k1180): gập → duoiGap; mở → duoi, hẹp lại tránh ngăn kéo đang mở', () => {
  const B = BO_TRI['dat-dai'].k1180;
  assert.equal(hopDaiDuoi(B, { mo: false, trai: true, phai: true }), B.duoiGap);
  assert.deepEqual(hopDaiDuoi(B, { mo: true }), B.duoi);
  for (const [trai, phai] of [[true, false], [false, true], [true, true]]) {
    const d = hopCua(hopDaiDuoi(B, { mo: true, trai, phai }), 'k1180');
    if (trai) assert.ok(!chong(d, hopCua(B.nganTrai, 'k1180')), 'tránh ngăn trái');
    if (phai) assert.ok(!chong(d, hopCua(B.nganPhai, 'k1180')), 'tránh ngăn phải');
    assert.ok(d.x0 >= 16 && d.x1 <= 1164 && d.x1 - d.x0 >= 400, JSON.stringify(d));
  }
});

// ---- k820 (bảng dọc): cảnh 3D phần trên, tấm thẻ có tab ~45 % dưới; thu gọn còn thanh tab ----
test('k820: 3 màn có tấm thẻ mở / thu gọn; hộp trong khung, dưới thanh trên, cách mép 16', () => {
  const { w, h } = KHUNG.k820;
  for (const man of MAN) {
    const B = BO_TRI[man].k820;
    assert.ok(B, `${man} có k820`);
    assert.deepEqual(Object.keys(B).sort(), ['the', 'theGap'], man);
    for (const ten of ['the', 'theGap']) {
      const b = hopCua(B[ten], 'k820');
      const ma = `${man} ${ten} ${JSON.stringify(b)}`;
      assert.ok(b.x0 >= 16 && b.x1 <= w - 16, `${ma}: ngang`);
      assert.ok(b.y0 >= 56 && b.y1 <= h - 16, `${ma}: dọc`);
      assert.ok(b.x1 > b.x0 && b.y1 > b.y0, `${ma}: cỡ dương`);
    }
  }
});

test('k820: tấm thẻ mở cao ~45 % khung, thu gọn ~56 (thanh tab), cùng đáy; cảnh phía trên ≥ 50 % khung', () => {
  for (const man of MAN) {
    const B = BO_TRI[man].k820;
    const mo = hopCua(B.the, 'k820'), gap = hopCua(B.theGap, 'k820');
    assert.ok(Math.abs((mo.y1 - mo.y0) - KHUNG.k820.h * 0.45) <= 12, `${man}: cao ${mo.y1 - mo.y0}`);
    assert.equal(gap.y1 - gap.y0, 56, `${man}: thu gọn cao 56`);
    assert.equal(gap.y1, mo.y1, `${man}: cùng đáy`);
    assert.deepEqual([gap.x0, gap.x1], [mo.x0, mo.x1], `${man}: cùng bề ngang`);
    assert.ok(mo.y0 - 56 >= KHUNG.k820.h * 0.5 - 56, `${man}: cảnh trên tấm thẻ`);
  }
});

test('cheDuoiCanh: phần dưới cảnh bị Dashboard che cố định (px cửa sổ) — k820 đỉnh tấm thẻ mở, k1180 đỉnh dải dưới gập, kiểu rộng 0', async () => {
  const { cheDuoiCanh } = await import('../src/xem/dashboard/bo-tri.js');
  assert.equal(cheDuoiCanh('k2520', 2520, 1080), 0);
  assert.equal(cheDuoiCanh('k1440', 1512, 860), 0);
  // k1180 ở 1180×820 (s = 1): dải gập y 760–804 → che 820 − 760 = 60
  assert.equal(cheDuoiCanh('k1180', 1180, 820), 60);
  // k1180 ở 1024×768: s = min(1024/1180, 768/820) = 0,8678; khung cao 711,6, đỉnh 28,2; dải gập đỉnh 28,2 + 760 s = 687,7 → che ≈ 80
  assert.ok(Math.abs(cheDuoiCanh('k1180', 1024, 768) - (768 - (768 / 2 - 410 * (1024 / 1180)) - 760 * (1024 / 1180))) < 0.5);
  // k820 ở 820×1180: tấm thẻ mở đỉnh y 634 → che 546
  assert.equal(cheDuoiCanh('k820', 820, 1180), 546);
});

test('hopCua với dW (khung giãn ngang): neo trái giữ nguyên, neo phải bám mép phải mới, hộp gian rộng thêm dW', () => {
  assert.deepEqual(hopCua({ left: 16, top: 64, width: 100, height: 80 }, 'k1920', 300), { x0: 16, y0: 64, x1: 116, y1: 144 });
  assert.deepEqual(hopCua({ right: 16, top: 64, width: 380, height: 1000 }, 'k1920', 300), { x0: 1824, y0: 64, x1: 2204, y1: 1064 });
  assert.deepEqual(hopCua({ gian: true, left: 16, top: 64, width: 1492, height: 80 }, 'k1920', 300), { x0: 16, y0: 64, x1: 1808, y1: 144 });
  assert.equal(rongHop({ gian: true, width: 10 }, 5), 15);
  assert.equal(rongHop({ width: 10 }, 5), 10);
  assert.deepEqual(hopCua(BO_TRI['dat-dai'].k1920.trai, 'k1920', 0), hopCua(BO_TRI['dat-dai'].k1920.trai, 'k1920'));
});

test('mọi khung ngang, mọi dW: thanh chỉ số và dải dưới vẫn cách cột phải 16 px (khung giãn thì cột phải bám mép, hộp gian giãn theo)', () => {
  for (const man of MAN) {
    for (const k of ['k2520', 'k1920', 'k1440']) {
      for (const dW of [0, 137, 513]) {
        const B = BO_TRI[man][k];
        const hp = hopCua(B.phai, k, dW), hk = hopCua(B.kpi, k, dW), hd = hopCua(B.duoi, k, dW);
        assert.equal(hp.x1, KHUNG[k].w + dW - 16, `${man} ${k} dW=${dW}: cột phải sát mép phải`);
        assert.equal(hk.x1, hp.x0 - 16, `${man} ${k} dW=${dW}: thanh chỉ số`);
        assert.equal(hd.x1 - hd.x0, B.duoi.width + dW, `${man} ${k} dW=${dW}: dải dưới giãn`);
      }
    }
  }
});

test('k1180 với dW: ngăn phải sát mép phải, thanh chỉ số / dải dưới tới sát lề phải 16; dải mở hẹp lại vẫn tránh ngăn kéo', () => {
  for (const man of MAN) {
    const B = BO_TRI[man].k1180;
    for (const dW of [0, 513]) {
      const W = KHUNG.k1180.w + dW;
      assert.equal(hopCua(B.nganPhai, 'k1180', dW).x1, W - 16);
      assert.equal(hopCua(B.kpi, 'k1180', dW).x1, W - 16);
      assert.equal(hopCua(B.duoiGap, 'k1180', dW).x1, W - 16);
      for (const [trai, phai] of [[true, false], [false, true], [true, true]]) {
        const d = hopCua(hopDaiDuoi(B, { mo: true, trai, phai }), 'k1180', dW);
        if (trai) assert.ok(!chong(d, hopCua(B.nganTrai, 'k1180', dW)), `${man} dW=${dW} tránh ngăn trái`);
        if (phai) assert.ok(!chong(d, hopCua(B.nganPhai, 'k1180', dW)), `${man} dW=${dW} tránh ngăn phải`);
        assert.equal(d.x1, phai ? hopCua(B.nganPhai, 'k1180', dW).x0 - 16 : W - 16, `${man} dW=${dW}: mép phải dải mở`);
      }
    }
  }
});

test('kieuHop: hộp gian → width calc(... + var(--db-dw)) và bỏ cờ; hộp thường / rỗng giữ nguyên', () => {
  const kpi = BO_TRI['tong-quan'].k1180.kpi;
  const st = kieuHop(kpi);
  assert.equal(st.width, 'calc(1148px + var(--db-dw, 0px))');
  assert.ok(!('gian' in st));
  assert.equal(st.left, 16); assert.equal(st['--kpi-o'], '170px');
  const phai = BO_TRI['tong-quan'].k1920.phai;
  assert.equal(kieuHop(phai), phai);
  assert.equal(kieuHop(undefined), undefined);
  assert.equal(BO_TRI['tong-quan'].k1180.kpi.width, 1148); // bảng bố trí vẫn là số thiết kế
});
