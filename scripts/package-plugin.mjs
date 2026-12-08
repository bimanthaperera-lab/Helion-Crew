import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const assetsRoot = path.join(repoRoot, 'plugin-assets');

function syncDirClean(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      syncDirClean(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const serverBundle = path.join(repoRoot, 'packages', 'mcp-server', 'dist', 'server.mjs');
const hookBundle = path.join(repoRoot, 'packages', 'mcp-server', 'dist', 'hook-runner.mjs');
const uiBundle = path.join(repoRoot, 'packages', 'dashboard-ui', 'dist', 'dashboard.html');

for (const required of [serverBundle, hookBundle, uiBundle]) {
  if (!fs.existsSync(required)) {
    console.error(`Missing build artifact: ${required}. Run "npm run build" first.`);
    process.exit(1);
  }
}

// 1. Sync top-level plugin manifest & config files to repo root
for (const file of ['plugin.json', 'mcp_config.json', 'hooks.json']) {
  const srcFile = path.join(assetsRoot, file);
  if (!fs.existsSync(srcFile)) {
    console.error(`Missing plugin asset file: ${srcFile}`);
    process.exit(1);
  }
  fs.copyFileSync(srcFile, path.join(repoRoot, file));
}

// 1b. Sync or verify LICENSE at repo root for Marketplace packaging
const assetsLicense = path.join(assetsRoot, 'LICENSE');
const rootLicense = path.join(repoRoot, 'LICENSE');
if (fs.existsSync(assetsLicense)) {
  fs.copyFileSync(assetsLicense, rootLicense);
} else if (!fs.existsSync(rootLicense)) {
  console.error(`Missing required LICENSE file at repository root: ${rootLicense}`);
  process.exit(1);
}

// 2. Sync customization directories to repo root (keeping root README.md untouched)
for (const dir of ['assets', 'agents', 'skills', 'rules']) {
  syncDirClean(path.join(assetsRoot, dir), path.join(repoRoot, dir));
}

// 3. Stage pre-built runtime bundles into root dist/ for zero-build Marketplace / GitHub installs
const rootDist = path.join(repoRoot, 'dist');
fs.rmSync(rootDist, { recursive: true, force: true });
fs.mkdirSync(rootDist, { recursive: true });
fs.copyFileSync(serverBundle, path.join(rootDist, 'server.mjs'));
fs.copyFileSync(hookBundle, path.join(rootDist, 'hook-runner.mjs'));
// Normalize CRLF and Vite's Windows \r\r\n script-strip artifact to deterministic LF across OSes
const normalizedUiHtml = fs.readFileSync(uiBundle, 'utf8').replace(/\r+\n/g, '\n');
fs.writeFileSync(path.join(rootDist, 'dashboard.html'), normalizedUiHtml, 'utf8');

console.log('Packaged self-contained Marketplace plugin bundle at repository root.');
