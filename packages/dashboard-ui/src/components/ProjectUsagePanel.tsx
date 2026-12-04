import React, { useEffect, useMemo, useState } from 'react';
import {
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
  agentCatalog,
  selectedWorkspace,
  onSelectProject,
  onInspectAgentInProject,
}) => {
  const [viewMode, setViewMode] = useState<'by_project' | 'matrix'>('by_project');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [usedOnly, setUsedOnly] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    setPage(1);
  }, [projectFilter, normalizedQuery, viewMode]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (projectFilter !== 'all' && p.projectId !== projectFilter) return false;
      if (!normalizedQuery) return true;
      const matchesProj =
        p.projectName.toLowerCase().includes(normalizedQuery) ||
        p.projectType.toLowerCase().includes(normalizedQuery) ||
        p.workspacePath.toLowerCase().includes(normalizedQuery);
      if (matchesProj) return true;
      return p.agentUsage.some(
        (a) =>
          a.usedInProject &&
          (a.agentName.toLowerCase().includes(normalizedQuery) ||
            a.agentRole.toLowerCase().includes(normalizedQuery) ||
            a.agentId.toLowerCase().includes(normalizedQuery)),
      );
    });
  }, [projects, projectFilter, normalizedQuery]);

  const crossStats = useMemo(() => {
    let activeProjects = 0;
    let completedProjects = 0;
    let totalUsedSlots = 0;
    let totalWorkingSlots = 0;
    let totalTasks = 0;
    let totalDoneTasks = 0;
    const agentAgg = new Map<
      string,
      { name: string; projectsCount: number; totalTasks: number; doneTasks: number }
    >();

    for (const p of projects) {
      if (p.status === 'active' || p.status === 'waiting_approval') activeProjects += 1;
      if (p.status === 'completed') completedProjects += 1;
      totalUsedSlots += p.usedAgentsCount;
      totalWorkingSlots += p.workingAgentsCount;
      totalTasks += p.totalTasks;
      totalDoneTasks += p.completedTasks;

      for (const a of p.agentUsage) {
        if (!a.usedInProject) continue;
        const cur = agentAgg.get(a.agentId) ?? {
          name: a.agentName,
          projectsCount: 0,
          totalTasks: 0,
          doneTasks: 0,
        };
        cur.projectsCount += 1;
        cur.totalTasks += a.assignedTasks;
        cur.doneTasks += a.completedTasks;
        agentAgg.set(a.agentId, cur);
      }
    }

    let topAgent: { name: string; projectsCount: number; totalTasks: number } | null = null;
    for (const val of agentAgg.values()) {
      if (
        !topAgent ||
        val.totalTasks > topAgent.totalTasks ||
        (val.totalTasks === topAgent.totalTasks && val.projectsCount > topAgent.projectsCount)
      ) {
        topAgent = val;
      }
    }

    return {
      activeProjects,
      completedProjects,
      totalUsedSlots,
      totalWorkingSlots,
      totalTasks,
      totalDoneTasks,
      topAgent,
      agentAgg,
    };
  }, [projects]);

  const matrixAgents = useMemo(() => {
    const list = [...agentCatalog];
    if (!normalizedQuery) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(normalizedQuery) ||
        a.role.toLowerCase().includes(normalizedQuery) ||
        a.id.toLowerCase().includes(normalizedQuery),
    );
  }, [agentCatalog, normalizedQuery]);

  if (projects.length === 0) {
    return (
      <div className="card" style={{ padding: 20, textAlign: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>
          No Registered Projects Yet
        </div>
        <div className="brand-sub">
          Start a project with Atlas in any workspace — every project and its agent usage breakdown
          (tasks, phases, workload share, messages, and status) will appear here automatically.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Cross-Project KPI Summary */}
      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Projects Tracked</div>
          <div className="kpi-value">{projects.length}</div>
          <div className="kpi-meta">
            {crossStats.activeProjects} active • {crossStats.completedProjects} completed
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">Agent Slots Used</div>
          <div className="kpi-value">{crossStats.totalUsedSlots}</div>
          <div className="kpi-meta">{crossStats.totalWorkingSlots} working right now</div>
        </div>
        <div className="card">
          <div className="kpi-label">Cross-Project Tasks</div>
          <div className="kpi-value">
            {crossStats.totalDoneTasks} / {crossStats.totalTasks}
          </div>
          <div className="kpi-meta">Completed across all workspaces</div>
        </div>
        <div className="card">
          <div className="kpi-label">Most Utilized Agent</div>
          <div className="kpi-value" style={{ fontSize: 16 }}>
            {crossStats.topAgent ? crossStats.topAgent.name : '—'}
          </div>
          <div className="kpi-meta">
            {crossStats.topAgent
              ? `Used in ${crossStats.topAgent.projectsCount} project(s) • ${crossStats.topAgent.totalTasks} tasks`
              : 'Waiting for task delegation'}
          </div>
        </div>
      </div>

      {/* Filter & View Switcher Toolbar */}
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
            className={`tab-btn ${viewMode === 'by_project' ? 'active' : ''}`}
            onClick={() => setViewMode('by_project')}
          >
            By Project Breakdown
          </button>
          <button
            className={`tab-btn ${viewMode === 'matrix' ? 'active' : ''}`}
            onClick={() => setViewMode('matrix')}
          >
            Agent × Project Matrix
          </button>
          {viewMode === 'by_project' && (
            <button
              className={`tab-btn ${usedOnly ? 'active' : ''}`}
              onClick={() => setUsedOnly((v) => !v)}
            >
              {usedOnly ? 'Showing: Used Agents Only' : 'Showing: All Agents (+ Standby)'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="all">All Projects ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.projectName} (P{p.currentPhase})
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Filter project or agent..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ minWidth: 190 }}
          />
        </div>
      </div>

      {/* View 1: Project-by-Project Breakdown */}
      {viewMode === 'by_project' && (() => {
        const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const paginatedProjects = filteredProjects.slice(
          (safePage - 1) * pageSize,
          safePage * pageSize,
        );
        return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {paginatedProjects.map((proj) => {
            const isSelected = proj.workspacePath === selectedWorkspace;
            const rows = proj.agentUsage.filter((item) => {
              if (usedOnly && !item.usedInProject) return false;
              if (!normalizedQuery) return true;
              if (
                proj.projectName.toLowerCase().includes(normalizedQuery) ||
                proj.projectType.toLowerCase().includes(normalizedQuery) ||
                proj.workspacePath.toLowerCase().includes(normalizedQuery)
              ) {
                return true;
              }
              return (
                item.agentName.toLowerCase().includes(normalizedQuery) ||
                item.agentRole.toLowerCase().includes(normalizedQuery) ||
                item.agentId.toLowerCase().includes(normalizedQuery)
              );
            });

            return (
              <div
                key={proj.projectId}
                className={`card project-usage-card ${isSelected ? 'selected-project-card' : ''}`}
              >
                <div className="project-usage-header">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14.5, fontWeight: 700 }}>{proj.projectName}</span>
                      {isSelected && <span className="badge ok">Current View</span>}
                      <span className={`badge ${proj.status === 'active' ? 'working' : proj.status}`}>
                        {proj.status}
                      </span>
                      <span className="badge idle">Phase {proj.currentPhase}/9</span>
                      {proj.projectType !== 'unknown' && (
                        <span className="brand-sub">• {proj.projectType}</span>
                      )}
                    </div>
                    <div className="brand-sub" style={{ marginTop: 3, wordBreak: 'break-all' }}>
                      {proj.workspacePath} • Updated {formatRelativeOrShort(proj.updatedAt)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge idle">
                      Agents Used: {proj.usedAgentsCount}/{proj.totalCatalogAgents}
                    </span>
                    <span className="badge ok">
                      Tasks: {proj.completedTasks}/{proj.totalTasks} ({proj.overallProgressPercent}%)
                    </span>
                    {proj.workspaceAvailable && (
                      <button
                        className="btn-primary"
                        onClick={() => onSelectProject(proj.workspacePath, true)}
                      >
                        {isSelected ? 'Open Crew Roster' : 'Switch to Project'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="meter-track" style={{ margin: '8px 0 10px 0' }}>
                  <div
                    className="meter-fill"
                    style={{
                      width: `${proj.overallProgressPercent}%`,
                      background: proj.failedTasks > 0 ? 'var(--warning)' : 'var(--accent)',
                    }}
                  />
                </div>

                {!proj.workspaceAvailable ? (
                  <div className="brand-sub">
                    Workspace directory is currently unavailable on disk ({proj.workspacePath}).
                  </div>
                ) : rows.length === 0 ? (
                  <div className="brand-sub">
                    No matching used agents for this filter. Toggle &ldquo;All Agents (+ Standby)&rdquo; to
                    inspect standby specialists.
                  </div>
                ) : (
                  <div className="usage-table-wrap">
                    <table className="usage-table">
                      <thead>
                        <tr>
                          <th>Agent &amp; Role</th>
                          <th>Status</th>
                          <th>Tasks &amp; Share</th>
                          <th>Phases Used</th>
                          <th>Collaboration</th>
                          <th>Current / Latest Task</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((item) => {
                          const teamLabel =
                            TEAM_LABELS[item.team as AgentTeam] ?? item.team;
                          return (
                            <tr
                              key={item.agentId}
                              className={`usage-row ${item.usedInProject ? '' : 'unused-row'}`}
                              onClick={() =>
                                onInspectAgentInProject(proj.workspacePath, item.agentId)
                              }
                              title="Click to inspect agent details, tasks, messages, and notes"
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
                              <td style={{ minWidth: 150 }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: 11.5,
                                    gap: 6,
                                  }}
                                >
                                  <span>
                                    <strong>{item.completedTasks}</strong>/{item.assignedTasks} done
                                    {item.inProgressTasks > 0 ? ` (${item.inProgressTasks} active)` : ''}
                                    {item.failedTasks > 0 ? ` • ${item.failedTasks} fail` : ''}
                                  </span>
                                  <span className="brand-sub">{item.workloadSharePercent}%</span>
                                </div>
                                <div className="meter-track" style={{ height: 5, margin: '4px 0 0 0' }}>
                                  <div
                                    className="meter-fill"
                                    style={{
                                      width: `${item.workloadSharePercent}%`,
                                      background:
                                        item.failedTasks > 0 ? 'var(--danger)' : 'var(--accent)',
                                    }}
                                  />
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
                              <td>
                                <div style={{ fontSize: 11.5 }}>
                                  {item.messagesCount} msgs • {item.auditEventsCount} logs
                                </div>
                                <div className="brand-sub">
                                  {item.assignedSkillsCount} enabled skill(s)
                                  {item.estimatedContextPercent !== null
                                    ? ` • Ctx ${item.estimatedContextPercent}%`
                                    : ''}
                                </div>
                              </td>
                              <td style={{ maxWidth: 240 }}>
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
                )}
              </div>
            );
          })}
          <Pagination
            totalItems={filteredProjects.length}
            currentPage={safePage}
            pageSize={pageSize}
            pageSizeOptions={[5, 10, 20]}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="projects"
          />
        </div>
        );
      })()}

      {/* View 2: Agent × Project Cross-Workspace Matrix */}
      {viewMode === 'matrix' && (
        <div className="card usage-table-wrap">
          <table className="usage-table matrix-table">
            <thead>
              <tr>
                <th>Specialist Agent</th>
                <th>Total Utilization</th>
                {filteredProjects.map((p) => (
                  <th
                    key={p.projectId}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectProject(p.workspacePath, false)}
                    title={`Switch active workspace to ${p.projectName}`}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      {p.projectName}
                    </div>
                    <div className="brand-sub" style={{ textTransform: 'none', fontWeight: 400 }}>
                      P{p.currentPhase}/9 • {p.overallProgressPercent}%
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixAgents.map((agent) => {
                const agg = crossStats.agentAgg.get(agent.id);
                return (
                  <tr key={agent.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{agent.name}</div>
                      <div className="brand-sub">{agent.role}</div>
                    </td>
                    <td>
                      <span className={`badge ${agg ? 'ok' : 'inactive'}`}>
                        {agg ? `${agg.projectsCount}/${projects.length} projects` : '0 projects'}
                      </span>
                      <div className="brand-sub" style={{ marginTop: 3 }}>
                        {agg ? `${agg.doneTasks}/${agg.totalTasks} tasks done` : 'Standby'}
                      </div>
                    </td>
                    {filteredProjects.map((proj) => {
                      const cell = proj.agentUsage.find((u) => u.agentId === agent.id);
                      if (!cell || !cell.usedInProject) {
                        return (
                          <td key={proj.projectId} className="matrix-unused-cell">
                            <span className="brand-sub">— Not used</span>
                          </td>
                        );
                      }
                      return (
                        <td
                          key={proj.projectId}
                          className="matrix-used-cell"
                          onClick={() => onInspectAgentInProject(proj.workspacePath, agent.id)}
                          title={`Inspect ${agent.name} in ${proj.projectName}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className={`badge ${cell.status}`}>{cell.status}</span>
                            <span style={{ fontSize: 11.5, fontWeight: 600 }}>
                              {cell.completedTasks}/{cell.assignedTasks}
                            </span>
                          </div>
                          {cell.phasesUsed.length > 0 && (
                            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginTop: 4 }}>
                              {cell.phasesUsed.map((ph) => (
                                <span key={ph} className="phase-chip">
                                  P{ph}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
