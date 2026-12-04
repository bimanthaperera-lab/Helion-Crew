import type { DashboardSnapshot, QuotaWindowState } from '@ai-dev-crew/shared';

export interface QuotaSummaryPayload {
  state: QuotaWindowState;
  elapsedMinutes: number;
  remainingMinutes: number;
  percentUsed: number;
  safeResumeAfterIso: string;
}

export interface DashboardPayload extends DashboardSnapshot {
  quotaSummary?: QuotaSummaryPayload;
  focusTab?: 'overview' | 'projects' | 'agents' | 'approvals' | 'skills' | 'logs' | 'memory' | 'settings';
}
