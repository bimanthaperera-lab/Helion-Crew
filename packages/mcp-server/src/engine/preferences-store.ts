import fs from 'node:fs';
import path from 'node:path';
import {
  createPermissionPreset,
  type PermissionPreferences,
  type PermissionProfile,
} from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';

export class PreferencesStore {
  private readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = path.join(path.resolve(dataDir), 'preferences.json');
  }

  load(): PermissionPreferences {
    const existing = readJsonSafe<PermissionPreferences | null>(this.filePath, null);
    if (existing && existing.profile) {
      return existing;
    }
    // Default to 'essential' (low-friction, prompts only for critical actions)
    return createPermissionPreset('essential');
  }

  save(prefs: PermissionPreferences): PermissionPreferences {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    prefs.updatedAt = new Date().toISOString();
    atomicWriteJson(this.filePath, prefs);
    return prefs;
  }

  update(input: {
    profile?: PermissionProfile;
    confirmFileOverwrites?: boolean;
    confirmPhaseCheckpoints?: boolean;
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
