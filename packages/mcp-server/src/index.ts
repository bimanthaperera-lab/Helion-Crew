import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  ANTIGRAVITY_MODEL_TIERS,
  ApprovalGateTypeSchema,
  ContextRolloverModeSchema,
  DashboardThemeSchema,
  ModelRoutingPolicySchema,
  PermissionProfileSchema,
  PhaseNumberSchema,
  ReviewVerdictSchema,
  StructuredHandoffSchema,
  TaskComplexitySchema,
  TaskPrioritySchema,
  TaskStatusSchema,
  TestSpecAuditVerdictSchema,
  TokenEfficiencyModeSchema,
  WORKFLOW_PROFILES,
  WorkflowProfilePreferenceSchema,
  WorkflowProfileSchema,
} from '@ai-dev-crew/shared';
import { OrchestratorService } from './tools/orchestrator-service.js';
import { buildModelToolResult, buildUiToolResult } from './engine/token-optimizer.js';
import { pickWorkspaceFolderNative } from './engine/folder-picker.js';

const APP_URI = 'ui://ai-dev-crew/dashboard.html';

function isUnexpandedPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    (trimmed.startsWith('${') && trimmed.endsWith('}')) ||
    trimmed.includes('${PLUGIN_')
  );
}

function parseArg(flag: string): string | undefined {
  const prefix = `${flag}=`;
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith(prefix)) {
      const value = arg.slice(prefix.length);
      if (!isUnexpandedPlaceholder(value)) return value;
    } else if (arg === flag) {
      const next = process.argv[i + 1];
      if (next && !next.startsWith('--') && !isUnexpandedPlaceholder(next)) {
        return next;
      }
    }
  }
  return undefined;
}

const envPluginData = !isUnexpandedPlaceholder(process.env.PLUGIN_DATA)
  ? process.env.PLUGIN_DATA
  : undefined;
const envPluginRoot = !isUnexpandedPlaceholder(process.env.PLUGIN_ROOT)
  ? process.env.PLUGIN_ROOT
  : undefined;

const dataDir =
  parseArg('--data-dir') ||
  envPluginData ||
  path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew');

const pluginRoot =
  parseArg('--plugin-root') ||
  envPluginRoot ||
  null;

const dashboardHtmlPath =
  parseArg('--dashboard-html') ||
  process.env.AI_DEV_CREW_DASHBOARD_HTML ||
  path.join(path.dirname(process.argv[1] || '.'), 'dashboard.html');

const service = new OrchestratorService(dataDir, pluginRoot);

const server = new McpServer(
  {
    name: 'helion-crew',
    version: '2.5.3',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  },
);

// 1. Register MCP App UI resource
server.registerResource(
  'ai-dev-crew-dashboard',
  APP_URI,
  {
    title: 'Helion Crew Dashboard',
    description: 'Interactive monitoring dashboard, 10-core-agent roster, approval queue, and 5-hour quota guard.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    let html = '<!doctype html><html><body><h2>Helion Crew Dashboard build not found.</h2></body></html>';
    if (fs.existsSync(dashboardHtmlPath)) {
      html = fs.readFileSync(dashboardHtmlPath, 'utf8');
    }
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  },
);

function uiResult(text: string, structured: unknown) {
  return buildUiToolResult(text, structured);
}

function modelResult(text: string, structured: unknown, verbose?: boolean) {
  const tok = service.getTokenOptimizationConfig();
  return buildModelToolResult(text, structured, {
    compactMcpResponses: tok.compactMcpResponses,
    verbose,
  });
}

// Default model-facing helper omits redundant structuredContent when compactMcpResponses is active
const jsonResult = modelResult;

// 2. Dashboard Entrypoint Tool (aux_pane + global sidebar + model callable)
server.registerTool(
  'crew_open_dashboard',
  {
    title: 'Helion Crew Dashboard',
    description:
      'Open or refresh the interactive Helion Crew monitoring dashboard showing all agents, tasks, pending approvals, activity logs, context health, token optimizer, and 5-hour quota guard.',
    inputSchema: {
      workspacePath: z.string().optional().describe('Optional workspace directory path; defaults to latest project.'),
      focusTab: z
        .enum(['overview', 'projects', 'agents', 'approvals', 'skills', 'logs', 'memory', 'settings'])
        .optional()
        .describe('Optional initial dashboard tab.'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Helion Crew Dashboard' },
          { type: 'global', title: 'Helion Crew' },
        ],
      },
    },
  },
  async ({ workspacePath, focusTab }) => {
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const pendingCount = snapshot.approvals.filter((a) => a.status === 'pending').length;
    const summary = snapshot.project
      ? `Opened Helion Crew Dashboard for "${snapshot.project.name}" (P${snapshot.project.currentPhase}/9, ${snapshot.tasks.length} tasks, ${pendingCount} pending approvals).`
      : 'Opened Helion Crew Dashboard (no active project initialized yet).';
    return uiResult(summary, {
      ...snapshot,
      focusTab: focusTab ?? 'overview',
    });
  },
);

// 3. Model-facing Orchestration Tools
server.registerTool(
  'crew_init_project',
  {
    title: 'Initialize Crew Project',
    description:
      'Initialize a new Helion Crew project in a workspace, auto-sizing its workflow tier (micro=2 stages, small=3 stages, standard=6 stages, enterprise=9 stages) to avoid unnecessary token overhead on small projects.',
    inputSchema: {
      workspacePath: z.string().describe('Absolute workspace directory path'),
      name: z.string().describe('Short project name'),
      idea: z.string().describe('Initial user software idea'),
      projectType: z.string().describe('e.g. fullstack-web, mobile-app, api-service, landing-page, cli-tool, script, bugfix, library'),
      workflowProfile: WorkflowProfilePreferenceSchema.optional().describe(
        'Optional workflow size override: auto (default), micro (2 stages), small (3 stages), standard (6 stages), or enterprise (9 stages).',
      ),
      rolloverMode: ContextRolloverModeSchema.optional(),
    },
  },
  async (args) => {
    const project = service.initProject(args);
    const profileKey = project.workflowProfile ?? 'standard';
    const profileInfo = WORKFLOW_PROFILES[profileKey];
    return jsonResult(
      `Initialized Helion Crew project "${project.name}" (${project.projectId}) in ${project.workspacePath}. Workflow: ${profileInfo.shortBadge} [Active: P${profileInfo.activePhases.join(', P')} | Starting at P${project.currentPhase} | ${profileInfo.estimatedSavingsLabel}].`,
      { project, workflowProfile: profileInfo },
    );
  },
);

server.registerTool(
  'crew_set_workflow_profile',
  {
    title: 'Set Project Workflow Tier',
    description:
      'Upgrade or switch the active project workflow profile mid-project (micro=2 stages, small=3 stages, standard=6 stages, enterprise=9 stages) while preserving completed phases and tasks.',
    inputSchema: {
      workspacePath: z.string().optional(),
      workflowProfile: WorkflowProfileSchema.describe('Target workflow tier: micro, small, standard, or enterprise'),
    },
  },
  async (args) => {
    const project = service.setWorkflowProfile(args);
    const info = WORKFLOW_PROFILES[args.workflowProfile];
    return jsonResult(
      `Switched "${project.name}" to ${info.shortBadge} [Active: P${info.activePhases.join(', P')} | Current: P${project.currentPhase}].`,
      { workflowProfile: args.workflowProfile, currentPhase: project.currentPhase, phaseStatus: project.phaseStatus },
    );
  },
);

server.registerTool(
  'crew_select_team',
  {
    title: 'Select Active Specialist Agents',
    description: 'Activate only the specialist agents required for this project; unneeded agents stay inactive.',
    inputSchema: {
      workspacePath: z.string().optional(),
      activeAgentIds: z.array(z.string()).describe('Array of crew-* agent IDs to activate'),
      rationale: z.string().optional(),
    },
  },
  async (args) => {
    const project = service.selectTeam(args);
    const active = Object.values(project.agents)
      .filter((a) => a.active)
      .map((a) => a.id);
    return jsonResult(`Active team updated (${active.length} agents): ${active.join(', ')}`, {
      activeAgents: active,
    });
  },
);

server.registerTool(
  'crew_set_phase',
  {
    title: 'Set Project Lifecycle Phase',
    description:
      'Transition project to Phase 1-9 and optionally mark inapplicable phases as skipped. Enforces crew-security adversarial PASS gate on active reviewerPhases unless bypassReviewGate=true.',
    inputSchema: {
      workspacePath: z.string().optional(),
      phase: PhaseNumberSchema,
      skipPhases: z.array(PhaseNumberSchema).optional(),
      bypassReviewGate: z
        .boolean()
        .optional()
        .describe('Explicitly bypass the crew-security PASS phase gate (only when instructed by user).'),
      bypassPlanGate: z
        .boolean()
        .optional()
        .describe('Explicitly bypass the pre-code plan_signoff product alignment gate (only when instructed by user).'),
    },
  },
  async (args) => {
    const project = service.setPhase(args);
    return jsonResult(`Project transitioned to Phase ${project.currentPhase}.`, {
      currentPhase: project.currentPhase,
      phaseStatus: project.phaseStatus,
      phaseReviews: project.phaseReviews ?? {},
    });
  },
);

server.registerTool(
  'crew_record_review',
  {
    title: 'Record Code Review Verdict',
    description:
      'Record an adversarial crew-security PASS or REJECT code review verdict for a lifecycle phase (and optional task), with 3-strike circuit breaker (auto model-tier escalation on reject #2, hard human pause on reject #3) and Phase 7 live runtime verification tracking.',
    inputSchema: {
      workspacePath: z.string().optional(),
      phase: PhaseNumberSchema,
      verdict: ReviewVerdictSchema,
      summary: z.string().min(1),
      taskId: z.string().optional(),
      ownerAgent: z.string().optional(),
      findingsCount: z.number().int().min(0).optional(),
      edgeCasesTested: z.array(z.string()).optional(),
      reviewerAgent: z.string().optional(),
      runtimeCheckVerified: z
        .boolean()
        .optional()
        .describe('Phase 7 live runtime/E2E smoke check result (false blocks PASS).'),
      runtimeCheckNotes: z.string().optional(),
    },
  },
  async (args) => {
    const res = service.recordReviewVerdict(args);
    const cbNote =
      res.circuitBreakerAction === 'escalate_model_tier'
        ? `, ESCALATED MODEL -> ${res.escalatedModelTier ?? 'inherit'}`
        : res.circuitBreakerAction === 'hard_pause_human_escalation'
          ? `, HARD PAUSED (approval ${res.escalationApproval?.id ?? 'pending'})`
          : '';
    const msg =
      res.review.verdict === 'PASS'
        ? `Phase ${res.review.phase} Review PASSED (attempt #${res.review.attempts}): ${res.review.summary}`
        : `Phase ${res.review.phase} Review REJECTED (attempt #${res.review.attempts}${res.review.ownerAgent ? `, route -> ${res.review.ownerAgent}` : ''}${cbNote}): ${res.review.summary}`;
    return jsonResult(msg, res);
  },
);

server.registerTool(
  'crew_request_contract_change',
  {
    title: 'Request Contract Change (CCR)',
    description:
      'Escalate a real technical/library/DB blocker against a locked Phase 3/spec contract instead of hacking around tests. Blocks the coder task and routes to Atlas -> Architect -> Tester.',
    inputSchema: {
      workspacePath: z.string().optional(),
      taskId: z.string(),
      requestedBy: z.string(),
      contractTarget: z.string().min(1),
      currentContract: z.string().min(1),
      proposedContract: z.string().min(1),
      reason: z.string().min(1),
    },
  },
  async (args) => {
    const res = service.requestContractChange(args);
    return jsonResult(
      `Created Contract Change Request ${res.ccr.id} for ${res.ccr.contractTarget} (task ${res.task.id} blocked). ${res.nextSteps}`,
      res,
    );
  },
);

server.registerTool(
  'crew_resolve_contract_change',
  {
    title: 'Resolve Contract Change (CCR)',
    description:
      'Transition a Contract Change Request: "approved" (Architect updated contract doc), "applied" (Tester updated tests + proved redRunVerified=true, automatically unblocking Coder task), or "rejected" (contract stands).',
    inputSchema: {
      workspacePath: z.string().optional(),
      ccrId: z.string(),
      status: z.enum(['approved', 'applied', 'rejected']),
      resolvedBy: z.string().optional(),
      architectNotes: z.string().optional(),
      testerNotes: z.string().optional(),
      redRunVerified: z.boolean().optional(),
    },
  },
  async (args) => {
    const res = service.resolveContractChange(args);
    return jsonResult(
      `Contract Change ${res.ccr.id} marked ${res.ccr.status.toUpperCase()} (task ${res.task.id} is now ${res.task.status}).`,
      res,
    );
  },
);

server.registerTool(
  'crew_record_test_audit',
  {
    title: 'Record Phase 6A.5 Test Spec Audit',
    description:
      'Audit crew-tester Phase 6A Test-First suites before Phase 6B coding begins (callable only by crew-architect or crew-security) to catch mock abuse, brittle internal assertions, or missing acceptance criteria.',
    inputSchema: {
      workspacePath: z.string().optional(),
      phase: PhaseNumberSchema.optional(),
      taskId: z.string().optional(),
      testFiles: z.array(z.string()),
      auditedBy: z.string(),
      verdict: TestSpecAuditVerdictSchema,
      acceptanceCriteriaCovered: z.boolean(),
      mockAbuseDetected: z.boolean(),
      brittleInternalAssertions: z.boolean(),
      findings: z.array(z.string()).optional(),
      summary: z.string().min(1),
    },
  },
  async (args) => {
    const res = service.recordTestSpecAudit(args);
    return jsonResult(
      `Test Spec Audit ${res.audit.id} [${res.audit.verdict}] by ${res.audit.auditedBy}: ${res.audit.summary}`,
      res,
    );
  },
);

server.registerTool(
  'crew_record_repo_recon',
  {
    title: 'Record Phase 0 Brownfield Repo Recon',
    description:
      'Record Phase 0 codebase reconnaissance (existing conventions, auth/DB patterns, blast radius, and docs/00-repo-recon.md path) on brownfield repositories before planning or coding.',
    inputSchema: {
      workspacePath: z.string().optional(),
      reconDocPath: z.string().optional(),
      conventionsNotes: z.string().min(1),
      blastRadiusNotes: z.string().min(1),
      recordedBy: z.string().optional(),
    },
  },
  async (args) => {
    const project = service.recordRepoRecon(args);
    return jsonResult(
      `Recorded Phase 0 Repo Recon (${project.repoRecon?.reconDocPath ?? 'docs/00-repo-recon.md'}) for ${project.projectMode} project "${project.name}".`,
      { projectMode: project.projectMode, repoRecon: project.repoRecon },
    );
  },
);

server.registerTool(
  'crew_create_task',
  {
    title: 'Create Crew Task',
    description:
      'Create a task in the DAG scheduler with dependency/duplicate detection, parallel file ownership locks (`ownedFiles`), and per-task Antigravity model routing.',
    inputSchema: {
      workspacePath: z.string().optional(),
      phase: PhaseNumberSchema,
      title: z.string(),
      description: z.string(),
      assignedAgent: z.string(),
      priority: TaskPrioritySchema.optional(),
      complexity: TaskComplexitySchema.optional(),
      dependsOn: z.array(z.string()).optional(),
      acceptanceCriteria: z.array(z.string()).optional(),
      deliverables: z.array(z.string()).optional(),
      ownedFiles: z
        .array(z.string())
        .optional()
        .describe('Workspace-relative file paths or globs exclusively owned by this task to prevent parallel write collisions (e.g. ["src/api/*", "package.json"]).'),
    },
  },
  async (args) => {
    const res = service.createTask(args);
    const tierInfo = ANTIGRAVITY_MODEL_TIERS[res.task.modelTierKey ?? 'user_selected'];
    const modelTag = `complexity=${res.task.complexity ?? 'standard'}, Model="${res.task.recommendedModel ?? 'inherit'}" (${tierInfo.shortBadge})`;
    const msg = res.deduplicated
      ? `Duplicate prevented — existing ${res.task.id} (${res.task.title}) [${modelTag}].`
      : `Created ${res.task.id} -> ${res.task.assignedAgent} [${modelTag}].`;
    return modelResult(msg, res);
  },
);

server.registerTool(
  'crew_update_task',
  {
    title: 'Update Crew Task Progress',
    description: 'Update task status, progress %, result summary, error diagnostics, or subagent conversation ID.',
    inputSchema: {
      workspacePath: z.string().optional(),
      taskId: z.string(),
      status: TaskStatusSchema.optional(),
      progressPercent: z.number().min(0).max(100).optional(),
      resultSummary: z.string().optional(),
      error: z.string().optional(),
      reviewVerdict: ReviewVerdictSchema.optional(),
      conversationId: z.string().optional(),
      estimatedContextPercent: z.number().min(0).max(100).optional(),
    },
  },
  async (args) => {
    const task = service.updateTask(args);
    return jsonResult(`Updated task ${task.id}: status=${task.status}, progress=${task.progressPercent}%.`, {
      task,
    });
  },
);

server.registerTool(
  'crew_reassign_task',
  {
    title: 'Reassign Failed Task',
    description: 'Reassign a failed or blocked task to another specialist (or escalate to user if max retries exceeded).',
    inputSchema: {
      workspacePath: z.string().optional(),
      taskId: z.string(),
      newAgentId: z.string(),
      reason: z.string(),
    },
  },
  async (args) => {
    const res = service.reassignTask(args);
    const msg = res.escalatedToUser
      ? `Task ${res.task.id} exceeded max retries — paused and escalated to user.`
      : `Reassigned task ${res.task.id} to ${res.task.assignedAgent} (retry ${res.task.retryCount}/${res.task.maxRetries}).`;
    return jsonResult(msg, res);
  },
);

server.registerTool(
  'crew_get_ready_tasks',
  {
    title: 'Get Ready Tasks & Parallel Batches',
    description: 'List pending tasks whose dependencies are complete, including recommended per-task Model tiers.',
    inputSchema: {
      workspacePath: z.string().optional(),
      phase: PhaseNumberSchema.optional(),
      verbose: z.boolean().optional(),
    },
  },
  async ({ workspacePath, phase, verbose }) => {
    const res = service.getReadyTasks(workspacePath, phase);
    const brief = res.readyTasks
      .map(
        (t) =>
          `${t.id}->${t.assignedAgent}[Model="${t.recommendedModel ?? 'inherit'}" (${ANTIGRAVITY_MODEL_TIERS[t.modelTierKey ?? 'user_selected'].shortBadge})]: ${t.title}`,
      )
      .join(' | ');
    const deferredTag =
      res.deferredByFileLock.length > 0
        ? `, deferredByFileLock=${res.deferredByFileLock.length}`
        : '';
    return modelResult(
      `Ready (${res.readyTasks.length}${deferredTag}, progress ${res.overallProgressPercent}%): ${brief || 'none'}`,
      res,
      verbose,
    );
  },
);

server.registerTool(
  'crew_request_approval',
  {
    title: 'Request User Approval Gate',
    description: 'Create a mandatory user approval checkpoint and pause workflow until explicitly approved or rejected.',
    inputSchema: {
      workspacePath: z.string().optional(),
      gateType: ApprovalGateTypeSchema,
      phase: PhaseNumberSchema,
      requestedBy: z.string(),
      action: z.string(),
      rationale: z.string(),
      expectedImpact: z.string(),
      affectedTargets: z.array(z.string()).optional(),
    },
  },
  async (args) => {
    const approval = service.requestApproval(args);
    return jsonResult(
      `Created pending approval ${approval.id} [${approval.gateType}]. Pause and obtain explicit user approval before proceeding.`,
      { approval },
    );
  },
);

server.registerTool(
  'crew_resolve_approval',
  {
    title: 'Record Explicit User Approval Decision',
    description:
      'Record an explicit user Approve or Reject decision after the user responds in chat. Rejections are immutable and can never be bypassed.',
    inputSchema: {
      workspacePath: z.string().optional(),
      approvalId: z.string(),
      decision: z.enum(['approved', 'rejected']),
      userComment: z.string().optional(),
    },
  },
  async (args) => {
    const approval = service.resolveApproval(args);
    return jsonResult(`Approval ${approval.id} recorded as ${approval.status.toUpperCase()}.`, {
      approval,
    });
  },
);

server.registerTool(
  'crew_get_permissions',
  {
    title: 'Get User Permission Preferences',
    description:
      'Read the user permission profile (autonomous, essential, or strict) and per-category confirmation flags so Atlas only pauses for permissions the user actually wants.',
    inputSchema: {},
  },
  async () => {
    const prefs = service.getPermissionPreferences();
    return jsonResult(
      `Permission Profile: ${prefs.profile} (planSignoff=${prefs.confirmPlanSignoff ?? true}, phaseCheckpoints=${prefs.confirmPhaseCheckpoints}, fileOverwrites=${prefs.confirmFileOverwrites}, riskyDeps=${prefs.confirmRiskyDependencies}, skillScripts=${prefs.confirmImportedSkillScripts}, prodDeploy=${prefs.confirmProductionDeploy}).`,
      { permissionPreferences: prefs },
    );
  },
);

server.registerTool(
  'crew_set_permissions',
  {
    title: 'Set User Permission Profile',
    description:
      'Update the global permission profile (autonomous = minimal/deploy-only, essential = recommended critical + single pre-code plan_signoff, strict = every phase & file overwrite) or individual toggle flags.',
    inputSchema: {
      profile: PermissionProfileSchema.optional(),
      confirmFileOverwrites: z.boolean().optional(),
      confirmPhaseCheckpoints: z.boolean().optional(),
      confirmPlanSignoff: z.boolean().optional(),
      confirmRiskyDependencies: z.boolean().optional(),
      confirmImportedSkillScripts: z.boolean().optional(),
      confirmDestructiveGit: z.boolean().optional(),
      confirmSensitiveFiles: z.boolean().optional(),
      confirmProductionDeploy: z.boolean().optional(),
    },
  },
  async (args) => {
    const prefs = service.setPermissionPreferences(args);
    return jsonResult(`Updated permission profile to "${prefs.profile}".`, {
      permissionPreferences: prefs,
    });
  },
);

server.registerTool(
  'crew_check_approval',
  {
    title: 'Check Approval Gate Status',
    description: 'Verify whether a required approval gate has been approved.',
    inputSchema: {
      workspacePath: z.string().optional(),
      gateType: ApprovalGateTypeSchema,
      phase: PhaseNumberSchema.optional(),
    },
  },
  async ({ workspacePath, gateType, phase }) => {
    const res = service.checkApproval(workspacePath, gateType, phase);
    return jsonResult(`Gate ${gateType}: approved=${res.approved}, pending=${res.pending.length}.`, res);
  },
);

server.registerTool(
  'crew_post_message',
  {
    title: 'Post Agent-to-Agent Message',
    description:
      'Post a structured handoff, blocker, question, or resolution message to the shared agent message bus. Pass `structuredHandoff` on handoffs to enforce Invariants, Locked Paths, Edge Cases, and Open Risks without detail loss.',
    inputSchema: {
      workspacePath: z.string().optional(),
      fromAgent: z.string(),
      toAgent: z.string(),
      subject: z.string(),
      body: z.string(),
      kind: z.enum(['delegation', 'handoff', 'question', 'blocker', 'review', 'resolution']),
      taskId: z.string().nullable().optional(),
      structuredHandoff: StructuredHandoffSchema.optional(),
    },
  },
  async (args) => {
    const res = service.postMessage(args);
    const warnSuffix = res.handoffWarning ? ` [Note: ${res.handoffWarning}]` : '';
    return jsonResult(
      `Message ${res.message.id} posted (${res.message.fromAgent} -> ${res.message.toAgent}).${warnSuffix}`,
      res,
    );
  },
);

server.registerTool(
  'crew_read_inbox',
  {
    title: 'Read Agent Inbox',
    description: 'Read pending/recent messages addressed to a specific agent.',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
      markRead: z.boolean().optional(),
    },
  },
  async ({ workspacePath, agentId, markRead }) => {
    const messages = service.readInbox(workspacePath, agentId, markRead ?? true);
    return jsonResult(`Found ${messages.length} messages for ${agentId}.`, { messages });
  },
);

server.registerTool(
  'crew_save_note',
  {
    title: 'Save Agent Working Note',
    description: 'Persist an agent working note to .ai-dev-crew/notes/<agent>.md before context rotation or handoff.',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
      noteMarkdown: z.string(),
    },
  },
  async ({ workspacePath, agentId, noteMarkdown }) => {
    const filePath = service.saveAgentNote(workspacePath, agentId, noteMarkdown);
    return jsonResult(`Saved working note for ${agentId} to ${filePath}.`, { filePath });
  },
);

server.registerTool(
  'crew_log_decision',
  {
    title: 'Log Project Decision (ADR)',
    description: 'Append a verified architecture, product, or conflict-resolution decision to .ai-dev-crew/decisions.md.',
    inputSchema: {
      workspacePath: z.string().optional(),
      title: z.string(),
      decidedBy: z.string(),
      rationale: z.string(),
      impact: z.string(),
    },
  },
  async (args) => {
    const entry = service.logDecision(args);
    return jsonResult(`Logged project decision "${args.title}".`, { entry });
  },
);

server.registerTool(
  'crew_compact_agent_context',
  {
    title: 'Compact Agent Context Window',
    description:
      'Compact an agent context window by writing a concise handoff brief to .ai-dev-crew/notes/<agentId>.md, clearing its previous session ID so its next subagent launch starts with a fresh clean window (and saving a verified checkpoint for Atlas).',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string().describe('Agent ID such as crew-atlas, crew-api, crew-frontend'),
      note: z.string().optional().describe('Optional operator note to preserve in the compact brief'),
    },
  },
  async (args) => {
    const outcome = service.compactAgentContext(args);
    const tail = outcome.isCoordinator
      ? `Saved checkpoint ${outcome.checkpointId ?? ''} — run /compact in chat (or open a fresh chat) to finish compacting Atlas's live conversation.`
      : 'Cleared previous subagent session ID so the next delegation starts in a fresh context window.';
    return jsonResult(
      `Compacted ${outcome.agentName} context (~${outcome.previousTokens.toLocaleString()} -> ~${outcome.compactedTokens.toLocaleString()} tok). ${tail}`,
      outcome,
    );
  },
);

server.registerTool(
  'crew_create_checkpoint',
  {
    title: 'Create Verified Progress Checkpoint',
    description:
      'Save a verified checkpoint snapshot and compressed handoff brief (.ai-dev-crew/handoff-brief.md) for safe pause, context rollover, or 5-hour quota safe-stop.',
    inputSchema: {
      workspacePath: z.string().optional(),
      reason: z.enum([
        'phase_boundary',
        'context_threshold',
        'quota_5h_safe_stop',
        'manual',
        'approval_pause',
      ]),
      completedSummary: z.string(),
      keyDecisions: z.array(z.string()).optional(),
      resumeInstructions: z.string(),
    },
  },
  async (args) => {
    const checkpoint = service.createCheckpoint(args);
    return jsonResult(
      `Saved verified checkpoint ${checkpoint.id} (${checkpoint.reason}) at Phase ${checkpoint.phase}.`,
      { checkpoint },
    );
  },
);

server.registerTool(
  'crew_get_resume_state',
  {
    title: 'Get Resume State & Quota Status',
    description: 'Load latest checkpoint, pending tasks/approvals, token settings, context health, and 5-hour quota status.',
    inputSchema: {
      workspacePath: z.string().optional(),
      verbose: z.boolean().optional(),
    },
  },
  async ({ workspacePath, verbose }) => {
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quota = service.getQuotaStatus();
    const latestCheckpoint = snapshot.checkpoints[0] ?? null;
    const pendingTasks = snapshot.tasks.filter(
      (t) => t.status === 'pending' || t.status === 'in_progress',
    );
    const pendingApprovals = snapshot.approvals.filter((a) => a.status === 'pending');
    const tok = snapshot.tokenOptimization;
    return modelResult(
      snapshot.project
        ? `Project "${snapshot.project.name}" P${snapshot.project.currentPhase}/9 (${snapshot.project.status}) | Checkpoint: ${latestCheckpoint?.id ?? 'none'} | Pending tasks: ${pendingTasks.length} (${pendingTasks.map((t) => `${t.id}->${t.assignedAgent}[${t.recommendedModel ?? 'inherit'}]`).slice(0, 6).join(', ') || 'none'}) | Pending approvals: ${pendingApprovals.length} | Token: ${tok?.mode ?? 'balanced'}/${tok?.modelRouting ?? 'task_adaptive'} | 5h: ${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m (${quota.state.status}).`
        : 'No active project found.',
      {
        project: snapshot.project,
        latestCheckpoint,
        pendingTasks,
        pendingApprovals,
        tokenOptimization: tok,
        contextHealth: snapshot.contextHealth,
        quota,
      },
      verbose,
    );
  },
);

// 4. GitHub Skill Import & Central Skill Manager Tools
server.registerTool(
  'crew_skill_import_github',
  {
    title: 'Import Skills from GitHub',
    description:
      'Import and analyze reusable skills (including Claude Code SKILL.md format) from a GitHub repository. Preserves originals, builds an Antigravity compatibility layer, scans scripts/dependencies for security risks, detects duplicates, and reports compatible / partially compatible / incompatible skills without silently discarding unsupported features.',
    inputSchema: {
      repoUrl: z.string().describe('GitHub repo shorthand (owner/repo) or full URL'),
      ref: z.string().optional().describe('Optional branch, tag, or commit SHA'),
      skillPaths: z
        .array(z.string())
        .optional()
        .describe('Optional list of specific skill folder names or paths inside the repo'),
      assignToAgents: z
        .array(z.string())
        .optional()
        .describe('Optional crew-* agent IDs (or ["all"]) to assign imported skills to'),
      enableByDefault: z.boolean().optional(),
      overwriteExisting: z.boolean().optional(),
      maxSkills: z.number().int().min(1).max(30).optional(),
    },
  },
  async (args) => {
    const outcome = await service.skillManager.importFromGitHub(args);
    const r = outcome.report;
    return jsonResult(
      `Imported ${outcome.imported.length} skill(s) from ${args.repoUrl} (duplicates skipped: ${outcome.duplicates.length}). Registry totals: ${r.compatible.length} compatible, ${r.partiallyCompatible.length} partially compatible, ${r.incompatible.length} incompatible, ${r.securityWarnings.length} security warning(s), ${r.requiredAdaptations.length} adaptation item(s).`,
      outcome,
    );
  },
);

server.registerTool(
  'crew_skill_import_local',
  {
    title: 'Import Local Skill Directory',
    description: 'Import, analyze, security-scan, and register a local skill directory containing SKILL.md.',
    inputSchema: {
      skillDir: z.string().describe('Absolute path to local skill directory'),
      assignToAgents: z.array(z.string()).optional(),
      enableByDefault: z.boolean().optional(),
      overwriteExisting: z.boolean().optional(),
    },
  },
  async (args) => {
    const outcome = service.skillManager.importFromLocalDir(args);
    return jsonResult(
      `Imported ${outcome.imported.length} local skill(s) (duplicates: ${outcome.duplicates.length}).`,
      outcome,
    );
  },
);

server.registerTool(
  'crew_skill_report',
  {
    title: 'Get Skill Manager Compatibility & Security Report',
    description:
      'Return the complete Skill Manager report listing compatible, partially compatible, and incompatible skills, security warnings, required adaptations, and duplicates.',
    inputSchema: {},
  },
  async () => {
    const report = service.skillManager.getReport();
    return jsonResult(
      `Skills Registry (${report.totalSkills} total: ${report.enabledCount} enabled, ${report.disabledCount} disabled) — Compatible: ${report.compatible.length}, Partially Compatible: ${report.partiallyCompatible.length}, Incompatible: ${report.incompatible.length}, Security Warnings: ${report.securityWarnings.length}, Required Adaptations: ${report.requiredAdaptations.length}.`,
      report,
    );
  },
);

server.registerTool(
  'crew_skill_assign',
  {
    title: 'Assign Skill to Agents',
    description: 'Assign an imported skill to an individual agent, multiple agents, or ["all"].',
    inputSchema: {
      skillId: z.string(),
      agentIds: z.array(z.string()).describe('crew-* agent IDs or ["all"]'),
      mode: z.enum(['replace', 'add', 'remove']).optional(),
    },
  },
  async (args) => {
    const skill = service.skillManager.assignSkill(args);
    return jsonResult(
      `Assigned skill "${skill.id}" to: ${skill.assignedAgents.join(', ') || 'none'}.`,
      { skill },
    );
  },
);

server.registerTool(
  'crew_skill_toggle',
  {
    title: 'Enable or Disable Skill',
    description: 'Enable or disable an individual imported skill in the local registry and Antigravity plugin.',
    inputSchema: {
      skillId: z.string(),
      enabled: z.boolean(),
    },
  },
  async ({ skillId, enabled }) => {
    const skill = service.skillManager.setSkillEnabled(skillId, enabled);
    return jsonResult(`Skill "${skill.id}" is now ${skill.enabled ? 'ENABLED' : 'DISABLED'}.`, {
      skill,
    });
  },
);

server.registerTool(
  'crew_skill_check_updates',
  {
    title: 'Check GitHub Skill Updates',
    description: 'Check whether newer upstream commits exist on GitHub for registered skills.',
    inputSchema: {
      skillId: z.string().optional(),
    },
  },
  async ({ skillId }) => {
    const updates = await service.skillManager.checkForUpdates(skillId);
    const avail = updates.filter((u) => u.updateAvailable).length;
    return jsonResult(
      `Checked ${updates.length} GitHub skill(s): ${avail} update(s) available.`,
      { updates },
    );
  },
);

server.registerTool(
  'crew_skill_update',
  {
    title: 'Update Skill from GitHub',
    description: 'Pull the latest upstream version of a GitHub skill, re-run compatibility & security analysis, and update version history.',
    inputSchema: {
      skillId: z.string(),
    },
  },
  async ({ skillId }) => {
    const skill = await service.skillManager.updateSkill(skillId);
    return jsonResult(
      `Updated skill "${skill.id}" to ${skill.version.current} (compatibility: ${skill.compatibility}, security warnings: ${skill.securityWarnings.length}).`,
      { skill },
    );
  },
);

server.registerTool(
  'crew_skill_get_agent_skills',
  {
    title: 'Get Enabled Skills Assigned to Agent',
    description: 'List all enabled compatible/adapted skills assigned to a specific crew-* agent.',
    inputSchema: {
      agentId: z.string(),
    },
  },
  async ({ agentId }) => {
    const skills = service.skillManager.getSkillsForAgent(agentId);
    return jsonResult(
      `Agent ${agentId} has ${skills.length} enabled skill(s): ${skills.map((s) => s.id).join(', ') || 'none'}.`,
      { agentId, skills },
    );
  },
);

server.registerTool(
  'crew_skill_request_exec_approval',
  {
    title: 'Request Approval for Imported Skill Script or Dependency',
    description:
      'Mandatory user approval checkpoint before executing any script or installing dependencies declared by an imported skill.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string(),
      kind: z.enum(['script_execution', 'dependency_install']),
      target: z.string().describe('Script path or package/dependency command requiring approval'),
      requestedBy: z.string(),
    },
  },
  async ({ workspacePath, skillId, kind, target, requestedBy }) => {
    const skill = service.skillManager.getSkill(skillId);
    if (!skill) throw new Error(`Skill not found: ${skillId}`);
    const gateType =
      kind === 'script_execution' ? 'skill_script_execution' : 'risky_dependency_install';
    const approval = service.requestApproval({
      workspacePath,
      gateType,
      phase: 6,
      requestedBy,
      action: `Approve imported skill "${skillId}" ${kind.replace('_', ' ')}: ${target}`,
      rationale: `Imported skill "${skill.displayName}" (${skill.source.repo ?? 'local'}) includes ${kind === 'script_execution' ? 'an executable script' : 'external dependencies'} with ${skill.securityWarnings.length} security warning(s).`,
      expectedImpact:
        kind === 'script_execution'
          ? `Executes imported script "${target}" on your local environment.`
          : `Installs external dependencies (${target}) into the project environment.`,
      affectedTargets: [skillId, target, skill.paths.adaptedDir],
    });
    return jsonResult(
      `Created mandatory approval ${approval.id} [${gateType}] for skill "${skillId}". Pause until user approves.`,
      { approval },
    );
  },
);

const NativeToolEnum = z.enum([
  'read_file',
  'edit_file',
  'write_file',
  'run_command',
  'manage_task',
  'search_web',
]);
const AgentTeamEnum = z.enum([
  'management_analysis',
  'design',
  'development',
  'quality_ops',
  'custom',
]);

server.registerTool(
  'crew_agent_list',
  {
    title: 'List All Registered Crew Agents',
    description: 'List all core and user-created custom agents with their current display names, roles, teams, and tools.',
    inputSchema: {},
  },
  async () => {
    const agents = service.listAgents();
    return jsonResult(
      `Registered agents (${agents.length}): ${agents.map((a) => `${a.name} (${a.id})`).join(', ')}`,
      { agents },
    );
  },
);

server.registerTool(
  'crew_project_agent_usage',
  {
    title: 'Get Project-Wise Agent Usage',
    description:
      'View how agents are utilized across each registered project (or a single workspace): active/used agents, assigned/completed/failed task counts, workload share %, phases contributed to, inter-agent messages, and current tasks.',
    inputSchema: {
      workspacePath: z
        .string()
        .optional()
        .describe('Optional workspace directory path to inspect a single project; omit to view all projects.'),
      activeOnly: z
        .boolean()
        .optional()
        .default(true)
        .describe('When true (default), lists only agents active/used in each project; set false to include standby agents.'),
    },
  },
  async ({ workspacePath, activeOnly }) => {
    const projects = service.getProjectAgentUsage({ workspacePath, activeOnly });
    if (projects.length === 0) {
      return jsonResult('No registered Helion Crew projects found yet.', { projects: [] });
    }
    const lines = projects.map((p) => {
      const usedList = p.agentUsage
        .filter((a) => a.usedInProject)
        .map(
          (a) =>
            `${a.agentName} [${a.status}, tasks: ${a.completedTasks}/${a.assignedTasks}${
              a.phasesUsed.length > 0 ? `, P${a.phasesUsed.join('/P')}` : ''
            }]`,
        )
        .join(', ');
      return `• ${p.projectName} (${p.projectType}, Phase ${p.currentPhase}/9, ${p.overallProgressPercent}% done, ${p.usedAgentsCount}/${p.totalCatalogAgents} agents used): ${usedList || 'None yet'}`;
    });
    return jsonResult(
      `Project-wise agent usage (${projects.length} project${projects.length === 1 ? '' : 's'}):\n${lines.join('\n')}`,
      { projects },
    );
  },
);

server.registerTool(
  'crew_agent_create',
  {
    title: 'Create New Custom Specialist Agent',
    description:
      'Create a brand-new custom specialist agent, write its Antigravity agents/crew-*.md definition, and register it in the Crew Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      name: z.string().min(1).describe('Display name of the new agent (e.g. Nova, DataViz, MLBot)'),
      role: z.string().min(1).describe('Specialist role title (e.g. AI/ML Engineer, Growth Marketer)'),
      summary: z.string().min(1).describe('Core responsibilities and focus area'),
      team: AgentTeamEnum.optional(),
      tools: z.array(NativeToolEnum).optional(),
      customInstructions: z.string().optional(),
      instructionsFilePath: z
        .string()
        .optional()
        .describe('Optional path to a local .md file whose contents will be loaded as custom instructions'),
      activateInProject: z.boolean().optional(),
    },
  },
  async (args) => {
    const agent = service.createAgent(args);
    return jsonResult(
      `Created custom agent "${agent.name}" (${agent.role}) with ID ${agent.id}. Antigravity will discover agents/${agent.id}.md automatically.`,
      { agent },
    );
  },
);

server.registerTool(
  'crew_agent_rename',
  {
    title: 'Rename or Edit Existing Agent',
    description:
      'Rename an existing core or custom agent (updating its display name, role, summary, or tools while preserving its stable ID and task history).',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string().describe('Agent ID such as crew-frontend or a custom crew-* ID'),
      name: z.string().optional().describe('New display name'),
      role: z.string().optional().describe('Optional updated role title'),
      summary: z.string().optional().describe('Optional updated summary'),
      team: AgentTeamEnum.optional(),
      tools: z.array(NativeToolEnum).optional(),
      customInstructions: z.string().optional(),
      instructionsFilePath: z
        .string()
        .optional()
        .describe('Optional path to a local .md file to attach as custom instructions'),
    },
  },
  async (args) => {
    const agent = service.updateAgent(args);
    return jsonResult(`Updated agent ${agent.id} -> "${agent.name}" (${agent.role}).`, { agent });
  },
);

server.registerTool(
  'crew_agent_delete',
  {
    title: 'Delete Custom Specialist Agent',
    description: 'Delete a user-created custom specialist agent (the 10 built-in core agents are protected and can be renamed or kept inactive).',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
    },
  },
  async ({ workspacePath, agentId }) => {
    const deleted = service.deleteAgent(agentId, workspacePath);
    return jsonResult(
      deleted ? `Deleted custom agent ${agentId}.` : `Agent ${agentId} was not found.`,
      { agentId, deleted },
    );
  },
);

server.registerTool(
  'crew_skill_remove',
  {
    title: 'Remove Imported Skill',
    description: 'Uninstall an imported skill from the local registry and Antigravity active skills directory.',
    inputSchema: {
      skillId: z.string(),
    },
  },
  async ({ skillId }) => {
    const removed = service.skillManager.removeSkill(skillId);
    return modelResult(
      removed ? `Removed skill "${skillId}" from registry.` : `Skill "${skillId}" was not found.`,
      { skillId, removed },
    );
  },
);

server.registerTool(
  'crew_get_token_settings',
  {
    title: 'Get Token Optimization & Model Routing Settings',
    description:
      'Read active Token Efficiency Mode (economy, balanced, max_quality), Per-Task Model Routing preference (task_adaptive vs user_selected), Fast-Track phase plan, and estimated token savings.',
    inputSchema: {
      workspacePath: z.string().optional(),
      verbose: z.boolean().optional(),
    },
  },
  async ({ workspacePath, verbose }) => {
    const res = service.getTokenOptimizationSettings(workspacePath);
    const { config: c, savings: s, fastTrack } = res;
    return modelResult(
      `Token Mode: ${c.mode} | Model Routing: ${c.modelRouting} | Per-turn overhead: ~${s.activeTurnOverheadTokens} est. tokens (-${s.turnOverheadSavedPercent}% vs baseline) | Active skills: ${s.activeSkillsCount}/${s.totalSkillsCount} (${s.slimmedSkillsCount} slimmed, -${s.skillsBytesSavedPercent}% bytes) | ${fastTrack.summary}`,
      res,
      verbose,
    );
  },
);

server.registerTool(
  'crew_set_token_settings',
  {
    title: 'Configure Token Efficiency & Model Routing',
    description:
      'Update Token Efficiency Mode (economy, balanced, max_quality), Default Workflow Sizing (auto, micro, small, standard, enterprise), or toggle Per-Task Dynamic Model Routing.',
    inputSchema: {
      workspacePath: z.string().optional(),
      mode: TokenEfficiencyModeSchema.optional(),
      modelRouting: ModelRoutingPolicySchema.optional(),
      defaultWorkflowProfile: WorkflowProfilePreferenceSchema.optional(),
      compactSkillBodies: z.boolean().optional(),
      autoPruneProjectSkills: z.boolean().optional(),
      compactMcpResponses: z.boolean().optional(),
      mergeLightweightPhases: z.boolean().optional(),
      maxSubagentSummaryWords: z.number().int().min(80).max(600).optional(),
    },
  },
  async (args) => {
    const res = service.setTokenOptimizationSettings(args);
    return modelResult(
      `Updated Token Settings -> mode=${res.config.mode}, modelRouting=${res.config.modelRouting}, defaultWorkflow=${res.config.defaultWorkflowProfile}, activeSkills=${res.savings.activeSkillsCount}/${res.savings.totalSkillsCount}.`,
      res,
    );
  },
);

server.registerTool(
  'crew_skill_slim',
  {
    title: 'Slim or Restore Imported Skills',
    description:
      'Non-destructively slim imported SKILL.md files (<=3 KB checklist + full guide preserved in references/full-guide.md and originals/), or restore full SKILL.md bodies.',
    inputSchema: {
      skillId: z.string().optional().describe('Optional single skill ID; omit to process all skills.'),
      restoreFull: z.boolean().optional().describe('Set true to restore full SKILL.md from references/full-guide.md.'),
    },
  },
  async ({ skillId, restoreFull }) => {
    if (restoreFull) {
      const res = service.skillManager.restoreFullSkills(skillId);
      return modelResult(`Restored full SKILL.md for ${res.restoredCount} skill(s).`, res);
    }
    if (skillId) {
      const skill = service.skillManager.slimSkill(skillId);
      return modelResult(
        `Slimmed skill "${skill.id}" (${skill.slimming?.originalSkillBytes ?? 0}B -> ${skill.slimming?.activeSkillBytes ?? 0}B).`,
        { skill },
      );
    }
    const res = service.skillManager.slimAllSkills();
    return modelResult(
      `Slimmed ${res.slimmedCount} skill(s): ${(res.bytesBefore / 1024).toFixed(1)} KB -> ${(res.bytesAfter / 1024).toFixed(1)} KB (originals & references/full-guide.md preserved).`,
      res,
    );
  },
);

server.registerTool(
  'crew_sync_project_skills',
  {
    title: 'Auto-Prune or Restore Project Skills',
    description:
      'Automatically enable stack-relevant imported skills for the active project and mute unrelated stack skills from per-turn <skills> metadata (or pass restoreAll=true to re-enable all).',
    inputSchema: {
      workspacePath: z.string().optional(),
      restoreAll: z.boolean().optional(),
    },
  },
  async ({ workspacePath, restoreAll }) => {
    const res = service.syncProjectSkills({ workspacePath, restoreAll });
    return modelResult(
      restoreAll
        ? `Restored ${res.restoredIds.length} auto-pruned skill(s); ${res.enabledIds.length} enabled.`
        : `Synced project skills: ${res.enabledIds.length} active, ${res.autoDisabledIds.length} unrelated stack skill(s) muted.`,
      res,
    );
  },
);

// 5. App-Only UI Tools (hidden from model, callable only by Dashboard MCP App)
const APP_ONLY = { ui: { visibility: ['app'] as const } };

server.registerTool(
  'crew_ui_get_snapshot',
  {
    title: 'UI Fetch Snapshot',
    description: 'App-only tool returning complete live state for the Dashboard UI.',
    inputSchema: {
      workspacePath: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath }) => {
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Snapshot loaded', { ...snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_resolve_approval',
  {
    title: 'UI Resolve Approval',
    description: 'App-only tool invoked when the user clicks Approve or Reject in the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      approvalId: z.string(),
      decision: z.enum(['approved', 'rejected']),
      userComment: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const approval = service.resolveApproval(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(`Approval ${approval.status}`, { approval, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_update_quota',
  {
    title: 'UI Configure 5h Quota Guard',
    description: 'App-only tool to reset/sync the 5-hour rolling quota window or adjust stop buffers.',
    inputSchema: {
      workspacePath: z.string().optional(),
      resetWindowNow: z.boolean().optional(),
      softWarningMinutes: z.number().int().min(30).max(290).optional(),
      hardStopMinutes: z.number().int().min(30).max(295).optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const quotaSummary = service.configureQuota(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    return uiResult('Quota updated', { quotaSummary, snapshot });
  },
);

server.registerTool(
  'crew_ui_set_rollover_mode',
  {
    title: 'UI Set Context Rollover Mode',
    description: 'App-only tool to toggle pause_and_prompt vs auto_new_conversation.',
    inputSchema: {
      workspacePath: z.string().optional(),
      mode: ContextRolloverModeSchema,
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, mode }) => {
    const project = service.setRolloverMode(workspacePath, mode);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Rollover mode updated', { project, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_create_checkpoint',
  {
    title: 'UI Manual Checkpoint',
    description: 'App-only tool to save a manual checkpoint snapshot from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      note: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, note }) => {
    const checkpoint = service.createCheckpoint({
      workspacePath,
      reason: 'manual',
      completedSummary: note?.trim() || 'Manual checkpoint triggered from Crew Dashboard.',
      resumeInstructions: 'Resume pending tasks from this verified checkpoint.',
    });
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Checkpoint saved', { checkpoint, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_skill_import_github',
  {
    title: 'UI Import GitHub Skill',
    description: 'App-only tool to import and analyze GitHub skills from the Dashboard Skills Manager tab.',
    inputSchema: {
      workspacePath: z.string().optional(),
      repoUrl: z.string(),
      skillPaths: z.array(z.string()).optional(),
      assignToAgents: z.array(z.string()).optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, repoUrl, skillPaths, assignToAgents }) => {
    const outcome = await service.skillManager.importFromGitHub({
      repoUrl,
      skillPaths,
      assignToAgents,
    });
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('GitHub skills imported', { outcome, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_skill_toggle',
  {
    title: 'UI Toggle Skill Enabled',
    description: 'App-only tool to enable or disable an individual skill from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string(),
      enabled: z.boolean(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, skillId, enabled }) => {
    const skill = service.skillManager.setSkillEnabled(skillId, enabled);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Skill toggled', { skill, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_skill_assign',
  {
    title: 'UI Assign Skill to Agents',
    description: 'App-only tool to update skill agent assignments from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string(),
      agentIds: z.array(z.string()),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, skillId, agentIds }) => {
    const skill = service.skillManager.assignSkill({ skillId, agentIds, mode: 'replace' });
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Skill assigned', { skill, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_skill_update',
  {
    title: 'UI Update GitHub Skill',
    description: 'App-only tool to pull latest GitHub commit and re-analyze an imported skill.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, skillId }) => {
    const skill = await service.skillManager.updateSkill(skillId);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Skill updated', { skill, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_set_permissions',
  {
    title: 'UI Set Permission Preferences',
    description: 'App-only tool to switch permission profile or individual permission checkboxes from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      profile: PermissionProfileSchema.optional(),
      confirmFileOverwrites: z.boolean().optional(),
      confirmPhaseCheckpoints: z.boolean().optional(),
      confirmRiskyDependencies: z.boolean().optional(),
      confirmImportedSkillScripts: z.boolean().optional(),
      confirmDestructiveGit: z.boolean().optional(),
      confirmSensitiveFiles: z.boolean().optional(),
      confirmProductionDeploy: z.boolean().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, ...opts }) => {
    const permissionPreferences = service.setPermissionPreferences(opts);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Permissions updated', { permissionPreferences, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_set_theme',
  {
    title: 'UI Set Dashboard Theme',
    description: 'App-only tool to persist the user-selected Dashboard color theme.',
    inputSchema: {
      workspacePath: z.string().optional(),
      theme: DashboardThemeSchema,
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, theme }) => {
    const dashboardTheme = service.setDashboardTheme(theme);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(`Theme updated to ${dashboardTheme}`, {
      dashboardTheme,
      snapshot,
      quotaSummary,
    });
  },
);

server.registerTool(
  'crew_ui_set_token_settings',
  {
    title: 'UI Set Token Optimization Settings',
    description: 'App-only tool to switch Token Efficiency Mode, Per-Task Model Routing, or Default Workflow Sizing from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      mode: TokenEfficiencyModeSchema.optional(),
      modelRouting: ModelRoutingPolicySchema.optional(),
      defaultWorkflowProfile: WorkflowProfilePreferenceSchema.optional(),
      compactSkillBodies: z.boolean().optional(),
      autoPruneProjectSkills: z.boolean().optional(),
      compactMcpResponses: z.boolean().optional(),
      mergeLightweightPhases: z.boolean().optional(),
      maxSubagentSummaryWords: z.number().int().min(80).max(600).optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const tokenSettings = service.setTokenOptimizationSettings(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Token settings updated', { tokenSettings, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_set_workflow_profile',
  {
    title: 'UI Set Project Workflow Tier',
    description: 'App-only tool to switch the active project workflow profile (micro, small, standard, enterprise) from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      workflowProfile: WorkflowProfileSchema,
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const project = service.setWorkflowProfile(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(`Workflow switched to ${args.workflowProfile}`, {
      project,
      snapshot,
      quotaSummary,
    });
  },
);

server.registerTool(
  'crew_ui_skill_slim',
  {
    title: 'UI Slim or Restore Skills',
    description: 'App-only tool to slim one/all imported skills or restore full SKILL.md bodies from the Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string().optional(),
      restoreFull: z.boolean().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, skillId, restoreFull }) => {
    const result = restoreFull
      ? service.skillManager.restoreFullSkills(skillId)
      : skillId
        ? { skill: service.skillManager.slimSkill(skillId) }
        : service.skillManager.slimAllSkills();
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Skill slimming updated', { result, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_sync_project_skills',
  {
    title: 'UI Sync Project Skills',
    description: 'App-only tool to auto-prune unrelated stack skills for the active project or restore all skills.',
    inputSchema: {
      workspacePath: z.string().optional(),
      restoreAll: z.boolean().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, restoreAll }) => {
    const result = service.syncProjectSkills({ workspacePath, restoreAll });
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Project skills synced', { result, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_agent_create',
  {
    title: 'UI Create Custom Agent',
    description: 'App-only tool to create a new custom specialist agent from the Crew Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      name: z.string().min(1),
      role: z.string().min(1),
      summary: z.string().min(1),
      team: AgentTeamEnum.optional(),
      tools: z.array(NativeToolEnum).optional(),
      customInstructions: z.string().optional(),
      instructionsFilePath: z
        .string()
        .optional()
        .describe('Optional path to a local .md file to attach as custom instructions'),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const agent = service.createAgent(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Agent created', { agent, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_agent_rename',
  {
    title: 'UI Rename or Edit Agent',
    description: 'App-only tool to rename an agent (and optionally update role/summary) from the Crew Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
      name: z.string().optional(),
      role: z.string().optional(),
      summary: z.string().optional(),
      tools: z.array(NativeToolEnum).optional(),
      customInstructions: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const agent = service.updateAgent(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Agent updated', { agent, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_compact_agent_context',
  {
    title: 'UI Compact Agent Context Window',
    description:
      'App-only tool invoked when the user clicks Compact Context in the Agent Detail Drawer.',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
      note: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const outcome = service.compactAgentContext(args);
    const snapshot = service.getDashboardSnapshot(args.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(`Compacted ${outcome.agentName} context`, {
      outcome,
      snapshot,
      quotaSummary,
    });
  },
);

server.registerTool(
  'crew_ui_agent_delete',
  {
    title: 'UI Delete Custom Agent',
    description: 'App-only tool to delete a user-created custom agent from the Crew Dashboard.',
    inputSchema: {
      workspacePath: z.string().optional(),
      agentId: z.string(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, agentId }) => {
    const deleted = service.deleteAgent(agentId, workspacePath);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Agent deleted', { deleted, snapshot, quotaSummary });
  },
);

server.registerTool(
  'crew_ui_pick_workspace_folder',
  {
    title: 'UI Pick Local Workspace Folder',
    description:
      'App-only tool that opens the native OS folder picker dialog and returns the selected absolute directory path.',
    inputSchema: {
      initialPath: z.string().optional(),
      title: z.string().optional(),
    },
    _meta: APP_ONLY,
  },
  async ({ initialPath, title }) => {
    const picked = await pickWorkspaceFolderNative({ initialPath, title });
    return uiResult(
      picked.selectedPath
        ? `Selected folder: ${picked.selectedPath}`
        : picked.cancelled
          ? 'Folder selection cancelled'
          : picked.error || 'Folder selection failed',
      picked,
    );
  },
);

server.registerTool(
  'crew_ui_start_new_project',
  {
    title: 'UI Start New Project in Fresh Conversation',
    description:
      'App-only tool invoked from the Dashboard New Project modal to initialize an isolated project workspace and launch a fresh Antigravity conversation.',
    inputSchema: {
      name: z.string().min(1),
      idea: z.string().min(1),
      projectType: z.string().optional(),
      workflowProfile: WorkflowProfilePreferenceSchema.optional(),
      workspacePath: z.string().optional(),
      rolloverMode: ContextRolloverModeSchema.optional(),
      launchViaLanguageServer: z.boolean().optional(),
    },
    _meta: APP_ONLY,
  },
  async (args) => {
    const launch = await service.startNewProject(args);
    const snapshot = service.getDashboardSnapshot(launch.workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(`Started project "${launch.project.name}"`, {
      launch,
      snapshot,
      quotaSummary,
    });
  },
);

server.registerTool(
  'crew_ui_link_project_conversation',
  {
    title: 'UI Link New Conversation to Project',
    description:
      'App-only tool to record a newly spawned Antigravity conversationId on a project workspace for live transcript tracking.',
    inputSchema: {
      workspacePath: z.string(),
      conversationId: z.string(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, conversationId }) => {
    const linked = service.linkProjectConversation(workspacePath, conversationId);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult(linked ? 'Conversation linked' : 'Conversation link skipped', {
      linked,
      snapshot,
      quotaSummary,
    });
  },
);

server.registerTool(
  'crew_ui_skill_remove',
  {
    title: 'UI Remove Skill',
    description: 'App-only tool to remove an imported skill from the local registry.',
    inputSchema: {
      workspacePath: z.string().optional(),
      skillId: z.string(),
    },
    _meta: APP_ONLY,
  },
  async ({ workspacePath, skillId }) => {
    const removed = service.skillManager.removeSkill(skillId);
    const snapshot = service.getDashboardSnapshot(workspacePath);
    const quotaSummary = service.getQuotaStatus();
    return uiResult('Skill removed', { removed, snapshot, quotaSummary });
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('AI Dev Crew MCP server fatal error:', err);
  process.exit(1);
});
