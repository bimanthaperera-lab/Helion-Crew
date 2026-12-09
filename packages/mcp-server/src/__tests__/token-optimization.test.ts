import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ANTIGRAVITY_MODEL_TIERS,
  createTokenOptimizationPreset,
  type AgentState,
  type CrewTask,
} from '@ai-dev-crew/shared';
import {
  buildModelToolResult,
  buildUiToolResult,
  classifyProjectWorkflowProfile,
  classifyTaskComplexity,
  computeAgentTokenMetrics,
  getFastTrackPhasePlan,
  readConversationTranscriptTokens,
  recommendModelForTask,
} from '../engine/token-optimizer.js';
import { SkillManager } from '../skills/skill-manager.js';
import { handleHookPayload } from '../hooks/hook-runner.js';
import { OrchestratorService } from '../tools/orchestrator-service.js';

function makeTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('Per-task dynamic model router maps trivial/standard/complex/critical tasks to Nov 2026 Antigravity tiers and honors user_selected lock', () => {
  const balanced = createTokenOptimizationPreset('balanced');
  assert.equal(balanced.mode, 'balanced');
  assert.equal(balanced.modelRouting, 'task_adaptive');

  // 1. Trivial doc/config task -> Gemini 4 Hydrogen (Lite) ('flash_lite')
  const trivialComp = classifyTaskComplexity({
    phase: 9,
    priority: 'low',
    assignedAgent: 'crew-devops',
    title: 'Update README and .env.example',
    description: 'Format README badges and environment variable placeholders',
    deliverables: ['README.md'],
  });
  assert.equal(trivialComp, 'trivial');
  const trivialRec = recommendModelForTask({
    complexity: trivialComp,
    assignedAgent: 'crew-devops',
    phase: 9,
    config: balanced,
  });
  assert.equal(trivialRec.modelTierKey, 'hydrogen_lite');
  assert.equal(trivialRec.recommendedModel, 'flash_lite');

  // 2. Standard UI component task -> Gemini 4 Hydrogen ('flash')
  const stdComp = classifyTaskComplexity({
    phase: 6,
    priority: 'medium',
    assignedAgent: 'crew-frontend',
    title: 'Build TaskList card component',
    description: 'Create responsive card component and unit test',
    deliverables: ['src/components/TaskCard.tsx'],
  });
  assert.equal(stdComp, 'standard');
  const stdRec = recommendModelForTask({
    complexity: stdComp,
    assignedAgent: 'crew-frontend',
    phase: 6,
    config: balanced,
  });
  assert.equal(stdRec.modelTierKey, 'hydrogen');
  assert.equal(stdRec.recommendedModel, 'flash');

  // 3. Critical auth/security task -> User Selected frontier model ('inherit')
  const critComp = classifyTaskComplexity({
    phase: 6,
    priority: 'high',
    assignedAgent: 'crew-api',
    title: 'Implement OAuth2 JWT RBAC middleware',
    description: 'Add token verification, CSRF protection, and role permission guards',
    deliverables: ['src/auth/middleware.ts'],
  });
  assert.equal(critComp, 'critical');
  const critRec = recommendModelForTask({
    complexity: critComp,
    assignedAgent: 'crew-api',
    phase: 6,
    config: balanced,
  });
  assert.equal(critRec.modelTierKey, 'user_selected');
  assert.equal(critRec.recommendedModel, 'inherit');

  // 4. Adversarial Security/Code Review phase-gate task -> critical & pinned to User Selected model ('inherit')
  const reviewerComp = classifyTaskComplexity({
    phase: 6,
    priority: 'medium',
    assignedAgent: 'crew-security',
    title: 'Phase 6 adversarial batch review',
    description: 'Verify spec compliance, async/null/race bugs, and 3 edge-case break attempts',
    deliverables: ['review-report'],
  });
  assert.equal(reviewerComp, 'critical');
  const reviewerRec = recommendModelForTask({
    complexity: reviewerComp,
    assignedAgent: 'crew-security',
    phase: 6,
    config: balanced,
  });
  assert.equal(reviewerRec.modelTierKey, 'user_selected');
  assert.equal(reviewerRec.recommendedModel, 'inherit');

  // 5. Independent User Preference Lock ('user_selected') -> forces 'inherit' even on trivial/standard tasks
  const lockedConfig = { ...balanced, modelRouting: 'user_selected' as const };
  const lockedStdRec = recommendModelForTask({
    complexity: 'standard',
    assignedAgent: 'crew-frontend',
    phase: 6,
    config: lockedConfig,
  });
  assert.equal(lockedStdRec.modelTierKey, 'user_selected');
  assert.equal(lockedStdRec.recommendedModel, 'inherit');
});

test('SkillManager slims >16 KB SKILL.md to <=3 KB non-destructively and restores full guide on demand', () => {
  const tmpData = makeTmpDir('helion-slim-data-');
  const tmpPlugin = makeTmpDir('helion-slim-plugin-');
  const srcSkillDir = makeTmpDir('helion-verbose-skill-');

  try {
    // Build an ~18 KB verbose SKILL.md with rules, tables, and huge tutorial prose
    const repeatedEssay = Array.from(
      { length: 90 },
      (_, idx) =>
        `Paragraph ${idx + 1}: Extensive narrative commentary explaining historical background, verbose examples, and step-by-step conversational walkthroughs that consume thousands of context tokens unnecessarily during every LLM turn.`,
    ).join('\n\n');
    const codeTutorial =
      '```typescript\n' +
      Array.from({ length: 30 }, (_, i) => `const line${i} = "verbose inline tutorial ${i}";`).join(
        '\n',
      ) +
      '\n```';
    const verboseSkillMd = [
      '---',
      'name: giant-architecture-guide',
      'description: "Use this comprehensive, exhaustive skill whenever designing distributed backend systems, microservices, event buses, caching layers, observability pipelines, or resiliency patterns across multi-region cloud deployments"',
      '---',
      '',
      '# Giant Architecture Guide',
      '',
      '## Core Rules',
      '- Always define strict bounded contexts and typed DTO contracts.',
      '- Enforce idempotent retries with bounded exponential backoff.',
      '- Never share mutable database tables directly across services.',
      '',
      repeatedEssay,
      '',
      '## Extended Code Tutorial',
      codeTutorial,
      '',
      '## Verification Checklist',
      '- [ ] Contract tests pass across producer and consumer.',
      '- [ ] Timeouts and circuit breakers configured on every outbound call.',
    ].join('\n');

    assert.ok(Buffer.byteLength(verboseSkillMd, 'utf8') > 16_000);
    fs.writeFileSync(path.join(srcSkillDir, 'SKILL.md'), verboseSkillMd, 'utf8');

    const mgr = new SkillManager(tmpData, tmpPlugin);
    const outcome = mgr.importFromLocalDir({
      skillDir: srcSkillDir,
      assignToAgents: ['crew-architect', 'crew-api'],
    });

    assert.equal(outcome.imported.length, 1);
    const rec = outcome.imported[0];
    assert.ok(rec.slimming?.isSlimmed, 'Expected imported verbose skill to be slimmed by default');
    assert.ok(
      (rec.slimming?.activeSkillBytes ?? 99_999) <= 3_000,
      `Expected active SKILL.md <= 3000 bytes, got ${rec.slimming?.activeSkillBytes}`,
    );
    assert.ok(rec.description.length <= 120, 'Expected frontmatter description <= 120 chars');

    // Verify full guide and original archive remain 100% intact
    const fullGuidePath = path.join(rec.paths.adaptedDir, 'references', 'full-guide.md');
    const originalPath = path.join(rec.paths.originalDir, 'SKILL.md');
    assert.ok(fs.existsSync(fullGuidePath), 'references/full-guide.md must exist');
    assert.ok(fs.existsSync(originalPath), 'originals/SKILL.md must exist');
    assert.ok(fs.statSync(fullGuidePath).size > 16_000);
    assert.equal(fs.readFileSync(originalPath, 'utf8'), verboseSkillMd);

    // Restore full guide and verify size bounces back > 16 KB
    const restored = mgr.restoreFullSkills(rec.id);
    assert.equal(restored.restoredCount, 1);
    const activeSkillMd = path.join(tmpPlugin, 'skills', `ext-${rec.id}`, 'SKILL.md');
    assert.ok(fs.statSync(activeSkillMd).size > 16_000);

    // Re-slim via slimAllSkills()
    const reSlimmed = mgr.slimAllSkills();
    assert.equal(reSlimmed.slimmedCount, 1);
    assert.ok(fs.statSync(activeSkillMd).size <= 3_000);
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
    fs.rmSync(tmpPlugin, { recursive: true, force: true });
    fs.rmSync(srcSkillDir, { recursive: true, force: true });
  }
});

test('Project-scoped skill auto-pruning mutes unrelated DB/backend skills on frontend-web projects and restores cleanly', () => {
  const tmpData = makeTmpDir('helion-prune-data-');
  const tmpPlugin = makeTmpDir('helion-prune-plugin-');
  const tmpWs = makeTmpDir('helion-prune-ws-');
  const feSkillDir = path.join(makeTmpDir('skill-fe-'), 'frontend-design');
  const dbSkillDir = path.join(makeTmpDir('skill-db-'), 'postgres-patterns');

  try {
    fs.mkdirSync(feSkillDir, { recursive: true });
    fs.mkdirSync(dbSkillDir, { recursive: true });
    fs.writeFileSync(
      path.join(feSkillDir, 'SKILL.md'),
      '---\nname: frontend-design\ndescription: UI design rules\n---\n# UI Rules\n- Clean typography.\n',
    );
    fs.writeFileSync(
      path.join(dbSkillDir, 'SKILL.md'),
      '---\nname: postgres-patterns\ndescription: Postgres indexing rules\n---\n# DB Rules\n- Use B-tree indexes.\n',
    );

    const svc = new OrchestratorService(tmpData, tmpPlugin);
    svc.skillManager.importFromLocalDir({ skillDir: feSkillDir, assignToAgents: ['crew-frontend'] });
    svc.skillManager.importFromLocalDir({ skillDir: dbSkillDir, assignToAgents: ['crew-data'] });

    svc.initProject({
      workspacePath: tmpWs,
      name: 'LandingPage',
      idea: 'Static marketing landing page with animations',
      projectType: 'frontend-web',
    });

    // Selecting only frontend team auto-prunes postgres-patterns
    svc.selectTeam({
      workspacePath: tmpWs,
      activeAgentIds: ['crew-sherlock', 'crew-pixel', 'crew-frontend', 'crew-tester'],
    });

    const feSkill = svc.skillManager.getSkill('frontend-design');
    const dbSkill = svc.skillManager.getSkill('postgres-patterns');
    assert.equal(feSkill?.enabled, true);
    assert.equal(dbSkill?.enabled, false);
    assert.equal(dbSkill?.slimming?.autoDisabledByProject, true);
    assert.equal(
      fs.existsSync(path.join(tmpPlugin, 'skills', 'ext-postgres-patterns')),
      false,
      'Muted skill folder should be removed from active Antigravity skills dir',
    );

    // Restoring auto-pruned skills brings postgres-patterns back
    const restored = svc.syncProjectSkills({ workspacePath: tmpWs, restoreAll: true });
    assert.deepEqual(restored.restoredIds, ['postgres-patterns']);
    assert.equal(svc.skillManager.getSkill('postgres-patterns')?.enabled, true);
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
    fs.rmSync(tmpPlugin, { recursive: true, force: true });
    fs.rmSync(tmpWs, { recursive: true, force: true });
  }
});

test('PreInvocation hook deduplicates context warnings within the same conversation and fires again on critical escalation', () => {
  const tmpData = makeTmpDir('helion-hook-data-');
  const tmpWs = makeTmpDir('helion-hook-ws-');

  try {
    const svc = new OrchestratorService(tmpData, null);
    svc.initProject({
      workspacePath: tmpWs,
      name: 'HookDedupApp',
      idea: 'Test hook deduplication',
      projectType: 'cli-tool',
    });

    // Step 90/120 = 75% ('warning') -> FIRST warning must inject systemMessage
    const firstWarn = handleHookPayload(
      {
        hookEventName: 'PreInvocation',
        conversationId: 'conv-abc',
        workspacePaths: [tmpWs],
        initialNumSteps: 90,
        invocationNum: 0,
      },
      tmpData,
    );
    assert.ok(Array.isArray(firstWarn.injectSteps) && firstWarn.injectSteps.length === 1);

    // Step 92/120 = 77% (still 'warning' in same conv) -> MUST be deduplicated (empty response)
    const secondWarn = handleHookPayload(
      {
        hookEventName: 'PreInvocation',
        conversationId: 'conv-abc',
        workspacePaths: [tmpWs],
        initialNumSteps: 92,
        invocationNum: 0,
      },
      tmpData,
    );
    assert.deepEqual(secondWarn, {});

    // Step 102/120 = 85% ('critical' escalation) -> MUST inject critical warning
    const criticalWarn = handleHookPayload(
      {
        hookEventName: 'PreInvocation',
        conversationId: 'conv-abc',
        workspacePaths: [tmpWs],
        initialNumSteps: 102,
        invocationNum: 0,
      },
      tmpData,
    );
    assert.ok(Array.isArray(criticalWarn.injectSteps) && criticalWarn.injectSteps.length === 1);
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
    fs.rmSync(tmpWs, { recursive: true, force: true });
  }
});

test('Compact MCP modelResult omits structuredContent unless verbose=true while uiResult preserves it', () => {
  const payload = { task: { id: 'task-001', status: 'completed' } };

  const compact = buildModelToolResult('OK: task-001 completed', payload, {
    compactMcpResponses: true,
    verbose: false,
  });
  assert.equal('structuredContent' in compact, false);
  assert.equal(compact.content[0].text, 'OK: task-001 completed');

  const verbose = buildModelToolResult('OK: task-001 completed', payload, {
    compactMcpResponses: true,
    verbose: true,
  });
  assert.deepEqual(verbose.structuredContent, payload);

  const ui = buildUiToolResult('Snapshot loaded', payload);
  assert.deepEqual(ui.structuredContent, payload);
});

test('getFastTrackPhasePlan scopes crew-security review to Phases 6-7 on economy/small projects and Phases 3-8 on full/max_quality builds', () => {
  const economy = createTokenOptimizationPreset('economy');
  const balanced = createTokenOptimizationPreset('balanced');
  const maxQuality = createTokenOptimizationPreset('max_quality');

  const econPlan = getFastTrackPhasePlan({
    projectType: 'fullstack-web',
    activeAgentsCount: 10,
    config: economy,
  });
  assert.deepEqual(econPlan.reviewerPhases, [6, 7]);

  const smallBalancedPlan = getFastTrackPhasePlan({
    projectType: 'cli-tool',
    activeAgentsCount: 6,
    config: balanced,
  });
  assert.deepEqual(smallBalancedPlan.reviewerPhases, [6, 7]);

  const fullBalancedPlan = getFastTrackPhasePlan({
    projectType: 'fullstack-web',
    activeAgentsCount: 10,
    config: balanced,
  });
  assert.deepEqual(fullBalancedPlan.reviewerPhases, [3, 4, 5, 6, 7, 8]);

  const maxPlan = getFastTrackPhasePlan({
    projectType: 'cli-tool',
    activeAgentsCount: 5,
    config: maxQuality,
  });
  assert.deepEqual(maxPlan.reviewerPhases, [3, 4, 5, 6, 7, 8]);
});

test('classifyProjectWorkflowProfile auto-sizes micro, small, standard, and enterprise projects and honors overrides', () => {
  const microRes = classifyProjectWorkflowProfile({
    name: 'CsvFix',
    idea: 'Quick bug fix in CSV parser script for trailing newline',
    projectType: 'script',
  });
  assert.equal(microRes.workflowProfile, 'micro');
  assert.equal(microRes.source, 'auto_detected');

  const smallRes = classifyProjectWorkflowProfile({
    name: 'DevPortfolio',
    idea: 'Clean static landing page portfolio with contact section',
    projectType: 'landing-page',
  });
  assert.equal(smallRes.workflowProfile, 'small');
  assert.equal(smallRes.source, 'auto_detected');

  const stdRes = classifyProjectWorkflowProfile({
    name: 'InvoiceSaaS',
    idea: 'Full-stack SaaS invoice tracker with JWT auth and PostgreSQL',
    projectType: 'fullstack-web',
  });
  assert.equal(stdRes.workflowProfile, 'standard');

  const entRes = classifyProjectWorkflowProfile({
    name: 'MedCore',
    idea: 'HIPAA compliant multi-tenant distributed healthcare microservices platform',
    projectType: 'enterprise-platform',
  });
  assert.equal(entRes.workflowProfile, 'enterprise');

  // Explicit override takes priority over auto-detection & global default
  const explicitRes = classifyProjectWorkflowProfile({
    name: 'TinyFix',
    idea: 'Fix typo in button',
    projectType: 'bugfix',
    defaultPreference: 'small',
    explicitProfile: 'enterprise',
  });
  assert.equal(explicitRes.workflowProfile, 'enterprise');
  assert.equal(explicitRes.source, 'explicit');

  // Global Settings default takes priority when explicitProfile is 'auto' or omitted
  const globalDefaultRes = classifyProjectWorkflowProfile({
    name: 'InvoiceSaaS',
    idea: 'Full-stack SaaS app',
    projectType: 'fullstack-web',
    defaultPreference: 'small',
  });
  assert.equal(globalDefaultRes.workflowProfile, 'small');
  assert.equal(globalDefaultRes.source, 'global_default');

  // getFastTrackPhasePlan honors explicit workflowProfile tiers
  const balanced = createTokenOptimizationPreset('balanced');
  const microPlan = getFastTrackPhasePlan({
    projectType: 'script',
    activeAgentsCount: 3,
    config: balanced,
    workflowProfile: 'micro',
  });
  assert.deepEqual(microPlan.activePhases, [6, 7]);
  assert.deepEqual(microPlan.reviewerPhases, [7]);

  const smallPlan = getFastTrackPhasePlan({
    projectType: 'landing-page',
    activeAgentsCount: 4,
    config: balanced,
    workflowProfile: 'small',
  });
  assert.deepEqual(smallPlan.activePhases, [2, 6, 7]);
  assert.deepEqual(smallPlan.reviewerPhases, [7]);
});

test('readConversationTranscriptTokens reads live Antigravity transcript_full.jsonl, blocks path traversal, and hydrates AgentState', () => {
  const tmpBrain = makeTmpDir('helion-brain-');
  const tmpData = makeTmpDir('helion-tx-data-');
  const tmpWs = makeTmpDir('helion-tx-ws-');

  try {
    // Reject path traversal IDs
    assert.equal(readConversationTranscriptTokens('../outside', tmpBrain), null);
    assert.equal(readConversationTranscriptTokens('short', tmpBrain), null);

    // Create a real subagent transcript_full.jsonl (~40 KB -> ~10,000 tokens)
    const convId = 'subagent-conv-123456';
    const logsDir = path.join(tmpBrain, convId, '.system_generated', 'logs');
    fs.mkdirSync(logsDir, { recursive: true });
    const payload = 'x'.repeat(40_000);
    fs.writeFileSync(path.join(logsDir, 'transcript_full.jsonl'), payload, 'utf8');

    const reading = readConversationTranscriptTokens(convId, tmpBrain);
    assert.ok(reading);
    assert.equal(reading.bytes, 40_000);
    assert.equal(reading.estimatedTokens, 10_000);

    // OrchestratorService hydrates crew-api directly from this live transcript
    const svc = new OrchestratorService(tmpData, null, tmpBrain);
    svc.initProject({
      workspacePath: tmpWs,
      name: 'TranscriptDemo',
      idea: 'Full-stack SaaS API',
      projectType: 'fullstack-web',
    });
    const { task } = svc.createTask({
      workspacePath: tmpWs,
      phase: 6,
      title: 'Implement REST endpoints',
      description: 'Add CRUD endpoints',
      assignedAgent: 'crew-api',
    });
    svc.updateTask({
      workspacePath: tmpWs,
      taskId: task.id,
      status: 'completed',
      conversationId: convId,
    });

    const snap = svc.getDashboardSnapshot(tmpWs);
    const apiState = snap.project?.agents['crew-api'];
    assert.equal(apiState?.tokenMetricSource, 'transcript');
    assert.equal(apiState?.transcriptBytes, 40_000);
    assert.equal(apiState?.estimatedTokensUsed, 10_000);
  } finally {
    fs.rmSync(tmpBrain, { recursive: true, force: true });
    fs.rmSync(tmpData, { recursive: true, force: true });
    fs.rmSync(tmpWs, { recursive: true, force: true });
  }
});

test('getFastTrackPhasePlan preserves explicit workflowProfile under max_quality while widening reviewerPhases and defaulting unspecified profile to enterprise (H15)', () => {
  const maxQuality = createTokenOptimizationPreset('max_quality');

  // Explicit 'standard' (6-stage workflow) is preserved under max_quality (NOT overridden to 'enterprise')
  const stdMaxPlan = getFastTrackPhasePlan({
    projectType: 'fullstack-web',
    activeAgentsCount: 6,
    config: maxQuality,
    workflowProfile: 'standard',
  });
  assert.equal(stdMaxPlan.workflowProfile, 'standard');
  assert.deepEqual(stdMaxPlan.activePhases, [1, 2, 3, 4, 6, 7, 8, 9]);
  assert.deepEqual(stdMaxPlan.skippedPhases, [5]);
  // Reviewer phases are widened for max_quality across active phases (excluding skipped Phase 5)
  assert.deepEqual(stdMaxPlan.reviewerPhases, [3, 4, 6, 7, 8]);
  assert.equal(stdMaxPlan.mergePhase1And2, false);
  assert.equal(stdMaxPlan.mergePhase8And9, false);

  // Explicit 'small' and 'micro' also preserve their workflowProfile while widening reviewerPhases
  const smallMaxPlan = getFastTrackPhasePlan({
    projectType: 'landing-page',
    activeAgentsCount: 4,
    config: maxQuality,
    workflowProfile: 'small',
  });
  assert.equal(smallMaxPlan.workflowProfile, 'small');
  assert.deepEqual(smallMaxPlan.activePhases, [2, 6, 7]);
  assert.deepEqual(smallMaxPlan.reviewerPhases, [6, 7]);

  const microMaxPlan = getFastTrackPhasePlan({
    projectType: 'bugfix',
    activeAgentsCount: 3,
    config: maxQuality,
    workflowProfile: 'micro',
  });
  assert.equal(microMaxPlan.workflowProfile, 'micro');
  assert.deepEqual(microMaxPlan.activePhases, [6, 7]);
  assert.deepEqual(microMaxPlan.reviewerPhases, [6, 7]);

  // Unspecified workflowProfile under max_quality still defaults to full 9-phase 'enterprise'
  const unspecifiedMaxPlan = getFastTrackPhasePlan({
    projectType: 'fullstack-web',
    activeAgentsCount: 6,
    config: maxQuality,
  });
  assert.equal(unspecifiedMaxPlan.workflowProfile, 'enterprise');
  assert.deepEqual(unspecifiedMaxPlan.activePhases, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(unspecifiedMaxPlan.skippedPhases, []);
  assert.deepEqual(unspecifiedMaxPlan.reviewerPhases, [3, 4, 5, 6, 7, 8]);
});

test('computeAgentTokenMetrics dynamically reflects active model tier contextWindowTokens instead of freezing on stale persisted value (H16)', () => {
  const nowIso = new Date().toISOString();
  const balanced = createTokenOptimizationPreset('balanced');
  const maxQuality = createTokenOptimizationPreset('max_quality');

  const feTask: CrewTask = {
    id: 'task-fe-001',
    fingerprint: 'fp-fe-001',
    phase: 6,
    title: 'Build billing dashboard widget',
    description: 'Responsive billing summary widget',
    assignedAgent: 'crew-frontend',
    status: 'in_progress',
    priority: 'medium',
    complexity: 'standard',
    modelTierKey: 'hydrogen',
    recommendedModel: 'flash',
    dependsOn: [],
    acceptanceCriteria: [],
    deliverables: ['src/components/BillingWidget.tsx'],
    progressPercent: 50,
    retryCount: 0,
    maxRetries: 2,
    lastError: null,
    resultSummary: null,
    reassignedFrom: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Case 1: Agent has stale persisted Hydrogen 1M window, then config switches to max_quality (user_selected = 200k)
  const staleHydrogenAgent: AgentState = {
    id: 'crew-frontend',
    active: true,
    status: 'working',
    currentTaskId: feTask.id,
    currentTaskTitle: feTask.title,
    progressPercent: 50,
    completedTasks: 0,
    failedTasks: 0,
    lastConversationId: null,
    estimatedContextPercent: 10,
    estimatedTokensUsed: 100_000,
    contextWindowTokens: ANTIGRAVITY_MODEL_TIERS.hydrogen.defaultContextWindowTokens,
    activeModelTierKey: 'hydrogen',
    tokenMetricSource: 'transcript',
    transcriptBytes: 400_000, // 100,000 tokens
    lastActiveAt: nowIso,
    lastNoteSummary: null,
  };

  const underMaxQuality = computeAgentTokenMetrics({
    agentId: 'crew-frontend',
    agentState: staleHydrogenAgent,
    agentTasks: [feTask],
    agentMessages: [],
    agentAuditEvents: [],
    assignedSkillsCount: 1,
    tokenConfig: maxQuality,
  });
  assert.equal(underMaxQuality.activeModelTierKey, 'user_selected');
  assert.equal(
    underMaxQuality.contextWindowTokens,
    ANTIGRAVITY_MODEL_TIERS.user_selected.defaultContextWindowTokens,
  );
  assert.equal(underMaxQuality.contextWindowTokens, 200_000);
  assert.equal(underMaxQuality.estimatedTokensUsed, 100_000);
  assert.equal(underMaxQuality.estimatedContextPercent, 50);

  // Case 2: Agent has stale persisted 200k user_selected window, then config switches back to balanced (hydrogen = 1M)
  const staleUserSelectedAgent: AgentState = {
    ...staleHydrogenAgent,
    contextWindowTokens: ANTIGRAVITY_MODEL_TIERS.user_selected.defaultContextWindowTokens,
    activeModelTierKey: 'user_selected',
    estimatedContextPercent: 50,
  };

  const underBalanced = computeAgentTokenMetrics({
    agentId: 'crew-frontend',
    agentState: staleUserSelectedAgent,
    agentTasks: [feTask],
    agentMessages: [],
    agentAuditEvents: [],
    assignedSkillsCount: 1,
    tokenConfig: balanced,
  });
  assert.equal(underBalanced.activeModelTierKey, 'hydrogen');
  assert.equal(
    underBalanced.contextWindowTokens,
    ANTIGRAVITY_MODEL_TIERS.hydrogen.defaultContextWindowTokens,
  );
  assert.equal(underBalanced.contextWindowTokens, 1_000_000);
  assert.equal(underBalanced.estimatedTokensUsed, 100_000);
  assert.equal(underBalanced.estimatedContextPercent, 10);
});
