import fs from 'node:fs';
import path from 'node:path';
import {
  createPermissionPreset,
  createTokenOptimizationPreset,
  type DashboardTheme,
  type ModelRoutingPolicy,
  type PermissionPreferences,
  type PermissionProfile,
  type TokenEfficiencyMode,
  type TokenOptimizationConfig,
  type WorkflowProfilePreference,
} from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe, withFileLock } from '../store/workspace-store.js';

interface StoredPreferencesFile extends PermissionPreferences {
  tokenOptimization?: TokenOptimizationConfig;
  dashboardTheme?: DashboardTheme;
}

const VALID_PERMISSION_PROFILES = new Set<PermissionProfile>(['autonomous', 'essential', 'strict']);
const VALID_TOKEN_MODES = new Set<TokenEfficiencyMode>(['economy', 'balanced', 'max_quality']);
const VALID_MODEL_ROUTING = new Set<ModelRoutingPolicy>(['task_adaptive', 'user_selected']);
const VALID_WORKFLOW_PREFS = new Set<WorkflowProfilePreference>([
  'auto',
  'micro',
  'small',
  'standard',
  'enterprise',
]);

export class PreferencesStore {
  private readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = path.join(path.resolve(dataDir), 'preferences.json');
  }

  private readRaw(): Partial<StoredPreferencesFile> | null {
    return readJsonSafe<Partial<StoredPreferencesFile> | null>(this.filePath, null);
  }

  load(): PermissionPreferences {
    const existing = this.readRaw();
    if (existing && typeof existing.profile === 'string' && VALID_PERMISSION_PROFILES.has(existing.profile)) {
      const defaults = createPermissionPreset(existing.profile);
      return {
        profile: existing.profile,
        confirmFileOverwrites:
          typeof existing.confirmFileOverwrites === 'boolean'
            ? existing.confirmFileOverwrites
            : defaults.confirmFileOverwrites,
        confirmPhaseCheckpoints:
          typeof existing.confirmPhaseCheckpoints === 'boolean'
            ? existing.confirmPhaseCheckpoints
            : defaults.confirmPhaseCheckpoints,
        confirmPlanSignoff:
          typeof existing.confirmPlanSignoff === 'boolean'
            ? existing.confirmPlanSignoff
            : defaults.confirmPlanSignoff,
        confirmRiskyDependencies:
          typeof existing.confirmRiskyDependencies === 'boolean'
            ? existing.confirmRiskyDependencies
            : defaults.confirmRiskyDependencies,
        confirmImportedSkillScripts:
          typeof existing.confirmImportedSkillScripts === 'boolean'
            ? existing.confirmImportedSkillScripts
            : defaults.confirmImportedSkillScripts,
        confirmDestructiveGit:
          typeof existing.confirmDestructiveGit === 'boolean'
            ? existing.confirmDestructiveGit
            : defaults.confirmDestructiveGit,
        confirmSensitiveFiles:
          typeof existing.confirmSensitiveFiles === 'boolean'
            ? existing.confirmSensitiveFiles
            : defaults.confirmSensitiveFiles,
        confirmProductionDeploy:
          typeof existing.confirmProductionDeploy === 'boolean'
            ? existing.confirmProductionDeploy
            : defaults.confirmProductionDeploy,
        updatedAt: typeof existing.updatedAt === 'string' ? existing.updatedAt : defaults.updatedAt,
      };
    }
    // Default to 'essential' (low-friction, prompts only for critical actions)
    return createPermissionPreset('essential');
  }

  save(prefs: PermissionPreferences): PermissionPreferences {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      prefs.updatedAt = new Date().toISOString();
      const toWrite: StoredPreferencesFile = {
        ...prefs,
        ...(raw?.tokenOptimization ? { tokenOptimization: raw.tokenOptimization } : {}),
        ...(raw?.dashboardTheme ? { dashboardTheme: raw.dashboardTheme } : {}),
      };
      atomicWriteJson(this.filePath, toWrite);
      return prefs;
    });
  }

  loadDashboardTheme(): DashboardTheme {
    const raw = this.readRaw();
    if (
      raw?.dashboardTheme === 'helion-midnight' ||
      raw?.dashboardTheme === 'helion-light' ||
      raw?.dashboardTheme === 'graphite-slate' ||
      raw?.dashboardTheme === 'host'
    ) {
      return raw.dashboardTheme;
    }
    return 'helion-midnight';
  }

  saveDashboardTheme(theme: DashboardTheme): DashboardTheme {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      const perms = this.load();
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const toWrite: StoredPreferencesFile = {
        ...perms,
        ...(raw?.tokenOptimization ? { tokenOptimization: raw.tokenOptimization } : {}),
        dashboardTheme: theme,
      };
      atomicWriteJson(this.filePath, toWrite);
      return theme;
    });
  }

  loadTokenOptimization(): TokenOptimizationConfig {
    const raw = this.readRaw();
    const tok = raw?.tokenOptimization as Partial<TokenOptimizationConfig> | undefined;
    if (tok && typeof tok === 'object' && typeof tok.mode === 'string' && VALID_TOKEN_MODES.has(tok.mode)) {
      const defaults = createTokenOptimizationPreset(tok.mode);
      return {
        mode: tok.mode,
        modelRouting:
          typeof tok.modelRouting === 'string' && VALID_MODEL_ROUTING.has(tok.modelRouting)
            ? tok.modelRouting
            : defaults.modelRouting,
        defaultWorkflowProfile:
          typeof tok.defaultWorkflowProfile === 'string' &&
          VALID_WORKFLOW_PREFS.has(tok.defaultWorkflowProfile)
            ? tok.defaultWorkflowProfile
            : defaults.defaultWorkflowProfile,
        compactSkillBodies:
          typeof tok.compactSkillBodies === 'boolean'
            ? tok.compactSkillBodies
            : defaults.compactSkillBodies,
        autoPruneProjectSkills:
          typeof tok.autoPruneProjectSkills === 'boolean'
            ? tok.autoPruneProjectSkills
            : defaults.autoPruneProjectSkills,
        compactMcpResponses:
          typeof tok.compactMcpResponses === 'boolean'
            ? tok.compactMcpResponses
            : defaults.compactMcpResponses,
        mergeLightweightPhases:
          typeof tok.mergeLightweightPhases === 'boolean'
            ? tok.mergeLightweightPhases
            : defaults.mergeLightweightPhases,
        maxSubagentSummaryWords:
          typeof tok.maxSubagentSummaryWords === 'number' &&
          Number.isFinite(tok.maxSubagentSummaryWords) &&
          tok.maxSubagentSummaryWords > 0
            ? Math.floor(tok.maxSubagentSummaryWords)
            : defaults.maxSubagentSummaryWords,
        updatedAt: typeof tok.updatedAt === 'string' ? tok.updatedAt : defaults.updatedAt,
      };
    }
    return createTokenOptimizationPreset('balanced');
  }

  saveTokenOptimization(config: TokenOptimizationConfig): TokenOptimizationConfig {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      const perms = this.load();
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const next: TokenOptimizationConfig = {
        ...config,
        updatedAt: new Date().toISOString(),
      };
      const toWrite: StoredPreferencesFile = {
        ...perms,
        tokenOptimization: next,
        ...(raw?.dashboardTheme ? { dashboardTheme: raw.dashboardTheme } : {}),
      };
      atomicWriteJson(this.filePath, toWrite);
      return next;
    });
  }

  updateTokenOptimization(input: {
    mode?: TokenEfficiencyMode;
    modelRouting?: ModelRoutingPolicy;
    defaultWorkflowProfile?: WorkflowProfilePreference;
    compactSkillBodies?: boolean;
    autoPruneProjectSkills?: boolean;
    compactMcpResponses?: boolean;
    mergeLightweightPhases?: boolean;
    maxSubagentSummaryWords?: number;
  }): TokenOptimizationConfig {
    return withFileLock(this.filePath, () => {
      const base = input.mode
        ? createTokenOptimizationPreset(input.mode)
        : this.loadTokenOptimization();
      const merged: TokenOptimizationConfig = {
        ...base,
        ...(input.modelRouting !== undefined ? { modelRouting: input.modelRouting } : {}),
        ...(input.defaultWorkflowProfile !== undefined
          ? { defaultWorkflowProfile: input.defaultWorkflowProfile }
          : {}),
        ...(input.compactSkillBodies !== undefined
          ? { compactSkillBodies: input.compactSkillBodies }
          : {}),
        ...(input.autoPruneProjectSkills !== undefined
          ? { autoPruneProjectSkills: input.autoPruneProjectSkills }
          : {}),
        ...(input.compactMcpResponses !== undefined
          ? { compactMcpResponses: input.compactMcpResponses }
          : {}),
        ...(input.mergeLightweightPhases !== undefined
          ? { mergeLightweightPhases: input.mergeLightweightPhases }
          : {}),
        ...(input.maxSubagentSummaryWords !== undefined
          ? { maxSubagentSummaryWords: input.maxSubagentSummaryWords }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      return this.saveTokenOptimization(merged);
    });
  }

  update(input: {
    profile?: PermissionProfile;
    confirmFileOverwrites?: boolean;
    confirmPhaseCheckpoints?: boolean;
    confirmPlanSignoff?: boolean;
    confirmRiskyDependencies?: boolean;
    confirmImportedSkillScripts?: boolean;
    confirmDestructiveGit?: boolean;
    confirmSensitiveFiles?: boolean;
    confirmProductionDeploy?: boolean;
  }): PermissionPreferences {
    return withFileLock(this.filePath, () => {
      const base = input.profile ? createPermissionPreset(input.profile) : this.load();
      const merged: PermissionPreferences = {
        ...base,
        ...(input.confirmFileOverwrites !== undefined
          ? { confirmFileOverwrites: input.confirmFileOverwrites }
          : {}),
        ...(input.confirmPhaseCheckpoints !== undefined
          ? { confirmPhaseCheckpoints: input.confirmPhaseCheckpoints }
          : {}),
        ...(input.confirmPlanSignoff !== undefined
          ? { confirmPlanSignoff: input.confirmPlanSignoff }
          : {}),
        ...(input.confirmRiskyDependencies !== undefined
          ? { confirmRiskyDependencies: input.confirmRiskyDependencies }
          : {}),
        ...(input.confirmImportedSkillScripts !== undefined
          ? { confirmImportedSkillScripts: input.confirmImportedSkillScripts }
          : {}),
        ...(input.confirmDestructiveGit !== undefined
          ? { confirmDestructiveGit: input.confirmDestructiveGit }
          : {}),
        ...(input.confirmSensitiveFiles !== undefined
          ? { confirmSensitiveFiles: input.confirmSensitiveFiles }
          : {}),
        ...(input.confirmProductionDeploy !== undefined
          ? { confirmProductionDeploy: input.confirmProductionDeploy }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      return this.save(merged);
    });
  }
}
