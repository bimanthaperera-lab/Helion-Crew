import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OrchestratorService } from '../tools/orchestrator-service.js';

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
});
