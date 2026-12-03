import crypto from 'node:crypto';
import type { AgentMessage } from '@ai-dev-crew/shared';
import type { WorkspaceStore } from '../store/workspace-store.js';

export interface PostMessageInput {
  fromAgent: string;
  toAgent: string;
  subject: string;
  body: string;
  kind: AgentMessage['kind'];
  taskId?: string | null;
}

export class MessageBus {
  constructor(private readonly store: WorkspaceStore) {}

  post(input: PostMessageInput): AgentMessage {
    const msg: AgentMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      fromAgent: input.fromAgent,
      toAgent: input.toAgent,
      taskId: input.taskId ?? null,
      subject: input.subject,
      body: input.body,
      kind: input.kind,
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.store.appendMessage(msg);
    this.store.appendAudit({
      category: 'message',
      agentId: input.fromAgent,
      summary: `${input.fromAgent} -> ${input.toAgent} [${input.kind}]: ${input.subject}`,
      details: { messageId: msg.id, taskId: msg.taskId },
    });
    return msg;
  }

  readInbox(agentId: string, markRead = true): AgentMessage[] {
    const all = this.store.getMessages(500);
    const matching = all.filter((m) => m.toAgent === agentId || m.toAgent === 'all');
    if (markRead && matching.some((m) => !m.read)) {
      const updated = all.map((m) =>
        m.toAgent === agentId || m.toAgent === 'all' ? { ...m, read: true } : m,
      );
      this.store.saveAllMessages(updated);
    }
    return matching;
  }
}
