import React, { useState } from 'react';
import {
  getAgentDefinition,
  type ApprovalRequest,
  type PermissionPreferences,
} from '@ai-dev-crew/shared';
import { IconSettings, IconShieldCheck } from './Icons.js';
import { Pagination } from './Pagination.js';

interface Props {
  approvals: ApprovalRequest[];
  preferences: PermissionPreferences | undefined;
  busy: boolean;
  canNotifyChat: boolean;
  onResolve: (approvalId: string, decision: 'approved' | 'rejected', comment: string) => void;
  onOpenSettings?: () => void;
}

export const ApprovalQueue: React.FC<Props> = ({
  approvals,
  preferences,
  busy,
  canNotifyChat,
  onResolve,
  onOpenSettings,
}) => {
  const [comments, setComments] = useState<Record<string, string>>({});
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(6);

  const pending = approvals.filter((a) => a.status === 'pending');
  const resolved = approvals.filter((a) => a.status !== 'pending').reverse();
  const totalHistoryPages = Math.max(1, Math.ceil(resolved.length / historyPageSize));
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
  const paginatedResolved = resolved.slice(
    (safeHistoryPage - 1) * historyPageSize,
    safeHistoryPage * historyPageSize,
  );

  return (
    <div>
      {/* Compact Active Permission Summary Bar (Full Config in Settings) */}
      {preferences && (
        <div className="compact-status-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <IconShieldCheck size={15} className="accent-icon" />
            <span style={{ fontWeight: 600, fontSize: 12.5 }}>Permission profile:</span>
            <span className="badge idle">{preferences.profile}</span>
            <span className="brand-sub">
              Catastrophic commands &amp; hardcoded secret writes remain permanently blocked.
            </span>
          </div>
          {onOpenSettings && (
            <button type="button" className="btn-with-icon" onClick={onOpenSettings}>
              <IconSettings size={13} />
              <span>Configure in Settings</span>
            </button>
          )}
        </div>
      )}
      {!canNotifyChat && pending.length > 0 && (
        <div className="toast" style={{ marginBottom: 10 }}>
          Global Sidebar View: Decisions are saved immediately to the project store. Return to your
          active project chat to resume Atlas.
        </div>
      )}

      <h3 className="team-heading">Pending User Approvals ({pending.length})</h3>
      {pending.length === 0 ? (
        <div className="empty-state" style={{ marginBottom: 14 }}>
          No pending approvals right now. Atlas will pause here whenever a mandatory checkpoint is
          reached.
        </div>
      ) : (
        pending.map((apr) => {
          const requester = getAgentDefinition(apr.requestedBy);
          return (
            <div key={apr.id} className="approval-card pending-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                <strong style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{apr.action}</strong>
                <span className="badge waiting_approval">{apr.gateType}</span>
              </div>

              <div className="approval-grid">
                <span className="approval-label">Requested By</span>
                <span>
                  {requester ? `${requester.name} (${requester.role})` : apr.requestedBy} • Phase{' '}
                  {apr.phase}
                </span>

                <span className="approval-label">Why Necessary</span>
                <span>{apr.rationale}</span>

                <span className="approval-label">Expected Impact</span>
                <span>{apr.expectedImpact}</span>

                {apr.affectedTargets.length > 0 && (
                  <>
                    <span className="approval-label">Affected</span>
                    <span>{apr.affectedTargets.join(', ')}</span>
                  </>
                )}
              </div>

              <div
                className="approval-actions-row"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                  marginTop: 8,
                  minWidth: 0,
                }}
              >
                <input
                  style={{ flex: '1 1 180px', minWidth: 0, maxWidth: '100%' }}
                  placeholder="Optional comment or revision feedback..."
                  value={comments[apr.id] ?? ''}
                  onChange={(e) => setComments({ ...comments, [apr.id]: e.target.value })}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn-approve"
                    disabled={busy}
                    onClick={() => onResolve(apr.id, 'approved', comments[apr.id] ?? '')}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn-reject"
                    disabled={busy}
                    onClick={() => onResolve(apr.id, 'rejected', comments[apr.id] ?? '')}
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}

      <h3 className="team-heading" style={{ marginTop: 14 }}>
        Decision History ({resolved.length})
      </h3>
      {resolved.length === 0 ? (
        <div className="brand-sub">No resolved approvals yet.</div>
      ) : (
        <>
          {paginatedResolved.map((apr) => (
            <div key={apr.id} className="approval-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <strong>{apr.action}</strong>{' '}
                  <span className="brand-sub">({apr.gateType})</span>
                </span>
                <span className={`badge ${apr.status}`}>
                  {apr.status === 'rejected' ? 'REJECTED (Immutable)' : 'APPROVED'}
                </span>
              </div>
              {apr.userComment && (
                <div className="brand-sub" style={{ marginTop: 4 }}>
                  Note: {apr.userComment}
                </div>
              )}
            </div>
          ))}
          <Pagination
            totalItems={resolved.length}
            currentPage={safeHistoryPage}
            pageSize={historyPageSize}
            pageSizeOptions={[6, 12, 24]}
            onPageChange={setHistoryPage}
            onPageSizeChange={setHistoryPageSize}
            itemLabel="decisions"
          />
        </>
      )}
    </div>
  );
};
