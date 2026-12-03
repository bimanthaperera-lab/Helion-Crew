import crypto from 'node:crypto';
import path from 'node:path';
import {
  LIFECYCLE_PHASES,
  resolveAgentId,
  type AgentDefinition,
  type AgentMessage,
  type ApprovalGateType,
  type ApprovalRequest,
  type Checkpoint,
  type ContextRolloverMode,
  type CrewTask,
  type DashboardSnapshot,
  type PermissionPreferences,
  type PermissionProfile,
  type ProjectConfig,
  type TaskPriority,
  type TaskStatus,
} from '@ai-dev-crew/shared';
import {
  WorkspaceStore,
  createInitialAgentsMap,
} from '../store/workspace-store.js';
import { GlobalIndexStore } from '../store/global-index.js';
import {
  calculateOverallProgress,
  computeParallelBatches,
  computeTaskFingerprint,
  detectDependencyCycle,
  findDuplicateTask,
  getReadyTasks,
} from '../engine/dag-scheduler.js';
import { ApprovalEngine } from '../engine/approval-engine.js';
import { MessageBus } from '../engine/message-bus.js';
import { ContextCheckpointManager } from '../engine/context-monitor.js';
import { QuotaGuard, type QuotaSummary } from '../engine/quota-guard.js';
import { SkillManager } from '../skills/skill-manager.js';
import { PreferencesStore } from '../engine/preferences-store.js';
import {
  AgentRegistryStore,
  type CreateCustomAgentInput,
  type UpdateAgentInput,
} from '../engine/agent-registry.js';

export class OrchestratorService {
  readonly globalIndex: GlobalIndexStore;
  readonly quotaGuard: QuotaGuard;
  readonly skillManager: SkillManager;
  readonly preferences: PreferencesStore;
  readonly agentRegistry: AgentRegistryStore;

  constructor(readonly dataDir: string, readonly pluginRoot?: string | null) {
    this.globalIndex = new GlobalIndexStore(dataDir);
    this.quotaGuard = new QuotaGuard(dataDir);
    this.preferences = new PreferencesStore(dataDir);
    this.agentRegistry = new AgentRegistryStore(dataDir, pluginRoot);
    this.skillManager = new SkillManager(dataDir, pluginRoot, (id) =>
      this.agentRegistry.hasAgent(id),
    );
  }

  resolveWorkspace(workspacePath?: string): string | null {
    if (workspacePath && workspacePath.trim().length > 0) {
      return path.resolve(workspacePath);
    }
    return this.globalIndex.getLatestWorkspace();
  }

  private getStore(workspacePath?: string): WorkspaceStore {
    const resolved = this.resolveWorkspace(workspacePath);
    if (!resolved) {
      throw new Error('No workspacePath provided and no active AI Dev Crew project found.');
    }
    return new WorkspaceStore(resolved);
  }

  initProject(input: {
    workspacePath: string;
    name: string;
    idea: string;
    projectType: string;
    rolloverMode?: ContextRolloverMode;
  }): ProjectConfig {
    const store = new WorkspaceStore(input.workspacePath);
    const now = new Date().toISOString();
    const phaseStatus: ProjectConfig['phaseStatus'] = {};
    for (const p of LIFECYCLE_PHASES) {
      phaseStatus[String(p.number)] = p.number === 1 ? 'in_progress' : 'pending';
    }

    const project: ProjectConfig = {
      projectId: `proj-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: input.name,
      idea: input.idea,
      projectType: input.projectType,
      workspacePath: store.workspacePath,
      currentPhase: 1,
      phaseStatus,
      status: 'active',
      rolloverMode: input.rolloverMode ?? 'pause_and_prompt',
      agents: createInitialAgentsMap(this.agentRegistry.listAgents()),
      createdAt: now,
      updatedAt: now,
    };

    store.saveProject(project);
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Initialized project "${project.name}" (${project.projectType})`,
      details: { projectId: project.projectId, workspacePath: project.workspacePath },
    });
    this.globalIndex.upsertProject(project);
    return project;
  }

  selectTeam(input: {
    workspacePath?: string;
    activeAgentIds: string[];
    rationale?: string;
  }): ProjectConfig {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const activeSet = new Set(['crew-atlas', ...input.activeAgentIds.map(resolveAgentId)]);
    for (const id of activeSet) {
      if (!this.agentRegistry.hasAgent(id)) {
        throw new Error(`Unknown agent ID: ${id}`);
      }
      if (!project.agents[id]) {
        project.agents[id] = {
          id,
          active: true,
          status: 'idle',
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
    }

    for (const [id, agent] of Object.entries(project.agents)) {
      const shouldBeActive = activeSet.has(id);
      agent.active = shouldBeActive;
      if (!shouldBeActive) {
        agent.status = 'inactive';
        agent.currentTaskId = null;
        agent.currentTaskTitle = null;
      } else if (agent.status === 'inactive') {
        agent.status = 'idle';
      }
    }

    store.saveProject(project);
    this.globalIndex.upsertProject(project);
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Selected ${activeSet.size} active agents for project`,
      details: { activeAgents: [...activeSet], rationale: input.rationale ?? null },
    });
    return project;
  }

  setPhase(input: {
    workspacePath?: string;
    phase: number;
    skipPhases?: number[];
  }): ProjectConfig {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const skipped = new Set(input.skipPhases ?? []);
    for (const p of LIFECYCLE_PHASES) {
      if (skipped.has(p.number)) {
        project.phaseStatus[String(p.number)] = 'skipped';
      } else if (p.number < input.phase && project.phaseStatus[String(p.number)] !== 'skipped') {
        project.phaseStatus[String(p.number)] = 'completed';
      } else if (p.number === input.phase) {
        project.phaseStatus[String(p.number)] = 'in_progress';
      }
    }
    project.currentPhase = input.phase;
    if (project.status !== 'waiting_approval') {
      project.status = 'active';
    }
    store.saveProject(project);
    this.globalIndex.upsertProject(project);
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Transitioned project to Phase ${input.phase}`,
      details: { phase: input.phase, skipped: [...skipped] },
    });
    return project;
  }

  createTask(input: {
    workspacePath?: string;
    phase: number;
    title: string;
    description: string;
    assignedAgent: string;
    priority?: TaskPriority;
    dependsOn?: string[];
    acceptanceCriteria?: string[];
    deliverables?: string[];
  }): { task: CrewTask; deduplicated: boolean } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');
    const resolvedAgent = resolveAgentId(input.assignedAgent);
    if (!this.agentRegistry.hasAgent(resolvedAgent)) {
      throw new Error(`Unknown agent ID: ${input.assignedAgent}`);
    }

    const tasks = store.getTasks();
    const fingerprint = computeTaskFingerprint(input.phase, input.title, resolvedAgent);
    const duplicate = findDuplicateTask(tasks, fingerprint);
    if (duplicate) {
      return { task: duplicate, deduplicated: true };
    }

    const id = `task-${String(tasks.length + 1).padStart(3, '0')}-${crypto.randomBytes(2).toString('hex')}`;
    const dependsOn = input.dependsOn ?? [];
    if (detectDependencyCycle(tasks, id, dependsOn)) {
      throw new Error(`Dependency cycle detected when creating task "${input.title}".`);
    }

    const now = new Date().toISOString();
    const task: CrewTask = {
      id,
      fingerprint,
      phase: input.phase,
      title: input.title,
      description: input.description,
      assignedAgent: resolvedAgent,
      status: 'pending',
      priority: input.priority ?? 'medium',
      dependsOn,
      acceptanceCriteria: input.acceptanceCriteria ?? [],
      deliverables: input.deliverables ?? [],
      progressPercent: 0,
      retryCount: 0,
      maxRetries: 2,
      lastError: null,
      resultSummary: null,
      reassignedFrom: [],
      createdAt: now,
      updatedAt: now,
    };

    tasks.push(task);
    store.saveTasks(tasks);

    // Ensure assigned agent is marked active
    const agent = project.agents[resolvedAgent];
    if (agent && !agent.active) {
      agent.active = true;
      agent.status = 'idle';
      store.saveProject(project);
    }

    store.appendAudit({
      category: 'task',
      agentId: 'crew-atlas',
      summary: `Created task ${task.id} (${task.title}) -> ${task.assignedAgent}`,
      details: { taskId: task.id, phase: task.phase, dependsOn },
    });
    return { task, deduplicated: false };
  }

  updateTask(input: {
    workspacePath?: string;
    taskId: string;
    status?: TaskStatus;
    progressPercent?: number;
    resultSummary?: string;
    error?: string;
    conversationId?: string;
    estimatedContextPercent?: number;
  }): CrewTask {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const tasks = store.getTasks();
    const task = tasks.find((t) => t.id === input.taskId);
    if (!task) throw new Error(`Task not found: ${input.taskId}`);

    const prevStatus = task.status;
    if (input.status) task.status = input.status;
    if (input.progressPercent !== undefined) task.progressPercent = input.progressPercent;
    if (input.status === 'completed') task.progressPercent = 100;
    if (input.resultSummary !== undefined) task.resultSummary = input.resultSummary;
    if (input.error !== undefined) task.lastError = input.error;
    task.updatedAt = new Date().toISOString();

    const agent = project.agents[task.assignedAgent];
    if (agent) {
      agent.active = true;
      agent.lastActiveAt = task.updatedAt;
      if (input.conversationId) agent.lastConversationId = input.conversationId;
      if (input.estimatedContextPercent !== undefined) {
        agent.estimatedContextPercent = input.estimatedContextPercent;
      }

      if (task.status === 'in_progress' || task.status === 'in_review') {
        agent.status = 'working';
        agent.currentTaskId = task.id;
        agent.currentTaskTitle = task.title;
        agent.progressPercent = task.progressPercent;
      } else if (task.status === 'completed') {
        if (prevStatus !== 'completed') agent.completedTasks += 1;
        agent.status = 'idle';
        agent.currentTaskId = null;
        agent.currentTaskTitle = null;
        agent.progressPercent = 100;
      } else if (task.status === 'failed') {
        if (prevStatus !== 'failed') agent.failedTasks += 1;
        agent.status = 'error';
        agent.currentTaskId = task.id;
        agent.currentTaskTitle = task.title;
      } else if (task.status === 'blocked') {
        agent.status = 'blocked';
      }
    }

    store.saveTasks(tasks);
    store.saveProject(project);
    this.globalIndex.upsertProject(project);

    store.appendAudit({
      category: task.status === 'failed' ? 'error' : 'task',
      agentId: task.assignedAgent,
      summary: `Task ${task.id} [${task.status}] (${task.progressPercent}%): ${task.title}`,
      details: {
        taskId: task.id,
        error: input.error ?? null,
        resultSummary: input.resultSummary ?? null,
      },
    });
    return task;
  }

  reassignTask(input: {
    workspacePath?: string;
    taskId: string;
    newAgentId: string;
    reason: string;
  }): { task: CrewTask; escalatedToUser: boolean } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');
    const resolvedNewAgent = resolveAgentId(input.newAgentId);
    if (!this.agentRegistry.hasAgent(resolvedNewAgent)) {
      throw new Error(`Unknown agent ID: ${input.newAgentId}`);
    }

    const tasks = store.getTasks();
    const task = tasks.find((t) => t.id === input.taskId);
    if (!task) throw new Error(`Task not found: ${input.taskId}`);

    task.retryCount += 1;
    const escalatedToUser = task.retryCount > task.maxRetries;
    const previousAgent = task.assignedAgent;
    task.reassignedFrom.push(previousAgent);
    task.assignedAgent = resolvedNewAgent;
    task.status = escalatedToUser ? 'blocked' : 'pending';
    task.lastError = input.reason;
    task.updatedAt = new Date().toISOString();

    if (project.agents[previousAgent]?.currentTaskId === task.id) {
      project.agents[previousAgent].status = 'idle';
      project.agents[previousAgent].currentTaskId = null;
      project.agents[previousAgent].currentTaskTitle = null;
    }
    if (project.agents[resolvedNewAgent]) {
      project.agents[resolvedNewAgent].active = true;
      if (project.agents[resolvedNewAgent].status === 'inactive') {
        project.agents[resolvedNewAgent].status = 'idle';
      }
    }

    store.saveTasks(tasks);
    store.saveProject(project);
    store.appendAudit({
      category: 'task',
      agentId: 'crew-atlas',
      summary: escalatedToUser
        ? `Task ${task.id} exceeded max retries (${task.maxRetries}) — escalated to user`
        : `Reassigned task ${task.id} from ${previousAgent} to ${resolvedNewAgent} (retry ${task.retryCount}/${task.maxRetries})`,
      details: { reason: input.reason, previousAgent, newAgentId: resolvedNewAgent },
    });

    return { task, escalatedToUser };
  }

  getReadyTasks(workspacePath?: string, phaseFilter?: number): {
    readyTasks: CrewTask[];
    parallelBatches: CrewTask[][];
    overallProgressPercent: number;
  } {
    const store = this.getStore(workspacePath);
    const tasks = store.getTasks();
    return {
      readyTasks: getReadyTasks(tasks, phaseFilter),
      parallelBatches: computeParallelBatches(tasks),
      overallProgressPercent: calculateOverallProgress(tasks),
    };
  }

  requestApproval(input: {
    workspacePath?: string;
    gateType: ApprovalGateType;
    phase: number;
    requestedBy: string;
    action: string;
    rationale: string;
    expectedImpact: string;
    affectedTargets?: string[];
  }): ApprovalRequest {
    const store = this.getStore(input.workspacePath);
    const engine = new ApprovalEngine(store);
    const req = engine.requestApproval(input);
    const project = store.getProject();
    if (project) this.globalIndex.upsertProject(project);
    return req;
  }

  resolveApproval(input: {
    workspacePath?: string;
    approvalId: string;
    decision: 'approved' | 'rejected';
    userComment?: string;
  }): ApprovalRequest {
    const store = this.getStore(input.workspacePath);
    const engine = new ApprovalEngine(store);
    const res = engine.resolveApproval(input.approvalId, input.decision, input.userComment);
    const project = store.getProject();
    if (project) this.globalIndex.upsertProject(project);
    return res;
  }

  checkApproval(workspacePath: string | undefined, gateType: ApprovalGateType, phase?: number): {
    approved: boolean;
    pending: ApprovalRequest[];
  } {
    const store = this.getStore(workspacePath);
    const engine = new ApprovalEngine(store);
    return {
      approved: engine.hasApprovedGate(gateType, phase),
      pending: engine.listPending().filter((p) => p.gateType === gateType),
    };
  }

  postMessage(input: {
    workspacePath?: string;
    fromAgent: string;
    toAgent: string;
    subject: string;
    body: string;
    kind: AgentMessage['kind'];
    taskId?: string | null;
  }): AgentMessage {
    const store = this.getStore(input.workspacePath);
    return new MessageBus(store).post(input);
  }

  readInbox(workspacePath: string | undefined, agentId: string, markRead = true): AgentMessage[] {
    const store = this.getStore(workspacePath);
    return new MessageBus(store).readInbox(agentId, markRead);
  }

  saveAgentNote(workspacePath: string | undefined, agentId: string, noteMarkdown: string): string {
    const store = this.getStore(workspacePath);
    const notePath = store.saveAgentNote(agentId, noteMarkdown);
    const project = store.getProject();
    if (project && project.agents[agentId]) {
      project.agents[agentId].lastNoteSummary = noteMarkdown.slice(0, 180).replace(/\s+/g, ' ').trim();
      project.agents[agentId].lastActiveAt = new Date().toISOString();
      store.saveProject(project);
    }
    return notePath;
  }

  logDecision(input: {
    workspacePath?: string;
    title: string;
    decidedBy: string;
    rationale: string;
    impact: string;
  }): string {
    const store = this.getStore(input.workspacePath);
    const entry = store.appendDecision(input.title, input.decidedBy, input.rationale, input.impact);
    store.appendAudit({
      category: 'lifecycle',
      agentId: input.decidedBy,
      summary: `Logged decision: ${input.title}`,
    });
    return entry;
  }

  createCheckpoint(input: {
    workspacePath?: string;
    reason: Checkpoint['reason'];
    completedSummary: string;
    keyDecisions?: string[];
    resumeInstructions: string;
  }): Checkpoint {
    const store = this.getStore(input.workspacePath);
    const quota = this.quotaGuard.getSummary();
    const mgr = new ContextCheckpointManager(store);
    const cp = mgr.createCheckpoint({
      ...input,
      safeResumeAfterIso:
        input.reason === 'quota_5h_safe_stop' ? quota.safeResumeAfterIso : null,
    });
    if (input.reason === 'quota_5h_safe_stop') {
      this.quotaGuard.markSafeStopCompleted(cp.id);
    }
    const project = store.getProject();
    if (project) this.globalIndex.upsertProject(project);
    return cp;
  }

  setRolloverMode(workspacePath: string | undefined, mode: ContextRolloverMode): ProjectConfig {
    const store = this.getStore(workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');
    project.rolloverMode = mode;
    store.saveProject(project);
    const health = store.getContextHealth();
    health.rolloverMode = mode;
    store.saveContextHealth(health);
    store.appendAudit({
      category: 'context',
      agentId: 'crew-atlas',
      summary: `Updated context rollover mode to "${mode}"`,
    });
    return project;
  }

  getQuotaStatus(): QuotaSummary {
    return this.quotaGuard.getSummary();
  }

  configureQuota(options: {
    resetWindowNow?: boolean;
    windowStartIso?: string;
    softWarningMinutes?: number;
    hardStopMinutes?: number;
  }): QuotaSummary {
    return this.quotaGuard.configure(options);
  }

  getPermissionPreferences(): PermissionPreferences {
    return this.preferences.load();
  }

  setPermissionPreferences(input: {
    profile?: PermissionProfile;
    confirmFileOverwrites?: boolean;
    confirmPhaseCheckpoints?: boolean;
    confirmRiskyDependencies?: boolean;
    confirmImportedSkillScripts?: boolean;
    confirmDestructiveGit?: boolean;
    confirmSensitiveFiles?: boolean;
    confirmProductionDeploy?: boolean;
  }): PermissionPreferences {
    return this.preferences.update(input);
  }

  listAgents(): AgentDefinition[] {
    return this.agentRegistry.listAgents();
  }

  createAgent(
    input: CreateCustomAgentInput & { workspacePath?: string; activateInProject?: boolean },
  ): AgentDefinition {
    const created = this.agentRegistry.createAgent(input);
    const resolved = this.resolveWorkspace(input.workspacePath);
    if (resolved) {
      const store = new WorkspaceStore(resolved);
      const project = store.getProject();
      if (project) {
        project.agents[created.id] = {
          id: created.id,
          active: input.activateInProject ?? true,
          status: input.activateInProject === false ? 'inactive' : 'idle',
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
        store.saveProject(project);
        store.appendAudit({
          category: 'lifecycle',
          agentId: created.id,
          summary: `Created custom agent "${created.name}" (${created.role}) [${created.id}]`,
        });
      }
    }
    return created;
  }

  updateAgent(input: UpdateAgentInput & { workspacePath?: string }): AgentDefinition {
    const updated = this.agentRegistry.updateAgent(input);
    const resolved = this.resolveWorkspace(input.workspacePath);
    if (resolved) {
      const store = new WorkspaceStore(resolved);
      if (store.exists()) {
        store.appendAudit({
          category: 'lifecycle',
          agentId: updated.id,
          summary: `Updated agent "${updated.id}" -> ${updated.name} (${updated.role})`,
        });
      }
    }
    return updated;
  }

  deleteAgent(agentId: string, workspacePath?: string): boolean {
    const deleted = this.agentRegistry.deleteAgent(agentId);
    const resolved = this.resolveWorkspace(workspacePath);
    if (deleted && resolved) {
      const store = new WorkspaceStore(resolved);
      const project = store.getProject();
      if (project && project.agents[agentId]) {
        delete project.agents[agentId];
        store.saveProject(project);
        store.appendAudit({
          category: 'lifecycle',
          agentId: 'crew-atlas',
          summary: `Removed custom agent ${agentId}`,
        });
      }
    }
    return deleted;
  }

  getDashboardSnapshot(workspacePath?: string): DashboardSnapshot {
    const projectsIndex = this.globalIndex.listProjects();
    const resolved = this.resolveWorkspace(workspacePath);
    const quotaState = this.quotaGuard.load();
    const skillsReport = this.skillManager.getReport();
    const permissionPreferences = this.preferences.load();
    const agentCatalog = this.agentRegistry.listAgents();

    if (!resolved) {
      return {
        project: null,
        projectsIndex,
        tasks: [],
        approvals: [],
        messages: [],
        auditLog: [],
        checkpoints: [],
        contextHealth: {
          conversationId: null,
          transcriptBytes: 0,
          stepCount: 0,
          estimatedPercent: 0,
          level: 'healthy',
          rolloverMode: 'pause_and_prompt',
          metricSource: 'estimated_transcript_steps',
          updatedAt: new Date().toISOString(),
        },
        quotaState,
        decisionsMarkdown: '',
        agentNotes: {},
        skillsReport,
        permissionPreferences,
        agentCatalog,
      };
    }

    const store = new WorkspaceStore(resolved);
    return {
      project: store.getProject(),
      projectsIndex,
      tasks: store.getTasks(),
      approvals: store.getApprovals(),
      messages: store.getMessages(200),
      auditLog: store.getAuditLog(200),
      checkpoints: store.getCheckpoints(),
      contextHealth: store.getContextHealth(),
      quotaState,
      decisionsMarkdown: store.getDecisionsMarkdown(),
      agentNotes: store.getAllAgentNotes(),
      skillsReport,
      permissionPreferences,
      agentCatalog,
    };
  }
}
