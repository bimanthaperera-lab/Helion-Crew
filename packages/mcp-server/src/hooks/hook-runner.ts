import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  detectSecretsInText,
  detectTestWeakeningPatterns,
  evaluateCommandSafety,
  findFileLockOwner,
  isImportedSkillScriptCommand,
  isRateLimitError,
  isSensitiveFilePath,
  isTestFilePath,
  resolveAgentId,
} from '@ai-dev-crew/shared';
import { WorkspaceStore } from '../store/workspace-store.js';
import { ApprovalEngine } from '../engine/approval-engine.js';
import { estimateContextHealth, ContextCheckpointManager } from '../engine/context-monitor.js';
import { QuotaGuard } from '../engine/quota-guard.js';
import { PreferencesStore } from '../engine/preferences-store.js';
import { SkillManager } from '../skills/skill-manager.js';

export interface HookPayload {
  hookEventName?: string;
  conversationId?: string;
  agentId?: string;
  workspacePaths?: string[];
  cwd?: string;
  transcriptPath?: string;
  stepIdx?: number;
  invocationNum?: number;
  initialNumSteps?: number;
  error?: string;
  terminationReason?: string;
  continuationActive?: boolean;
  toolCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
}

const FILE_MUTATION_TOOLS = new Set([
  'write_file',
  'edit_file',
  'write_to_file',
  'replace_file_content',
  'multi_replace_file_content',
]);

function isUsablePathArg(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Ignore unexpanded shell/template placeholders such as "${PLUGIN_DATA}"
  if (/\$\{[^}]*\}/.test(trimmed)) return false;
  return true;
}

function parseDataDirArg(argv: readonly string[] = process.argv): string | undefined {
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--data-dir=')) {
      const val = arg.slice('--data-dir='.length).trim();
      return isUsablePathArg(val) ? val : undefined;
    }
    if (arg === '--data-dir') {
      const next = argv[i + 1]?.trim();
      if (next && !next.startsWith('--') && isUsablePathArg(next)) {
        return next;
      }
      return undefined;
    }
  }
  return undefined;
}

function resolveWorkspace(payload: HookPayload): string | null {
  const candidates = [
    ...(payload.workspacePaths ?? []),
    ...(payload.cwd ? [payload.cwd] : []),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(dir)) {
      return path.resolve(dir);
    }
  }
  return null;
}

function getDataDir(): string {
  return (
    parseDataDirArg() ||
    (isUsablePathArg(process.env.PLUGIN_DATA) ? process.env.PLUGIN_DATA.trim() : undefined) ||
    path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'ai-dev-crew')
  );
}

function extractCommandLine(args: Record<string, unknown>): string {
  const candidates = [
    args.CommandLine,
    args.commandLine,
    args.command_line,
    args.command,
    args.Command,
    args.cmd,
    args.Cmd,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      return c;
    }
  }
  return '';
}

function extractTargetFilePath(args: Record<string, unknown>): string {
  const candidates = [
    args.Path,
    args.path,
    args.TargetFile,
    args.targetFile,
    args.target_file,
    args.filePath,
    args.FilePath,
    args.file_path,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      return c.trim();
    }
  }
  return '';
}

function extractWriteContent(args: Record<string, unknown>): string {
  const parts: string[] = [];
  const directKeys = [
    'Content',
    'content',
    'CodeContent',
    'codeContent',
    'Replacement',
    'replacement',
    'ReplacementContent',
    'replacementContent',
    'new_string',
    'newString',
  ];
  for (const key of directKeys) {
    const val = args[key];
    if (typeof val === 'string' && val.length > 0) {
      parts.push(val);
    }
  }

  const arrayKeys = ['Edits', 'edits', 'ReplacementChunks', 'replacementChunks'];
  for (const key of arrayKeys) {
    const arr = args[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      for (const field of [
        'Replacement',
        'replacement',
        'ReplacementContent',
        'replacementContent',
        'new_string',
        'newString',
        'content',
        'Content',
      ]) {
        const val = rec[field];
        if (typeof val === 'string' && val.length > 0) {
          parts.push(val);
        }
      }
    }
  }

  return parts.join('\n');
}

function safeAppendAudit(
  store: WorkspaceStore | null,
  event: Parameters<WorkspaceStore['appendAudit']>[0],
): void {
  if (!store) return;
  try {
    store.appendAudit(event);
  } catch {
    /* telemetry must never abort security decisions */
  }
}

function extractImportedSkillIds(commandLine: string): string[] {
  const ids = new Set<string>();
  const patterns = [
    /skills[\\/]ext-([a-z0-9][a-z0-9_-]*)/gi,
    /skills-registry[\\/](?:originals|adapted)[\\/]([a-z0-9][a-z0-9_-]*)/gi,
  ];
  for (const re of patterns) {
    for (const m of commandLine.matchAll(re)) {
      if (m[1]) ids.add(m[1].toLowerCase());
    }
  }
  return [...ids];
}

function safeGetQuotaSummary(quotaGuard: QuotaGuard) {
  try {
    return quotaGuard.getSummary();
  } catch {
    const now = new Date();
    return {
      state: {
        windowStartIso: now.toISOString(),
        windowDurationMinutes: 300,
        softWarningMinutes: 255,
        hardStopMinutes: 280,
        invocationCount: 0,
        toolCallCount: 0,
        rateLimitSignals: 0,
        lastRateLimitError: null,
        status: 'ok' as const,
        safeStopCheckpointId: null,
        updatedAt: now.toISOString(),
      },
      elapsedMinutes: 0,
      remainingMinutes: 300,
      percentUsed: 0,
      safeResumeAfterIso: new Date(now.getTime() + 300 * 60_000).toISOString(),
    };
  }
}

export function handleHookPayload(payload: HookPayload, dataDirOverride?: string): Record<string, unknown> {
  const event = payload.hookEventName || '';
  const dataDir = dataDirOverride || getDataDir();
  const quotaGuard = new QuotaGuard(dataDir);
  const prefs = new PreferencesStore(dataDir).load();
  const workspace = resolveWorkspace(payload);
  const store = workspace ? new WorkspaceStore(workspace) : null;
  const hasProject = Boolean(store?.exists());

  if (event === 'SessionStart') {
    if (!store || !hasProject) return {};
    const project = store.getProject();
    if (!project) return {};
    const checkpoints = store.getCheckpoints();
    const latestCp = checkpoints[0];
    const pendingApprovals = store.getApprovals().filter((a) => a.status === 'pending');
    const quota = safeGetQuotaSummary(quotaGuard);
    const tokPrefs = new PreferencesStore(dataDir).loadTokenOptimization();

    const lines = [
      `[Helion Crew Auto-Resume] "${project.name}" P${project.currentPhase}/9 (${project.status}) | Perms:${prefs.profile} | Token:${tokPrefs.mode}/${tokPrefs.modelRouting} | 5h:${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m (${quota.state.status})`,
    ];
    if (latestCp) {
      lines.push(`Checkpoint ${latestCp.id}: ${latestCp.completedSummary.slice(0, 140)}`);
    }
    if (pendingApprovals.length > 0) {
      lines.push(
        `Pending Approvals (${pendingApprovals.length}): ${pendingApprovals.map((a) => `${a.id}[${a.gateType}]`).join(', ')}`,
      );
    }
    lines.push('Call `crew_get_resume_state` and `crew_open_dashboard` before starting tasks.');

    return {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: lines.join('\n'),
          },
        },
      ],
    };
  }

  if (event === 'PreToolUse') {
    const toolName = payload.toolCall?.name || '';
    const args = payload.toolCall?.args || {};

    // 1. Check 5h Quota Safe-Stop: block spawning NEW subagents or workflows once safe-stop required
    const quota = safeGetQuotaSummary(quotaGuard);
    if (
      (quota.state.status === 'safe_stop_required' || quota.state.status === 'cooldown_paused') &&
      (toolName === 'invoke_subagent' || toolName === 'run_workflow')
    ) {
      if (store && hasProject) {
        safeAppendAudit(store, {
          category: 'quota',
          agentId: 'crew-atlas',
          summary: `Blocked ${toolName} due to 5-hour quota safe-stop (${quota.elapsedMinutes}m elapsed)`,
        });
      }
      return {
        decision: 'deny',
        reason: `5-Hour Quota Safe-Stop active (${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min, reset after ${quota.safeResumeAfterIso}). Save a verified checkpoint via crew_create_checkpoint and stop cleanly instead of starting new agents.`,
      };
    }

    // 2. Terminal command safety checks
    if (toolName === 'run_command') {
      const cmd = extractCommandLine(args);

      // 2a. Hard-deny catastrophic commands FIRST before any force_ask gate
      // (prevents e.g. `python skills/ext-foo/scripts/a.py && rm -rf /` from downgrading to force_ask)
      const match = evaluateCommandSafety(cmd);
      if (match && match.severity === 'deny') {
        if (store && hasProject) {
          safeAppendAudit(store, {
            category: 'hook_safety',
            agentId: null,
            summary: `DENIED dangerous command [${match.ruleId}]: ${cmd.slice(0, 120)}`,
          });
        }
        return {
          decision: 'deny',
          reason: `AI Dev Crew Safety Guard (${match.ruleId}): ${match.reason}`,
        };
      }

      // 2b. User approval before executing any imported skill script (honors preference & per-skill registry approval)
      if (prefs.confirmImportedSkillScripts && isImportedSkillScriptCommand(cmd)) {
        const targetSkillIds = extractImportedSkillIds(cmd);
        let approved = false;

        if (targetSkillIds.length > 0) {
          const skillManager = new SkillManager(dataDir);
          approved = targetSkillIds.every((skillId) => {
            const skill = skillManager.getSkill(skillId);
            if (skill) {
              return (
                skill.compatibility !== 'incompatible' &&
                skill.approvals.scriptExecutionApproved === true
              );
            }
            return Boolean(
              store &&
                hasProject &&
                new ApprovalEngine(store).hasApprovedGate(
                  'skill_script_execution',
                  undefined,
                  skillId,
                ),
            );
          });
        } else if (store && hasProject) {
          approved = new ApprovalEngine(store).hasApprovedGate(
            'skill_script_execution',
            undefined,
            cmd,
          );
        }

        if (!approved) {
          if (store && hasProject) {
            safeAppendAudit(store, {
              category: 'hook_safety',
              agentId: null,
              summary: `FORCE_ASK [skill-script-gate]: ${cmd.slice(0, 120)}`,
            });
          }
          return {
            decision: 'force_ask',
            reason:
              'AI Dev Crew Skill Security Guard: Executing an imported skill script requires explicit user approval (skill_script_execution gate).',
          };
        }
      }

      // 2c. Gated force_ask commands (production deploy, destructive git, risky global install)
      if (match) {
        // Check whether user's permission preference requires asking for this gate category
        const shouldPromptForGate =
          (match.requiredGateType === 'production_deployment' && prefs.confirmProductionDeploy) ||
          (match.requiredGateType === 'destructive_file_op' && prefs.confirmDestructiveGit) ||
          (match.requiredGateType === 'risky_dependency_install' && prefs.confirmRiskyDependencies);

        if (shouldPromptForGate) {
          let gateApproved = false;
          if (store && hasProject && match.requiredGateType) {
            gateApproved = new ApprovalEngine(store).hasApprovedGate(match.requiredGateType);
          }
          if (!gateApproved) {
            if (store && hasProject) {
              safeAppendAudit(store, {
                category: 'hook_safety',
                agentId: null,
                summary: `FORCE_ASK [${match.ruleId}]: ${cmd.slice(0, 120)}`,
              });
            }
            return {
              decision: 'force_ask',
              reason: `AI Dev Crew Approval Guard (${match.ruleId}): ${match.reason}`,
            };
          }
        }
      }
    }

    // 3. File write/edit secret leak & sensitive file checks
    if (FILE_MUTATION_TOOLS.has(toolName)) {
      const rawTargetPath = extractTargetFilePath(args);
      const targetPath =
        rawTargetPath && workspace && !path.isAbsolute(rawTargetPath)
          ? path.resolve(workspace, rawTargetPath)
          : rawTargetPath;
      const content = extractWriteContent(args);
      const secretHit = detectSecretsInText(content);
      if (secretHit) {
        if (store && hasProject) {
          safeAppendAudit(store, {
            category: 'hook_safety',
            agentId: null,
            summary: `DENIED secret write (${secretHit.label}) to ${targetPath}`,
          });
        }
        return {
          decision: 'deny',
          reason: `AI Dev Crew Security Guard: Detected potential ${secretHit.label} in write payload. Store secrets in environment variables, never in source files.`,
        };
      }

      if (prefs.confirmSensitiveFiles && targetPath && isSensitiveFilePath(targetPath)) {
        return {
          decision: 'force_ask',
          reason: `AI Dev Crew Security Guard: Modifying sensitive file (${path.basename(targetPath)}) requires explicit user confirmation.`,
        };
      }

      // 3b. Test Integrity Guard: hard-block skipped/focused/todo/tautological test weakening, and flag non-tester edits to existing test files
      if (targetPath && isTestFilePath(targetPath)) {
        const weakHit = detectTestWeakeningPatterns(content);
        if (weakHit) {
          if (store && hasProject) {
            safeAppendAudit(store, {
              category: 'hook_safety',
              agentId: typeof payload.agentId === 'string' ? payload.agentId : null,
              summary: `DENIED test weakening (${weakHit.label}) in ${path.basename(targetPath)}`,
            });
          }
          return {
            decision: 'deny',
            reason: `Helion Crew Test Integrity Guard (${weakHit.ruleId}): Detected ${weakHit.label} in ${path.basename(targetPath)}. Fix the implementation instead of skipping or weakening assertions.`,
          };
        }

        if (fs.existsSync(targetPath)) {
          const explicitAgentId =
            typeof payload.agentId === 'string' ? payload.agentId.trim() : '';

          if (explicitAgentId) {
            if (explicitAgentId !== 'crew-tester') {
              if (store && hasProject) {
                safeAppendAudit(store, {
                  category: 'hook_safety',
                  agentId: explicitAgentId,
                  summary: `TEST_TAMPER_GUARD: Non-tester agent (${explicitAgentId}) attempted edit to existing test file ${path.basename(targetPath)}`,
                });
              }
              return {
                decision: 'force_ask',
                reason: `Helion Crew Test Integrity Guard: Existing Test-First suite (${path.basename(targetPath)}) is owned by crew-tester. Agent "${explicitAgentId}" must fix production code rather than modifying existing tests without explicit approval. If the locked contract is impossible due to a technical limitation, call crew_request_contract_change instead.`,
              };
            }
          } else if (store && hasProject) {
            const proj = store.getProject();
            const convId = payload.conversationId ?? null;
            const matchedConvAgent =
              proj && convId
                ? Object.values(proj.agents).find((a) => a.lastConversationId === convId)
                : undefined;

            const allowedByConvAgent = matchedConvAgent?.id === 'crew-tester';
            const blockedByConvAgent =
              matchedConvAgent !== undefined &&
              matchedConvAgent.id !== 'crew-tester' &&
              matchedConvAgent.id !== 'crew-atlas';

            const testerState = proj?.agents['crew-tester'];
            const anyNonTesterWorking = Boolean(
              proj &&
                Object.entries(proj.agents).some(
                  ([id, state]) => id !== 'crew-tester' && state?.status === 'working',
                ),
            );

            if (
              !allowedByConvAgent &&
              (blockedByConvAgent || (anyNonTesterWorking && testerState?.status !== 'working'))
            ) {
              safeAppendAudit(store, {
                category: 'hook_safety',
                agentId: matchedConvAgent?.id ?? null,
                summary: `TEST_TAMPER_GUARD: Attempted edit to existing test file ${path.basename(targetPath)} while crew-tester is not working`,
              });
              return {
                decision: 'force_ask',
                reason: `Helion Crew Test Integrity Guard: Existing Test-First suite (${path.basename(targetPath)}) is owned by crew-tester. Coder agents must fix production code rather than modifying existing tests without explicit approval. If the locked contract is impossible due to a technical limitation, call crew_request_contract_change instead.`,
              };
            }
          }
        }
      }

      // 3c. Parallel File Ownership Lock Guard (Batch 1 #4): block concurrent writes to files owned by another active task
      if (targetPath && store && hasProject) {
        const activeOwnedTasks = store
          .getTasks()
          .filter(
            (t) =>
              (t.status === 'in_progress' || t.status === 'in_review') &&
              Array.isArray(t.ownedFiles) &&
              t.ownedFiles.length > 0,
          );
        if (activeOwnedTasks.length > 0) {
          const explicitAgent =
            typeof payload.agentId === 'string' && payload.agentId.trim().length > 0
              ? resolveAgentId(payload.agentId.trim())
              : null;
          let callerAgent = explicitAgent;
          if (!callerAgent && payload.conversationId) {
            const proj = store.getProject();
            const matched = proj
              ? Object.values(proj.agents).find(
                  (a) => a.lastConversationId === payload.conversationId,
                )
              : undefined;
            if (matched) callerAgent = resolveAgentId(matched.id);
          }

          if (callerAgent && callerAgent !== 'crew-atlas') {
            const lockOwner = findFileLockOwner(
              targetPath,
              activeOwnedTasks.map((t) => ({
                taskId: t.id,
                assignedAgent: resolveAgentId(t.assignedAgent),
                ownedFiles: t.ownedFiles,
              })),
              workspace ?? undefined,
            );
            if (lockOwner && lockOwner.assignedAgent !== callerAgent) {
              safeAppendAudit(store, {
                category: 'hook_safety',
                agentId: callerAgent,
                summary: `FILE_OWNERSHIP_LOCK: Denied ${callerAgent} write to ${path.basename(targetPath)} (locked by ${lockOwner.taskId} / ${lockOwner.assignedAgent})`,
              });
              return {
                decision: 'deny',
                reason: `Helion Crew File Ownership Lock: "${path.basename(targetPath)}" matches locked pattern "${lockOwner.matchedPattern}" owned by active task ${lockOwner.taskId} (${lockOwner.assignedAgent}). Wait for ${lockOwner.assignedAgent} to complete or coordinate via crew_post_message instead of editing concurrently.`,
              };
            }
          }
        }
      }

      // Guard existing-file overwrites ONLY when user explicitly enabled confirmFileOverwrites (Strict mode)
      const isOverwrite = args.Overwrite === true || args.overwrite === true;
      if (
        prefs.confirmFileOverwrites &&
        (toolName === 'write_file' || toolName === 'write_to_file') &&
        isOverwrite &&
        targetPath &&
        fs.existsSync(targetPath) &&
        !targetPath.includes('.ai-dev-crew') &&
        !targetPath.includes('brain')
      ) {
        let gateApproved = false;
        if (store && hasProject) {
          gateApproved = new ApprovalEngine(store).hasApprovedGate('destructive_file_op');
        }
        if (!gateApproved) {
          return {
            decision: 'ask',
            reason: `AI Dev Crew Safety Guard: Overwriting existing file ${path.basename(targetPath)} requires confirmation.`,
          };
        }
      }
    }

    return { decision: 'allow' };
  }

  if (event === 'PostToolUse') {
    quotaGuard.recordToolCall();

    if (store && hasProject && payload.toolCall?.name) {
      const name = payload.toolCall.name;
      // Avoid noisy self-logging for read-only dashboard polls
      if (name !== 'crew_ui_get_snapshot') {
        const toolRateLimitObserved = Boolean(payload.error && isRateLimitError(payload.error));
        safeAppendAudit(store, {
          category: payload.error ? 'error' : 'lifecycle',
          agentId: null,
          summary: `Tool ${name} ${payload.error ? `failed: ${payload.error.slice(0, 120)}` : 'completed'}`,
          details: {
            stepIdx: payload.stepIdx ?? null,
            ...(toolRateLimitObserved ? { toolRateLimitObserved: true } : {}),
          },
        });
      }
    }
    return {};
  }

  if (event === 'PreInvocation') {
    const quota = quotaGuard.recordInvocation();

    if (store && hasProject) {
      const project = store.getProject();
      const prevHealth = store.getContextHealth();
      const convId = payload.conversationId ?? null;
      const sameConv = prevHealth.conversationId === convId;

      const health = estimateContextHealth({
        conversationId: convId,
        transcriptPath: payload.transcriptPath,
        stepCount: (payload.initialNumSteps ?? 0) + (payload.invocationNum ?? 0),
        rolloverMode: project?.rolloverMode ?? 'pause_and_prompt',
      });

      const lastNotifiedLevel = sameConv ? (prevHealth.lastNotifiedLevel ?? 'healthy') : 'healthy';
      const lastNotifiedStepCount = sameConv ? (prevHealth.lastNotifiedStepCount ?? 0) : 0;
      const lastNotifiedQuotaStatus = prevHealth.lastNotifiedQuotaStatus ?? 'ok';

      health.lastNotifiedLevel = health.level === 'healthy' ? 'healthy' : lastNotifiedLevel;
      health.lastNotifiedStepCount =
        health.level === 'healthy' ? 0 : lastNotifiedStepCount;
      health.lastNotifiedQuotaStatus =
        quota.state.status === 'ok' ? 'ok' : lastNotifiedQuotaStatus;

      // Priority 1: 5-Hour Quota Auto-Safe-Stop Endpoint (always enforce immediately)
      if (quota.state.status === 'cooldown_paused') {
        store.saveContextHealth(health);
        return {
          injectSteps: [
            {
              errorMessage: {
                userMessage:
                  `Helion Crew paused safely at 5-hour quota endpoint (Checkpoint: ${quota.state.safeStopCheckpointId ?? 'saved'}). ` +
                  `Safe to resume after ${quota.safeResumeAfterIso} (or click "Sync / Reset 5h" in the Crew Dashboard).`,
              },
            },
          ],
          terminationBehavior: 'terminate',
        };
      }

      if (quota.state.status === 'safe_stop_required') {
        const cpMgr = new ContextCheckpointManager(store);
        const cp = cpMgr.createCheckpoint({
          reason: 'quota_5h_safe_stop',
          completedSummary: `Automatic 5-hour quota safe-stop triggered at ${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min (rate-limit signals: ${quota.state.rateLimitSignals}).`,
          resumeInstructions:
            'Resume from this verified checkpoint after the 5-hour rolling window resets. Call crew_get_resume_state first.',
          safeResumeAfterIso: quota.safeResumeAfterIso,
        });
        quotaGuard.markSafeStopCompleted(cp.id);
        health.lastNotifiedQuotaStatus = 'safe_stop_required';
        store.saveContextHealth(health);

        return {
          injectSteps: [
            {
              errorMessage: {
                userMessage:
                  `[Helion Crew — 5h Limit Auto-Safe-Stop]\n` +
                  `Approaching 5-hour usage limit (${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min). ` +
                  `Saved verified checkpoint ${cp.id} and halted cleanly.\n` +
                  `Safe resume time: ${quota.safeResumeAfterIso}`,
              },
            },
          ],
          terminationBehavior: 'terminate',
        };
      }

      // Deduplicated soft/critical warnings: inject ONCE per upward threshold transition
      const warnings: string[] = [];
      if (quota.state.status === 'warning' && lastNotifiedQuotaStatus !== 'warning') {
        warnings.push(
          `[5h Quota Warning] ${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m elapsed (stop at ${quota.state.hardStopMinutes}m). Wrap up active step and checkpoint soon.`,
        );
        health.lastNotifiedQuotaStatus = 'warning';
      }

      if (health.level === 'critical') {
        const stepsSinceLast = health.stepCount - lastNotifiedStepCount;
        if (lastNotifiedLevel !== 'critical' || stepsSinceLast >= 15) {
          warnings.push(
            health.rolloverMode === 'auto_new_conversation'
              ? `[CRITICAL CONTEXT ~${health.estimatedPercent}% est.] Finish atomic step, call crew_save_note + crew_create_checkpoint(reason="context_threshold"), and start a fresh rollover chat with .ai-dev-crew/handoff-brief.md.`
              : `[CRITICAL CONTEXT ~${health.estimatedPercent}% est.] Finish atomic step, call crew_create_checkpoint(reason="context_threshold"), pause, and ask user to run /compact or open a new chat.`,
          );
          health.lastNotifiedLevel = 'critical';
          health.lastNotifiedStepCount = health.stepCount;
        }
      } else if (health.level === 'warning' && lastNotifiedLevel === 'healthy') {
        warnings.push(
          `[Context Warning ~${health.estimatedPercent}% est.] Keep outputs brief, flush notes to .ai-dev-crew/notes/, rotate subagents, and checkpoint before 82%.`,
        );
        health.lastNotifiedLevel = 'warning';
        health.lastNotifiedStepCount = health.stepCount;
      }

      store.saveContextHealth(health);

      // Sync real transcript size onto the matching agent (specialist or Atlas coordinator)
      if (project && convId && health.transcriptBytes > 0) {
        const matchedSpecialist = Object.values(project.agents).find(
          (a) => a.id !== 'crew-atlas' && a.lastConversationId === convId,
        );
        const targetAgent = matchedSpecialist ?? project.agents['crew-atlas'];
        if (targetAgent) {
          targetAgent.lastConversationId = convId;
          targetAgent.transcriptBytes = health.transcriptBytes;
          targetAgent.estimatedTokensUsed = Math.max(1, Math.round(health.transcriptBytes / 4));
          targetAgent.tokenMetricSource = 'transcript';
          const winTok = targetAgent.contextWindowTokens ?? 200_000;
          targetAgent.estimatedContextPercent = Math.min(
            100,
            Math.round((targetAgent.estimatedTokensUsed / winTok) * 100),
          );
          store.saveProject(project);
        }
      }

      if (warnings.length > 0) {
        return {
          injectSteps: [
            {
              systemMessage: {
                systemMessage: warnings.join('\n'),
              },
            },
          ],
        };
      }
    }

    return {};
  }

  if (event === 'Stop') {
    if (
      payload.terminationReason === 'MAX_TOKEN_BUDGET_EXCEEDED' ||
      isRateLimitError(payload.error)
    ) {
      quotaGuard.recordRateLimitSignal(payload.error || payload.terminationReason || 'quota_limit');
      if (store && hasProject) {
        const cpMgr = new ContextCheckpointManager(store);
        const quota = quotaGuard.getSummary();
        const cp = cpMgr.createCheckpoint({
          reason: 'quota_5h_safe_stop',
          completedSummary: `Auto-saved checkpoint on ${payload.terminationReason ?? 'rate-limit'} termination.`,
          resumeInstructions: 'Resume from this checkpoint once quota/token budget resets.',
          safeResumeAfterIso: quota.safeResumeAfterIso,
        });
        quotaGuard.markSafeStopCompleted(cp.id);
      }
      // Never force continue on quota/budget exhaustion
      return { decision: 'allow' };
    }

    return { decision: 'allow' };
  }

  return {};
}

// CLI execution when invoked by Antigravity hooks.json
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('hook-runner.mjs') || process.argv[1].endsWith('hook-runner.ts'));

if (isDirectRun) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    raw += chunk;
  });
  process.stdin.on('end', () => {
    let parsedEventName = '';
    try {
      const payload = raw.trim() ? (JSON.parse(raw) as HookPayload) : {};
      parsedEventName = typeof payload.hookEventName === 'string' ? payload.hookEventName : '';
      const result = handleHookPayload(payload);
      process.stdout.write(JSON.stringify(result));
    } catch {
      if (parsedEventName === 'PreToolUse') {
        // Fail-closed for PreToolUse so internal hook errors never silently allow risky tool calls
        process.stdout.write(
          JSON.stringify({
            decision: 'force_ask',
            reason:
              'Helion Crew PreToolUse safety hook encountered an internal error; manual confirmation required.',
          }),
        );
      } else {
        // Fail-open cleanly on malformed stdin or non-blocking hooks so IDE is never wedged
        process.stdout.write('{}');
      }
    }
  });
}
