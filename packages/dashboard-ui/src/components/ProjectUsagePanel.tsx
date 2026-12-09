import React, { useEffect, useMemo, useState } from 'react';
import {
  ANTIGRAVITY_MODEL_TIERS,
  TEAM_LABELS,
  type AgentDefinition,
  type AgentTeam,
  type ProjectUsageSummary,
} from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';

export interface ProjectUsagePanelProps {
  projects: ProjectUsageSummary[];
  agentCatalog: readonly AgentDefinition[];
  selectedWorkspace: string;
  onSelectProject: (workspacePath: string, switchToOverview?: boolean) => void;
  onInspectAgentInProject: (workspacePath: string, agentId: string) => void;
}

function normalizePath(p: string): string {
  return p.replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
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

function formatRelativeOrShort(iso: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMin = Math.round((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const ProjectUsagePanel: React.FC<ProjectUsagePanelProps> = ({
  projects,
  selectedWorkspace,
  onSelectProject,
  onInspectAgentInProject,
}) => {
  const [usedOnly, setUsedOnly] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const activeProject = useMemo(() => {
    if (projects.length === 0) return null;
    if (selectedWorkspace) {
      const target = normalizePath(selectedWorkspace);
      const exact = projects.find((p) => normalizePath(p.workspacePath) === target);
      if (exact) return exact;
    }
    return projects[0];
  }, [projects, selectedWorkspace]);

  useEffect(() => {
    setPage(1);
  }, [activeProject?.projectId, usedOnly, normalizedQuery]);

  const filteredRows = useMemo(() => {
    if (!activeProject) return [];
    return activeProject.agentUsage.filter((item) => {
      if (usedOnly && !item.usedInProject) return false;
      if (!normalizedQuery) return true;
      return (
        item.agentName.toLowerCase().includes(normalizedQuery) ||
        item.agentRole.toLowerCase().includes(normalizedQuery) ||
        item.agentId.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeProject, usedOnly, normalizedQuery]);

  const topAgent = useMemo(() => {
    if (!activeProject) return null;
    const used = activeProject.agentUsage.filter((a) => a.usedInProject);
    if (used.length === 0) return null;
    return used.reduce((best, cur) => {
      if (cur.estimatedTokensUsed !== best.estimatedTokensUsed) {
        return cur.estimatedTokensUsed > best.estimatedTokensUsed ? cur : best;
      }
      return cur.assignedTasks > best.assignedTasks ? cur : best;
    }, used[0]);
  }, [activeProject]);

  if (!activeProject) {
    return (
      <div className="card" style={{ padding: 20, textAlign: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>
          No Project Selected Yet
        </div>
        <div className="brand-sub">
          Start a project with Atlas or pick a workspace from the header dropdown to inspect its
          specialist usage and per-agent token consumption.
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Selected-Project KPI Summary */}
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Agents Used</div>
          <div className="kpi-value">
            {activeProject.usedAgentsCount}{' '}
            <span className="kpi-denom">/ {activeProject.totalCatalogAgents}</span>
          </div>
          <div className="kpi-meta">{activeProject.workingAgentsCount} working right now</div>
        </div>
        <div className="card">
          <div className="kpi-label">Project Tasks</div>
          <div className="kpi-value">
            {activeProject.completedTasks} / {activeProject.totalTasks}
          </div>
          <div className="kpi-meta">{activeProject.overallProgressPercent}% completed</div>
        </div>
        <div className="card">
          <div className="kpi-label">Est. Project Tokens</div>
          <div className="kpi-value">
            ~{formatTokenCount(activeProject.totalEstimatedTokensUsed ?? 0)}
          </div>
          <div className="kpi-meta">
            Isolated across {activeProject.usedAgentsCount} agent window(s)
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">Top Specialist</div>
          <div className="kpi-value" style={{ fontSize: 16 }}>
            {topAgent ? topAgent.agentName : '—'}
          </div>
          <div className="kpi-meta">
            {topAgent
              ? `${topAgent.completedTasks}/${topAgent.assignedTasks} tasks · ~${formatTokenCount(topAgent.estimatedTokensUsed)} tok`
              : 'Waiting for task delegation'}
          </div>
        </div>
      </div>

      {/* Selected Project Filter Toolbar */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className={`tab-btn ${usedOnly ? 'active' : ''}`}
            onClick={() => setUsedOnly((v) => !v)}
          >
            {usedOnly ? 'Showing: Used Agents Only' : 'Showing: All Agents (+ Standby)'}
          </button>
          <span className="brand-sub">
            Showing usage for <strong>{activeProject.projectName}</strong> (switch project in header)
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            flex: '1 1 160px',
            minWidth: 0,
            maxWidth: '100%',
          }}
        >
          <input
            type="text"
            aria-label="Filter agent or role"
            placeholder="Filter agent or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ minWidth: 0, width: '100%', maxWidth: 240 }}
          />
        </div>
      </div>

      {/* Single Selected Project Breakdown Card */}
      <div className="card project-usage-card selected-project-card">
        <div className="project-usage-header">
          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14.5, fontWeight: 700 }}>{activeProject.projectName}</span>
              <span className="badge ok">Selected Project</span>
              <span
                className={`badge ${activeProject.status === 'active' ? 'working' : activeProject.status}`}
              >
                {activeProject.status}
              </span>
              <span className="badge idle">Phase {activeProject.currentPhase}/9</span>
              {activeProject.projectType !== 'unknown' && (
                <span className="brand-sub">• {activeProject.projectType}</span>
              )}
            </div>
            <div className="brand-sub" style={{ marginTop: 3, wordBreak: 'break-all' }}>
              {activeProject.workspacePath} • Updated{' '}
              {formatRelativeOrShort(activeProject.updatedAt)}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge idle">
              Agents Used: {activeProject.usedAgentsCount}/{activeProject.totalCatalogAgents}
            </span>
            <span className="badge ok">
              Tasks: {activeProject.completedTasks}/{activeProject.totalTasks} (
              {activeProject.overallProgressPercent}%)
            </span>
            {activeProject.workspaceAvailable && (
              <button
                className="btn-primary"
                onClick={() => onSelectProject(activeProject.workspacePath, true)}
              >
                Open Crew Roster
              </button>
            )}
          </div>
        </div>

        <div className="meter-track" style={{ margin: '8px 0 10px 0' }}>
          <div
            className="meter-fill"
            style={{
              width: `${activeProject.overallProgressPercent}%`,
              background: activeProject.failedTasks > 0 ? 'var(--warning)' : 'var(--accent)',
            }}
          />
        </div>

        {!activeProject.workspaceAvailable ? (
          <div className="brand-sub">
            Workspace directory is currently unavailable on disk ({activeProject.workspacePath}).
          </div>
        ) : paginatedRows.length === 0 ? (
          <div className="brand-sub">
            No matching used agents for this filter. Toggle &ldquo;All Agents (+ Standby)&rdquo; to
            inspect standby specialists.
          </div>
        ) : (
          <>
            <div className="usage-table-wrap">
              <table className="usage-table">
                <thead>
                  <tr>
                    <th>Agent &amp; Role</th>
                    <th>Status</th>
                    <th>Tokens &amp; Context Window</th>
                    <th>Tasks</th>
                    <th>Phases Used</th>
                    <th>Current / Latest Task</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((item) => {
                    const teamLabel = TEAM_LABELS[item.team as AgentTeam] ?? item.team;
                    const usedTok = item.estimatedTokensUsed ?? 0;
                    const winTok = item.contextWindowTokens ?? 200_000;
                    const ctxPct =
                      item.estimatedContextPercent ??
                      (winTok > 0 ? Math.min(100, Math.round((usedTok / winTok) * 100)) : 0);
                    const modelShort = item.activeModelTierKey
                      ? ANTIGRAVITY_MODEL_TIERS[item.activeModelTierKey].shortBadge
                      : 'User Selected';
                    const isTranscriptBacked = item.tokenMetricSource === 'transcript';
                    const transcriptKb =
                      item.transcriptBytes > 0 ? `${(item.transcriptBytes / 1024).toFixed(1)} KB` : null;

                    return (
                      <tr
                        key={item.agentId}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${item.agentName} (${item.agentRole}), status ${item.status}`}
                        className={`usage-row ${item.usedInProject ? '' : 'unused-row'}`}
                        onClick={() =>
                          onInspectAgentInProject(activeProject.workspacePath, item.agentId)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onInspectAgentInProject(activeProject.workspacePath, item.agentId);
                          }
                        }}
                        title="Click or press Enter to inspect agent details, tasks, messages, and notes"
                      >
                        <td>
                          <div style={{ fontWeight: 700 }}>{item.agentName}</div>
                          <div className="brand-sub">
                            {item.agentRole} • {teamLabel}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${item.status}`}>{item.status}</span>
                        </td>
                        <td style={{ minWidth: 170 }}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: 11.5,
                              gap: 6,
                            }}
                          >
                            <span className="tabular-num">
                              <strong>
                                {usedTok > 0
                                  ? `${isTranscriptBacked ? '' : '~'}${formatTokenCount(usedTok)}`
                                  : '0'}
                              </strong>
                              {' / '}
                              {formatTokenCount(winTok)}
                            </span>
                            <span className="brand-sub tabular-num">{ctxPct}%</span>
                          </div>
                          <div className="meter-track" style={{ height: 5, margin: '4px 0 2px 0' }}>
                            <div
                              className="meter-fill"
                              style={{
                                width: `${usedTok > 0 ? Math.max(3, ctxPct) : 0}%`,
                                background:
                                  ctxPct >= 82
                                    ? 'var(--danger)'
                                    : ctxPct >= 70
                                      ? 'var(--warning)'
                                      : 'var(--accent)',
                              }}
                            />
                          </div>
                          <div className="brand-sub">
                            {modelShort} ·{' '}
                            {isTranscriptBacked
                              ? `live transcript${transcriptKb ? ` (${transcriptKb})` : ''}`
                              : 'est. heuristic'}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: 11.5 }}>
                            <strong>{item.completedTasks}</strong>/{item.assignedTasks} done
                            {item.inProgressTasks > 0 ? ` (${item.inProgressTasks} active)` : ''}
                            {item.failedTasks > 0 ? ` • ${item.failedTasks} fail` : ''}
                          </div>
                          <div className="brand-sub">
                            {item.messagesCount} msgs • {item.assignedSkillsCount} skills
                          </div>
                        </td>
                        <td>
                          {item.phasesUsed.length > 0 ? (
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {item.phasesUsed.map((ph) => (
                                <span key={ph} className="phase-chip">
                                  P{ph}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="brand-sub">
                              {item.active ? 'Coordinator / Ready' : '—'}
                            </span>
                          )}
                        </td>
                        <td style={{ maxWidth: 230 }}>
                          <div
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              fontSize: 11.5,
                            }}
                          >
                            {item.currentTaskTitle ||
                              item.latestTaskTitle ||
                              (item.active ? 'Ready for delegation' : 'Standby')}
                          </div>
                          <div className="brand-sub">
                            {item.lastActiveAt
                              ? `Active ${formatRelativeOrShort(item.lastActiveAt)}`
                              : 'No activity yet'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredRows.length > pageSize && (
              <Pagination
                totalItems={filteredRows.length}
                currentPage={safePage}
                pageSize={pageSize}
                pageSizeOptions={[10, 20]}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="agents"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
