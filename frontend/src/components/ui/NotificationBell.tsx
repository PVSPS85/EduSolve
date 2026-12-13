import React, { useEffect, useState, useCallback } from 'react';
import { Bell, Check } from './icons';
import { notificationService, NotificationRecord } from '../../services/notificationService';
import { useAuth } from '../../contexts/AuthContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const list = await notificationService.fetchNotifications({ limit: 20 });
      setNotifications(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const handleMarkRead = async (id: string) => {
    try {
      const updated = await notificationService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || now })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark all as read.');
    }
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        className="relative w-9 h-9 rounded-xl border border-[#E5E7EB] hover:border-[#70A1A8] bg-[#FAF9F6] flex items-center justify-center text-[#14334A] hover:bg-[#EBF4F5] transition-colors cursor-pointer shadow-2xs"
        aria-label="Notifications"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#EA4335] text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#E5E7EB] shadow-xl z-50 overflow-hidden text-left">
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
            <span className="text-xs font-bold text-[#14334A]">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-[11px] font-semibold text-[#70A1A8] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Check size={12} />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
            {isLoading && notifications.length === 0 ? (
              <div className="p-4 text-xs text-[#64748B] text-center">Loading notifications...</div>
            ) : error ? (
              <div className="p-4 text-xs text-[#B91C1C] text-center">{error}</div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-xs text-[#94A3B8] text-center">
                You&apos;re all caught up. No notifications yet.
              </div>
            ) : (
              notifications.map((notif) => {
                const isUnread = !notif.read_at;
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      if (isUnread) void handleMarkRead(notif.id);
                    }}
                    className={`w-full text-left p-3.5 hover:bg-[#FAF9F6] transition-colors cursor-pointer ${
                      isUnread ? 'bg-[#EBF4F5]/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#14334A]">{notif.title}</span>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-[#70A1A8] shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">{notif.body}</p>
                    <span className="text-[10px] text-[#94A3B8] mt-1 block">
                      {new Date(notif.created_at).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
