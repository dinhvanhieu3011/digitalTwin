// Đóng gói trang thành <out>/index.html + <out>/assets/* (JS dạng ESM có chia chunk, CSS, font) — tên file có băm.
//   node build.mjs [--dev] [--out <dir>]
import * as esbuild from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENTRY = 'src/xem/main.js';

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
export async function build({ dev = false, out = 'dist', dataRoot = process.env.TWIN_DATA ?? path.join(HERE, 'data') } = {}) {
  const outDir = path.resolve(HERE, out);
  const assets = path.join(outDir, 'assets');
  await fs.rm(assets, { recursive: true, force: true });
  await fs.mkdir(assets, { recursive: true });
  // Dữ liệu là tuỳ chọn. Khi phiên bản thay đổi, trình xem tự quay về tileset gốc cho tới lần build sau.
  const { chuanBiCanh } = await import('./server/tiles/toan-canh.mjs');
  const canh = await chuanBiCanh(dataRoot, assets);
  const res = await esbuild.build({
    entryPoints: [path.join(HERE, ENTRY)], absWorkingDir: HERE,
    bundle: true, format: 'esm', splitting: true, outdir: assets, publicPath: '/assets/',
    entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', assetNames: '[name]-[hash]',
    metafile: true, minify: !dev, sourcemap: dev, target: ['es2022'], legalComments: 'none', logLevel: 'warning',
    jsx: 'automatic', charset: 'utf8',
    loader: { '.png': 'file', '.svg': 'file', '.jpg': 'file', '.woff2': 'file', '.pmrem': 'binary' },
    define: {
      'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
      __CANH_NHANH__: JSON.stringify(canh),
    },
  });
  const entryAbs = path.join(HERE, ENTRY);
  let js = null, css = null;
  const preload = [];
  for (const [f, o] of Object.entries(res.metafile.outputs)) {
    if (!o.entryPoint || path.resolve(HERE, o.entryPoint) !== entryAbs) continue;
    js = path.basename(f);
    for (const imp of o.imports) if (imp.kind === 'import-statement' && !imp.external) {
      preload.push(`<link rel="modulepreload" href="/assets/${path.basename(imp.path)}">`);
    }
    css = o.cssBundle ? path.basename(o.cssBundle) : null;
  }
  if (!js) throw new Error('build: không thấy file điểm vào trong kết quả esbuild');
  const tpl = await fs.readFile(path.join(HERE, 'index.html'), 'utf8');
  if (!tpl.includes('<!--ASSETS-->')) throw new Error('index.html thiếu chỗ giữ <!--ASSETS-->');
  const tags = [css && `<link rel="stylesheet" href="/assets/${css}">`, ...preload, `<script type="module" src="/assets/${js}"></script>`].filter(Boolean).join('\n');
  if (!dev) await nenTaiNguyen(assets);
  await fs.writeFile(path.join(outDir, 'index.html'), tpl.replace('<!--ASSETS-->', () => tags));
  const files = ['index.html', ...(await fs.readdir(assets)).map(f => `assets/${f}`)];
  return { files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const i = a.indexOf('--out');
  const t0 = Date.now();
  const { files } = await build({ dev: a.includes('--dev'), out: i >= 0 && a[i + 1] ? a[i + 1] : 'dist' });
  console.log(`Đã build ${files.length} file trong ${Date.now() - t0} ms`);
}
