import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const assetsDir = path.join(repoRoot, 'plugin-assets');

const errors = [];
const VALID_NATIVE_TOOLS = new Set([
  'read_file',
  'edit_file',
  'write_file',
  'run_command',
  'manage_task',
  'search_web',
]);
const ALLOWED_PLUGIN_JSON_KEYS = new Set([
  'name',
  'displayName',
  'version',
  'description',
  'logo',
  'suggestedPrompts',
  'author',
  'homepage',
  'repository',
  'disabled',
]);

// 1. Validate plugin.json
const pluginJsonPath = path.join(assetsDir, 'plugin.json');
try {
  const manifest = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'));
  for (const key of Object.keys(manifest)) {
    if (!ALLOWED_PLUGIN_JSON_KEYS.has(key)) {
      errors.push(`plugin.json has unknown top-level field: ${key}`);
    }
  }
  if (!manifest.name || !manifest.description) {
    errors.push('plugin.json must define name and description');
  }
  if (manifest.logo && !fs.existsSync(path.join(assetsDir, manifest.logo))) {
    errors.push(`plugin.json logo path does not exist: ${manifest.logo}`);
  }
} catch (err) {
  errors.push(`Invalid plugin.json: ${err.message}`);
}

// 2. Validate mcp_config.json & hooks.json
function validateHooksJson(fullPath, label) {
  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    const parsed = JSON.parse(raw);
    const commands = [];
    const collectCommands = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) collectCommands(item);
        return;
      }
      if (typeof node.command === 'string') commands.push(node.command);
      for (const val of Object.values(node)) collectCommands(val);
    };
    collectCommands(parsed);
    if (commands.length === 0) {
      errors.push(`${label} defines no hook commands`);
    }
    for (const cmd of commands) {
      if (cmd.includes('${PLUGIN_ROOT}') || cmd.includes('${PLUGIN_DATA}')) {
        errors.push(
          `${label} hook command must NOT use \${PLUGIN_ROOT}/\${PLUGIN_DATA} placeholders (Antigravity does not substitute them in hooks.json; hooks run with cwd=PLUGIN_ROOT and receive env vars), got: ${cmd}`,
        );
      }
      if (cmd.includes('hook-runner.mjs') && !/\bnode\s+dist\/hook-runner\.mjs\b/.test(cmd)) {
        errors.push(`${label} hook command must invoke relative "node dist/hook-runner.mjs", got: ${cmd}`);
      }
    }
  } catch (err) {
    errors.push(`Invalid ${label}: ${err.message}`);
  }
}

for (const file of ['mcp_config.json', 'hooks.json']) {
  const full = path.join(assetsDir, file);
  if (fs.existsSync(full)) {
    if (file === 'hooks.json') {
      validateHooksJson(full, 'plugin-assets/hooks.json');
    } else {
      try {
        JSON.parse(fs.readFileSync(full, 'utf8'));
      } catch (err) {
        errors.push(`Invalid ${file}: ${err.message}`);
      }
    }
  } else {
    errors.push(`Missing ${file}`);
  }
}

// 3. Validate rules/AGENTS.md size limit (24 KB max)
const rulesPath = path.join(assetsDir, 'rules', 'AGENTS.md');
if (fs.existsSync(rulesPath)) {
  const bytes = fs.statSync(rulesPath).size;
  if (bytes > 24000) {
    errors.push(`rules/AGENTS.md exceeds 24,000 bytes (${bytes} bytes)`);
  }
} else {
  errors.push('Missing rules/AGENTS.md');
}

// 4. Validate all 10 core agents (reusable for both plugin-assets/ and root bundle)
const EXPECTED_CORE_AGENTS = new Set([
  'crew-atlas',
  'crew-sherlock',
  'crew-architect',
  'crew-pixel',
  'crew-data',
  'crew-api',
  'crew-frontend',
  'crew-tester',
  'crew-security',
  'crew-devops',
]);

function validateAgentsDir(agentsDir, label) {
  if (!fs.existsSync(agentsDir)) {
    errors.push(`Missing ${label} directory`);
    return;
  }
  const files = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'));
  if (files.length !== 10) {
    errors.push(`${label}: expected exactly 10 core agent files, found ${files.length}`);
  }
  const seenNames = new Set();
  for (const file of files) {
    const text = fs.readFileSync(path.join(agentsDir, file), 'utf8');
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) {
      errors.push(`${label}/${file} missing YAML frontmatter`);
      continue;
    }
    const fm = match[1];
    const nameMatch = fm.match(/^name:\s*([a-z0-9-]+)\s*$/m);
    if (!nameMatch) {
      errors.push(`${label}/${file} missing valid name`);
    } else {
      const name = nameMatch[1];
      if (file !== `${name}.md`) {
        errors.push(`${label}/${file} filename does not match frontmatter name (${name}.md)`);
      }
      if (seenNames.has(name)) errors.push(`${label}: duplicate agent name: ${name}`);
      if (!EXPECTED_CORE_AGENTS.has(name)) errors.push(`${label}: unexpected non-core agent: ${name}`);
      seenNames.add(name);
    }
    if (!/^description:/m.test(fm)) errors.push(`${label}/${file} missing description`);
    if (!/^subagent:\s*true\s*$/m.test(fm)) errors.push(`${label}/${file} missing subagent: true`);
    if (!/^mainAgent:\s*false\s*$/m.test(fm)) errors.push(`${label}/${file} missing mainAgent: false`);
    const toolsMatch = fm.match(/^tools:\s*\[([^\]]+)\]\s*$/m);
    if (!toolsMatch) {
      errors.push(`${label}/${file} missing explicit tools list`);
    } else {
      const tools = toolsMatch[1].split(',').map((t) => t.trim()).filter(Boolean);
      for (const tool of tools) {
        if (!VALID_NATIVE_TOOLS.has(tool)) {
          errors.push(`${label}/${file} uses invalid native tool: ${tool}`);
        }
      }
    }
  }
}

// 5. Validate all 6 built-in skills (reusable for both plugin-assets/ and root bundle)
const REQUIRED_SKILLS = [
  'atlas-orchestrator',
  'mobile-development',
  'third-party-integrations',
  'interactive-prototyping',
  'performance-auditing',
  'technical-documentation',
];

function validateSkillsDir(skillsDir, label) {
  if (!fs.existsSync(skillsDir)) {
    errors.push(`Missing ${label} directory`);
    return;
  }
  const requiredSet = new Set(REQUIRED_SKILLS);
  const dirs = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const skillName of REQUIRED_SKILLS) {
    const sp = path.join(skillsDir, skillName, 'SKILL.md');
    if (!fs.existsSync(sp)) {
      errors.push(`Missing built-in skill in ${label}: ${skillName}/SKILL.md`);
      continue;
    }
    const text = fs.readFileSync(sp, 'utf8');
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) {
      errors.push(`${label}/${skillName}/SKILL.md missing YAML frontmatter`);
      continue;
    }
    const fm = match[1];
    const nameMatch = fm.match(/^name:\s*([a-z0-9-]+)\s*$/m);
    if (!nameMatch) {
      errors.push(`${label}/${skillName}/SKILL.md missing valid name`);
    } else if (nameMatch[1] !== skillName) {
      errors.push(`${label}/${skillName}/SKILL.md name (${nameMatch[1]}) does not match directory (${skillName})`);
    }
    if (!/^description:/m.test(fm)) {
      errors.push(`${label}/${skillName}/SKILL.md missing description`);
    }
  }
  for (const dir of dirs) {
    if (!requiredSet.has(dir.name)) {
      const sp = path.join(skillsDir, dir.name, 'SKILL.md');
      if (!fs.existsSync(sp)) {
        errors.push(`${label}/${dir.name} missing SKILL.md`);
      }
    }
  }
}

const TEXT_EXTENSIONS = new Set(['.md', '.json', '.py', '.svg', '.txt', '.yml', '.yaml', '.js', '.mjs', '.ts']);

function filesEqual(pathA, pathB) {
  const ext = path.extname(pathA).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) {
    const a = fs.readFileSync(pathA, 'utf8').replace(/\r\n/g, '\n');
    const b = fs.readFileSync(pathB, 'utf8').replace(/\r\n/g, '\n');
    return a === b;
  }
  return fs.readFileSync(pathA).equals(fs.readFileSync(pathB));
}

function validateDirSynced(srcDir, rootDir, label) {
  if (!fs.existsSync(rootDir)) {
    errors.push(`Root Marketplace bundle missing directory: ${label}`);
    return;
  }
  const srcEntries = fs.readdirSync(srcDir, { withFileTypes: true });
  const rootEntries = fs.readdirSync(rootDir, { withFileTypes: true });
  const srcMap = new Map(srcEntries.map((e) => [e.name, e]));
  const rootMap = new Map(rootEntries.map((e) => [e.name, e]));

  for (const [name, srcEntry] of srcMap) {
    const rootEntry = rootMap.get(name);
    const relLabel = `${label}/${name}`;
    if (!rootEntry) {
      errors.push(`Root Marketplace bundle missing synced entry: ${relLabel}`);
      continue;
    }
    if (srcEntry.isDirectory() !== rootEntry.isDirectory()) {
      errors.push(`Root Marketplace bundle type mismatch at ${relLabel}`);
      continue;
    }
    const srcPath = path.join(srcDir, name);
    const rootPath = path.join(rootDir, name);
    if (srcEntry.isDirectory()) {
      validateDirSynced(srcPath, rootPath, relLabel);
    } else if (!filesEqual(srcPath, rootPath)) {
      errors.push(`Root Marketplace bundle out of sync with plugin-assets: ${relLabel}`);
    }
  }

  for (const name of rootMap.keys()) {
    if (!srcMap.has(name)) {
      errors.push(`Root Marketplace bundle has extra stale entry not in plugin-assets: ${label}/${name}`);
    }
  }
}

validateAgentsDir(path.join(assetsDir, 'agents'), 'plugin-assets/agents');
validateSkillsDir(path.join(assetsDir, 'skills'), 'plugin-assets/skills');

if (errors.length > 0) {
  console.error('Plugin validation failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

// 6. Validate root Marketplace self-contained bundle when packaged
const rootManifestPath = path.join(repoRoot, 'plugin.json');
if (fs.existsSync(rootManifestPath)) {
  const rootManifest = JSON.parse(fs.readFileSync(rootManifestPath, 'utf8'));
  if (!/^[a-z0-9-]+$/.test(rootManifest.name || '')) {
    errors.push(`Root plugin.json name must be lowercase kebab-case, got: ${rootManifest.name}`);
  }
  if (!rootManifest.author || !rootManifest.version || !rootManifest.displayName) {
    errors.push('Root plugin.json should include displayName, version, and author for Marketplace');
  }
  for (const rel of [
    'README.md',
    'LICENSE',
    'mcp_config.json',
    'hooks.json',
    'rules/AGENTS.md',
    rootManifest.logo || 'assets/logo.svg',
    'dist/server.mjs',
    'dist/hook-runner.mjs',
    'dist/dashboard.html',
  ]) {
    if (!fs.existsSync(path.join(repoRoot, rel))) {
      errors.push(`Root Marketplace bundle missing required file: ${rel}`);
    }
  }

  if (fs.existsSync(path.join(repoRoot, 'hooks.json'))) {
    validateHooksJson(path.join(repoRoot, 'hooks.json'), 'root hooks.json');
  }

  // Validate root agents/ and skills/ structure + frontmatter
  validateAgentsDir(path.join(repoRoot, 'agents'), 'root agents');
  validateSkillsDir(path.join(repoRoot, 'skills'), 'root skills');

  // Verify top-level configs and customization dirs are synced with plugin-assets/
  for (const file of ['plugin.json', 'mcp_config.json', 'hooks.json']) {
    const srcFile = path.join(assetsDir, file);
    const rootFile = path.join(repoRoot, file);
    if (fs.existsSync(srcFile) && fs.existsSync(rootFile) && !filesEqual(srcFile, rootFile)) {
      errors.push(`Root Marketplace bundle out of sync with plugin-assets: ${file}`);
    }
  }
  for (const dir of ['agents', 'skills', 'rules', 'assets']) {
    validateDirSynced(path.join(assetsDir, dir), path.join(repoRoot, dir), dir);
  }

  if (errors.length > 0) {
    console.error('Root Marketplace bundle validation failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
    process.exit(1);
  }
}

console.log('Plugin validation passed (source assets + self-contained root Marketplace bundle, 10 core agents, 6 built-in skills, runtime dist).');
