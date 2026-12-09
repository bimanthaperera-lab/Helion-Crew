import { z } from 'zod';

export const LIFECYCLE_PHASES = [
  { number: 1, key: 'idea_analysis', title: 'Idea Analysis' },
  { number: 2, key: 'requirements_engineering', title: 'Requirements Engineering' },
  { number: 3, key: 'system_architecture', title: 'System Architecture' },
  { number: 4, key: 'ui_ux_design', title: 'UI/UX Design' },
  { number: 5, key: 'development_planning', title: 'Development Planning' },
  { number: 6, key: 'implementation', title: 'Implementation' },
  { number: 7, key: 'testing_review', title: 'Testing & Review' },
  { number: 8, key: 'deployment', title: 'Deployment' },
  { number: 9, key: 'documentation', title: 'Documentation' },
] as const;

export type PhaseNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export const PhaseNumberSchema = z.number().int().min(1).max(9);

export const WorkflowProfileSchema = z.enum(['micro', 'small', 'standard', 'enterprise']);
export type WorkflowProfile = z.infer<typeof WorkflowProfileSchema>;

export const WorkflowProfilePreferenceSchema = z.enum([
  'auto',
  'micro',
  'small',
  'standard',
  'enterprise',
]);
export type WorkflowProfilePreference = z.infer<typeof WorkflowProfilePreferenceSchema>;

export interface WorkflowProfileInfo {
  key: WorkflowProfile;
  label: string;
  shortBadge: string;
  stageCountLabel: string;
  activePhases: PhaseNumber[];
  skippedPhases: PhaseNumber[];
  defaultReviewerPhases: PhaseNumber[];
  maxRecommendedAgents: number;
  docStrategy: string;
  estimatedSavingsLabel: string;
  description: string;
}

export const WORKFLOW_PROFILES: Record<WorkflowProfile, WorkflowProfileInfo> = {
  micro: {
    key: 'micro',
    label: 'Express',
    shortBadge: 'Express · 2 Phases',
    stageCountLabel: '2 Stages',
    activePhases: [6, 7],
    skippedPhases: [1, 2, 3, 4, 5, 8, 9],
    defaultReviewerPhases: [7],
    maxRecommendedAgents: 3,
    docStrategy: 'No upfront docs/01–09 ceremony; inline brief in task prompt only.',
    estimatedSavingsLabel: '~75–85% fewer tokens',
    description:
      'Quick bug fixes, small scripts, or single-component edits. Jumps directly to Build (P6) and Verify/Review (P7).',
  },
  small: {
    key: 'small',
    label: 'Lean',
    shortBadge: 'Lean · 3 Phases',
    stageCountLabel: '3 Stages',
    activePhases: [2, 6, 7],
    skippedPhases: [1, 3, 4, 5, 8, 9],
    defaultReviewerPhases: [7],
    maxRecommendedAgents: 4,
    docStrategy: 'Single concise docs/spec.md (<=80 lines with locked paths/exports) + README.md.',
    estimatedSavingsLabel: '~55–70% fewer tokens',
    description:
      'Landing pages, CLI tools, mini APIs, and small SPAs. Compact 1-page spec (P2), Test-First Build (P6), and QA/Security Gate (P7).',
  },
  standard: {
    key: 'standard',
    label: 'Standard',
    shortBadge: 'Standard · 6 Stages',
    stageCountLabel: '6 Stages',
    activePhases: [1, 2, 3, 4, 6, 7, 8, 9],
    skippedPhases: [5],
    defaultReviewerPhases: [6, 7],
    maxRecommendedAgents: 7,
    docStrategy: 'Focused specs (P1+2 merged, P3 arch+DAG contract lock, optional P4 UI, P8+9 merged).',
    estimatedSavingsLabel: '~30–40% fewer tokens',
    description:
      'Full-stack web apps, SaaS MVPs, mobile apps, and auth+DB backends with balanced speed and architectural rigor.',
  },
  enterprise: {
    key: 'enterprise',
    label: 'Enterprise',
    shortBadge: 'Full · 9 Phases',
    stageCountLabel: '9 Stages',
    activePhases: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    skippedPhases: [],
    defaultReviewerPhases: [3, 4, 5, 6, 7, 8],
    maxRecommendedAgents: 10,
    docStrategy: 'Full docs/01–09 engineering suite, ADRs, threat model, and deployment runbooks.',
    estimatedSavingsLabel: 'Full Governance',
    description:
      'Multi-service platforms, regulated domains, and high-risk production builds with full 9-phase separation and P3–P8 adversarial gates.',
  },
};

export const AgentRuntimeStatusSchema = z.enum([
  'inactive',
  'idle',
  'working',
  'waiting_approval',
  'blocked',
  'error',
]);
export type AgentRuntimeStatus = z.infer<typeof AgentRuntimeStatusSchema>;

export const TokenMetricSourceSchema = z.enum(['transcript', 'estimated']);
export type TokenMetricSource = z.infer<typeof TokenMetricSourceSchema>;

export const AgentStateSchema = z.object({
  id: z.string(),
  active: z.boolean(),
  status: AgentRuntimeStatusSchema,
  currentTaskId: z.string().nullable(),
  currentTaskTitle: z.string().nullable(),
  progressPercent: z.number().min(0).max(100),
  completedTasks: z.number().int().min(0),
  failedTasks: z.number().int().min(0),
  lastConversationId: z.string().nullable(),
  estimatedContextPercent: z.number().min(0).max(100).nullable(),
  estimatedTokensUsed: z.number().int().min(0).optional(),
  contextWindowTokens: z.number().int().min(1000).optional(),
  activeModelTierKey: z.enum(['hydrogen_lite', 'hydrogen', 'neon_carbon', 'user_selected']).optional(),
  tokenMetricSource: TokenMetricSourceSchema.optional(),
  transcriptBytes: z.number().int().min(0).optional(),
  compactedAt: z.string().nullable().optional(),
  lastActiveAt: z.string().nullable(),
  lastNoteSummary: z.string().nullable(),
});
export type AgentState = z.infer<typeof AgentStateSchema>;

export const TaskStatusSchema = z.enum([
  'pending',
  'in_progress',
  'in_review',
  'completed',
  'failed',
  'blocked',
  'cancelled',
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskPrioritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const TaskComplexitySchema = z.enum(['trivial', 'standard', 'complex', 'critical']);
export type TaskComplexity = z.infer<typeof TaskComplexitySchema>;

export const ReviewVerdictSchema = z.enum(['PASS', 'REJECT']);
export type ReviewVerdict = z.infer<typeof ReviewVerdictSchema>;

export const CircuitBreakerActionSchema = z.enum([
  'none',
  'retry_same_model',
  'escalate_model_tier',
  'hard_pause_human_escalation',
]);
export type CircuitBreakerAction = z.infer<typeof CircuitBreakerActionSchema>;

export const PhaseReviewRecordSchema = z.object({
  phase: PhaseNumberSchema,
  verdict: ReviewVerdictSchema,
  reviewerAgent: z.string().default('crew-security'),
  ownerAgent: z.string().nullable().default(null),
  attempts: z.number().int().min(1).default(1),
  rejectionCount: z.number().int().min(0).optional(),
  findingsCount: z.number().int().min(0).default(0),
  edgeCasesTested: z.array(z.string()).default([]),
  summary: z.string(),
  circuitBreakerAction: CircuitBreakerActionSchema.optional(),
  escalatedModelTier: z.enum(['inherit', 'flash_lite', 'flash', 'pro']).optional(),
  runtimeCheckVerified: z.boolean().optional(),
  runtimeCheckNotes: z.string().nullable().optional(),
  updatedAt: z.string(),
});
export type PhaseReviewRecord = z.infer<typeof PhaseReviewRecordSchema>;

/**
 * Abstract runtime model tier keys accepted by Antigravity's `invoke_subagent`,
 * `run_workflow` (`agent(model=...)`), and custom `agents/*.md` frontmatter.
 */
export const RuntimeModelTierSchema = z.enum(['inherit', 'flash_lite', 'flash', 'pro']);
export type RuntimeModelTier = z.infer<typeof RuntimeModelTierSchema>;

/**
 * Active November/December 2026 Antigravity model catalog keys mapped to their
 * underlying subagent runtime wire tiers.
 */
export const AntigravityModelKeySchema = z.enum([
  'hydrogen_lite',
  'hydrogen',
  'neon_carbon',
  'user_selected',
]);
export type AntigravityModelKey = z.infer<typeof AntigravityModelKeySchema>;

export interface AntigravityModelTierInfo {
  key: AntigravityModelKey;
  runtimeModelTier: RuntimeModelTier;
  displayLabel: string;
  shortBadge: string;
  family: 'gemini-4' | 'inherit';
  defaultContextWindowTokens: number;
  description: string;
}

export const ANTIGRAVITY_MODEL_TIERS: Record<AntigravityModelKey, AntigravityModelTierInfo> = {
  hydrogen_lite: {
    key: 'hydrogen_lite',
    runtimeModelTier: 'flash_lite',
    displayLabel: 'Gemini 4 Hydrogen (Lite)',
    shortBadge: 'Hydrogen Lite',
    family: 'gemini-4',
    defaultContextWindowTokens: 1_000_000,
    description:
      'Hyper-fast low-cost Gemini 4 Hydrogen worker for trivial checks, config templates, and doc formatting.',
  },
  hydrogen: {
    key: 'hydrogen',
    runtimeModelTier: 'flash',
    displayLabel: 'Gemini 4 Hydrogen',
    shortBadge: 'Hydrogen',
    family: 'gemini-4',
    defaultContextWindowTokens: 1_000_000,
    description:
      'Fast everyday Gemini 4 Hydrogen worker for standard UI/CRUD scaffolding, CSS tokens, unit tests, and DevOps.',
  },
  neon_carbon: {
    key: 'neon_carbon',
    runtimeModelTier: 'pro',
    displayLabel: 'Gemini 4 Neon / Carbon',
    shortBadge: 'Neon / Carbon',
    family: 'gemini-4',
    defaultContextWindowTokens: 1_000_000,
    description:
      'High-reasoning Gemini 4 Neon / Carbon tier for complex architecture and multi-module engineering.',
  },
  user_selected: {
    key: 'user_selected',
    runtimeModelTier: 'inherit',
    displayLabel: 'User Selected (Neon / Carbon / Claude 5.5)',
    shortBadge: 'User Selected',
    family: 'inherit',
    defaultContextWindowTokens: 200_000,
    description:
      'Uses the exact model and thinking level selected in Antigravity (Gemini 4 Neon, Carbon, Hydrogen, or Claude Sonnet/Opus 5.5).',
  },
};

export const TaskSchema = z.object({
  id: z.string(),
  fingerprint: z.string(),
  phase: PhaseNumberSchema,
  title: z.string().min(1),
  description: z.string(),
  assignedAgent: z.string(),
  status: TaskStatusSchema,
  priority: TaskPrioritySchema,
  complexity: TaskComplexitySchema.optional(),
  modelTierKey: AntigravityModelKeySchema.optional(),
  recommendedModel: RuntimeModelTierSchema.optional(),
  dependsOn: z.array(z.string()),
  acceptanceCriteria: z.array(z.string()),
  deliverables: z.array(z.string()),
  ownedFiles: z.array(z.string()).optional(),
  progressPercent: z.number().min(0).max(100),
  retryCount: z.number().int().min(0),
  maxRetries: z.number().int().min(1).default(2),
  lastError: z.string().nullable(),
  resultSummary: z.string().nullable(),
  reviewVerdict: ReviewVerdictSchema.optional(),
  reviewAttempts: z.number().int().min(0).optional(),
  reassignedFrom: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CrewTask = z.infer<typeof TaskSchema>;

export const ApprovalGateTypeSchema = z.enum([
  'final_requirements',
  'tech_stack',
  'architecture',
  'database_structure',
  'major_design_change',
  'plan_signoff',
  'destructive_file_op',
  'risky_dependency_install',
  'skill_script_execution',
  'production_deployment',
  'review_escalation',
  'custom',
]);
export type ApprovalGateType = z.infer<typeof ApprovalGateTypeSchema>;

export const ProjectModeSchema = z.enum(['greenfield', 'brownfield']);
export type ProjectMode = z.infer<typeof ProjectModeSchema>;

export const RepoReconSummarySchema = z.object({
  projectMode: ProjectModeSchema,
  detectedManifests: z.array(z.string()),
  detectedStacks: z.array(z.string()),
  sourceDirs: z.array(z.string()),
  testSignals: z.array(z.string()),
  existingFilesCount: z.number().int().min(0),
  reconDocPath: z.string().nullable(),
  reconCompleted: z.boolean(),
  conventionsNotes: z.string().nullable(),
  blastRadiusNotes: z.string().nullable(),
  scannedAt: z.string(),
});
export type RepoReconSummary = z.infer<typeof RepoReconSummarySchema>;

export const TestSpecAuditVerdictSchema = z.enum(['PASS', 'REJECT']);
export type TestSpecAuditVerdict = z.infer<typeof TestSpecAuditVerdictSchema>;

export const TestSpecAuditRecordSchema = z.object({
  id: z.string(),
  phase: PhaseNumberSchema,
  taskId: z.string().nullable(),
  testFiles: z.array(z.string()),
  auditedBy: z.enum(['crew-architect', 'crew-security']),
  verdict: TestSpecAuditVerdictSchema,
  acceptanceCriteriaCovered: z.boolean(),
  mockAbuseDetected: z.boolean(),
  brittleInternalAssertions: z.boolean(),
  findings: z.array(z.string()),
  summary: z.string(),
  updatedAt: z.string(),
});
export type TestSpecAuditRecord = z.infer<typeof TestSpecAuditRecordSchema>;

export const StructuredHandoffSchema = z.object({
  invariants: z.array(z.string()).default([]),
  lockedPaths: z.array(z.string()).default([]),
  edgeCases: z.array(z.string()).default([]),
  openRisks: z.array(z.string()).optional(),
  nextAction: z.string().optional(),
});
export type StructuredHandoff = z.infer<typeof StructuredHandoffSchema>;

export const ContractChangeStatusSchema = z.enum([
  'pending',
  'approved',
  'applied',
  'rejected',
]);
export type ContractChangeStatus = z.infer<typeof ContractChangeStatusSchema>;

export const ContractChangeRequestSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  phase: PhaseNumberSchema,
  requestedBy: z.string(),
  contractTarget: z.string().min(1),
  currentContract: z.string().min(1),
  proposedContract: z.string().min(1),
  reason: z.string().min(1),
  status: ContractChangeStatusSchema,
  architectNotes: z.string().nullable(),
  testerNotes: z.string().nullable(),
  redRunVerified: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  resolvedAt: z.string().nullable(),
});
export type ContractChangeRequest = z.infer<typeof ContractChangeRequestSchema>;

export interface FileLockDeferral {
  taskId: string;
  title: string;
  assignedAgent: string;
  conflictingTaskId: string;
  conflictingAgent: string;
  conflictingFiles: string[];
}

export const ApprovalStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const ApprovalRequestSchema = z.object({
  id: z.string(),
  gateType: ApprovalGateTypeSchema,
  phase: PhaseNumberSchema,
  requestedBy: z.string(),
  action: z.string().min(1),
  rationale: z.string().min(1),
  expectedImpact: z.string().min(1),
  affectedTargets: z.array(z.string()),
  status: ApprovalStatusSchema,
  userComment: z.string().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});
export type ApprovalRequest = z.infer<typeof ApprovalRequestSchema>;

export const AgentMessageSchema = z.object({
  id: z.string(),
  fromAgent: z.string(),
  toAgent: z.string(),
  taskId: z.string().nullable(),
  subject: z.string(),
  body: z.string(),
  kind: z.enum(['delegation', 'handoff', 'question', 'blocker', 'review', 'resolution']),
  read: z.boolean(),
  readBy: z.array(z.string()).optional(),
  createdAt: z.string(),
});
export type AgentMessage = z.infer<typeof AgentMessageSchema>;

export const AuditEventSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  category: z.enum([
    'lifecycle',
    'task',
    'approval',
    'message',
    'hook_safety',
    'context',
    'quota',
    'checkpoint',
    'error',
  ]),
  agentId: z.string().nullable(),
  summary: z.string(),
  details: z.record(z.unknown()).optional(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const ContextRolloverModeSchema = z.enum([
  'pause_and_prompt',
  'auto_new_conversation',
]);
export type ContextRolloverMode = z.infer<typeof ContextRolloverModeSchema>;

export const ContextHealthSchema = z.object({
  conversationId: z.string().nullable(),
  transcriptBytes: z.number().int().min(0),
  stepCount: z.number().int().min(0),
  estimatedPercent: z.number().min(0).max(100),
  level: z.enum(['healthy', 'warning', 'critical']),
  rolloverMode: ContextRolloverModeSchema,
  metricSource: z.literal('estimated_transcript_steps'),
  lastNotifiedLevel: z.enum(['healthy', 'warning', 'critical']).optional(),
  lastNotifiedStepCount: z.number().int().min(0).optional(),
  lastNotifiedQuotaStatus: z
    .enum(['ok', 'warning', 'safe_stop_required', 'cooldown_paused'])
    .optional(),
  updatedAt: z.string(),
});
export type ContextHealth = z.infer<typeof ContextHealthSchema>;

export const QuotaWindowStateSchema = z.object({
  windowStartIso: z.string(),
  windowDurationMinutes: z.number().int().min(60).max(1440).default(300),
  softWarningMinutes: z.number().int().min(30).max(1400).default(255),
  hardStopMinutes: z.number().int().min(30).max(1430).default(280),
  invocationCount: z.number().int().min(0),
  toolCallCount: z.number().int().min(0),
  rateLimitSignals: z.number().int().min(0),
  lastRateLimitError: z.string().nullable(),
  status: z.enum(['ok', 'warning', 'safe_stop_required', 'cooldown_paused']),
  safeStopCheckpointId: z.string().nullable(),
  updatedAt: z.string(),
});
export type QuotaWindowState = z.infer<typeof QuotaWindowStateSchema>;

export const CheckpointSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  reason: z.enum([
    'phase_boundary',
    'context_threshold',
    'quota_5h_safe_stop',
    'manual',
    'approval_pause',
  ]),
  phase: PhaseNumberSchema,
  gitCommitSha: z.string().nullable(),
  completedSummary: z.string(),
  pendingTaskIds: z.array(z.string()),
  pendingApprovalIds: z.array(z.string()),
  keyDecisions: z.array(z.string()),
  resumeInstructions: z.string(),
  safeResumeAfterIso: z.string().nullable(),
  createdAt: z.string(),
});
export type Checkpoint = z.infer<typeof CheckpointSchema>;

export const ProjectConfigSchema = z.object({
  projectId: z.string(),
  name: z.string(),
  idea: z.string(),
  projectType: z.string(),
  projectMode: ProjectModeSchema.optional(),
  repoRecon: RepoReconSummarySchema.optional(),
  workflowProfile: WorkflowProfileSchema.optional(),
  workspacePath: z.string(),
  currentPhase: PhaseNumberSchema,
  phaseStatus: z.record(z.string(), z.enum(['pending', 'in_progress', 'completed', 'skipped'])),
  phaseReviews: z.record(z.string(), PhaseReviewRecordSchema).optional(),
  status: z.enum(['active', 'waiting_approval', 'paused_context', 'paused_quota_5h', 'completed']),
  rolloverMode: ContextRolloverModeSchema.default('pause_and_prompt'),
  agents: z.record(z.string(), AgentStateSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

export const GlobalProjectEntrySchema = z.object({
  projectId: z.string(),
  name: z.string(),
  workspacePath: z.string(),
  workflowProfile: WorkflowProfileSchema.optional(),
  currentPhase: PhaseNumberSchema,
  status: ProjectConfigSchema.shape.status,
  updatedAt: z.string(),
});
export type GlobalProjectEntry = z.infer<typeof GlobalProjectEntrySchema>;

import type { AgentDefinition } from './agents.js';
import type { SkillManagerReport } from './skills.js';

export const PermissionProfileSchema = z.enum(['autonomous', 'essential', 'strict']);
export type PermissionProfile = z.infer<typeof PermissionProfileSchema>;

export const PermissionPreferencesSchema = z.object({
  profile: PermissionProfileSchema,
  confirmFileOverwrites: z.boolean(),
  confirmPhaseCheckpoints: z.boolean(),
  confirmPlanSignoff: z.boolean().optional(),
  confirmRiskyDependencies: z.boolean(),
  confirmImportedSkillScripts: z.boolean(),
  confirmDestructiveGit: z.boolean(),
  confirmSensitiveFiles: z.boolean(),
  confirmProductionDeploy: z.boolean(),
  updatedAt: z.string(),
});
export type PermissionPreferences = z.infer<typeof PermissionPreferencesSchema>;

export function createPermissionPreset(profile: PermissionProfile): PermissionPreferences {
  const now = new Date().toISOString();
  if (profile === 'autonomous') {
    return {
      profile: 'autonomous',
      confirmFileOverwrites: false,
      confirmPhaseCheckpoints: false,
      confirmPlanSignoff: false,
      confirmRiskyDependencies: false,
      confirmImportedSkillScripts: false,
      confirmDestructiveGit: true,
      confirmSensitiveFiles: true,
      confirmProductionDeploy: true,
      updatedAt: now,
    };
  }
  if (profile === 'strict') {
    return {
      profile: 'strict',
      confirmFileOverwrites: true,
      confirmPhaseCheckpoints: true,
      confirmPlanSignoff: true,
      confirmRiskyDependencies: true,
      confirmImportedSkillScripts: true,
      confirmDestructiveGit: true,
      confirmSensitiveFiles: true,
      confirmProductionDeploy: true,
      updatedAt: now,
    };
  }
  // Recommended default: 'essential' — zero nagging on normal edits/phases; asks only for critical ops
  return {
    profile: 'essential',
    confirmFileOverwrites: false,
    confirmPhaseCheckpoints: false,
    confirmPlanSignoff: true,
    confirmRiskyDependencies: true,
    confirmImportedSkillScripts: true,
    confirmDestructiveGit: true,
    confirmSensitiveFiles: true,
    confirmProductionDeploy: true,
    updatedAt: now,
  };
}

export interface ProjectAgentUsageItem {
  agentId: string;
  agentName: string;
  agentRole: string;
  team: string;
  active: boolean;
  usedInProject: boolean;
  status: AgentRuntimeStatus;
  assignedTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  failedTasks: number;
  workloadSharePercent: number;
  phasesUsed: number[];
  messagesCount: number;
  auditEventsCount: number;
  assignedSkillsCount: number;
  currentTaskTitle: string | null;
  latestTaskTitle: string | null;
  estimatedContextPercent: number | null;
  estimatedTokensUsed: number;
  contextWindowTokens: number;
  activeModelTierKey: AntigravityModelKey;
  tokenMetricSource: TokenMetricSource;
  transcriptBytes: number;
  lastActiveAt: string | null;
}

export interface ProjectUsageSummary {
  projectId: string;
  projectName: string;
  projectType: string;
  workspacePath: string;
  workspaceAvailable: boolean;
  currentPhase: number;
  status: ProjectConfig['status'];
  overallProgressPercent: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  activeAgentsCount: number;
  usedAgentsCount: number;
  workingAgentsCount: number;
  totalCatalogAgents: number;
  totalEstimatedTokensUsed: number;
  updatedAt: string;
  agentUsage: ProjectAgentUsageItem[];
}

export const TokenEfficiencyModeSchema = z.enum(['economy', 'balanced', 'max_quality']);
export type TokenEfficiencyMode = z.infer<typeof TokenEfficiencyModeSchema>;

export const ModelRoutingPolicySchema = z.enum(['task_adaptive', 'user_selected']);
export type ModelRoutingPolicy = z.infer<typeof ModelRoutingPolicySchema>;

export const TokenOptimizationConfigSchema = z.object({
  mode: TokenEfficiencyModeSchema,
  modelRouting: ModelRoutingPolicySchema,
  defaultWorkflowProfile: WorkflowProfilePreferenceSchema.default('auto'),
  compactSkillBodies: z.boolean(),
  autoPruneProjectSkills: z.boolean(),
  compactMcpResponses: z.boolean(),
  mergeLightweightPhases: z.boolean(),
  maxSubagentSummaryWords: z.number().int().min(80).max(600),
  updatedAt: z.string(),
});
export type TokenOptimizationConfig = z.infer<typeof TokenOptimizationConfigSchema>;

export function createTokenOptimizationPreset(
  mode: TokenEfficiencyMode = 'balanced',
): TokenOptimizationConfig {
  const now = new Date().toISOString();
  if (mode === 'economy') {
    return {
      mode: 'economy',
      modelRouting: 'task_adaptive',
      defaultWorkflowProfile: 'auto',
      compactSkillBodies: true,
      autoPruneProjectSkills: true,
      compactMcpResponses: true,
      mergeLightweightPhases: true,
      maxSubagentSummaryWords: 140,
      updatedAt: now,
    };
  }
  if (mode === 'max_quality') {
    return {
      mode: 'max_quality',
      modelRouting: 'user_selected',
      defaultWorkflowProfile: 'enterprise',
      compactSkillBodies: false,
      autoPruneProjectSkills: false,
      compactMcpResponses: false,
      mergeLightweightPhases: false,
      maxSubagentSummaryWords: 300,
      updatedAt: now,
    };
  }
  // Confirmed default: 'balanced'
  return {
    mode: 'balanced',
    modelRouting: 'task_adaptive',
    defaultWorkflowProfile: 'auto',
    compactSkillBodies: true,
    autoPruneProjectSkills: true,
    compactMcpResponses: true,
    mergeLightweightPhases: true,
    maxSubagentSummaryWords: 180,
    updatedAt: now,
  };
}

export interface TokenSavingsSummary {
  mode: TokenEfficiencyMode;
  modelRouting: ModelRoutingPolicy;
  baselineTurnOverheadTokens: number;
  activeTurnOverheadTokens: number;
  turnOverheadSavedPercent: number;
  totalSkillsCount: number;
  activeSkillsCount: number;
  autoPrunedSkillsCount: number;
  slimmedSkillsCount: number;
  originalSkillsBytes: number;
  activeSkillsBytes: number;
  skillsBytesSavedPercent: number;
  hydrogenTasksCount: number;
  frontierTasksCount: number;
  metricSource: 'estimated_bytes_4b_per_token';
}

export const DashboardThemeSchema = z.enum([
  'helion-midnight',
  'helion-light',
  'graphite-slate',
  'host',
]);
export type DashboardTheme = z.infer<typeof DashboardThemeSchema>;

export interface NewProjectLaunchResult {
  project: ProjectConfig;
  workspacePath: string;
  kickoffPrompt: string;
  launchedVia: 'language_server' | 'host_message' | 'manual';
  conversationId: string | null;
  launchNote: string;
}

export interface DashboardSnapshot {
  project: ProjectConfig | null;
  projectsIndex: GlobalProjectEntry[];
  projectUsage?: ProjectUsageSummary[];
  tasks: CrewTask[];
  approvals: ApprovalRequest[];
  contractChanges?: ContractChangeRequest[];
  testAudits?: TestSpecAuditRecord[];
  messages: AgentMessage[];
  auditLog: AuditEvent[];
  checkpoints: Checkpoint[];
  contextHealth: ContextHealth;
  quotaState: QuotaWindowState;
  decisionsMarkdown: string;
  agentNotes: Record<string, string>;
  skillsReport?: SkillManagerReport;
  permissionPreferences?: PermissionPreferences;
  tokenOptimization?: TokenOptimizationConfig;
  tokenSavings?: TokenSavingsSummary;
  dashboardTheme?: DashboardTheme;
  agentCatalog?: AgentDefinition[];
  defaultProjectsRoot?: string;
}
