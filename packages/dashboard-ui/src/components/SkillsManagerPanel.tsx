import React, { useEffect, useState } from 'react';
import {
  AGENT_CATALOG,
  type AgentDefinition,
  type ImportedSkillRecord,
  type SkillManagerReport,
} from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconDownload,
  IconLayers,
  IconMinimize,
  IconRefresh,
  IconShieldAlert,
  IconSliders,
  IconSparkles,
  IconTrash,
} from './Icons.js';

interface Props {
  report: SkillManagerReport | undefined;
  agentCatalog?: readonly AgentDefinition[];
  hasActiveProject?: boolean;
  busy: boolean;
  onImportGitHub: (repoUrl: string, skillPaths?: string[]) => void;
  onToggleSkill: (skillId: string, enabled: boolean) => void;
  onAssignSkill: (skillId: string, agentIds: string[]) => void;
  onUpdateSkill: (skillId: string) => void;
  onRemoveSkill: (skillId: string) => void;
  onSlimSkills?: (skillId?: string, restoreFull?: boolean) => void;
  onSyncProjectSkills?: (restoreAll?: boolean) => void;
}

const POPULAR_REPOS = [
  { label: 'anthropics/skills', repo: 'anthropics/skills', hint: 'frontend-design, webapp-testing' },
  { label: 'obra/superpowers', repo: 'obra/superpowers', hint: 'brainstorming, systematic-debugging, test-driven-development' },
  { label: 'vercel-labs/agent-skills', repo: 'vercel-labs/agent-skills', hint: 'react-best-practices, web-design-guidelines' },
  { label: 'supabase/agent-skills', repo: 'supabase/agent-skills', hint: 'supabase-postgres-best-practices' },
];

export const SkillsManagerPanel: React.FC<Props> = ({
  report,
  agentCatalog,
  hasActiveProject,
  busy,
  onImportGitHub,
  onToggleSkill,
  onAssignSkill,
  onUpdateSkill,
  onRemoveSkill,
  onSlimSkills,
  onSyncProjectSkills,
}) => {
  const catalog = agentCatalog && agentCatalog.length > 0 ? agentCatalog : AGENT_CATALOG;
  const [repoUrl, setRepoUrl] = useState('');
  const [skillFilterInput, setSkillFilterInput] = useState('');
  const [compatFilter, setCompatFilter] = useState<
    'all' | 'compatible' | 'partially_compatible' | 'incompatible'
  >('all');
  const [editingAgentsFor, setEditingAgentsFor] = useState<string | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const allSkills: ImportedSkillRecord[] = report
    ? [...report.compatible, ...report.partiallyCompatible, ...report.incompatible]
    : [];

  const filtered = allSkills.filter((s) =>
    compatFilter === 'all' ? true : s.compatibility === compatFilter,
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedSkills = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [compatFilter]);

  const toggleAgentAssignment = (skill: ImportedSkillRecord, agentId: string) => {
    const current = new Set(skill.assignedAgents);
    if (agentId === 'all') {
      if (current.has('all')) onAssignSkill(skill.id, []);
      else onAssignSkill(skill.id, ['all']);
      return;
    }
    current.delete('all');
    if (current.has(agentId)) current.delete(agentId);
    else current.add(agentId);
    onAssignSkill(skill.id, [...current]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Import from GitHub Card */}
      <div className="card">
        <h3 className="team-heading" style={{ marginBottom: 8 }}>
          <IconDownload size={14} />
          <span>Import reusable skills from GitHub (Claude SKILL.md &amp; Antigravity)</span>
        </h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8, minWidth: 0 }}>
          <input
            style={{ flex: '2 1 180px', minWidth: 0, maxWidth: '100%' }}
            placeholder="owner/repo or https://github.com/owner/repo(/tree/main/skills/name)"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
          />
          <input
            style={{ flex: '1 1 150px', minWidth: 0, maxWidth: '100%' }}
            placeholder="Optional skill names (comma-separated)"
            value={skillFilterInput}
            onChange={(e) => setSkillFilterInput(e.target.value)}
          />
          <button
            className="btn-primary btn-with-icon"
            disabled={busy || !repoUrl.trim()}
            onClick={() => {
              const paths = skillFilterInput
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              onImportGitHub(repoUrl.trim(), paths.length ? paths : undefined);
            }}
          >
            <IconDownload size={14} />
            <span>{busy ? 'Analyzing...' : 'Import & Analyze'}</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="brand-sub">Popular GitHub skill packs:</span>
          {POPULAR_REPOS.map((p) => (
            <button
              key={p.repo}
              disabled={busy}
              onClick={() => {
                setRepoUrl(p.repo);
                setSkillFilterInput(p.hint);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Report Summary Telemetry Strip */}
      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className="telemetry-icon success">
              <IconCheckCircle size={14} />
            </span>
            <span className="kpi-label">Compatible</span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {report?.compatible.length ?? 0}
          </div>
          <div className="kpi-meta">{report?.enabledCount ?? 0} enabled</div>
        </div>
        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className="telemetry-icon warning">
              <IconSparkles size={14} />
            </span>
            <span className="kpi-label">Partially compatible</span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--warning)' }}>
            {report?.partiallyCompatible.length ?? 0}
          </div>
          <div className="kpi-meta">{report?.requiredAdaptations.length ?? 0} adaptations</div>
        </div>
        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span className="telemetry-icon danger">
              <IconAlertTriangle size={14} />
            </span>
            <span className="kpi-label">Incompatible</span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--danger)' }}>
            {report?.incompatible.length ?? 0}
          </div>
          <div className="kpi-meta">Blocked from auto-enable</div>
        </div>
        <div className="telemetry-cell">
          <div className="telemetry-head">
            <span
              className={`telemetry-icon ${(report?.securityWarnings.length ?? 0) > 0 ? 'warning' : 'success'}`}
            >
              <IconShieldAlert size={14} />
            </span>
            <span className="kpi-label">Security warnings</span>
          </div>
          <div
            className="kpi-value"
            style={{
              color: (report?.securityWarnings.length ?? 0) > 0 ? 'var(--warning)' : 'var(--success)',
            }}
          >
            {report?.securityWarnings.length ?? 0}
          </div>
          <div className="kpi-meta">Scripts &amp; deps gated</div>
        </div>
      </div>

      {/* Compatibility Filters & Token Slimming Actions */}
      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
          {(
            [
              ['all', `All (${allSkills.length})`],
              ['compatible', `Compatible (${report?.compatible.length ?? 0})`],
              [
                'partially_compatible',
                `Partially Compatible (${report?.partiallyCompatible.length ?? 0})`,
              ],
              ['incompatible', `Incompatible (${report?.incompatible.length ?? 0})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className={`filter-pill ${compatFilter === key ? 'active' : ''}`}
              onClick={() => setCompatFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            marginLeft: 'auto',
            minWidth: 0,
            maxWidth: '100%',
          }}
        >
          {onSlimSkills && allSkills.length > 0 && (
            <>
              <button
                className="btn-primary btn-with-icon"
                disabled={busy}
                onClick={() => onSlimSkills(undefined, false)}
                title="Distill all SKILL.md bodies to <=3 KB while keeping full guides in references/full-guide.md"
              >
                <IconMinimize size={13} />
                <span>Slim All (&le;3 KB)</span>
              </button>
              <button
                disabled={busy}
                onClick={() => onSlimSkills(undefined, true)}
                title="Restore full verbose SKILL.md files from references/full-guide.md"
              >
                Restore Full Guides
              </button>
            </>
          )}
          {onSyncProjectSkills && hasActiveProject && (
            <button
              className="btn-with-icon"
              disabled={busy}
              onClick={() => onSyncProjectSkills(false)}
              title="Keep only skills matching the active project stack enabled"
            >
              <IconLayers size={13} />
              <span>Sync Stack</span>
            </button>
          )}
          {onSyncProjectSkills &&
            allSkills.some((s) => !s.enabled && s.slimming?.autoDisabledByProject) && (
              <button disabled={busy} onClick={() => onSyncProjectSkills(true)}>
                Restore Auto-Pruned
              </button>
            )}
        </div>
      </div>

      {/* Skill Registry List */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          No imported skills in this view yet. Enter a GitHub repository above (or click a popular
          skill pack) to import, validate compatibility, scan security, and assign skills to agents.
        </div>
      ) : (
        <>
          {paginatedSkills.map((skill) => {
          const isExpanded = Boolean(expandedDetails[skill.id]);
          const isEditingAgents = editingAgentsFor === skill.id;
          const badgeClass =
            skill.compatibility === 'compatible'
              ? 'completed'
              : skill.compatibility === 'partially_compatible'
                ? 'warning'
                : 'error';

          return (
            <div key={skill.id} className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 220px', minWidth: 0, maxWidth: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{skill.displayName}</strong>
                    <span className={`badge ${badgeClass}`}>{skill.compatibility}</span>
                    <span className={`badge ${skill.enabled ? 'working' : 'inactive'}`}>
                      {skill.enabled ? 'ENABLED' : 'DISABLED'}
                    </span>
                    <span className="badge">{skill.version.current}</span>
                    {skill.slimming && (
                      <span className={`badge ${skill.slimming.isSlimmed ? 'completed' : ''}`}>
                        {(skill.slimming.activeSkillBytes / 1024).toFixed(1)} KB
                        {skill.slimming.isSlimmed
                          ? ` • Slimmed from ${(skill.slimming.originalSkillBytes / 1024).toFixed(1)} KB`
                          : ''}
                      </span>
                    )}
                    {!skill.enabled && skill.slimming?.autoDisabledByProject && (
                      <span className="badge warning">Auto-Pruned (Stack)</span>
                    )}
                    {skill.source.stars !== null && (
                      <span className="badge">★ {skill.source.stars.toLocaleString()}</span>
                    )}
                  </div>
                  <div className="brand-sub" style={{ marginTop: 3, overflowWrap: 'anywhere' }}>
                    {skill.description}
                  </div>
                  <div className="brand-sub" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>
                    Source: {skill.source.repo ?? 'local'}{' '}
                    {skill.source.pathInRepo ? `(${skill.source.pathInRepo})` : ''} •{' '}
                    {skill.analysis.scripts.length} script(s) •{' '}
                    {skill.analysis.dependencies.length} dep(s) •{' '}
                    {skill.securityWarnings.length} warning(s) •{' '}
                    {skill.adaptations.length} adaptation(s)
                  </div>
                </div>

                <div
                  className="skill-card-actions"
                  style={{
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                    flex: '0 1 auto',
                    minWidth: 0,
                    maxWidth: '100%',
                    justifyContent: 'flex-start',
                    marginLeft: 'auto',
                  }}
                >
                  <button
                    disabled={busy || skill.compatibility === 'incompatible'}
                    className={skill.enabled ? '' : 'btn-approve'}
                    onClick={() => onToggleSkill(skill.id, !skill.enabled)}
                  >
                    {skill.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    className="btn-with-icon"
                    disabled={busy}
                    onClick={() =>
                      setEditingAgentsFor(isEditingAgents ? null : skill.id)
                    }
                  >
                    <IconSliders size={13} />
                    <span>Assign ({skill.assignedAgents.length})</span>
                  </button>
                  {onSlimSkills && skill.compatibility !== 'incompatible' && (
                    <button
                      className="btn-with-icon"
                      disabled={busy}
                      onClick={() =>
                        onSlimSkills(skill.id, Boolean(skill.slimming?.isSlimmed))
                      }
                    >
                      <IconMinimize size={13} />
                      <span>{skill.slimming?.isSlimmed ? 'Full Guide' : 'Slim'}</span>
                    </button>
                  )}
                  {skill.source.type === 'github' && (
                    <button
                      className="btn-with-icon"
                      disabled={busy}
                      onClick={() => onUpdateSkill(skill.id)}
                    >
                      <IconRefresh size={13} />
                      <span>Update</span>
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setExpandedDetails({ ...expandedDetails, [skill.id]: !isExpanded })
                    }
                  >
                    {isExpanded ? 'Hide Report' : 'Inspect'}
                  </button>
                  <button
                    className="btn-reject btn-with-icon"
                    disabled={busy}
                    onClick={() => onRemoveSkill(skill.id)}
                    title="Remove skill"
                  >
                    <IconTrash size={13} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>

              {/* Assigned Agents Summary */}
              {skill.assignedAgents.length > 0 && !isEditingAgents && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                  <span className="brand-sub">Assigned:</span>
                  {skill.assignedAgents.map((aid) => (
                    <span key={aid} className="badge idle">
                      {aid}
                    </span>
                  ))}
                </div>
              )}

              {/* Multi-Agent Assignment Picker */}
              {isEditingAgents && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-secondary)',
                  }}
                >
                  <div className="kpi-label" style={{ marginBottom: 6 }}>
                    Click agents to assign / unassign "{skill.id}"
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <button
                      disabled={busy}
                      className={skill.assignedAgents.includes('all') ? 'btn-primary' : ''}
                      onClick={() => toggleAgentAssignment(skill, 'all')}
                    >
                      All Agents
                    </button>
                    {catalog.map((agent) => {
                      const active = skill.assignedAgents.includes(agent.id);
                      return (
                        <button
                          key={agent.id}
                          disabled={busy}
                          className={active ? 'btn-primary' : ''}
                          onClick={() => toggleAgentAssignment(skill, agent.id)}
                        >
                          {agent.name} ({agent.role})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Detailed Compatibility, Adaptations & Security Report */}
              {isExpanded && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div>
                    <div className="kpi-label" style={{ marginBottom: 4 }}>
                      Required Adaptations & Unsupported Features ({skill.adaptations.length})
                    </div>
                    {skill.adaptations.length === 0 ? (
                      <div className="brand-sub">None — natively Antigravity-compatible.</div>
                    ) : (
                      <div className="log-list">
                        {skill.adaptations.map((a, idx) => (
                          <div key={idx} className="log-item">
                            <div>
                              <span
                                className={`badge ${
                                  a.status === 'adapted'
                                    ? 'completed'
                                    : a.status === 'requires_approval'
                                      ? 'warning'
                                      : 'error'
                                }`}
                              >
                                {a.status}
                              </span>{' '}
                              <span className="badge">{a.category}</span>{' '}
                              <strong>{a.original}</strong>
                              {a.adapted ? ` -> ${a.adapted}` : ''}
                              <div className="brand-sub">{a.explanation}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="kpi-label" style={{ marginBottom: 4 }}>
                      Security Warnings ({skill.securityWarnings.length})
                    </div>
                    {skill.securityWarnings.length === 0 ? (
                      <div className="brand-sub">Zero security warnings detected.</div>
                    ) : (
                      <div className="log-list">
                        {skill.securityWarnings.map((w) => (
                          <div key={w.id} className="log-item">
                            <div>
                              <span
                                className={`badge ${
                                  w.severity === 'critical' || w.severity === 'high'
                                    ? 'error'
                                    : 'warning'
                                }`}
                              >
                                {w.severity}
                              </span>{' '}
                              <code>
                                {w.file}
                                {w.line ? `:${w.line}` : ''}
                              </code>{' '}
                              — {w.summary}
                              {w.snippet && (
                                <div
                                  className="brand-sub"
                                  style={{ fontFamily: 'monospace', overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                                >
                                  {w.snippet}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="brand-sub">
                    Originals preserved at: <code>{skill.paths.originalDir}</code>
                    <br />
                    Compatibility layer at: <code>{skill.paths.adaptedDir}</code>
                  </div>
                </div>
              )}
            </div>
          );
          })}
          <Pagination
            totalItems={filtered.length}
            currentPage={safePage}
            pageSize={pageSize}
            pageSizeOptions={[6, 10, 20]}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="skills"
          />
        </>
      )}
    </div>
  );
};
