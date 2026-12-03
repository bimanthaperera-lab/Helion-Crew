import fs from 'node:fs';
import path from 'node:path';
import type { QuotaWindowState } from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';

export interface QuotaSummary {
  state: QuotaWindowState;
  elapsedMinutes: number;
  remainingMinutes: number;
  percentUsed: number;
  safeResumeAfterIso: string;
}

export class QuotaGuard {
  private readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = path.join(path.resolve(dataDir), 'usage-window.json');
  }

  private defaultState(now = new Date()): QuotaWindowState {
    return {
      windowStartIso: now.toISOString(),
      windowDurationMinutes: 300, // 5 hours
      softWarningMinutes: 255, // 4h 15m (85%)
      hardStopMinutes: 280, // 4h 40m (20-min safe-stop buffer)
      invocationCount: 0,
      toolCallCount: 0,
      rateLimitSignals: 0,
      lastRateLimitError: null,
      status: 'ok',
      safeStopCheckpointId: null,
      updatedAt: now.toISOString(),
    };
  }

  load(now = new Date()): QuotaWindowState {
    const state = readJsonSafe<QuotaWindowState | null>(this.filePath, null);
    if (!state) {
      const fresh = this.defaultState(now);
      this.save(fresh);
      return fresh;
    }

    // Auto-rollover window if the full 5h window has cleanly elapsed.
    const startMs = Date.parse(state.windowStartIso);
    const windowMs = state.windowDurationMinutes * 60_000;
    if (!Number.isFinite(startMs) || now.getTime() - startMs >= windowMs) {
      const rolled: QuotaWindowState = {
        ...this.defaultState(now),
        windowDurationMinutes: state.windowDurationMinutes,
        softWarningMinutes: state.softWarningMinutes,
        hardStopMinutes: state.hardStopMinutes,
      };
      this.save(rolled);
      return rolled;
    }

    return this.recomputeStatus(state, now);
  }

  save(state: QuotaWindowState): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    state.updatedAt = new Date().toISOString();
    atomicWriteJson(this.filePath, state);
  }

  private recomputeStatus(state: QuotaWindowState, now = new Date()): QuotaWindowState {
    const elapsedMinutes = Math.max(0, (now.getTime() - Date.parse(state.windowStartIso)) / 60_000);
    if (state.status === 'cooldown_paused') {
      return state;
    }
    if (state.rateLimitSignals > 0 || elapsedMinutes >= state.hardStopMinutes) {
      state.status = 'safe_stop_required';
    } else if (elapsedMinutes >= state.softWarningMinutes) {
      state.status = 'warning';
    } else {
      state.status = 'ok';
    }
    return state;
  }

  recordInvocation(now = new Date()): QuotaSummary {
    const state = this.load(now);
    state.invocationCount += 1;
    this.recomputeStatus(state, now);
    this.save(state);
    return this.getSummary(now);
  }

  recordToolCall(now = new Date()): QuotaSummary {
    const state = this.load(now);
    state.toolCallCount += 1;
    this.recomputeStatus(state, now);
    this.save(state);
    return this.getSummary(now);
  }

  recordRateLimitSignal(errorText: string, now = new Date()): QuotaSummary {
    const state = this.load(now);
    state.rateLimitSignals += 1;
    state.lastRateLimitError = errorText.slice(0, 300);
    state.status = 'safe_stop_required';
    this.save(state);
    return this.getSummary(now);
  }

  markSafeStopCompleted(checkpointId: string, now = new Date()): QuotaSummary {
    const state = this.load(now);
    state.status = 'cooldown_paused';
    state.safeStopCheckpointId = checkpointId;
    this.save(state);
    return this.getSummary(now);
  }

  configure(options: {
    resetWindowNow?: boolean;
    windowStartIso?: string;
    softWarningMinutes?: number;
    hardStopMinutes?: number;
  }): QuotaSummary {
    const now = new Date();
    const state = this.load(now);
    if (options.resetWindowNow) {
      state.windowStartIso = now.toISOString();
      state.invocationCount = 0;
      state.toolCallCount = 0;
      state.rateLimitSignals = 0;
      state.lastRateLimitError = null;
      state.status = 'ok';
      state.safeStopCheckpointId = null;
    } else if (options.windowStartIso) {
      state.windowStartIso = options.windowStartIso;
      state.status = 'ok';
      state.safeStopCheckpointId = null;
    }
    if (options.softWarningMinutes !== undefined) {
      state.softWarningMinutes = options.softWarningMinutes;
    }
    if (options.hardStopMinutes !== undefined) {
      state.hardStopMinutes = options.hardStopMinutes;
    }
    this.recomputeStatus(state, now);
    this.save(state);
    return this.getSummary(now);
  }

  getSummary(now = new Date()): QuotaSummary {
    const state = this.load(now);
    const startMs = Date.parse(state.windowStartIso);
    const elapsedMinutes = Math.max(0, Math.round((now.getTime() - startMs) / 60_000));
    const remainingMinutes = Math.max(0, state.windowDurationMinutes - elapsedMinutes);
    const percentUsed = Math.min(
      100,
      Math.round((elapsedMinutes / state.windowDurationMinutes) * 100),
    );
    const safeResumeAfterIso = new Date(startMs + state.windowDurationMinutes * 60_000).toISOString();
    return {
      state,
      elapsedMinutes,
      remainingMinutes,
      percentUsed,
      safeResumeAfterIso,
    };
  }
}
