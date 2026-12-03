import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const targetDir =
  process.env.AGY_PLUGIN_TARGET ||
  path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-dev-crew');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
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

// Overwrite in place so Windows doesn't hit EPERM when the running MCP server holds cwd,
// and so any previously enabled skills/ext-* directories are preserved.
fs.mkdirSync(path.join(targetDir, 'dist'), { recursive: true });

// Prune retired agent files from installed agents/ so exactly the active core agents are discovered.
const installedAgentsDir = path.join(targetDir, 'agents');
const sourceAgentsDir = path.join(repoRoot, 'plugin-assets', 'agents');
if (fs.existsSync(installedAgentsDir)) {
  const validAgentFiles = new Set(fs.readdirSync(sourceAgentsDir));
  for (const existing of fs.readdirSync(installedAgentsDir)) {
    if (!validAgentFiles.has(existing)) {
      fs.rmSync(path.join(installedAgentsDir, existing), { force: true });
    }
  }
}

copyDir(path.join(repoRoot, 'plugin-assets'), targetDir);
fs.copyFileSync(serverBundle, path.join(targetDir, 'dist', 'server.mjs'));
fs.copyFileSync(hookBundle, path.join(targetDir, 'dist', 'hook-runner.mjs'));
fs.copyFileSync(uiBundle, path.join(targetDir, 'dist', 'dashboard.html'));

console.log(`Installed ai-dev-crew plugin to: ${targetDir}`);
