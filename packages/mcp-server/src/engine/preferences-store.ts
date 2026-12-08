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
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';

interface StoredPreferencesFile extends PermissionPreferences {
  tokenOptimization?: TokenOptimizationConfig;
  dashboardTheme?: DashboardTheme;
}

export class PreferencesStore {
  private readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = path.join(path.resolve(dataDir), 'preferences.json');
  }

  private readRaw(): StoredPreferencesFile | null {
    return readJsonSafe<StoredPreferencesFile | null>(this.filePath, null);
  }

  load(): PermissionPreferences {
    const existing = this.readRaw();
    if (existing && existing.profile) {
      const { tokenOptimization: _tok, dashboardTheme: _theme, ...perms } = existing;
      const preset = createPermissionPreset(existing.profile);
      return {
        ...perms,
        confirmPlanSignoff:
          perms.confirmPlanSignoff !== undefined
            ? perms.confirmPlanSignoff
            : preset.confirmPlanSignoff,
      };
    }
    // Default to 'essential' (low-friction, prompts only for critical actions)
    return createPermissionPreset('essential');
  }

  save(prefs: PermissionPreferences): PermissionPreferences {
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
  }

  loadTokenOptimization(): TokenOptimizationConfig {
    const raw = this.readRaw();
    const tok = raw?.tokenOptimization;
    if (tok && tok.mode && tok.modelRouting) {
      return {
        ...tok,
        defaultWorkflowProfile: tok.defaultWorkflowProfile ?? 'auto',
      };
    }
    return createTokenOptimizationPreset('balanced');
  }

  saveTokenOptimization(config: TokenOptimizationConfig): TokenOptimizationConfig {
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
  }
}
