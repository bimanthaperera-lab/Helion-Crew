import React from 'react';
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconShieldAlert,
  IconSparkles,
  IconX,
} from './Icons.js';

export type NotificationTone = 'success' | 'warning' | 'error' | 'info';

export interface PushNotificationItem {
  id: string;
  tone: NotificationTone;
  title: string;
  message?: string;
  durationMs: number;
  actionLabel?: string;
  onAction?: () => void;
}

interface Props {
  items: PushNotificationItem[];
  onDismiss: (id: string) => void;
}

const ToneIcon: React.FC<{ tone: NotificationTone }> = ({ tone }) => {
  switch (tone) {
    case 'success':
      return <IconCheckCircle size={16} />;
    case 'warning':
      return <IconShieldAlert size={16} />;
    case 'error':
      return <IconAlertTriangle size={16} />;
    case 'info':
    default:
      return <IconSparkles size={16} />;
  }
};

export const PushNotifications: React.FC<Props> = ({ items, onDismiss }) => {
  if (items.length === 0) return null;

  return (
    <div className="push-notif-stack" aria-live="polite" aria-label="Notifications">
      {items.map((item) => (
        <div
          key={item.id}
          role={item.tone === 'error' || item.tone === 'warning' ? 'alert' : 'status'}
          className={`push-notif tone-${item.tone}`}
        >
          <span className={`push-notif-icon tone-${item.tone}`}>
            <ToneIcon tone={item.tone} />
          </span>
          <div className="push-notif-body">
            <div className="push-notif-title">{item.title}</div>
            {item.message && <div className="push-notif-msg">{item.message}</div>}
            {item.actionLabel && item.onAction && (
              <button
                type="button"
                className="push-notif-action"
                onClick={() => {
                  item.onAction?.();
                  onDismiss(item.id);
                }}
              >
                {item.actionLabel}
              </button>
            )}
          </div>
          <button
            type="button"
            className="push-notif-close"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(item.id)}
          >
            <IconX size={13} />
          </button>
          <span
            className={`push-notif-bar tone-${item.tone}`}
            style={{ animationDuration: `${item.durationMs}ms` }}
          />
        </div>
      ))}
    </div>
  );
};
