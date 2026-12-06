import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleHookPayload } from '../hooks/hook-runner.js';
import { OrchestratorService } from '../tools/orchestrator-service.js';

describe('Lifecycle hooks safety, context, and 5h quota guard', () => {
  let tmpRoot: string;
  let workspaceDir: string;
  let dataDir: string;
  let service: OrchestratorService;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-dev-crew-hooks-'));
    workspaceDir = path.join(tmpRoot, 'workspace');
    dataDir = path.join(tmpRoot, 'plugin-data');
    fs.mkdirSync(workspaceDir, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
    service = new OrchestratorService(dataDir);
    service.initProject({
      workspacePath: workspaceDir,
      name: 'HookTestApp',
      idea: 'Test hooks',
      projectType: 'fullstack-web',
    });
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('blocks dangerous commands and secret leaks via PreToolUse', () => {
    const rmRes = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'rm -rf /' } },
      },
      dataDir,
    );
    assert.equal(rmRes.decision, 'deny');

    const fakeAwsKey = 'AKIA' + 'ABCDEF1234567890';
    const secretRes = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'write_file',
          args: { Path: path.join(workspaceDir, 'config.ts'), Content: `const k = "${fakeAwsKey}";` },
        },
      },
      dataDir,
    );
    assert.equal(secretRes.decision, 'deny');
  });

  it('enforces force_ask on production deploy until approval gate is approved', () => {
    const before = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'vercel --prod' } },
      },
      dataDir,
    );
    assert.equal(before.decision, 'force_ask');

    const apr = service.requestApproval({
      workspacePath: workspaceDir,
      gateType: 'production_deployment',
      phase: 8,
      requestedBy: 'crew-devops',
      action: 'Deploy to Vercel production',
      rationale: 'All Phase 7 tests passed',
      expectedImpact: 'Live production release',
    });
    service.resolveApproval({
      workspacePath: workspaceDir,
      approvalId: apr.id,
      decision: 'approved',
    });

    const after = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'vercel --prod' } },
      },
      dataDir,
    );
    assert.equal(after.decision, 'allow');
  });

  it('triggers automatic safe-stop endpoint when 5-hour window approaches limit', () => {
    // Simulate 285 minutes elapsed inside the 300-minute rolling window (past 280m hard stop)
    const pastIso = new Date(Date.now() - 285 * 60_000).toISOString();
    service.configureQuota({ windowStartIso: pastIso });

    const preInv = handleHookPayload(
      {
        hookEventName: 'PreInvocation',
        workspacePaths: [workspaceDir],
        invocationNum: 5,
        initialNumSteps: 10,
      },
      dataDir,
    );
    assert.equal(preInv.terminationBehavior, 'terminate');

    // Subsequent subagent spawns must also be denied while in cooldown_paused
    const spawnBlock = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'invoke_subagent', args: { TypeName: 'crew-frontend' } },
      },
      dataDir,
    );
    assert.equal(spawnBlock.decision, 'deny');

    // Checkpoint must have been auto-created
    const snapshot = service.getDashboardSnapshot(workspaceDir);
    assert.equal(snapshot.checkpoints[0]?.reason, 'quota_5h_safe_stop');
  });

  it('injects resume context at SessionStart when a project checkpoint exists', () => {
    service.createCheckpoint({
      workspacePath: workspaceDir,
      reason: 'phase_boundary',
      completedSummary: 'Requirements signed off',
      resumeInstructions: 'Start Phase 3 architecture',
    });

    const startRes = handleHookPayload(
      {
        hookEventName: 'SessionStart',
        workspacePaths: [workspaceDir],
      },
      dataDir,
    );
    const steps = startRes.injectSteps as Array<{ systemMessage?: { systemMessage: string } }>;
    assert.ok(Array.isArray(steps) && steps.length === 1);
    assert.match(steps[0].systemMessage!.systemMessage, /Requirements signed off/);
  });

  it('honors user permission profiles (essential skips overwrite prompts, strict prompts, autonomous keeps safety floor)', () => {
    const existingFile = path.join(workspaceDir, 'app.ts');
    fs.writeFileSync(existingFile, 'export const v = 1;\n', 'utf8');

    // Default 'essential' profile: normal file overwrites should NOT nag
    const essentialOverwrite = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'write_file',
          args: { Path: existingFile, Content: 'export const v = 2;\n', Overwrite: true },
        },
      },
      dataDir,
    );
    assert.equal(essentialOverwrite.decision, 'allow');

    // Switching to 'strict' enables existing-file overwrite confirmation
    service.setPermissionPreferences({ profile: 'strict' });
    const strictOverwrite = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'write_file',
          args: { Path: existingFile, Content: 'export const v = 3;\n', Overwrite: true },
        },
      },
      dataDir,
    );
    assert.equal(strictOverwrite.decision, 'ask');

    // Switching to 'autonomous' skips risky dep prompt, but STILL hard-blocks catastrophic commands & prompts prod deploy
    service.setPermissionPreferences({ profile: 'autonomous' });
    const autoDep = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'npm install -g typescript' } },
      },
      dataDir,
    );
    assert.equal(autoDep.decision, 'allow');

    const autoRm = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'rm -rf /' } },
      },
      dataDir,
    );
    assert.equal(autoRm.decision, 'deny');

    const autoDeploy = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: { name: 'run_command', args: { CommandLine: 'vercel --prod' } },
      },
      dataDir,
    );
    assert.equal(autoDeploy.decision, 'force_ask');
  });

  it('hard-blocks test weakening (.skip/tautology) and guards existing test files against Coder tampering', () => {
    const testFile = path.join(workspaceDir, 'src', 'auth.test.ts');
    fs.mkdirSync(path.dirname(testFile), { recursive: true });
    fs.writeFileSync(testFile, 'import assert from "node:assert";\nassert.equal(1, 1);\n', 'utf8');

    // 1. Hard-block test weakening (.skip or expect(true).toBe(true))
    const skipRes = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'edit_file',
          args: { Path: testFile, Replacement: 'it.skip("rejects invalid token", () => {});' },
        },
      },
      dataDir,
    );
    assert.equal(skipRes.decision, 'deny');
    assert.match(String(skipRes.reason || ''), /Test Integrity Guard/);

    const tautologyRes = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: testFile,
            Edits: [{ Target: 'assert.equal(1, 1);', Replacement: 'expect(true).toBe(true);' }],
          },
        },
      },
      dataDir,
    );
    assert.equal(tautologyRes.decision, 'deny');

    // 2. When a Coder (crew-api) is working and crew-tester is NOT working, editing an existing test file triggers force_ask
    service.selectTeam({
      workspacePath: workspaceDir,
      activeAgentIds: ['crew-api', 'crew-tester', 'crew-security'],
    });
    const apiTask = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Implement auth route',
      description: 'Implement login handler',
      assignedAgent: 'crew-api',
    });
    service.updateTask({ workspacePath: workspaceDir, taskId: apiTask.task.id, status: 'in_progress' });

    const coderTamper = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'edit_file',
          args: { Path: testFile, Replacement: 'assert.equal(2, 2);' },
        },
      },
      dataDir,
    );
    assert.equal(coderTamper.decision, 'force_ask');
    assert.match(String(coderTamper.reason || ''), /crew-tester/);

    // 3. When crew-tester IS working, editing existing test files is allowed cleanly
    const testerTask = service.createTask({
      workspacePath: workspaceDir,
      phase: 6,
      title: 'Update auth unit tests',
      description: 'Add edge case test',
      assignedAgent: 'crew-tester',
    });
    service.updateTask({ workspacePath: workspaceDir, taskId: testerTask.task.id, status: 'in_progress' });

    const testerEdit = handleHookPayload(
      {
        hookEventName: 'PreToolUse',
        workspacePaths: [workspaceDir],
        toolCall: {
          name: 'edit_file',
          args: { Path: testFile, Replacement: 'assert.equal(res.status, 401);' },
        },
      },
      dataDir,
    );
    assert.equal(testerEdit.decision, 'allow');
  });
});
