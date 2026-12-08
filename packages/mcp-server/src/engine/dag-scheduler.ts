import crypto from 'node:crypto';
import {
  findOwnedFileConflicts,
  type CrewTask,
  type FileLockDeferral,
  type TaskPriority,
  type TaskStatus,
} from '@ai-dev-crew/shared';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function computeTaskFingerprint(phase: number, title: string, assignedAgent: string): string {
  const normalized = `${phase}|${assignedAgent.toLowerCase().trim()}|${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function detectDependencyCycle(tasks: CrewTask[], newTaskId: string, dependsOn: string[]): boolean {
  const adjacency = new Map<string, string[]>();
  for (const t of tasks) {
    adjacency.set(t.id, t.dependsOn);
  }
  adjacency.set(newTaskId, dependsOn);

  const visited = new Set<string>();
  const stack = new Set<string>();

  function dfs(node: string): boolean {
    if (stack.has(node)) return true;
    if (visited.has(node)) return false;
    visited.add(node);
    stack.add(node);
    for (const dep of adjacency.get(node) ?? []) {
      if (dfs(dep)) return true;
    }
    stack.delete(node);
    return false;
  }

  return dfs(newTaskId);
}

export function findDuplicateTask(tasks: CrewTask[], fingerprint: string): CrewTask | undefined {
  return tasks.find((t) => t.fingerprint === fingerprint && t.status !== 'cancelled');
}

export function getReadyTasks(tasks: CrewTask[], phaseFilter?: number): CrewTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const ready = tasks.filter((task) => {
    if (task.status !== 'pending') return false;
    if (phaseFilter !== undefined && task.phase !== phaseFilter) return false;
    return task.dependsOn.every((depId) => byId.get(depId)?.status === 'completed');
  });

  return ready.sort((a, b) => {
    const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (pDiff !== 0) return pDiff;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Partitions dependency-ready tasks into a conflict-free parallel dispatch batch (`readyTasks`)
 * and tasks deferred because their `ownedFiles` overlap an already active (`in_progress`/`in_review`)
 * task or an earlier higher-priority task in the same batch.
 */
export function partitionReadyTasksByFileLocks(
  tasks: CrewTask[],
  phaseFilter?: number,
  workspacePath?: string,
): { readyTasks: CrewTask[]; deferredByFileLock: FileLockDeferral[] } {
  const depsReady = getReadyTasks(tasks, phaseFilter);
  const activeLockHolders = tasks.filter(
    (t) =>
      (t.status === 'in_progress' || t.status === 'in_review') &&
      Array.isArray(t.ownedFiles) &&
      t.ownedFiles.length > 0,
  );

  const readyTasks: CrewTask[] = [];
  const deferredByFileLock: FileLockDeferral[] = [];

  for (const candidate of depsReady) {
    const candidateFiles = candidate.ownedFiles ?? [];
    if (candidateFiles.length === 0) {
      readyTasks.push(candidate);
      continue;
    }

    // 1. Check against active in_progress / in_review tasks first
    let blockedBy: { task: CrewTask; conflicts: string[] } | null = null;
    for (const active of activeLockHolders) {
      const conflicts = findOwnedFileConflicts(
        active.ownedFiles ?? [],
        candidateFiles,
        workspacePath,
      );
      if (conflicts.length > 0) {
        blockedBy = { task: active, conflicts };
        break;
      }
    }

    // 2. Check against already-selected readyTasks in this same parallel dispatch batch
    if (!blockedBy) {
      for (const selected of readyTasks) {
        if (!selected.ownedFiles?.length) continue;
        const conflicts = findOwnedFileConflicts(
          selected.ownedFiles,
          candidateFiles,
          workspacePath,
        );
        if (conflicts.length > 0) {
          blockedBy = { task: selected, conflicts };
          break;
        }
      }
    }

    if (blockedBy) {
      deferredByFileLock.push({
        taskId: candidate.id,
        title: candidate.title,
        assignedAgent: candidate.assignedAgent,
        conflictingTaskId: blockedBy.task.id,
        conflictingAgent: blockedBy.task.assignedAgent,
        conflictingFiles: blockedBy.conflicts,
      });
    } else {
      readyTasks.push(candidate);
    }
  }

  return { readyTasks, deferredByFileLock };
}

export function computeParallelBatches(tasks: CrewTask[], workspacePath?: string): CrewTask[][] {
  const remaining = new Map(tasks.filter((t) => t.status !== 'cancelled').map((t) => [t.id, t]));
  const completed = new Set<string>();
  const batches: CrewTask[][] = [];

  for (const t of remaining.values()) {
    if (t.status === 'completed') {
      completed.add(t.id);
      remaining.delete(t.id);
    }
  }

  let guard = 0;
  while (remaining.size > 0 && guard < 100) {
    guard++;
    const eligible: CrewTask[] = [];
    for (const task of remaining.values()) {
      const depsMet = task.dependsOn.every((d) => completed.has(d) || !remaining.has(d));
      if (depsMet) eligible.push(task);
    }
    if (eligible.length === 0) break;
    eligible.sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;
      return a.createdAt.localeCompare(b.createdAt);
    });

    // Pack only file-ownership-disjoint tasks into the same parallel batch
    const batch: CrewTask[] = [];
    for (const candidate of eligible) {
      const candidateFiles = candidate.ownedFiles ?? [];
      const hasConflict =
        candidateFiles.length > 0 &&
        batch.some(
          (placed) =>
            (placed.ownedFiles?.length ?? 0) > 0 &&
            findOwnedFileConflicts(placed.ownedFiles ?? [], candidateFiles, workspacePath).length > 0,
        );
      if (!hasConflict) {
        batch.push(candidate);
      }
    }
    if (batch.length === 0) {
      batch.push(eligible[0]);
    }
    batches.push(batch);
    for (const t of batch) {
      completed.add(t.id);
      remaining.delete(t.id);
    }
  }

  return batches;
}

export function calculateOverallProgress(tasks: CrewTask[]): number {
  const active = tasks.filter((t) => t.status !== 'cancelled');
  if (active.length === 0) return 0;
  const sum = active.reduce((acc, t) => {
    if (t.status === 'completed') return acc + 100;
    return acc + t.progressPercent;
  }, 0);
  return Math.round(sum / active.length);
}

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}
