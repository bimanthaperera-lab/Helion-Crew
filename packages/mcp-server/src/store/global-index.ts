import fs from 'node:fs';
import path from 'node:path';
import type { GlobalProjectEntry, ProjectConfig } from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from './workspace-store.js';

export class GlobalIndexStore {
  readonly dataDir: string;
  private readonly indexPath: string;

  constructor(dataDir: string) {
    this.dataDir = path.resolve(dataDir);
    this.indexPath = path.join(this.dataDir, 'projects-index.json');
  }

  listProjects(): GlobalProjectEntry[] {
    const items = readJsonSafe<GlobalProjectEntry[]>(this.indexPath, []);
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  upsertProject(project: ProjectConfig): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const items = this.listProjects().filter(
      (p) => p.projectId !== project.projectId && p.workspacePath !== project.workspacePath,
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
  }

  getLatestWorkspace(): string | null {
    const items = this.listProjects();
    return items[0]?.workspacePath ?? null;
  }
}
