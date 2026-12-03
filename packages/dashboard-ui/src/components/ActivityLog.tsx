import React, { useState } from 'react';
import type { AuditEvent } from '@ai-dev-crew/shared';

interface Props {
  auditLog: AuditEvent[];
}

const CATEGORIES = [
  'all',
  'lifecycle',
  'task',
  'approval',
  'message',
  'hook_safety',
  'context',
  'quota',
  'checkpoint',
  'error',
] as const;

export const ActivityLog: React.FC<Props> = ({ auditLog }) => {
  const [filter, setFilter] = useState<string>('all');

  const items = auditLog
    .filter((e) => filter === 'all' || e.category === filter)
    .slice(-150)
    .reverse();

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`tab-btn ${filter === cat ? 'active' : ''}`}
            onClick={() => setFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="empty-state">No events matching filter "{filter}".</div>
      ) : (
        <div className="log-list">
          {items.map((e) => (
            <div key={e.id} className="log-item">
              <div>
                <span className={`badge ${e.category === 'error' ? 'error' : e.category === 'hook_safety' ? 'warning' : ''}`}>
                  {e.category}
                </span>{' '}
                {e.agentId && <span className="badge">{e.agentId}</span>}{' '}
                <span>{e.summary}</span>
              </div>
              <span className="brand-sub" style={{ whiteSpace: 'nowrap' }}>
                {new Date(e.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
