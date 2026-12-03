import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SkillManager } from '../packages/mcp-server/src/skills/skill-manager.js';

const DATA_DIR =
  process.env.PLUGIN_DATA ||
  path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew');
const PLUGIN_ROOT =
  process.env.AGY_PLUGIN_TARGET ||
  path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-dev-crew');

// Batched by repository to minimize GitHub API calls (4 repo fetches total instead of 19).
const REPO_BATCHES = [
  {
    repo: 'obra/superpowers',
    skills: [
      { skillPath: 'skills/subagent-driven-development', agents: ['crew-atlas'] },
      { skillPath: 'skills/writing-plans', agents: ['crew-architect', 'crew-atlas'] },
      { skillPath: 'skills/verification-before-completion', agents: ['crew-atlas', 'crew-tester', 'crew-devops'] },
      { skillPath: 'skills/brainstorming', agents: ['crew-sherlock'], stripActiveScripts: true },
      { skillPath: 'skills/test-driven-development', agents: ['crew-tester', 'crew-api', 'crew-frontend'] },
      { skillPath: 'skills/systematic-debugging', agents: ['crew-tester'] },
      { skillPath: 'skills/requesting-code-review', agents: ['crew-security', 'crew-atlas'] },
      { skillPath: 'skills/receiving-code-review', agents: ['crew-api', 'crew-frontend', 'crew-data'] },
    ],
  },
  {
    repo: 'anthropics/skills',
    skills: [{ skillPath: 'skills/frontend-design', agents: ['crew-pixel', 'crew-frontend'] }],
  },
  {
    repo: 'nextlevelbuilder/ui-ux-pro-max-skill',
    skills: [
      { skillPath: '.claude/skills/ui-ux-pro-max', agents: ['crew-pixel'], trimDesktopUiUx: true },
    ],
  },
  {
    repo: 'affaan-m/everything-claude-code',
    skills: [
      { skillPath: 'skills/api-design', agents: ['crew-api', 'crew-architect'] },
      { skillPath: 'skills/backend-patterns', agents: ['crew-api'] },
      { skillPath: 'skills/postgres-patterns', agents: ['crew-data'] },
      { skillPath: 'skills/database-migrations', agents: ['crew-data'] },
      { skillPath: 'skills/frontend-patterns', agents: ['crew-frontend'] },
      { skillPath: 'skills/frontend-a11y', agents: ['crew-frontend', 'crew-pixel'] },
      { skillPath: 'skills/security-review', agents: ['crew-security'] },
      { skillPath: 'skills/git-workflow', agents: ['crew-devops'] },
      { skillPath: 'skills/deployment-patterns', agents: ['crew-devops'] },
    ],
  },
];

const DESKTOP_ONLY_STACKS = new Set([
  'avalonia.csv',
  'javafx.csv',
  'jetpack-compose.csv',
  'pyside6-qss.csv',
  'swiftui.csv',
  'uno.csv',
  'uwp.csv',
  'winui.csv',
  'wpf.csv',
]);

function pruneActiveDirs(dirs, options) {
  for (const dir of dirs) {
    if (!dir || !fs.existsSync(dir)) continue;

    if (options.stripActiveScripts) {
      const scriptsDir = path.join(dir, 'scripts');
      if (fs.existsSync(scriptsDir)) {
        fs.rmSync(scriptsDir, { recursive: true, force: true });
      }
      const mdPath = path.join(dir, 'SKILL.md');
      if (fs.existsSync(mdPath)) {
        const cur = fs.readFileSync(mdPath, 'utf8');
        if (!cur.includes('Low-RAM Optimization')) {
          fs.appendFileSync(
            mdPath,
            '\n> **Low-RAM Optimization**: Optional Unix bash brainstorm server scripts are preserved in `originals/` and omitted from the active skill so no background server starts automatically.\n',
            'utf8',
          );
        }
      }
    }

    if (options.trimDesktopUiUx) {
      const testsDir = path.join(dir, 'scripts', 'tests');
      if (fs.existsSync(testsDir)) fs.rmSync(testsDir, { recursive: true, force: true });
      const stacksDir = path.join(dir, 'data', 'stacks');
      if (fs.existsSync(stacksDir)) {
        for (const f of fs.readdirSync(stacksDir)) {
          if (DESKTOP_ONLY_STACKS.has(f)) {
            fs.rmSync(path.join(stacksDir, f), { force: true });
          }
        }
      }
    }
  }
}

const manager = new SkillManager(DATA_DIR, PLUGIN_ROOT);
const summary = [];

for (const batch of REPO_BATCHES) {
  const out = await manager.importFromGitHub({
    repoUrl: batch.repo,
    skillPaths: batch.skills.map((s) => s.skillPath),
    enableByDefault: true,
    overwriteExisting: true,
    maxSkills: batch.skills.length,
  });

  for (const rec of out.imported) {
    const spec = batch.skills.find(
      (s) =>
        s.skillPath.toLowerCase() === (rec.source.pathInRepo || '').toLowerCase() ||
        path.posix.basename(s.skillPath).toLowerCase() === rec.originalName.toLowerCase(),
    );
    if (spec) {
      manager.assignSkill({ skillId: rec.id, agentIds: spec.agents, mode: 'replace' });
      if (spec.stripActiveScripts || spec.trimDesktopUiUx) {
        pruneActiveDirs([rec.paths.adaptedDir, rec.paths.activePluginSkillDir], spec);
      }
    }
    summary.push({
      id: rec.id,
      repo: batch.repo,
      compatibility: rec.compatibility,
      agents: spec?.agents ?? [],
    });
  }
}

console.log(JSON.stringify({ imported: summary.length, summary }, null, 2));
