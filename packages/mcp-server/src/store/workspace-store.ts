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

export function getCrewDir(workspacePath: string): string {
  return path.join(workspacePath, CREW_DIR_NAME);
}

export function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function appendJsonl(filePath: string, entry: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf8');
}

export function readJsonl<T>(filePath: string, limit = 500): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    const sliced = limit > 0 ? lines.slice(-limit) : lines;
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
    this.ensureDirs();
    project.updatedAt = new Date().toISOString();
    atomicWriteJson(this.p('project.json'), project);
  }

  getTasks(): CrewTask[] {
    return readJsonSafe<CrewTask[]>(this.p('tasks.json'), []);
  }

  saveTasks(tasks: CrewTask[]): void {
    this.ensureDirs();
    atomicWriteJson(this.p('tasks.json'), tasks);
  }

  getApprovals(): ApprovalRequest[] {
    return readJsonSafe<ApprovalRequest[]>(this.p('approvals.json'), []);
  }

  saveApprovals(approvals: ApprovalRequest[]): void {
    this.ensureDirs();
    atomicWriteJson(this.p('approvals.json'), approvals);
  }

  getContractChanges(): ContractChangeRequest[] {
    return readJsonSafe<ContractChangeRequest[]>(this.p('contract-changes.json'), []);
  }

  saveContractChanges(changes: ContractChangeRequest[]): void {
    this.ensureDirs();
    atomicWriteJson(this.p('contract-changes.json'), changes);
  }

  getTestAudits(): TestSpecAuditRecord[] {
    return readJsonSafe<TestSpecAuditRecord[]>(this.p('test-audits.json'), []);
  }

  saveTestAudits(audits: TestSpecAuditRecord[]): void {
    this.ensureDirs();
    atomicWriteJson(this.p('test-audits.json'), audits);
  }

  getMessages(limit = 300): AgentMessage[] {
    return readJsonl<AgentMessage>(this.p('messages.jsonl'), limit);
  }

  appendMessage(message: AgentMessage): void {
    this.ensureDirs();
    appendJsonl(this.p('messages.jsonl'), message);
  }

  saveAllMessages(messages: AgentMessage[]): void {
    this.ensureDirs();
    const content = messages.map((m) => JSON.stringify(m)).join('\n') + (messages.length ? '\n' : '');
    const filePath = this.p('messages.jsonl');
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, filePath);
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
    this.ensureDirs();
    atomicWriteJson(this.p('context-health.json'), health);
  }

  getDecisionsMarkdown(): string {
    const filePath = this.p('decisions.md');
    if (!fs.existsSync(filePath)) return '# Project Decision Log\n\n_No decisions recorded yet._\n';
    return fs.readFileSync(filePath, 'utf8');
  }

  appendDecision(title: string, decidedBy: string, rationale: string, impact: string): string {
    this.ensureDirs();
    const filePath = this.p('decisions.md');
    const timestamp = new Date().toISOString();
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, '# Project Decision Log\n\n', 'utf8');
    }
    const entry =
      `## ${title}\n` +
      `- **Timestamp**: ${timestamp}\n` +
      `- **Decided By**: ${decidedBy}\n` +
      `- **Rationale**: ${rationale}\n` +
      `- **Impact**: ${impact}\n\n`;
    fs.appendFileSync(filePath, entry, 'utf8');
    return entry;
  }

  saveAgentNote(agentId: string, noteMarkdown: string): string {
    this.ensureDirs();
    const safeId = agentId.replace(/[^a-z0-9_-]/gi, '');
    const filePath = this.p('notes', `${safeId}.md`);
    fs.writeFileSync(filePath, noteMarkdown, 'utf8');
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
    atomicWriteJson(filePath, checkpoint);
    // Also write concise human-readable handoff brief for fresh-session resume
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
    fs.writeFileSync(briefPath, brief, 'utf8');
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
