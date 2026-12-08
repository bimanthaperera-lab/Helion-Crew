import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const targetDir =
  process.env.AGY_PLUGIN_TARGET ||
  path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-dev-crew');

const BUILTIN_CORE_AGENTS = new Set([
  'crew-atlas.md',
  'crew-sherlock.md',
  'crew-architect.md',
  'crew-pixel.md',
  'crew-data.md',
  'crew-api.md',
  'crew-frontend.md',
  'crew-tester.md',
  'crew-security.md',
  'crew-devops.md',
]);

// Retired built-in agent filenames from prior releases (mapped via LEGACY_AGENT_ALIAS_MAP).
// Pruned on reinstall unless explicitly registered as a custom user agent.
const RETIRED_BUILTIN_AGENTS = new Set([
  'crew-nova.md',
  'crew-orion.md',
  'crew-sentinel.md',
  'crew-diagram.md',
  'crew-artist.md',
  'crew-prototype.md',
  'crew-mobile.md',
  'crew-integrator.md',
  'crew-debugger.md',
  'crew-reviewer.md',
  'crew-code-reviewer.md',
  'crew-auditor.md',
  'crew-performance.md',
  'crew-researcher.md',
  'crew-writer.md',
  'crew-memory.md',
]);

function isValidEnvPath(value) {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !(trimmed.startsWith('${') && trimmed.endsWith('}'));
}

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

function pruneStaleEntries(srcDir, destDir) {
  if (!fs.existsSync(destDir) || !fs.existsSync(srcDir)) return;
  const validNames = new Set(fs.readdirSync(srcDir));
  for (const entry of fs.readdirSync(destDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (!validNames.has(entry.name)) {
      fs.rmSync(destPath, { recursive: true, force: true });
    } else if (entry.isDirectory() && fs.statSync(srcPath).isDirectory()) {
      pruneStaleEntries(srcPath, destPath);
    }
  }
}

function loadCustomAgentFiles() {
  const customAgentFiles = new Set();
  const canonicalDataDir = isValidEnvPath(process.env.PLUGIN_DATA)
    ? process.env.PLUGIN_DATA.trim()
    : path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew');

  const candidateDataDirs = new Set([
    canonicalDataDir,
    path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew'),
    path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'helion-crew'),
    path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-dev-crew', 'data'),
  ]);

  for (const dir of candidateDataDirs) {
    const regPath = path.join(dir, 'agents-registry.json');
    if (!fs.existsSync(regPath)) continue;
    try {
      const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      for (const a of reg.agents || []) {
        if (a.isCustom && a.id) customAgentFiles.add(`${a.id}.md`);
      }
    } catch {
      // Ignore malformed registry files so install never aborts
    }
  }
  return customAgentFiles;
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
// and so any previously enabled skills/ext-* directories and custom agents are preserved.
const targetDistDir = path.join(targetDir, 'dist');
fs.mkdirSync(targetDistDir, { recursive: true });

// 1. Prune retired built-in agents & non-.md stale artifacts while preserving ALL custom user agents
//    (both registry-listed custom agents and non-builtin agents/*.md).
const assetsDir = path.join(repoRoot, 'plugin-assets');
const installedAgentsDir = path.join(targetDir, 'agents');
const sourceAgentsDir = path.join(assetsDir, 'agents');
const customAgentFiles = loadCustomAgentFiles();

if (fs.existsSync(installedAgentsDir)) {
  const validAgentFiles = new Set([
    ...BUILTIN_CORE_AGENTS,
    ...fs.readdirSync(sourceAgentsDir),
  ]);
  for (const entry of fs.readdirSync(installedAgentsDir, { withFileTypes: true })) {
    const existing = entry.name;
    const fullPath = path.join(installedAgentsDir, existing);
    if (customAgentFiles.has(existing)) continue;
    if (validAgentFiles.has(existing)) continue;
    if (RETIRED_BUILTIN_AGENTS.has(existing) || !entry.isFile() || !existing.endsWith('.md')) {
      fs.rmSync(fullPath, { recursive: true, force: true });
    }
    // Any other non-builtin agents/*.md is preserved as a user-authored custom agent.
  }
}

// 2. Prune stale built-in files inside assets/, rules/, and built-in skills/* (preserving skills/ext-* & custom skills)
for (const dir of ['assets', 'rules']) {
  pruneStaleEntries(path.join(assetsDir, dir), path.join(targetDir, dir));
}
const sourceSkillsDir = path.join(assetsDir, 'skills');
const installedSkillsDir = path.join(targetDir, 'skills');
if (fs.existsSync(sourceSkillsDir) && fs.existsSync(installedSkillsDir)) {
  for (const entry of fs.readdirSync(sourceSkillsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      pruneStaleEntries(
        path.join(sourceSkillsDir, entry.name),
        path.join(installedSkillsDir, entry.name),
      );
    }
  }
}

// 3. Prune obsolete dist/ artifacts without deleting targetDir/dist itself
const validDistFiles = new Set(['server.mjs', 'hook-runner.mjs', 'dashboard.html']);
for (const existing of fs.readdirSync(targetDistDir)) {
  if (!validDistFiles.has(existing)) {
    fs.rmSync(path.join(targetDistDir, existing), { recursive: true, force: true });
  }
}

// 4. Copy updated plugin assets, LICENSE, and runtime bundles
copyDir(assetsDir, targetDir);
const licensePath = path.join(repoRoot, 'LICENSE');
if (fs.existsSync(licensePath)) {
  fs.copyFileSync(licensePath, path.join(targetDir, 'LICENSE'));
}
fs.copyFileSync(serverBundle, path.join(targetDistDir, 'server.mjs'));
fs.copyFileSync(hookBundle, path.join(targetDistDir, 'hook-runner.mjs'));
fs.copyFileSync(uiBundle, path.join(targetDistDir, 'dashboard.html'));

console.log(`Installed ai-dev-crew plugin to: ${targetDir}`);
