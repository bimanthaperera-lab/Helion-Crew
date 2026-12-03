import React, { useEffect, useRef, useState } from 'react';
import type {
  AgentDefinition,
  AgentMessage,
  AgentState,
  AuditEvent,
  CrewTask,
} from '@ai-dev-crew/shared';

interface Props {
  agentDef: AgentDefinition;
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
  onDelete?: (agentId: string) => void;
  onClose: () => void;
}

export const AgentDetailDrawer: React.FC<Props> = ({
  agentDef,
  agentState,
  tasks,
  messages,
  auditLog,
  noteMarkdown,
  busy,
  onRename,
  onDelete,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(agentDef.name);
  const [roleInput, setRoleInput] = useState(agentDef.role);
  const [summaryInput, setSummaryInput] = useState(agentDef.summary);
  const [instructionsInput, setInstructionsInput] = useState(agentDef.customInstructions ?? '');
  const [loadedMdName, setLoadedMdName] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(agentDef.name);
    setRoleInput(agentDef.role);
    setSummaryInput(agentDef.summary);
    setInstructionsInput(agentDef.customInstructions ?? '');
    setLoadedMdName(null);
    setEditing(false);
  }, [agentDef.id, agentDef.name, agentDef.role, agentDef.summary, agentDef.customInstructions]);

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
    .slice(-25)
    .reverse();
  const agentEvents = auditLog.filter((e) => e.agentId === agentDef.id).slice(-25).reverse();

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>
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
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button onClick={() => setEditing((v) => !v)}>
              {editing ? 'Cancel' : 'Rename / Edit'}
            </button>
            <button onClick={onClose}>Close</button>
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

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="brand-sub">
                  ID stays <code>{agentDef.id}</code> so tasks &amp; skills stay linked.
                </span>
                <button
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
            {agentState.estimatedContextPercent !== null && (
              <span className="badge">Est. Context: {agentState.estimatedContextPercent}%</span>
            )}
          </div>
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
            <div className="log-list">
              {agentTasks.map((t) => (
                <div key={t.id} className="log-item">
                  <div>
                    <strong>{t.title}</strong>
                    <div className="brand-sub">
                      Phase {t.phase} • {t.id} • {t.progressPercent}%
                    </div>
                    {t.lastError && (
                      <div style={{ color: 'var(--danger)', fontSize: 11 }}>{t.lastError}</div>
                    )}
                  </div>
                  <span className={`badge ${t.status}`}>{t.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="team-heading">Working Notes (.ai-dev-crew/notes/{agentDef.id}.md)</h3>
          <div className="pre-box">{noteMarkdown || 'No working notes saved yet.'}</div>
        </div>

        <div className="card">
          <h3 className="team-heading">Messages ({agentMsgs.length})</h3>
          {agentMsgs.length === 0 ? (
            <div className="brand-sub">No messages exchanged yet.</div>
          ) : (
            <div className="log-list">
              {agentMsgs.map((m) => (
                <div key={m.id} className="log-item">
                  <div>
                    <strong>
                      {m.fromAgent} → {m.toAgent}
                    </strong>{' '}
                    <span className="badge">{m.kind}</span>
                    <div>{m.subject}</div>
                    <div className="brand-sub">{m.body}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="team-heading">Recent Activity ({agentEvents.length})</h3>
          {agentEvents.length === 0 ? (
            <div className="brand-sub">No activity recorded yet.</div>
          ) : (
            <div className="log-list">
              {agentEvents.map((e) => (
                <div key={e.id} className="log-item">
                  <span>{e.summary}</span>
                  <span className="brand-sub">{new Date(e.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
