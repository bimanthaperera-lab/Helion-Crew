import fs from 'node:fs';
import crypto from 'node:crypto';
import type { Checkpoint, ContextHealth, ContextRolloverMode } from '@ai-dev-crew/shared';
import type { WorkspaceStore } from '../store/workspace-store.js';
import { getGitHeadSha } from './git-checkpoint.js';

// Conservative transcript heuristic thresholds (never claims exact model token count).
// A ~600 KB compact transcript or ~120 steps signals heavy context accumulation.
const ESTIMATED_MAX_TRANSCRIPT_BYTES = 600_000;
const ESTIMATED_MAX_STEPS = 120;
const SOFT_WARNING_PERCENT = 70;
const CRITICAL_THRESHOLD_PERCENT = 82;

export function estimateContextHealth(params: {
  conversationId: string | null;
  transcriptPath?: string;
  stepCount: number;
  rolloverMode: ContextRolloverMode;
}): ContextHealth {
  let transcriptBytes = 0;
  if (params.transcriptPath) {
    try {
      if (fs.existsSync(params.transcriptPath)) {
        transcriptBytes = fs.statSync(params.transcriptPath).size;
      }
    } catch {
      // ignore unreadable path
    }
  }

  const byteRatio = Math.min(1, transcriptBytes / ESTIMATED_MAX_TRANSCRIPT_BYTES);
  const stepRatio = Math.min(1, Math.max(0, params.stepCount) / ESTIMATED_MAX_STEPS);
  const estimatedPercent = Math.min(100, Math.round(Math.max(byteRatio, stepRatio) * 100));

  let level: ContextHealth['level'] = 'healthy';
  if (estimatedPercent >= CRITICAL_THRESHOLD_PERCENT) {
    level = 'critical';
  } else if (estimatedPercent >= SOFT_WARNING_PERCENT) {
    level = 'warning';
  }

  return {
    conversationId: params.conversationId,
    transcriptBytes,
    stepCount: Math.max(0, params.stepCount),
    estimatedPercent,
    level,
    rolloverMode: params.rolloverMode,
    metricSource: 'estimated_transcript_steps',
    updatedAt: new Date().toISOString(),
  };
}

export class ContextCheckpointManager {
  constructor(private readonly store: WorkspaceStore) {}

  createCheckpoint(input: {
    reason: Checkpoint['reason'];
    completedSummary: string;
    keyDecisions?: string[];
    resumeInstructions: string;
    safeResumeAfterIso?: string | null;
  }): Checkpoint {
    const project = this.store.getProject();
    if (!project) {
      throw new Error('Cannot create checkpoint: project is not initialized in this workspace.');
    }

    const tasks = this.store.getTasks();
    const approvals = this.store.getApprovals();
    const existing = this.store.getCheckpoints();
    const nextNum = String(existing.length + 1).padStart(3, '0');
    const id = `cp-${nextNum}-${crypto.randomBytes(2).toString('hex')}`;

    const gitCommitSha = getGitHeadSha(this.store.workspacePath);
    const checkpoint: Checkpoint = {
      id,
      projectId: project.projectId,
      reason: input.reason,
      phase: project.currentPhase,
      gitCommitSha,
      completedSummary: input.completedSummary,
      pendingTaskIds: tasks
        .filter((t) => t.status === 'pending' || t.status === 'in_progress' || t.status === 'blocked')
        .map((t) => t.id),
      pendingApprovalIds: approvals.filter((a) => a.status === 'pending').map((a) => a.id),
      keyDecisions: input.keyDecisions ?? [],
      resumeInstructions: input.resumeInstructions,
      safeResumeAfterIso: input.safeResumeAfterIso ?? null,
      createdAt: new Date().toISOString(),
    };

    this.store.saveCheckpoint(checkpoint);

    if (input.reason === 'context_threshold') {
      project.status = 'paused_context';
      this.store.saveProject(project);
    } else if (input.reason === 'quota_5h_safe_stop') {
      project.status = 'paused_quota_5h';
      this.store.saveProject(project);
    }

    this.store.appendAudit({
      category: 'checkpoint',
      agentId: 'crew-atlas',
      summary: `Saved verified checkpoint ${checkpoint.id} (${input.reason}) at Phase ${project.currentPhase}`,
      details: {
        checkpointId: checkpoint.id,
        gitCommitSha,
        pendingTasks: checkpoint.pendingTaskIds.length,
        pendingApprovals: checkpoint.pendingApprovalIds.length,
      },
    });

    return checkpoint;
  }

  getLatestCheckpoint(): Checkpoint | null {
    const list = this.store.getCheckpoints();
    return list[0] ?? null;
  }
}
