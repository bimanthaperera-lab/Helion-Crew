import React, { useEffect, useState } from 'react';
import type { AuditEvent } from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';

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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const items = auditLog
    .filter((e) => filter === 'all' || e.category === filter)
    .slice()
    .reverse();

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [filter]);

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
        <>
          <div className="log-list">
            {paginated.map((e) => (
              <div key={e.id} className="log-item">
                <div>
                  <span
                    className={`badge ${
                      e.category === 'error'
                        ? 'error'
                        : e.category === 'hook_safety'
                          ? 'warning'
                          : ''
                    }`}
                  >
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
          <Pagination
            totalItems={items.length}
            currentPage={safePage}
            pageSize={pageSize}
            pageSizeOptions={[15, 30, 50]}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="events"
          />
        </>
      )}
    </div>
  );
};
