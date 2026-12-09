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

export interface DependencyValidationResult {
  valid: boolean;
  missingDependencyIds: string[];
  selfDependency: boolean;
  hasCycle: boolean;
  errors: string[];
}

export type DeadlockReason =
  | 'upstream_failed'
  | 'upstream_cancelled'
  | 'upstream_blocked'
  | 'missing_dependency'
  | 'dependency_cycle';

export interface DeadlockedTaskInfo {
  task: CrewTask;
  reason: DeadlockReason;
  blockingDependencyIds: string[];
}

export function computeTaskFingerprint(phase: number, title: string, assignedAgent: string): string {
  const normalized = `${phase}|${assignedAgent.toLowerCase().trim()}|${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function detectDependencyCycle(
  tasks: CrewTask[],
  newTaskId: string,
  dependsOn: string[],
): boolean {
  if (dependsOn.includes(newTaskId)) {
    return true;
  }

  const adjacency = new Map<string, string[]>();
  for (const t of tasks) {
    adjacency.set(t.id, t.dependsOn ?? []);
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

export function validateTaskDependencies(
  tasks: CrewTask[],
  taskId: string,
  dependsOn: string[],
): DependencyValidationResult {
  const existingIds = new Set(tasks.map((t) => t.id));
  const selfDependency = dependsOn.includes(taskId);
  const missingDependencyIds = [
    ...new Set(dependsOn.filter((depId) => depId !== taskId && !existingIds.has(depId))),
  ];
  const hasCycle = detectDependencyCycle(tasks, taskId, dependsOn);

  const errors: string[] = [];
  if (selfDependency) {
    errors.push(`Task "${taskId}" cannot depend on itself.`);
  }
  if (missingDependencyIds.length > 0) {
    errors.push(`Missing dependency task ID(s): ${missingDependencyIds.join(', ')}.`);
  }
  if (hasCycle && !selfDependency) {
    errors.push(`Dependency cycle detected involving task "${taskId}".`);
  }

  return {
    valid: !selfDependency && missingDependencyIds.length === 0 && !hasCycle,
    missingDependencyIds,
    selfDependency,
    hasCycle,
    errors,
  };
}

export function findDuplicateTask(tasks: CrewTask[], fingerprint: string): CrewTask | undefined {
  return tasks.find((t) => t.fingerprint === fingerprint && t.status !== 'cancelled');
}

export function findDeadlockedTasks(tasks: CrewTask[], phaseFilter?: number): DeadlockedTaskInfo[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const deadlocked: DeadlockedTaskInfo[] = [];

  for (const task of tasks) {
    if (task.status !== 'pending') continue;
    if (phaseFilter !== undefined && task.phase !== phaseFilter) continue;

    const blockingIds = new Set<string>();
    const reasons = new Set<DeadlockReason>();
    const visited = new Set<string>();
    const stack = new Set<string>([task.id]);

    const inspectDep = (depId: string): void => {
      if (stack.has(depId)) {
        reasons.add('dependency_cycle');
        blockingIds.add(depId);
        return;
      }
      const depTask = byId.get(depId);
      if (!depTask) {
        reasons.add('missing_dependency');
        blockingIds.add(depId);
        return;
      }
      if (depTask.status === 'completed') {
        return;
      }
      if (depTask.status === 'failed') {
        reasons.add('upstream_failed');
        blockingIds.add(depId);
        return;
      }
      if (depTask.status === 'cancelled') {
        reasons.add('upstream_cancelled');
        blockingIds.add(depId);
        return;
      }
      if (depTask.status === 'blocked') {
        reasons.add('upstream_blocked');
        blockingIds.add(depId);
        return;
      }
      if (visited.has(depId)) {
        return;
      }
      visited.add(depId);
      stack.add(depId);
      for (const upstreamId of depTask.dependsOn ?? []) {
        inspectDep(upstreamId);
      }
      stack.delete(depId);
    };

    for (const depId of task.dependsOn ?? []) {
      inspectDep(depId);
    }

    if (reasons.size > 0) {
      const priorityOrder: DeadlockReason[] = [
        'dependency_cycle',
        'missing_dependency',
        'upstream_failed',
        'upstream_cancelled',
        'upstream_blocked',
      ];
      const reason = priorityOrder.find((r) => reasons.has(r)) ?? 'upstream_blocked';
      deadlocked.push({
        task,
        reason,
        blockingDependencyIds: [...blockingIds],
      });
    }
  }

  return deadlocked.sort((a, b) => {
    const pDiff = PRIORITY_WEIGHT[b.task.priority] - PRIORITY_WEIGHT[a.task.priority];
    if (pDiff !== 0) return pDiff;
    return a.task.createdAt.localeCompare(b.task.createdAt);
  });
}

export function propagateBlockedDependencies(tasks: CrewTask[]): {
  tasks: CrewTask[];
  newlyBlockedTaskIds: string[];
} {
  const deadlocked = findDeadlockedTasks(tasks);
  if (deadlocked.length === 0) {
    return { tasks: tasks.map((t) => ({ ...t })), newlyBlockedTaskIds: [] };
  }

  const byTaskId = new Map(deadlocked.map((d) => [d.task.id, d]));
  const now = new Date().toISOString();
  const newlyBlockedTaskIds: string[] = [];

  const updated = tasks.map((t) => {
    const info = byTaskId.get(t.id);
    if (!info) return { ...t };
    newlyBlockedTaskIds.push(t.id);
    return {
      ...t,
      status: 'blocked' as TaskStatus,
      lastError: `Blocked (${info.reason}): dependency ${info.blockingDependencyIds.join(', ')}`,
      updatedAt: now,
    };
  });

  return { tasks: updated, newlyBlockedTaskIds };
}

export function getReadyTasks(tasks: CrewTask[], phaseFilter?: number): CrewTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const ready = tasks.filter((task) => {
    if (task.status !== 'pending') return false;
    if (phaseFilter !== undefined && task.phase !== phaseFilter) return false;
    return (task.dependsOn ?? []).every(
      (depId) => depId !== task.id && byId.get(depId)?.status === 'completed',
    );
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

export function computeParallelBatches(
  tasks: CrewTask[],
  phaseFilter?: number,
  workspacePath?: string,
): CrewTask[][] {
  const completed = new Set<string>();
  const remaining = new Map<string, CrewTask>();

  for (const t of tasks) {
    if (t.status === 'completed') {
      completed.add(t.id);
      continue;
    }
    if (t.status === 'cancelled' || t.status === 'failed' || t.status === 'blocked') {
      continue;
    }
    if (phaseFilter !== undefined && t.phase !== phaseFilter) {
      continue;
    }
    remaining.set(t.id, t);
  }

  const batches: CrewTask[][] = [];
  const maxIterations = remaining.size + 1;

  for (let iter = 0; remaining.size > 0 && iter < maxIterations; iter += 1) {
    const eligible: CrewTask[] = [];
    for (const task of remaining.values()) {
      const depsMet = (task.dependsOn ?? []).every((d) => d !== task.id && completed.has(d));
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
    const pct = Number.isFinite(t.progressPercent)
      ? Math.min(100, Math.max(0, t.progressPercent))
      : 0;
    return acc + pct;
  }, 0);
  return Math.round(sum / active.length);
}

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}
