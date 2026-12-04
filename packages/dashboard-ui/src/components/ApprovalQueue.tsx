import React, { useState } from 'react';
import {
  getAgentDefinition,
  type ApprovalRequest,
  type PermissionPreferences,
  type PermissionProfile,
} from '@ai-dev-crew/shared';
import { Pagination } from './Pagination.js';

interface Props {
  approvals: ApprovalRequest[];
  preferences: PermissionPreferences | undefined;
  busy: boolean;
  canNotifyChat: boolean;
  onResolve: (approvalId: string, decision: 'approved' | 'rejected', comment: string) => void;
  onUpdatePermissions: (patch: Partial<PermissionPreferences> & { profile?: PermissionProfile }) => void;
}

export const ApprovalQueue: React.FC<Props> = ({
  approvals,
  preferences,
  busy,
  canNotifyChat,
  onResolve,
  onUpdatePermissions,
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
      {/* Permission Profile & Granular Preference Controls */}
      {preferences && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 className="team-heading" style={{ margin: 0 }}>
                Permission Preferences (Avoid Repeated Prompts)
              </h3>
              <div className="brand-sub">
                Choose when the crew asks for permission. Catastrophic commands &amp; secret leaks are always blocked.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['essential', 'Essential Only (Recommended)'],
                  ['autonomous', 'Autonomous (Deploy-Only)'],
                  ['strict', 'Strict Checkpoints'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  disabled={busy}
                  className={preferences.profile === key ? 'btn-primary' : ''}
                  onClick={() => onUpdatePermissions({ profile: key })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 6,
              marginTop: 10,
              fontSize: 12,
            }}
          >
            {(
              [
                ['confirmProductionDeploy', 'Production Deployments'],
                ['confirmSensitiveFiles', 'Sensitive Files (.env, .key)'],
                ['confirmDestructiveGit', 'Destructive Git (reset --hard)'],
                ['confirmImportedSkillScripts', 'Imported Skill Scripts'],
                ['confirmRiskyDependencies', 'Risky Global Installs'],
                ['confirmPhaseCheckpoints', 'Every Phase Transition'],
                ['confirmFileOverwrites', 'Existing File Overwrites'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 6px',
                  borderRadius: 6,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={preferences[field]}
                  disabled={busy}
                  onChange={(e) => onUpdatePermissions({ [field]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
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
        <>
          {paginatedResolved.map((apr) => (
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
