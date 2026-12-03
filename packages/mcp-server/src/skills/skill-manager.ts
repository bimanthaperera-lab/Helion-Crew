import fs from 'node:fs';
import path from 'node:path';
import {
  AGENT_ID_SET,
  resolveAgentId,
  type ImportedSkillRecord,
  type SkillDuplicateNotice,
  type SkillManagerReport,
} from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';
import { analyzeAndAdaptSkill, type RawSkillFile } from './skill-analyzer.js';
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

function writeFilesSafe(baseDir: string, files: RawSkillFile[]): void {
  fs.mkdirSync(baseDir, { recursive: true });
  for (const file of files) {
    const cleanRel = file.relPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (cleanRel.includes('..')) continue; // Prevent path traversal
    const target = path.join(baseDir, cleanRel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content, 'utf8');
  }
}

function readLocalDirRecursive(rootDir: string, currentDir = rootDir): RawSkillFile[] {
  const results: RawSkillFile[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...readLocalDirRecursive(rootDir, full));
    } else {
      const stat = fs.statSync(full);
      if (stat.size > 300_000) continue;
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
    if (entry.isDirectory()) copyDirClean(s, d);
    else fs.copyFileSync(s, d);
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

    // 2. Write Antigravity compatibility layer (excluding blocked Claude hooks/configs)
    const adaptedDir = path.join(this.adaptedRoot, analyzed.id);
    if (fs.existsSync(adaptedDir)) fs.rmSync(adaptedDir, { recursive: true, force: true });
    fs.mkdirSync(adaptedDir, { recursive: true });
    if (analyzed.adaptedSkillMd) {
      fs.writeFileSync(path.join(adaptedDir, 'SKILL.md'), analyzed.adaptedSkillMd, 'utf8');
    }
    fs.writeFileSync(
      path.join(adaptedDir, 'COMPATIBILITY_REPORT.md'),
      analyzed.compatibilityReportMd,
      'utf8',
    );
    writeFilesSafe(adaptedDir, analyzed.safeSupportFiles);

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
      description: analyzed.description,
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
    skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    this.saveRegistry(reg);
    return skill;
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

    const res = await this.importFromGitHub({
      repoUrl: existing.source.repo,
      ref: existing.source.ref ?? undefined,
      skillPaths: existing.source.pathInRepo ? [existing.source.pathInRepo] : [existing.originalName],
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
