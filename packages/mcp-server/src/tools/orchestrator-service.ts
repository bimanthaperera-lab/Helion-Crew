import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ANTIGRAVITY_MODEL_TIERS,
  LIFECYCLE_PHASES,
  WORKFLOW_PROFILES,
  formatStructuredHandoff,
  normalizeOwnedFilePath,
  resolveAgentId,
  validateStructuredHandoffText,
  type AgentDefinition,
  type AgentMessage,
  type ApprovalGateType,
  type ApprovalRequest,
  type Checkpoint,
  type CircuitBreakerAction,
  type ContextHealth,
  type ContextRolloverMode,
  type ContractChangeRequest,
  type ContractChangeStatus,
  type CrewTask,
  type DashboardSnapshot,
  type DashboardTheme,
  type FileLockDeferral,
  type ModelRoutingPolicy,
  type NewProjectLaunchResult,
  type PermissionPreferences,
  type PermissionProfile,
  type PhaseReviewRecord,
  type ProjectAgentUsageItem,
  type ProjectConfig,
  type ProjectUsageSummary,
  type ReviewVerdict,
  type RuntimeModelTier,
  type StructuredHandoff,
  type TaskComplexity,
  type TaskPriority,
  type TaskStatus,
  type TestSpecAuditRecord,
  type TestSpecAuditVerdict,
  type TokenEfficiencyMode,
  type TokenOptimizationConfig,
  type TokenSavingsSummary,
  type WorkflowProfile,
  type WorkflowProfilePreference,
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
  findDuplicateTask,
  partitionReadyTasksByFileLocks,
  validateTaskDependencies,
} from '../engine/dag-scheduler.js';
import { ApprovalEngine } from '../engine/approval-engine.js';
import { MessageBus } from '../engine/message-bus.js';
import { ContextCheckpointManager } from '../engine/context-monitor.js';
import { QuotaGuard, type QuotaSummary } from '../engine/quota-guard.js';
import { SkillManager } from '../skills/skill-manager.js';
import { PreferencesStore } from '../engine/preferences-store.js';
import {
  classifyProjectWorkflowProfile,
  classifyTaskComplexity,
  computeAgentTokenMetrics,
  computeTokenSavingsSummary,
  getFastTrackPhasePlan,
  readConversationTranscriptTokens,
  recommendEscalatedModelForTask,
  recommendModelForTask,
} from '../engine/token-optimizer.js';
import {
  AgentRegistryStore,
  type CreateCustomAgentInput,
  type UpdateAgentInput,
} from '../engine/agent-registry.js';
import { scanWorkspaceForBrownfield } from '../engine/repo-recon.js';

const STALE_CREW_STATE_ENTRIES = [
  'tasks.json',
  'approvals.json',
  'checkpoints.json',
  'messages.jsonl',
  'audit.jsonl',
  'contract-changes.json',
  'test-audits.json',
  'decisions.md',
  'decisions.json',
  'context-health.json',
  'handoff-brief.md',
  'notes',
  'checkpoints',
] as const;

function normalizePathForCompare(p: string): string {
  const resolved = path.resolve(p);
  const parsedRoot = path.parse(resolved).root;
  const trimmed =
    resolved.length > parsedRoot.length ? resolved.replace(/[\\/]+$/, '') : resolved;
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

function cleanStaleCrewState(crewDir: string): void {
  if (!fs.existsSync(crewDir)) return;
  for (const entry of STALE_CREW_STATE_ENTRIES) {
    fs.rmSync(path.join(crewDir, entry), { recursive: true, force: true });
  }
}

export class OrchestratorService {
  readonly globalIndex: GlobalIndexStore;
  readonly quotaGuard: QuotaGuard;
  readonly skillManager: SkillManager;
  readonly preferences: PreferencesStore;
  readonly agentRegistry: AgentRegistryStore;

  constructor(
    readonly dataDir: string,
    readonly pluginRoot?: string | null,
    readonly brainDir?: string,
  ) {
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
    workflowProfile?: WorkflowProfilePreference;
    rolloverMode?: ContextRolloverMode;
  }): ProjectConfig {
    const store = new WorkspaceStore(input.workspacePath);
    // Clean any stale runtime artifacts from a previous project in this folder so the new project starts fresh
    cleanStaleCrewState(store.crewDir);
    const now = new Date().toISOString();
    const tokConfig = this.preferences.loadTokenOptimization();
    const classification = classifyProjectWorkflowProfile({
      name: input.name,
      idea: input.idea,
      projectType: input.projectType,
      explicitProfile: input.workflowProfile,
      defaultPreference: tokConfig.defaultWorkflowProfile,
      tokenMode: tokConfig.mode,
    });
    const profileInfo = WORKFLOW_PROFILES[classification.workflowProfile];
    const skippedSet = new Set<number>(profileInfo.skippedPhases);
    const initialPhase = profileInfo.activePhases[0] ?? 1;

    const phaseStatus: ProjectConfig['phaseStatus'] = {};
    for (const p of LIFECYCLE_PHASES) {
      if (skippedSet.has(p.number)) {
        phaseStatus[String(p.number)] = 'skipped';
      } else if (p.number === initialPhase) {
        phaseStatus[String(p.number)] = 'in_progress';
      } else {
        phaseStatus[String(p.number)] = 'pending';
      }
    }

    const repoRecon = scanWorkspaceForBrownfield(store.workspacePath);
    const project: ProjectConfig = {
      projectId: `proj-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: input.name,
      idea: input.idea,
      projectType: input.projectType,
      projectMode: repoRecon.projectMode,
      repoRecon,
      workflowProfile: classification.workflowProfile,
      workspacePath: store.workspacePath,
      currentPhase: initialPhase,
      phaseStatus,
      status: 'active',
      rolloverMode: input.rolloverMode ?? 'pause_and_prompt',
      agents: createInitialAgentsMap(this.agentRegistry.listAgents()),
      createdAt: now,
      updatedAt: now,
    };

    store.saveProject(project);
    // Guarantee every newly initialized project starts with a clean, isolated context-health state
    store.saveContextHealth({
      conversationId: null,
      transcriptBytes: 0,
      stepCount: 0,
      estimatedPercent: 0,
      level: 'healthy',
      rolloverMode: project.rolloverMode,
      metricSource: 'estimated_transcript_steps',
      updatedAt: now,
    });
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Initialized project "${project.name}" (${project.projectType}) — ${profileInfo.shortBadge} [P${profileInfo.activePhases.join(', P')}]`,
      details: {
        projectId: project.projectId,
        workspacePath: project.workspacePath,
        workflowProfile: classification.workflowProfile,
        classificationSource: classification.source,
        classificationReason: classification.reason,
      },
    });
    this.globalIndex.upsertProject(project);
    return project;
  }

  getDefaultProjectsRoot(): string {
    return path.join(os.homedir(), '.gemini', 'antigravity', 'scratch');
  }

  private slugifyProjectName(name: string): string {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return slug || `helion-project-${crypto.randomBytes(2).toString('hex')}`;
  }

  buildProjectKickoffPrompt(project: ProjectConfig): string {
    const profileInfo = WORKFLOW_PROFILES[project.workflowProfile ?? 'standard'];
    const brownfieldLine =
      project.projectMode === 'brownfield'
        ? `Mode: Brownfield existing repo (${project.repoRecon?.detectedStacks.join(', ') || 'existing files detected'}). Run **Phase 0: Repo Recon** first (map folder conventions, auth/DB patterns & blast radius into \`docs/00-repo-recon.md\` and call \`crew_record_repo_recon\`) before planning/coding.`
        : null;
    return [
      `Start a new Helion Crew project "${project.name}" (${project.projectType}, ${profileInfo.shortBadge} tier).`,
      `Workspace: ${project.workspacePath}`,
      `Goal: ${project.idea}`,
      ...(brownfieldLine ? [brownfieldLine] : []),
      '',
      `Load the \`atlas-orchestrator\` skill, open the already-initialized Helion Crew workspace at "${project.workspacePath}" (call \`crew_get_resume_state\` and \`crew_open_dashboard\`), select the leanest needed specialists via \`crew_select_team\`, and begin Phase ${project.currentPhase} following our Adaptive Workflow Tiers, Strict Test-First TDD, and Adversarial Review gates.`,
    ].join('\n');
  }

  recordRepoRecon(input: {
    workspacePath?: string;
    reconDocPath?: string;
    conventionsNotes: string;
    blastRadiusNotes: string;
    recordedBy?: string;
  }): ProjectConfig {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const baseRecon = project.repoRecon ?? scanWorkspaceForBrownfield(store.workspacePath);
    const reconDocPath = input.reconDocPath?.trim() || 'docs/00-repo-recon.md';
    const recordedBy = resolveAgentId(input.recordedBy ?? 'crew-architect');
    project.projectMode = baseRecon.projectMode;
    project.repoRecon = {
      ...baseRecon,
      reconDocPath,
      reconCompleted: true,
      conventionsNotes: input.conventionsNotes.trim(),
      blastRadiusNotes: input.blastRadiusNotes.trim(),
      scannedAt: new Date().toISOString(),
    };

    store.saveProject(project);
    this.globalIndex.upsertProject(project);
    store.appendDecision(
      `Phase 0 Repo Recon Completed (${reconDocPath})`,
      recordedBy,
      input.conventionsNotes.trim(),
      `Blast radius: ${input.blastRadiusNotes.trim()}`,
    );
    store.appendAudit({
      category: 'lifecycle',
      agentId: recordedBy,
      summary: `Completed Phase 0 Repo Recon (${reconDocPath}) for ${project.projectMode} workspace`,
      details: {
        projectMode: project.projectMode,
        reconDocPath,
        detectedStacks: project.repoRecon.detectedStacks,
      },
    });
    return project;
  }

  linkProjectConversation(workspacePath: string, conversationId: string): boolean {
    const trimmed = conversationId.trim();
    if (!trimmed) return false;
    const store = this.getStore(workspacePath);
    const project = store.getProject();
    if (!project) return false;

    const now = new Date().toISOString();
    const health = store.getContextHealth();
    const isNewHealthConversation = health.conversationId !== trimmed;
    const liveTranscript = readConversationTranscriptTokens(trimmed, this.brainDir);
    const atlas = project.agents['crew-atlas'];
    const atlasWindowTokens =
      ANTIGRAVITY_MODEL_TIERS[atlas?.activeModelTierKey ?? 'user_selected']
        ?.defaultContextWindowTokens ?? 200_000;
    const freshBytes = liveTranscript?.bytes ?? 0;
    const freshTokens = liveTranscript?.estimatedTokens ?? 0;
    const freshPct =
      liveTranscript && atlasWindowTokens > 0
        ? Math.min(100, Math.round((freshTokens / atlasWindowTokens) * 100))
        : 0;
    const freshLevel: ContextHealth['level'] =
      freshPct >= 82 ? 'critical' : freshPct >= 70 ? 'warning' : 'healthy';

    if (isNewHealthConversation) {
      // Reset stale transcript/step/percent metrics so the previous conversation never bleeds into the new one
      store.saveContextHealth({
        conversationId: trimmed,
        transcriptBytes: freshBytes,
        stepCount: 0,
        estimatedPercent: freshPct,
        level: freshLevel,
        rolloverMode: project.rolloverMode ?? health.rolloverMode,
        metricSource: 'estimated_transcript_steps',
        updatedAt: now,
      });
    } else {
      store.saveContextHealth({
        ...health,
        conversationId: trimmed,
        updatedAt: now,
      });
    }

    if (atlas) {
      const isNewAgentConversation = atlas.lastConversationId !== trimmed;
      atlas.lastConversationId = trimmed;
      atlas.lastActiveAt = now;
      if (isNewAgentConversation) {
        if (liveTranscript) {
          atlas.transcriptBytes = liveTranscript.bytes;
          atlas.estimatedTokensUsed = liveTranscript.estimatedTokens;
          atlas.tokenMetricSource = 'transcript';
          atlas.contextWindowTokens = atlasWindowTokens;
          atlas.estimatedContextPercent = freshPct;
        } else {
          atlas.transcriptBytes = 0;
          atlas.estimatedTokensUsed = 0;
          atlas.tokenMetricSource = 'estimated';
          atlas.estimatedContextPercent = 0;
        }
      }
      store.saveProject(project);
    }
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Linked fresh conversation (${trimmed.slice(0, 12)}) to project "${project.name}"`,
      details: { conversationId: trimmed },
    });
    return true;
  }

  async startNewProject(input: {
    name: string;
    idea: string;
    projectType?: string;
    workflowProfile?: WorkflowProfilePreference;
    workspacePath?: string;
    rolloverMode?: ContextRolloverMode;
    launchViaLanguageServer?: boolean;
  }): Promise<NewProjectLaunchResult> {
    const cleanName = input.name.trim();
    const cleanIdea = input.idea.trim();
    if (!cleanName) throw new Error('Project name is required.');
    if (!cleanIdea) throw new Error('Project idea / prompt is required.');

    let resolvedWorkspace: string;
    if (input.workspacePath && input.workspacePath.trim().length > 0) {
      resolvedWorkspace = path.resolve(input.workspacePath.trim());
    } else {
      const root = this.getDefaultProjectsRoot();
      const baseSlug = this.slugifyProjectName(cleanName);
      let candidate = path.join(root, baseSlug);
      if (new WorkspaceStore(candidate).exists()) {
        candidate = path.join(root, `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`);
      }
      resolvedWorkspace = path.resolve(candidate);
    }

    fs.mkdirSync(resolvedWorkspace, { recursive: true });

    const project = this.initProject({
      workspacePath: resolvedWorkspace,
      name: cleanName,
      idea: cleanIdea,
      projectType: input.projectType?.trim() || 'fullstack-web',
      workflowProfile: input.workflowProfile ?? 'auto',
      rolloverMode: input.rolloverMode,
    });

    const kickoffPrompt = this.buildProjectKickoffPrompt(project);

    if (input.launchViaLanguageServer) {
      const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
      const csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
      if (lsAddr && csrfToken) {
        try {
          const endpoint = `http://${lsAddr}/product.v1.ConversationService/CreateConversation`;
          const body: Record<string, unknown> = {
            title: cleanName,
            tags: ['helion-crew'],
            prompt: [{ text: kickoffPrompt }],
          };
          const projectIdEnv = process.env.ANTIGRAVITY_PROJECT_ID?.trim();
          if (projectIdEnv) {
            body.projectId = projectIdEnv;
          }
          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Connect-Protocol-Version': '1',
              'x-antigravity-csrf-token': csrfToken,
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(6000),
          });
          if (resp.ok) {
            const parsed = (await resp.json()) as { conversation?: { id?: string } };
            const convId = parsed?.conversation?.id ?? null;
            if (convId) {
              this.linkProjectConversation(project.workspacePath, convId);
            }
            return {
              project,
              workspacePath: project.workspacePath,
              kickoffPrompt,
              launchedVia: 'language_server',
              conversationId: convId,
              launchNote: `Started "${project.name}" in a new Antigravity conversation${convId ? ` (${convId.slice(0, 8)})` : ''}.`,
            };
          }
        } catch {
          // Fall through cleanly to manual kickoff prompt handoff
        }
      }
    }

    return {
      project,
      workspacePath: project.workspacePath,
      kickoffPrompt,
      launchedVia: 'manual',
      conversationId: null,
      launchNote: `Workspace initialized at ${project.workspacePath}. Ready to launch in a new conversation.`,
    };
  }

  setWorkflowProfile(input: {
    workspacePath?: string;
    workflowProfile: WorkflowProfile;
  }): ProjectConfig {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const prevProfile = project.workflowProfile ?? 'standard';
    const profileInfo = WORKFLOW_PROFILES[input.workflowProfile];
    const skippedSet = new Set<number>(profileInfo.skippedPhases);

    for (const p of LIFECYCLE_PHASES) {
      const key = String(p.number);
      const current = project.phaseStatus[key];
      if (current === 'completed') continue;
      if (skippedSet.has(p.number)) {
        project.phaseStatus[key] = 'skipped';
      } else if (current === 'skipped') {
        project.phaseStatus[key] = 'pending';
      }
    }

    if (project.phaseStatus[String(project.currentPhase)] === 'skipped') {
      const nextActive =
        profileInfo.activePhases.find(
          (pNum) => project.phaseStatus[String(pNum)] !== 'completed',
        ) ?? profileInfo.activePhases[profileInfo.activePhases.length - 1] ?? 6;
      project.currentPhase = nextActive;
      if (project.phaseStatus[String(nextActive)] !== 'completed') {
        project.phaseStatus[String(nextActive)] = 'in_progress';
      }
    }

    project.workflowProfile = input.workflowProfile;
    store.saveProject(project);
    this.globalIndex.upsertProject(project);
    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Switched workflow profile: ${prevProfile} -> ${input.workflowProfile} (${profileInfo.shortBadge})`,
      details: {
        previousProfile: prevProfile,
        workflowProfile: input.workflowProfile,
        activePhases: profileInfo.activePhases,
        currentPhase: project.currentPhase,
      },
    });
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

    const tokConfig = this.preferences.loadTokenOptimization();
    let prunedCount = 0;
    if (tokConfig.autoPruneProjectSkills && tokConfig.mode !== 'max_quality') {
      const sync = this.skillManager.syncSkillsForProject({
        projectType: project.projectType,
        activeAgentIds: [...activeSet],
        ideaText: project.idea,
      });
      prunedCount = sync.autoDisabledIds.length;
    }

    store.appendAudit({
      category: 'lifecycle',
      agentId: 'crew-atlas',
      summary: `Selected ${activeSet.size} active agents for project${prunedCount > 0 ? ` (auto-pruned ${prunedCount} unrelated stack skill(s))` : ''}`,
      details: { activeAgents: [...activeSet], rationale: input.rationale ?? null, prunedCount },
    });
    return project;
  }

  setPhase(input: {
    workspacePath?: string;
    phase: number;
    skipPhases?: number[];
    bypassReviewGate?: boolean;
    bypassPlanGate?: boolean;
  }): ProjectConfig {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    // Batch 2 #6: Single Pre-Code Product Alignment Sign-Off Gate on standard/enterprise tiers
    const prefs = this.preferences.load();
    const isPlannedTier =
      project.workflowProfile === 'standard' || project.workflowProfile === 'enterprise';
    if (
      prefs.confirmPlanSignoff &&
      isPlannedTier &&
      !input.bypassPlanGate &&
      project.currentPhase < 6 &&
      input.phase >= 6
    ) {
      const approvalEngine = new ApprovalEngine(store);
      const hasPlanApproval =
        approvalEngine.hasApprovedGate('plan_signoff') ||
        (approvalEngine.hasApprovedGate('final_requirements') &&
          approvalEngine.hasApprovedGate('architecture'));
      const hasPendingOrRejectedPlan = store
        .getApprovals()
        .some((a) => a.gateType === 'plan_signoff' && a.status !== 'approved');
      if (!hasPlanApproval && (project.currentPhase >= 2 || hasPendingOrRejectedPlan)) {
        throw new Error(
          `Cannot advance to Phase ${input.phase} (Implementation) on "${project.workflowProfile}" workflow without user product alignment sign-off (plan_signoff). Call crew_request_approval(gateType="plan_signoff", ...) summarizing Spec, Architecture, and UI flows and obtain explicit approval via crew_resolve_approval first (or disable confirmPlanSignoff / switch to autonomous profile).`,
        );
      }
    }

    const skipped = new Set(input.skipPhases ?? []);
    const activeAgentsCount = Object.values(project.agents).filter((a) => a.active).length;
    const fastTrack = getFastTrackPhasePlan({
      projectType: project.projectType,
      activeAgentsCount,
      config: this.getTokenOptimizationConfig(),
      workflowProfile: project.workflowProfile,
    });
    const requiredReviewerPhases = new Set(fastTrack.reviewerPhases);

    // Validate skipPhases to prevent invalid transitions or bypassing required reviewer gates
    if (skipped.has(input.phase)) {
      throw new Error(
        `Invalid skipPhases: cannot skip target Phase ${input.phase} while transitioning to it.`,
      );
    }
    for (const skipPhase of skipped) {
      if (project.phaseStatus[String(skipPhase)] === 'completed') {
        throw new Error(
          `Invalid skipPhases: Phase ${skipPhase} is already completed and cannot be skipped.`,
        );
      }
      if (
        !input.bypassReviewGate &&
        requiredReviewerPhases.has(skipPhase) &&
        project.phaseStatus[String(skipPhase)] !== 'skipped'
      ) {
        throw new Error(
          `Cannot skip required reviewer Phase ${skipPhase} via skipPhases without bypassReviewGate. Complete crew-security adversarial review for Phase ${skipPhase} before advancing.`,
        );
      }
    }

    // Enforce crew-security adversarial PASS gate when advancing forward past an active reviewer phase
    const reviewerActive = Boolean(project.agents['crew-security']?.active);
    if (reviewerActive && !input.bypassReviewGate && input.phase > project.currentPhase) {
      const tasks = store.getTasks();
      for (let pNum = project.currentPhase; pNum < input.phase; pNum++) {
        if (skipped.has(pNum) || project.phaseStatus[String(pNum)] === 'skipped') continue;
        if (!requiredReviewerPhases.has(pNum)) continue;

        const review = project.phaseReviews?.[String(pNum)];
        const reviewerValid =
          Boolean(review) && resolveAgentId(review!.reviewerAgent) === 'crew-security';
        const rejectedTasks = tasks.filter(
          (t) => t.phase === pNum && t.reviewVerdict === 'REJECT',
        );

        if (review?.verdict !== 'PASS' || !reviewerValid) {
          const currentState = review
            ? !reviewerValid
              ? `${review.verdict} by unauthorized reviewer ${review.reviewerAgent} (attempt #${review.attempts})`
              : `${review.verdict} (attempt #${review.attempts})`
            : 'NOT_REVIEWED';
          const rejectedSuffix =
            rejectedTasks.length > 0
              ? ` Unresolved rejected task(s): ${rejectedTasks.map((t) => t.id).join(', ')}.`
              : '';
          throw new Error(
            `Cannot advance from Phase ${pNum} to Phase ${input.phase}: crew-security has not recorded a PASS verdict for Phase ${pNum} (current: ${currentState}).${rejectedSuffix} Run crew-security adversarial review and record its verdict via crew_record_review before advancing.`,
          );
        }

        if (rejectedTasks.length > 0) {
          const rejectedIds = rejectedTasks.map((t) => t.id).join(', ');
          throw new Error(
            `Cannot advance from Phase ${pNum} to Phase ${input.phase}: Phase ${pNum} still has unresolved rejected task(s): ${rejectedIds}. Fix and re-verify via crew_record_review before advancing.`,
          );
        }
      }
    }

    for (const p of LIFECYCLE_PHASES) {
      if (skipped.has(p.number)) {
        project.phaseStatus[String(p.number)] = 'skipped';
      } else if (p.number < input.phase && project.phaseStatus[String(p.number)] !== 'skipped') {
        project.phaseStatus[String(p.number)] = 'completed';
      } else if (p.number === input.phase) {
        project.phaseStatus[String(p.number)] = 'in_progress';
      } else if (p.number > input.phase && project.phaseStatus[String(p.number)] === 'in_progress') {
        project.phaseStatus[String(p.number)] = 'pending';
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
      summary: `Transitioned project to Phase ${input.phase}${input.bypassReviewGate ? ' (review gate bypassed)' : ''}`,
      details: {
        phase: input.phase,
        skipped: [...skipped],
        bypassReviewGate: Boolean(input.bypassReviewGate),
      },
    });
    return project;
  }

  recordReviewVerdict(input: {
    workspacePath?: string;
    phase: number;
    verdict: ReviewVerdict;
    summary: string;
    taskId?: string;
    ownerAgent?: string;
    findingsCount?: number;
    edgeCasesTested?: string[];
    reviewerAgent?: string;
    runtimeCheckVerified?: boolean;
    runtimeCheckNotes?: string;
  }): {
    review: PhaseReviewRecord;
    task: CrewTask | null;
    escalatedToUser: boolean;
    circuitBreakerAction: CircuitBreakerAction;
    escalatedModelTier: RuntimeModelTier | null;
    escalationApproval: ApprovalRequest | null;
  } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const now = new Date().toISOString();
    const reviewerId = resolveAgentId(input.reviewerAgent ?? 'crew-security');
    if (reviewerId !== 'crew-security') {
      throw new Error(
        `Unauthorized reviewer "${input.reviewerAgent}": only crew-security may record adversarial review verdicts.`,
      );
    }

    // Batch 1 #4: Phase 7 PASS cannot proceed if live runtime/E2E verification explicitly failed
    if (input.phase === 7 && input.verdict === 'PASS' && input.runtimeCheckVerified === false) {
      throw new Error(
        'Cannot record Phase 7 PASS when runtimeCheckVerified=false — boot the app/server/DB and verify live runtime/E2E smoke checks before passing Phase 7.',
      );
    }

    const ownerId = input.ownerAgent ? resolveAgentId(input.ownerAgent) : null;
    const tasks = store.getTasks();
    let updatedTask: CrewTask | null = null;
    let tasksDirty = false;

    if (input.taskId !== undefined) {
      const target = tasks.find((t) => t.id === input.taskId);
      if (!target) {
        throw new Error(`Task not found: ${input.taskId}`);
      }
      if (target.phase !== input.phase) {
        throw new Error(
          `Task ${input.taskId} belongs to Phase ${target.phase}, not Phase ${input.phase}.`,
        );
      }
      updatedTask = target;
    } else if (ownerId) {
      const matching = tasks
        .filter((t) => t.phase === input.phase && t.assignedAgent === ownerId && t.status !== 'cancelled')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      updatedTask = matching[0] ?? null;
    }

    if (updatedTask) {
      updatedTask.reviewVerdict = input.verdict;
      updatedTask.reviewAttempts = (updatedTask.reviewAttempts ?? 0) + 1;
      if (input.verdict === 'REJECT') {
        updatedTask.lastError = `Code Reviewer REJECT (#${updatedTask.reviewAttempts}): ${input.summary}`;
        if (updatedTask.status === 'completed' || updatedTask.status === 'in_review') {
          updatedTask.status = 'in_progress';
          updatedTask.progressPercent = Math.min(updatedTask.progressPercent, 90);
        }
      }
      updatedTask.updatedAt = now;
      tasksDirty = true;
    }

    if (!project.phaseReviews) project.phaseReviews = {};
    const prev = project.phaseReviews[String(input.phase)];
    const attempts = (prev?.attempts ?? 0) + 1;
    const rejectionCount = (prev?.rejectionCount ?? 0) + (input.verdict === 'REJECT' ? 1 : 0);
    const findingsCount =
      input.findingsCount !== undefined ? input.findingsCount : input.verdict === 'REJECT' ? 1 : 0;

    // Prevent a PASS on one batch/task from masking unresolved REJECT tasks in the same phase
    const unresolvedRejectedTasks = tasks.filter(
      (t) => t.phase === input.phase && t.reviewVerdict === 'REJECT',
    );
    const hasUnresolvedRejections =
      input.verdict === 'PASS' && unresolvedRejectedTasks.length > 0;
    const effectiveVerdict: ReviewVerdict = hasUnresolvedRejections ? 'REJECT' : input.verdict;
    const effectiveSummary = hasUnresolvedRejections
      ? `${input.summary} [Unresolved REJECT task(s) in Phase ${input.phase}: ${unresolvedRejectedTasks.map((t) => t.id).join(', ')}]`
      : input.summary;

    // Batch 1 #2: 3-Strike REJECT Circuit Breaker with Auto Model-Tier Escalation & Hard Human Pause
    let circuitBreakerAction: CircuitBreakerAction = 'none';
    let escalatedModelTier: RuntimeModelTier | null = null;
    let escalatedToUser = false;
    let escalationApproval: ApprovalRequest | null = null;

    if (input.verdict === 'REJECT') {
      if (rejectionCount === 1) {
        circuitBreakerAction = 'retry_same_model';
      } else if (rejectionCount === 2) {
        circuitBreakerAction = 'escalate_model_tier';
        if (updatedTask) {
          const tokConfig = this.preferences.loadTokenOptimization();
          const currentComplexity =
            updatedTask.complexity ??
            classifyTaskComplexity({
              phase: updatedTask.phase,
              priority: updatedTask.priority,
              assignedAgent: updatedTask.assignedAgent,
              title: updatedTask.title,
              description: updatedTask.description,
              deliverables: updatedTask.deliverables,
            });
          const escalated = recommendEscalatedModelForTask({
            currentComplexity,
            currentRecommendedModel: updatedTask.recommendedModel,
            assignedAgent: updatedTask.assignedAgent,
            phase: updatedTask.phase,
            config: tokConfig,
          });
          updatedTask.complexity = escalated.complexity;
          updatedTask.modelTierKey = escalated.modelTierKey;
          updatedTask.recommendedModel = escalated.recommendedModel;
          updatedTask.retryCount = Math.max(updatedTask.retryCount, 1);
          updatedTask.updatedAt = now;
          escalatedModelTier = escalated.recommendedModel;
          tasksDirty = true;
        }
      } else {
        circuitBreakerAction = 'hard_pause_human_escalation';
        escalatedToUser = true;
        if (updatedTask) {
          updatedTask.status = 'blocked';
          updatedTask.lastError = `Circuit Breaker PAUSE after ${rejectionCount} review rejections: ${input.summary}`;
          updatedTask.updatedAt = now;
          tasksDirty = true;
        }
        if (ownerId && project.agents[ownerId]) {
          project.agents[ownerId].status = 'blocked';
        }
      }
    }

    if (tasksDirty) {
      store.saveTasks(tasks);
    }

    const review: PhaseReviewRecord = {
      phase: input.phase,
      verdict: effectiveVerdict,
      reviewerAgent: reviewerId,
      ownerAgent: ownerId,
      attempts,
      rejectionCount,
      findingsCount,
      edgeCasesTested: (input.edgeCasesTested ?? []).slice(0, 6),
      summary: effectiveSummary,
      circuitBreakerAction,
      ...(escalatedModelTier ? { escalatedModelTier } : {}),
      ...(input.runtimeCheckVerified !== undefined
        ? { runtimeCheckVerified: input.runtimeCheckVerified }
        : {}),
      ...(input.runtimeCheckNotes !== undefined
        ? { runtimeCheckNotes: input.runtimeCheckNotes }
        : {}),
      updatedAt: now,
    };
    project.phaseReviews[String(input.phase)] = review;

    if (project.agents[reviewerId]) {
      project.agents[reviewerId].active = true;
      project.agents[reviewerId].lastActiveAt = now;
      project.agents[reviewerId].status = 'idle';
    }

    store.saveProject(project);

    // On 3rd+ REJECT, create a pending approval gate to hard-pause project as `waiting_approval`
    if (circuitBreakerAction === 'hard_pause_human_escalation') {
      const approvalEngine = new ApprovalEngine(store);
      const existingPending = approvalEngine
        .listPending()
        .find((a) => a.gateType === 'review_escalation' && a.phase === input.phase);
      if (existingPending) {
        escalationApproval = existingPending;
        if (project.status !== 'waiting_approval') {
          project.status = 'waiting_approval';
          store.saveProject(project);
        }
      } else {
        escalationApproval = approvalEngine.requestApproval({
          gateType: 'review_escalation',
          phase: input.phase,
          requestedBy: reviewerId,
          action: `Resolve Phase ${input.phase} review deadlock (${rejectionCount} consecutive REJECT verdicts${ownerId ? ` on ${ownerId}` : ''})`,
          rationale: `Circuit breaker triggered after ${rejectionCount} rejections to prevent infinite token burn. Latest finding: ${effectiveSummary}`,
          expectedImpact:
            'Human direction, Contract Change Request (CCR), or Architect design revisit required before continuing.',
          affectedTargets: [
            ...(updatedTask ? [updatedTask.id, ...(updatedTask.ownedFiles ?? [])] : []),
            `phase-${input.phase}`,
          ],
        });
      }
    }

    const latestProject = store.getProject() ?? project;
    this.globalIndex.upsertProject(latestProject);
    store.appendAudit({
      category: effectiveVerdict === 'REJECT' ? 'error' : 'lifecycle',
      agentId: reviewerId,
      summary: `Phase ${input.phase} Code Review [${effectiveVerdict}] (attempt #${attempts}, rejections=${rejectionCount}, cb=${circuitBreakerAction}${ownerId ? `, owner=${ownerId}` : ''}): ${effectiveSummary.slice(0, 140)}`,
      details: {
        phase: input.phase,
        verdict: effectiveVerdict,
        submittedVerdict: input.verdict,
        attempts,
        rejectionCount,
        findingsCount,
        ownerAgent: ownerId,
        taskId: updatedTask?.id ?? input.taskId ?? null,
        unresolvedRejectedTaskIds: unresolvedRejectedTasks.map((t) => t.id),
        edgeCasesTested: review.edgeCasesTested,
        circuitBreakerAction,
        escalatedModelTier,
        escalationApprovalId: escalationApproval?.id ?? null,
        runtimeCheckVerified: input.runtimeCheckVerified ?? null,
        runtimeCheckNotes: input.runtimeCheckNotes ?? null,
        escalatedToUser,
      },
    });
    return {
      review,
      task: updatedTask,
      escalatedToUser,
      circuitBreakerAction,
      escalatedModelTier,
      escalationApproval,
    };
  }

  requestContractChange(input: {
    workspacePath?: string;
    taskId: string;
    requestedBy: string;
    contractTarget: string;
    currentContract: string;
    proposedContract: string;
    reason: string;
  }): { ccr: ContractChangeRequest; task: CrewTask; nextSteps: string } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const tasks = store.getTasks();
    const task = tasks.find((t) => t.id === input.taskId);
    if (!task) throw new Error(`Task not found: ${input.taskId}`);

    const requestedBy = resolveAgentId(input.requestedBy);
    const now = new Date().toISOString();
    const ccr: ContractChangeRequest = {
      id: `ccr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      taskId: task.id,
      phase: task.phase,
      requestedBy,
      contractTarget: input.contractTarget.trim(),
      currentContract: input.currentContract.trim(),
      proposedContract: input.proposedContract.trim(),
      reason: input.reason.trim(),
      status: 'pending',
      architectNotes: null,
      testerNotes: null,
      redRunVerified: false,
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
    };

    const changes = store.getContractChanges();
    changes.push(ccr);
    store.saveContractChanges(changes);

    task.status = 'blocked';
    task.lastError = `Blocked pending Contract Change Request ${ccr.id} (${ccr.contractTarget}): ${ccr.reason}`;
    task.updatedAt = now;
    store.saveTasks(tasks);

    if (project.agents[requestedBy]) {
      project.agents[requestedBy].status = 'blocked';
      project.agents[requestedBy].lastActiveAt = now;
    }
    store.saveProject(project);
    this.globalIndex.upsertProject(project);

    const bus = new MessageBus(store);
    bus.post({
      fromAgent: requestedBy,
      toAgent: 'crew-atlas',
      taskId: task.id,
      subject: `CCR ${ccr.id}: ${ccr.contractTarget}`,
      body: `Current: ${ccr.currentContract}\nProposed: ${ccr.proposedContract}\nReason: ${ccr.reason}`,
      kind: 'blocker',
    });

    store.appendAudit({
      category: 'lifecycle',
      agentId: requestedBy,
      summary: `Requested Contract Change ${ccr.id} for ${ccr.contractTarget} (task ${task.id} blocked)`,
      details: {
        ccrId: ccr.id,
        taskId: task.id,
        phase: task.phase,
        contractTarget: ccr.contractTarget,
      },
    });

    return {
      ccr,
      task,
      nextSteps:
        'Route CCR to crew-architect to amend the locked contract doc and call crew_resolve_contract_change(status="approved"), then route to crew-tester to update tests + prove True Red and call crew_resolve_contract_change(status="applied", redRunVerified=true) to unblock the coder task.',
    };
  }

  resolveContractChange(input: {
    workspacePath?: string;
    ccrId: string;
    status: Exclude<ContractChangeStatus, 'pending'>;
    resolvedBy?: string;
    architectNotes?: string;
    testerNotes?: string;
    redRunVerified?: boolean;
  }): { ccr: ContractChangeRequest; task: CrewTask } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const changes = store.getContractChanges();
    const ccr = changes.find((c) => c.id === input.ccrId);
    if (!ccr) throw new Error(`Contract Change Request not found: ${input.ccrId}`);

    if (ccr.status === 'applied' || ccr.status === 'rejected') {
      throw new Error(
        `Contract Change Request ${ccr.id} is already finalized (${ccr.status}) and cannot be modified.`,
      );
    }

    if (input.status === 'applied' && input.redRunVerified !== true) {
      throw new Error(
        'Cannot mark Contract Change Request as "applied" without redRunVerified=true (crew-tester must update tests and verify True Red first).',
      );
    }

    const tasks = store.getTasks();
    const task = tasks.find((t) => t.id === ccr.taskId);
    if (!task) throw new Error(`Originating task not found for CCR ${ccr.id}: ${ccr.taskId}`);

    const resolver = resolveAgentId(input.resolvedBy ?? 'crew-atlas');
    const now = new Date().toISOString();
    ccr.status = input.status;
    if (input.architectNotes !== undefined) ccr.architectNotes = input.architectNotes;
    if (input.testerNotes !== undefined) ccr.testerNotes = input.testerNotes;
    if (input.redRunVerified !== undefined) ccr.redRunVerified = input.redRunVerified;
    ccr.updatedAt = now;

    const bus = new MessageBus(store);
    if (input.status === 'approved') {
      store.appendDecision(
        `Contract Change Approved (${ccr.id}): ${ccr.contractTarget}`,
        resolver,
        ccr.reason,
        input.architectNotes ?? `Amended contract from "${ccr.currentContract}" to "${ccr.proposedContract}".`,
      );
      bus.post({
        fromAgent: resolver,
        toAgent: 'crew-tester',
        taskId: task.id,
        subject: `Update Test-First suite for approved CCR ${ccr.id}`,
        body: `Target: ${ccr.contractTarget}\nNew Contract: ${ccr.proposedContract}\nArchitect Notes: ${ccr.architectNotes ?? 'Updated locked contract.'}`,
        kind: 'handoff',
      });
    } else if (input.status === 'applied') {
      ccr.resolvedAt = now;
      task.status = 'pending';
      task.lastError = null;
      task.updatedAt = now;
      if (project.agents[task.assignedAgent]?.status === 'blocked') {
        project.agents[task.assignedAgent].status = 'idle';
      }
      store.appendDecision(
        `Contract Change Applied (${ccr.id}): ${ccr.contractTarget}`,
        resolver,
        `True Red tests verified by crew-tester (${ccr.testerNotes ?? 'updated tests verified'}).`,
        `Unblocked task ${task.id} (${task.assignedAgent}) with amended contract: ${ccr.proposedContract}`,
      );
      bus.post({
        fromAgent: resolver,
        toAgent: task.assignedAgent,
        taskId: task.id,
        subject: `CCR ${ccr.id} applied — task unblocked`,
        body: `Contract amended and True Red tests updated. Implement against: ${ccr.proposedContract}`,
        kind: 'resolution',
      });
    } else if (input.status === 'rejected') {
      ccr.resolvedAt = now;
      task.status = 'pending';
      task.lastError = `CCR ${ccr.id} rejected: conform to locked contract (${ccr.currentContract}). ${input.architectNotes ?? ''}`.trim();
      task.updatedAt = now;
      if (project.agents[task.assignedAgent]?.status === 'blocked') {
        project.agents[task.assignedAgent].status = 'idle';
      }
      bus.post({
        fromAgent: resolver,
        toAgent: task.assignedAgent,
        taskId: task.id,
        subject: `CCR ${ccr.id} rejected — keep locked contract`,
        body: `Locked contract stands: ${ccr.currentContract}. Notes: ${input.architectNotes ?? 'No change approved.'}`,
        kind: 'resolution',
      });
    }

    store.saveContractChanges(changes);
    store.saveTasks(tasks);
    store.saveProject(project);
    this.globalIndex.upsertProject(project);
    store.appendAudit({
      category: 'lifecycle',
      agentId: resolver,
      summary: `Contract Change ${ccr.id} -> ${ccr.status.toUpperCase()} (task ${task.id} status=${task.status})`,
      details: {
        ccrId: ccr.id,
        taskId: task.id,
        status: ccr.status,
        redRunVerified: ccr.redRunVerified,
      },
    });

    return { ccr, task };
  }

  recordTestSpecAudit(input: {
    workspacePath?: string;
    phase?: number;
    taskId?: string;
    testFiles: string[];
    auditedBy: string;
    verdict: TestSpecAuditVerdict;
    acceptanceCriteriaCovered: boolean;
    mockAbuseDetected: boolean;
    brittleInternalAssertions: boolean;
    findings?: string[];
    summary: string;
  }): { audit: TestSpecAuditRecord; task: CrewTask | null } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const auditor = resolveAgentId(input.auditedBy);
    if (auditor !== 'crew-architect' && auditor !== 'crew-security') {
      throw new Error(
        `Unauthorized test spec auditor "${input.auditedBy}": only crew-architect or crew-security may audit Phase 6A tests.`,
      );
    }

    if (input.verdict === 'PASS') {
      if (!input.acceptanceCriteriaCovered) {
        throw new Error(
          'Cannot record Test Spec Audit PASS when acceptanceCriteriaCovered=false.',
        );
      }
      if (input.mockAbuseDetected) {
        throw new Error(
          'Cannot record Test Spec Audit PASS when mockAbuseDetected=true — reject and have crew-tester test real behavior.',
        );
      }
      if (input.brittleInternalAssertions) {
        throw new Error(
          'Cannot record Test Spec Audit PASS when brittleInternalAssertions=true — reject and assert public contracts instead.',
        );
      }
    }

    const phase = input.phase ?? project.currentPhase;
    const now = new Date().toISOString();
    const tasks = store.getTasks();
    let updatedTask: CrewTask | null = null;
    if (input.taskId) {
      const target = tasks.find((t) => t.id === input.taskId);
      if (!target) throw new Error(`Task not found: ${input.taskId}`);
      updatedTask = target;
      if (input.verdict === 'REJECT') {
        target.status = 'in_progress';
        target.progressPercent = Math.min(target.progressPercent, 75);
        target.lastError = `Test Spec Audit REJECT by ${auditor}: ${input.summary}`;
        target.updatedAt = now;
        store.saveTasks(tasks);
      }
    }

    const audit: TestSpecAuditRecord = {
      id: `taud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      phase,
      taskId: updatedTask?.id ?? input.taskId ?? null,
      testFiles: input.testFiles.map((f) => normalizeOwnedFilePath(f, store.workspacePath)).filter(Boolean),
      auditedBy: auditor,
      verdict: input.verdict,
      acceptanceCriteriaCovered: input.acceptanceCriteriaCovered,
      mockAbuseDetected: input.mockAbuseDetected,
      brittleInternalAssertions: input.brittleInternalAssertions,
      findings: (input.findings ?? []).slice(0, 10),
      summary: input.summary.trim(),
      updatedAt: now,
    };

    const audits = store.getTestAudits();
    audits.push(audit);
    store.saveTestAudits(audits);

    const bus = new MessageBus(store);
    if (input.verdict === 'REJECT') {
      bus.post({
        fromAgent: auditor,
        toAgent: 'crew-tester',
        taskId: audit.taskId,
        subject: `Test Spec Audit REJECT (${audit.id})`,
        body: `Summary: ${audit.summary}\nFindings: ${audit.findings.join('; ') || 'Fix mock abuse / brittle assertions / missing acceptance criteria.'}`,
        kind: 'review',
      });
    } else {
      bus.post({
        fromAgent: auditor,
        toAgent: 'crew-atlas',
        taskId: audit.taskId,
        subject: `Test Spec Audit PASS (${audit.id})`,
        body: `Phase 6A test suite verified (${audit.testFiles.join(', ') || 'suite'}). Ready for Phase 6B implementation.`,
        kind: 'resolution',
      });
    }

    store.appendAudit({
      category: input.verdict === 'REJECT' ? 'error' : 'lifecycle',
      agentId: auditor,
      summary: `Phase ${phase} Test Spec Audit [${input.verdict}] (${audit.id}): ${audit.summary.slice(0, 140)}`,
      details: {
        auditId: audit.id,
        taskId: audit.taskId,
        testFiles: audit.testFiles,
        acceptanceCriteriaCovered: audit.acceptanceCriteriaCovered,
        mockAbuseDetected: audit.mockAbuseDetected,
        brittleInternalAssertions: audit.brittleInternalAssertions,
      },
    });

    return { audit, task: updatedTask };
  }

  createTask(input: {
    workspacePath?: string;
    phase: number;
    title: string;
    description: string;
    assignedAgent: string;
    priority?: TaskPriority;
    complexity?: TaskComplexity;
    dependsOn?: string[];
    acceptanceCriteria?: string[];
    deliverables?: string[];
    ownedFiles?: string[];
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
    const depCheck = validateTaskDependencies(tasks, id, dependsOn);
    if (!depCheck.valid) {
      throw new Error(`Invalid task dependencies for "${input.title}": ${depCheck.errors.join(' ')}`);
    }

    const normalizedOwnedFiles = (input.ownedFiles ?? [])
      .map((f) => normalizeOwnedFilePath(f, store.workspacePath))
      .filter((f, idx, arr) => f.length > 0 && arr.indexOf(f) === idx);

    const tokConfig = this.preferences.loadTokenOptimization();
    const complexity = classifyTaskComplexity({
      phase: input.phase,
      priority: input.priority,
      assignedAgent: resolvedAgent,
      title: input.title,
      description: input.description,
      deliverables: input.deliverables,
      explicitComplexity: input.complexity,
    });
    const modelRec = recommendModelForTask({
      complexity,
      assignedAgent: resolvedAgent,
      phase: input.phase,
      config: tokConfig,
    });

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
      complexity,
      modelTierKey: modelRec.modelTierKey,
      recommendedModel: modelRec.recommendedModel,
      dependsOn,
      acceptanceCriteria: input.acceptanceCriteria ?? [],
      deliverables: input.deliverables ?? [],
      ...(normalizedOwnedFiles.length > 0 ? { ownedFiles: normalizedOwnedFiles } : {}),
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
      summary: `Created task ${task.id} (${task.title}) -> ${task.assignedAgent} [${modelRec.shortBadge}]`,
      details: {
        taskId: task.id,
        phase: task.phase,
        complexity,
        modelTierKey: modelRec.modelTierKey,
        recommendedModel: modelRec.recommendedModel,
        dependsOn,
      },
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
    reviewVerdict?: ReviewVerdict;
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
    if (input.reviewVerdict !== undefined) {
      task.reviewVerdict = input.reviewVerdict;
      task.reviewAttempts = (task.reviewAttempts ?? 0) + 1;
    }
    task.updatedAt = new Date().toISOString();

    const agent = project.agents[task.assignedAgent];
    if (agent) {
      agent.active = true;
      agent.lastActiveAt = task.updatedAt;
      if (input.conversationId) {
        const trimmedConvId = input.conversationId.trim();
        if (trimmedConvId.length > 0) {
          const isNewConversation = agent.lastConversationId !== trimmedConvId;
          agent.lastConversationId = trimmedConvId;
          const transcript = readConversationTranscriptTokens(trimmedConvId, this.brainDir);
          const tierKey =
            task.modelTierKey ??
            agent.activeModelTierKey ??
            (task.assignedAgent === 'crew-atlas' ||
            task.assignedAgent === 'crew-security' ||
            task.assignedAgent === 'crew-architect'
              ? 'user_selected'
              : 'hydrogen');
          const winTokens =
            ANTIGRAVITY_MODEL_TIERS[tierKey]?.defaultContextWindowTokens ?? 1_000_000;
          if (transcript) {
            agent.transcriptBytes = transcript.bytes;
            agent.estimatedTokensUsed = transcript.estimatedTokens;
            agent.tokenMetricSource = 'transcript';
            agent.contextWindowTokens = winTokens;
            agent.estimatedContextPercent =
              winTokens > 0
                ? Math.min(100, Math.round((transcript.estimatedTokens / winTokens) * 100))
                : 0;
          } else if (isNewConversation) {
            // Reset stale transcript metrics from previous conversation so old bytes never bleed in
            agent.transcriptBytes = 0;
            agent.estimatedTokensUsed = 0;
            agent.tokenMetricSource = 'estimated';
            agent.estimatedContextPercent = null;
          }
          if (task.assignedAgent === 'crew-atlas' && isNewConversation) {
            const health = store.getContextHealth();
            if (health.conversationId !== trimmedConvId) {
              const freshBytes = transcript?.bytes ?? 0;
              const freshPct = agent.estimatedContextPercent ?? 0;
              store.saveContextHealth({
                conversationId: trimmedConvId,
                transcriptBytes: freshBytes,
                stepCount: 0,
                estimatedPercent: freshPct,
                level: freshPct >= 82 ? 'critical' : freshPct >= 70 ? 'warning' : 'healthy',
                rolloverMode: project.rolloverMode ?? health.rolloverMode,
                metricSource: 'estimated_transcript_steps',
                updatedAt: task.updatedAt,
              });
            }
          }
        }
      }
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
    const tokConfig = this.preferences.loadTokenOptimization();
    const baseComplexity =
      task.complexity ??
      classifyTaskComplexity({
        phase: task.phase,
        priority: task.priority,
        assignedAgent: resolvedNewAgent,
        title: task.title,
        description: task.description,
        deliverables: task.deliverables,
      });
    const modelRec =
      task.retryCount >= 2 && !escalatedToUser
        ? recommendEscalatedModelForTask({
            currentComplexity: baseComplexity,
            currentRecommendedModel: task.recommendedModel,
            assignedAgent: resolvedNewAgent,
            phase: task.phase,
            config: tokConfig,
          })
        : recommendModelForTask({
            complexity: baseComplexity,
            assignedAgent: resolvedNewAgent,
            phase: task.phase,
            config: tokConfig,
          });
    task.complexity = modelRec.complexity;
    task.modelTierKey = modelRec.modelTierKey;
    task.recommendedModel = modelRec.recommendedModel;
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
    deferredByFileLock: FileLockDeferral[];
    parallelBatches: CrewTask[][];
    overallProgressPercent: number;
  } {
    const store = this.getStore(workspacePath);
    const tasks = store.getTasks();
    const partitioned = partitionReadyTasksByFileLocks(tasks, phaseFilter, store.workspacePath);
    return {
      readyTasks: partitioned.readyTasks,
      deferredByFileLock: partitioned.deferredByFileLock,
      parallelBatches: computeParallelBatches(tasks, phaseFilter, store.workspacePath),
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

    if (
      res.status === 'approved' &&
      (res.gateType === 'skill_script_execution' || res.gateType === 'risky_dependency_install')
    ) {
      const kind =
        res.gateType === 'skill_script_execution' ? 'script_execution' : 'dependency_install';
      const haystacks = [res.action, ...res.affectedTargets].map((s) => s.toLowerCase());
      const normSlash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '');
      for (const skill of this.skillManager.listSkills()) {
        const idLower = skill.id.toLowerCase();
        const escapedId = idLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const extBoundaryRe = new RegExp(`(?:^|[^a-z0-9_-])ext-${escapedId}(?![a-z0-9_-])`, 'i');
        const adaptedNorm = normSlash(skill.paths.adaptedDir.toLowerCase());
        const origNorm = normSlash(skill.paths.originalDir.toLowerCase());
        const matched = haystacks.some((h) => {
          const hNorm = normSlash(h);
          return (
            h === idLower ||
            h.includes(`"${idLower}"`) ||
            extBoundaryRe.test(h) ||
            hNorm === adaptedNorm ||
            hNorm.startsWith(`${adaptedNorm}/`) ||
            hNorm === origNorm ||
            hNorm.startsWith(`${origNorm}/`)
          );
        });
        if (matched) {
          try {
            this.skillManager.recordSkillApproval(skill.id, kind, res.id);
          } catch {
            // Non-fatal if registry changed concurrently
          }
        }
      }
    }

    const project = store.getProject();
    if (project) this.globalIndex.upsertProject(project);
    return res;
  }

  checkApproval(
    workspacePath: string | undefined,
    gateType: ApprovalGateType,
    phase?: number,
    target?: string,
  ): {
    approved: boolean;
    pending: ApprovalRequest[];
  } {
    const store = this.getStore(workspacePath);
    const engine = new ApprovalEngine(store);
    const normalizedTarget = target && target.length > 0 ? target.toLowerCase() : null;
    return {
      approved: engine.hasApprovedGate(gateType, phase, target),
      pending: engine
        .listPending()
        .filter(
          (p) =>
            p.gateType === gateType &&
            (phase === undefined || p.phase === phase) &&
            (normalizedTarget === null ||
              p.affectedTargets.some((t) => t.toLowerCase().includes(normalizedTarget))),
        ),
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
    structuredHandoff?: StructuredHandoff;
  }): { message: AgentMessage; handoffWarning: string | null } {
    const store = this.getStore(input.workspacePath);
    let finalBody = input.body;
    if (input.structuredHandoff) {
      const checklist = formatStructuredHandoff(input.structuredHandoff);
      finalBody = input.body.trim().length > 0 ? `${input.body.trim()}\n\n${checklist}` : checklist;
    }

    let handoffWarning: string | null = null;
    if (input.kind === 'handoff') {
      const check = validateStructuredHandoffText(finalBody);
      if (!check.isStructured) {
        handoffWarning = `Unstructured handoff message is missing checklist section(s): ${check.missingSections.join(', ')}. Include structured Invariants, Locked Paths, and Edge Cases to prevent multi-hop detail loss.`;
      }
    }

    const message = new MessageBus(store).post({
      fromAgent: input.fromAgent,
      toAgent: input.toAgent,
      subject: input.subject,
      body: finalBody,
      kind: input.kind,
      taskId: input.taskId,
    });
    return { message, handoffWarning };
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

  compactAgentContext(input: {
    workspacePath?: string;
    agentId: string;
    note?: string;
  }): {
    agentId: string;
    agentName: string;
    isCoordinator: boolean;
    previousTokens: number;
    compactedTokens: number;
    notePath: string;
    checkpointId: string | null;
  } {
    const store = this.getStore(input.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');

    const resolvedAgent = resolveAgentId(input.agentId);
    const agentDef = this.agentRegistry.listAgents().find((a) => a.id === resolvedAgent);
    const agent = project.agents[resolvedAgent];
    if (!agent) throw new Error(`Unknown agent ID in project: ${input.agentId}`);

    const tasks = store.getTasks().filter((t) => t.assignedAgent === resolvedAgent);
    const messages = store
      .getMessages(200)
      .filter((m) => m.fromAgent === resolvedAgent || m.toAgent === resolvedAgent);
    const auditEvents = store.getAuditLog(200).filter((e) => e.agentId === resolvedAgent);
    const existingNotes = store.getAllAgentNotes();
    const prevMetrics = computeAgentTokenMetrics({
      agentId: resolvedAgent,
      agentState: agent,
      agentTasks: tasks,
      agentMessages: messages,
      agentAuditEvents: auditEvents,
      noteMarkdown: existingNotes[resolvedAgent],
      assignedSkillsCount: 0,
      contextHealth: store.getContextHealth(),
      tokenConfig: this.preferences.loadTokenOptimization(),
      brainDir: this.brainDir,
    });

    const now = new Date().toISOString();
    const completedTasks = tasks.filter((t) => t.status === 'completed');
    const openTasks = tasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'in_review' || t.status === 'pending',
    );

    const compactLines: string[] = [
      `# ${agentDef?.name ?? resolvedAgent} — Compacted Context Brief`,
      `- **Compacted At**: ${now}`,
      `- **Project**: ${project.name} (Phase ${project.currentPhase})`,
      `- **Previous Est. Context**: ~${prevMetrics.estimatedTokensUsed.toLocaleString()} tokens`,
      '',
    ];
    if (input.note && input.note.trim().length > 0) {
      compactLines.push('## Operator Note', input.note.trim().slice(0, 400), '');
    }
    if (completedTasks.length > 0) {
      compactLines.push(`## Completed (${completedTasks.length})`);
      for (const t of completedTasks.slice(-5)) {
        compactLines.push(
          `- ${t.title}${t.resultSummary ? `: ${t.resultSummary.slice(0, 120)}` : ''}`,
        );
      }
      compactLines.push('');
    }
    if (openTasks.length > 0) {
      compactLines.push(`## Active / Pending (${openTasks.length})`);
      for (const t of openTasks.slice(0, 5)) {
        compactLines.push(`- [${t.status}] ${t.title}`);
      }
      compactLines.push('');
    }
    compactLines.push(
      '## Next Window Instruction',
      resolvedAgent === 'crew-atlas'
        ? 'Resume from this compact handoff brief and latest checkpoint after running `/compact` or opening a fresh chat.'
        : 'Start a fresh isolated subagent window seeded with this compact brief instead of continuing the previous conversation.',
    );

    const compactMarkdown = compactLines.join('\n');
    const notePath = store.saveAgentNote(resolvedAgent, compactMarkdown);
    const compactedTokens = Math.max(1, Math.round(Buffer.byteLength(compactMarkdown, 'utf8') / 4));
    const windowTokens = prevMetrics.contextWindowTokens;

    let checkpointId: string | null = null;
    if (resolvedAgent === 'crew-atlas') {
      const cp = this.createCheckpoint({
        workspacePath: store.workspacePath,
        reason: 'context_threshold',
        completedSummary:
          input.note?.trim() ||
          `Compacted Atlas coordinator context at Phase ${project.currentPhase} (${completedTasks.length} Atlas task(s) done).`,
        resumeInstructions:
          'Run `/compact` in your Antigravity chat (or start a fresh conversation) and resume via `crew_get_resume_state`.',
      });
      checkpointId = cp.id;
    }

    store.appendAudit({
      category: 'context',
      agentId: resolvedAgent,
      summary: `Compacted ${agentDef?.name ?? resolvedAgent} context (~${prevMetrics.estimatedTokensUsed.toLocaleString()} -> ~${compactedTokens.toLocaleString()} tok)${checkpointId ? ` [checkpoint ${checkpointId}]` : ''}`,
      details: {
        compactionReset: true,
        previousTokens: prevMetrics.estimatedTokensUsed,
        compactedTokens,
        notePath,
        checkpointId,
      },
    });

    // Capture compactedAt AFTER all compaction writes (note, checkpoint, audit) finish so
    // compaction's own events can never have timestamps > compactedAt and self-invalidate the reset.
    const compactedAt = new Date().toISOString();
    const compactedPct =
      windowTokens > 0 ? Math.min(100, Math.round((compactedTokens / windowTokens) * 100)) : 0;

    if (resolvedAgent === 'crew-atlas') {
      store.saveContextHealth({
        conversationId: null,
        transcriptBytes: 0,
        stepCount: 0,
        estimatedPercent: compactedPct,
        level: 'healthy',
        rolloverMode: project.rolloverMode,
        metricSource: 'estimated_transcript_steps',
        updatedAt: compactedAt,
      });
    }

    const freshProject = store.getProject() ?? project;
    const freshAgent = freshProject.agents[resolvedAgent];
    if (freshAgent) {
      freshAgent.lastConversationId = null;
      freshAgent.compactedAt = compactedAt;
      freshAgent.transcriptBytes = 0;
      freshAgent.tokenMetricSource = 'estimated';
      freshAgent.estimatedTokensUsed = compactedTokens;
      freshAgent.contextWindowTokens = windowTokens;
      freshAgent.activeModelTierKey = prevMetrics.activeModelTierKey;
      freshAgent.estimatedContextPercent = compactedPct;
      freshAgent.lastNoteSummary = `Compacted context (~${prevMetrics.estimatedTokensUsed.toLocaleString()} -> ~${compactedTokens.toLocaleString()} tok)`;
      if (freshProject.status === 'paused_context') {
        freshProject.status = 'active';
      }
      store.saveProject(freshProject);
      this.globalIndex.upsertProject(freshProject);
    }

    return {
      agentId: resolvedAgent,
      agentName: agentDef?.name ?? resolvedAgent,
      isCoordinator: resolvedAgent === 'crew-atlas',
      previousTokens: prevMetrics.estimatedTokensUsed,
      compactedTokens,
      notePath,
      checkpointId,
    };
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
    confirmPlanSignoff?: boolean;
    confirmRiskyDependencies?: boolean;
    confirmImportedSkillScripts?: boolean;
    confirmDestructiveGit?: boolean;
    confirmSensitiveFiles?: boolean;
    confirmProductionDeploy?: boolean;
  }): PermissionPreferences {
    return this.preferences.update(input);
  }

  getTokenOptimizationConfig(): TokenOptimizationConfig {
    return this.preferences.loadTokenOptimization();
  }

  getTokenOptimizationSettings(workspacePath?: string): {
    config: TokenOptimizationConfig;
    savings: TokenSavingsSummary;
    fastTrack: ReturnType<typeof getFastTrackPhasePlan>;
  } {
    const config = this.preferences.loadTokenOptimization();
    const resolved = this.resolveWorkspace(workspacePath);
    const store = resolved ? new WorkspaceStore(resolved) : null;
    const project = store?.exists() ? store.getProject() : null;
    const tasks = store?.exists() ? store.getTasks() : [];
    const activeAgentsCount = project
      ? Object.values(project.agents).filter((a) => a.active).length
      : 5;

    const savings = computeTokenSavingsSummary({
      config,
      tasks,
      skills: this.skillManager.listSkills(),
      pluginRoot: this.pluginRoot,
    });
    const fastTrack = getFastTrackPhasePlan({
      projectType: project?.projectType ?? 'fullstack-web',
      activeAgentsCount,
      config,
      workflowProfile: project?.workflowProfile,
    });
    return { config, savings, fastTrack };
  }

  setTokenOptimizationSettings(input: {
    workspacePath?: string;
    mode?: TokenEfficiencyMode;
    modelRouting?: ModelRoutingPolicy;
    defaultWorkflowProfile?: WorkflowProfilePreference;
    compactSkillBodies?: boolean;
    autoPruneProjectSkills?: boolean;
    compactMcpResponses?: boolean;
    mergeLightweightPhases?: boolean;
    maxSubagentSummaryWords?: number;
  }): {
    config: TokenOptimizationConfig;
    savings: TokenSavingsSummary;
    fastTrack: ReturnType<typeof getFastTrackPhasePlan>;
  } {
    const { workspacePath, ...prefUpdates } = input;
    const config = this.preferences.updateTokenOptimization(prefUpdates);

    // Re-evaluate pending/in-progress task model recommendations & project skill pruning immediately
    const resolved = this.resolveWorkspace(workspacePath);
    if (resolved) {
      const store = new WorkspaceStore(resolved);
      const project = store.exists() ? store.getProject() : null;
      if (project) {
        const tasks = store.getTasks();
        let changed = false;
        for (const t of tasks) {
          if (t.status === 'completed' || t.status === 'cancelled') continue;
          const complexity =
            t.complexity ??
            classifyTaskComplexity({
              phase: t.phase,
              priority: t.priority,
              assignedAgent: t.assignedAgent,
              title: t.title,
              description: t.description,
              deliverables: t.deliverables,
            });
          const rec = recommendModelForTask({
            complexity,
            assignedAgent: t.assignedAgent,
            phase: t.phase,
            config,
          });
          t.complexity = complexity;
          t.modelTierKey = rec.modelTierKey;
          t.recommendedModel = rec.recommendedModel;
          changed = true;
        }
        if (changed) store.saveTasks(tasks);

        if (config.autoPruneProjectSkills && config.mode !== 'max_quality') {
          const activeIds = Object.values(project.agents)
            .filter((a) => a.active)
            .map((a) => a.id);
          this.skillManager.syncSkillsForProject({
            projectType: project.projectType,
            activeAgentIds: activeIds,
            ideaText: project.idea,
          });
        } else {
          this.skillManager.restoreAutoPrunedSkills();
        }
      }
    } else if (!config.autoPruneProjectSkills || config.mode === 'max_quality') {
      this.skillManager.restoreAutoPrunedSkills();
    }

    return this.getTokenOptimizationSettings(workspacePath);
  }

  syncProjectSkills(options?: {
    workspacePath?: string;
    restoreAll?: boolean;
  }): {
    enabledIds: string[];
    autoDisabledIds: string[];
    restoredIds: string[];
  } {
    if (options?.restoreAll) {
      const res = this.skillManager.restoreAutoPrunedSkills();
      return {
        enabledIds: res.skills.filter((s) => s.enabled).map((s) => s.id),
        autoDisabledIds: [],
        restoredIds: res.restoredIds,
      };
    }
    const store = this.getStore(options?.workspacePath);
    const project = store.getProject();
    if (!project) throw new Error('Project not initialized in workspace.');
    const activeIds = Object.values(project.agents)
      .filter((a) => a.active)
      .map((a) => a.id);
    const res = this.skillManager.syncSkillsForProject({
      projectType: project.projectType,
      activeAgentIds: activeIds,
      ideaText: project.idea,
    });
    return {
      enabledIds: res.enabledIds,
      autoDisabledIds: res.autoDisabledIds,
      restoredIds: [],
    };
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

  getProjectAgentUsage(options?: {
    workspacePath?: string;
    activeOnly?: boolean;
  }): ProjectUsageSummary[] {
    const indexedProjects = this.globalIndex.listProjects();
    const agentCatalog = this.agentRegistry.listAgents();
    const catalogById = new Map(agentCatalog.map((a) => [a.id, a]));
    const skillsReport = this.skillManager.getReport();
    const enabledSkills = [
      ...skillsReport.compatible,
      ...skillsReport.partiallyCompatible,
    ].filter((s) => s.enabled);

    const assignedSkillsCountByAgent = new Map<string, number>();
    for (const skill of enabledSkills) {
      for (const agentId of skill.assignedAgents) {
        assignedSkillsCountByAgent.set(
          agentId,
          (assignedSkillsCountByAgent.get(agentId) ?? 0) + 1,
        );
      }
    }

    const seenWorkspaceKeys = new Set<string>();
    let entries = indexedProjects.filter((e) => {
      const key = normalizePathForCompare(e.workspacePath);
      if (seenWorkspaceKeys.has(key)) return false;
      seenWorkspaceKeys.add(key);
      return true;
    });
    if (options?.workspacePath && options.workspacePath.trim().length > 0) {
      const targetPath = path.resolve(options.workspacePath);
      const targetKey = normalizePathForCompare(targetPath);
      const matching = entries.filter(
        (e) => normalizePathForCompare(e.workspacePath) === targetKey,
      );
      if (matching.length > 0) {
        entries = matching;
      } else {
        const directStore = new WorkspaceStore(targetPath);
        const directProj = directStore.getProject();
        if (directProj) {
          entries = [
            {
              projectId: directProj.projectId,
              name: directProj.name,
              workspacePath: directProj.workspacePath,
              currentPhase: directProj.currentPhase,
              status: directProj.status,
              updatedAt: directProj.updatedAt,
            },
          ];
        } else {
          entries = [];
        }
      }
    }

    return entries.map((entry): ProjectUsageSummary => {
      const store = new WorkspaceStore(entry.workspacePath);
      const project = store.exists() ? store.getProject() : null;
      if (!project) {
        return {
          projectId: entry.projectId,
          projectName: entry.name,
          projectType: 'unknown',
          workspacePath: entry.workspacePath,
          workspaceAvailable: false,
          currentPhase: entry.currentPhase,
          status: entry.status,
          overallProgressPercent: 0,
          totalTasks: 0,
          completedTasks: 0,
          failedTasks: 0,
          activeAgentsCount: 0,
          usedAgentsCount: 0,
          workingAgentsCount: 0,
          totalCatalogAgents: agentCatalog.length,
          totalEstimatedTokensUsed: 0,
          updatedAt: entry.updatedAt,
          agentUsage: [],
        };
      }

      const tasks = store.getTasks();
      const messages = store.getMessages(500);
      const auditEvents = store.getAuditLog(500);
      const agentNotes = store.getAllAgentNotes();
      const contextHealth = store.getContextHealth();
      const tokenConfig = this.preferences.loadTokenOptimization();
      const overallProgressPercent = calculateOverallProgress(tasks);

      const allAgentIds = new Set<string>(agentCatalog.map((a) => a.id));
      for (const id of Object.keys(project.agents)) allAgentIds.add(id);
      for (const t of tasks) allAgentIds.add(t.assignedAgent);

      const rawItems: ProjectAgentUsageItem[] = [...allAgentIds].map((agentId) => {
        const def = catalogById.get(agentId);
        const st = project.agents[agentId];
        const agentTasks = tasks.filter((t) => t.assignedAgent === agentId);
        const inProgressTasks = agentTasks.filter(
          (t) => t.status === 'in_progress' || t.status === 'in_review',
        ).length;
        const completedFromTasks = agentTasks.filter((t) => t.status === 'completed').length;
        const failedFromTasks = agentTasks.filter((t) => t.status === 'failed').length;
        const completedTasks = Math.max(st?.completedTasks ?? 0, completedFromTasks);
        const failedTasks = Math.max(st?.failedTasks ?? 0, failedFromTasks);
        const phasesUsed = [...new Set(agentTasks.map((t) => t.phase))].sort((a, b) => a - b);
        const agentMessages = messages.filter(
          (m) => m.fromAgent === agentId || m.toAgent === agentId,
        );
        const messagesCount = agentMessages.length;
        const agentAuditEvents = auditEvents.filter((e) => e.agentId === agentId);
        const auditEventsCount = agentAuditEvents.length;
        const sortedTasks = [...agentTasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const latestTaskTitle = sortedTasks[0]?.title ?? null;
        const assignedSkillsCount = assignedSkillsCountByAgent.get(agentId) ?? 0;

        const tokenMetrics = computeAgentTokenMetrics({
          agentId,
          agentState: st,
          agentTasks,
          agentMessages,
          agentAuditEvents,
          noteMarkdown: agentNotes[agentId],
          assignedSkillsCount,
          contextHealth,
          tokenConfig,
          brainDir: this.brainDir,
        });

        const active = Boolean(st?.active || agentTasks.length > 0);
        const usedInProject = Boolean(
          active ||
            agentTasks.length > 0 ||
            completedTasks > 0 ||
            messagesCount > 0 ||
            auditEventsCount > 0,
        );

        return {
          agentId,
          agentName: def?.name ?? agentId,
          agentRole: def?.role ?? 'Custom Specialist',
          team: def?.team ?? 'custom',
          active,
          usedInProject,
          status: st?.status ?? (active ? 'idle' : 'inactive'),
          assignedTasks: agentTasks.length,
          inProgressTasks,
          completedTasks,
          failedTasks,
          workloadSharePercent:
            tasks.length > 0 ? Math.round((agentTasks.length / tasks.length) * 100) : 0,
          phasesUsed,
          messagesCount,
          auditEventsCount,
          assignedSkillsCount,
          currentTaskTitle: st?.currentTaskTitle ?? null,
          latestTaskTitle,
          estimatedContextPercent: tokenMetrics.estimatedContextPercent,
          estimatedTokensUsed: tokenMetrics.estimatedTokensUsed,
          contextWindowTokens: tokenMetrics.contextWindowTokens,
          activeModelTierKey: tokenMetrics.activeModelTierKey,
          tokenMetricSource: tokenMetrics.tokenMetricSource,
          transcriptBytes: tokenMetrics.transcriptBytes,
          lastActiveAt: st?.lastActiveAt ?? sortedTasks[0]?.updatedAt ?? null,
        };
      });

      rawItems.sort((a, b) => {
        if (a.usedInProject !== b.usedInProject) return a.usedInProject ? -1 : 1;
        if (b.assignedTasks !== a.assignedTasks) return b.assignedTasks - a.assignedTasks;
        if (b.completedTasks !== a.completedTasks) return b.completedTasks - a.completedTasks;
        return a.agentName.localeCompare(b.agentName);
      });

      const activeAgentsCount = rawItems.filter((i) => i.active).length;
      const usedAgentsCount = rawItems.filter((i) => i.usedInProject).length;
      const workingAgentsCount = rawItems.filter((i) => i.status === 'working').length;
      const totalEstimatedTokensUsed = rawItems.reduce(
        (sum, item) => sum + item.estimatedTokensUsed,
        0,
      );
      const filteredUsage = options?.activeOnly
        ? rawItems.filter((i) => i.usedInProject)
        : rawItems;

      return {
        projectId: project.projectId,
        projectName: project.name,
        projectType: project.projectType,
        workspacePath: project.workspacePath,
        workspaceAvailable: true,
        currentPhase: project.currentPhase,
        status: project.status,
        overallProgressPercent,
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === 'completed').length,
        failedTasks: tasks.filter((t) => t.status === 'failed').length,
        activeAgentsCount,
        usedAgentsCount,
        workingAgentsCount,
        totalCatalogAgents: agentCatalog.length,
        totalEstimatedTokensUsed,
        updatedAt: project.updatedAt,
        agentUsage: filteredUsage,
      };
    });
  }

  getDashboardTheme(): DashboardTheme {
    return this.preferences.loadDashboardTheme();
  }

  setDashboardTheme(theme: DashboardTheme): DashboardTheme {
    return this.preferences.saveDashboardTheme(theme);
  }

  getDashboardSnapshot(workspacePath?: string): DashboardSnapshot {
    const projectsIndex = this.globalIndex.listProjects();
    const projectUsage = this.getProjectAgentUsage();
    const resolved = this.resolveWorkspace(workspacePath);
    const quotaState = this.quotaGuard.load();
    const skillsReport = this.skillManager.getReport();
    const permissionPreferences = this.preferences.load();
    const tokenOptimization = this.preferences.loadTokenOptimization();
    const dashboardTheme = this.preferences.loadDashboardTheme();
    const agentCatalog = this.agentRegistry.listAgents();

    if (!resolved) {
      const tokenSavings = computeTokenSavingsSummary({
        config: tokenOptimization,
        tasks: [],
        skills: this.skillManager.listSkills(),
        pluginRoot: this.pluginRoot,
      });
      return {
        project: null,
        projectsIndex,
        projectUsage,
        tasks: [],
        approvals: [],
        contractChanges: [],
        testAudits: [],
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
        tokenOptimization,
        tokenSavings,
        dashboardTheme,
        agentCatalog,
        defaultProjectsRoot: this.getDefaultProjectsRoot(),
      };
    }

    const store = new WorkspaceStore(resolved);
    const project = store.getProject();
    const tasks = store.getTasks();
    const messages = store.getMessages(200);
    const auditLog = store.getAuditLog(200);
    const contextHealth = store.getContextHealth();
    const agentNotes = store.getAllAgentNotes();
    const tokenSavings = computeTokenSavingsSummary({
      config: tokenOptimization,
      tasks,
      skills: this.skillManager.listSkills(),
      pluginRoot: this.pluginRoot,
    });

    // Hydrate each agent's isolated per-project live transcript / estimated token usage & context window
    const resolvedKey = normalizePathForCompare(resolved);
    const currentProjUsage =
      projectUsage.find((p) => normalizePathForCompare(p.workspacePath) === resolvedKey) ??
      (project ? this.getProjectAgentUsage({ workspacePath: resolved })[0] : undefined);
    if (project && currentProjUsage) {
      const usageByAgent = new Map(currentProjUsage.agentUsage.map((u) => [u.agentId, u]));
      for (const [agentId, st] of Object.entries(project.agents)) {
        const u = usageByAgent.get(agentId);
        if (u) {
          st.estimatedTokensUsed = u.estimatedTokensUsed;
          st.contextWindowTokens = u.contextWindowTokens;
          st.activeModelTierKey = u.activeModelTierKey;
          st.estimatedContextPercent = u.estimatedContextPercent;
          st.tokenMetricSource = u.tokenMetricSource;
          st.transcriptBytes = u.transcriptBytes;
        }
      }
      // If PreInvocation hasn't populated contextHealth yet, hydrate from Atlas's live transcript
      const atlasUsage = usageByAgent.get('crew-atlas');
      if (
        atlasUsage &&
        atlasUsage.tokenMetricSource === 'transcript' &&
        atlasUsage.transcriptBytes > contextHealth.transcriptBytes
      ) {
        contextHealth.transcriptBytes = atlasUsage.transcriptBytes;
        contextHealth.estimatedPercent = Math.max(
          contextHealth.estimatedPercent,
          atlasUsage.estimatedContextPercent ?? 0,
        );
        if (contextHealth.estimatedPercent >= 82) contextHealth.level = 'critical';
        else if (contextHealth.estimatedPercent >= 70) contextHealth.level = 'warning';
      }
    }

    return {
      project,
      projectsIndex,
      projectUsage,
      tasks,
      approvals: store.getApprovals(),
      contractChanges: store.getContractChanges(),
      testAudits: store.getTestAudits(),
      messages,
      auditLog,
      checkpoints: store.getCheckpoints(),
      contextHealth,
      quotaState,
      decisionsMarkdown: store.getDecisionsMarkdown(),
      agentNotes,
      skillsReport,
      permissionPreferences,
      tokenOptimization,
      tokenSavings,
      dashboardTheme,
      agentCatalog,
      defaultProjectsRoot: this.getDefaultProjectsRoot(),
    };
  }
}
