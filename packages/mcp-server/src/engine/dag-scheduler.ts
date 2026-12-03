import crypto from 'node:crypto';
import type { CrewTask, TaskPriority, TaskStatus } from '@ai-dev-crew/shared';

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

export function computeParallelBatches(tasks: CrewTask[]): CrewTask[][] {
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
    const batch: CrewTask[] = [];
    for (const task of remaining.values()) {
      const depsMet = task.dependsOn.every((d) => completed.has(d) || !remaining.has(d));
      if (depsMet) batch.push(task);
    }
    if (batch.length === 0) break;
    batch.sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);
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
