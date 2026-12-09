import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ANTIGRAVITY_MODEL_TIERS,
  WORKFLOW_PROFILES,
  resolveAgentId,
  type AgentMessage,
  type AgentState,
  type AntigravityModelKey,
  type AuditEvent,
  type ContextHealth,
  type CrewTask,
  type ImportedSkillRecord,
  type PhaseNumber,
  type RuntimeModelTier,
  type TaskComplexity,
  type TaskPriority,
  type TokenMetricSource,
  type TokenOptimizationConfig,
  type TokenSavingsSummary,
  type WorkflowProfile,
  type WorkflowProfilePreference,
} from '@ai-dev-crew/shared';

// Measured v2.1.0 baseline per-turn overhead:
// 2,875B rules/AGENTS.md + 2,175B <subagents> + 6,900B <skills> = 11,950B (~2,988 est. tokens/turn)
export const V21_BASELINE_TURN_BYTES = 11_950;
export const V21_BASELINE_TURN_TOKENS = Math.round(V21_BASELINE_TURN_BYTES / 4);

const CRITICAL_TASK_PATTERN =
  /\b(auth|authentication|oauth|jwt|rbac|permission|access[- ]control|encryption|crypto|secret|vulnerability|owasp|stride|threat[- ]model|sql[- ]injection|xss|csrf|payment|stripe|billing|production[- ]deploy|zero[- ]downtime|migration|rollback)\b/i;

const COMPLEX_TASK_PATTERN =
  /\b(architecture|system[- ]design|schema|er[- ]diagram|state[- ]machine|websocket|realtime|concurrency|race[- ]condition|deadlock|root[- ]cause|debug|diagnos|refactor|webhook|performance|n\+1|memory[- ]leak|dag|orchestrat|multi[- ]tenant|offline[- ]sync)\b/i;

const TRIVIAL_TASK_PATTERN =
  /\b(readme|changelog|env\.example|gitignore|license|typo|badge|smoke[- ]check|format|lint|status[- ]summary|seed[- ]data|mock[- ]data|fixture|copywriting|placeholder|boilerplate[- ]types)\b/i;

const ENTERPRISE_PROJECT_PATTERN =
  /\b(enterprise|microservices|distributed|multi[- ]tenant|kubernetes|k8s|hipaa|soc2|pci[- ]dss|compliance|high[- ]availability|multi[- ]region|monorepo|erp|banking|healthcare)\b/i;

const MICRO_PROJECT_PATTERN =
  /\b(bug[- ]?fix|hotfix|quick[- ]?fix|patch|typo|snippet|one[- ]?off|small[- ]?script|single[- ]?component|config[- ]?tweak|minor[- ]?edit|refactor[- ]?function|fix[- ]?bug|utility[- ]?script)\b/i;

const SMALL_PROJECT_PATTERN =
  /\b(landing[- ]?page|portfolio|static[- ]?site|brochure|calculator|todo|to-do|counter|timer|pomodoro|weather[- ]?widget|widget|mini[- ]?app|mini[- ]?api|prototype|poc|proof[- ]of[- ]concept|chrome[- ]?extension|browser[- ]?extension|markdown[- ]?preview|simple[- ]?cli|cli[- ]?tool|cli[- ]?utility|small[- ]?app|personal[- ]?blog|resume[- ]?site)\b/i;

const STANDARD_HEAVY_SIGNAL_PATTERN =
  /\b(full[- ]?stack|saas|auth|authentication|oauth|jwt|rbac|database|postgres|postgresql|mysql|mongodb|prisma|drizzle|supabase|stripe|payment|billing|subscription|checkout|ecommerce|e-commerce|marketplace|dashboard|admin[- ]?panel|realtime|websocket|mobile[- ]?app|react[- ]?native|flutter|expo|graphql|rest[- ]?api|backend[- ]?api|api[- ]?service)\b/i;

export interface WorkflowClassificationResult {
  workflowProfile: WorkflowProfile;
  source: 'explicit' | 'global_default' | 'auto_detected';
  reason: string;
}

export function classifyProjectWorkflowProfile(params: {
  name: string;
  idea: string;
  projectType: string;
  explicitProfile?: WorkflowProfilePreference;
  defaultPreference?: WorkflowProfilePreference;
  tokenMode?: TokenOptimizationConfig['mode'];
}): WorkflowClassificationResult {
  if (params.explicitProfile && params.explicitProfile !== 'auto') {
    const info = WORKFLOW_PROFILES[params.explicitProfile];
    return {
      workflowProfile: params.explicitProfile,
      source: 'explicit',
      reason: `Explicitly selected ${info.label} (${info.shortBadge}).`,
    };
  }

  if (params.defaultPreference && params.defaultPreference !== 'auto') {
    const info = WORKFLOW_PROFILES[params.defaultPreference];
    return {
      workflowProfile: params.defaultPreference,
      source: 'global_default',
      reason: `Applied Settings default workflow profile: ${info.label} (${info.shortBadge}).`,
    };
  }

  if (params.tokenMode === 'max_quality') {
    return {
      workflowProfile: 'enterprise',
      source: 'global_default',
      reason: 'Max Quality mode defaults to Full 9-Phase Enterprise workflow.',
    };
  }

  const combined = `${params.name} ${params.idea} ${params.projectType}`;
  const normalizedType = params.projectType.trim().toLowerCase();

  if (ENTERPRISE_PROJECT_PATTERN.test(combined)) {
    return {
      workflowProfile: 'enterprise',
      source: 'auto_detected',
      reason: 'Detected enterprise/distributed/regulated scope signals -> Full 9-Phase workflow.',
    };
  }

  const hasHeavySignals = STANDARD_HEAVY_SIGNAL_PATTERN.test(combined);

  if (
    (!hasHeavySignals && MICRO_PROJECT_PATTERN.test(combined)) ||
    /^(script|hotfix|bugfix|utility|patch)$/.test(normalizedType)
  ) {
    return {
      workflowProfile: 'micro',
      source: 'auto_detected',
      reason: 'Detected quick fix/script/single-component scope -> Express 2-stage workflow (P6 -> P7).',
    };
  }

  if (
    (!hasHeavySignals && SMALL_PROJECT_PATTERN.test(combined)) ||
    /^(static-site|landing-page|widget|chrome-extension|prototype|portfolio)$/.test(normalizedType) ||
    (!hasHeavySignals &&
      /^(cli-tool|cli|library)$/.test(normalizedType) &&
      params.idea.trim().length <= 160)
  ) {
    return {
      workflowProfile: 'small',
      source: 'auto_detected',
      reason: 'Detected compact single-module/landing/CLI scope -> Lean 3-stage workflow (P2 -> P6 -> P7).',
    };
  }

  return {
    workflowProfile: 'standard',
    source: 'auto_detected',
    reason: 'Detected multi-module/full-stack/API scope -> Standard 6-stage workflow (P5 folded into P3, P1+2 & P8+9 merged).',
  };
}

export interface TaskModelRecommendation {
  complexity: TaskComplexity;
  modelTierKey: AntigravityModelKey;
  recommendedModel: RuntimeModelTier;
  displayLabel: string;
  shortBadge: string;
  reason: string;
}

export function classifyTaskComplexity(params: {
  phase: number;
  priority?: TaskPriority;
  assignedAgent: string;
  title: string;
  description: string;
  deliverables?: string[];
  explicitComplexity?: TaskComplexity;
}): TaskComplexity {
  if (params.explicitComplexity) {
    return params.explicitComplexity;
  }

  const agent = resolveAgentId(params.assignedAgent);
  const text = `${params.title} ${params.description} ${(params.deliverables ?? []).join(' ')}`;
  const deliverableCount = params.deliverables?.length ?? 0;

  // 1. Critical security, auth, migration, and architecture gates
  if (params.priority === 'critical' || CRITICAL_TASK_PATTERN.test(text)) {
    return 'critical';
  }
  if (agent === 'crew-security') {
    return 'critical';
  }
  if (agent === 'crew-architect' && params.phase === 3) {
    return 'critical';
  }

  // 2. Complex multi-module engineering, schema design, DAG planning, and debugging
  if (COMPLEX_TASK_PATTERN.test(text)) {
    return 'complex';
  }
  if (agent === 'crew-architect' && params.phase === 5) {
    return 'complex';
  }
  if (
    params.priority === 'high' &&
    (params.phase === 3 || params.phase === 5 || params.phase === 6 || params.phase === 7) &&
    deliverableCount >= 3
  ) {
    return 'complex';
  }
  if (deliverableCount >= 5) {
    return 'complex';
  }

  // 3. Trivial formatting, docs, config templates, and lightweight checks
  if (TRIVIAL_TASK_PATTERN.test(text)) {
    return 'trivial';
  }
  if (params.phase === 9 && params.priority !== 'high') {
    return 'trivial';
  }
  if (params.priority === 'low' && deliverableCount <= 1) {
    return 'trivial';
  }

  // 4. Default: standard execution task (UI components, CRUD routes, CSS tokens, unit tests, DevOps templates)
  return 'standard';
}

export function recommendModelForTask(params: {
  complexity: TaskComplexity;
  assignedAgent: string;
  phase: number;
  config: TokenOptimizationConfig;
}): TaskModelRecommendation {
  const agent = resolveAgentId(params.assignedAgent);

  // Strict User Preference Gate: when user selects 'user_selected' or 'max_quality',
  // 100% of tasks use 'inherit' (the exact model picked by the user in Antigravity).
  if (params.config.modelRouting === 'user_selected' || params.config.mode === 'max_quality') {
    const tier = ANTIGRAVITY_MODEL_TIERS.user_selected;
    return {
      complexity: params.complexity,
      modelTierKey: tier.key,
      recommendedModel: tier.runtimeModelTier,
      displayLabel: tier.displayLabel,
      shortBadge: tier.shortBadge,
      reason: 'Locked to User Selected model in Antigravity (inherit).',
    };
  }

  // Task-Adaptive Routing (November 2026 Antigravity Gemini 4 + Claude 5.5 ecosystem)
  if (params.complexity === 'critical') {
    const tier = ANTIGRAVITY_MODEL_TIERS.user_selected;
    return {
      complexity: params.complexity,
      modelTierKey: tier.key,
      recommendedModel: tier.runtimeModelTier,
      displayLabel: tier.displayLabel,
      shortBadge: tier.shortBadge,
      reason:
        'Critical architecture/security/auth/migration task pinned to User Selected frontier model (Neon / Carbon / Claude 5.5).',
    };
  }

  if (params.complexity === 'complex') {
    if (
      params.config.mode === 'economy' &&
      agent !== 'crew-architect' &&
      agent !== 'crew-security'
    ) {
      const tier = ANTIGRAVITY_MODEL_TIERS.hydrogen;
      return {
        complexity: params.complexity,
        modelTierKey: tier.key,
        recommendedModel: tier.runtimeModelTier,
        displayLabel: tier.displayLabel,
        shortBadge: tier.shortBadge,
        reason: 'Economy mode offloads moderate-complex implementation to Gemini 4 Hydrogen.',
      };
    }
    const tier = ANTIGRAVITY_MODEL_TIERS.user_selected;
    return {
      complexity: params.complexity,
      modelTierKey: tier.key,
      recommendedModel: tier.runtimeModelTier,
      displayLabel: tier.displayLabel,
      shortBadge: tier.shortBadge,
      reason: 'Complex engineering task kept on User Selected model in Balanced mode.',
    };
  }

  if (params.complexity === 'trivial') {
    const tier = ANTIGRAVITY_MODEL_TIERS.hydrogen_lite;
    return {
      complexity: params.complexity,
      modelTierKey: tier.key,
      recommendedModel: tier.runtimeModelTier,
      displayLabel: tier.displayLabel,
      shortBadge: tier.shortBadge,
      reason:
        'Trivial doc/config/check task routed to Gemini 4 Hydrogen (Lite) to preserve frontier quota.',
    };
  }

  // 'standard' tasks -> Gemini 4 Hydrogen worker
  const tier = ANTIGRAVITY_MODEL_TIERS.hydrogen;
  return {
    complexity: params.complexity,
    modelTierKey: tier.key,
    recommendedModel: tier.runtimeModelTier,
    displayLabel: tier.displayLabel,
    shortBadge: tier.shortBadge,
    reason:
      'Standard task offloaded to Gemini 4 Hydrogen worker, saving Neon / Carbon / Claude 5.5 quota.',
  };
}

/**
 * Bumps task complexity one tier upward when a task fails review or hits repeated retries.
 */
export function escalateTaskComplexity(current: TaskComplexity): TaskComplexity {
  switch (current) {
    case 'trivial':
      return 'standard';
    case 'standard':
      return 'complex';
    case 'complex':
    case 'critical':
      return 'critical';
  }
}

/**
 * Computes an upgraded complexity + model recommendation for a repeatedly rejected task.
 * In `task_adaptive` mode, guarantees escalation off lightweight Hydrogen tiers (`flash_lite`/`flash`)
 * onto a higher-reasoning tier (`pro`/`inherit`) so lightweight models cannot ping-pong endlessly.
 */
export function recommendEscalatedModelForTask(params: {
  currentComplexity: TaskComplexity;
  currentRecommendedModel?: RuntimeModelTier;
  assignedAgent: string;
  phase: number;
  config: TokenOptimizationConfig;
}): TaskModelRecommendation {
  const nextComplexity = escalateTaskComplexity(params.currentComplexity);
  const baseRec = recommendModelForTask({
    complexity: nextComplexity,
    assignedAgent: params.assignedAgent,
    phase: params.phase,
    config: params.config,
  });

  if (
    params.config.modelRouting === 'task_adaptive' &&
    (params.currentRecommendedModel === 'flash_lite' || params.currentRecommendedModel === 'flash') &&
    (baseRec.recommendedModel === 'flash_lite' || baseRec.recommendedModel === 'flash')
  ) {
    const upgradedTier =
      nextComplexity === 'critical'
        ? ANTIGRAVITY_MODEL_TIERS.user_selected
        : ANTIGRAVITY_MODEL_TIERS.neon_carbon;
    return {
      complexity: nextComplexity,
      modelTierKey: upgradedTier.key,
      recommendedModel: upgradedTier.runtimeModelTier,
      displayLabel: upgradedTier.displayLabel,
      shortBadge: upgradedTier.shortBadge,
      reason: `Circuit-breaker escalation after repeated review rejections: promoted complexity to "${nextComplexity}" and upgraded model tier from "${params.currentRecommendedModel}" to "${upgradedTier.runtimeModelTier}" (${upgradedTier.shortBadge}).`,
    };
  }

  return {
    ...baseRec,
    reason: `Circuit-breaker escalation: complexity bumped "${params.currentComplexity}" -> "${nextComplexity}". ${baseRec.reason}`,
  };
}

export function getFastTrackPhasePlan(params: {
  projectType: string;
  activeAgentsCount: number;
  config: TokenOptimizationConfig;
  workflowProfile?: WorkflowProfile;
}): {
  workflowProfile: WorkflowProfile;
  activePhases: PhaseNumber[];
  skippedPhases: PhaseNumber[];
  mergePhase1And2: boolean;
  mergePhase8And9: boolean;
  reviewerPhases: number[];
  summary: string;
} {
  const fullReviewerPhases = [3, 4, 5, 6, 7, 8];
  const codeOnlyReviewerPhases = [6, 7];
  const isMaxQuality = params.config.mode === 'max_quality';
  const mergeLightweight = params.config.mergeLightweightPhases && !isMaxQuality;

  if (params.workflowProfile === 'micro') {
    const info = WORKFLOW_PROFILES.micro;
    const reviewerPhases = isMaxQuality
      ? fullReviewerPhases.filter((p) => info.activePhases.includes(p as PhaseNumber))
      : [...info.defaultReviewerPhases];
    return {
      workflowProfile: 'micro',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: mergeLightweight,
      mergePhase8And9: mergeLightweight,
      reviewerPhases,
      summary: isMaxQuality
        ? `Express workflow (micro — 2 stages: P6 Build -> P7 Verify/Review); Max Quality widens crew-security review to Phases ${reviewerPhases.join(', ')}.`
        : 'Express workflow (micro — 2 stages: P6 Build -> P7 Verify/Review); skips P1–P5 & P8–P9 (~75–85% token savings).',
    };
  }

  if (params.workflowProfile === 'small') {
    const info = WORKFLOW_PROFILES.small;
    const reviewerPhases = isMaxQuality
      ? fullReviewerPhases.filter((p) => info.activePhases.includes(p as PhaseNumber))
      : [...info.defaultReviewerPhases];
    return {
      workflowProfile: 'small',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: mergeLightweight,
      mergePhase8And9: mergeLightweight,
      reviewerPhases,
      summary: isMaxQuality
        ? `Lean workflow (small — 3 stages: P2 1-Page Spec -> P6 Test-First Build -> P7 QA/Security Gate); Max Quality widens crew-security review to Phases ${reviewerPhases.join(', ')}.`
        : 'Lean workflow (small — 3 stages: P2 1-Page Spec -> P6 Test-First Build -> P7 QA/Security Gate); skips P1, P3–P5 & P8–P9 (~55–70% token savings).',
    };
  }

  if (params.workflowProfile === 'standard') {
    const info = WORKFLOW_PROFILES.standard;
    const reviewerPhases = isMaxQuality
      ? fullReviewerPhases.filter((p) => info.activePhases.includes(p as PhaseNumber))
      : codeOnlyReviewerPhases;
    return {
      workflowProfile: 'standard',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: mergeLightweight,
      mergePhase8And9: mergeLightweight,
      reviewerPhases,
      summary: isMaxQuality
        ? `Standard workflow (6 stages, P5 folded into P3); Max Quality widens crew-security adversarial review across active Phases ${reviewerPhases.join(', ')}.`
        : 'Standard workflow (6 stages: P1+2 merged -> P3 Arch+DAG -> optional P4 UI -> P6 Build -> P7 QA/Security -> P8+9 merged); crew-security gates P6–P7.',
    };
  }

  if (
    params.workflowProfile === 'enterprise' ||
    !params.config.mergeLightweightPhases ||
    isMaxQuality
  ) {
    const info = WORKFLOW_PROFILES.enterprise;
    return {
      workflowProfile: 'enterprise',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: false,
      mergePhase8And9: false,
      reviewerPhases: fullReviewerPhases,
      summary:
        'Full 9-phase separation active (no phase merging); crew-security adversarial review runs across Phases 3–8.',
    };
  }

  if (params.config.mode === 'economy') {
    const info = WORKFLOW_PROFILES.standard;
    return {
      workflowProfile: 'standard',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: true,
      mergePhase8And9: true,
      reviewerPhases: codeOnlyReviewerPhases,
      summary:
        'Economy Fast-Track active: merge Phase 1+2 and Phase 8+9; scope crew-security code review to Phases 6–7 gates to save quota.',
    };
  }

  const isMassiveEnterprise =
    params.config.mode === 'balanced' &&
    params.activeAgentsCount >= 9 &&
    /enterprise|distributed|microservices/i.test(params.projectType);

  if (isMassiveEnterprise) {
    const info = WORKFLOW_PROFILES.enterprise;
    return {
      workflowProfile: 'enterprise',
      activePhases: [...info.activePhases],
      skippedPhases: [...info.skippedPhases],
      mergePhase1And2: false,
      mergePhase8And9: true,
      reviewerPhases: fullReviewerPhases,
      summary:
        'Large scope: keep P1 & P2 separate, merge P8 + P9; crew-security adversarial review runs across Phases 3–8.',
    };
  }

  const isSmallProject = params.activeAgentsCount <= 6;
  const info = WORKFLOW_PROFILES.standard;
  return {
    workflowProfile: 'standard',
    activePhases: [...info.activePhases],
    skippedPhases: [...info.skippedPhases],
    mergePhase1And2: true,
    mergePhase8And9: true,
    reviewerPhases: isSmallProject ? codeOnlyReviewerPhases : fullReviewerPhases,
    summary: isSmallProject
      ? 'Small-project Fast-Track: combine P1+P2 & P8+P9; scope crew-security code review to Phases 6–7 gates.'
      : 'Fast-Track active: combine Phase 1+2 in a single Sherlock pass and Phase 8+9 in a single DevOps/Docs pass; crew-security adversarial review runs across Phases 3–8.',
  };
}

function measurePluginStaticBytes(pluginRoot?: string | null): {
  rulesBytes: number;
  agentsFrontmatterBytes: number;
  builtInSkillsCount: number;
  builtInFrontmatterBytes: number;
  builtInOriginalBytes: number;
  builtInActiveBytes: number;
} {
  if (!pluginRoot || !fs.existsSync(pluginRoot)) {
    return {
      rulesBytes: 900,
      agentsFrontmatterBytes: 1_100,
      builtInSkillsCount: 6,
      builtInFrontmatterBytes: 780,
      builtInOriginalBytes: 29_500,
      builtInActiveBytes: 15_000,
    };
  }

  let rulesBytes = 0;
  const rulesFile = path.join(pluginRoot, 'rules', 'AGENTS.md');
  if (fs.existsSync(rulesFile)) {
    try {
      rulesBytes = fs.statSync(rulesFile).size;
    } catch {
      rulesBytes = 900;
    }
  }

  let agentsFrontmatterBytes = 0;
  const agentsDir = path.join(pluginRoot, 'agents');
  if (fs.existsSync(agentsDir)) {
    try {
      for (const f of fs.readdirSync(agentsDir)) {
        if (!f.endsWith('.md')) continue;
        const raw = fs.readFileSync(path.join(agentsDir, f), 'utf8');
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        agentsFrontmatterBytes += m ? Buffer.byteLength(m[1], 'utf8') : 120;
      }
    } catch {
      agentsFrontmatterBytes = 1_100;
    }
  }

  let builtInSkillsCount = 0;
  let builtInFrontmatterBytes = 0;
  let builtInActiveBytes = 0;
  let builtInOriginalBytes = 0;
  const skillsDir = path.join(pluginRoot, 'skills');
  if (fs.existsSync(skillsDir)) {
    try {
      for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('ext-')) continue;
        const skillMd = path.join(skillsDir, entry.name, 'SKILL.md');
        if (!fs.existsSync(skillMd)) continue;
        builtInSkillsCount += 1;
        const raw = fs.readFileSync(skillMd, 'utf8');
        const activeB = Buffer.byteLength(raw, 'utf8');
        builtInActiveBytes += activeB;
        const fullRef = path.join(skillsDir, entry.name, 'references', 'full-guide.md');
        if (fs.existsSync(fullRef)) {
          builtInOriginalBytes += fs.statSync(fullRef).size;
        } else {
          builtInOriginalBytes += activeB;
        }
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        builtInFrontmatterBytes += m ? Buffer.byteLength(m[1], 'utf8') : 130;
      }
    } catch {
      builtInSkillsCount = 6;
      builtInFrontmatterBytes = 780;
    }
  }

  return {
    rulesBytes,
    agentsFrontmatterBytes,
    builtInSkillsCount,
    builtInFrontmatterBytes,
    builtInOriginalBytes,
    builtInActiveBytes,
  };
}

export function computeTokenSavingsSummary(params: {
  config: TokenOptimizationConfig;
  tasks: CrewTask[];
  skills: ImportedSkillRecord[];
  pluginRoot?: string | null;
}): TokenSavingsSummary {
  const staticStats = measurePluginStaticBytes(params.pluginRoot);

  const enabledExt = params.skills.filter(
    (s) => s.enabled && s.compatibility !== 'incompatible',
  );
  const autoPrunedCount = params.skills.filter(
    (s) => !s.enabled && s.slimming?.autoDisabledByProject,
  ).length;
  const slimmedCount = params.skills.filter((s) => s.slimming?.isSlimmed).length;

  let extFrontmatterBytes = 0;
  let extOriginalBytes = 0;
  let extActiveBytes = 0;

  for (const s of params.skills) {
    const origB = s.slimming?.originalSkillBytes ?? Math.max(3_500, s.description.length * 25);
    const actB = s.slimming?.activeSkillBytes ?? origB;
    extOriginalBytes += origB;
    if (s.enabled && s.compatibility !== 'incompatible') {
      extActiveBytes += actB;
      extFrontmatterBytes += Buffer.byteLength(`name: ext-${s.id}\ndescription: ${s.description}`, 'utf8');
    }
  }

  const activeTurnBytes =
    staticStats.rulesBytes +
    staticStats.agentsFrontmatterBytes +
    staticStats.builtInFrontmatterBytes +
    extFrontmatterBytes;
  const activeTurnOverheadTokens = Math.max(1, Math.round(activeTurnBytes / 4));
  const turnOverheadSavedPercent = Math.max(
    0,
    Math.min(
      95,
      Math.round(
        ((V21_BASELINE_TURN_TOKENS - activeTurnOverheadTokens) / V21_BASELINE_TURN_TOKENS) * 100,
      ),
    ),
  );

  const originalSkillsBytes = staticStats.builtInOriginalBytes + extOriginalBytes;
  const activeSkillsBytes = staticStats.builtInActiveBytes + extActiveBytes;
  const skillsBytesSavedPercent =
    originalSkillsBytes > 0
      ? Math.max(
          0,
          Math.min(
            95,
            Math.round(((originalSkillsBytes - activeSkillsBytes) / originalSkillsBytes) * 100),
          ),
        )
      : 0;

  let hydrogenTasksCount = 0;
  let frontierTasksCount = 0;
  for (const t of params.tasks) {
    if (t.recommendedModel === 'flash' || t.recommendedModel === 'flash_lite') {
      hydrogenTasksCount += 1;
    } else {
      frontierTasksCount += 1;
    }
  }

  return {
    mode: params.config.mode,
    modelRouting: params.config.modelRouting,
    baselineTurnOverheadTokens: V21_BASELINE_TURN_TOKENS,
    activeTurnOverheadTokens,
    turnOverheadSavedPercent,
    totalSkillsCount: staticStats.builtInSkillsCount + params.skills.length,
    activeSkillsCount: staticStats.builtInSkillsCount + enabledExt.length,
    autoPrunedSkillsCount: autoPrunedCount,
    slimmedSkillsCount: slimmedCount,
    originalSkillsBytes,
    activeSkillsBytes,
    skillsBytesSavedPercent,
    hydrogenTasksCount,
    frontierTasksCount,
    metricSource: 'estimated_bytes_4b_per_token',
  };
}

export interface TranscriptTokenReading {
  bytes: number;
  estimatedTokens: number;
  filePath: string;
}

const SAFE_CONVERSATION_ID_RE = /^[a-zA-Z0-9_-]{6,128}$/;

export function getDefaultAntigravityBrainDir(): string {
  if (process.env.AGY_BRAIN_DIR && process.env.AGY_BRAIN_DIR.trim().length > 0) {
    return path.resolve(process.env.AGY_BRAIN_DIR.trim());
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

/**
 * Reads an Antigravity conversation's real transcript JSONL file size
 * (`transcript_full.jsonl` preferred, falling back to `transcript.jsonl`)
 * via O(1) statSync. Rejects malformed/path-traversal conversation IDs.
 */
export function readConversationTranscriptTokens(
  conversationId: string | null | undefined,
  brainDirOverride?: string,
): TranscriptTokenReading | null {
  if (!conversationId || !SAFE_CONVERSATION_ID_RE.test(conversationId)) {
    return null;
  }
  const brainDir = brainDirOverride ? path.resolve(brainDirOverride) : getDefaultAntigravityBrainDir();
  const logsDir = path.join(brainDir, conversationId, '.system_generated', 'logs');
  const candidates = [
    path.join(logsDir, 'transcript_full.jsonl'),
    path.join(logsDir, 'transcript.jsonl'),
  ];

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.size > 0) {
          return {
            bytes: stat.size,
            estimatedTokens: Math.max(1, Math.round(stat.size / 4)),
            filePath,
          };
        }
      }
    } catch {
      // Ignore transient filesystem errors
    }
  }
  return null;
}

export interface AgentTokenMetrics {
  estimatedTokensUsed: number;
  contextWindowTokens: number;
  activeModelTierKey: AntigravityModelKey;
  estimatedContextPercent: number;
  tokenMetricSource: TokenMetricSource;
  transcriptBytes: number;
}

const COMPLEXITY_WORK_WEIGHT: Record<TaskComplexity, number> = {
  trivial: 0.6,
  standard: 1.0,
  complex: 1.7,
  critical: 2.1,
};

function modelKeyFromRuntimeTier(tier?: RuntimeModelTier): AntigravityModelKey | null {
  if (!tier) return null;
  switch (tier) {
    case 'flash_lite':
      return 'hydrogen_lite';
    case 'flash':
      return 'hydrogen';
    case 'pro':
      return 'neon_carbon';
    case 'inherit':
      return 'user_selected';
  }
}

function isCompactionResetAuditEvent(event: AuditEvent): boolean {
  if (event.category !== 'context') return false;
  if (event.details && event.details.compactionReset === true) return true;
  return /^Compacted\b/i.test(event.summary);
}

export function computeAgentTokenMetrics(params: {
  agentId: string;
  agentState?: AgentState;
  agentTasks: CrewTask[];
  agentMessages: AgentMessage[];
  agentAuditEvents: AuditEvent[];
  noteMarkdown?: string;
  assignedSkillsCount: number;
  contextHealth?: ContextHealth;
  tokenConfig: TokenOptimizationConfig;
  brainDir?: string;
}): AgentTokenMetrics {
  const sortedTasks = [...params.agentTasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const openTask =
    sortedTasks.find((t) => t.status === 'in_progress' || t.status === 'in_review') ??
    sortedTasks.find((t) => t.status === 'pending');

  const isFrontierCore =
    params.agentId === 'crew-atlas' ||
    params.agentId === 'crew-security' ||
    params.agentId === 'crew-architect';

  let activeModelTierKey: AntigravityModelKey;
  if (
    params.tokenConfig.modelRouting === 'user_selected' ||
    params.tokenConfig.mode === 'max_quality'
  ) {
    activeModelTierKey = 'user_selected';
  } else if (openTask) {
    activeModelTierKey =
      openTask.modelTierKey ??
      modelKeyFromRuntimeTier(openTask.recommendedModel) ??
      (isFrontierCore ? 'user_selected' : 'hydrogen');
  } else if (isFrontierCore) {
    activeModelTierKey = 'user_selected';
  } else if (sortedTasks[0]) {
    const latest = sortedTasks[0];
    if (latest.complexity) {
      activeModelTierKey = recommendModelForTask({
        complexity: latest.complexity,
        assignedAgent: params.agentId,
        phase: latest.phase,
        config: params.tokenConfig,
      }).modelTierKey;
    } else {
      activeModelTierKey =
        latest.modelTierKey ?? modelKeyFromRuntimeTier(latest.recommendedModel) ?? 'hydrogen';
    }
  } else {
    activeModelTierKey = 'hydrogen';
  }

  // Always derive contextWindowTokens dynamically from the active model tier so
  // switching model tiers/preferences immediately updates the window size.
  const contextWindowTokens =
    ANTIGRAVITY_MODEL_TIERS[activeModelTierKey]?.defaultContextWindowTokens ?? 1_000_000;

  // Priority 1: Live Antigravity transcript reading via conversationId (real JSONL file bytes / 4)
  const convIdCandidate =
    params.agentState?.lastConversationId ??
    (params.agentId === 'crew-atlas' ? params.contextHealth?.conversationId : null);
  const liveTranscript = readConversationTranscriptTokens(convIdCandidate, params.brainDir);

  if (liveTranscript) {
    const estimatedTokensUsed = liveTranscript.estimatedTokens;
    const estimatedContextPercent =
      contextWindowTokens > 0
        ? Math.min(100, Math.round((estimatedTokensUsed / contextWindowTokens) * 100))
        : 0;
    return {
      estimatedTokensUsed,
      contextWindowTokens,
      activeModelTierKey,
      estimatedContextPercent,
      tokenMetricSource: 'transcript',
      transcriptBytes: liveTranscript.bytes,
    };
  }

  // Priority 2: Hook-recorded transcript bytes on AgentState or ContextHealth (Atlas)
  if (params.agentState?.tokenMetricSource === 'transcript' && (params.agentState.transcriptBytes ?? 0) > 0) {
    const bytes = params.agentState.transcriptBytes ?? 0;
    const estimatedTokensUsed = Math.max(
      params.agentState.estimatedTokensUsed ?? 0,
      Math.round(bytes / 4),
    );
    const estimatedContextPercent =
      contextWindowTokens > 0
        ? Math.min(100, Math.round((estimatedTokensUsed / contextWindowTokens) * 100))
        : 0;
    return {
      estimatedTokensUsed,
      contextWindowTokens,
      activeModelTierKey,
      estimatedContextPercent,
      tokenMetricSource: 'transcript',
      transcriptBytes: bytes,
    };
  }

  const atlasHealthMatchesConv =
    !params.agentState?.lastConversationId ||
    !params.contextHealth?.conversationId ||
    params.agentState.lastConversationId === params.contextHealth.conversationId;
  const chFreshForTranscript =
    !params.agentState?.compactedAt ||
    (params.contextHealth?.updatedAt ?? '') > params.agentState.compactedAt;

  if (
    params.agentId === 'crew-atlas' &&
    atlasHealthMatchesConv &&
    chFreshForTranscript &&
    (params.contextHealth?.transcriptBytes ?? 0) > 0
  ) {
    const bytes = params.contextHealth?.transcriptBytes ?? 0;
    const estimatedTokensUsed = Math.round(bytes / 4);
    const estimatedContextPercent =
      contextWindowTokens > 0
        ? Math.min(100, Math.round((estimatedTokensUsed / contextWindowTokens) * 100))
        : 0;
    return {
      estimatedTokensUsed,
      contextWindowTokens,
      activeModelTierKey,
      estimatedContextPercent,
      tokenMetricSource: 'transcript',
      transcriptBytes: bytes,
    };
  }

  // Priority 3: Heuristic fallback when no transcript conversationId is linked yet
  const compactedAtIso = params.agentState?.compactedAt ?? null;
  const effectiveTasks = compactedAtIso
    ? params.agentTasks.filter((t) => t.updatedAt > compactedAtIso)
    : params.agentTasks;
  const effectiveMessages = compactedAtIso
    ? params.agentMessages.filter((m) => m.createdAt > compactedAtIso)
    : params.agentMessages;
  const effectiveAudits = (
    compactedAtIso
      ? params.agentAuditEvents.filter((e) => e.timestamp > compactedAtIso)
      : params.agentAuditEvents
  ).filter((e) => !isCompactionResetAuditEvent(e));

  const reportedTokens = params.agentState?.estimatedTokensUsed ?? 0;

  const noteBytes = Buffer.byteLength(params.noteMarkdown ?? '', 'utf8');
  let textBytes = noteBytes;
  for (const t of effectiveTasks) {
    textBytes += Buffer.byteLength(
      `${t.title}\n${t.description}\n${t.deliverables.join(' ')}\n${t.acceptanceCriteria.join(' ')}\n${t.resultSummary ?? ''}`,
      'utf8',
    );
  }
  for (const m of effectiveMessages) {
    textBytes += Buffer.byteLength(`${m.subject}\n${m.body}`, 'utf8');
  }
  const textTokens = Math.round(textBytes / 4);
  const noteOnlyTokens = Math.round(noteBytes / 4);

  let estimatedTokensUsed = reportedTokens;

  if (params.agentId === 'crew-atlas') {
    const ch = params.contextHealth;
    const chFresh = !compactedAtIso || (ch?.updatedAt ?? '') > compactedAtIso;
    const stepTokens = chFresh && ch && ch.stepCount > 0 ? ch.stepCount * 850 : 0;
    const hasPostCompactActivity =
      effectiveTasks.length > 0 ||
      effectiveMessages.length > 0 ||
      effectiveAudits.length > 0;
    const activityTokens = hasPostCompactActivity
      ? Math.round(
          2200 +
            params.assignedSkillsCount * 280 +
            textTokens +
            effectiveAudits.length * 160,
        )
      : noteOnlyTokens;
    estimatedTokensUsed = Math.max(reportedTokens, stepTokens, activityTokens);
  } else {
    const hasStartedWork =
      effectiveTasks.some((t) => t.status !== 'pending') ||
      effectiveMessages.length > 0 ||
      params.agentState?.status === 'working';

    if (hasStartedWork) {
      let workTokens = 0;
      for (const t of effectiveTasks) {
        const w = COMPLEXITY_WORK_WEIGHT[t.complexity ?? 'standard'];
        if (t.status === 'completed') workTokens += Math.round(5200 * w);
        else if (t.status === 'in_progress' || t.status === 'in_review') {
          workTokens += Math.round(3200 * w);
        } else if (t.status === 'failed' || t.status === 'blocked') {
          workTokens += Math.round(2800 * w);
        }
      }
      const basePromptTokens = 1600 + params.assignedSkillsCount * 320;
      const computed = Math.round(basePromptTokens + textTokens + workTokens);
      estimatedTokensUsed = Math.max(reportedTokens, computed);
    } else if (compactedAtIso) {
      estimatedTokensUsed = Math.max(reportedTokens, noteOnlyTokens);
    } else if (noteBytes > 0) {
      estimatedTokensUsed = Math.max(reportedTokens, 1600 + noteOnlyTokens);
    }
  }

  const computedPct =
    contextWindowTokens > 0
      ? Math.min(100, Math.round((estimatedTokensUsed / contextWindowTokens) * 100))
      : 0;
  const estimatedContextPercent = Math.max(
    computedPct,
    params.agentState?.estimatedContextPercent ?? 0,
  );

  return {
    estimatedTokensUsed,
    contextWindowTokens,
    activeModelTierKey,
    estimatedContextPercent,
    tokenMetricSource: 'estimated',
    transcriptBytes: 0,
  };
}

export function buildUiToolResult(text: string, structured: unknown) {
  return {
    content: [{ type: 'text' as const, text }],
    structuredContent: structured as Record<string, unknown>,
  };
}

export function buildModelToolResult(
  text: string,
  structured: unknown,
  options?: { compactMcpResponses?: boolean; verbose?: boolean },
) {
  const compact = options?.compactMcpResponses ?? true;
  if (compact && !options?.verbose) {
    return {
      content: [{ type: 'text' as const, text }],
    };
  }
  return {
    content: [{ type: 'text' as const, text }],
    structuredContent: structured as Record<string, unknown>,
  };
}
