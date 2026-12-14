import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Flame,
  GitCommitHorizontal,
  Layers,
  Plus,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateHabitStats,
  calculateWindowCompletionRate,
  getDayCompletionSummary,
} from '../utils/analytics';
import {
  formatReadableDate,
  formatTimeAgo,
  getGreeting,
  isHabitScheduledOnDate,
} from '../utils/dates';
import { calculateOverallStreak } from '../utils/streaks';
import { StatCard } from '../components/ui/StatCard';
import { EmptyState } from '../components/ui/EmptyState';
import { HabitTrackerCard } from '../components/habits/HabitTrackerCard';
import type { Habit } from '../domain/types';

type DashboardFilter = 'all' | 'pending' | 'completed';

export function DashboardPage() {
  const {
    state,
    todayKey,
    setActiveSection,
    toggleCompletion,
    isHabitCompletedOnDate,
    openQuickAddModal,
    openHabitDetail,
  } = useApp();

  const [trackerFilter, setTrackerFilter] = useState<DashboardFilter>('all');

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const todaySummary = useMemo(
    () => getDayCompletionSummary(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const overallStreak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey),
    [state.completions, todayKey],
  );

  const weeklyRate = useMemo(
    () => calculateWindowCompletionRate(state.habits, state.completions, 7, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const pendingTodayCount = useMemo(
    () =>
      activeHabits.filter(
        (h) => isHabitScheduledOnDate(h, todayKey) && !isHabitCompletedOnDate(h.id, todayKey),
      ).length,
    [activeHabits, todayKey, isHabitCompletedOnDate],
  );

  const completedTodayCount = useMemo(
    () => activeHabits.filter((h) => isHabitCompletedOnDate(h.id, todayKey)).length,
    [activeHabits, todayKey, isHabitCompletedOnDate],
  );

  const visibleHabits = useMemo(() => {
    if (trackerFilter === 'pending') {
      return activeHabits.filter(
        (h) => isHabitScheduledOnDate(h, todayKey) && !isHabitCompletedOnDate(h.id, todayKey),
      );
    }
    if (trackerFilter === 'completed') {
      return activeHabits.filter((h) => isHabitCompletedOnDate(h.id, todayKey));
    }
    return activeHabits;
  }, [activeHabits, trackerFilter, todayKey, isHabitCompletedOnDate]);

  const habitStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateHabitStats>>();
    for (const h of activeHabits) {
      map.set(
        h.id,
        calculateHabitStats(h, state.completions, todayKey, state.preferences.weekStartsOn),
      );
    }
    return map;
  }, [activeHabits, state.completions, todayKey, state.preferences.weekStartsOn]);

  const recentActivity = useMemo(() => {
    const habitMap = new Map(state.habits.map((h) => [h.id, h]));
    return [...state.completions]
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .slice(0, 6)
      .map((c) => ({
        record: c,
        habit: habitMap.get(c.habitId),
      }))
      .filter((item): item is { record: typeof item.record; habit: Habit } =>
        Boolean(item.habit),
      );
  }, [state.completions, state.habits]);

  const greeting = getGreeting();
  const formattedToday = formatReadableDate(todayKey, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const dailyPct = todaySummary.rate;
  const scheduledCount = todaySummary.scheduledHabits.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div className="min-w-0">
          <p className="font-mono text-xs text-[var(--text-secondary)]">
            {formattedToday}
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {greeting},{' '}
            <span className="text-[var(--green-bright)]">
              {state.profile.displayName || state.profile.username}
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeHabits.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('habits')}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              Manage habits
            </button>
          )}
          <button
            type="button"
            onClick={openQuickAddModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New habit
          </button>
        </div>
      </div>

      {/* Dedicated First-Time Onboarding Empty State (zero fabricated data) */}
      {activeHabits.length === 0 ? (
        <section className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="mx-auto max-w-2xl text-center">
            {/* Clean empty-graph motif */}
            <div
              className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2"
              aria-hidden="true"
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <span
                  key={i}
                  className="h-2.5 w-2.5 rounded-[2px] bg-[var(--bg-elevated)]"
                  style={{ boxShadow: 'inset 0 0 0 1px var(--cell-outline)' }}
                />
              ))}
            </div>

            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
              Build visible consistency, one commit at a time
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
              Your workspace is clean and ready. Create your first habit to generate its own
              independent contribution graph—no fabricated history, only verified completions.
            </p>

            <div className="mt-6">
              <button
                type="button"
                onClick={openQuickAddModal}
                className="inline-flex items-center gap-2 rounded-md bg-[var(--green-primary)] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--green-active)]"
              >
                <Plus className="h-4 w-4" />
                Create your first habit
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
              <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  1. Define schedule
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Pick daily, specific weekdays, or weekly targets with a dedicated color and icon.
                </p>
              </div>
              <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  2. Log real commits
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Mark habits complete with instant undo and automatic duplicate &amp; future-date protection.
                </p>
              </div>
              <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Flame className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  3. Track each graph
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Inspect each habit&apos;s independent 365-day heatmap, streak, and consistency trend.
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Current streak"
              value={`${overallStreak.current}d`}
              sublabel={
                overallStreak.activeToday
                  ? 'Active today'
                  : overallStreak.current > 0
                    ? 'Complete 1 habit today'
                    : 'Log today to begin'
              }
              icon={<Flame className="h-4 w-4 text-[var(--green-bright)]" />}
              accent={overallStreak.current > 0}
            />
            <StatCard
              label="Longest streak"
              value={`${overallStreak.longest}d`}
              sublabel="All-time consecutive days"
              icon={<Trophy className="h-4 w-4" />}
            />
            <StatCard
              label="Total completions"
              value={state.completions.length.toLocaleString()}
              sublabel={`${activeHabits.length} active ${
                activeHabits.length === 1 ? 'habit' : 'habits'
              }`}
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <StatCard
              label="7-day consistency"
              value={`${weeklyRate.rate}%`}
              sublabel={
                weeklyRate.expected > 0
                  ? `${weeklyRate.completed}/${weeklyRate.expected} scheduled`
                  : 'No scheduled entries'
              }
              icon={<TrendingUp className="h-4 w-4" />}
            />
          </div>

          {/* Daily Progress Banner */}
          <div className="bityn-surface-card rounded-md px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Today&apos;s progress
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {scheduledCount === 0
                    ? 'No habits scheduled today'
                    : pendingTodayCount === 0
                      ? `All ${scheduledCount} scheduled habits complete`
                      : `${todaySummary.completedScheduledCount} of ${scheduledCount} done · ${pendingTodayCount} remaining`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {dailyPct === 100 && scheduledCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-primary)]/18 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--green-bright)]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    All done
                  </span>
                )}
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    dailyPct === 100 && scheduledCount > 0
                      ? 'text-[var(--green-bright)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {dailyPct}%
                </span>
              </div>
            </div>
            <div
              className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
              role="progressbar"
              aria-valuenow={dailyPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Daily habit completion progress"
            >
              <div
                className="h-full rounded-full bg-[var(--green-bright)] transition-all duration-300"
                style={{ width: `${dailyPct}%` }}
              />
            </div>
          </div>

          {/* Per-Habit Independent Contribution Trackers */}
          <section aria-label="Habit contribution trackers" className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Habit trackers
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Independent contribution tracker per habit. Select any card for 365-day history &amp; stats.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
                role="group"
                aria-label="Filter dashboard habit trackers"
              >
                {(
                  [
                    { id: 'all', label: `All (${activeHabits.length})` },
                    { id: 'pending', label: `Due (${pendingTodayCount})` },
                    { id: 'completed', label: `Done (${completedTodayCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrackerFilter(tab.id)}
                    aria-pressed={trackerFilter === tab.id}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      trackerFilter === tab.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleHabits.length === 0 ? (
              <EmptyState
                icon={<CalendarCheck2 className="h-5 w-5" />}
                title={
                  trackerFilter === 'pending'
                    ? 'Nothing left due today'
                    : 'No habits completed today yet'
                }
                description={
                  trackerFilter === 'pending'
                    ? 'Every habit scheduled for today is complete. Switch to All to review your full tracker grid.'
                    : 'Complete a habit from your tracker list to see it here.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => setTrackerFilter('all')}
                    className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Show all trackers
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {visibleHabits.map((habit) => (
                  <HabitTrackerCard
                    key={habit.id}
                    habit={habit}
                    stats={habitStatsMap.get(habit.id)!}
                    completions={state.completions}
                    theme={state.preferences.theme}
                    weekStartsOn={state.preferences.weekStartsOn}
                    todayKey={todayKey}
                    completedToday={isHabitCompletedOnDate(habit.id, todayKey)}
                    scheduledToday={isHabitScheduledOnDate(habit, todayKey)}
                    onToggleToday={() => toggleCompletion(habit.id, todayKey)}
                    onOpenDetail={() => openHabitDetail(habit.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Recent Activity Log */}
          <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Recent activity
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection('activity')}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--green-bright)]"
              >
                Combined activity
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="p-3">
              {recentActivity.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-3 py-6 text-center">
                  <GitCommitHorizontal className="h-5 w-5 text-[var(--text-muted)]" />
                  <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
                    No activity logged yet
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Complete any habit card above to record your first verified commit.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                  {recentActivity.map(({ record, habit }) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => openHabitDetail(habit.id)}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:border-[var(--border-muted)] hover:bg-[var(--bg-hover)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {habit.name}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {record.date}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                        {formatTimeAgo(record.completedAt)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
