import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Bell, Check, ArrowRight, RefreshCw } from './icons';
import { notificationService, NotificationRecord } from '../../services/notificationService';
import { useAuth } from '../../contexts/AuthContext';

export interface NotificationBellProps {
  onNavigatePath?: (path: string) => void;
}

export default function NotificationBell({ onNavigatePath }: NotificationBellProps) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const handleMarkRead = async (id: string) => {
    if (markingId === id || isMarkingAll) return;
    setMarkingId(id);
    setError(null);
    try {
      const updated = await notificationService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (isMarkingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    setError(null);
    try {
      await notificationService.markAllAsRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || now })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark all as read.');
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notif: NotificationRecord) => {
    if (!notif.read_at) {
      await handleMarkRead(notif.id);
    }
    if (notif.link_path && onNavigatePath) {
      setOpen(false);
      onNavigatePath(notif.link_path);
    }
  };

  if (!user) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        className="relative w-9 h-9 rounded-xl border border-[#E5E7EB] hover:border-[#70A1A8] bg-[#FAF9F6] flex items-center justify-center text-[#14334A] hover:bg-[#EBF4F5] transition-colors cursor-pointer shadow-2xs"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#EA4335] text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notifications panel"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-[#E5E7EB] shadow-xl z-50 overflow-hidden text-left"
        >
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#14334A]">
              Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="text-[11px] font-semibold text-[#14334A] hover:text-[#70A1A8] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check size={12} />
                  <span>{isMarkingAll ? 'Marking...' : 'Mark all as read'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void loadNotifications()}
                aria-label="Refresh notifications"
                className="p-1 rounded-lg text-[#64748B] hover:text-[#14334A] hover:bg-[#FAF9F6] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw size={12} />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
            {isLoading && notifications.length === 0 ? (
              <div className="p-4 text-xs text-[#64748B] text-center">Loading notifications...</div>
            ) : error ? (
              <div role="alert" className="p-4 text-xs text-[#B91C1C] text-center">
                {error}
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-xs text-[#94A3B8] text-center">
                You&apos;re all caught up. No notifications yet.
              </div>
            ) : (
              notifications.map((notif) => {
                const isUnread = !notif.read_at;
                const isBusy = markingId === notif.id;
                return (
                  <div
                    key={notif.id}
                    className={`p-3.5 transition-colors ${
                      isUnread ? 'bg-[#EBF4F5]/45' : 'bg-white opacity-80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleNotificationClick(notif)}
                        className="text-left flex-1 min-w-0 cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5">
                          {isUnread && (
                            <span
                              aria-label="Unread"
                              className="w-2 h-2 rounded-full bg-[#14334A] shrink-0"
                            />
                          )}
                          <span
                            className={`text-xs truncate ${
                              isUnread
                                ? 'font-bold text-[#14334A]'
                                : 'font-semibold text-[#64748B]'
                            } group-hover:text-[#70A1A8]`}
                          >
                            {notif.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                          {notif.body}
                        </p>
                      </button>

                      {isUnread && (
                        <button
                          type="button"
                          disabled={isBusy || isMarkingAll}
                          onClick={() => void handleMarkRead(notif.id)}
                          title="Mark as read"
                          aria-label={`Mark "${notif.title}" as read`}
                          className="shrink-0 p-1 rounded-lg text-[#70A1A8] hover:text-[#14334A] hover:bg-white disabled:opacity-50 cursor-pointer"
                        >
                          <Check size={13} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <span className="text-[10px] text-[#94A3B8]">
                        {new Date(notif.created_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      {notif.link_path && onNavigatePath && (
                        <button
                          type="button"
                          onClick={() => void handleNotificationClick(notif)}
                          className="text-[10px] font-semibold text-[#14334A] hover:text-[#70A1A8] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Open</span>
                          <ArrowRight size={10} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
