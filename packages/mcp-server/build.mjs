import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: false,
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
};

await esbuild.build({
  ...common,
  entryPoints: [path.join(__dirname, 'src', 'index.ts')],
  outfile: path.join(__dirname, 'dist', 'server.mjs'),
});

await esbuild.build({
  ...common,
  entryPoints: [path.join(__dirname, 'src', 'hooks', 'hook-runner.ts')],
  outfile: path.join(__dirname, 'dist', 'hook-runner.mjs'),
});

console.log('Built dist/server.mjs and dist/hook-runner.mjs');
