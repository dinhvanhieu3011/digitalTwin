// Đóng gói trang thành <out>/index.html, <out>/vi-du/lop.html + <out>/assets/* (JS dạng ESM có chia chunk, CSS, font) — tên file có băm.
// Không đọc dữ liệu: trang lấy mọi thứ từ thư mục phiên bản tile qua src/lop/. Trang quản lý đóng gói riêng, máy chủ công khai không gửi nó ra.
//   node build.mjs [--dev] [--out <dir>]              trang công khai → dist/
//   node build.mjs --quan-tri [--dev] [--out <dir>]   trang quản lý   → dist-quan-tri/
import * as esbuild from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/**
 * Bộ trang → { thư mục ra, tai: địa chỉ thư mục assets, trang: { đường dẫn trong <out>: [khuôn HTML ở gốc dự án, điểm vào JS] } }. Trang quản lý dùng địa chỉ tương đối để chạy
 * được cả ở gốc máy chủ lẫn dưới một đường dẫn con (bansaoso.c2tech.vn/quan-tri/).
 */
const BO_TRANG = {
  'cong-khai': { ra: 'dist', tai: '/assets/', trang: { 'index.html': ['index.html', 'src/xem/main.js'], 'vi-du/lop.html': ['vi-du/lop.html', 'src/vi-du/lop.js'] } },
  'quan-tri': { ra: 'dist-quan-tri', tai: 'assets/', trang: { 'index.html': ['quan-tri.html', 'src/quan-tri/main.jsx'] } },
};

// Tệp có mã băm giữ nguyên giữa các lượt xem. Nén một lần lúc build
// để không chiếm CPU máy chủ khi nhiều người cùng mở cảnh.
const nenBr = promisify(brotliCompress);
async function nenTaiNguyen(dir) {
  const names = (await fs.readdir(dir)).filter(f => /\.(js|css|tiles|glb|json)$/.test(f));
  async function run() {
    while (names.length) {
      const file = path.join(dir, names.pop());
      const src = await fs.readFile(file);
      if (src.length < 16384) continue;
      const data = await nenBr(src, { params: { [constants.BROTLI_PARAM_QUALITY]: 7 } });
      if (data.length < .96*src.length) await fs.writeFile(file+'.br', data);
    }
  }
  await Promise.all([run(), run()]);
}

/** @returns {Promise<{ files: string[] }>} đường dẫn tương đối (dấu `/`) của mọi file đã ghi trong `out`. */
export async function build({ dev = false, trang: bo = 'cong-khai', out = BO_TRANG[bo].ra } = {}) {
  const outDir = path.resolve(HERE, out), { trang: TRANG, tai } = BO_TRANG[bo];
  const assets = path.join(outDir, 'assets');
  await fs.rm(assets, { recursive: true, force: true });
  await fs.mkdir(assets, { recursive: true });
  const res = await esbuild.build({
    entryPoints: Object.values(TRANG).map(([, f]) => path.join(HERE, f)), absWorkingDir: HERE,
    bundle: true, format: 'esm', splitting: true, outdir: assets, ...(tai.startsWith('/') ? { publicPath: tai } : {}),
    entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', assetNames: '[name]-[hash]',
    metafile: true, minify: !dev, sourcemap: dev, target: ['es2022'], legalComments: 'none', logLevel: 'warning',
    jsx: 'automatic', charset: 'utf8',
    loader: { '.png': 'file', '.svg': 'file', '.jpg': 'file', '.woff2': 'file', '.pmrem': 'binary' },
    define: {
      'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
    },
  });
  const trang = [];
  for (const [ra, [khuon, vao]] of Object.entries(TRANG)) {
    const [f, o] = Object.entries(res.metafile.outputs).find(([, x]) => x.entryPoint && path.resolve(HERE, x.entryPoint) === path.join(HERE, vao)) ?? [];
    if (!f) throw new Error(`build: không thấy file điểm vào của ${khuon} trong kết quả esbuild`);
    const preload = o.imports.filter(i => i.kind === 'import-statement' && !i.external).map(i => `<link rel="modulepreload" href="${tai}${path.basename(i.path)}">`);
    const tpl = await fs.readFile(path.join(HERE, khuon), 'utf8');
    if (!tpl.includes('<!--ASSETS-->')) throw new Error(`${khuon} thiếu chỗ giữ <!--ASSETS-->`);
    const tags = [o.cssBundle && `<link rel="stylesheet" href="${tai}${path.basename(o.cssBundle)}">`, ...preload, `<script type="module" src="${tai}${path.basename(f)}"></script>`].filter(Boolean).join('\n');
    trang.push([ra, tpl.replace('<!--ASSETS-->', () => tags)]);
  }
  if (!dev) await nenTaiNguyen(assets);
  for (const [f, html] of trang) { await fs.mkdir(path.dirname(path.join(outDir, f)), { recursive: true }); await fs.writeFile(path.join(outDir, f), html); }
  const files = [...trang.map(([f]) => f), ...(await fs.readdir(assets)).map(f => `assets/${f}`)];
  return { files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const i = a.indexOf('--out');
  const t0 = Date.now();
  const { files } = await build({ dev: a.includes('--dev'), trang: a.includes('--quan-tri') ? 'quan-tri' : 'cong-khai', ...(i >= 0 && a[i + 1] ? { out: a[i + 1] } : {}) });
  console.log(`Đã build ${files.length} file trong ${Date.now() - t0} ms`);
}
