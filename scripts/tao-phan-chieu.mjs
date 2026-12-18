// Tạo trước bản đồ phản chiếu cố định của Stage. Chỉ cần chạy lại khi đổi
// RoomEnvironment hoặc phiên bản Three.js. Build bình thường không cần GPU.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { gzipSync } from 'node:zlib';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
  stdin: { resolveDir: root, contents: `
    import * as THREE from 'three';
    import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const room = new RoomEnvironment();
    const pm = new THREE.PMREMGenerator(r);
    const rt = pm.fromScene(room, .04, .1, 100, { size: 64 });
    const { width, height } = rt;
    const px = new Uint16Array(width * height * 4);
    r.readRenderTargetPixels(rt, 0, 0, width, height, px);
    window.result = { width, height, rev: THREE.REVISION, px };
    rt.dispose(); room.dispose(); pm.dispose(); r.dispose();
  ` },
  bundle: true, write: false,
});
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const { rev, delta } = await page.evaluate(() => {
    const { width, height, rev, px } = window.result;
    if (width !== 336 || height !== 256) throw Error('Bố cục CubeUV đã đổi');
    const delta = [];
    let prev = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] !== px[i+1] || px[i] !== px[i+2] || px[i] >= 0x7c00) throw Error('Cần bản đồ màu HDR');
      // Môi trường trung tính. Giữ số mũ và 4 bit phần lẻ của FP16 rồi mã hoá sai phân.
      const q = (px[i] + 32) >> 6;
      delta.push(q - prev);
      prev = q;
    }
    if (!delta.some(Boolean)) throw Error('Không đọc được dữ liệu phản chiếu');
    return { rev, delta };
  });
  const bytes = gzipSync(new Uint8Array(new Int16Array([Number(rev), ...delta]).buffer), { level: 9 });
  await writeFile(new URL('../src/xem/phong.pmrem', import.meta.url), bytes);
  console.log('Three.js r' + rev, bytes.length, 'bytes');
} finally { await browser.close(); }
