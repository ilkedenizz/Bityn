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
  Plus,
  Settings,
  User,
  X,
} from 'lucide-react';
import type { NavSection } from '../../domain/types';
import { useApp } from '../../context/AppContext';
import { calculateOverallStreak } from '../../utils/streaks';
import { DEFAULT_AVATAR_COLOR } from '../../domain/constants';
import { BrandMark } from './BrandMark';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'habits', label: 'Habits', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_NAV: NavSection[] = [
  'dashboard',
  'habits',
  'calendar',
  'activity',
  'profile',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    todayKey,
    openLanding,
    activeSection,
    setActiveSection,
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
    () => calculateOverallStreak(state.completions, todayKey),
    [state.completions, todayKey],
  );

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements],
  );

  const activeHabitsCount = useMemo(
    () => state.habits.filter((h) => !h.archived).length,
    [state.habits],
  );

  const handleNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Persistent Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] lg:flex">
        {/* Brand header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-muted)] px-4 py-4">
          <button
            type="button"
            onClick={openLanding}
            title="View BITYN product home"
            aria-label="Back to BITYN home"
            className="flex min-w-0 items-center gap-2.5 rounded-md text-left transition-opacity hover:opacity-85"
          >
            <BrandMark size={30} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-bold tracking-wider text-[var(--text-primary)]">
                  BITYN
                </span>
                <span className="rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-1 py-0.5 font-mono text-[9px] text-[var(--text-secondary)]">
                  v1.0
                </span>
              </div>
              <p className="truncate text-[10px] text-[var(--text-secondary)]">
                Build. Improve. Track. Your Next.
              </p>
            </div>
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
            className="relative shrink-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--green-bright)] px-1 font-mono text-[9px] font-bold text-[var(--badge-text)]">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick add button */}
        <div className="px-3 pt-3.5 pb-2">
          <button
            type="button"
            onClick={openQuickAddModal}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New habit
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const badge =
              item.id === 'habits'
                ? activeHabitsCount
                : item.id === 'achievements'
                  ? `${unlockedCount}/${achievements.length}`
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r bg-[var(--green-bright)]"
                    aria-hidden="true"
                  />
                )}
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${
                      active ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  {item.label}
                </span>
                {badge !== null && (
                  <span className="rounded-full bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer telemetry / profile card */}
        <div className="border-t border-[var(--border-muted)] p-3">
          <div className="flex items-center justify-between rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2">
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <ProfileAvatar
                displayName={state.profile.displayName}
                username={state.profile.username}
                avatarColor={state.profile.avatarColor ?? DEFAULT_AVATAR_COLOR}
                avatarDataUrl={state.profile.avatarDataUrl}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                  @{state.profile.username}
                </p>
                <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                  {state.completions.length} {state.completions.length === 1 ? 'log' : 'logs'}
                </p>
              </div>
            </button>
            <div
              className="flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[var(--green-bright)]"
              title={`Current streak: ${streak.current} ${streak.current === 1 ? 'day' : 'days'}`}
            >
              <Flame className="h-3.5 w-3.5" />
              {streak.current}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open navigation menu'}
            className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-primary)]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={openLanding}
            title="View BITYN product home"
            aria-label="Back to BITYN home"
            className="flex items-center gap-2 rounded-md transition-opacity hover:opacity-85"
          >
            <BrandMark size={24} />
            <span className="font-mono text-sm font-bold tracking-wider">BITYN</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={
              unreadNotificationCount > 0
                ? `Notifications (${unreadNotificationCount} unread)`
                : 'Notifications'
            }
            className="relative rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--green-bright)] px-1 font-mono text-[9px] font-bold text-[var(--badge-text)]">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
          <div className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs tabular-nums">
            <Flame className="h-3.5 w-3.5 text-[var(--green-bright)]" />
            <span>{streak.current}d</span>
          </div>
          <button
            type="button"
            onClick={openQuickAddModal}
            aria-label="New habit"
            className="inline-flex items-center gap-1 rounded-md bg-[var(--green-primary)] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--green-active)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            ref={mobileDrawerRef}
            tabIndex={-1}
            className="bityn-modal-panel animate-fade-slide h-full w-64 max-w-[82vw] border-y-0 border-l-0 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandMark size={24} />
                <span className="font-mono text-sm font-bold tracking-wider">BITYN</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close drawer"
                className="rounded p-1 text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="min-w-0 pb-20 lg:pl-60 lg:pb-10">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-2 py-1.5 backdrop-blur lg:hidden"
      >
        {MOBILE_BOTTOM_NAV.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md px-1 py-1 text-[10px] font-medium ${
                active ? 'text-[var(--green-bright)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <NotificationCenter open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
