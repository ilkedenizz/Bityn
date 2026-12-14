import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Flame,
  GitCommitHorizontal,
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

  const [trackerFilter, setTrackerFilter] = useState<'all' | 'today'>('all');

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

  const visibleHabits = useMemo(() => {
    if (trackerFilter === 'today') {
      return activeHabits.filter(
        (h) => isHabitScheduledOnDate(h, todayKey) || isHabitCompletedOnDate(h.id, todayKey),
      );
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('habits')}
            className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            Manage habits
          </button>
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Current streak"
          value={`${overallStreak.current}d`}
          sublabel={
            overallStreak.activeToday
              ? 'Logged today — streak active'
              : overallStreak.current > 0
                ? 'Log 1 habit today to extend'
                : 'Complete a habit to start'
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
          sublabel={`Across ${activeHabits.length} active ${
            activeHabits.length === 1 ? 'habit' : 'habits'
          }`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="7-day consistency"
          value={`${weeklyRate.rate}%`}
          sublabel={
            weeklyRate.expected > 0
              ? `${weeklyRate.completed} / ${weeklyRate.expected} scheduled`
              : 'No scheduled habits yet'
          }
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </div>

      {/* Daily Progress Summary Bar */}
      <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Today&apos;s progress
            </span>
            <span className="ml-2 text-xs text-[var(--text-secondary)]">
              {todaySummary.scheduledHabits.length === 0
                ? 'No habits scheduled for today'
                : `${todaySummary.completedScheduledCount} of ${todaySummary.scheduledHabits.length} scheduled completed`}
            </span>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--green-bright)]">
            {dailyPct}%
          </span>
        </div>
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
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
              Each habit maintains its own independent contribution graph. Click any card for full 365-day history &amp; stats.
            </p>
          </div>

          {activeHabits.length > 0 && (
            <div
              className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
              role="group"
              aria-label="Filter dashboard habit cards"
            >
              <button
                type="button"
                onClick={() => setTrackerFilter('all')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  trackerFilter === 'all'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All ({activeHabits.length})
              </button>
              <button
                type="button"
                onClick={() => setTrackerFilter('today')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  trackerFilter === 'today'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Due today ({todaySummary.scheduledHabits.length})
              </button>
            </div>
          )}
        </div>

        {activeHabits.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 className="h-5 w-5" />}
            title="Start tracking your first habit"
            description="Create a habit with its own color, icon, and schedule. Each habit gets a dedicated GitHub-style contribution tracker."
            action={
              <button
                type="button"
                onClick={openQuickAddModal}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--green-active)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create habit
              </button>
            }
          />
        ) : visibleHabits.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 className="h-5 w-5" />}
            title="No habits scheduled for today"
            description="Switch to All to inspect your other habit trackers, or create a new habit."
            action={
              <button
                type="button"
                onClick={() => setTrackerFilter('all')}
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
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
            Combined activity view
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="p-3">
          {recentActivity.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center px-3">
              <GitCommitHorizontal className="h-5 w-5 text-[var(--text-muted)]" />
              <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
                No activity logged yet
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Complete any habit card above to record your first commit.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {recentActivity.map(({ record, habit }) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => openHabitDetail(habit.id)}
                  className="flex items-center justify-between gap-2 rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:border-[var(--border-muted)] hover:bg-[var(--bg-hover)]"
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
    </div>
  );
}
