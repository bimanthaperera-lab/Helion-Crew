import fs from 'node:fs';
import path from 'node:path';
import type { GlobalProjectEntry, ProjectConfig } from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe, withFileLock } from './workspace-store.js';

export function normalizePathForCompare(p: string): string {
  const resolved = path.resolve(p);
  const root = path.parse(resolved).root;
  let normalized = resolved;
  while (
    normalized.length > root.length &&
    (normalized.endsWith('/') || normalized.endsWith('\\'))
  ) {
    normalized = normalized.slice(0, -1);
  }
  if (process.platform === 'win32') {
    normalized = normalized.toLowerCase();
  }
  return normalized;
}

export class GlobalIndexStore {
  readonly dataDir: string;
  private readonly indexPath: string;

  constructor(dataDir: string) {
    this.dataDir = path.resolve(dataDir);
    this.indexPath = path.join(this.dataDir, 'projects-index.json');
  }

  listProjects(): GlobalProjectEntry[] {
    const items = readJsonSafe<GlobalProjectEntry[]>(this.indexPath, []).filter(
      (item): item is GlobalProjectEntry =>
        item !== null &&
        typeof item === 'object' &&
        typeof item.projectId === 'string' &&
        typeof item.workspacePath === 'string',
    );
    return items.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }

  upsertProject(project: ProjectConfig): void {
    withFileLock(this.indexPath, () => {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const targetKey = normalizePathForCompare(project.workspacePath);
      const items = this.listProjects().filter(
        (p) =>
          p.projectId !== project.projectId &&
          normalizePathForCompare(p.workspacePath) !== targetKey,
      );
      items.unshift({
        projectId: project.projectId,
        name: project.name,
        workspacePath: project.workspacePath,
        workflowProfile: project.workflowProfile,
        currentPhase: project.currentPhase,
        status: project.status,
        updatedAt: project.updatedAt,
      });
      atomicWriteJson(this.indexPath, items.slice(0, 100));
    });
  }

  getLatestWorkspace(): string | null {
    const items = this.listProjects();
    return items[0]?.workspacePath ?? null;
  }
}
