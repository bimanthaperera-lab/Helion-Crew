import crypto from 'node:crypto';
import type { AgentMessage } from '@ai-dev-crew/shared';
import { withFileLock, type WorkspaceStore } from '../store/workspace-store.js';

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
      readBy: [],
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
    return withFileLock(this.store.getMessagesFilePath(), () => {
      const all = this.store.getAllMessages();
      const matching: AgentMessage[] = [];
      let changed = false;

      const updated = all.map((m) => {
        const isDirect = m.toAgent === agentId;
        const isBroadcast = m.toAgent === 'all';
        if (!isDirect && !isBroadcast) {
          return m;
        }

        const existingReadBy = Array.isArray(m.readBy) ? m.readBy : [];
        const alreadyReadByAgent = isBroadcast
          ? existingReadBy.includes(agentId)
          : m.read || existingReadBy.includes(agentId);

        matching.push({
          ...m,
          read: alreadyReadByAgent,
          readBy: [...existingReadBy],
        });

        if (!markRead) {
          return m;
        }

        const nextReadBy = existingReadBy.includes(agentId)
          ? existingReadBy
          : [...existingReadBy, agentId];

        if (isDirect) {
          if (!m.read || nextReadBy !== existingReadBy) {
            changed = true;
            return { ...m, read: true, readBy: nextReadBy };
          }
          return m;
        }

        // Broadcast ('all'): never flip global `read` to true; record per-recipient read in `readBy`
        if (nextReadBy !== existingReadBy || m.read) {
          changed = true;
          return { ...m, read: false, readBy: nextReadBy };
        }
        return m;
      });

      if (markRead && changed) {
        this.store.saveAllMessages(updated);
      }

      return matching;
    });
  }
}
