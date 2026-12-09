import React, { useEffect, useRef, useState } from 'react';
import {
  ANTIGRAVITY_MODEL_TIERS,
  type AgentDefinition,
  type AgentMessage,
  type AgentState,
  type AuditEvent,
  type CrewTask,
} from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';
import { IconChevronRight, IconMinimize } from './Icons.js';

interface Props {
  agentDef: AgentDefinition;
  agentCatalog?: readonly AgentDefinition[];
  agentState: AgentState;
  tasks: CrewTask[];
  messages: AgentMessage[];
  auditLog: AuditEvent[];
  noteMarkdown: string;
  busy: boolean;
  onRename: (patch: {
    agentId: string;
    name: string;
    role: string;
    summary: string;
    customInstructions?: string;
  }) => void;
  onCompactContext?: (agentId: string) => void;
  onDelete?: (agentId: string) => void;
  onClose: () => void;
}

export const AgentDetailDrawer: React.FC<Props> = ({
  agentDef,
  agentCatalog,
  agentState,
  tasks,
  messages,
  auditLog,
  noteMarkdown,
  busy,
  onRename,
  onCompactContext,
  onDelete,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(agentDef.name);
  const [roleInput, setRoleInput] = useState(agentDef.role);
  const [summaryInput, setSummaryInput] = useState(agentDef.summary);
  const [instructionsInput, setInstructionsInput] = useState(agentDef.customInstructions ?? '');
  const [loadedMdName, setLoadedMdName] = useState<string | null>(null);
  const [tasksPage, setTasksPage] = useState(1);
  const [msgsPage, setMsgsPage] = useState(1);
  const [eventsPage, setEventsPage] = useState(1);
  const [expandedMsgIds, setExpandedMsgIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move focus into the dialog on open
    (closeButtonRef.current ?? drawerPanelRef.current)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const panel = drawerPanelRef.current;
        if (!panel) return;
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => {
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden';
        });

        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || active === panel || !panel.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !panel.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  useEffect(() => {
    setNameInput(agentDef.name);
    setRoleInput(agentDef.role);
    setSummaryInput(agentDef.summary);
    setInstructionsInput(agentDef.customInstructions ?? '');
    setLoadedMdName(null);
    setEditing(false);
    setTasksPage(1);
    setMsgsPage(1);
    setEventsPage(1);
    setExpandedMsgIds({});
  }, [agentDef.id, agentDef.name, agentDef.role, agentDef.summary, agentDef.customInstructions]);

  const formatAgentName = (id: string): string => {
    if (id === 'broadcast' || id === 'all') return 'All Crew';
    if (id === agentDef.id) return agentDef.name;
    const match = agentCatalog?.find((a) => a.id === id);
    return match ? match.name : id;
  };

  const toggleMessageExpanded = (id: string) => {
    setExpandedMsgIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLoadMd = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim() || raw.trim();
    setInstructionsInput(body);
    setLoadedMdName(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
  };

  const agentTasks = tasks.filter((t) => t.assignedAgent === agentDef.id);
  const agentMsgs = messages
    .filter((m) => m.fromAgent === agentDef.id || m.toAgent === agentDef.id)
    .slice()
    .reverse();
  const agentEvents = auditLog.filter((e) => e.agentId === agentDef.id).slice().reverse();

  const TASKS_PAGE_SIZE = 6;
  const MSGS_PAGE_SIZE = 6;
  const EVENTS_PAGE_SIZE = 8;
  const safeTasksPage = Math.min(tasksPage, Math.max(1, Math.ceil(agentTasks.length / TASKS_PAGE_SIZE)));
  const safeMsgsPage = Math.min(msgsPage, Math.max(1, Math.ceil(agentMsgs.length / MSGS_PAGE_SIZE)));
  const safeEventsPage = Math.min(
    eventsPage,
    Math.max(1, Math.ceil(agentEvents.length / EVENTS_PAGE_SIZE)),
  );
  const paginatedTasks = agentTasks.slice(
    (safeTasksPage - 1) * TASKS_PAGE_SIZE,
    safeTasksPage * TASKS_PAGE_SIZE,
  );
  const paginatedMsgs = agentMsgs.slice(
    (safeMsgsPage - 1) * MSGS_PAGE_SIZE,
    safeMsgsPage * MSGS_PAGE_SIZE,
  );
  const paginatedEvents = agentEvents.slice(
    (safeEventsPage - 1) * EVENTS_PAGE_SIZE,
    safeEventsPage * EVENTS_PAGE_SIZE,
  );

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        ref={drawerPanelRef}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-detail-drawer-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
            <h2
              id="agent-detail-drawer-title"
              style={{ margin: 0, fontSize: 16, overflowWrap: 'anywhere' }}
            >
              {agentDef.name} — {agentDef.role}
            </h2>
            <div className="brand-sub">
              {agentDef.teamLabel} • <code>{agentDef.id}</code>
              {agentDef.isCustom && (
                <>
                  {' '}
                  • <span className="badge idle">Custom</span>
                </>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
            <button type="button" onClick={() => setEditing((v) => !v)}>
              {editing ? 'Cancel' : 'Rename / Edit'}
            </button>
            <button ref={closeButtonRef} type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        {editing && (
          <div className="card" style={{ borderColor: 'var(--accent)' }}>
            <div className="kpi-label" style={{ marginBottom: 8 }}>
              Rename / Edit Agent &amp; Instructions
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                placeholder="Display Name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
              <input
                placeholder="Role Title"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value)}
              />
              <textarea
                rows={2}
                placeholder="Summary"
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="brand-sub">
                  Custom Instructions (.md):{' '}
                  {loadedMdName && <span className="badge completed">{loadedMdName}</span>}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.markdown,.txt,text/markdown,text/plain"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleLoadMd(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button type="button" onClick={() => fileInputRef.current?.click()}>
                    Upload .md File
                  </button>
                  {instructionsInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setInstructionsInput('');
                        setLoadedMdName(null);
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={4}
                placeholder="Optional custom instructions or upload an .md file..."
                value={instructionsInput}
                onChange={(e) => setInstructionsInput(e.target.value)}
              />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <span className="brand-sub">
                  ID stays <code>{agentDef.id}</code> so tasks &amp; skills stay linked.
                </span>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || !nameInput.trim() || !roleInput.trim()}
                  onClick={() => {
                    onRename({
                      agentId: agentDef.id,
                      name: nameInput.trim(),
                      role: roleInput.trim(),
                      summary: summaryInput.trim() || agentDef.summary,
                      customInstructions: instructionsInput,
                    });
                    setEditing(false);
                  }}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <span className={`badge ${agentState.status}`}>{agentState.status}</span>
            <span className="badge">{agentState.active ? 'Active in Project' : 'Inactive'}</span>
            <span className="badge">Completed: {agentState.completedTasks}</span>
            <span className="badge">Failed: {agentState.failedTasks}</span>
          </div>
          {(() => {
            const ctxPct = agentState.estimatedContextPercent ?? 0;
            const usedTok = agentState.estimatedTokensUsed ?? 0;
            const isHighContext = ctxPct >= 50;
            const canTriggerCompact = agentDef.isCoordinator || usedTok > 0;
            const buttonLabel = agentDef.isCoordinator
              ? 'Checkpoint for /compact'
              : 'Reset & Compact';

            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: isHighContext ? 'var(--warning-bg)' : 'var(--bg-primary)',
                  border: `1px solid ${isHighContext ? 'var(--warning)' : 'var(--border-secondary)'}`,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className={`badge ${isHighContext ? 'waiting_approval' : 'violet'}`}>
                      Tokens:{' '}
                      {usedTok > 0
                        ? `${agentState.tokenMetricSource === 'transcript' ? '' : '~'}${usedTok.toLocaleString()}`
                        : '0'}{' '}
                      / {(agentState.contextWindowTokens ?? 200_000).toLocaleString()} ({ctxPct}%)
                      {agentState.tokenMetricSource === 'transcript'
                        ? ` · Live Transcript${agentState.transcriptBytes ? ` (${(agentState.transcriptBytes / 1024).toFixed(1)} KB)` : ''}`
                        : ' · Est.'}
                    </span>
                    {isHighContext && <span className="badge waiting_approval">Recommended</span>}
                  </div>
                  {isHighContext ? (
                    <div className="brand-sub" style={{ marginTop: 4, color: 'var(--warning)' }}>
                      {agentDef.isCoordinator
                        ? 'High main-chat context (>=50%) — save a checkpoint, then run /compact in chat.'
                        : 'High subagent context (>=50%) — Reset & Compact prevents context rot on the next turn.'}
                    </div>
                  ) : agentState.compactedAt ? (
                    <div className="brand-sub" style={{ marginTop: 4 }}>
                      Last compacted: {new Date(agentState.compactedAt).toLocaleTimeString()}
                    </div>
                  ) : null}
                </div>
                {onCompactContext && (
                  <button
                    type="button"
                    className={`btn-with-icon ${isHighContext ? 'btn-compact-recommended' : 'btn-compact-subtle'}`}
                    disabled={busy || !canTriggerCompact}
                    title={
                      agentDef.isCoordinator
                        ? 'Save a verified checkpoint & compact handoff brief, then run /compact in your Antigravity chat'
                        : canTriggerCompact
                          ? 'Save a compact working brief & clear session ID so the next subagent delegation opens a fresh context window'
                          : 'No subagent context accumulated yet'
                    }
                    onClick={() => onCompactContext(agentDef.id)}
                  >
                    <IconMinimize size={13} />
                    <span>{buttonLabel}</span>
                  </button>
                )}
              </div>
            );
          })()}
          <p style={{ margin: '0 0 8px 0', color: 'var(--text-secondary)' }}>{agentDef.summary}</p>
          <div style={{ fontSize: 11.5 }}>
            <strong>Tools:</strong> {agentDef.tools.join(', ')}
          </div>
          {agentDef.onDemandSkills.length > 0 && (
            <div style={{ fontSize: 11.5, marginTop: 4 }}>
              <strong>On-Demand Skills:</strong> {agentDef.onDemandSkills.join(', ')}
            </div>
          )}
          {agentDef.customInstructions && (
            <div style={{ marginTop: 8 }}>
              <div className="kpi-label" style={{ marginBottom: 4 }}>
                Attached Custom Instructions (.md)
              </div>
              <div className="pre-box">{agentDef.customInstructions}</div>
            </div>
          )}
          {agentState.lastConversationId && (
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
              Isolated Session ID: <code>{agentState.lastConversationId}</code>
            </div>
          )}
          {agentDef.isCustom && onDelete && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn-reject"
                disabled={busy}
                onClick={() => {
                  onDelete(agentDef.id);
                  onClose();
                }}
              >
                Delete Custom Agent
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="team-heading">Assigned Tasks ({agentTasks.length})</h3>
          {agentTasks.length === 0 ? (
            <div className="brand-sub">No tasks assigned yet.</div>
          ) : (
            <>
              <div className="log-list">
                {paginatedTasks.map((t) => {
                  const tier = ANTIGRAVITY_MODEL_TIERS[t.modelTierKey ?? 'user_selected'];
                  return (
                    <div key={t.id} className="log-item">
                      <div>
                        <strong>{t.title}</strong>
                        <div className="brand-sub">
                          Phase {t.phase} • {t.id} • {t.progressPercent}%
                          {t.complexity ? ` • ${t.complexity}` : ''} • Model: {tier.shortBadge}
                        </div>
                        {t.lastError && (
                          <div style={{ color: 'var(--danger)', fontSize: 11 }}>{t.lastError}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
                        {t.reviewVerdict && (
                          <span
                            className={`badge ${t.reviewVerdict === 'PASS' ? 'review-pass' : 'review-reject'}`}
                          >
                            {t.reviewVerdict}
                            {t.reviewAttempts && t.reviewAttempts > 1 ? ` #${t.reviewAttempts}` : ''}
                          </span>
                        )}
                        <span className={`badge ${t.status}`}>{t.status}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination
                totalItems={agentTasks.length}
                currentPage={safeTasksPage}
                pageSize={TASKS_PAGE_SIZE}
                onPageChange={setTasksPage}
                itemLabel="tasks"
              />
            </>
          )}
        </div>

        <div className="card">
          <h3 className="team-heading">Working Notes (.ai-dev-crew/notes/{agentDef.id}.md)</h3>
          <div className="pre-box">{noteMarkdown || 'No working notes saved yet.'}</div>
        </div>

        <div className="card">
          <div className="msg-section-head">
            <h3 className="team-heading" style={{ margin: 0 }}>
              Internal Messages ({agentMsgs.length})
            </h3>
            {agentMsgs.length > 0 && (
              <span className="brand-sub">Click a message for details</span>
            )}
          </div>
          {agentMsgs.length === 0 ? (
            <div className="brand-sub">No messages exchanged yet.</div>
          ) : (
            <>
              <div className="log-list">
                {paginatedMsgs.map((m) => {
                  const hasBody = Boolean(m.body && m.body.trim().length > 0);
                  const isExpanded = Boolean(expandedMsgIds[m.id]);
                  const kindBadgeClass =
                    m.kind === 'blocker'
                      ? 'badge error'
                      : m.kind === 'review'
                        ? 'badge waiting_approval'
                        : m.kind === 'resolution'
                          ? 'badge completed'
                          : 'badge';
                  const parsedTime = m.createdAt ? new Date(m.createdAt) : null;
                  const timeLabel =
                    parsedTime && !Number.isNaN(parsedTime.getTime())
                      ? parsedTime.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                  return (
                    <div key={m.id} className={`msg-card${isExpanded ? ' expanded' : ''}`}>
                      <button
                        type="button"
                        className="msg-card-toggle"
                        aria-expanded={hasBody ? isExpanded : undefined}
                        disabled={!hasBody}
                        onClick={() => hasBody && toggleMessageExpanded(m.id)}
                      >
                        <div className="msg-card-main">
                          <div className="msg-card-meta">
                            <strong>
                              {formatAgentName(m.fromAgent)} → {formatAgentName(m.toAgent)}
                            </strong>
                            <span className={kindBadgeClass}>{m.kind}</span>
                            {timeLabel && <span className="msg-card-time">{timeLabel}</span>}
                          </div>
                          <div className={`msg-card-subject${isExpanded ? ' expanded' : ''}`}>
                            {m.subject}
                          </div>
                        </div>
                        {hasBody && (
                          <span className="msg-card-chevron" aria-hidden="true">
                            <IconChevronRight size={14} />
                          </span>
                        )}
                      </button>
                      {hasBody && isExpanded && (
                        <div className="msg-card-body">{m.body}</div>
                      )}
                    </div>
                  );
                })}
              </div>
              <Pagination
                totalItems={agentMsgs.length}
                currentPage={safeMsgsPage}
                pageSize={MSGS_PAGE_SIZE}
                onPageChange={setMsgsPage}
                itemLabel="messages"
              />
            </>
          )}
        </div>

        <div className="card">
          <h3 className="team-heading">Recent Activity ({agentEvents.length})</h3>
          {agentEvents.length === 0 ? (
            <div className="brand-sub">No activity recorded yet.</div>
          ) : (
            <>
              <div className="log-list">
                {paginatedEvents.map((e) => (
                  <div key={e.id} className="log-item">
                    <span>{e.summary}</span>
                    <span className="brand-sub">{new Date(e.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
              <Pagination
                totalItems={agentEvents.length}
                currentPage={safeEventsPage}
                pageSize={EVENTS_PAGE_SIZE}
                onPageChange={setEventsPage}
                itemLabel="events"
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
