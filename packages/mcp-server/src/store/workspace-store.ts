import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  AGENT_CATALOG,
  type AgentMessage,
  type AgentState,
  type ApprovalRequest,
  type AuditEvent,
  type Checkpoint,
  type ContextHealth,
  type ContractChangeRequest,
  type CrewTask,
  type ProjectConfig,
  type TestSpecAuditRecord,
} from '@ai-dev-crew/shared';

export const CREW_DIR_NAME = '.ai-dev-crew';

const LOCK_STALE_MS = 10_000;
const LOCK_TIMEOUT_MS = 12_000;
const RENAME_RETRY_BACKOFF_MS = [10, 20, 40, 80, 120, 200] as const;
const TRANSIENT_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));
const ACTIVE_PROCESS_LOCKS = new Set<string>();

function sleepSync(ms: number): void {
  if (ms <= 0) return;
  try {
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // synchronous fallback when Atomics.wait is unavailable
    }
  }
}

function normalizeLockKey(lockPath: string): string {
  const resolved = path.resolve(lockPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function withFileLock<T>(targetPath: string, fn: () => T): T {
  const lockPath = `${path.resolve(targetPath)}.lock`;
  const lockKey = normalizeLockKey(lockPath);

  // Reentrant within the same single-threaded Node.js process call stack
  if (ACTIVE_PROCESS_LOCKS.has(lockKey)) {
    return fn();
  }

  fs.mkdirSync(path.dirname(lockPath), { recursive: true });

  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let attempt = 0;

  while (true) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeSync(fd, `${process.pid}:${Date.now()}\n`);
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code !== 'EEXIST' && code !== 'EPERM' && code !== 'EACCES') {
        throw err;
      }

      // Recover stale lockfiles older than LOCK_STALE_MS (e.g. crashed process)
      let unlinkedStale = false;
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
          try {
            fs.unlinkSync(lockPath);
            unlinkedStale = true;
          } catch {
            // Another process may have already unlinked it
          }
        }
      } catch (statErr) {
        const statCode = (statErr as NodeJS.ErrnoException | undefined)?.code;
        // If openSync failed with EPERM/EACCES and no lockfile exists, this is a real
        // directory permission error (e.g. read-only directory), NOT a stale lockfile.
        if (code !== 'EEXIST' && statCode === 'ENOENT') {
          throw err;
        }
        // Lockfile disappeared between openSync and statSync — retry cleanly within deadline
        if (statCode === 'ENOENT') {
          unlinkedStale = true;
        }
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out acquiring file lock for ${targetPath} after ${LOCK_TIMEOUT_MS}ms`);
      }

      if (unlinkedStale) {
        attempt += 1;
        continue;
      }

      attempt += 1;
      const delayMs = Math.min(100, 5 + attempt * 5);
      sleepSync(delayMs);
    }
  }

  ACTIVE_PROCESS_LOCKS.add(lockKey);
  try {
    return fn();
  } finally {
    ACTIVE_PROCESS_LOCKS.delete(lockKey);
    try {
      fs.unlinkSync(lockPath);
    } catch {
      // Ignore if already removed
    }
  }
}

export function getCrewDir(workspacePath: string): string {
  return path.join(workspacePath, CREW_DIR_NAME);
}

export function atomicWriteText(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  let renamed = false;

  try {
    fs.writeFileSync(tmpPath, content, 'utf8');

    for (let attempt = 0; ; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        renamed = true;
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | undefined)?.code;
        if (!code || !TRANSIENT_RENAME_CODES.has(code) || attempt >= RENAME_RETRY_BACKOFF_MS.length) {
          throw err;
        }
        sleepSync(RENAME_RETRY_BACKOFF_MS[attempt]);
      }
    }
  } finally {
    if (!renamed) {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // Best-effort temp file cleanup
      }
    }
  }
}

export function atomicWriteJson(filePath: string, data: unknown): void {
  atomicWriteText(filePath, JSON.stringify(data, null, 2) + '\n');
}

export function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);

    if (Array.isArray(fallback)) {
      return (Array.isArray(parsed) ? parsed : fallback) as T;
    }
    if (fallback !== null && typeof fallback === 'object') {
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return fallback;
      }
      return parsed as T;
    }
    if (fallback === null) {
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return fallback;
      }
      return parsed as T;
    }
    if (typeof parsed !== typeof fallback) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function appendJsonl(filePath: string, entry: unknown): void {
  withFileLock(filePath, () => {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf8');
  });
}

export function readJsonl<T>(filePath: string, limit?: number): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    const sliced =
      limit !== undefined && Number.isFinite(limit) && limit > 0
        ? lines.slice(-Math.floor(limit))
        : lines;
    const result: T[] = [];
    for (const line of sliced) {
      try {
        result.push(JSON.parse(line) as T);
      } catch {
        // skip malformed lines safely
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function createInitialAgentsMap(
  catalog: readonly { id: string; isCoordinator?: boolean }[] = AGENT_CATALOG,
): Record<string, AgentState> {
  const map: Record<string, AgentState> = {};
  for (const def of catalog) {
    map[def.id] = {
      id: def.id,
      active: Boolean(def.isCoordinator),
      status: def.isCoordinator ? 'idle' : 'inactive',
      currentTaskId: null,
      currentTaskTitle: null,
      progressPercent: 0,
      completedTasks: 0,
      failedTasks: 0,
      lastConversationId: null,
      estimatedContextPercent: null,
      lastActiveAt: null,
      lastNoteSummary: null,
    };
  }
  return map;
}

export class WorkspaceStore {
  readonly workspacePath: string;
  readonly crewDir: string;

  constructor(workspacePath: string) {
    this.workspacePath = path.resolve(workspacePath);
    this.crewDir = getCrewDir(this.workspacePath);
  }

  private p(...parts: string[]): string {
    return path.join(this.crewDir, ...parts);
  }

  exists(): boolean {
    return fs.existsSync(this.p('project.json'));
  }

  ensureDirs(): void {
    fs.mkdirSync(this.p('notes'), { recursive: true });
    fs.mkdirSync(this.p('checkpoints'), { recursive: true });
  }

  getProject(): ProjectConfig | null {
    return readJsonSafe<ProjectConfig | null>(this.p('project.json'), null);
  }

  saveProject(project: ProjectConfig): void {
    const filePath = this.p('project.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      project.updatedAt = new Date().toISOString();
      atomicWriteJson(filePath, project);
    });
  }

  getTasks(): CrewTask[] {
    return readJsonSafe<CrewTask[]>(this.p('tasks.json'), []);
  }

  saveTasks(tasks: CrewTask[]): void {
    const filePath = this.p('tasks.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, tasks);
    });
  }

  getApprovals(): ApprovalRequest[] {
    return readJsonSafe<ApprovalRequest[]>(this.p('approvals.json'), []);
  }

  saveApprovals(approvals: ApprovalRequest[]): void {
    const filePath = this.p('approvals.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, approvals);
    });
  }

  getContractChanges(): ContractChangeRequest[] {
    return readJsonSafe<ContractChangeRequest[]>(this.p('contract-changes.json'), []);
  }

  saveContractChanges(changes: ContractChangeRequest[]): void {
    const filePath = this.p('contract-changes.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, changes);
    });
  }

  getTestAudits(): TestSpecAuditRecord[] {
    return readJsonSafe<TestSpecAuditRecord[]>(this.p('test-audits.json'), []);
  }

  saveTestAudits(audits: TestSpecAuditRecord[]): void {
    const filePath = this.p('test-audits.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, audits);
    });
  }

  getMessagesFilePath(): string {
    return this.p('messages.jsonl');
  }

  getMessages(limit?: number): AgentMessage[] {
    return readJsonl<AgentMessage>(this.p('messages.jsonl'), limit);
  }

  getAllMessages(): AgentMessage[] {
    return readJsonl<AgentMessage>(this.p('messages.jsonl'), 0);
  }

  appendMessage(message: AgentMessage): void {
    this.ensureDirs();
    appendJsonl(this.p('messages.jsonl'), message);
  }

  saveAllMessages(messages: AgentMessage[]): void {
    const filePath = this.p('messages.jsonl');
    withFileLock(filePath, () => {
      this.ensureDirs();
      const content =
        messages.map((m) => JSON.stringify(m)).join('\n') + (messages.length ? '\n' : '');
      atomicWriteText(filePath, content);
    });
  }

  getAuditLog(limit = 300): AuditEvent[] {
    return readJsonl<AuditEvent>(this.p('audit.jsonl'), limit);
  }

  appendAudit(event: Omit<AuditEvent, 'id' | 'timestamp'>): AuditEvent {
    this.ensureDirs();
    const full: AuditEvent = {
      id: `evt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...event,
    };
    appendJsonl(this.p('audit.jsonl'), full);
    return full;
  }

  getContextHealth(): ContextHealth {
    const project = this.getProject();
    return readJsonSafe<ContextHealth>(this.p('context-health.json'), {
      conversationId: null,
      transcriptBytes: 0,
      stepCount: 0,
      estimatedPercent: 0,
      level: 'healthy',
      rolloverMode: project?.rolloverMode ?? 'pause_and_prompt',
      metricSource: 'estimated_transcript_steps',
      updatedAt: new Date().toISOString(),
    });
  }

  saveContextHealth(health: ContextHealth): void {
    const filePath = this.p('context-health.json');
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, health);
    });
  }

  getDecisionsMarkdown(): string {
    const filePath = this.p('decisions.md');
    if (!fs.existsSync(filePath)) return '# Project Decision Log\n\n_No decisions recorded yet._\n';
    return fs.readFileSync(filePath, 'utf8');
  }

  appendDecision(title: string, decidedBy: string, rationale: string, impact: string): string {
    const filePath = this.p('decisions.md');
    return withFileLock(filePath, () => {
      this.ensureDirs();
      const timestamp = new Date().toISOString();
      if (!fs.existsSync(filePath)) {
        atomicWriteText(filePath, '# Project Decision Log\n\n');
      }
      const entry =
        `## ${title}\n` +
        `- **Timestamp**: ${timestamp}\n` +
        `- **Decided By**: ${decidedBy}\n` +
        `- **Rationale**: ${rationale}\n` +
        `- **Impact**: ${impact}\n\n`;
      fs.appendFileSync(filePath, entry, 'utf8');
      return entry;
    });
  }

  saveAgentNote(agentId: string, noteMarkdown: string): string {
    this.ensureDirs();
    const safeId = agentId.replace(/[^a-z0-9_-]/gi, '');
    const filePath = this.p('notes', `${safeId}.md`);
    withFileLock(filePath, () => {
      atomicWriteText(filePath, noteMarkdown);
    });
    return filePath;
  }

  getAllAgentNotes(): Record<string, string> {
    const dir = this.p('notes');
    const notes: Record<string, string> = {};
    if (!fs.existsSync(dir)) return notes;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.md')) {
        const agentId = file.slice(0, -3);
        notes[agentId] = fs.readFileSync(path.join(dir, file), 'utf8');
      }
    }
    return notes;
  }

  saveCheckpoint(checkpoint: Checkpoint): string {
    this.ensureDirs();
    const filePath = this.p('checkpoints', `${checkpoint.id}.json`);
    const briefPath = this.p('handoff-brief.md');
    const brief = [
      `# AI Dev Crew — Verified Handoff Brief (${checkpoint.id})`,
      '',
      `- **Reason**: ${checkpoint.reason}`,
      `- **Phase**: Phase ${checkpoint.phase}`,
      `- **Created**: ${checkpoint.createdAt}`,
      `- **Git Commit**: ${checkpoint.gitCommitSha ?? 'N/A'}`,
      `- **Safe Resume After**: ${checkpoint.safeResumeAfterIso ?? 'Immediate'}`,
      '',
      '## Completed Work Summary',
      checkpoint.completedSummary,
      '',
      '## Key Decisions',
      ...(checkpoint.keyDecisions.length
        ? checkpoint.keyDecisions.map((d) => `- ${d}`)
        : ['- None recorded']),
      '',
      `## Pending Tasks (${checkpoint.pendingTaskIds.length})`,
      checkpoint.pendingTaskIds.length ? checkpoint.pendingTaskIds.join(', ') : 'None',
      '',
      `## Pending Approvals (${checkpoint.pendingApprovalIds.length})`,
      checkpoint.pendingApprovalIds.length ? checkpoint.pendingApprovalIds.join(', ') : 'None',
      '',
      '## Next Resume Instructions',
      checkpoint.resumeInstructions,
      '',
    ].join('\n');
    withFileLock(filePath, () => {
      atomicWriteJson(filePath, checkpoint);
    });
    withFileLock(briefPath, () => {
      atomicWriteText(briefPath, brief);
    });
    return filePath;
  }

  getCheckpoints(): Checkpoint[] {
    const dir = this.p('checkpoints');
    if (!fs.existsSync(dir)) return [];
    const items: Checkpoint[] = [];
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.json')) {
        const parsed = readJsonSafe<Checkpoint | null>(path.join(dir, file), null);
        if (parsed) items.push(parsed);
      }
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }
}
