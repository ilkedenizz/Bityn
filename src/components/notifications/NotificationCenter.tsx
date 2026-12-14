import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Info,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatTimeAgo } from '../../utils/dates';
import { getNotificationPreferences } from '../../utils/reminders';

interface NotificationCenterProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationCenter({ open, onClose }: NotificationCenterProps) {
  const {
    state,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    toggleNotificationRead,
    markAllNotificationsRead,
    removeNotification,
    clearAllNotifications,
    openHabitDetail,
    setActiveSection,
  } = useApp();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const notifPrefs = useMemo(
    () => getNotificationPreferences(state.preferences.notifications),
    [state.preferences.notifications],
  );

  const visibleItems = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter],
  );

  if (!open) return null;

  const handleOpenHabit = (notificationId: string, habitId: string) => {
    markNotificationRead(notificationId);
    onClose();
    openHabitDetail(habitId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide flex h-full w-full max-w-md flex-col border-l border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--green-bright)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Notifications
            </h2>
            {unreadNotificationCount > 0 && (
              <span className="rounded-full bg-[var(--green-primary)]/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--green-bright)]">
                {unreadNotificationCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                setActiveSection('settings');
              }}
              title="Reminder settings"
              aria-label="Open reminder settings"
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter & Bulk Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] bg-[var(--bg-canvas)]/50 px-4 py-2.5">
          <div
            className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
            role="group"
            aria-label="Filter notifications"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              aria-pressed={filter === 'all'}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              aria-pressed={filter === 'unread'}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                filter === 'unread'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Unread ({unreadNotificationCount})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--green-bright)]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearAllNotifications}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear all
              </button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3">
          {!notifPrefs.enabled && notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)]/50 px-5 py-10 text-center">
              <BellOff className="h-6 w-6 text-[var(--text-muted)]" />
              <p className="mt-3 text-xs font-semibold text-[var(--text-primary)]">
                Habit reminders are currently off
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                All reminders default to off. Enable reminders in Settings and choose times for individual habits when you want nudges.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActiveSection('settings');
                }}
                className="mt-4 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                Configure reminders
              </button>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
              <Bell className="h-6 w-6 text-[var(--text-muted)]" />
              <p className="mt-3 text-xs font-semibold text-[var(--text-primary)]">
                {filter === 'unread' ? 'All caught up' : 'No notifications yet'}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {filter === 'unread'
                  ? 'You have no unread reminders.'
                  : 'Due habit reminders will appear here when triggered.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleItems.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-md border transition-colors ${
                    item.read
                      ? 'border-[var(--border-muted)] bg-[var(--bg-canvas)]/60'
                      : 'border-[var(--border-default)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 p-3">
                    <span
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.habitColor }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => handleOpenHabit(item.id, item.habitId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {!item.read && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--green-bright)]"
                            aria-label="Unread"
                          />
                        )}
                        <p
                          className={`truncate text-xs font-semibold ${
                            item.read
                              ? 'text-[var(--text-secondary)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {item.message}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {item.scheduledTime}
                        </span>
                        <span>·</span>
                        <span>{item.date}</span>
                        <span>·</span>
                        <span>{formatTimeAgo(item.createdAt)}</span>
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleNotificationRead(item.id)}
                        title={item.read ? 'Mark as unread' : 'Mark as read'}
                        aria-label={item.read ? 'Mark as unread' : 'Mark as read'}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      >
                        <Check
                          className={`h-3.5 w-3.5 ${
                            item.read ? 'text-[var(--green-bright)]' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeNotification(item.id)}
                        title="Remove notification"
                        aria-label="Remove notification"
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Honest browser limitation footer */}
        <div className="border-t border-[var(--border-muted)] bg-[var(--bg-canvas)]/70 px-4 py-3">
          <div className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <p className="leading-relaxed">
              Reminders evaluate locally using your system clock while a BITYN tab is open. Delivery when all tabs are closed requires a dedicated Web Push server.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
