import React, { useState } from 'react';
import { getAgentDefinition, type ApprovalRequest } from '@ai-dev-crew/shared';

interface Props {
  approvals: ApprovalRequest[];
  busy: boolean;
  canNotifyChat: boolean;
  onResolve: (approvalId: string, decision: 'approved' | 'rejected', comment: string) => void;
}

export const ApprovalQueue: React.FC<Props> = ({
  approvals,
  busy,
  canNotifyChat,
  onResolve,
}) => {
  const [comments, setComments] = useState<Record<string, string>>({});

  const pending = approvals.filter((a) => a.status === 'pending');
  const resolved = approvals.filter((a) => a.status !== 'pending').reverse();

  return (
    <div>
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{apr.action}</strong>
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

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                <input
                  style={{ flex: 1 }}
                  placeholder="Optional comment or revision feedback..."
                  value={comments[apr.id] ?? ''}
                  onChange={(e) => setComments({ ...comments, [apr.id]: e.target.value })}
                />
                <button
                  className="btn-approve"
                  disabled={busy}
                  onClick={() => onResolve(apr.id, 'approved', comments[apr.id] ?? '')}
                >
                  Approve
                </button>
                <button
                  className="btn-reject"
                  disabled={busy}
                  onClick={() => onResolve(apr.id, 'rejected', comments[apr.id] ?? '')}
                >
                  Reject
                </button>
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
        resolved.map((apr) => (
          <div key={apr.id} className="approval-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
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
        ))
      )}
    </div>
  );
};
