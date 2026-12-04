import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SkillManager } from '../packages/mcp-server/src/skills/skill-manager.ts';

const dataDir = path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew');
const pluginRoot = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-dev-crew');

const mgr = new SkillManager(dataDir, pluginRoot, () => true);
const before = mgr.listSkills().length;
const res = mgr.slimAllSkills();
console.log(
  `Registry skills: ${before} | Slimmed: ${res.slimmedCount} | ${(res.bytesBefore / 1024).toFixed(1)} KB -> ${(res.bytesAfter / 1024).toFixed(1)} KB`,
);
for (const s of res.skills) {
  const active = path.join(pluginRoot, 'skills', `ext-${s.id}`, 'SKILL.md');
  const size = fs.existsSync(active) ? fs.statSync(active).size : -1;
  console.log(`  ext-${s.id}: ${s.slimming?.originalSkillBytes}B -> ${size}B`);
}
