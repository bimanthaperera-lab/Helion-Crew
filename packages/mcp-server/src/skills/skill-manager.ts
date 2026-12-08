import fs from 'node:fs';
import path from 'node:path';
import {
  AGENT_ID_SET,
  isSkillRelevantForProject,
  resolveAgentId,
  type ImportedSkillRecord,
  type SkillDuplicateNotice,
  type SkillManagerReport,
} from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';
import { analyzeAndAdaptSkill, parseYamlFrontmatter, type RawSkillFile } from './skill-analyzer.js';
import { distillSkillMarkdown } from './skill-slimmer.js';
import {
  fetchGitHubSkills,
  getGitHubHeadInfo,
  parseGitHubRepoSpec,
} from './github-fetcher.js';

interface RegistryFile {
  schemaVersion: 1;
  updatedAt: string;
  skills: ImportedSkillRecord[];
}

export interface ImportOutcome {
  imported: ImportedSkillRecord[];
  duplicates: SkillDuplicateNotice[];
  report: SkillManagerReport;
}

function isPathStrictlyInside(realParent: string, realChild: string): boolean {
  const rel = path.relative(realParent, realChild);
  if (!rel || path.isAbsolute(rel)) return false;
  const firstSegment = rel.split(/[\\/]/)[0];
  return firstSegment !== '..';
}

function writeFilesSafe(baseDir: string, files: RawSkillFile[]): void {
  const resolvedBase = path.resolve(baseDir);
  const baseWithSep = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  fs.mkdirSync(resolvedBase, { recursive: true });
  for (const file of files) {
    const raw = file.relPath;
    if (!raw || raw.includes('\0')) continue;
    // Reject absolute paths (POSIX, UNC/backslash, or Windows drive-prefixed paths)
    if (
      path.isAbsolute(raw) ||
      raw.startsWith('/') ||
      raw.startsWith('\\') ||
      /^[A-Za-z]:/.test(raw)
    ) {
      continue;
    }
    const segments = raw.split(/[\\/]/);
    // Reject traversal segments ('.' / '..') or empty segments while permitting valid filenames like "v1..v2.md"
    if (segments.length === 0 || segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
      continue;
    }
    const cleanRel = segments.join('/');
    const target = path.resolve(resolvedBase, cleanRel);
    if (!target.startsWith(baseWithSep)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content, 'utf8');
  }
}

function readLocalDirRecursive(
  rootDir: string,
  currentDir = rootDir,
  realRoot = fs.realpathSync(rootDir),
): RawSkillFile[] {
  const results: RawSkillFile[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(currentDir, entry.name);
    let lstat: fs.Stats;
    try {
      lstat = fs.lstatSync(full);
    } catch {
      continue;
    }
    // Strictly skip symlinks before following them (prevents exfiltration and broken/circular symlink crashes)
    if (entry.isSymbolicLink() || lstat.isSymbolicLink()) {
      continue;
    }
    // Defense-in-depth: confirm canonical path remains strictly inside canonical sourceRoot
    let realFull: string;
    try {
      realFull = fs.realpathSync(full);
    } catch {
      continue;
    }
    if (!isPathStrictlyInside(realRoot, realFull)) {
      continue;
    }
    if (lstat.isDirectory()) {
      results.push(...readLocalDirRecursive(rootDir, full, realRoot));
    } else if (lstat.isFile()) {
      if (lstat.size > 300_000) continue;
      const relPath = path.relative(rootDir, full).replace(/\\/g, '/');
      results.push({ relPath, content: fs.readFileSync(full, 'utf8') });
    }
  }
  return results;
}

function copyDirClean(src: string, dest: string): void {
  if (fs.existsSync(dest)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    let lstat: fs.Stats;
    try {
      lstat = fs.lstatSync(s);
    } catch {
      continue;
    }
    if (entry.isSymbolicLink() || lstat.isSymbolicLink()) continue;
    if (lstat.isDirectory()) copyDirClean(s, d);
    else if (lstat.isFile()) fs.copyFileSync(s, d);
  }
}

export class SkillManager {
  readonly registryDir: string;
  readonly registryPath: string;
  readonly originalsRoot: string;
  readonly adaptedRoot: string;
  readonly pluginSkillsDir: string | null;
  private readonly extraAgentCheck?: (agentId: string) => boolean;

  constructor(
    dataDir: string,
    pluginRoot?: string | null,
    extraAgentCheck?: (agentId: string) => boolean,
  ) {
    this.registryDir = path.join(path.resolve(dataDir), 'skills-registry');
    this.registryPath = path.join(this.registryDir, 'registry.json');
    this.originalsRoot = path.join(this.registryDir, 'originals');
    this.adaptedRoot = path.join(this.registryDir, 'adapted');
    this.pluginSkillsDir = pluginRoot ? path.join(path.resolve(pluginRoot), 'skills') : null;
    this.extraAgentCheck = extraAgentCheck;
  }

  private isValidAgentId(id: string): boolean {
    return id === 'all' || AGENT_ID_SET.has(id) || Boolean(this.extraAgentCheck?.(id));
  }

  private loadRegistry(): RegistryFile {
    return readJsonSafe<RegistryFile>(this.registryPath, {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      skills: [],
    });
  }

  private saveRegistry(reg: RegistryFile): void {
    fs.mkdirSync(this.registryDir, { recursive: true });
    reg.updatedAt = new Date().toISOString();
    atomicWriteJson(this.registryPath, reg);
  }

  private syncActiveSkillFolder(record: ImportedSkillRecord): string | null {
    if (!this.pluginSkillsDir) return null;
    const activeDir = path.join(this.pluginSkillsDir, `ext-${record.id}`);

    // Incompatible or disabled skills MUST NOT be active in Antigravity's skills/ directory
    if (!record.enabled || record.compatibility === 'incompatible') {
      try {
        if (fs.existsSync(activeDir)) {
          fs.rmSync(activeDir, { recursive: true, force: true });
        }
      } catch {
        // Ignore permission failures gracefully
      }
      return null;
    }

    try {
      copyDirClean(record.paths.adaptedDir, activeDir);
      return activeDir;
    } catch {
      return null;
    }
  }

  private persistAnalyzedSkill(params: {
    folderName: string;
    files: RawSkillFile[];
    source: ImportedSkillRecord['source'];
    assignToAgents?: string[];
    enableByDefault?: boolean;
    overwriteExisting?: boolean;
    slimByDefault?: boolean;
  }): { record: ImportedSkillRecord | null; duplicate: SkillDuplicateNotice | null } {
    const analyzed = analyzeAndAdaptSkill(params.folderName, params.files);
    const reg = this.loadRegistry();

    const existingById = reg.skills.find((s) => s.id === analyzed.id);
    const existingByHash = reg.skills.find((s) => s.contentHash === analyzed.contentHash);

    if (!params.overwriteExisting) {
      if (existingById) {
        return {
          record: null,
          duplicate: {
            skillId: analyzed.id,
            duplicateOf: existingById.id,
            reason: 'same_id',
          },
        };
      }
      if (existingByHash) {
        return {
          record: null,
          duplicate: {
            skillId: analyzed.id,
            duplicateOf: existingByHash.id,
            reason: 'same_content_hash',
          },
        };
      }
    }

    // 1. Preserve original files untouched
    const originalDir = path.join(this.originalsRoot, analyzed.id);
    if (fs.existsSync(originalDir)) fs.rmSync(originalDir, { recursive: true, force: true });
    writeFilesSafe(originalDir, params.files);

    // 2. Write Antigravity compatibility layer (excluding blocked Claude hooks/configs & reserved paths)
    const adaptedDir = path.join(this.adaptedRoot, analyzed.id);
    if (fs.existsSync(adaptedDir)) fs.rmSync(adaptedDir, { recursive: true, force: true });
    fs.mkdirSync(adaptedDir, { recursive: true });

    // Write support files FIRST so Helion's generated SKILL.md, references/full-guide.md,
    // and COMPATIBILITY_REPORT.md can never be overwritten by untrusted imported files.
    writeFilesSafe(adaptedDir, analyzed.safeSupportFiles);

    let activeDescription = analyzed.description;
    let slimmingMeta: ImportedSkillRecord['slimming'] | undefined;

    if (analyzed.adaptedSkillMd) {
      const shouldSlim = params.slimByDefault ?? true;
      if (shouldSlim) {
        const distilled = distillSkillMarkdown(analyzed.adaptedSkillMd, {
          skillNameOverride: `ext-${analyzed.id}`,
        });
        const refsDir = path.join(adaptedDir, 'references');
        fs.mkdirSync(refsDir, { recursive: true });
        fs.writeFileSync(path.join(refsDir, 'full-guide.md'), distilled.fullGuideMd, 'utf8');
        fs.writeFileSync(path.join(adaptedDir, 'SKILL.md'), distilled.slimmedSkillMd, 'utf8');
        activeDescription = distilled.conciseDescription;
        slimmingMeta = {
          isSlimmed: distilled.wasSlimmed,
          originalSkillBytes: distilled.originalBytes,
          activeSkillBytes: distilled.slimmedBytes,
          hasFullGuideRef: true,
          autoDisabledByProject: false,
        };
      } else {
        const bytes = Buffer.byteLength(analyzed.adaptedSkillMd, 'utf8');
        fs.writeFileSync(path.join(adaptedDir, 'SKILL.md'), analyzed.adaptedSkillMd, 'utf8');
        slimmingMeta = {
          isSlimmed: false,
          originalSkillBytes: bytes,
          activeSkillBytes: bytes,
          hasFullGuideRef: false,
          autoDisabledByProject: false,
        };
      }
    }
    fs.writeFileSync(
      path.join(adaptedDir, 'COMPATIBILITY_REPORT.md'),
      analyzed.compatibilityReportMd,
      'utf8',
    );

    const validatedAgents = [
      ...new Set(
        (params.assignToAgents ?? [])
          .map((a) => (a === 'all' ? 'all' : resolveAgentId(a)))
          .filter((a) => this.isValidAgentId(a)),
      ),
    ];
    const now = new Date().toISOString();
    const versionLabel = params.source.commitSha
      ? `git-${params.source.commitSha.slice(0, 7)}`
      : `v1-${analyzed.contentHash.slice(0, 7)}`;

    const prev = existingById;
    const enabled =
      analyzed.compatibility === 'incompatible'
        ? false
        : (params.enableByDefault ?? prev?.enabled ?? true);

    const record: ImportedSkillRecord = {
      id: analyzed.id,
      originalName: analyzed.originalName,
      displayName: analyzed.displayName,
      description: activeDescription,
      contentHash: analyzed.contentHash,
      source: params.source,
      version: {
        current: versionLabel,
        latestAvailableSha: params.source.commitSha,
        updateAvailable: false,
        importedAt: prev?.version.importedAt ?? now,
        updatedAt: now,
        history: [
          ...(prev?.version.history ?? []),
          {
            version: versionLabel,
            commitSha: params.source.commitSha,
            timestamp: now,
            note: prev ? 'Updated and re-analyzed' : 'Initial import and compatibility analysis',
          },
        ],
      },
      enabled,
      assignedAgents: validatedAgents.length > 0 ? validatedAgents : (prev?.assignedAgents ?? []),
      compatibility: analyzed.compatibility,
      analysis: {
        totalFiles: params.files.length,
        scripts: analyzed.scripts,
        references: analyzed.references,
        dependencies: analyzed.dependencies,
        detectedClaudeFeatures: analyzed.detectedClaudeFeatures,
        unsupportedFeatures: analyzed.unsupportedFeatures,
      },
      adaptations: analyzed.adaptations,
      securityWarnings: analyzed.securityWarnings,
      // Security invariant: always reset approvals if content changed
      approvals: {
        scriptExecutionApproved:
          prev && prev.contentHash === analyzed.contentHash
            ? prev.approvals.scriptExecutionApproved
            : false,
        dependencyInstallApproved:
          prev && prev.contentHash === analyzed.contentHash
            ? prev.approvals.dependencyInstallApproved
            : false,
        approvalIds: prev?.approvals.approvalIds ?? [],
      },
      paths: {
        originalDir,
        adaptedDir,
        activePluginSkillDir: null,
      },
      ...(slimmingMeta ? { slimming: slimmingMeta } : {}),
    };

    record.paths.activePluginSkillDir = this.syncActiveSkillFolder(record);

    const idx = reg.skills.findIndex((s) => s.id === record.id);
    if (idx >= 0) reg.skills[idx] = record;
    else reg.skills.push(record);
    this.saveRegistry(reg);

    return { record, duplicate: null };
  }

  async importFromGitHub(input: {
    repoUrl: string;
    ref?: string;
    skillPaths?: string[];
    assignToAgents?: string[];
    enableByDefault?: boolean;
    overwriteExisting?: boolean;
    maxSkills?: number;
  }): Promise<ImportOutcome> {
    const discovered = await fetchGitHubSkills(input.repoUrl, {
      ref: input.ref,
      skillPaths: input.skillPaths,
      maxSkills: input.maxSkills,
    });

    const imported: ImportedSkillRecord[] = [];
    const duplicates: SkillDuplicateNotice[] = [];

    for (const item of discovered) {
      const outcome = this.persistAnalyzedSkill({
        folderName: item.folderName,
        files: item.files,
        source: {
          type: 'github',
          repo: item.repoFullName,
          ref: item.ref,
          commitSha: item.commitSha,
          pathInRepo: item.skillDirPath,
          url: item.url,
          license: item.license,
          stars: item.stars,
        },
        assignToAgents: input.assignToAgents,
        enableByDefault: input.enableByDefault,
        overwriteExisting: input.overwriteExisting,
      });
      if (outcome.record) imported.push(outcome.record);
      if (outcome.duplicate) duplicates.push(outcome.duplicate);
    }

    return {
      imported,
      duplicates,
      report: this.getReport(duplicates),
    };
  }

  importFromLocalDir(input: {
    skillDir: string;
    assignToAgents?: string[];
    enableByDefault?: boolean;
    overwriteExisting?: boolean;
  }): ImportOutcome {
    const resolved = path.resolve(input.skillDir);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Local skill directory not found: ${resolved}`);
    }
    const files = readLocalDirRecursive(resolved);
    const folderName = path.basename(resolved);
    const outcome = this.persistAnalyzedSkill({
      folderName,
      files,
      source: {
        type: 'local',
        repo: null,
        ref: null,
        commitSha: null,
        pathInRepo: resolved,
        url: null,
        license: null,
        stars: null,
      },
      assignToAgents: input.assignToAgents,
      enableByDefault: input.enableByDefault,
      overwriteExisting: input.overwriteExisting,
    });

    const imported = outcome.record ? [outcome.record] : [];
    const duplicates = outcome.duplicate ? [outcome.duplicate] : [];
    return {
      imported,
      duplicates,
      report: this.getReport(duplicates),
    };
  }

  listSkills(): ImportedSkillRecord[] {
    return this.loadRegistry().skills;
  }

  getSkill(skillId: string): ImportedSkillRecord | undefined {
    return this.loadRegistry().skills.find((s) => s.id === skillId);
  }

  assignSkill(input: {
    skillId: string;
    agentIds: string[];
    mode?: 'replace' | 'add' | 'remove';
  }): ImportedSkillRecord {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === input.skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${input.skillId}`);

    const normalizedIds = input.agentIds.map((id) => (id === 'all' ? 'all' : resolveAgentId(id)));
    for (const id of normalizedIds) {
      if (!this.isValidAgentId(id)) {
        throw new Error(`Unknown agent ID: ${id}`);
      }
    }

    const mode = input.mode ?? 'replace';
    if (mode === 'replace') {
      skill.assignedAgents = [...new Set(normalizedIds)];
    } else if (mode === 'add') {
      skill.assignedAgents = [...new Set([...skill.assignedAgents, ...normalizedIds])];
    } else {
      const toRemove = new Set(normalizedIds);
      skill.assignedAgents = skill.assignedAgents.filter((a) => !toRemove.has(a));
    }

    this.saveRegistry(reg);
    return skill;
  }

  setSkillEnabled(skillId: string, enabled: boolean): ImportedSkillRecord {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${skillId}`);

    if (enabled && skill.compatibility === 'incompatible') {
      throw new Error(
        `Skill "${skillId}" is marked INCOMPATIBLE (${skill.analysis.unsupportedFeatures.join('; ')}) and cannot be enabled without resolving incompatibilities or critical security warnings.`,
      );
    }

    skill.enabled = enabled;
    if (skill.slimming) {
      skill.slimming.autoDisabledByProject = false;
    }
    skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    this.saveRegistry(reg);
    return skill;
  }

  /**
   * Non-destructively slims a single skill (`SKILL.md <= ~3 KB` + concise frontmatter
   * description) while archiving the full adapted guide in `references/full-guide.md`.
   */
  slimSkill(skillId: string): ImportedSkillRecord {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${skillId}`);

    const adaptedSkillPath = path.join(skill.paths.adaptedDir, 'SKILL.md');
    const fullGuidePath = path.join(skill.paths.adaptedDir, 'references', 'full-guide.md');

    let fullSourceMd = '';
    if (fs.existsSync(fullGuidePath)) {
      fullSourceMd = fs.readFileSync(fullGuidePath, 'utf8');
    } else if (fs.existsSync(adaptedSkillPath)) {
      fullSourceMd = fs.readFileSync(adaptedSkillPath, 'utf8');
      fs.mkdirSync(path.dirname(fullGuidePath), { recursive: true });
      fs.writeFileSync(fullGuidePath, fullSourceMd, 'utf8');
    } else {
      throw new Error(`Adapted SKILL.md not found for skill "${skillId}" at ${adaptedSkillPath}`);
    }

    const distilled = distillSkillMarkdown(fullSourceMd, {
      skillNameOverride: `ext-${skill.id}`,
    });
    fs.writeFileSync(adaptedSkillPath, distilled.slimmedSkillMd, 'utf8');

    skill.description = distilled.conciseDescription;
    skill.slimming = {
      isSlimmed: distilled.wasSlimmed,
      originalSkillBytes: distilled.originalBytes,
      activeSkillBytes: distilled.slimmedBytes,
      hasFullGuideRef: true,
      autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false,
    };
    skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    this.saveRegistry(reg);
    return skill;
  }

  slimAllSkills(): {
    slimmedCount: number;
    bytesBefore: number;
    bytesAfter: number;
    skills: ImportedSkillRecord[];
  } {
    const reg = this.loadRegistry();
    let slimmedCount = 0;
    let bytesBefore = 0;
    let bytesAfter = 0;

    for (const skill of reg.skills) {
      if (skill.compatibility === 'incompatible') continue;
      const adaptedSkillPath = path.join(skill.paths.adaptedDir, 'SKILL.md');
      const fullGuidePath = path.join(skill.paths.adaptedDir, 'references', 'full-guide.md');

      let fullSourceMd = '';
      if (fs.existsSync(fullGuidePath)) {
        fullSourceMd = fs.readFileSync(fullGuidePath, 'utf8');
      } else if (fs.existsSync(adaptedSkillPath)) {
        fullSourceMd = fs.readFileSync(adaptedSkillPath, 'utf8');
        fs.mkdirSync(path.dirname(fullGuidePath), { recursive: true });
        fs.writeFileSync(fullGuidePath, fullSourceMd, 'utf8');
      } else {
        continue;
      }

      const distilled = distillSkillMarkdown(fullSourceMd, {
        skillNameOverride: `ext-${skill.id}`,
      });
      fs.writeFileSync(adaptedSkillPath, distilled.slimmedSkillMd, 'utf8');
      bytesBefore += distilled.originalBytes;
      bytesAfter += distilled.slimmedBytes;
      if (distilled.wasSlimmed) slimmedCount += 1;

      skill.description = distilled.conciseDescription;
      skill.slimming = {
        isSlimmed: distilled.wasSlimmed,
        originalSkillBytes: distilled.originalBytes,
        activeSkillBytes: distilled.slimmedBytes,
        hasFullGuideRef: true,
        autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false,
      };
      skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    }

    this.saveRegistry(reg);
    return { slimmedCount, bytesBefore, bytesAfter, skills: reg.skills };
  }

  restoreFullSkills(skillId?: string): {
    restoredCount: number;
    skills: ImportedSkillRecord[];
  } {
    const reg = this.loadRegistry();
    let restoredCount = 0;

    for (const skill of reg.skills) {
      if (skillId && skill.id !== skillId) continue;
      const adaptedSkillPath = path.join(skill.paths.adaptedDir, 'SKILL.md');
      const fullGuidePath = path.join(skill.paths.adaptedDir, 'references', 'full-guide.md');
      if (!fs.existsSync(fullGuidePath)) continue;

      const fullMd = fs.readFileSync(fullGuidePath, 'utf8');
      fs.writeFileSync(adaptedSkillPath, fullMd, 'utf8');
      const parsed = parseYamlFrontmatter(fullMd);
      if (typeof parsed.fields.description === 'string' && parsed.fields.description.trim()) {
        skill.description = parsed.fields.description.trim().replace(/^["']+|["']+$/g, '');
      }
      const fullBytes = Buffer.byteLength(fullMd, 'utf8');
      skill.slimming = {
        isSlimmed: false,
        originalSkillBytes: fullBytes,
        activeSkillBytes: fullBytes,
        hasFullGuideRef: true,
        autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false,
      };
      skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
      restoredCount += 1;
    }

    this.saveRegistry(reg);
    return { restoredCount, skills: reg.skills };
  }

  /**
   * Automatically prunes unrelated imported `ext-*` skills for the active project stack
   * so Antigravity only injects relevant `<skills>` metadata per turn.
   */
  syncSkillsForProject(params: {
    projectType: string;
    activeAgentIds: string[];
    ideaText?: string;
  }): {
    enabledIds: string[];
    autoDisabledIds: string[];
    skills: ImportedSkillRecord[];
  } {
    const reg = this.loadRegistry();
    const enabledIds: string[] = [];
    const autoDisabledIds: string[] = [];

    for (const skill of reg.skills) {
      if (skill.compatibility === 'incompatible') continue;

      const relevant = isSkillRelevantForProject({
        skillId: skill.id,
        assignedAgents: skill.assignedAgents,
        projectType: params.projectType,
        activeAgentIds: params.activeAgentIds,
        ideaText: params.ideaText,
      });

      if (!skill.slimming) {
        const adaptedSkillPath = path.join(skill.paths.adaptedDir, 'SKILL.md');
        const activeBytes = fs.existsSync(adaptedSkillPath)
          ? fs.statSync(adaptedSkillPath).size
          : 3_000;
        skill.slimming = {
          isSlimmed: false,
          originalSkillBytes: activeBytes,
          activeSkillBytes: activeBytes,
          hasFullGuideRef: fs.existsSync(
            path.join(skill.paths.adaptedDir, 'references', 'full-guide.md'),
          ),
          autoDisabledByProject: false,
        };
      }

      if (relevant) {
        if (!skill.enabled && skill.slimming.autoDisabledByProject) {
          skill.enabled = true;
          skill.slimming.autoDisabledByProject = false;
          skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        }
        if (skill.enabled) enabledIds.push(skill.id);
      } else if (skill.enabled) {
        skill.enabled = false;
        skill.slimming.autoDisabledByProject = true;
        skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        autoDisabledIds.push(skill.id);
      } else if (skill.slimming.autoDisabledByProject) {
        autoDisabledIds.push(skill.id);
      }
    }

    this.saveRegistry(reg);
    return { enabledIds, autoDisabledIds, skills: reg.skills };
  }

  restoreAutoPrunedSkills(): {
    restoredIds: string[];
    skills: ImportedSkillRecord[];
  } {
    const reg = this.loadRegistry();
    const restoredIds: string[] = [];

    for (const skill of reg.skills) {
      if (skill.compatibility === 'incompatible') continue;
      if (!skill.enabled && skill.slimming?.autoDisabledByProject) {
        skill.enabled = true;
        skill.slimming.autoDisabledByProject = false;
        skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        restoredIds.push(skill.id);
      }
    }

    this.saveRegistry(reg);
    return { restoredIds, skills: reg.skills };
  }

  getSkillsForAgent(agentId: string): ImportedSkillRecord[] {
    const resolved = resolveAgentId(agentId);
    return this.loadRegistry().skills.filter(
      (s) =>
        s.enabled &&
        s.compatibility !== 'incompatible' &&
        (s.assignedAgents.includes(resolved) ||
          s.assignedAgents.includes(agentId) ||
          s.assignedAgents.includes('all')),
    );
  }

  async checkForUpdates(skillId?: string): Promise<
    Array<{
      skillId: string;
      repo: string;
      currentSha: string | null;
      latestSha: string;
      updateAvailable: boolean;
    }>
  > {
    const reg = this.loadRegistry();
    const targets = reg.skills.filter(
      (s) => s.source.type === 'github' && s.source.repo && (!skillId || s.id === skillId),
    );
    const results = [];
    for (const skill of targets) {
      const spec = parseGitHubRepoSpec(skill.source.repo!);
      if (skill.source.ref) spec.ref = skill.source.ref;
      const head = await getGitHubHeadInfo(spec);
      const updateAvailable = head.commitSha !== skill.source.commitSha;
      skill.version.latestAvailableSha = head.commitSha;
      skill.version.updateAvailable = updateAvailable;
      results.push({
        skillId: skill.id,
        repo: skill.source.repo!,
        currentSha: skill.source.commitSha,
        latestSha: head.commitSha,
        updateAvailable,
      });
    }
    this.saveRegistry(reg);
    return results;
  }

  async updateSkill(skillId: string): Promise<ImportedSkillRecord> {
    const existing = this.getSkill(skillId);
    if (!existing) throw new Error(`Skill not found: ${skillId}`);
    if (existing.source.type !== 'github' || !existing.source.repo) {
      throw new Error(`Skill "${skillId}" is not a GitHub-sourced skill.`);
    }

    const rawPath = existing.source.pathInRepo?.trim();
    const isExplicitRoot =
      rawPath === '' || rawPath === '.' || rawPath === './' || rawPath === '/';
    const skillPaths = isExplicitRoot
      ? ['']
      : rawPath
        ? [rawPath]
        : ['', existing.originalName];

    const res = await this.importFromGitHub({
      repoUrl: existing.source.repo,
      ref: existing.source.ref ?? undefined,
      skillPaths,
      assignToAgents: existing.assignedAgents,
      enableByDefault: existing.enabled,
      overwriteExisting: true,
      maxSkills: 1,
    });

    if (!res.imported[0]) {
      throw new Error(`Failed to re-import updated skill "${skillId}" from ${existing.source.repo}.`);
    }
    return res.imported[0];
  }

  recordSkillApproval(
    skillId: string,
    kind: 'script_execution' | 'dependency_install',
    approvalId: string,
  ): ImportedSkillRecord {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found: ${skillId}`);

    if (kind === 'script_execution') skill.approvals.scriptExecutionApproved = true;
    if (kind === 'dependency_install') skill.approvals.dependencyInstallApproved = true;
    if (!skill.approvals.approvalIds.includes(approvalId)) {
      skill.approvals.approvalIds.push(approvalId);
    }
    this.saveRegistry(reg);
    return skill;
  }

  removeSkill(skillId: string): boolean {
    const reg = this.loadRegistry();
    const idx = reg.skills.findIndex((s) => s.id === skillId);
    if (idx < 0) return false;

    const [removed] = reg.skills.splice(idx, 1);
    removed.enabled = false;
    this.syncActiveSkillFolder(removed);

    for (const dir of [removed.paths.originalDir, removed.paths.adaptedDir]) {
      try {
        if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore cleanup failure
      }
    }
    this.saveRegistry(reg);
    return true;
  }

  getReport(extraDuplicates: SkillDuplicateNotice[] = []): SkillManagerReport {
    const skills = this.loadRegistry().skills;
    const compatible = skills.filter((s) => s.compatibility === 'compatible');
    const partiallyCompatible = skills.filter((s) => s.compatibility === 'partially_compatible');
    const incompatible = skills.filter((s) => s.compatibility === 'incompatible');

    const securityWarnings = skills.flatMap((s) =>
      s.securityWarnings.map((warning) => ({ skillId: s.id, warning })),
    );
    const requiredAdaptations = skills.flatMap((s) =>
      s.adaptations.map((adaptation) => ({ skillId: s.id, adaptation })),
    );

    // Also scan registry for duplicate content hashes across different IDs
    const duplicatesDetected: SkillDuplicateNotice[] = [...extraDuplicates];
    const hashFirstSeen = new Map<string, string>();
    for (const s of skills) {
      const prev = hashFirstSeen.get(s.contentHash);
      if (prev && prev !== s.id) {
        duplicatesDetected.push({
          skillId: s.id,
          duplicateOf: prev,
          reason: 'same_content_hash',
        });
      } else {
        hashFirstSeen.set(s.contentHash, s.id);
      }
    }

    return {
      totalSkills: skills.length,
      enabledCount: skills.filter((s) => s.enabled).length,
      disabledCount: skills.filter((s) => !s.enabled).length,
      compatible,
      partiallyCompatible,
      incompatible,
      securityWarnings,
      requiredAdaptations,
      duplicatesDetected,
      registryPath: this.registryPath,
    };
  }
}
