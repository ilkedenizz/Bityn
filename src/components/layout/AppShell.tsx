import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  Flame,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { NavSection } from '../../domain/types';
import { useApp } from '../../context/AppContext';
import { calculateOverallStreak } from '../../utils/streaks';
import { countActiveCompletions } from '../../utils/analytics';
import { DEFAULT_AVATAR_COLOR } from '../../domain/constants';
import { BrandMark } from './BrandMark';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import { isNativePlatform } from '../../platform/runtime';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Daily',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'habits', label: 'Habits', icon: CheckSquare },
      { id: 'calendar', label: 'Calendar', icon: CalendarDays },
      { id: 'activity', label: 'Activity', icon: Activity },
    ],
  },
  {
    label: 'Insights',
    items: [
      { id: 'statistics', label: 'Statistics', icon: BarChart3 },
      { id: 'achievements', label: 'Achievements', icon: Award },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { id: 'profile', label: 'Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_BOTTOM_NAV: NavSection[] = [
  'dashboard',
  'habits',
  'calendar',
  'statistics',
  'profile',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    todayKey,
    openLanding,
    activeSection,
    setActiveSection,
    updatePreferences,
    achievements,
    unreadNotificationCount,
    openQuickAddModal,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const mobileDrawerRef = useModalAccessibility(mobileMenuOpen, () =>
    setMobileMenuOpen(false),
  );

  const streak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey, state.habits),
    [state.completions, todayKey, state.habits],
  );

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements],
  );

  const activeHabitsCount = useMemo(
    () => state.habits.filter((h) => !h.archived).length,
    [state.habits],
  );

  const activeCompletionsCount = useMemo(
    () => countActiveCompletions(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const handleNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const getBadge = (id: NavSection) => {
    if (id === 'habits' && activeHabitsCount > 0) return String(activeHabitsCount);
    if (id === 'achievements') return `${unlockedCount}/${achievements.length}`;
    return null;
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Persistent Sidebar — Refined Studio Rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[244px] flex-col border-r border-[var(--border-muted)] bg-[var(--bg-sidebar)] lg:flex">
        {/* Brand Header & Quiet Quick Actions */}
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={openLanding}
            title="Back to BITYN home"
            aria-label="Back to BITYN home"
            className="flex min-w-0 items-center gap-2.5 rounded-lg text-left hover:opacity-85"
          >
            <BrandMark size={26} />
            <div className="min-w-0">
              <span className="font-display block text-[14px] font-bold tracking-tight text-[var(--text-primary)]">
                BITYN
              </span>
              <span className="block text-[10px] font-medium text-[var(--text-muted)]">
                Habit Studio
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openQuickAddModal}
              aria-label="Create new habit"
              title="New habit"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifications (${unreadNotificationCount} unread)`
                  : 'Notifications'
              }
              title="Notification Center"
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationCount > 0 && (
                <span className="absolute top-1 right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 font-mono text-[9px] font-semibold text-white">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav
          className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-y-contain px-3 py-3"
          aria-label="Main navigation"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const badge = getBadge(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 leading-none">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? 'text-[var(--accent-text)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {badge && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                            active
                              ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Refined Footer Profile Card & Theme Switch */}
        <div className="border-t border-[var(--border-muted)] p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)]/80 px-2.5 py-2 border border-[var(--border-muted)]">
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left hover:opacity-90"
            >
              <ProfileAvatar
                displayName={state.profile.displayName}
                username={state.profile.username}
                avatarColor={state.profile.avatarColor ?? DEFAULT_AVATAR_COLOR}
                avatarDataUrl={state.profile.avatarDataUrl}
                size="xs"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {state.profile.displayName || state.profile.username}
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                    <Flame
                      className={`h-2.5 w-2.5 ${
                        streak.current > 0
                          ? 'text-[var(--green-bright)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    />
                    {streak.current}d
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {activeCompletionsCount} logs
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                updatePreferences({
                  theme: state.preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={`Switch to ${state.preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${state.preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {state.preferences.theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="bityn-safe-top sticky top-0 z-30 border-b border-[var(--border-muted)] bg-[var(--bg-sidebar)]/92 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center justify-between px-3 sm:px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {mobileMenuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
          </button>
          <button
            type="button"
            onClick={() => (isNativePlatform() ? handleNav('dashboard') : openLanding())}
            title={isNativePlatform() ? 'Go to Dashboard' : 'Back to BITYN home'}
            aria-label={isNativePlatform() ? 'Go to Dashboard' : 'Back to BITYN home'}
            className="flex items-center gap-2 rounded-lg py-1 hover:opacity-85"
          >
            <BrandMark size={24} />
            <span className="font-display text-sm font-bold tracking-tight">BITYN</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              updatePreferences({
                theme: state.preferences.theme === 'dark' ? 'light' : 'dark',
              })
            }
            aria-label={`Switch to ${state.preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {state.preferences.theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={
              unreadNotificationCount > 0
                ? `Notifications (${unreadNotificationCount} unread)`
                : 'Notifications'
            }
            className="relative flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 font-mono text-[9px] font-semibold text-white">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={openQuickAddModal}
            aria-label="New habit"
            className="bityn-btn-primary inline-flex h-9 items-center gap-1 rounded-xl px-3 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            ref={mobileDrawerRef}
            tabIndex={-1}
            className="bityn-modal-panel bityn-safe-top bityn-safe-bottom animate-fade-slide flex h-full w-68 max-w-[82vw] flex-col border-y-0 border-l-0 bg-[var(--bg-sidebar)] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-muted)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <BrandMark size={24} />
                <span className="font-display text-sm font-bold tracking-tight">BITYN</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-y-contain">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 ${
                              active
                                ? 'text-[var(--accent-text)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="bityn-safe-main-pb min-w-0 lg:pl-[244px]">
        <div
          key={activeSection}
          className="bityn-page-enter mx-auto w-full max-w-[1180px] px-3.5 py-5 sm:px-8 sm:py-8 lg:px-10"
        >
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="bityn-safe-bottom fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-muted)] bg-[var(--bg-sidebar)]/94 px-1.5 pt-1.5 backdrop-blur-md lg:hidden"
      >
        {MOBILE_BOTTOM_NAV.map((id) => {
          const item = ALL_NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-medium ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <NotificationCenter open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
