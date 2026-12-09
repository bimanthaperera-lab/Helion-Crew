import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import {
  AGENT_CATALOG,
  ANTIGRAVITY_MODEL_TIERS,
  LIFECYCLE_PHASES,
  TEAM_LABELS,
  WORKFLOW_PROFILES,
  type AgentTeam,
  type ContextRolloverMode,
  type DashboardTheme,
  type ModelRoutingPolicy,
  type NewProjectLaunchResult,
  type PermissionPreferences,
  type PermissionProfile,
  type TokenEfficiencyMode,
  type WorkflowProfile,
  type WorkflowProfilePreference,
} from '@ai-dev-crew/shared';
import type { DashboardPayload, QuotaSummaryPayload } from './types.js';
import { AgentDetailDrawer } from './components/AgentDetailDrawer.js';
import { ApprovalQueue } from './components/ApprovalQueue.js';
import { ActivityLog } from './components/ActivityLog.js';
import { MemoryPanel } from './components/MemoryPanel.js';
import { SkillsManagerPanel } from './components/SkillsManagerPanel.js';
import { CreateAgentForm, type NewAgentPayload } from './components/CreateAgentForm.js';
import { ProjectUsagePanel } from './components/ProjectUsagePanel.js';
import {
  PushNotifications,
  type NotificationTone,
  type PushNotificationItem,
} from './components/PushNotifications.js';
import { SettingsPanel } from './components/SettingsPanel.js';
import {
  NewProjectModal,
  type ManualLaunchHandoff,
  type StartNewProjectPayload,
} from './components/NewProjectModal.js';
import {
  AgentRoleIcon,
  IconActivity,
  IconAlertTriangle,
  IconBookmark,
  IconCheck,
  IconClock,
  IconFolderKanban,
  IconGauge,
  IconLayers,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconShieldAlert,
  IconShieldCheck,
  IconSparkles,
  IconTerminal,
  IconUsers,
  IconX,
} from './components/Icons.js';
import brandLogo from './assets/logo.svg';

type TabKey = 'overview' | 'projects' | 'approvals' | 'skills' | 'logs' | 'memory';

const VALID_TABS = new Set<TabKey>([
  'overview',
  'projects',
  'approvals',
  'skills',
  'logs',
  'memory',
]);

function normalizeFocusTab(focusTab: string | undefined): TabKey | null {
  if (!focusTab) return null;
  if (focusTab === 'agents') return 'overview';
  if (VALID_TABS.has(focusTab as TabKey)) return focusTab as TabKey;
  return 'overview';
}

const TEAM_ORDER: AgentTeam[] = [
  'management_analysis',
  'design',
  'development',
  'quality_ops',
  'custom',
];

function computeQuotaFallback(payload: DashboardPayload | null): QuotaSummaryPayload | null {
  if (!payload) return null;
  if (payload.quotaSummary) return payload.quotaSummary;
  const s = payload.quotaState;
  const startMs = Date.parse(s.windowStartIso);
  const elapsedMinutes = Math.max(0, Math.round((Date.now() - startMs) / 60_000));
  const remainingMinutes = Math.max(0, s.windowDurationMinutes - elapsedMinutes);
  const percentUsed = Math.min(100, Math.round((elapsedMinutes / s.windowDurationMinutes) * 100));
  const safeResumeAfterIso = new Date(startMs + s.windowDurationMinutes * 60_000).toISOString();
  return { state: s, elapsedMinutes, remainingMinutes, percentUsed, safeResumeAfterIso };
}

function toFileUri(workspacePath: string, relativePath: string): string {
  const joined = `${workspacePath.replace(/[\\/]+$/, '')}/${relativePath.replace(/^[\\/]+/, '')}`;
  const normalized = joined.replace(/\\/g, '/');
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`;
}

function formatTokenCount(tokens: number): string {
  if (tokens <= 0) return '0';
  if (tokens >= 1_000_000) {
    const val = tokens / 1_000_000;
    return Number.isInteger(val) ? `${val}M` : `${val.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const val = tokens / 1_000;
    return val >= 100 || Number.isInteger(val) ? `${Math.round(val)}k` : `${val.toFixed(1)}k`;
  }
  return String(tokens);
}

function extractToolError(
  res: { content?: unknown; isError?: boolean },
  fallback: string,
): string {
  if (Array.isArray(res.content)) {
    const texts = res.content
      .filter(
        (block): block is { type: 'text'; text: string } =>
          typeof block === 'object' &&
          block !== null &&
          (block as { type?: unknown }).type === 'text' &&
          typeof (block as { text?: unknown }).text === 'string' &&
          (block as { text: string }).text.trim().length > 0,
      )
      .map((block) => block.text.trim());
    if (texts.length > 0) {
      return texts.join('\n');
    }
  }
  return fallback;
}

function formatErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export const AppRoot: React.FC = () => {
  const appRef = useRef<App | null>(null);
  const inFlightRef = useRef(false);
  const snapshotSeqRef = useRef(0);
  const activeWorkspaceRef = useRef<string | undefined>(undefined);
  const themeSaveInFlightRef = useRef(0);
  const themeSeqRef = useRef(0);

  const [connected, setConnected] = useState(false);
  const [canMessage, setCanMessage] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [selectedWorkspace, setSelectedWorkspace] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [agentFilter, setAgentFilter] = useState<'all' | 'active' | 'inactive' | 'working' | 'error'>('all');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [showCreateAgent, setShowCreateAgent] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectHandoff, setNewProjectHandoff] = useState<ManualLaunchHandoff | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAllPhases, setShowAllPhases] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notifications, setNotifications] = useState<PushNotificationItem[]>([]);
  const notifTimersRef = useRef<Map<string, number>>(new Map());
  const alertBaselineWsRef = useRef<string | null>(null);
  const seenPendingApprovalIdsRef = useRef<Set<string>>(new Set());
  const seenFailedTaskIdsRef = useRef<Set<string>>(new Set());
  const lastQuotaStatusRef = useRef<string | null>(null);
  const lastContextLevelRef = useRef<string | null>(null);
  const [hostTheme, setHostTheme] = useState<'dark' | 'light'>('dark');
  const [theme, setTheme] = useState<DashboardTheme>(() => {
    try {
      const saved = window.localStorage.getItem('helion-crew-theme');
      if (
        saved === 'helion-midnight' ||
        saved === 'helion-light' ||
        saved === 'graphite-slate' ||
        saved === 'host'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors in restricted iframe
    }
    return 'helion-midnight';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme === 'host' ? hostTheme : '';
    try {
      window.localStorage.setItem('helion-crew-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, hostTheme]);

  useEffect(() => {
    if (data?.dashboardTheme && themeSaveInFlightRef.current === 0) {
      setTheme(data.dashboardTheme);
    }
  }, [data?.dashboardTheme]);

  const dismissNotification = useCallback((id: string) => {
    const timer = notifTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      notifTimersRef.current.delete(id);
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pushNotification = useCallback(
    (input: {
      tone: NotificationTone;
      title: string;
      message?: string;
      durationMs?: number;
      actionLabel?: string;
      onAction?: () => void;
    }) => {
      const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs =
        input.durationMs ?? (input.tone === 'error' || input.tone === 'warning' ? 6000 : 4200);
      const item: PushNotificationItem = {
        id,
        tone: input.tone,
        title: input.title,
        message: input.message,
        durationMs,
        actionLabel: input.actionLabel,
        onAction: input.onAction,
      };
      setNotifications((prev) => {
        const next = [...prev, item];
        while (next.length > 3) {
          const evicted = next.shift();
          if (evicted) {
            const oldTimer = notifTimersRef.current.get(evicted.id);
            if (oldTimer !== undefined) {
              window.clearTimeout(oldTimer);
              notifTimersRef.current.delete(evicted.id);
            }
          }
        }
        return next;
      });
      const timer = window.setTimeout(() => {
        notifTimersRef.current.delete(id);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }, durationMs);
      notifTimersRef.current.set(id, timer);
    },
    [],
  );

  useEffect(() => {
    const timers = notifTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const callUiTool = useCallback(
    async <T = Record<string, unknown>>(
      name: string,
      args?: Record<string, unknown>,
      options?: { timeout?: number },
    ): Promise<T> => {
      const app = appRef.current;
      if (!app) {
        throw new Error('Dashboard is not connected to Helion Crew server.');
      }
      const res = await app.callServerTool({ name, arguments: args ?? {} }, options);
      if (res.isError) {
        throw new Error(extractToolError(res, `Tool ${name} failed`));
      }
      return (res.structuredContent ?? {}) as T;
    },
    [],
  );

  const applyMutationSnapshot = useCallback(
    (
      snapshot: DashboardPayload | undefined,
      quotaSummary?: QuotaSummaryPayload,
      expectedWorkspace?: string,
    ) => {
      if (!snapshot) return;
      if (
        activeWorkspaceRef.current !== undefined &&
        expectedWorkspace !== activeWorkspaceRef.current
      ) {
        return;
      }
      snapshotSeqRef.current += 1;
      setData({ ...snapshot, quotaSummary });
    },
    [],
  );

  const handleThemeChange = async (nextTheme: DashboardTheme) => {
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setTheme(nextTheme);
    if (!appRef.current) return;
    const themeSeq = ++themeSeqRef.current;
    themeSaveInFlightRef.current += 1;
    snapshotSeqRef.current += 1;
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_set_theme', {
        workspacePath: reqWorkspace,
        theme: nextTheme,
      });
      if (themeSeq === themeSeqRef.current) {
        applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      }
    } catch {
      // Keep local theme applied silently even if backend persistence fails transiently
    } finally {
      themeSaveInFlightRef.current = Math.max(0, themeSaveInFlightRef.current - 1);
    }
  };

  const refreshSnapshot = useCallback(
    async (ws?: string, options?: { isBackgroundPoll?: boolean }) => {
      if (!appRef.current) return;
      const isBackgroundPoll = Boolean(options?.isBackgroundPoll);
      if (isBackgroundPoll && inFlightRef.current) return;

      const targetWs = ws || undefined;
      const seq = ++snapshotSeqRef.current;
      if (isBackgroundPoll) {
        inFlightRef.current = true;
      }
      try {
        const structured = await callUiTool<DashboardPayload>(
          'crew_ui_get_snapshot',
          targetWs ? { workspacePath: targetWs } : {},
        );
        // Drop stale response superseded by a newer poll, workspace switch, or mutation
        if (seq !== snapshotSeqRef.current) return;
        // Drop background poll response if active workspace changed while in flight
        if (isBackgroundPoll && targetWs !== activeWorkspaceRef.current) return;
        if (
          targetWs !== undefined &&
          activeWorkspaceRef.current !== undefined &&
          targetWs !== activeWorkspaceRef.current
        ) {
          return;
        }
        if (structured && Object.keys(structured).length > 0) {
          setData(structured);
          if (structured.project?.workspacePath && !targetWs) {
            activeWorkspaceRef.current = structured.project.workspacePath;
            setSelectedWorkspace(structured.project.workspacePath);
          }
        }
      } catch {
        // Ignore transient poll errors while view unmounts
      } finally {
        if (isBackgroundPoll) {
          inFlightRef.current = false;
        }
      }
    },
    [callUiTool],
  );

  const handleSwitchWorkspace = useCallback(
    async (nextWorkspace: string) => {
      const normalized = nextWorkspace || undefined;
      activeWorkspaceRef.current = normalized;
      snapshotSeqRef.current += 1;
      setSelectedWorkspace(nextWorkspace);
      await refreshSnapshot(normalized);
    },
    [refreshSnapshot],
  );

  useEffect(() => {
    let cancelled = false;
    const app = new App({ name: 'Helion Crew Dashboard', version: '1.0.0' }, {});
    appRef.current = app;

    // Register handlers BEFORE connect() per MCP Apps spec
    app.ontoolresult = (result) => {
      if (cancelled || result.isError) return;
      const structured = result.structuredContent as unknown as DashboardPayload | undefined;
      if (structured) {
        snapshotSeqRef.current += 1;
        setData(structured);
        if (structured.project?.workspacePath) {
          activeWorkspaceRef.current = structured.project.workspacePath;
          setSelectedWorkspace(structured.project.workspacePath);
        }
        if (structured.focusTab === 'settings') {
          setShowSettings(true);
        } else if (structured.focusTab) {
          setShowSettings(false);
          const normalizedTab = normalizeFocusTab(structured.focusTab);
          if (normalizedTab) {
            setActiveTab(normalizedTab);
          }
        }
      }
    };

    app.onhostcontextchanged = (ctx) => {
      if (cancelled) return;
      if (ctx.theme === 'light' || ctx.theme === 'dark') {
        setHostTheme(ctx.theme);
      }
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    app
      .connect()
      .then(() => {
        if (cancelled) {
          try {
            void Promise.resolve(app.close?.()).catch(() => {});
          } catch {
            // ignore close errors on late connect
          }
          return;
        }
        setConnected(true);
        const ctx = app.getHostContext();
        if (ctx?.theme === 'light' || ctx?.theme === 'dark') {
          setHostTheme(ctx.theme);
        }
        if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

        const caps = app.getHostCapabilities() as Record<string, unknown> | undefined;
        setCanMessage(Boolean(caps && 'message' in caps && caps.message));
        void refreshSnapshot(activeWorkspaceRef.current);
      })
      .catch(() => {
        if (!cancelled) {
          setConnected(false);
        }
      });

    return () => {
      cancelled = true;
      if (appRef.current === app) {
        appRef.current = null;
      }
      setConnected(false);
      try {
        void Promise.resolve(app.close?.()).catch(() => {});
      } catch {
        // ignore close errors on unmount
      }
    };
  }, [refreshSnapshot]);

  // Single-flight background polling (paused when document hidden)
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSnapshot(activeWorkspaceRef.current ?? (selectedWorkspace || undefined), {
          isBackgroundPoll: true,
        });
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [connected, selectedWorkspace, refreshSnapshot]);

  const handleResolveApproval = async (
    approvalId: string,
    decision: 'approved' | 'rejected',
    userComment: string,
  ) => {
    const app = appRef.current;
    if (!app) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_resolve_approval', {
        workspacePath: reqWorkspace,
        approvalId,
        decision,
        userComment: userComment || undefined,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      if (canMessage) {
        let chatNotified = false;
        let chatError: string | null = null;
        try {
          const msgRes = await app.sendMessage({
            role: 'user',
            content: [
              {
                type: 'text',
                text: `[Crew Dashboard] Approval ${approvalId} ${decision.toUpperCase()}${userComment ? ` — Note: ${userComment}` : ''}. Please proceed accordingly.`,
              },
            ],
          });
          if (msgRes?.isError) {
            chatError = extractToolError(
              msgRes as { content?: unknown; isError?: boolean },
              'Host rejected the chat notification.',
            );
          } else {
            chatNotified = true;
          }
        } catch (sendErr) {
          chatError = formatErrorMessage(sendErr);
        }

        if (chatNotified) {
          pushNotification({
            tone: decision === 'approved' ? 'success' : 'warning',
            title: decision === 'approved' ? 'Approval granted' : 'Approval rejected',
            message: 'Decision recorded and Atlas was notified in chat.',
          });
        } else {
          pushNotification({
            tone: 'warning',
            title:
              decision === 'approved'
                ? 'Approval saved (chat not notified)'
                : 'Rejection saved (chat not notified)',
            message: `Decision was saved on disk, but the chat notification could not be sent${chatError ? ` (${chatError})` : ''}. Return to your project chat to resume Atlas.`,
          });
        }
      } else {
        pushNotification({
          tone: decision === 'approved' ? 'success' : 'warning',
          title: decision === 'approved' ? 'Approval granted' : 'Approval rejected',
          message: 'Decision saved. Return to your project chat to resume Atlas.',
        });
      }
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Approval update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateQuota = async (patch: {
    resetWindowNow?: boolean;
    softWarningMinutes?: number;
    hardStopMinutes?: number;
  }) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_update_quota', {
        workspacePath: reqWorkspace,
        ...patch,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      if (patch.resetWindowNow) {
        pushNotification({
          tone: 'info',
          title: '5-hour quota reset',
          message: 'Rolling quota timer synced and reset to 0m.',
        });
      }
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Quota update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRolloverChange = async (mode: ContextRolloverMode) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_set_rollover_mode', {
        workspacePath: reqWorkspace,
        mode,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Rollover update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCheckpoint = async (note: string) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_create_checkpoint', {
        workspacePath: reqWorkspace,
        note,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      pushNotification({
        tone: 'success',
        title: 'Checkpoint saved',
        message: 'Verified checkpoint and handoff brief written to disk.',
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Checkpoint failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportGitHubSkills = async (repoUrl: string, skillPaths?: string[]) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        outcome?: { imported?: unknown[]; duplicates?: unknown[] };
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_import_github', {
        workspacePath: reqWorkspace,
        repoUrl,
        skillPaths,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      pushNotification({
        tone: 'success',
        title: 'GitHub skills imported',
        message: `Imported ${body.outcome?.imported?.length ?? 0} skill(s) from ${repoUrl} (${body.outcome?.duplicates?.length ?? 0} duplicate(s) skipped).`,
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'GitHub import failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSkill = async (skillId: string, enabled: boolean) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_toggle', {
        workspacePath: reqWorkspace,
        skillId,
        enabled,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Skill toggle failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAssignSkill = async (skillId: string, agentIds: string[]) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_assign', {
        workspacePath: reqWorkspace,
        skillId,
        agentIds,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Skill assignment failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSkill = async (skillId: string) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_update', {
        workspacePath: reqWorkspace,
        skillId,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Skill update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSkill = async (skillId: string) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_remove', {
        workspacePath: reqWorkspace,
        skillId,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      pushNotification({
        tone: 'warning',
        title: 'Skill removed',
        message: `Removed "${skillId}" from the skills registry.`,
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Remove skill failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePermissions = async (
    patch: Partial<PermissionPreferences> & { profile?: PermissionProfile },
  ) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        permissionPreferences?: PermissionPreferences;
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_set_permissions', {
        workspacePath: reqWorkspace,
        ...patch,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Permission update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTokenSettings = async (patch: {
    mode?: TokenEfficiencyMode;
    modelRouting?: ModelRoutingPolicy;
    defaultWorkflowProfile?: WorkflowProfilePreference;
    compactSkillBodies?: boolean;
    autoPruneProjectSkills?: boolean;
    compactMcpResponses?: boolean;
    mergeLightweightPhases?: boolean;
    maxSubagentSummaryWords?: number;
  }) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_set_token_settings', {
        workspacePath: reqWorkspace,
        ...patch,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Token settings failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateWorkflowProfile = async (workflowProfile: WorkflowProfile) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_set_workflow_profile', {
        workspacePath: reqWorkspace,
        workflowProfile,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Workflow update failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSlimSkills = async (skillId?: string, restoreFull?: boolean) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_skill_slim', {
        workspacePath: reqWorkspace,
        skillId,
        restoreFull,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Skill slimming failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncProjectSkills = async (restoreAll?: boolean) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_sync_project_skills', {
        workspacePath: reqWorkspace,
        restoreAll,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Stack skill sync failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAgent = async (payload: NewAgentPayload) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        agent?: { id: string; name: string };
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_agent_create', {
        workspacePath: reqWorkspace,
        ...payload,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      setShowCreateAgent(false);
      pushNotification({
        tone: 'success',
        title: 'Custom agent created',
        message: `${body.agent?.name ?? payload.name} (${body.agent?.id ?? ''}) added to the roster.`,
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Failed to create agent',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRenameAgent = async (patch: {
    agentId: string;
    name: string;
    role: string;
    summary: string;
    customInstructions?: string;
  }) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_agent_rename', {
        workspacePath: reqWorkspace,
        ...patch,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Agent rename failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAgent = async (agentId: string) => {
    if (!appRef.current) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_agent_delete', {
        workspacePath: reqWorkspace,
        agentId,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);
      pushNotification({
        tone: 'warning',
        title: 'Custom agent deleted',
        message: `Removed ${agentId} from the crew roster.`,
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Delete agent failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCompactAgentContext = async (agentId: string) => {
    const app = appRef.current;
    if (!app) return;
    const reqWorkspace = activeWorkspaceRef.current ?? (selectedWorkspace || undefined);
    setBusy(true);
    try {
      const body = await callUiTool<{
        outcome?: {
          agentName: string;
          isCoordinator: boolean;
          previousTokens: number;
          compactedTokens: number;
          checkpointId: string | null;
        };
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_compact_agent_context', {
        workspacePath: reqWorkspace,
        agentId,
      });
      applyMutationSnapshot(body.snapshot, body.quotaSummary, reqWorkspace);

      const out = body.outcome;
      if (out?.isCoordinator) {
        let chatNotifyFailed = false;
        if (canMessage) {
          try {
            const msgRes = await app.sendMessage({
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `[Crew Dashboard] Saved compaction checkpoint ${out.checkpointId ?? ''} & compact handoff brief for Atlas. Ready to run /compact or resume in a fresh chat.`,
                },
              ],
            });
            if (msgRes?.isError) {
              chatNotifyFailed = true;
            }
          } catch {
            chatNotifyFailed = true;
          }
        }
        pushNotification({
          tone: chatNotifyFailed ? 'warning' : 'info',
          title: `Atlas handoff compacted (${out.checkpointId ?? 'saved'})`,
          message: chatNotifyFailed
            ? `Brief shrunk to ~${formatTokenCount(out.compactedTokens)} tok and saved on disk, but the chat notification could not be sent. Run /compact in chat (or open a new chat) to compact Atlas's live conversation.`
            : `Brief shrunk to ~${formatTokenCount(out.compactedTokens)} tok. Run /compact in chat (or open a new chat) to compact Atlas's live conversation.`,
          durationMs: 6500,
        });
      } else {
        pushNotification({
          tone: 'success',
          title: `${out?.agentName ?? agentId} context compacted`,
          message: `~${formatTokenCount(out?.previousTokens ?? 0)} -> ~${formatTokenCount(out?.compactedTokens ?? 0)} tok. Saved compact brief & cleared session so next run starts fresh.`,
        });
      }
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Context compact failed',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBrowseWorkspaceFolder = async (initialPath?: string): Promise<string | null> => {
    if (!appRef.current) return null;
    try {
      const body = await callUiTool<{
        selectedPath?: string | null;
        cancelled?: boolean;
        error?: string;
      }>(
        'crew_ui_pick_workspace_folder',
        {
          initialPath: initialPath || selectedWorkspace || data?.defaultProjectsRoot || undefined,
        },
        { timeout: 120_000 },
      );
      if (body.error) {
        pushNotification({
          tone: 'warning',
          title: 'Folder picker unavailable',
          message: body.error,
        });
        return null;
      }
      return body.selectedPath ?? null;
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Could not open folder picker',
        message: formatErrorMessage(err),
      });
      return null;
    }
  };

  const handleStartNewProject = async (payload: StartNewProjectPayload) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const body = await callUiTool<{
        launch?: NewProjectLaunchResult;
        snapshot?: DashboardPayload;
        quotaSummary?: QuotaSummaryPayload;
      }>('crew_ui_start_new_project', {
        ...payload,
        launchViaLanguageServer: !canMessage,
      });

      const launch = body.launch;
      if (!launch) {
        throw new Error('Server did not return project launch details.');
      }

      if (launch.workspacePath) {
        activeWorkspaceRef.current = launch.workspacePath;
        setSelectedWorkspace(launch.workspacePath);
      }
      if (body.snapshot) {
        snapshotSeqRef.current += 1;
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      setShowSettings(false);
      setActiveTab('overview');

      const tierBadge =
        WORKFLOW_PROFILES[launch.project.workflowProfile ?? 'standard'].shortBadge;

      if (canMessage) {
        try {
          const msgRes = (await app.sendMessage({
            role: 'user',
            content: [{ type: 'text', text: launch.kickoffPrompt }],
            _meta: { 'com.google.antigravity/message': { target: 'new' } },
          } as unknown as Parameters<App['sendMessage']>[0])) as {
            isError?: boolean;
            _meta?: Record<string, { conversationId?: string } | undefined>;
          };

          if (!msgRes?.isError) {
            const convId =
              msgRes?._meta?.['com.google.antigravity/message']?.conversationId ?? null;
            if (convId) {
              try {
                const linkBody = await callUiTool<{
                  snapshot?: DashboardPayload;
                  quotaSummary?: QuotaSummaryPayload;
                }>('crew_ui_link_project_conversation', {
                  workspacePath: launch.workspacePath,
                  conversationId: convId,
                });
                applyMutationSnapshot(
                  linkBody.snapshot,
                  linkBody.quotaSummary,
                  launch.workspacePath || undefined,
                );
              } catch {
                // Non-fatal: PreInvocation hook will also bind conversationId automatically
              }
            }
            setShowNewProject(false);
            setNewProjectHandoff(null);
            pushNotification({
              tone: 'success',
              title: `Started "${launch.project.name}" in new chat`,
              message: `${tierBadge} tier · 0% fresh context${convId ? ` · Conv ${convId.slice(0, 8)}` : ''}. Check your Antigravity sidebar for the new conversation.`,
              durationMs: 6500,
            });
            return;
          }
        } catch {
          // Fall through to manual copy-prompt handoff
        }
      }

      if (launch.launchedVia === 'language_server') {
        setShowNewProject(false);
        setNewProjectHandoff(null);
        pushNotification({
          tone: 'success',
          title: `Started "${launch.project.name}" in new chat`,
          message: `${tierBadge} tier · 0% fresh context${launch.conversationId ? ` · Conv ${launch.conversationId.slice(0, 8)}` : ''}.`,
          durationMs: 6500,
        });
        return;
      }

      setNewProjectHandoff({
        projectName: launch.project.name,
        workspacePath: launch.workspacePath,
        kickoffPrompt: launch.kickoffPrompt,
      });
      pushNotification({
        tone: 'info',
        title: `Project "${launch.project.name}" initialized`,
        message: 'Copy the kickoff prompt and open a New Conversation (+) to launch Atlas.',
      });
    } catch (err) {
      pushNotification({
        tone: 'error',
        title: 'Failed to start new project',
        message: formatErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFile = async (relativePath: string) => {
    const app = appRef.current;
    const ws = data?.project?.workspacePath;
    if (!app || !ws) return;
    try {
      const uri = toFileUri(ws, relativePath);
      // Antigravity extension method not in upstream SDK union type
      const result = (await (app.request as (req: unknown, schema: unknown) => Promise<unknown>)(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: { tabType: 'fileView', uri },
        },
        z.object({ isError: z.boolean().optional() }).passthrough(),
      )) as { isError?: boolean } | undefined;
      if (result?.isError) {
        pushNotification({
          tone: 'info',
          title: 'File location',
          message: `${ws}/${relativePath}`,
        });
      }
    } catch {
      pushNotification({
        tone: 'info',
        title: 'File location',
        message: `${ws}/${relativePath}`,
      });
    }
  };

  const handleSelectProject = useCallback(
    async (workspacePath: string, switchToOverview = false) => {
      await handleSwitchWorkspace(workspacePath);
      if (switchToOverview) {
        setActiveTab('overview');
      }
    },
    [handleSwitchWorkspace],
  );

  const handleInspectAgentInProject = useCallback(
    async (workspacePath: string, agentId: string) => {
      if (workspacePath && workspacePath !== activeWorkspaceRef.current) {
        await handleSwitchWorkspace(workspacePath);
      }
      setSelectedAgentId(agentId);
    },
    [handleSwitchWorkspace],
  );

  const quota = useMemo(() => computeQuotaFallback(data), [data]);

  // Proactive floating push alerts ONLY for critical live state transitions (post-initial load)
  useEffect(() => {
    if (!data) return;
    const wsKey = data.project?.workspacePath ?? '__global__';
    const pendingNow = (data.approvals ?? []).filter((a) => a.status === 'pending');
    const failedNow = (data.tasks ?? []).filter((t) => t.status === 'failed');
    const quotaStatus = quota?.state.status ?? 'ok';
    const contextLevel = data.contextHealth?.level ?? 'healthy';

    if (alertBaselineWsRef.current !== wsKey) {
      alertBaselineWsRef.current = wsKey;
      seenPendingApprovalIdsRef.current = new Set(pendingNow.map((a) => a.id));
      seenFailedTaskIdsRef.current = new Set(failedNow.map((t) => t.id));
      lastQuotaStatusRef.current = quotaStatus;
      lastContextLevelRef.current = contextLevel;
      return;
    }

    for (const apr of pendingNow) {
      if (!seenPendingApprovalIdsRef.current.has(apr.id)) {
        seenPendingApprovalIdsRef.current.add(apr.id);
        pushNotification({
          tone: 'warning',
          title: 'Approval required',
          message: apr.action,
          durationMs: 7500,
          actionLabel: 'Review',
          onAction: () => {
            setShowSettings(false);
            setActiveTab('approvals');
          },
        });
      }
    }

    for (const task of failedNow) {
      if (!seenFailedTaskIdsRef.current.has(task.id)) {
        seenFailedTaskIdsRef.current.add(task.id);
        pushNotification({
          tone: 'error',
          title: 'Task failed',
          message: task.title,
          durationMs: 6500,
        });
      }
    }

    if (quotaStatus !== lastQuotaStatusRef.current) {
      if (quotaStatus === 'warning') {
        pushNotification({
          tone: 'warning',
          title: '5-hour quota warning',
          message: `${quota?.elapsedMinutes ?? 0}/${quota?.state.windowDurationMinutes ?? 300}m elapsed — save a checkpoint soon.`,
          durationMs: 7000,
        });
      } else if (quotaStatus === 'safe_stop_required' || quotaStatus === 'cooldown_paused') {
        pushNotification({
          tone: 'error',
          title: '5-hour quota safe-stop active',
          message: 'New subagent launches paused cleanly to protect your window.',
          durationMs: 8000,
        });
      }
      lastQuotaStatusRef.current = quotaStatus;
    }

    if (contextLevel !== lastContextLevelRef.current) {
      if (contextLevel === 'critical') {
        pushNotification({
          tone: 'error',
          title: 'Critical context load',
          message: `Estimated ${data.contextHealth.estimatedPercent}% used — checkpoint and compact recommended.`,
          durationMs: 7500,
        });
      }
      lastContextLevelRef.current = contextLevel;
    }
  }, [data, quota, pushNotification]);
  const catalog = useMemo(
    () => (data?.agentCatalog && data.agentCatalog.length > 0 ? data.agentCatalog : AGENT_CATALOG),
    [data?.agentCatalog],
  );
  const project = data?.project ?? null;
  const tasks = data?.tasks ?? [];
  const approvals = data?.approvals ?? [];
  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  const activeAgentsCount = project
    ? Object.values(project.agents).filter((a) => a.active).length
    : 0;
  const workingAgentsCount = project
    ? Object.values(project.agents).filter((a) => a.status === 'working').length
    : 0;
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const failedTasksCount = tasks.filter((t) => t.status === 'failed').length;
  const overallProgress = tasks.length
    ? Math.round(
        tasks.reduce((acc, t) => acc + (t.status === 'completed' ? 100 : t.progressPercent), 0) /
          tasks.length,
      )
    : 0;
  const hasAutoPrunedSkills = (data?.tokenSavings?.autoPrunedSkillsCount ?? 0) > 0;

  return (
    <div className="app-shell">
      {/* Header Command Bar — Minimal Operational Essentials */}
      <div className="header-bar">
        <div className="brand-title">
          <div className="brand-logo-wrap">
            <img src={brandLogo} alt="Helion Crew" className="brand-logo" />
            <span
              className={`brand-status-dot ${workingAgentsCount > 0 ? 'live-pulse' : connected ? 'online' : ''}`}
              title={workingAgentsCount > 0 ? `${workingAgentsCount} agent(s) working` : connected ? 'Connected' : 'Connecting'}
            />
          </div>
          <div>
            <h1>Helion Crew</h1>
            <div className="brand-sub">
              {project
                ? `${project.name} (${project.projectType}) — ${WORKFLOW_PROFILES[project.workflowProfile ?? 'standard'].shortBadge} · P${project.currentPhase}`
                : '10 core specialists + on-demand skills · Ready for a project'}
            </div>
          </div>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="btn-primary btn-with-icon"
            disabled={busy}
            title="Create an isolated project workspace and launch Atlas in a fresh conversation"
            onClick={() => {
              setNewProjectHandoff(null);
              setShowNewProject(true);
            }}
          >
            <IconPlus size={14} />
            <span>New Project</span>
          </button>
          {data && data.projectsIndex.length > 0 && (
            <select
              className="workspace-select"
              aria-label="Active Project Workspace"
              value={selectedWorkspace}
              onChange={(e) => {
                void handleSwitchWorkspace(e.target.value);
              }}
            >
              {data.projectsIndex.map((p) => (
                <option key={p.projectId} value={p.workspacePath}>
                  {p.name} (Phase {p.currentPhase})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn-with-icon"
            disabled={busy}
            onClick={() => void refreshSnapshot(activeWorkspaceRef.current ?? (selectedWorkspace || undefined))}
          >
            <IconRefresh size={14} className={busy ? 'icon-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className={`icon-only-btn ${showSettings ? 'btn-primary' : ''}`}
            title={showSettings ? 'Back to Dashboard' : 'Helion Crew Settings'}
            aria-label={showSettings ? 'Back to Dashboard' : 'Open Settings'}
            aria-pressed={showSettings}
            onClick={() => setShowSettings((v) => !v)}
          >
            <IconSettings size={15} />
          </button>
        </div>
      </div>

      {showSettings ? (
        <SettingsPanel
          theme={theme}
          tokenOptimization={data?.tokenOptimization}
          tokenSavings={data?.tokenSavings}
          permissionPreferences={data?.permissionPreferences}
          rolloverMode={project?.rolloverMode ?? null}
          quota={quota}
          hasActiveProject={Boolean(project)}
          hasAutoPrunedSkills={hasAutoPrunedSkills}
          busy={busy}
          onBack={() => setShowSettings(false)}
          onThemeChange={(nextTheme) => void handleThemeChange(nextTheme)}
          onUpdateTokenSettings={(patch) => void handleUpdateTokenSettings(patch)}
          onSlimSkills={(skillId, restoreFull) => void handleSlimSkills(skillId, restoreFull)}
          onSyncProjectSkills={(restoreAll) => void handleSyncProjectSkills(restoreAll)}
          onUpdatePermissions={(patch) => void handleUpdatePermissions(patch)}
          onRolloverChange={(mode) => void handleRolloverChange(mode)}
          onUpdateQuota={(patch) => void handleUpdateQuota(patch)}
        />
      ) : (
        <>
      {/* Unified Telemetry Strip */}
      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className="telemetry-icon accent">
              <IconUsers size={14} />
            </span>
            <span className="kpi-label">Active crew</span>
          </div>
          <div className="kpi-value">
            {activeAgentsCount} <span className="kpi-denom">/ {catalog.length}</span>
          </div>
          <div className="kpi-meta">
            {workingAgentsCount > 0 ? (
              <span className="inline-live">
                <span className="live-dot" />
                {workingAgentsCount} working now
              </span>
            ) : (
              '0 working now'
            )}
          </div>
        </div>

        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className="telemetry-icon success">
              <IconActivity size={14} />
            </span>
            <span className="kpi-label">Overall progress</span>
          </div>
          <div className="kpi-value">{overallProgress}%</div>
          <div className="kpi-meta">
            {completedTasksCount} done · {tasks.length} total tasks
          </div>
        </div>

        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className={`telemetry-icon ${pendingApprovals.length > 0 ? 'warning' : 'success'}`}>
              {pendingApprovals.length > 0 ? <IconShieldAlert size={14} /> : <IconShieldCheck size={14} />}
            </span>
            <span className="kpi-label">Pending approvals</span>
          </div>
          <div
            className="kpi-value"
            style={{ color: pendingApprovals.length > 0 ? 'var(--warning)' : 'var(--success)' }}
          >
            {pendingApprovals.length}
          </div>
          <div className="kpi-meta">{approvals.length} total gates logged</div>
        </div>

        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className={`telemetry-icon ${failedTasksCount > 0 ? 'danger' : 'muted'}`}>
              <IconAlertTriangle size={14} />
            </span>
            <span className="kpi-label">Failed tasks</span>
          </div>
          <div
            className="kpi-value"
            style={{ color: failedTasksCount > 0 ? 'var(--danger)' : 'var(--text-primary)' }}
          >
            {failedTasksCount}
          </div>
          <div className="kpi-meta">Auto-reassignment active</div>
        </div>
      </div>

      {/* Context Health & 5-Hour Quota Watchdog */}
      <div className="health-row">
        <div className="card health-card">
          <div className="card-head-row">
            <span className="card-title-icon">
              <IconGauge size={15} />
              <span className="kpi-label">Context health (estimated)</span>
            </span>
            <span className={`badge ${data?.contextHealth.level ?? 'healthy'}`}>
              {data?.contextHealth.estimatedPercent ?? 0}% · {data?.contextHealth.level ?? 'healthy'}
            </span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${data?.contextHealth.estimatedPercent ?? 0}%`,
                background:
                  data?.contextHealth.level === 'critical'
                    ? 'var(--danger)'
                    : data?.contextHealth.level === 'warning'
                      ? 'var(--warning)'
                      : 'var(--success)',
              }}
            />
          </div>
          <div className="card-foot-row">
            <span className="brand-sub">
              Isolated per-agent windows · {data?.contextHealth.stepCount ?? 0} steps
            </span>
            {project && (
              <span className="brand-sub">
                Policy:{' '}
                {project.rolloverMode === 'auto_new_conversation'
                  ? 'Auto New Chat'
                  : 'Pause + /compact'}
              </span>
            )}
          </div>
        </div>

        <div className="card health-card">
          <div className="card-head-row">
            <span className="card-title-icon">
              <IconClock size={15} />
              <span className="kpi-label">5-hour quota safe-stop guard</span>
            </span>
            <span className={`badge ${quota?.state.status ?? 'ok'}`}>
              {quota?.state.status ?? 'ok'}
            </span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${quota?.percentUsed ?? 0}%`,
                background:
                  quota?.state.status === 'safe_stop_required' ||
                  quota?.state.status === 'cooldown_paused'
                    ? 'var(--danger)'
                    : quota?.state.status === 'warning'
                      ? 'var(--warning)'
                      : 'var(--accent)',
              }}
            />
          </div>
          <div className="card-foot-row">
            <span className="brand-sub">
              {quota
                ? `${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m (stop at ${quota.state.hardStopMinutes}m) · ${quota.state.invocationCount} calls`
                : 'Tracking 5h rolling window'}
            </span>
            <button
              className="btn-with-icon"
              disabled={busy}
              onClick={() => void handleUpdateQuota({ resetWindowNow: true })}
            >
              <IconRefresh size={13} />
              <span>Sync / Reset 5h</span>
            </button>
          </div>
        </div>
      </div>

      {/* Adaptive Lifecycle Pipeline Bar */}
      {project && (() => {
        const activeProfileKey: WorkflowProfile = project.workflowProfile ?? 'standard';
        const profileInfo = WORKFLOW_PROFILES[activeProfileKey];
        const skippedPhasesCount = LIFECYCLE_PHASES.filter(
          (p) => project.phaseStatus[String(p.number)] === 'skipped',
        ).length;
        const visiblePhases = showAllPhases
          ? LIFECYCLE_PHASES
          : LIFECYCLE_PHASES.filter((p) => project.phaseStatus[String(p.number)] !== 'skipped');

        return (
          <div className="card pipeline-card">
            <div className="pipeline-header">
              <div className="card-title-icon">
                <IconLayers size={14} />
                <span className="kpi-label">Development lifecycle</span>
                <span className="badge violet" title={profileInfo.description}>
                  {profileInfo.shortBadge}
                </span>
                {activeProfileKey !== 'enterprise' && (
                  <span className="badge completed">{profileInfo.estimatedSavingsLabel}</span>
                )}
              </div>
              <div className="pipeline-header-actions">
                <select
                  className="workflow-select"
                  aria-label="Project workflow tier"
                  title="Switch active project workflow size (preserves completed phases)"
                  disabled={busy}
                  value={activeProfileKey}
                  onChange={(e) =>
                    void handleUpdateWorkflowProfile(e.target.value as WorkflowProfile)
                  }
                >
                  <option value="micro">Express (2 Phases · P6→P7)</option>
                  <option value="small">Lean (3 Phases · P2→P6→P7)</option>
                  <option value="standard">Standard (6 Stages)</option>
                  <option value="enterprise">Enterprise (Full 9 Phases)</option>
                </select>
                {skippedPhasesCount > 0 && (
                  <button
                    type="button"
                    className={`filter-pill ${showAllPhases ? 'active' : ''}`}
                    onClick={() => setShowAllPhases((v) => !v)}
                  >
                    {showAllPhases ? 'Active only' : `+${skippedPhasesCount} skipped`}
                  </button>
                )}
              </div>
            </div>
            <div className="phase-strip">
              {visiblePhases.map((p) => {
                const st = project.phaseStatus[String(p.number)] ?? 'pending';
                const rev = project.phaseReviews?.[String(p.number)];
                return (
                  <div
                    key={p.number}
                    className={`phase-pill ${st}${rev?.verdict === 'REJECT' ? ' review-rejected' : ''}`}
                    title={
                      rev
                        ? `Code Review ${rev.verdict} (attempt #${rev.attempts}): ${rev.summary}`
                        : undefined
                    }
                  >
                    <div className="phase-pill-head">
                      <span className="phase-num">P{p.number}</span>
                      {rev ? (
                        <span className={`phase-review-tag ${rev.verdict === 'PASS' ? 'pass' : 'reject'}`}>
                          {rev.verdict === 'PASS'
                            ? 'PASS'
                            : rev.attempts > 1
                              ? `REJECT #${rev.attempts}`
                              : 'REJECT'}
                        </span>
                      ) : st === 'completed' ? (
                        <span className="phase-state-icon done">
                          <IconCheck size={12} strokeWidth={2.4} />
                        </span>
                      ) : st === 'in_progress' ? (
                        <span className="live-dot" />
                      ) : (
                        <span className="phase-state-text">{st}</span>
                      )}
                    </div>
                    <div className="phase-pill-title">{p.title}</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Navigation Tabs */}
      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <IconUsers size={14} />
          <span>Crew</span>
          <span className="tab-count">{catalog.length}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setActiveTab('projects')}
        >
          <IconFolderKanban size={14} />
          <span>Project Usage</span>
          <span className="tab-count">
            {activeAgentsCount}
          </span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'approvals' ? 'active' : ''}`}
          onClick={() => setActiveTab('approvals')}
        >
          <IconShieldCheck size={14} />
          <span>Approvals</span>
          <span className={`tab-count ${pendingApprovals.length > 0 ? 'warn' : ''}`}>
            {pendingApprovals.length}
          </span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'skills' ? 'active' : ''}`}
          onClick={() => setActiveTab('skills')}
        >
          <IconSparkles size={14} />
          <span>Skills Manager</span>
          <span className="tab-count">{data?.skillsReport?.totalSkills ?? 0}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'logs' ? 'active' : ''}`}
          onClick={() => setActiveTab('logs')}
        >
          <IconTerminal size={14} />
          <span>Activity Log</span>
          <span className="tab-count">{data?.auditLog.length ?? 0}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`}
          onClick={() => setActiveTab('memory')}
        >
          <IconBookmark size={14} />
          <span>Memory &amp; Checkpoints</span>
          <span className="tab-count">{data?.checkpoints.length ?? 0}</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="tab-panel">
          <div className="toolbar-row">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['all', 'active', 'inactive', 'working', 'error'] as const).map((f) => (
                <button
                  key={f}
                  className={`filter-pill ${agentFilter === f ? 'active' : ''}`}
                  onClick={() => setAgentFilter(f)}
                >
                  {f === 'all' ? 'All agents' : f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
            <button
              className="btn-primary btn-with-icon"
              onClick={() => setShowCreateAgent((v) => !v)}
            >
              {showCreateAgent ? <IconX size={14} /> : <IconPlus size={14} />}
              <span>{showCreateAgent ? 'Close Form' : 'Create Agent'}</span>
            </button>
          </div>

          {showCreateAgent && (
            <CreateAgentForm
              busy={busy}
              onCreate={(payload) => void handleCreateAgent(payload)}
              onCancel={() => setShowCreateAgent(false)}
            />
          )}

          {TEAM_ORDER.map((teamKey) => {
            const members = catalog.filter((a) => {
              if (a.team !== teamKey) return false;
              const st = project?.agents[a.id];
              if (!st) return agentFilter === 'all' || agentFilter === 'inactive';
              if (agentFilter === 'active') return st.active;
              if (agentFilter === 'inactive') return !st.active;
              if (agentFilter === 'working') return st.status === 'working';
              if (agentFilter === 'error') return st.status === 'error';
              return true;
            });

            if (members.length === 0) return null;

            return (
              <div key={teamKey} className="team-section">
                <h3 className="team-heading">
                  <span>{TEAM_LABELS[teamKey]}</span>
                  <span className="team-count">{members.length}</span>
                </h3>
                <div className="agent-grid">
                  {members.map((def) => {
                    const st = project?.agents[def.id] ?? {
                      id: def.id,
                      active: Boolean(def.isCoordinator),
                      status: def.isCoordinator ? 'idle' : 'inactive',
                      currentTaskId: null,
                      currentTaskTitle: null,
                      progressPercent: 0,
                      completedTasks: 0,
                      failedTasks: 0,
                      lastConversationId: null,
                      estimatedContextPercent: null,
                      lastActiveAt: null,
                      lastNoteSummary: null,
                    };

                    const currentTask = st.currentTaskId
                      ? tasks.find((t) => t.id === st.currentTaskId)
                      : undefined;
                    const resolvedTierKey =
                      currentTask?.modelTierKey ??
                      st.activeModelTierKey ??
                      (def.isCoordinator || def.id === 'crew-security' || def.id === 'crew-architect'
                        ? 'user_selected'
                        : 'hydrogen');
                    const taskModelBadge = currentTask?.modelTierKey
                      ? ANTIGRAVITY_MODEL_TIERS[currentTask.modelTierKey].shortBadge
                      : null;
                    const usedTokens = st.estimatedTokensUsed ?? 0;
                    const contextWindowTokens =
                      st.contextWindowTokens ??
                      ANTIGRAVITY_MODEL_TIERS[resolvedTierKey].defaultContextWindowTokens;
                    const ctxPct =
                      st.estimatedContextPercent ??
                      (contextWindowTokens > 0
                        ? Math.min(100, Math.round((usedTokens / contextWindowTokens) * 100))
                        : 0);
                    const isTranscriptBacked = st.tokenMetricSource === 'transcript';
                    const transcriptKb =
                      st.transcriptBytes && st.transcriptBytes > 0
                        ? `${(st.transcriptBytes / 1024).toFixed(1)} KB`
                        : null;

                    return (
                      <div
                        key={def.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${def.name} (${def.role}), status ${st.status}`}
                        className={`agent-card status-${st.status} ${st.active ? '' : 'inactive-card'}`}
                        onClick={() => setSelectedAgentId(def.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedAgentId(def.id);
                          }
                        }}
                      >
                        <div className="agent-top">
                          <div className="agent-identity">
                            <span className={`agent-icon-box status-${st.status}`}>
                              <AgentRoleIcon agentId={def.id} size={15} />
                            </span>
                            <div>
                              <div className="agent-name">{def.name}</div>
                              <div className="agent-role">{def.role}</div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexShrink: 0 }}>
                            {taskModelBadge && <span className="badge">{taskModelBadge}</span>}
                            <span className={`badge ${st.status}`}>
                              {st.status === 'working' && <span className="live-dot small" />}
                              {st.status}
                            </span>
                          </div>
                        </div>
                        <div className="agent-task">
                          {st.currentTaskTitle || (st.active ? 'Ready for delegation' : 'Standby (not needed)')}
                        </div>
                        <div
                          className="meter-track"
                          title={
                            isTranscriptBacked
                              ? `Live transcript (${transcriptKb ?? 'JSONL'}): ${usedTokens.toLocaleString()} / ${contextWindowTokens.toLocaleString()} tokens (${ctxPct}%)`
                              : `Estimated: ~${usedTokens.toLocaleString()} / ${contextWindowTokens.toLocaleString()} tokens (${ctxPct}%) — isolated agent window`
                          }
                        >
                          <div
                            className={`meter-fill ${st.status === 'working' ? 'active-shimmer' : ''}`}
                            style={{
                              width: `${usedTokens > 0 ? Math.max(3, ctxPct) : 0}%`,
                              background:
                                ctxPct >= 82
                                  ? 'var(--danger)'
                                  : ctxPct >= 70
                                    ? 'var(--warning)'
                                    : st.status === 'working'
                                      ? 'var(--success)'
                                      : 'var(--accent)',
                            }}
                          />
                        </div>
                        <div className="agent-stats">
                          <span className="tabular-num">
                            {usedTokens > 0
                              ? `${isTranscriptBacked ? '' : '~'}${formatTokenCount(usedTokens)}`
                              : '0'}{' '}
                            / {formatTokenCount(contextWindowTokens)} tok
                            {isTranscriptBacked ? ' · live' : ''}
                          </span>
                          <span className="tabular-num">
                            {ctxPct}% · Done {st.completedTasks}
                            {st.failedTasks > 0 ? ` · Fail ${st.failedTasks}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'projects' && (
        <div className="tab-panel">
          <ProjectUsagePanel
            projects={data?.projectUsage ?? []}
            agentCatalog={catalog}
            selectedWorkspace={selectedWorkspace}
            onSelectProject={(ws, switchToOverview) =>
              void handleSelectProject(ws, switchToOverview)
            }
            onInspectAgentInProject={(ws, agentId) =>
              void handleInspectAgentInProject(ws, agentId)
            }
          />
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="tab-panel">
          <ApprovalQueue
            approvals={approvals}
            preferences={data?.permissionPreferences}
            busy={busy}
            canNotifyChat={canMessage}
            onResolve={handleResolveApproval}
            onOpenSettings={() => setShowSettings(true)}
          />
        </div>
      )}

      {activeTab === 'skills' && (
        <div className="tab-panel">
          <SkillsManagerPanel
            report={data?.skillsReport}
            agentCatalog={catalog}
            hasActiveProject={Boolean(project)}
            busy={busy}
            onImportGitHub={(repoUrl, skillPaths) => void handleImportGitHubSkills(repoUrl, skillPaths)}
            onToggleSkill={(skillId, enabled) => void handleToggleSkill(skillId, enabled)}
            onAssignSkill={(skillId, agentIds) => void handleAssignSkill(skillId, agentIds)}
            onUpdateSkill={(skillId) => void handleUpdateSkill(skillId)}
            onRemoveSkill={(skillId) => void handleRemoveSkill(skillId)}
            onSlimSkills={(skillId, restoreFull) => void handleSlimSkills(skillId, restoreFull)}
            onSyncProjectSkills={(restoreAll) => void handleSyncProjectSkills(restoreAll)}
          />
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="tab-panel">
          <ActivityLog auditLog={data?.auditLog ?? []} />
        </div>
      )}

      {activeTab === 'memory' && (
        <div className="tab-panel">
          <MemoryPanel
            workspacePath={project?.workspacePath ?? null}
            checkpoints={data?.checkpoints ?? []}
            decisionsMarkdown={data?.decisionsMarkdown ?? ''}
            busy={busy}
            onCreateCheckpoint={handleCreateCheckpoint}
            onOpenFile={handleOpenFile}
          />
        </div>
      )}
        </>
      )}

      {selectedAgentId && (() => {
        const def = catalog.find((a) => a.id === selectedAgentId);
        if (!def) return null;
        const st = project?.agents[selectedAgentId] ?? {
          id: def.id,
          active: Boolean(def.isCoordinator),
          status: def.isCoordinator ? 'idle' : 'inactive',
          currentTaskId: null,
          currentTaskTitle: null,
          progressPercent: 0,
          completedTasks: 0,
          failedTasks: 0,
          lastConversationId: null,
          estimatedContextPercent: null,
          lastActiveAt: null,
          lastNoteSummary: null,
        };
        return (
          <AgentDetailDrawer
            agentDef={def}
            agentCatalog={catalog}
            agentState={st}
            tasks={tasks}
            messages={data?.messages ?? []}
            auditLog={data?.auditLog ?? []}
            noteMarkdown={data?.agentNotes[selectedAgentId] ?? ''}
            busy={busy}
            onRename={(patch) => void handleRenameAgent(patch)}
            onCompactContext={(id) => void handleCompactAgentContext(id)}
            onDelete={(id) => void handleDeleteAgent(id)}
            onClose={() => setSelectedAgentId(null)}
          />
        );
      })()}

      {showNewProject && (
        <NewProjectModal
          busy={busy}
          canMessage={canMessage}
          defaultProjectsRoot={data?.defaultProjectsRoot}
          defaultWorkflowProfile={data?.tokenOptimization?.defaultWorkflowProfile ?? 'auto'}
          handoff={newProjectHandoff}
          onBrowseFolder={handleBrowseWorkspaceFolder}
          onStart={(payload) => void handleStartNewProject(payload)}
          onClose={() => {
            setShowNewProject(false);
            setNewProjectHandoff(null);
          }}
        />
      )}

      <PushNotifications items={notifications} onDismiss={dismissNotification} />
    </div>
  );
};
