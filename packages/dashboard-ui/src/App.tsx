import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import {
  AGENT_CATALOG,
  ANTIGRAVITY_MODEL_TIERS,
  LIFECYCLE_PHASES,
  TEAM_LABELS,
  type AgentTeam,
  type ContextRolloverMode,
  type DashboardTheme,
  type ModelRoutingPolicy,
  type PermissionPreferences,
  type PermissionProfile,
  type TokenEfficiencyMode,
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
  AgentRoleIcon,
  IconActivity,
  IconAlertTriangle,
  IconBookmark,
  IconCheck,
  IconClock,
  IconFolderKanban,
  IconGauge,
  IconLayers,
  IconMinimize,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconShieldAlert,
  IconShieldCheck,
  IconSparkles,
  IconTerminal,
  IconUsers,
  IconX,
  IconZap,
} from './components/Icons.js';
import brandLogo from './assets/logo.svg';

type TabKey = 'overview' | 'projects' | 'agents' | 'approvals' | 'skills' | 'logs' | 'memory';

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

export const AppRoot: React.FC = () => {
  const appRef = useRef<App | null>(null);
  const inFlightRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [canMessage, setCanMessage] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [selectedWorkspace, setSelectedWorkspace] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [agentFilter, setAgentFilter] = useState<'all' | 'active' | 'inactive' | 'working' | 'error'>('all');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [showCreateAgent, setShowCreateAgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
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
    try {
      window.localStorage.setItem('helion-crew-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    if (data?.dashboardTheme) {
      setTheme(data.dashboardTheme);
    }
  }, [data?.dashboardTheme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const handleThemeChange = async (nextTheme: DashboardTheme) => {
    setTheme(nextTheme);
    const app = appRef.current;
    if (!app) return;
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_set_theme',
        arguments: { workspacePath: selectedWorkspace || undefined, theme: nextTheme },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      const labelMap: Record<DashboardTheme, string> = {
        'helion-midnight': 'Helion Midnight',
        'helion-light': 'Helion Daylight',
        'graphite-slate': 'Graphite Slate',
        host: 'Antigravity Host (Auto)',
      };
      showToast(`Theme switched to ${labelMap[nextTheme]}.`);
    } catch {
      // Keep local theme applied even if backend persistence fails transiently
    }
  };

  const refreshSnapshot = useCallback(async (ws?: string) => {
    const app = appRef.current;
    if (!app || inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_get_snapshot',
        arguments: ws ? { workspacePath: ws } : {},
      });
      const structured = res.structuredContent as unknown as DashboardPayload | undefined;
      if (structured) {
        setData(structured);
        if (structured.project?.workspacePath && !ws) {
          setSelectedWorkspace(structured.project.workspacePath);
        }
      }
    } catch {
      // Ignore transient poll errors while view unmounts
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const app = new App({ name: 'Helion Crew Dashboard', version: '1.0.0' }, {});
    appRef.current = app;

    // Register handlers BEFORE connect() per MCP Apps spec
    app.ontoolresult = (result) => {
      const structured = result.structuredContent as unknown as DashboardPayload | undefined;
      if (structured) {
        setData(structured);
        if (structured.project?.workspacePath) {
          setSelectedWorkspace(structured.project.workspacePath);
        }
        if (structured.focusTab) {
          setActiveTab(structured.focusTab);
        }
      }
    };

    app.onhostcontextchanged = (ctx) => {
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    app
      .connect()
      .then(() => {
        setConnected(true);
        const ctx = app.getHostContext();
        if (ctx?.theme) applyDocumentTheme(ctx.theme);
        if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

        const caps = app.getHostCapabilities() as Record<string, unknown> | undefined;
        setCanMessage(Boolean(caps && 'message' in caps && caps.message));
        void refreshSnapshot();
      })
      .catch(() => {
        setConnected(false);
      });
  }, [refreshSnapshot]);

  // Single-flight background polling (paused when document hidden)
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSnapshot(selectedWorkspace || undefined);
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
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_resolve_approval',
        arguments: {
          workspacePath: selectedWorkspace || undefined,
          approvalId,
          decision,
          userComment: userComment || undefined,
        },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) {
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      if (canMessage) {
        await app.sendMessage({
          role: 'user',
          content: [
            {
              type: 'text',
              text: `[Crew Dashboard] Approval ${approvalId} ${decision.toUpperCase()}${userComment ? ` — Note: ${userComment}` : ''}. Please proceed accordingly.`,
            },
          ],
        });
        showToast(`Recorded ${decision.toUpperCase()} and notified Atlas.`);
      } else {
        showToast(`Recorded ${decision.toUpperCase()}. Return to your project chat to resume Atlas.`);
      }
    } catch (err) {
      showToast(`Error resolving approval: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleResetQuota = async () => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_update_quota',
        arguments: {
          workspacePath: selectedWorkspace || undefined,
          resetWindowNow: true,
        },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) {
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      showToast('5-hour rolling quota window synced & reset to 0m.');
    } finally {
      setBusy(false);
    }
  };

  const handleRolloverChange = async (mode: ContextRolloverMode) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_set_rollover_mode',
        arguments: { workspacePath: selectedWorkspace || undefined, mode },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) {
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      showToast(`Context rollover mode updated to ${mode}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCheckpoint = async (note: string) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_create_checkpoint',
        arguments: { workspacePath: selectedWorkspace || undefined, note },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) {
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      showToast('Verified checkpoint & handoff brief saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportGitHubSkills = async (repoUrl: string, skillPaths?: string[]) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_import_github',
        arguments: {
          workspacePath: selectedWorkspace || undefined,
          repoUrl,
          skillPaths,
        },
      });
      const body = res.structuredContent as
        | { outcome?: { imported?: unknown[]; duplicates?: unknown[] }; snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) {
        setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      }
      showToast(
        `Imported ${body?.outcome?.imported?.length ?? 0} skill(s) from ${repoUrl} (${body?.outcome?.duplicates?.length ?? 0} duplicate(s) skipped).`,
      );
    } catch (err) {
      showToast(`GitHub import failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSkill = async (skillId: string, enabled: boolean) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_toggle',
        arguments: { workspacePath: selectedWorkspace || undefined, skillId, enabled },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Skill "${skillId}" ${enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      showToast(`Toggle failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignSkill = async (skillId: string, agentIds: string[]) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_assign',
        arguments: { workspacePath: selectedWorkspace || undefined, skillId, agentIds },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Updated agent assignments for "${skillId}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSkill = async (skillId: string) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_update',
        arguments: { workspacePath: selectedWorkspace || undefined, skillId },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Updated & re-analyzed skill "${skillId}".`);
    } catch (err) {
      showToast(`Update failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSkill = async (skillId: string) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_remove',
        arguments: { workspacePath: selectedWorkspace || undefined, skillId },
      });
      const body = res.structuredContent as { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload } | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Removed skill "${skillId}" from registry.`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePermissions = async (
    patch: Partial<PermissionPreferences> & { profile?: PermissionProfile },
  ) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_set_permissions',
        arguments: { workspacePath: selectedWorkspace || undefined, ...patch },
      });
      const body = res.structuredContent as
        | { permissionPreferences?: PermissionPreferences; snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(
        patch.profile
          ? `Permission mode switched to "${patch.profile}".`
          : 'Permission preferences saved.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTokenSettings = async (patch: {
    mode?: TokenEfficiencyMode;
    modelRouting?: ModelRoutingPolicy;
  }) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_set_token_settings',
        arguments: { workspacePath: selectedWorkspace || undefined, ...patch },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      if (patch.mode) {
        showToast(`Token Efficiency Mode set to "${patch.mode}".`);
      } else if (patch.modelRouting) {
        showToast(
          patch.modelRouting === 'task_adaptive'
            ? 'Per-task dynamic model routing enabled (Gemini 4 Hydrogen + Selected Frontier).'
            : 'Locked all tasks to your selected Antigravity model (inherit).',
        );
      }
    } catch (err) {
      showToast(`Token settings error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSlimSkills = async (skillId?: string, restoreFull?: boolean) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_skill_slim',
        arguments: { workspacePath: selectedWorkspace || undefined, skillId, restoreFull },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(
        restoreFull
          ? 'Restored full SKILL.md guides from references/full-guide.md.'
          : skillId
            ? `Slimmed skill "${skillId}" (<=3 KB).`
            : 'Slimmed all skills to <=3 KB (full guides preserved in references/full-guide.md).',
      );
    } catch (err) {
      showToast(`Skill slimming error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncProjectSkills = async (restoreAll?: boolean) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_sync_project_skills',
        arguments: { workspacePath: selectedWorkspace || undefined, restoreAll },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(
        restoreAll
          ? 'Restored all auto-pruned skills.'
          : 'Synced skills to active project stack (unrelated stack skills muted).',
      );
    } catch (err) {
      showToast(`Skill sync error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAgent = async (payload: NewAgentPayload) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_agent_create',
        arguments: { workspacePath: selectedWorkspace || undefined, ...payload },
      });
      const body = res.structuredContent as
        | { agent?: { id: string; name: string }; snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      setShowCreateAgent(false);
      showToast(
        `Created custom agent "${body?.agent?.name ?? payload.name}" (${body?.agent?.id ?? ''}).`,
      );
    } catch (err) {
      showToast(`Failed to create agent: ${String(err)}`);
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
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_agent_rename',
        arguments: { workspacePath: selectedWorkspace || undefined, ...patch },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Renamed ${patch.agentId} to "${patch.name}".`);
    } catch (err) {
      showToast(`Rename failed: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAgent = async (agentId: string) => {
    const app = appRef.current;
    if (!app) return;
    setBusy(true);
    try {
      const res = await app.callServerTool({
        name: 'crew_ui_agent_delete',
        arguments: { workspacePath: selectedWorkspace || undefined, agentId },
      });
      const body = res.structuredContent as
        | { snapshot?: DashboardPayload; quotaSummary?: QuotaSummaryPayload }
        | undefined;
      if (body?.snapshot) setData({ ...body.snapshot, quotaSummary: body.quotaSummary });
      showToast(`Deleted custom agent ${agentId}.`);
    } catch (err) {
      showToast(`Delete failed: ${String(err)}`);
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
      await (app.request as (req: unknown, schema: unknown) => Promise<unknown>)(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: { tabType: 'fileView', uri },
        },
        z.object({ isError: z.boolean().optional() }).passthrough(),
      );
    } catch {
      showToast(`File location: ${ws}/${relativePath}`);
    }
  };

  const handleSelectProject = useCallback(
    async (workspacePath: string, switchToOverview = false) => {
      setSelectedWorkspace(workspacePath);
      await refreshSnapshot(workspacePath);
      if (switchToOverview) {
        setActiveTab('overview');
      }
    },
    [refreshSnapshot],
  );

  const handleInspectAgentInProject = useCallback(
    async (workspacePath: string, agentId: string) => {
      if (workspacePath && workspacePath !== selectedWorkspace) {
        setSelectedWorkspace(workspacePath);
        await refreshSnapshot(workspacePath);
      }
      setSelectedAgentId(agentId);
    },
    [selectedWorkspace, refreshSnapshot],
  );

  const quota = useMemo(() => computeQuotaFallback(data), [data]);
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

  return (
    <div className="app-shell">
      {/* Header Command Bar */}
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
                ? `${project.name} (${project.projectType}) — Phase ${project.currentPhase} of 9`
                : '10 core specialists + on-demand skills · Ready for a project'}
            </div>
          </div>
        </div>

        <div className="header-controls">
          <div className="theme-picker" title="Dashboard Color Theme">
            <IconPalette size={13} />
            <select
              aria-label="Dashboard Theme"
              value={theme}
              onChange={(e) => void handleThemeChange(e.target.value as DashboardTheme)}
            >
              <option value="helion-midnight">Theme: Helion Midnight</option>
              <option value="helion-light">Theme: Helion Daylight</option>
              <option value="graphite-slate">Theme: Graphite Slate</option>
              <option value="host">Theme: Antigravity Host</option>
            </select>
          </div>
          {data?.tokenOptimization && (
            <>
              <select
                title="Token Efficiency Mode"
                disabled={busy}
                value={data.tokenOptimization.mode}
                onChange={(e) =>
                  void handleUpdateTokenSettings({
                    mode: e.target.value as TokenEfficiencyMode,
                  })
                }
              >
                <option value="balanced">Tokens: Balanced (Default)</option>
                <option value="economy">Tokens: Economy (Max Save)</option>
                <option value="max_quality">Tokens: Max Quality</option>
              </select>
              <select
                title="Per-Task Model Routing Preference (Nov 2026 Antigravity Lineup)"
                disabled={busy || data.tokenOptimization.mode === 'max_quality'}
                value={data.tokenOptimization.modelRouting}
                onChange={(e) =>
                  void handleUpdateTokenSettings({
                    modelRouting: e.target.value as ModelRoutingPolicy,
                  })
                }
              >
                <option value="task_adaptive">Models: Task-Adaptive (Hydrogen + Selected)</option>
                <option value="user_selected">Models: User Selected Only</option>
              </select>
            </>
          )}
          {data?.permissionPreferences && (
            <select
              title="Permission Mode"
              disabled={busy}
              value={data.permissionPreferences.profile}
              onChange={(e) =>
                void handleUpdatePermissions({ profile: e.target.value as PermissionProfile })
              }
            >
              <option value="essential">Permissions: Essential Only</option>
              <option value="autonomous">Permissions: Autonomous (Deploy-Only)</option>
              <option value="strict">Permissions: Strict Checkpoints</option>
            </select>
          )}
          {data && data.projectsIndex.length > 0 && (
            <select
              value={selectedWorkspace}
              onChange={(e) => {
                setSelectedWorkspace(e.target.value);
                void refreshSnapshot(e.target.value);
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
            className="btn-with-icon"
            disabled={busy}
            onClick={() => void refreshSnapshot(selectedWorkspace || undefined)}
          >
            <IconRefresh size={14} className={busy ? 'icon-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}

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
              <select
                value={project.rolloverMode}
                disabled={busy}
                onChange={(e) => void handleRolloverChange(e.target.value as ContextRolloverMode)}
              >
                <option value="pause_and_prompt">Rollover: Pause + /compact</option>
                <option value="auto_new_conversation">Rollover: Auto New Chat</option>
              </select>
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
            <button className="btn-with-icon" disabled={busy} onClick={() => void handleResetQuota()}>
              <IconRefresh size={13} />
              <span>Sync / Reset 5h</span>
            </button>
          </div>
        </div>
      </div>

      {/* Token Optimizer & Model Routing Strip (restored to primary Overview band) */}
      {data?.tokenSavings && (
        <div className="card token-strip">
          <div className="token-strip-inner">
            <div className="token-strip-info">
              <div className="token-strip-badges">
                <span className="card-title-icon">
                  <IconZap size={15} className="violet-icon" />
                  <span className="kpi-label">Token optimizer &amp; model routing (estimated)</span>
                </span>
                <span className="badge completed">
                  -{data.tokenSavings.turnOverheadSavedPercent}% per-turn overhead
                </span>
                <span className="badge idle">
                  Skills: {data.tokenSavings.activeSkillsCount}/{data.tokenSavings.totalSkillsCount} active
                  {data.tokenSavings.skillsBytesSavedPercent > 0
                    ? ` · -${data.tokenSavings.skillsBytesSavedPercent}% KB`
                    : ''}
                </span>
                <span className="badge violet">
                  {data.tokenSavings.modelRouting === 'task_adaptive'
                    ? `Task-Adaptive (${data.tokenSavings.hydrogenTasksCount} Hydrogen · ${data.tokenSavings.frontierTasksCount} Neon/Carbon/Claude 5.5)`
                    : 'User Selected Model Only (inherit)'}
                </span>
              </div>
              <div className="brand-sub" style={{ marginTop: 5 }}>
                Per-turn prompt baseline: ~{data.tokenSavings.activeTurnOverheadTokens} est. tokens
                (down from ~{data.tokenSavings.baselineTurnOverheadTokens}) ·{' '}
                {data.tokenSavings.slimmedSkillsCount} slimmed skill(s) ·{' '}
                {data.tokenSavings.autoPrunedSkillsCount} stack-pruned skill(s)
              </div>
            </div>
            <div className="token-strip-actions">
              <button
                className="btn-with-icon"
                disabled={busy}
                onClick={() => void handleSlimSkills(undefined, false)}
                title="Distill SKILL.md bodies to <=3 KB while keeping full guides in references/full-guide.md"
              >
                <IconMinimize size={13} />
                <span>Slim Skills</span>
              </button>
              {project && (
                <button
                  className="btn-with-icon"
                  disabled={busy}
                  onClick={() => void handleSyncProjectSkills(false)}
                  title="Mute imported skills unrelated to this project's stack"
                >
                  <IconLayers size={13} />
                  <span>Sync Stack Skills</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9-Phase Pipeline Bar */}
      {project && (
        <div className="card pipeline-card">
          <div className="card-title-icon" style={{ marginBottom: 9 }}>
            <IconLayers size={14} />
            <span className="kpi-label">9-phase development lifecycle</span>
          </div>
          <div className="phase-strip">
            {LIFECYCLE_PHASES.map((p) => {
              const st = project.phaseStatus[String(p.number)] ?? 'pending';
              return (
                <div key={p.number} className={`phase-pill ${st}`}>
                  <div className="phase-pill-head">
                    <span className="phase-num">P{p.number}</span>
                    {st === 'completed' ? (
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
      )}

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
            {data?.projectUsage?.length ?? data?.projectsIndex.length ?? 0}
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
                    const taskModelBadge = currentTask?.modelTierKey
                      ? ANTIGRAVITY_MODEL_TIERS[currentTask.modelTierKey].shortBadge
                      : null;

                    return (
                      <div
                        key={def.id}
                        className={`agent-card status-${st.status} ${st.active ? '' : 'inactive-card'}`}
                        onClick={() => setSelectedAgentId(def.id)}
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
                        <div className="meter-track">
                          <div
                            className={`meter-fill ${st.status === 'working' && st.progressPercent > 0 && st.progressPercent < 100 ? 'active-shimmer' : ''}`}
                            style={{
                              width: `${st.progressPercent}%`,
                              background:
                                st.status === 'error'
                                  ? 'var(--danger)'
                                  : st.status === 'working'
                                    ? 'var(--success)'
                                    : 'var(--accent)',
                            }}
                          />
                        </div>
                        <div className="agent-stats">
                          <span>
                            Done {st.completedTasks} · Fail {st.failedTasks}
                          </span>
                          <span className="tabular-num">{st.progressPercent}%</span>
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
            onUpdatePermissions={(patch) => void handleUpdatePermissions(patch)}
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
            agentState={st}
            tasks={tasks}
            messages={data?.messages ?? []}
            auditLog={data?.auditLog ?? []}
            noteMarkdown={data?.agentNotes[selectedAgentId] ?? ''}
            busy={busy}
            onRename={(patch) => void handleRenameAgent(patch)}
            onDelete={(id) => void handleDeleteAgent(id)}
            onClose={() => setSelectedAgentId(null)}
          />
        );
      })()}
    </div>
  );
};
