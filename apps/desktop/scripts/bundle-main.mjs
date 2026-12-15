import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const entryPoint = path.resolve(__dirname, '../src/main.ts');
const outDir = path.resolve(__dirname, '../dist');
const outfile = path.join(outDir, 'main.js');

fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [entryPoint],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['electron', 'node:*'],
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  minify: false,
  logLevel: 'info',
});

fs.copyFileSync(
  path.resolve(__dirname, '../src/preload.cjs'),
  path.join(outDir, 'preload.cjs'),
);
console.log('[TokenMeter] 桌面端主进程打包完成: dist/main.js, dist/preload.cjs');
