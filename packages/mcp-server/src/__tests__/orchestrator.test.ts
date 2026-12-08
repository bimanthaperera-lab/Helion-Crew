import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OrchestratorService } from '../tools/orchestrator-service.js';
import { ApprovalEngine } from '../engine/approval-engine.js';
import { WorkspaceStore } from '../store/workspace-store.js';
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
});
