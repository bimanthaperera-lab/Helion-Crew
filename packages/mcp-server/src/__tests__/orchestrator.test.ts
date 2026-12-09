import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CrewTask } from '@ai-dev-crew/shared';
import { OrchestratorService } from '../tools/orchestrator-service.js';
import { ApprovalEngine } from '../engine/approval-engine.js';
import {
  WorkspaceStore,
  atomicWriteJson,
  readJsonSafe,
  withFileLock,
} from '../store/workspace-store.js';
import { GlobalIndexStore, normalizePathForCompare } from '../store/global-index.js';
import { MessageBus } from '../engine/message-bus.js';
import { QuotaGuard } from '../engine/quota-guard.js';
import {
  computeParallelBatches,
  findDeadlockedTasks,
  propagateBlockedDependencies,
  validateTaskDependencies,
} from '../engine/dag-scheduler.js';
import {
  buildFolderPickerSpec,
  resolveInitialPickerDirectory,
} from '../engine/folder-picker.js';

describe('OrchestratorService integration', () => {
  let tmpRoot: string;
  let workspaceDir: string;
  let dataDir: string;
  let service: OrchestratorService;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-dev-crew-test-'));
    workspaceDir = path.join(tmpRoot, 'workspace');
    dataDir = path.join(tmpRoot, 'plugin-data');
    fs.mkdirSync(workspaceDir, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
    service = new OrchestratorService(dataDir);
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('initializes project, activates only selected agents, and deduplicates DAG tasks', () => {
    const project = service.initProject({
      workspacePath: workspaceDir,
      name: 'InvoiceFlow',
      idea: 'SaaS invoicing platform for freelancers',
      projectType: 'fullstack-web',
    });
    assert.equal(project.currentPhase, 1);
    assert.equal(Object.keys(project.agents).length, 10);

    const updated = service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-sherlock', 'crew-architect', 'crew-api', 'crew-frontend'],
    });
    assert.equal(updated.agents['crew-api'].active, true);
    assert.equal(updated.agents['crew-devops'].active, false);

    const t1 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement auth API',
      description: 'JWT auth endpoints',
      assignedAgent: 'crew-api',
      priority: 'high',
    });
    assert.equal(t1.deduplicated, false);

    // Duplicate task should be rejected/deduplicated
    const dup = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement auth API!',
      description: 'Duplicate',
      assignedAgent: 'crew-api',
    });
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.task.id, t1.task.id);

    const t2 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build login UI',
      description: 'Connects to auth API',
      assignedAgent: 'crew-frontend',
      dependsOn: [t1.task.id],
    });

    // Only t1 is ready until t1 completes
    let ready = service.getReadyTasks(workspaceDir, 6);
    assert.deepEqual(
      ready.readyTasks.map((t) => t.id),
      [t1.task.id],
    );

    service.updateTask({
      workspacePath: workspaceDir,
      taskId: t1.task.id,
      status: 'completed',
      resultSummary: 'Auth API done',
    });

    ready = service.getReadyTasks(workspaceDir, 6);
    assert.deepEqual(
      ready.readyTasks.map((t) => t.id),
      [t2.task.id],
    );
  });

  it('enforces immutable rejections in ApprovalEngine', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'TestApp',
      idea: 'Test',
      projectType: 'api-service',
    });

    const req = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'tech_stack',
      phase: 3,
      requestedBy: 'crew-architect',
      action: 'Use PostgreSQL + Fastify',
      rationale: 'High throughput and relational integrity',
      expectedImpact: 'Sets core runtime and database dependencies',
    });
    assert.equal(req.status, 'pending');

    const rejected = service.resolveApproval({
      workspacePath: workspaceDir,
      approvalId: req.id,
      decision: 'rejected',
      userComment: 'Use SQLite instead',
    });
    assert.equal(rejected.status, 'rejected');

    // Attempting to bypass rejection MUST throw
    assert.throws(() => {
      service.resolveApproval({
        workspacePath: workspaceDir,
        approvalId: req.id,
        decision: 'approved',
      });
    }, /explicitly REJECTED/);

    assert.equal(service.checkApproval(workspaceDir, 'tech_stack', 3).approved, false);
  });

  it('reassigns failed tasks and escalates to user after exceeding maxRetries', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'RetryApp',
      idea: 'Retry test',
      projectType: 'cli-tool',
    });

    const { task } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Fix flaky parser',
      description: 'Parser crashes on UTF-8 BOM',
      assignedAgent: 'crew-api',
    });

    // Legacy ID 'crew-debugger' transparently resolves to 'crew-tester'
    const r1 = service.reassignTask({
      workspacePath: workspaceDir,
      taskId: task.id,
      newAgentId: 'crew-debugger',
      reason: 'Unit test failed on BOM',
    });
    assert.equal(r1.escalatedToUser, false);
    assert.equal(r1.task.assignedAgent, 'crew-tester');

    const r2 = service.reassignTask({
      workspacePath: workspaceDir,
      taskId: task.id,
      newAgentId: 'crew-api',
      reason: 'Still failing on edge case',
    });
    assert.equal(r2.escalatedToUser, false);

    const r3 = service.reassignTask({
      workspacePath: workspaceDir,
      taskId: task.id,
      newAgentId: 'crew-tester',
      reason: 'Third failure',
    });
    assert.equal(r3.escalatedToUser, true);
    assert.equal(r3.task.status, 'blocked');
  });

  it('persists messages, agent notes, decisions, checkpoints, and 5h quota guard', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'MemApp',
      idea: 'Memory test',
      projectType: 'fullstack-web',
    });

    service.postMessage({
      workspacePath: workspaceDir,
      fromAgent: 'crew-api',
      toAgent: 'crew-frontend',
      subject: 'API Contract Ready',
      body: 'POST /api/invoices expects amountCents integer',
      kind: 'handoff',
    });
    const inbox = service.readInbox(workspaceDir, 'crew-frontend');
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].subject, 'API Contract Ready');

    service.saveAgentNote(workspaceDir, 'crew-api', '# API Notes\nAuth uses HTTP-only cookies.');
    service.logDecision({
      workspacePath: workspaceDir,
      title: 'Use integer cents for currency',
      decidedBy: 'crew-architect',
      rationale: 'Avoid floating-point rounding bugs',
      impact: 'All invoice amounts stored as INTEGER',
    });

    const cp = service.createCheckpoint({
      workspacePath: workspaceDir,
      reason: 'quota_5h_safe_stop',
      completedSummary: 'Completed Phase 1-3 architecture and database schema.',
      keyDecisions: ['Use integer cents for currency'],
      resumeInstructions: 'Start Phase 6 backend implementation.',
    });
    assert.ok(cp.id.startsWith('cp-001-'));
    assert.ok(fs.existsSync(path.join(workspaceDir, '.ai-dev-crew', 'handoff-brief.md')));

    const quota = service.getQuotaStatus();
    assert.equal(quota.state.status, 'cooldown_paused');
    assert.equal(quota.state.safeStopCheckpointId, cp.id);

    const reset = service.configureQuota({ resetWindowNow: true });
    assert.equal(reset.state.status, 'ok');
  });

  it('creates custom agents, renames existing agents, writes agents/*.md, and protects core agents from deletion', () => {
    const pluginRoot = path.join(tmpRoot, 'plugin');
    fs.mkdirSync(path.join(pluginRoot, 'agents'), { recursive: true });
    fs.writeFileSync(
      path.join(pluginRoot, 'agents', 'crew-pixel.md'),
      '---\nname: crew-pixel\ndescription: "Pixel (UI/UX)"\nsubagent: true\nmainAgent: false\ntools: [read_file]\n---\n\n# Identity\nYou are **Pixel**, UI/UX Designer on the **AI Software Development Crew**, reporting to **Atlas**.\n',
    );

    const svc = new OrchestratorService(dataDir, pluginRoot);
    svc.initProject({
      workspacePath: workspaceDir,
      name: 'CustomCrewApp',
      idea: 'Test custom agents',
      projectType: 'fullstack-web',
    });

    // Create a brand new custom agent
    const custom = svc.createAgent({
      workspacePath: workspaceDir,
      name: 'Maya',
      role: 'AI/ML Engineer',
      team: 'custom',
      summary: 'Builds LLM evaluation pipelines and RAG retrieval.',
      tools: ['read_file', 'write_file', 'run_command'],
    });
    assert.equal(custom.id, 'crew-maya');
    assert.equal(custom.isCustom, true);
    assert.ok(fs.existsSync(path.join(pluginRoot, 'agents', 'crew-maya.md')));

    // Rename an existing core agent + load .md instructions file (keeps stable ID crew-pixel)
    const mdInstructionFile = path.join(tmpRoot, 'aria-rules.md');
    fs.writeFileSync(
      mdInstructionFile,
      '---\nname: aria-rules\n---\nAlways use 8px spacing grid and WCAG AAA contrast for buttons.\n',
      'utf8',
    );
    const renamed = svc.updateAgent({
      workspacePath: workspaceDir,
      agentId: 'crew-pixel',
      name: 'Aria',
      role: 'Lead Product Designer',
      instructionsFilePath: mdInstructionFile,
    });
    assert.equal(renamed.id, 'crew-pixel');
    assert.equal(renamed.name, 'Aria');
    assert.match(renamed.customInstructions || '', /8px spacing grid/);
    const pixelMd = fs.readFileSync(path.join(pluginRoot, 'agents', 'crew-pixel.md'), 'utf8');
    assert.match(pixelMd, /You are \*\*Aria\*\*, Lead Product Designer/);
    assert.match(pixelMd, /# Custom Specialist Instructions/);
    assert.match(pixelMd, /WCAG AAA contrast/);

    // Tasks can be assigned to the new custom agent
    const { task } = svc.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build RAG retriever',
      description: 'Vector index retrieval',
      assignedAgent: 'crew-maya',
    });
    assert.equal(task.assignedAgent, 'crew-maya');

    // Built-in core agents cannot be deleted, while custom agents can
    assert.throws(() => svc.deleteAgent('crew-pixel', workspaceDir), /cannot be deleted/);
    assert.equal(svc.deleteAgent('crew-maya', workspaceDir), true);
    assert.equal(fs.existsSync(path.join(pluginRoot, 'agents', 'crew-maya.md')), false);
  });

  it('tracks project-wise agent usage accurately across multiple workspaces', () => {
    const wsA = path.join(tmpRoot, 'proj-alpha');
    const wsB = path.join(tmpRoot, 'proj-beta');
    fs.mkdirSync(wsA, { recursive: true });
    fs.mkdirSync(wsB, { recursive: true });

    const service = new OrchestratorService(dataDir);

    // Project Alpha: backend API project using Sherlock, Data, and API
    service.initProject({
      workspacePath: wsA,
      name: 'AlphaAPI',
      idea: 'Headless billing microservice',
      projectType: 'backend-api',
    });
    service.selectTeam({
      workspacePath: wsA,
      activeAgentIds: ['crew-sherlock', 'crew-data', 'crew-api'],
    });
    const tA1 = service.createTask({
      workspacePath: wsA,
      phase: 2,
      title: 'Write API SRS',
      description: 'Requirements doc',
      assignedAgent: 'crew-sherlock',
    });
    service.updateTask({ workspacePath: wsA, taskId: tA1.task.id, status: 'completed' });
    const tA2 = service.createTask({
      workspacePath: wsA,
      phase: 6,
      title: 'Implement billing endpoints',
      description: 'REST endpoints',
      assignedAgent: 'crew-api',
    });
    service.updateTask({
      workspacePath: wsA,
      taskId: tA2.task.id,
      status: 'in_progress',
      progressPercent: 60,
    });
    service.postMessage({
      workspacePath: wsA,
      fromAgent: 'crew-atlas',
      toAgent: 'crew-api',
      subject: 'Endpoint spec',
      body: 'Use idempotency keys',
      kind: 'delegation',
    });

    // Project Beta: frontend UI project using Pixel and Frontend
    service.initProject({
      workspacePath: wsB,
      name: 'BetaPortal',
      idea: 'Analytics UI portal',
      projectType: 'frontend-spa',
    });
    service.selectTeam({
      workspacePath: wsB,
      activeAgentIds: ['crew-pixel', 'crew-frontend'],
    });
    const tB1 = service.createTask({
      workspacePath: wsB,
      phase: 4,
      title: 'Design system tokens',
      description: 'Theme tokens',
      assignedAgent: 'crew-pixel',
    });
    service.updateTask({ workspacePath: wsB, taskId: tB1.task.id, status: 'completed' });

    const allUsage = service.getProjectAgentUsage();
    assert.equal(allUsage.length, 2);

    const alpha = allUsage.find((p) => p.projectName === 'AlphaAPI');
    const beta = allUsage.find((p) => p.projectName === 'BetaPortal');
    assert.ok(alpha);
    assert.ok(beta);

    assert.equal(alpha.totalTasks, 2);
    assert.equal(alpha.completedTasks, 1);
    assert.equal(alpha.activeAgentsCount, 4); // Atlas + Sherlock + Data + API
    const alphaApi = alpha.agentUsage.find((a) => a.agentId === 'crew-api');
    const alphaPixel = alpha.agentUsage.find((a) => a.agentId === 'crew-pixel');
    assert.ok(alphaApi);
    assert.ok(alphaPixel);
    assert.equal(alphaApi.usedInProject, true);
    assert.equal(alphaApi.status, 'working');
    assert.equal(alphaApi.assignedTasks, 1);
    assert.equal(alphaApi.inProgressTasks, 1);
    assert.equal(alphaApi.workloadSharePercent, 50);
    assert.deepEqual(alphaApi.phasesUsed, [6]);
    assert.ok(alphaApi.messagesCount >= 1);
    assert.equal(alphaPixel.usedInProject, false);

    // activeOnly filter returns only agents used in that project
    const betaActiveOnly = service.getProjectAgentUsage({ workspacePath: wsB, activeOnly: true });
    assert.equal(betaActiveOnly.length, 1);
    const betaAgentIds = betaActiveOnly[0].agentUsage.map((a) => a.agentId);
    assert.ok(betaAgentIds.includes('crew-atlas'));
    assert.ok(betaAgentIds.includes('crew-pixel'));
    assert.ok(betaAgentIds.includes('crew-frontend'));
    assert.equal(betaAgentIds.includes('crew-data'), false);

    // Dashboard snapshot automatically includes projectUsage for all projects
    const snapshot = service.getDashboardSnapshot(wsA);
    assert.equal(snapshot.projectUsage?.length, 2);
  });

  it('tracks crew-security adversarial PASS/REJECT verdicts and enforces review gate on setPhase', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'GateApp',
      idea: 'Test phase review gating',
      projectType: 'backend-api',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-api', 'crew-tester', 'crew-security'],
    });
    // Small project (4 active agents) -> reviewerPhases = [6, 7], so moving to Phase 6 is allowed
    const p6 = service.setPhase({ workspacePath: workspaceDir, phase: 6 });
    assert.equal(p6.currentPhase, 6);

    const { task } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement billing endpoint',
      description: 'Add POST /api/billing',
      assignedAgent: 'crew-api',
    });

    // Attempting to advance Phase 6 -> Phase 7 without crew-security PASS MUST throw
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 7 }),
      /crew-security has not recorded a PASS verdict for Phase 6/,
    );

    // Record REJECT verdict (attempt #1) -> updates phaseReviews & task.reviewVerdict, still blocks setPhase
    const rej = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: task.id,
      verdict: 'REJECT',
      ownerAgent: 'crew-api',
      findingsCount: 2,
      edgeCasesTested: ['null payload', 'duplicate idempotency key', 'missing JWT'],
      summary: 'Missing auth check at src/routes/billing.ts#L42',
    });
    assert.equal(rej.review.verdict, 'REJECT');
    assert.equal(rej.review.attempts, 1);
    assert.equal(rej.task?.reviewVerdict, 'REJECT');
    assert.equal(rej.escalatedToUser, false);
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 7 }),
      /current: REJECT/,
    );

    // Record PASS verdict (attempt #2) -> unlocks Phase 7 transition
    const pass = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: task.id,
      verdict: 'PASS',
      ownerAgent: 'crew-api',
      findingsCount: 0,
      edgeCasesTested: ['null payload', 'duplicate idempotency key', 'missing JWT'],
      summary: 'All 3 edge cases held; zero real defects.',
    });
    assert.equal(pass.review.verdict, 'PASS');
    assert.equal(pass.review.attempts, 2);
    assert.equal(pass.task?.reviewVerdict, 'PASS');

    const p7 = service.setPhase({ workspacePath: workspaceDir, phase: 7 });
    assert.equal(p7.currentPhase, 7);
    assert.equal(p7.phaseReviews?.['6']?.verdict, 'PASS');
  });

  it('auto-sizes micro/small projects to skip unnecessary phases and supports mid-project workflow upgrades', () => {
    const wsMicro = path.join(tmpRoot, 'ws-micro');
    const wsSmall = path.join(tmpRoot, 'ws-small');
    fs.mkdirSync(wsMicro, { recursive: true });
    fs.mkdirSync(wsSmall, { recursive: true });

    // 1. Micro project skips P1-P5 & P8-P9 and starts directly at Phase 6
    const microProj = service.initProject({
      workspacePath: wsMicro,
      name: 'HotfixParser',
      idea: 'Quick bugfix for empty CSV row handling',
      projectType: 'bugfix',
    });
    assert.equal(microProj.workflowProfile, 'micro');
    assert.equal(microProj.currentPhase, 6);
    assert.equal(microProj.phaseStatus['1'], 'skipped');
    assert.equal(microProj.phaseStatus['5'], 'skipped');
    assert.equal(microProj.phaseStatus['6'], 'in_progress');
    assert.equal(microProj.phaseStatus['7'], 'pending');
    assert.equal(microProj.phaseStatus['9'], 'skipped');

    // 2. Small project starts at Phase 2 (1-page spec) and skips P1, P3-P5, P8-P9
    const smallProj = service.initProject({
      workspacePath: wsSmall,
      name: 'MiniLanding',
      idea: 'Responsive marketing landing page for indie app',
      projectType: 'landing-page',
    });
    assert.equal(smallProj.workflowProfile, 'small');
    assert.equal(smallProj.currentPhase, 2);
    assert.equal(smallProj.phaseStatus['1'], 'skipped');
    assert.equal(smallProj.phaseStatus['2'], 'in_progress');
    assert.equal(smallProj.phaseStatus['3'], 'skipped');
    assert.equal(smallProj.phaseStatus['6'], 'pending');
    assert.equal(smallProj.phaseStatus['7'], 'pending');

    // Complete Phase 2 by advancing to Phase 6
    const atP6 = service.setPhase({ workspacePath: wsSmall, phase: 6 });
    assert.equal(atP6.phaseStatus['2'], 'completed');
    assert.equal(atP6.currentPhase, 6);

    // 3. Upgrade mid-project from small -> standard: preserves completed P2, un-skips P3/P4/P8/P9
    const upgraded = service.setWorkflowProfile({
      workspacePath: wsSmall,
      workflowProfile: 'standard',
    });
    assert.equal(upgraded.workflowProfile, 'standard');
    assert.equal(upgraded.phaseStatus['2'], 'completed');
    assert.equal(upgraded.phaseStatus['3'], 'pending');
    assert.equal(upgraded.phaseStatus['4'], 'pending');
    assert.equal(upgraded.phaseStatus['5'], 'skipped');
    assert.equal(upgraded.phaseStatus['8'], 'pending');
    assert.equal(upgraded.phaseStatus['9'], 'pending');
  });

  it('creates a fresh isolated context window per project with per-agent token estimates and zero cross-project leakage', () => {
    const wsA = path.join(tmpRoot, 'iso-proj-a');
    const wsB = path.join(tmpRoot, 'iso-proj-b');
    fs.mkdirSync(wsA, { recursive: true });
    fs.mkdirSync(wsB, { recursive: true });

    service.initProject({
      workspacePath: wsA,
      name: 'ProjectAlpha',
      idea: 'Full-stack SaaS billing app',
      projectType: 'fullstack-web',
    });
    const tA = service.createTask({
      workspacePath: wsA,
      phase: 6,
      title: 'Build invoice UI card',
      description: 'Create responsive card component',
      assignedAgent: 'crew-frontend',
    });
    service.updateTask({
      workspacePath: wsA,
      taskId: tA.task.id,
      status: 'completed',
      resultSummary: 'Built card component with tests.',
    });

    // Initialize a brand-new Project B in a separate workspace
    service.initProject({
      workspacePath: wsB,
      name: 'ProjectBeta',
      idea: 'Landing page portfolio',
      projectType: 'landing-page',
    });

    const snapA = service.getDashboardSnapshot(wsA);
    const snapB = service.getDashboardSnapshot(wsB);

    // Project A's crew-frontend should have non-zero estimated tokens & 1M Hydrogen window
    const feA = snapA.project?.agents['crew-frontend'];
    assert.ok((feA?.estimatedTokensUsed ?? 0) > 0);
    assert.equal(feA?.contextWindowTokens, 1_000_000);

    // Project B starts completely fresh: contextHealth 0% and crew-frontend at 0 tokens (zero leakage from Project A)
    assert.equal(snapB.contextHealth.estimatedPercent, 0);
    assert.equal(snapB.contextHealth.stepCount, 0);
    assert.equal(snapB.contextHealth.transcriptBytes, 0);
    assert.equal(snapB.project?.agents['crew-frontend']?.estimatedTokensUsed, 0);
    assert.equal(snapB.project?.agents['crew-atlas']?.contextWindowTokens, 200_000);
  });

  it('compacts an agent context window by writing a compact brief, clearing session ID, and checkpointing Atlas', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'CompactDemo',
      idea: 'Full-stack SaaS CRM',
      projectType: 'fullstack-web',
    });
    const tFe = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build contacts table',
      description: 'Paginated contacts table with filter and export',
      assignedAgent: 'crew-frontend',
    });
    service.updateTask({
      workspacePath: workspaceDir,
      taskId: tFe.task.id,
      status: 'completed',
      conversationId: 'conv-fe-old-session',
      resultSummary: 'Implemented ContactsTable with pagination and unit tests.',
    });

    const beforeFe = service.getDashboardSnapshot(workspaceDir).project?.agents['crew-frontend'];
    assert.ok((beforeFe?.estimatedTokensUsed ?? 0) > 1000);
    assert.equal(beforeFe?.lastConversationId, 'conv-fe-old-session');

    // Compact specialist subagent -> shrinks token estimate, clears lastConversationId, persists compact note
    const feCompact = service.compactAgentContext({
      workspacePath: workspaceDir,
      agentId: 'crew-frontend',
    });
    assert.equal(feCompact.isCoordinator, false);
    assert.equal(feCompact.checkpointId, null);
    assert.ok(feCompact.compactedTokens < feCompact.previousTokens);
    assert.ok(fs.existsSync(feCompact.notePath));

    const afterFe = service.getDashboardSnapshot(workspaceDir).project?.agents['crew-frontend'];
    assert.equal(afterFe?.lastConversationId, null);
    assert.ok(afterFe?.compactedAt);
    assert.equal(afterFe?.estimatedTokensUsed, feCompact.compactedTokens);

    // Compact Atlas coordinator -> also saves a verified checkpoint & resets contextHealth
    const atlasCompact = service.compactAgentContext({
      workspacePath: workspaceDir,
      agentId: 'crew-atlas',
    });
    assert.equal(atlasCompact.isCoordinator, true);
    assert.ok(atlasCompact.checkpointId && atlasCompact.checkpointId.startsWith('cp-'));
    const afterSnap = service.getDashboardSnapshot(workspaceDir);
    assert.equal(afterSnap.contextHealth.stepCount, 0);
    assert.equal(afterSnap.contextHealth.transcriptBytes, 0);
  });

  it('starts a new project workspace cleanly, builds Atlas kickoff prompt, and links a fresh conversation', async () => {
    const freshWs = path.join(tmpRoot, 'new-launcher-project');
    assert.equal(fs.existsSync(freshWs), false);

    const launch = await service.startNewProject({
      name: 'InvoiceFlow',
      idea: 'Build a lightweight freelance invoice tracker with SQLite',
      projectType: 'fullstack-web',
      workflowProfile: 'small',
      workspacePath: freshWs,
      launchViaLanguageServer: false,
    });

    assert.equal(fs.existsSync(freshWs), true);
    assert.equal(launch.project.name, 'InvoiceFlow');
    assert.equal(launch.project.workflowProfile, 'small');
    assert.equal(launch.launchedVia, 'manual');
    assert.ok(launch.kickoffPrompt.includes('InvoiceFlow'));
    assert.ok(launch.kickoffPrompt.includes(path.resolve(freshWs)));
    assert.ok(launch.kickoffPrompt.includes('atlas-orchestrator'));

    const linked = service.linkProjectConversation(launch.workspacePath, 'conv-new-fresh-999');
    assert.equal(linked, true);

    const snap = service.getDashboardSnapshot(launch.workspacePath);
    assert.equal(snap.contextHealth.conversationId, 'conv-new-fresh-999');
    assert.equal(snap.contextHealth.estimatedPercent, 0);
    assert.equal(snap.project?.agents['crew-atlas']?.lastConversationId, 'conv-new-fresh-999');
    assert.ok(snap.defaultProjectsRoot && snap.defaultProjectsRoot.length > 0);

    await assert.rejects(
      () => service.startNewProject({ name: '   ', idea: 'Missing name' }),
      /Project name is required/,
    );
  });

  it('builds safe OS-native folder picker commands without shell interpolation', () => {
    const existing = resolveInitialPickerDirectory(workspaceDir);
    assert.equal(existing, path.resolve(workspaceDir));

    const missingChild = resolveInitialPickerDirectory(path.join(workspaceDir, 'non-existent-sub'));
    assert.equal(missingChild, path.resolve(workspaceDir));

    const trickyPath = "C:\\Users\\O'Neil\\$(whoami)";
    const winSpec = buildFolderPickerSpec('win32', trickyPath, 'Pick "Folder"');
    assert.equal(winSpec.command, 'powershell.exe');
    assert.equal(winSpec.env?.HELION_PICKER_INIT_DIR, trickyPath);
    assert.equal(winSpec.env?.HELION_PICKER_TITLE, 'Pick "Folder"');
    assert.equal(winSpec.args.join(' ').includes('$(whoami)'), false);

    const macSpec = buildFolderPickerSpec('darwin', '/tmp/test', 'Pick Folder');
    assert.equal(macSpec.command, 'osascript');
    assert.equal(macSpec.args[2], '/tmp/test');

    const linuxSpec = buildFolderPickerSpec('linux', '/tmp/test', 'Pick Folder');
    assert.equal(linuxSpec.command, 'zenity');
    assert.ok(linuxSpec.args.includes('--directory'));
  });

  it('evaluates latest gate decision in hasApprovedGate and filters checkApproval pending strictly by phase (C1)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'ApprovalLatestApp',
      idea: 'Verify latest approval gate status and phase-filtered pending queries',
      projectType: 'backend-api',
    });

    const engine = new ApprovalEngine(new WorkspaceStore(workspaceDir));

    const first = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'production_deployment',
      phase: 8,
      requestedBy: 'crew-devops',
      action: 'Deploy release v1',
      rationale: 'QA passed',
      expectedImpact: 'Updates production deployment',
    });
    service.resolveApproval({
      workspacePath: workspaceDir,
      approvalId: first.id,
      decision: 'approved',
    });

    assert.equal(engine.hasApprovedGate('production_deployment', 8), true);
    assert.equal(service.checkApproval(workspaceDir, 'production_deployment', 8).approved, true);

    // Newer pending request of the same gateType invalidates stale approval
    const newerPending = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'production_deployment',
      phase: 8,
      requestedBy: 'crew-devops',
      action: 'Deploy release v2',
      rationale: 'Hotfix rollout',
      expectedImpact: 'Replaces production release',
    });
    assert.equal(engine.hasApprovedGate('production_deployment', 8), false);
    assert.equal(service.checkApproval(workspaceDir, 'production_deployment', 8).approved, false);

    // Rejecting the newer request keeps hasApprovedGate === false
    service.resolveApproval({
      workspacePath: workspaceDir,
      approvalId: newerPending.id,
      decision: 'rejected',
      userComment: 'Wait for load test',
    });
    assert.equal(engine.hasApprovedGate('production_deployment', 8), false);
    assert.equal(service.checkApproval(workspaceDir, 'production_deployment', 8).approved, false);

    // checkApproval filters pending strictly by phase
    const pendingP6 = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'production_deployment',
      phase: 6,
      requestedBy: 'crew-devops',
      action: 'Staging preview',
      rationale: 'Phase 6 preview',
      expectedImpact: 'Preview deploy',
    });
    const pendingP8 = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'production_deployment',
      phase: 8,
      requestedBy: 'crew-devops',
      action: 'Prod release v3',
      rationale: 'Phase 8 release',
      expectedImpact: 'Production deploy',
    });

    const checkP6 = service.checkApproval(workspaceDir, 'production_deployment', 6);
    assert.deepEqual(
      checkP6.pending.map((p) => p.id),
      [pendingP6.id],
    );

    const checkP8 = service.checkApproval(workspaceDir, 'production_deployment', 8);
    assert.deepEqual(
      checkP8.pending.map((p) => p.id),
      [pendingP8.id],
    );

    const checkP3 = service.checkApproval(workspaceDir, 'production_deployment', 3);
    assert.equal(checkP3.pending.length, 0);
  });

  it('enforces reviewer skipPhases guards, rejects coder self-approval, tracks multi-batch rejections, and resets rolled-back phases (C2)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'ReviewHardeningApp',
      idea: 'Verify review gate bypass guards, multi-batch rejection accounting, and phase rollback',
      projectType: 'backend-api',
      workflowProfile: 'standard',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-api', 'crew-tester', 'crew-security'],
    });

    // Advance to Phase 6 (standard workflow: P2 completed, P6 in_progress; reviewerPhases includes 6 and 7)
    const atP6 = service.setPhase({ workspacePath: workspaceDir, phase: 6 });
    assert.equal(atP6.currentPhase, 6);
    assert.equal(atP6.phaseStatus['2'], 'completed');

    // Cannot skip required reviewer Phase 6 without bypassReviewGate
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 7, skipPhases: [6] }),
      /Cannot skip required reviewer Phase 6/,
    );

    // Cannot skip target input.phase
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 7, skipPhases: [7] }),
      /cannot skip target Phase 7/,
    );

    // Cannot skip an already completed phase
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 6, skipPhases: [2] }),
      /Phase 2 is already completed and cannot be skipped/,
    );

    // Self-approval from a coder agent is rejected
    assert.throws(
      () =>
        service.recordReviewVerdict({
          workspacePath: workspaceDir,
          phase: 6,
          verdict: 'PASS',
          reviewerAgent: 'crew-api',
          summary: 'Self-approved by coder',
        }),
      /Unauthorized reviewer.*only crew-security/,
    );

    // Multi-batch Phase 6: Batch 1 PASS + Batch 2 PASS + Batch 3 REJECT + Batch 4 PASS
    const b1 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Batch 1 auth models',
      description: 'Auth schema and models',
      assignedAgent: 'crew-api',
    });
    const b2 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Batch 2 auth routes',
      description: 'Login and token endpoints',
      assignedAgent: 'crew-api',
    });
    const b3 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Batch 3 billing webhook',
      description: 'Stripe webhook handler',
      assignedAgent: 'crew-api',
    });
    const b4 = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Batch 4 audit export',
      description: 'Audit CSV endpoint',
      assignedAgent: 'crew-api',
    });

    // Mark Batch 3 completed prior to review so we can verify REJECT reverts it to in_progress
    service.updateTask({
      workspacePath: workspaceDir,
      taskId: b3.task.id,
      status: 'completed',
      progressPercent: 100,
      resultSummary: 'Implemented webhook handler',
    });

    service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: b1.task.id,
      verdict: 'PASS',
      ownerAgent: 'crew-api',
      summary: 'Batch 1 clean',
    });
    service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: b2.task.id,
      verdict: 'PASS',
      ownerAgent: 'crew-api',
      summary: 'Batch 2 clean',
    });

    const rejB3 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: b3.task.id,
      verdict: 'REJECT',
      ownerAgent: 'crew-api',
      findingsCount: 1,
      summary: 'Missing webhook signature verification',
    });
    assert.equal(rejB3.review.attempts, 3);
    assert.equal(rejB3.review.rejectionCount, 1);
    assert.equal(rejB3.escalatedToUser, false);
    assert.equal(rejB3.task?.status, 'in_progress');
    assert.equal(rejB3.task?.reviewVerdict, 'REJECT');

    // Even if Batch 4 gets PASS, Phase 7 stays blocked while Batch 3 still has reviewVerdict === 'REJECT'
    const passB4 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: b4.task.id,
      verdict: 'PASS',
      ownerAgent: 'crew-api',
      summary: 'Batch 4 clean',
    });
    assert.equal(passB4.review.verdict, 'REJECT');
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 7 }),
      /REJECT/,
    );

    // Resolving Batch 3 with PASS unlocks Phase 7
    const passB3 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: b3.task.id,
      verdict: 'PASS',
      ownerAgent: 'crew-api',
      summary: 'Webhook signature verification fixed',
    });
    assert.equal(passB3.review.verdict, 'PASS');

    const atP7 = service.setPhase({ workspacePath: workspaceDir, phase: 7 });
    assert.equal(atP7.currentPhase, 7);
    assert.equal(atP7.phaseStatus['7'], 'in_progress');

    // Backward phase rollback resets rolled-back 'in_progress' phase to 'pending'
    const rolledBack = service.setPhase({ workspacePath: workspaceDir, phase: 6 });
    assert.equal(rolledBack.currentPhase, 6);
    assert.equal(rolledBack.phaseStatus['6'], 'in_progress');
    assert.equal(rolledBack.phaseStatus['7'], 'pending');

    // Cross-phase task verdict tamper must be rejected
    assert.throws(
      () =>
        service.recordReviewVerdict({
          workspacePath: workspaceDir,
          phase: 7,
          taskId: b3.task.id,
          verdict: 'PASS',
          summary: 'Attempting to pass Phase 7 using Phase 6 task',
        }),
      /belongs to Phase 6, not Phase 7/,
    );
  });

  it('supports controlled Contract Change Request (CCR) lifecycle without breaking Test-First TDD (Batch 1 #1)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'CcrFlowApp',
      idea: 'Verify controlled contract amendment flow',
      projectType: 'backend-api',
      workflowProfile: 'standard',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-architect', 'crew-api', 'crew-tester', 'crew-security'],
    });
    service.setPhase({ workspacePath: workspaceDir, phase: 6 });

    const { task } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement OAuth PKCE callback route',
      description: 'Add GET /api/auth/callback',
      assignedAgent: 'crew-api',
      ownedFiles: ['src/routes/auth.ts'],
    });
    service.updateTask({ workspacePath: workspaceDir, taskId: task.id, status: 'in_progress' });

    // 1. Coder raises CCR -> task becomes blocked, CCR persisted as pending
    const requested = service.requestContractChange({
      workspacePath: workspaceDir,
      taskId: task.id,
      requestedBy: 'crew-api',
      contractTarget: 'src/routes/auth.ts#handleOAuthCallback',
      currentContract: 'handleOAuthCallback(code: string): Promise<Session>',
      proposedContract: 'handleOAuthCallback(code: string, codeVerifier: string): Promise<Session>',
      reason: 'OAuth provider enforces PKCE code_verifier on token exchange.',
    });
    assert.equal(requested.ccr.status, 'pending');
    assert.equal(requested.task.status, 'blocked');
    assert.match(requested.task.lastError ?? '', new RegExp(requested.ccr.id));

    // 2. Architect approves contract update -> task remains blocked until Tester proves True Red
    const approved = service.resolveContractChange({
      workspacePath: workspaceDir,
      ccrId: requested.ccr.id,
      status: 'approved',
      resolvedBy: 'crew-architect',
      architectNotes: 'Updated docs/03-architecture.md Contract Table with codeVerifier parameter.',
    });
    assert.equal(approved.ccr.status, 'approved');
    assert.equal(approved.task.status, 'blocked');

    // 3. Cannot mark CCR applied without redRunVerified=true
    assert.throws(
      () =>
        service.resolveContractChange({
          workspacePath: workspaceDir,
          ccrId: requested.ccr.id,
          status: 'applied',
          resolvedBy: 'crew-tester',
          redRunVerified: false,
        }),
      /redRunVerified=true/,
    );

    // 4. Tester updates tests + proves True Red -> task automatically unblocks back to pending
    const applied = service.resolveContractChange({
      workspacePath: workspaceDir,
      ccrId: requested.ccr.id,
      status: 'applied',
      resolvedBy: 'crew-tester',
      testerNotes: 'Updated tests/auth.test.ts and verified True Red failure for missing codeVerifier.',
      redRunVerified: true,
    });
    assert.equal(applied.ccr.status, 'applied');
    assert.equal(applied.ccr.redRunVerified, true);
    assert.equal(applied.task.status, 'pending');

    // 5. Finalized CCR cannot be mutated again, and snapshot exposes CCR records
    assert.throws(
      () =>
        service.resolveContractChange({
          workspacePath: workspaceDir,
          ccrId: requested.ccr.id,
          status: 'rejected',
        }),
      /already finalized/i,
    );
    const snap = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snap.contractChanges?.length, 1);
    assert.equal(snap.contractChanges?.[0]?.status, 'applied');
    assert.match(snap.decisionsMarkdown, /Contract Change/i);
  });

  it('enforces 3-strike REJECT circuit breaker with automatic model-tier escalation and hard human pause (Batch 1 #2)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'CircuitBreakerApp',
      idea: 'Verify 3-strike REJECT circuit breaker and auto model escalation',
      projectType: 'backend-api',
      workflowProfile: 'standard',
    });
    service.setTokenOptimizationSettings({ mode: 'balanced', modelRouting: 'task_adaptive' });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-api', 'crew-tester', 'crew-security'],
    });
    service.setPhase({ workspacePath: workspaceDir, phase: 6 });

    const { task } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement invoice list route',
      description: 'Add GET /api/invoices',
      assignedAgent: 'crew-api',
      complexity: 'standard',
    });
    assert.equal(task.recommendedModel, 'flash');

    // Rejection #1 -> retry_same_model (no model tier jump yet)
    const r1 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: task.id,
      verdict: 'REJECT',
      ownerAgent: 'crew-api',
      summary: 'Missing pagination limit cap at src/routes/invoices.ts#L18',
    });
    assert.equal(r1.circuitBreakerAction, 'retry_same_model');
    assert.equal(r1.escalatedToUser, false);
    assert.equal(r1.task?.recommendedModel, 'flash');
    assert.equal(r1.escalationApproval, null);

    // Rejection #2 -> escalate_model_tier (auto-bumps complexity and upgrades off flash)
    const r2 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: task.id,
      verdict: 'REJECT',
      ownerAgent: 'crew-api',
      summary: 'Cursor pagination still breaks on duplicate timestamps at src/routes/invoices.ts#L22',
    });
    assert.equal(r2.circuitBreakerAction, 'escalate_model_tier');
    assert.equal(r2.escalatedToUser, false);
    assert.equal(r2.task?.complexity, 'complex');
    assert.notEqual(r2.task?.recommendedModel, 'flash');
    assert.notEqual(r2.task?.recommendedModel, 'flash_lite');
    assert.equal(r2.review.escalatedModelTier, r2.task?.recommendedModel);

    // Rejection #3 -> hard_pause_human_escalation (blocks task, creates pending approval, pauses project)
    const r3 = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: task.id,
      verdict: 'REJECT',
      ownerAgent: 'crew-api',
      summary: 'Third rejection: race condition persists in invoice cursor query.',
    });
    assert.equal(r3.circuitBreakerAction, 'hard_pause_human_escalation');
    assert.equal(r3.escalatedToUser, true);
    assert.equal(r3.task?.status, 'blocked');
    assert.ok(r3.escalationApproval);
    assert.equal(r3.escalationApproval?.gateType, 'review_escalation');
    assert.equal(r3.escalationApproval?.status, 'pending');

    const snap = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snap.project?.status, 'waiting_approval');
  });

  it('enforces parallel file ownership locks in ready-task scheduling and Phase 7 live runtime checks (Batch 1 #4)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'FileLockApp',
      idea: 'Verify parallel file ownership locks and Phase 7 live runtime check gate',
      projectType: 'fullstack-web',
      workflowProfile: 'standard',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-api', 'crew-frontend', 'crew-data', 'crew-tester', 'crew-security'],
    });
    service.setPhase({ workspacePath: workspaceDir, phase: 6 });

    const tApi = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build API routes and add deps',
      description: 'Add API routes',
      assignedAgent: 'crew-api',
      priority: 'high',
      ownedFiles: ['src/api/*', 'package.json'],
    }).task;
    const tUi = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build frontend views and add UI deps',
      description: 'Add UI components',
      assignedAgent: 'crew-frontend',
      priority: 'medium',
      ownedFiles: ['src/ui/*', 'package.json'],
    }).task;
    const tDb = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Build database migrations',
      description: 'Add Prisma migrations',
      assignedAgent: 'crew-data',
      priority: 'medium',
      ownedFiles: ['prisma/migrations/*'],
    }).task;

    // tApi & tDb are conflict-free in parallel, while tUi conflicts with tApi on package.json -> deferred
    const ready1 = service.getReadyTasks(workspaceDir, 6);
    assert.deepEqual(
      ready1.readyTasks.map((t) => t.id),
      [tApi.id, tDb.id],
    );
    assert.equal(ready1.deferredByFileLock.length, 1);
    assert.equal(ready1.deferredByFileLock[0]?.taskId, tUi.id);
    assert.equal(ready1.deferredByFileLock[0]?.conflictingTaskId, tApi.id);
    assert.ok(ready1.deferredByFileLock[0]?.conflictingFiles.includes('package.json'));

    // While tApi is in_progress, tUi remains locked out of readyTasks
    service.updateTask({ workspacePath: workspaceDir, taskId: tApi.id, status: 'in_progress' });
    const ready2 = service.getReadyTasks(workspaceDir, 6);
    assert.deepEqual(
      ready2.readyTasks.map((t) => t.id),
      [tDb.id],
    );
    assert.equal(ready2.deferredByFileLock.some((d) => d.taskId === tUi.id), true);

    // Completing tApi releases package.json lock -> tUi becomes ready
    service.updateTask({ workspacePath: workspaceDir, taskId: tApi.id, status: 'completed' });
    const ready3 = service.getReadyTasks(workspaceDir, 6);
    assert.equal(ready3.readyTasks.some((t) => t.id === tUi.id), true);
    assert.equal(ready3.deferredByFileLock.length, 0);

    // Pass Phase 6 and advance to Phase 7
    service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 6,
      verdict: 'PASS',
      summary: 'Phase 6 code review clean',
    });
    service.setPhase({ workspacePath: workspaceDir, phase: 7 });

    // Phase 7 PASS MUST fail if live runtime verification explicitly failed (runtimeCheckVerified=false)
    assert.throws(
      () =>
        service.recordReviewVerdict({
          workspacePath: workspaceDir,
          phase: 7,
          verdict: 'PASS',
          summary: 'Unit tests pass but runtime server failed to boot',
          runtimeCheckVerified: false,
          runtimeCheckNotes: 'Server crashed on startup with EADDRINUSE',
        }),
      /runtimeCheckVerified=false/,
    );

    // Recording Phase 7 PASS with verified live runtime check succeeds and persists notes
    const p7Pass = service.recordReviewVerdict({
      workspacePath: workspaceDir,
      phase: 7,
      verdict: 'PASS',
      summary: 'All unit/integration/E2E suites and live runtime checks passed.',
      runtimeCheckVerified: true,
      runtimeCheckNotes: 'Server booted on :3001, Playwright smoke check 0 console errors.',
    });
    assert.equal(p7Pass.review.verdict, 'PASS');
    assert.equal(p7Pass.review.runtimeCheckVerified, true);
    assert.match(p7Pass.review.runtimeCheckNotes ?? '', /Playwright smoke check/);
  });

  it('audits Phase 6A Test-First suites before Phase 6B to catch bad/mock-abusing tests (Batch 2 #3)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'TestAuditApp',
      idea: 'Verify Phase 6A.5 Test Spec Audit gate',
      projectType: 'backend-api',
      workflowProfile: 'standard',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-architect', 'crew-api', 'crew-tester', 'crew-security'],
    });
    service.setPhase({ workspacePath: workspaceDir, phase: 6 });

    const { task: testTask } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Write Phase 6A auth tests',
      description: 'Author True Red unit & integration tests for auth',
      assignedAgent: 'crew-tester',
      ownedFiles: ['tests/auth.test.ts'],
    });
    service.updateTask({ workspacePath: workspaceDir, taskId: testTask.id, status: 'completed' });

    // Tester or Coder cannot self-audit their own test spec
    assert.throws(
      () =>
        service.recordTestSpecAudit({
          workspacePath: workspaceDir,
          phase: 6,
          taskId: testTask.id,
          auditedBy: 'crew-tester',
          testFiles: ['tests/auth.test.ts'],
          verdict: 'PASS',
          acceptanceCriteriaCovered: true,
          mockAbuseDetected: false,
          brittleInternalAssertions: false,
          summary: 'Self-audit attempt',
        }),
      /only crew-architect or crew-security/i,
    );

    // Cannot PASS an audit when mock abuse or missing acceptance criteria is flagged
    assert.throws(
      () =>
        service.recordTestSpecAudit({
          workspacePath: workspaceDir,
          phase: 6,
          taskId: testTask.id,
          auditedBy: 'crew-architect',
          testFiles: ['tests/auth.test.ts'],
          verdict: 'PASS',
          acceptanceCriteriaCovered: true,
          mockAbuseDetected: true,
          brittleInternalAssertions: false,
          summary: 'Mocked DB and auth middleware instead of testing real contract',
        }),
      /mockAbuseDetected/i,
    );

    // Architect rejects bad test suite -> re-opens tester task with findings
    const rej = service.recordTestSpecAudit({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: testTask.id,
      auditedBy: 'crew-architect',
      testFiles: ['tests/auth.test.ts'],
      verdict: 'REJECT',
      acceptanceCriteriaCovered: false,
      mockAbuseDetected: true,
      brittleInternalAssertions: true,
      findings: ['Asserts private _hashToken helper instead of public login() contract'],
      summary: 'Replace private internal mocks with real public contract assertions.',
    });
    assert.equal(rej.audit.verdict, 'REJECT');
    assert.equal(rej.task?.status, 'in_progress');
    assert.match(rej.task?.lastError ?? '', /Test Spec Audit REJECT/);

    // Security approves rewritten test suite -> persisted in snapshot.testAudits
    const pass = service.recordTestSpecAudit({
      workspacePath: workspaceDir,
      phase: 6,
      taskId: testTask.id,
      auditedBy: 'crew-security',
      testFiles: ['tests/auth.test.ts'],
      verdict: 'PASS',
      acceptanceCriteriaCovered: true,
      mockAbuseDetected: false,
      brittleInternalAssertions: false,
      summary: 'Tests exercise real auth contract and cover all 4 acceptance criteria.',
    });
    assert.equal(pass.audit.verdict, 'PASS');
    const snap = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snap.testAudits?.length, 2);
    assert.equal(snap.testAudits?.[1]?.verdict, 'PASS');
  });

  it('auto-detects brownfield repositories at initProject and records Phase 0 Repo Recon (Batch 2 #5)', () => {
    const wsGreen = path.join(tmpRoot, 'ws-greenfield');
    const wsBrown = path.join(tmpRoot, 'ws-brownfield');
    fs.mkdirSync(wsGreen, { recursive: true });
    fs.mkdirSync(path.join(wsBrown, 'src', 'middleware'), { recursive: true });
    fs.mkdirSync(path.join(wsBrown, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(wsBrown, 'package.json'),
      JSON.stringify({
        name: 'existing-saas',
        dependencies: { express: '^4.19.0', prisma: '^5.0.0' },
        devDependencies: { typescript: '^5.6.0', vitest: '^2.0.0' },
      }),
      'utf8',
    );
    fs.writeFileSync(path.join(wsBrown, 'tsconfig.json'), '{}', 'utf8');
    fs.writeFileSync(path.join(wsBrown, 'src', 'middleware', 'auth.ts'), 'export const auth = () => {};', 'utf8');
    fs.writeFileSync(path.join(wsBrown, 'tests', 'auth.test.ts'), 'export {};', 'utf8');

    const green = service.initProject({
      workspacePath: wsGreen,
      name: 'BrandNewApp',
      idea: 'Build a brand new full-stack app',
      projectType: 'fullstack-web',
    });
    assert.equal(green.projectMode, 'greenfield');
    assert.equal(green.repoRecon?.reconCompleted, true);

    const brown = service.initProject({
      workspacePath: wsBrown,
      name: 'LegacySaasFeature',
      idea: 'Add billing webhooks to existing SaaS API',
      projectType: 'backend-api',
    });
    assert.equal(brown.projectMode, 'brownfield');
    assert.equal(brown.repoRecon?.reconCompleted, false);
    assert.ok(brown.repoRecon?.detectedManifests.includes('package.json'));
    assert.ok(brown.repoRecon?.detectedStacks.includes('typescript'));
    assert.ok(brown.repoRecon?.sourceDirs.includes('src'));

    const kickoff = service.buildProjectKickoffPrompt(brown);
    assert.match(kickoff, /Phase 0/i);
    assert.match(kickoff, /00-repo-recon\.md/i);

    const updated = service.recordRepoRecon({
      workspacePath: wsBrown,
      reconDocPath: 'docs/00-repo-recon.md',
      conventionsNotes: 'Uses Express Router + src/middleware/auth.ts JWT guard + Prisma client singleton.',
      blastRadiusNotes: 'Touches src/routes/billing.ts and prisma/schema.prisma only.',
    });
    assert.equal(updated.repoRecon?.reconCompleted, true);
    assert.equal(updated.repoRecon?.reconDocPath, 'docs/00-repo-recon.md');
    assert.match(updated.repoRecon?.conventionsNotes ?? '', /Express Router/);
  });

  it('enforces single pre-code plan_signoff gate in essential mode on standard/enterprise tiers (Batch 2 #6)', () => {
    service.setPermissionPreferences({ profile: 'essential' });
    const perms = service.getPermissionPreferences();
    assert.equal(perms.confirmPlanSignoff, true);

    service.initProject({
      workspacePath: workspaceDir,
      name: 'AlignedSaas',
      idea: 'Build multi-tenant SaaS invoicing platform with auth and billing',
      projectType: 'fullstack-web',
      workflowProfile: 'standard',
    });
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-sherlock', 'crew-architect', 'crew-api', 'crew-tester', 'crew-security'],
    });

    // Advance from P1 to P3 (Architecture) -> allowed without nagging
    const p3 = service.setPhase({ workspacePath: workspaceDir, phase: 3 });
    assert.equal(p3.currentPhase, 3);

    // Attempting to enter Phase 6 (Implementation) from P3 without plan_signoff MUST throw in essential mode
    assert.throws(
      () => service.setPhase({ workspacePath: workspaceDir, phase: 6 }),
      /plan_signoff/,
    );

    // Request and approve consolidated plan_signoff gate -> unlocks Phase 6 cleanly
    const apr = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'plan_signoff',
      phase: 3,
      requestedBy: 'crew-atlas',
      action: 'Approve consolidated Spec + Architecture + UI plan before Phase 6 coding',
      rationale: 'Verify product alignment before spending coding tokens.',
      expectedImpact: 'Unlocks Phase 6 Test-First TDD & implementation.',
      affectedTargets: ['docs/02-requirements.md', 'docs/03-architecture.md'],
    });
    service.resolveApproval({
      workspacePath: workspaceDir,
      approvalId: apr.id,
      decision: 'approved',
      userComment: 'Looks aligned, proceed!',
    });

    const p6 = service.setPhase({ workspacePath: workspaceDir, phase: 6 });
    assert.equal(p6.currentPhase, 6);

    // Autonomous profile skips plan_signoff gate automatically
    const wsAuto = path.join(tmpRoot, 'ws-auto-plan');
    fs.mkdirSync(wsAuto, { recursive: true });
    service.setPermissionPreferences({ profile: 'autonomous' });
    assert.equal(service.getPermissionPreferences().confirmPlanSignoff, false);
    service.initProject({
      workspacePath: wsAuto,
      name: 'AutonomousApp',
      idea: 'Build full-stack app in autonomous mode',
      projectType: 'fullstack-web',
      workflowProfile: 'standard',
    });
    service.setPhase({ workspacePath: wsAuto, phase: 3 });
    const autoP6 = service.setPhase({ workspacePath: wsAuto, phase: 6 });
    assert.equal(autoP6.currentPhase, 6);
  });

  it('supports structured invariant handoffs in postMessage and warns on unstructured handoff prose (Batch 2 #7)', () => {
    service.initProject({
      workspacePath: workspaceDir,
      name: 'StructuredHandoffApp',
      idea: 'Verify structured handoff formatting and warnings',
      projectType: 'backend-api',
    });

    const structured = service.postMessage({
      workspacePath: workspaceDir,
      fromAgent: 'crew-architect',
      toAgent: 'crew-api',
      subject: 'Phase 3 -> Phase 6 Contract Handoff',
      body: 'Summary header',
      kind: 'handoff',
      structuredHandoff: {
        invariants: ['Idempotency-Key required on POST /payments'],
        lockedPaths: ['src/routes/payments.ts#L1-L50'],
        edgeCases: ['Concurrent retry with same Idempotency-Key'],
        openRisks: ['Webhook clock skew > 5m'],
        nextAction: 'Wait for crew-tester True Red suite, then implement',
      },
    });
    assert.equal(structured.handoffWarning, null);
    assert.match(structured.message.body, /\*\*Invariants\*\*/);
    assert.match(structured.message.body, /Idempotency-Key/);

    const unstructured = service.postMessage({
      workspacePath: workspaceDir,
      fromAgent: 'crew-api',
      toAgent: 'crew-frontend',
      subject: 'API done',
      body: 'Everything is done, go ahead and build the UI.',
      kind: 'handoff',
    });
    assert.ok(unstructured.handoffWarning);
    assert.match(unstructured.handoffWarning ?? '', /Invariants/);
    assert.match(unstructured.handoffWarning ?? '', /Locked Paths/);
    assert.match(unstructured.handoffWarning ?? '', /Edge Cases/);
  });

  it('recovers stale file locks, writes JSON atomically without .tmp leaks, and validates JSON container types in readJsonSafe (H11)', () => {
    const stateDir = path.join(workspaceDir, 'h11-state');
    fs.mkdirSync(stateDir, { recursive: true });

    // 1. withFileLock recovers stale lockfiles (>10s old mtime) cleanly
    const lockTarget = path.join(stateDir, 'locked-resource.json');
    const lockPath = `${path.resolve(lockTarget)}.lock`;
    fs.writeFileSync(lockPath, '999999:0\n', 'utf8');
    const staleDate = new Date(Date.now() - 20_000);
    fs.utimesSync(lockPath, staleDate, staleDate);

    const lockResult = withFileLock(lockTarget, () => {
      assert.equal(fs.existsSync(lockPath), true);
      return 'stale-lock-recovered';
    });
    assert.equal(lockResult, 'stale-lock-recovered');
    assert.equal(fs.existsSync(lockPath), false);

    // 2. atomicWriteJson writes atomically without leaving .tmp artifacts behind
    const dataPath = path.join(stateDir, 'atomic-data.json');
    atomicWriteJson(dataPath, { version: 2, items: ['a', 'b'] });
    assert.deepEqual(readJsonSafe<Record<string, unknown>>(dataPath, {}), {
      version: 2,
      items: ['a', 'b'],
    });
    assert.deepEqual(
      fs.readdirSync(stateDir).filter((f) => f.endsWith('.tmp')),
      [],
    );

    // Also cleans up .tmp when rename fails (e.g., target path is an existing directory)
    const dirTarget = path.join(stateDir, 'existing-dir');
    fs.mkdirSync(dirTarget, { recursive: true });
    assert.throws(() => atomicWriteJson(dirTarget, { shouldFail: true }));
    assert.deepEqual(
      fs.readdirSync(stateDir).filter((f) => f.endsWith('.tmp')),
      [],
    );

    // 3. readJsonSafe rejects wrong JSON container types and returns fallback
    const nullFile = path.join(stateDir, 'null.json');
    const stringFile = path.join(stateDir, 'string.json');
    const objectFile = path.join(stateDir, 'object.json');
    const arrayFile = path.join(stateDir, 'array.json');
    const numberFile = path.join(stateDir, 'number.json');
    fs.writeFileSync(nullFile, 'null\n', 'utf8');
    fs.writeFileSync(stringFile, '"hello"\n', 'utf8');
    fs.writeFileSync(objectFile, '{"k":1}\n', 'utf8');
    fs.writeFileSync(arrayFile, '[1,2,3]\n', 'utf8');
    fs.writeFileSync(numberFile, '42\n', 'utf8');

    const arrFallback = ['fallback'];
    const objFallback = { ok: true };

    assert.deepEqual(readJsonSafe(nullFile, arrFallback), arrFallback);
    assert.deepEqual(readJsonSafe(nullFile, objFallback), objFallback);
    assert.equal(readJsonSafe<Record<string, unknown> | null>(nullFile, null), null);

    assert.deepEqual(readJsonSafe(stringFile, arrFallback), arrFallback);
    assert.deepEqual(readJsonSafe(stringFile, objFallback), objFallback);
    assert.equal(readJsonSafe<Record<string, unknown> | null>(stringFile, null), null);

    assert.deepEqual(readJsonSafe(objectFile, arrFallback), arrFallback);
    assert.deepEqual(readJsonSafe(objectFile, objFallback), { k: 1 });

    assert.deepEqual(readJsonSafe(arrayFile, objFallback), objFallback);
    assert.equal(readJsonSafe<Record<string, unknown> | null>(arrayFile, null), null);
    assert.deepEqual(readJsonSafe<number[]>(arrayFile, []), [1, 2, 3]);

    assert.deepEqual(readJsonSafe(numberFile, objFallback), objFallback);
    assert.deepEqual(readJsonSafe(numberFile, arrFallback), arrFallback);
    assert.equal(readJsonSafe(numberFile, 'default-str'), 'default-str');
  });

  it('preserves >500 messages on readInbox and tracks per-agent broadcast read receipts via readBy (H12)', () => {
    const store = new WorkspaceStore(workspaceDir);
    const bus = new MessageBus(store);

    const postedIds: string[] = [];
    for (let i = 0; i < 509; i += 1) {
      const m = bus.post({
        fromAgent: 'crew-atlas',
        toAgent: 'crew-api',
        subject: `Task update #${i}`,
        body: `Message body ${i}`,
        kind: 'delegation',
      });
      postedIds.push(m.id);
    }

    const broadcast = bus.post({
      fromAgent: 'crew-atlas',
      toAgent: 'all',
      subject: 'Phase 6 Contract Freeze',
      body: 'All coders must follow locked exports.',
      kind: 'handoff',
    });

    // Reading inbox for crew-api returns all 510 matching messages without truncating disk
    const apiFirstRead = bus.readInbox('crew-api', true);
    assert.equal(apiFirstRead.length, 510);

    const persistedAfterApiRead = store.getAllMessages();
    assert.equal(persistedAfterApiRead.length, 510);
    assert.equal(persistedAfterApiRead[0].id, postedIds[0]);
    assert.equal(persistedAfterApiRead[508].id, postedIds[508]);
    assert.equal(persistedAfterApiRead[509].id, broadcast.id);

    // Broadcast was unread for crew-api on first read, now recorded in readBy while global read remains false
    const apiBroadcastFirst = apiFirstRead.find((m) => m.id === broadcast.id);
    assert.ok(apiBroadcastFirst);
    assert.equal(apiBroadcastFirst.read, false);
    assert.deepEqual(apiBroadcastFirst.readBy, []);

    const persistedBroadcastAfterApi = persistedAfterApiRead.find((m) => m.id === broadcast.id);
    assert.ok(persistedBroadcastAfterApi);
    assert.equal(persistedBroadcastAfterApi.read, false);
    assert.deepEqual(persistedBroadcastAfterApi.readBy, ['crew-api']);

    const apiSecondRead = bus.readInbox('crew-api', false);
    const apiBroadcastSecond = apiSecondRead.find((m) => m.id === broadcast.id);
    assert.equal(apiBroadcastSecond?.read, true);
    assert.deepEqual(apiBroadcastSecond?.readBy, ['crew-api']);

    // crew-frontend reading the broadcast MUST still see it as unread (not marked read by crew-api)
    const feFirstRead = bus.readInbox('crew-frontend', true);
    assert.equal(feFirstRead.length, 1);
    assert.equal(feFirstRead[0].id, broadcast.id);
    assert.equal(feFirstRead[0].read, false);
    assert.deepEqual(feFirstRead[0].readBy, ['crew-api']);

    const feSecondRead = bus.readInbox('crew-frontend', false);
    assert.equal(feSecondRead[0].read, true);
    assert.deepEqual(feSecondRead[0].readBy, ['crew-api', 'crew-frontend']);

    // Unrelated third agent still sees the broadcast as unread
    const testerRead = bus.readInbox('crew-tester', false);
    assert.equal(testerRead.length, 1);
    assert.equal(testerRead[0].read, false);

    // Disk still preserves all 510 messages with global broadcast read=false
    const finalPersisted = store.getAllMessages();
    assert.equal(finalPersisted.length, 510);
    assert.equal(finalPersisted.find((m) => m.id === broadcast.id)?.read, false);
  });

  it('deduplicates workspaces across drive casing / trailing slashes and hydrates usage & snapshots cleanly (H13)', () => {
    // Unit assertions on normalizePathForCompare
    assert.equal(
      normalizePathForCompare(workspaceDir),
      normalizePathForCompare(`${workspaceDir}${path.sep}`),
    );
    assert.equal(
      normalizePathForCompare(workspaceDir),
      normalizePathForCompare(`${workspaceDir}${path.sep}${path.sep}`),
    );
    if (process.platform === 'win32') {
      assert.equal(
        normalizePathForCompare('c:\\Users\\Helion\\Workspace\\'),
        normalizePathForCompare('C:\\users\\helion\\workspace'),
      );
    }

    const project = service.initProject({
      workspacePath: workspaceDir,
      name: 'CasingApp',
      idea: 'Full-stack web service for path normalization test',
      projectType: 'fullstack-web',
    });
    const { task } = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement orders API',
      description: 'CRUD endpoints for orders',
      assignedAgent: 'crew-api',
    });
    service.updateTask({
      workspacePath: workspaceDir,
      taskId: task.id,
      status: 'completed',
      resultSummary: 'Orders API implemented',
    });

    // Construct a path variant with flipped Windows drive casing (on win32) and trailing slash
    const flippedCasePath =
      process.platform === 'win32'
        ? workspaceDir.replace(
            /^([A-Za-z]):/,
            (_, d: string) => `${d === d.toUpperCase() ? d.toLowerCase() : d.toUpperCase()}:`,
          )
        : workspaceDir;
    const variantPath = `${flippedCasePath}${path.sep}`;

    // GlobalIndexStore.upsertProject deduplicates entries pointing to the same workspace
    service.globalIndex.upsertProject({
      ...project,
      projectId: 'proj-duplicate-variant',
      workspacePath: variantPath,
      updatedAt: new Date(Date.now() + 1_000).toISOString(),
    });
    assert.equal(service.globalIndex.listProjects().length, 1);

    // Direct standalone GlobalIndexStore check as well
    const isolatedIndexDir = path.join(tmpRoot, 'isolated-index');
    const standaloneIndex = new GlobalIndexStore(isolatedIndexDir);
    standaloneIndex.upsertProject({ ...project, projectId: 'p1', workspacePath: workspaceDir });
    standaloneIndex.upsertProject({ ...project, projectId: 'p2', workspacePath: variantPath });
    assert.equal(standaloneIndex.listProjects().length, 1);

    // getProjectAgentUsage & getDashboardSnapshot hydrate cleanly via variant path casing/trailing slash
    const usage = service.getProjectAgentUsage({ workspacePath: variantPath });
    assert.equal(usage.length, 1);
    assert.equal(usage[0].workspaceAvailable, true);
    assert.equal(usage[0].totalTasks, 1);
    const apiUsage = usage[0].agentUsage.find((a) => a.agentId === 'crew-api');
    assert.ok(apiUsage && apiUsage.estimatedTokensUsed > 0);

    const snapshot = service.getDashboardSnapshot(variantPath);
    assert.ok(snapshot.project);
    assert.ok((snapshot.project.agents['crew-api']?.estimatedTokensUsed ?? 0) > 0);
    assert.equal(snapshot.project.agents['crew-api']?.contextWindowTokens, 1_000_000);
  });

  it('cleans stale .ai-dev-crew artifacts when re-initializing an existing workspace with initProject (H14)', () => {
    const firstProj = service.initProject({
      workspacePath: workspaceDir,
      name: 'LegacyProject',
      idea: 'Initial project with runtime artifacts',
      projectType: 'fullstack-web',
    });

    service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Stale task',
      description: 'Should be wiped on re-init',
      assignedAgent: 'crew-api',
    });
    service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'tech_stack',
      phase: 3,
      requestedBy: 'crew-architect',
      action: 'Stale approval',
      rationale: 'Old stack decision',
      expectedImpact: 'Old impact',
    });
    service.postMessage({
      workspacePath: workspaceDir,
      fromAgent: 'crew-atlas',
      toAgent: 'crew-api',
      subject: 'Stale message',
      body: 'Should disappear after re-init',
      kind: 'delegation',
    });
    service.saveAgentNote(workspaceDir, 'crew-api', '# Stale API Note\nOld info.');
    service.logDecision({
      workspacePath: workspaceDir,
      title: 'Stale decision',
      decidedBy: 'crew-architect',
      rationale: 'Old rationale',
      impact: 'Old impact',
    });
    service.createCheckpoint({
      workspacePath: workspaceDir,
      reason: 'manual',
      completedSummary: 'Stale checkpoint',
      resumeInstructions: 'Old resume',
    });

    const store = new WorkspaceStore(workspaceDir);
    const legacyCheckpointsJson = path.join(store.crewDir, 'checkpoints.json');
    fs.writeFileSync(legacyCheckpointsJson, '[{"id":"cp-legacy"}]\n', 'utf8');
    store.saveContextHealth({
      conversationId: 'conv-stale-999',
      transcriptBytes: 120_000,
      stepCount: 64,
      estimatedPercent: 53,
      level: 'healthy',
      rolloverMode: 'pause_and_prompt',
      metricSource: 'estimated_transcript_steps',
      updatedAt: new Date().toISOString(),
    });

    // Confirm artifacts exist before re-init
    assert.equal(store.getTasks().length, 1);
    assert.equal(store.getApprovals().length, 1);
    assert.equal(store.getCheckpoints().length, 1);
    assert.equal(store.getAllMessages().length, 1);
    assert.ok(Object.keys(store.getAllAgentNotes()).length >= 1);
    assert.equal(fs.existsSync(legacyCheckpointsJson), true);

    // Re-initialize the same workspace directory
    const secondProj = service.initProject({
      workspacePath: workspaceDir,
      name: 'CleanSlateProject',
      idea: 'Brand new SaaS workspace',
      projectType: 'fullstack-web',
    });

    assert.notEqual(secondProj.projectId, firstProj.projectId);
    assert.equal(secondProj.name, 'CleanSlateProject');
    assert.equal(fs.existsSync(legacyCheckpointsJson), false);

    const snap = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snap.tasks.length, 0);
    assert.equal(snap.approvals.length, 0);
    assert.equal(snap.checkpoints.length, 0);
    assert.equal(snap.messages.length, 0);
    assert.deepEqual(snap.agentNotes, {});
    assert.equal(snap.contextHealth.conversationId, null);
    assert.equal(snap.contextHealth.transcriptBytes, 0);
    assert.equal(snap.contextHealth.stepCount, 0);
    assert.equal(snap.contextHealth.estimatedPercent, 0);
  });

  it('keeps Atlas post-compaction tokens clean without self-invalidation and clears stale transcript metrics on linkProjectConversation (H16)', () => {
    // Part 1: compactAgentContext for crew-atlas does NOT self-invalidate compactedAt via its own checkpoint/audit writes
    service.initProject({
      workspacePath: workspaceDir,
      name: 'AtlasCompactCleanApp',
      idea: 'Verify clean post-compaction estimate for Atlas',
      projectType: 'fullstack-web',
    });
    const store = new WorkspaceStore(workspaceDir);
    store.saveContextHealth({
      conversationId: 'conv-atlas-heavy-001',
      transcriptBytes: 240_000,
      stepCount: 90,
      estimatedPercent: 30,
      level: 'healthy',
      rolloverMode: 'pause_and_prompt',
      metricSource: 'estimated_transcript_steps',
      updatedAt: new Date().toISOString(),
    });
    service.postMessage({
      workspacePath: workspaceDir,
      fromAgent: 'crew-atlas',
      toAgent: 'crew-api',
      subject: 'Kickoff',
      body: 'Start Phase 6 implementation',
      kind: 'delegation',
    });

    const snapBefore = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snapBefore.project?.agents['crew-atlas']?.estimatedTokensUsed, 60_000);

    const compactRes = service.compactAgentContext({
      workspacePath: workspaceDir,
      agentId: 'crew-atlas',
      note: 'Phase 3 architecture complete',
    });
    assert.equal(compactRes.isCoordinator, true);
    assert.ok(compactRes.checkpointId && compactRes.checkpointId.startsWith('cp-'));
    assert.equal(compactRes.previousTokens, 60_000);
    assert.ok(compactRes.compactedTokens > 0 && compactRes.compactedTokens < 500);

    const snapAfter = service.getDashboardSnapshot(workspaceDir);
    const atlasAfter = snapAfter.project?.agents['crew-atlas'];
    assert.ok(atlasAfter);
    // Must stay at compactedTokens (NOT re-inflated by 2200+ from compaction checkpoint/audit writes)
    assert.equal(atlasAfter.estimatedTokensUsed, compactRes.compactedTokens);
    assert.equal(atlasAfter.tokenMetricSource, 'estimated');
    assert.equal(atlasAfter.transcriptBytes, 0);
    assert.equal(snapAfter.contextHealth.conversationId, null);
    assert.equal(snapAfter.contextHealth.transcriptBytes, 0);
    assert.equal(snapAfter.contextHealth.stepCount, 0);

    // Part 2: linkProjectConversation with a new conversation ID clears stale transcript metrics when new conv has no transcript yet
    const brainDir = path.join(tmpRoot, 'h16-brain');
    const linkWs = path.join(tmpRoot, 'h16-link-ws');
    const linkData = path.join(tmpRoot, 'h16-link-data');
    fs.mkdirSync(linkWs, { recursive: true });
    fs.mkdirSync(linkData, { recursive: true });

    const oldConvId = 'conv-old-session-111';
    const newConvId = 'conv-new-session-222';
    const oldLogsDir = path.join(brainDir, oldConvId, '.system_generated', 'logs');
    fs.mkdirSync(oldLogsDir, { recursive: true });
    fs.writeFileSync(path.join(oldLogsDir, 'transcript_full.jsonl'), 'a'.repeat(80_000), 'utf8');

    const linkSvc = new OrchestratorService(linkData, null, brainDir);
    linkSvc.initProject({
      workspacePath: linkWs,
      name: 'LinkResetApp',
      idea: 'Verify stale transcript metrics clear on new conversation link',
      projectType: 'fullstack-web',
    });
    assert.equal(linkSvc.linkProjectConversation(linkWs, oldConvId), true);

    const linkStore = new WorkspaceStore(linkWs);
    const prevHealth = linkStore.getContextHealth();
    linkStore.saveContextHealth({ ...prevHealth, stepCount: 45 });

    const snapOld = linkSvc.getDashboardSnapshot(linkWs);
    assert.equal(snapOld.contextHealth.conversationId, oldConvId);
    assert.equal(snapOld.contextHealth.transcriptBytes, 80_000);
    assert.equal(snapOld.project?.agents['crew-atlas']?.tokenMetricSource, 'transcript');
    assert.equal(snapOld.project?.agents['crew-atlas']?.estimatedTokensUsed, 20_000);

    // Switch to a brand new conversation ID that has no transcript file yet
    assert.equal(linkSvc.linkProjectConversation(linkWs, newConvId), true);

    const persistedProj = linkStore.getProject();
    assert.equal(persistedProj?.agents['crew-atlas']?.lastConversationId, newConvId);
    assert.equal(persistedProj?.agents['crew-atlas']?.transcriptBytes, 0);
    assert.equal(persistedProj?.agents['crew-atlas']?.estimatedTokensUsed, 0);
    assert.equal(persistedProj?.agents['crew-atlas']?.tokenMetricSource, 'estimated');
    assert.equal(persistedProj?.agents['crew-atlas']?.estimatedContextPercent, 0);

    const snapNew = linkSvc.getDashboardSnapshot(linkWs);
    assert.equal(snapNew.contextHealth.conversationId, newConvId);
    assert.equal(snapNew.contextHealth.transcriptBytes, 0);
    assert.equal(snapNew.contextHealth.stepCount, 0);
    assert.equal(snapNew.contextHealth.estimatedPercent, 0);
    assert.equal(snapNew.contextHealth.level, 'healthy');
    assert.equal(snapNew.project?.agents['crew-atlas']?.transcriptBytes, 0);
    assert.equal(snapNew.project?.agents['crew-atlas']?.tokenMetricSource, 'estimated');
    assert.ok((snapNew.project?.agents['crew-atlas']?.estimatedTokensUsed ?? 999_999) < 20_000);
  });

  it('sanitizes corrupt QuotaGuard fields and validates/propagates DAG dependencies and phase-filtered batches (H17)', () => {
    // Part 1: QuotaGuard.load sanitizes corrupt/NaN fields so elapsedMinutes is finite and status is valid
    const corruptQuotaDir = path.join(tmpRoot, 'quota-corrupt');
    fs.mkdirSync(corruptQuotaDir, { recursive: true });
    fs.writeFileSync(
      path.join(corruptQuotaDir, 'usage-window.json'),
      JSON.stringify({
        windowStartIso: 'not-a-date',
        windowDurationMinutes: -10,
        softWarningMinutes: 'bad',
        hardStopMinutes: null,
        invocationCount: 'oops',
        toolCallCount: -5,
        rateLimitSignals: 'NaN',
        status: 'invalid',
        updatedAt: 'still-not-a-date',
      }),
      'utf8',
    );

    const qgCorrupt = new QuotaGuard(corruptQuotaDir);
    const loadedCorrupt = qgCorrupt.load();
    const summaryCorrupt = qgCorrupt.getSummary();
    assert.equal(Number.isFinite(summaryCorrupt.elapsedMinutes), true);
    assert.ok(summaryCorrupt.elapsedMinutes >= 0);
    assert.equal(Number.isFinite(summaryCorrupt.remainingMinutes), true);
    assert.equal(Number.isFinite(summaryCorrupt.percentUsed), true);
    assert.equal(summaryCorrupt.state.status, 'ok');
    assert.equal(loadedCorrupt.invocationCount, 0);
    assert.equal(loadedCorrupt.toolCallCount, 0);
    assert.equal(loadedCorrupt.rateLimitSignals, 0);
    assert.equal(loadedCorrupt.windowDurationMinutes, 300);
    assert.equal(Number.isFinite(Date.parse(loadedCorrupt.windowStartIso)), true);

    // Valid recent windowStartIso with corrupt counters/status repairs fields without losing window elapsed time
    const partialCorruptDir = path.join(tmpRoot, 'quota-partial-corrupt');
    fs.mkdirSync(partialCorruptDir, { recursive: true });
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60_000).toISOString();
    fs.writeFileSync(
      path.join(partialCorruptDir, 'usage-window.json'),
      JSON.stringify({
        windowStartIso: thirtyMinsAgo,
        invocationCount: 'oops',
        status: 'invalid',
      }),
      'utf8',
    );
    const qgPartial = new QuotaGuard(partialCorruptDir);
    const summaryPartial = qgPartial.getSummary();
    assert.equal(Number.isFinite(summaryPartial.elapsedMinutes), true);
    assert.ok(summaryPartial.elapsedMinutes >= 29 && summaryPartial.elapsedMinutes <= 31);
    assert.equal(summaryPartial.state.status, 'ok');
    assert.equal(summaryPartial.state.invocationCount, 0);

    // Part 2: dag-scheduler validation, deadlock propagation, and phase-filtered parallel batches
    const nowIso = new Date().toISOString();
    const makeTask = (
      overrides: Partial<CrewTask> & Pick<CrewTask, 'id' | 'phase' | 'status'>,
    ): CrewTask => ({
      fingerprint: `fp-${overrides.id}`,
      title: `Task ${overrides.id}`,
      description: `Description for ${overrides.id}`,
      assignedAgent: 'crew-api',
      priority: 'medium',
      dependsOn: [],
      acceptanceCriteria: [],
      deliverables: [],
      progressPercent: overrides.status === 'completed' ? 100 : 0,
      retryCount: 0,
      maxRetries: 2,
      lastError: null,
      resultSummary: null,
      reassignedFrom: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      ...overrides,
    });

    // validateTaskDependencies: missing IDs, self-dependencies, cycles, and valid deps
    const taskA = makeTask({ id: 't-a', phase: 6, status: 'pending', dependsOn: ['t-b'] });
    const taskB = makeTask({ id: 't-b', phase: 6, status: 'pending', dependsOn: [] });

    const missingRes = validateTaskDependencies([taskA, taskB], 't-new', ['t-ghost']);
    assert.equal(missingRes.valid, false);
    assert.deepEqual(missingRes.missingDependencyIds, ['t-ghost']);
    assert.equal(missingRes.selfDependency, false);
    assert.equal(missingRes.hasCycle, false);
    assert.ok(missingRes.errors.length > 0);

    const selfRes = validateTaskDependencies([taskA, taskB], 't-self', ['t-self']);
    assert.equal(selfRes.valid, false);
    assert.equal(selfRes.selfDependency, true);
    assert.equal(selfRes.hasCycle, true);
    assert.ok(selfRes.errors.length > 0);

    const cycleRes = validateTaskDependencies([taskA, taskB], 't-b', ['t-a']);
    assert.equal(cycleRes.valid, false);
    assert.equal(cycleRes.hasCycle, true);
    assert.equal(cycleRes.selfDependency, false);
    assert.deepEqual(cycleRes.missingDependencyIds, []);

    const validRes = validateTaskDependencies([taskA, taskB], 't-c', ['t-a']);
    assert.equal(validRes.valid, true);
    assert.deepEqual(validRes.errors, []);

    // findDeadlockedTasks & propagateBlockedDependencies handle failed/cancelled upstream deps
    const deadlockTasks: CrewTask[] = [
      makeTask({ id: 't-done', phase: 6, status: 'completed' }),
      makeTask({ id: 't-fail', phase: 6, status: 'failed' }),
      makeTask({ id: 't-cancel', phase: 6, status: 'cancelled' }),
      makeTask({ id: 't-child-fail', phase: 6, status: 'pending', dependsOn: ['t-fail'] }),
      makeTask({
        id: 't-grandchild-fail',
        phase: 6,
        status: 'pending',
        dependsOn: ['t-child-fail'],
      }),
      makeTask({ id: 't-child-cancel', phase: 6, status: 'pending', dependsOn: ['t-cancel'] }),
      makeTask({ id: 't-healthy', phase: 6, status: 'pending', dependsOn: ['t-done'] }),
    ];

    const deadlocked = findDeadlockedTasks(deadlockTasks);
    const deadlockedById = new Map(deadlocked.map((d) => [d.task.id, d]));
    assert.equal(deadlocked.length, 3);
    assert.equal(deadlockedById.get('t-child-fail')?.reason, 'upstream_failed');
    assert.equal(deadlockedById.get('t-grandchild-fail')?.reason, 'upstream_failed');
    assert.equal(deadlockedById.get('t-child-cancel')?.reason, 'upstream_cancelled');
    assert.equal(deadlockedById.has('t-healthy'), false);

    const propagated = propagateBlockedDependencies(deadlockTasks);
    assert.deepEqual([...propagated.newlyBlockedTaskIds].sort(), [
      't-child-cancel',
      't-child-fail',
      't-grandchild-fail',
    ]);
    const propById = new Map(propagated.tasks.map((t) => [t.id, t]));
    assert.equal(propById.get('t-child-fail')?.status, 'blocked');
    assert.match(propById.get('t-child-fail')?.lastError ?? '', /upstream_failed/);
    assert.equal(propById.get('t-grandchild-fail')?.status, 'blocked');
    assert.equal(propById.get('t-child-cancel')?.status, 'blocked');
    assert.match(propById.get('t-child-cancel')?.lastError ?? '', /upstream_cancelled/);
    assert.equal(propById.get('t-healthy')?.status, 'pending');

    // computeParallelBatches(tasks, phaseFilter) respects phaseFilter and cross-phase completed deps
    const phaseTasks: CrewTask[] = [
      makeTask({ id: 'p3-done', phase: 3, status: 'completed' }),
      makeTask({ id: 'p3-pending', phase: 3, status: 'pending' }),
      makeTask({ id: 'p6-a', phase: 6, status: 'pending', dependsOn: ['p3-done'] }),
      makeTask({ id: 'p6-b', phase: 6, status: 'pending', dependsOn: ['p6-a'] }),
      makeTask({ id: 'p6-waiting-p3', phase: 6, status: 'pending', dependsOn: ['p3-pending'] }),
    ];

    const p6Batches = computeParallelBatches(phaseTasks, 6);
    assert.deepEqual(
      p6Batches.map((batch) => batch.map((t) => t.id)),
      [['p6-a'], ['p6-b']],
    );
  });
});
