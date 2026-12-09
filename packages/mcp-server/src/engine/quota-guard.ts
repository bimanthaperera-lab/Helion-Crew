import fs from 'node:fs';
import path from 'node:path';
import type { QuotaWindowState } from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe, withFileLock } from '../store/workspace-store.js';

export interface QuotaSummary {
  state: QuotaWindowState;
  elapsedMinutes: number;
  remainingMinutes: number;
  percentUsed: number;
  safeResumeAfterIso: string;
}

const VALID_QUOTA_STATUSES = new Set<QuotaWindowState['status']>([
  'ok',
  'warning',
  'safe_stop_required',
  'cooldown_paused',
]);

function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

function sanitizeFiniteNumber(
  value: unknown,
  fallback: number,
  min: number,
  max?: number,
): { value: number; repaired: boolean } {
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    (max === undefined || value <= max)
  ) {
    return { value, repaired: false };
  }
  return { value: fallback, repaired: true };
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

  private sanitizeLoadedState(
    raw: Partial<Record<keyof QuotaWindowState, unknown>>,
    now: Date,
  ): { state: QuotaWindowState; validStart: boolean; repaired: boolean } {
    const defaults = this.defaultState(now);
    let repaired = false;

    const validStart = isValidIsoTimestamp(raw.windowStartIso);
    if (!validStart) repaired = true;
    const windowStartIso = validStart ? (raw.windowStartIso as string) : defaults.windowStartIso;

    const dur = sanitizeFiniteNumber(raw.windowDurationMinutes, defaults.windowDurationMinutes, 1, 1440);
    if (dur.repaired) repaired = true;

    const softFallback = Math.min(defaults.softWarningMinutes, dur.value);
    const soft = sanitizeFiniteNumber(raw.softWarningMinutes, softFallback, 0, dur.value);
    if (soft.repaired) repaired = true;

    const hardFallback = Math.min(defaults.hardStopMinutes, dur.value);
    const hard = sanitizeFiniteNumber(raw.hardStopMinutes, hardFallback, 0, dur.value);
    if (hard.repaired) repaired = true;

    const inv = sanitizeFiniteNumber(raw.invocationCount, 0, 0);
    if (inv.repaired) repaired = true;

    const tools = sanitizeFiniteNumber(raw.toolCallCount, 0, 0);
    if (tools.repaired) repaired = true;

    const rl = sanitizeFiniteNumber(raw.rateLimitSignals, 0, 0);
    if (rl.repaired) repaired = true;

    const statusValid =
      typeof raw.status === 'string' &&
      VALID_QUOTA_STATUSES.has(raw.status as QuotaWindowState['status']);
    if (!statusValid) repaired = true;
    const status: QuotaWindowState['status'] = statusValid
      ? (raw.status as QuotaWindowState['status'])
      : 'ok';

    const lastRateLimitError =
      typeof raw.lastRateLimitError === 'string'
        ? raw.lastRateLimitError
        : raw.lastRateLimitError === null || raw.lastRateLimitError === undefined
          ? null
          : ((repaired = true), null);

    const safeStopCheckpointId =
      typeof raw.safeStopCheckpointId === 'string'
        ? raw.safeStopCheckpointId
        : raw.safeStopCheckpointId === null || raw.safeStopCheckpointId === undefined
          ? null
          : ((repaired = true), null);

    const updatedAtValid = isValidIsoTimestamp(raw.updatedAt);
    if (!updatedAtValid) repaired = true;
    const updatedAt = updatedAtValid ? (raw.updatedAt as string) : now.toISOString();

    return {
      state: {
        windowStartIso,
        windowDurationMinutes: dur.value,
        softWarningMinutes: soft.value,
        hardStopMinutes: hard.value,
        invocationCount: Math.floor(inv.value),
        toolCallCount: Math.floor(tools.value),
        rateLimitSignals: Math.floor(rl.value),
        lastRateLimitError,
        status,
        safeStopCheckpointId,
        updatedAt,
      },
      validStart,
      repaired,
    };
  }

  load(now = new Date()): QuotaWindowState {
    return withFileLock(this.filePath, () => {
      const raw = readJsonSafe<Partial<Record<keyof QuotaWindowState, unknown>> | null>(
        this.filePath,
        null,
      );
      if (!raw) {
        const fresh = this.defaultState(now);
        this.save(fresh);
        return fresh;
      }

      const { state, validStart, repaired } = this.sanitizeLoadedState(raw, now);

      // Auto-rollover window if start timestamp was corrupt or the full window has cleanly elapsed.
      const startMs = Date.parse(state.windowStartIso);
      const windowMs = state.windowDurationMinutes * 60_000;
      if (!validStart || !Number.isFinite(startMs) || now.getTime() - startMs >= windowMs) {
        const rolled: QuotaWindowState = {
          ...this.defaultState(now),
          windowDurationMinutes: state.windowDurationMinutes,
          softWarningMinutes: state.softWarningMinutes,
          hardStopMinutes: state.hardStopMinutes,
        };
        this.save(rolled);
        return rolled;
      }

      const computed = this.recomputeStatus(state, now);
      if (repaired) {
        this.save(computed);
      }
      return computed;
    });
  }

  save(state: QuotaWindowState): void {
    withFileLock(this.filePath, () => {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      state.updatedAt = new Date().toISOString();
      atomicWriteJson(this.filePath, state);
    });
  }

  private recomputeStatus(state: QuotaWindowState, now = new Date()): QuotaWindowState {
    const parsedStart = Date.parse(state.windowStartIso);
    const startMs = Number.isFinite(parsedStart) ? parsedStart : now.getTime();
    const elapsedMinutes = Math.max(0, (now.getTime() - startMs) / 60_000);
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

  private buildSummary(state: QuotaWindowState, now = new Date()): QuotaSummary {
    const parsedStart = Date.parse(state.windowStartIso);
    const startMs = Number.isFinite(parsedStart) ? parsedStart : now.getTime();
    const duration =
      Number.isFinite(state.windowDurationMinutes) && state.windowDurationMinutes > 0
        ? state.windowDurationMinutes
        : 300;
    const elapsedMinutes = Math.max(0, Math.round((now.getTime() - startMs) / 60_000));
    const remainingMinutes = Math.max(0, duration - elapsedMinutes);
    const percentUsed = Math.min(100, Math.round((elapsedMinutes / duration) * 100));
    const safeResumeAfterIso = new Date(startMs + duration * 60_000).toISOString();
    return {
      state,
      elapsedMinutes,
      remainingMinutes,
      percentUsed,
      safeResumeAfterIso,
    };
  }

  recordInvocation(now = new Date()): QuotaSummary {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.invocationCount += 1;
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }

  recordToolCall(now = new Date()): QuotaSummary {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.toolCallCount += 1;
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }

  recordRateLimitSignal(errorText: string, now = new Date()): QuotaSummary {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.rateLimitSignals += 1;
      state.lastRateLimitError = errorText.slice(0, 300);
      state.status = 'safe_stop_required';
      this.save(state);
      return this.buildSummary(state, now);
    });
  }

  markSafeStopCompleted(checkpointId: string, now = new Date()): QuotaSummary {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.status = 'cooldown_paused';
      state.safeStopCheckpointId = checkpointId;
      this.save(state);
      return this.buildSummary(state, now);
    });
  }

  configure(options: {
    resetWindowNow?: boolean;
    windowStartIso?: string;
    softWarningMinutes?: number;
    hardStopMinutes?: number;
  }): QuotaSummary {
    return withFileLock(this.filePath, () => {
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
        if (!isValidIsoTimestamp(options.windowStartIso)) {
          throw new Error(`Invalid windowStartIso timestamp: ${options.windowStartIso}`);
        }
        state.windowStartIso = options.windowStartIso;
        state.status = 'ok';
        state.safeStopCheckpointId = null;
      }
      if (
        options.softWarningMinutes !== undefined &&
        Number.isFinite(options.softWarningMinutes) &&
        options.softWarningMinutes >= 0
      ) {
        state.softWarningMinutes = Math.min(options.softWarningMinutes, state.windowDurationMinutes);
      }
      if (
        options.hardStopMinutes !== undefined &&
        Number.isFinite(options.hardStopMinutes) &&
        options.hardStopMinutes >= 0
      ) {
        state.hardStopMinutes = Math.min(options.hardStopMinutes, state.windowDurationMinutes);
      }
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }

  getSummary(now = new Date()): QuotaSummary {
    const state = this.load(now);
    return this.buildSummary(state, now);
  }
}
