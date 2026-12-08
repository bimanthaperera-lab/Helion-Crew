import crypto from 'node:crypto';
import type { ApprovalGateType, ApprovalRequest } from '@ai-dev-crew/shared';
import type { WorkspaceStore } from '../store/workspace-store.js';

export interface CreateApprovalInput {
  gateType: ApprovalGateType;
  phase: number;
  requestedBy: string;
  action: string;
  rationale: string;
  expectedImpact: string;
  affectedTargets?: string[];
}

export class ApprovalEngine {
  constructor(private readonly store: WorkspaceStore) {}

  requestApproval(input: CreateApprovalInput): ApprovalRequest {
    const approvals = this.store.getApprovals();
    const request: ApprovalRequest = {
      id: `apr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      gateType: input.gateType,
      phase: input.phase,
      requestedBy: input.requestedBy,
      action: input.action,
      rationale: input.rationale,
      expectedImpact: input.expectedImpact,
      affectedTargets: input.affectedTargets ?? [],
      status: 'pending',
      userComment: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    approvals.push(request);
    this.store.saveApprovals(approvals);

    const project = this.store.getProject();
    if (project) {
      project.status = 'waiting_approval';
      if (project.agents[input.requestedBy]) {
        project.agents[input.requestedBy].status = 'waiting_approval';
      }
      this.store.saveProject(project);
    }

    this.store.appendAudit({
      category: 'approval',
      agentId: input.requestedBy,
      summary: `Approval requested [${input.gateType}]: ${input.action}`,
      details: { approvalId: request.id, gateType: input.gateType, phase: input.phase },
    });

    return request;
  }

  resolveApproval(
    approvalId: string,
    decision: 'approved' | 'rejected',
    userComment?: string,
  ): ApprovalRequest {
    const approvals = this.store.getApprovals();
    const target = approvals.find((a) => a.id === approvalId);
    if (!target) {
      throw new Error(`Approval request not found: ${approvalId}`);
    }

    // Strict non-bypass rule: an explicit rejection is immutable and can NEVER be flipped to approved.
    if (target.status === 'rejected') {
      throw new Error(
        `Approval ${approvalId} was explicitly REJECTED and cannot be bypassed or modified. Create a new revised proposal if needed.`,
      );
    }
    if (target.status === 'approved' && decision === 'approved') {
      return target;
    }

    target.status = decision;
    target.userComment = userComment ?? null;
    target.resolvedAt = new Date().toISOString();
    this.store.saveApprovals(approvals);

    const project = this.store.getProject();
    if (project) {
      const stillPending = approvals.some((a) => a.status === 'pending');
      if (!stillPending && project.status === 'waiting_approval') {
        project.status = 'active';
      }
      const agent = project.agents[target.requestedBy];
      if (agent && agent.status === 'waiting_approval') {
        agent.status = decision === 'approved' ? 'idle' : 'blocked';
      }
      this.store.saveProject(project);
    }

    this.store.appendAudit({
      category: 'approval',
      agentId: target.requestedBy,
      summary: `Approval ${decision.toUpperCase()} [${target.gateType}]: ${target.action}`,
      details: { approvalId: target.id, decision, userComment: userComment ?? null },
    });

    return target;
  }

  hasApprovedGate(gateType: ApprovalGateType, phase?: number, target?: string): boolean {
    const approvals = this.store.getApprovals();
    const normalizedTarget = target && target.length > 0 ? target.toLowerCase() : null;
    const matching = approvals
      .map((approval, index) => ({ approval, index }))
      .filter(({ approval }) => {
        if (approval.gateType !== gateType) return false;
        if (phase !== undefined && approval.phase !== phase) return false;
        if (normalizedTarget !== null) {
          return (
            approval.affectedTargets.some((t) =>
              t.toLowerCase().includes(normalizedTarget),
            ) || approval.action.toLowerCase().includes(normalizedTarget)
          );
        }
        return true;
      });

    if (matching.length === 0) return false;

    matching.sort((a, b) => {
      const tsA = Date.parse(a.approval.resolvedAt ?? a.approval.createdAt);
      const tsB = Date.parse(b.approval.resolvedAt ?? b.approval.createdAt);
      const validA = Number.isNaN(tsA) ? 0 : tsA;
      const validB = Number.isNaN(tsB) ? 0 : tsB;
      if (validB !== validA) return validB - validA;
      return b.index - a.index;
    });

    return matching[0].approval.status === 'approved';
  }

  listPending(): ApprovalRequest[] {
    return this.store.getApprovals().filter((a) => a.status === 'pending');
  }
}
