import { invokeEdgeFunction } from './api';

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  body: string;
  link_path: string | null;
  read_at: string | null;
  created_at: string;
}

export const notificationService = {
  async fetchNotifications(options: {
    limit?: number;
    unreadOnly?: boolean;
    before?: string;
  } = {}): Promise<NotificationRecord[]> {
    const params = new URLSearchParams();
    params.set('limit', String(options.limit ?? 20));
    if (options.unreadOnly) params.set('unread', 'true');
    if (options.before) params.set('before', options.before);

    const res = await invokeEdgeFunction<{ notifications: NotificationRecord[]; count: number }>(
      `notification-list?${params.toString()}`,
      undefined,
      { method: 'GET' },
    );
    return res.notifications ?? [];
  },

  async markAsRead(notificationId: string): Promise<NotificationRecord> {
    const res = await invokeEdgeFunction<
      { notification: NotificationRecord },
      { notification_id: string }
    >('notification-mark-read', { notification_id: notificationId });
    return res.notification;
  },

  async markAllAsRead(): Promise<void> {
    await invokeEdgeFunction<{ message: string }, { mark_all: boolean }>(
      'notification-mark-read',
      { mark_all: true },
    );
  },
};
