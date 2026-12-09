import React, { useState } from 'react';
import type { Checkpoint } from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';

interface Props {
  workspacePath: string | null;
  checkpoints: Checkpoint[];
  decisionsMarkdown: string;
  busy: boolean;
  onCreateCheckpoint: (note: string) => void;
  onOpenFile: (relativePath: string) => void;
}

export const MemoryPanel: React.FC<Props> = ({
  workspacePath,
  checkpoints,
  decisionsMarkdown,
  busy,
  onCreateCheckpoint,
  onOpenFile,
}) => {
  const [note, setNote] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const totalPages = Math.max(1, Math.ceil(checkpoints.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedCheckpoints = checkpoints.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 className="team-heading" style={{ margin: 0 }}>
            Verified Checkpoints ({checkpoints.length})
          </h3>
          {workspacePath && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
              <button type="button" onClick={() => onOpenFile('.ai-dev-crew/handoff-brief.md')}>
                Open Handoff Brief
              </button>
              <button type="button" onClick={() => onOpenFile('.ai-dev-crew/decisions.md')}>
                Open Decisions Log
              </button>
            </div>
          )}
        </div>

        <div
          className="memory-actions-row"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            marginTop: 10,
            alignItems: 'center',
            minWidth: 0,
          }}
        >
          <input
            style={{ flex: '1 1 180px', minWidth: 0, maxWidth: '100%' }}
            placeholder="Checkpoint summary note (optional)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !workspacePath}
            onClick={() => {
              onCreateCheckpoint(note);
              setNote('');
            }}
          >
            Save Checkpoint Now
          </button>
        </div>

        <div className="log-list" style={{ marginTop: 10 }}>
          {checkpoints.length === 0 ? (
            <div className="brand-sub">No checkpoints saved yet.</div>
          ) : (
            paginatedCheckpoints.map((cp) => (
              <div key={cp.id} className="log-item">
                <div style={{ minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' }}>
                  <strong>{cp.id}</strong>{' '}
                  <span className={`badge ${cp.reason === 'quota_5h_safe_stop' ? 'warning' : 'completed'}`}>
                    {cp.reason}
                  </span>{' '}
                  <span className="badge">Phase {cp.phase}</span>
                  {cp.gitCommitSha && <span className="badge">git:{cp.gitCommitSha}</span>}
                  <div style={{ marginTop: 4 }}>{cp.completedSummary}</div>
                  <div className="brand-sub">
                    Pending tasks: {cp.pendingTaskIds.length} • Pending approvals:{' '}
                    {cp.pendingApprovalIds.length}
                    {cp.safeResumeAfterIso
                      ? ` • Safe resume after: ${new Date(cp.safeResumeAfterIso).toLocaleTimeString()}`
                      : ''}
                  </div>
                </div>
                <span className="brand-sub" style={{ whiteSpace: 'nowrap' }}>
                  {new Date(cp.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
        <Pagination
          totalItems={checkpoints.length}
          currentPage={safePage}
          pageSize={pageSize}
          pageSizeOptions={[5, 10, 20]}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="checkpoints"
        />
      </div>

      <div className="card">
        <h3 className="team-heading">Project Decision Log (.ai-dev-crew/decisions.md)</h3>
        <div className="pre-box">{decisionsMarkdown || 'No decisions recorded yet.'}</div>
      </div>
    </div>
  );
};
