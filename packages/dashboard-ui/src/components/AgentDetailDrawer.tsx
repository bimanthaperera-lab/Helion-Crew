import React from 'react';
import {
  getAgentDefinition,
  type AgentMessage,
  type AgentState,
  type AuditEvent,
  type CrewTask,
} from '@ai-dev-crew/shared';

interface Props {
  agentId: string;
  agentState: AgentState;
  tasks: CrewTask[];
  messages: AgentMessage[];
  auditLog: AuditEvent[];
  noteMarkdown: string;
  onClose: () => void;
}

export const AgentDetailDrawer: React.FC<Props> = ({
  agentId,
  agentState,
  tasks,
  messages,
  auditLog,
  noteMarkdown,
  onClose,
}) => {
  const def = getAgentDefinition(agentId);
  if (!def) return null;

  const agentTasks = tasks.filter((t) => t.assignedAgent === agentId);
  const agentMsgs = messages.filter((m) => m.fromAgent === agentId || m.toAgent === agentId).slice(-25).reverse();
  const agentEvents = auditLog.filter((e) => e.agentId === agentId).slice(-25).reverse();

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {def.name} — {def.role}
            </h2>
            <div className="brand-sub">
              {def.teamLabel} • <code>{def.id}</code>
            </div>
          </div>
          <button onClick={onClose}>Close</button>
        </div>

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
          <p style={{ margin: '0 0 8px 0', color: 'var(--text-secondary)' }}>{def.summary}</p>
          <div style={{ fontSize: 11.5 }}>
            <strong>Tools:</strong> {def.tools.join(', ')}
          </div>
          {def.onDemandSkills.length > 0 && (
            <div style={{ fontSize: 11.5, marginTop: 4 }}>
              <strong>On-Demand Skills:</strong> {def.onDemandSkills.join(', ')}
            </div>
          )}
          {agentState.lastConversationId && (
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
              Isolated Session ID: <code>{agentState.lastConversationId}</code>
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
          <h3 className="team-heading">Working Notes (.ai-dev-crew/notes/{agentId}.md)</h3>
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
