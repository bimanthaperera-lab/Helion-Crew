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
for (const file of ['mcp_config.json', 'hooks.json']) {
  const full = path.join(assetsDir, file);
  if (fs.existsSync(full)) {
    try {
      JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (err) {
      errors.push(`Invalid ${file}: ${err.message}`);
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

// 4. Validate all 11 core agents
const EXPECTED_CORE_AGENTS = new Set([
  'crew-atlas',
  'crew-sherlock',
  'crew-architect',
  'crew-pixel',
  'crew-data',
  'crew-api',
  'crew-frontend',
  'crew-tester',
  'crew-reviewer',
  'crew-security',
  'crew-devops',
]);
const agentsDir = path.join(assetsDir, 'agents');
if (fs.existsSync(agentsDir)) {
  const files = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'));
  if (files.length !== 11) {
    errors.push(`Expected exactly 11 core agent files, found ${files.length}`);
  }
  const seenNames = new Set();
  for (const file of files) {
    const text = fs.readFileSync(path.join(agentsDir, file), 'utf8');
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) {
      errors.push(`Agent ${file} missing YAML frontmatter`);
      continue;
    }
    const fm = match[1];
    const nameMatch = fm.match(/^name:\s*([a-z0-9-]+)\s*$/m);
    if (!nameMatch) {
      errors.push(`Agent ${file} missing valid name`);
    } else {
      const name = nameMatch[1];
      if (seenNames.has(name)) errors.push(`Duplicate agent name: ${name}`);
      if (!EXPECTED_CORE_AGENTS.has(name)) errors.push(`Unexpected non-core agent: ${name}`);
      seenNames.add(name);
    }
    if (!/^description:/m.test(fm)) errors.push(`Agent ${file} missing description`);
    if (!/^subagent:\s*true\s*$/m.test(fm)) errors.push(`Agent ${file} missing subagent: true`);
    if (!/^mainAgent:\s*false\s*$/m.test(fm)) errors.push(`Agent ${file} missing mainAgent: false`);
    const toolsMatch = fm.match(/^tools:\s*\[([^\]]+)\]\s*$/m);
    if (!toolsMatch) {
      errors.push(`Agent ${file} missing explicit tools list`);
    } else {
      const tools = toolsMatch[1].split(',').map((t) => t.trim()).filter(Boolean);
      for (const tool of tools) {
        if (!VALID_NATIVE_TOOLS.has(tool)) {
          errors.push(`Agent ${file} uses invalid native tool: ${tool}`);
        }
      }
    }
  }
} else {
  errors.push('Missing agents/ directory');
}

// 5. Validate all 6 built-in skills (Atlas + 5 on-demand specialist skills)
const REQUIRED_SKILLS = [
  'atlas-orchestrator',
  'mobile-development',
  'third-party-integrations',
  'interactive-prototyping',
  'performance-auditing',
  'technical-documentation',
];
for (const skillName of REQUIRED_SKILLS) {
  const sp = path.join(assetsDir, 'skills', skillName, 'SKILL.md');
  if (!fs.existsSync(sp)) {
    errors.push(`Missing built-in skill: skills/${skillName}/SKILL.md`);
  }
}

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
  if (errors.length > 0) {
    console.error('Root Marketplace bundle validation failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
    process.exit(1);
  }
}

console.log('Plugin validation passed (source assets + self-contained root Marketplace bundle, 11 core agents, 6 built-in skills, runtime dist).');
