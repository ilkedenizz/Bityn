import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  GitCommitHorizontal,
  Layers,
  Plus,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateHabitStats,
  calculateWindowCompletionRate,
  countActiveCompletions,
  getDayCompletionSummary,
} from '../utils/analytics';
import {
  addDays,
  describeSchedule,
  formatReadableDate,
  formatTimeAgo,
  getGreeting,
  getWeekday,
  isHabitScheduledOnDate,
} from '../utils/dates';
import { WEEKDAY_LABELS } from '../domain/constants';
import { calculateOverallStreak } from '../utils/streaks';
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
    () =>
      getDayCompletionSummary(state.habits, state.completions, todayKey, {
        weekStartsOn: state.preferences.weekStartsOn,
        todayKey,
      }),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const overallStreak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey, state.habits),
    [state.completions, todayKey, state.habits],
  );

  const weeklyRate = useMemo(
    () =>
      calculateWindowCompletionRate(
        state.habits,
        state.completions,
        7,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  // Real 7-day daily rhythm strip (today - 6 through today)
  const sevenDayRhythm = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(todayKey, i - 6);
      const summary = getDayCompletionSummary(state.habits, state.completions, date, {
        weekStartsOn: state.preferences.weekStartsOn,
        todayKey,
      });
      const wd = getWeekday(date);
      return {
        date,
        shortDay: WEEKDAY_LABELS[wd].short,
        completed: summary.totalCompletions,
        scheduled: summary.scheduledHabits.length,
        rate: summary.rate,
        isToday: date === todayKey,
      };
    });
  }, [state.habits, state.completions, todayKey, state.preferences.weekStartsOn]);

  // Scheduled habits for Today's Focus (weekly habits that already hit their weekly goal are excluded)
  const scheduledTodayHabits = todaySummary.scheduledHabits;
  const goalMetWeeklyHabits = todaySummary.goalMetWeeklyHabits;

  const pendingTodayCount = useMemo(
    () =>
      scheduledTodayHabits.filter((h) => !isHabitCompletedOnDate(h.id, todayKey)).length,
    [scheduledTodayHabits, todayKey, isHabitCompletedOnDate],
  );

  const completedTodayCount = useMemo(
    () => activeHabits.filter((h) => isHabitCompletedOnDate(h.id, todayKey)).length,
    [activeHabits, todayKey, isHabitCompletedOnDate],
  );

  const visibleHabits = useMemo(() => {
    if (trackerFilter === 'pending') {
      return scheduledTodayHabits.filter((h) => !isHabitCompletedOnDate(h.id, todayKey));
    }
    if (trackerFilter === 'completed') {
      return activeHabits.filter((h) => isHabitCompletedOnDate(h.id, todayKey));
    }
    return activeHabits;
  }, [activeHabits, scheduledTodayHabits, trackerFilter, todayKey, isHabitCompletedOnDate]);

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

  const activeTotalCompletions = useMemo(
    () => countActiveCompletions(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const recentActivity = useMemo(() => {
    const habitMap = new Map(activeHabits.map((h) => [h.id, h]));
    return [...state.completions]
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .map((c) => ({
        record: c,
        habit: habitMap.get(c.habitId),
      }))
      .filter((item): item is { record: typeof item.record; habit: Habit } =>
        Boolean(item.habit),
      )
      .slice(0, 6);
  }, [state.completions, activeHabits]);

  const greeting = getGreeting();
  const formattedToday = formatReadableDate(todayKey, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const dailyPct = todaySummary.rate;
  const scheduledCount = todaySummary.scheduledHabits.length;

  // Radial progress ring geometry (size 76px, radius 30px)
  const ringRadius = 30;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (Math.min(Math.max(dailyPct, 0), 100) / 100) * ringCircumference;

  return (
    <div className="space-y-8">
      {/* Editorial Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {formattedToday}
            </span>
            {overallStreak.current > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--green-bright)]">
                <Flame className="h-3 w-3" />
                {overallStreak.current}d streak
              </span>
            )}
          </div>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {greeting}, {state.profile.displayName || state.profile.username}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeHabits.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('habits')}
              className="bityn-btn-secondary rounded-xl px-3.5 py-2 text-xs font-medium"
            >
              Manage habits
            </button>
          )}
          <button
            type="button"
            onClick={openQuickAddModal}
            className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New habit
          </button>
        </div>
      </header>

      {/* First-Time Onboarding Empty State */}
      {activeHabits.length === 0 ? (
        <section className="bityn-surface-card rounded-2xl p-8 sm:p-10">
          <div className="mx-auto max-w-2xl text-center">
            <div
              className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5"
              aria-hidden="true"
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <span
                  key={i}
                  className="h-3 w-3 rounded-[3px] bg-[var(--bg-elevated)]"
                  style={{ boxShadow: 'inset 0 0 0 1px var(--cell-outline)' }}
                />
              ))}
            </div>

            <h2 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Build visible consistency, one ritual at a time
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
              Your workspace is calm and ready. Create your first habit to generate its own
              independent contribution graph—zero fabricated history, only verified daily progress.
            </p>

            <div className="mt-6">
              <button
                type="button"
                onClick={openQuickAddModal}
                className="bityn-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                Create your first habit
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-3.5 text-left sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  1. Define schedule
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Pick daily, specific weekdays, or weekly targets with a dedicated color and icon.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  2. Check in daily
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Log completions with instant undo and built-in duplicate &amp; future-date protection.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Flame className="h-3.5 w-3.5 text-[var(--sky-accent)]" />
                  3. Watch momentum grow
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Explore each habit&apos;s independent 365-day heatmap, streak, and consistency curve.
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Sculpted Asymmetric Studio Hero (Today's Ritual Ring | 7-Day Rhythm + Momentum Tiles) */}
          <section
            aria-label="Today's progress and weekly momentum"
            className="grid grid-cols-1 gap-5 lg:grid-cols-12"
          >
            {/* Left 6 cols: Radial Progress Ring + Things-3 Interactive Ritual Checklist */}
            <div className="bityn-surface-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-6">
              <div className="flex items-center gap-4">
                {/* Bespoke Radial Progress Ring */}
                <div
                  className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center"
                  role="progressbar"
                  aria-valuenow={dailyPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Daily habit completion progress"
                >
                  <svg className="h-full w-full -rotate-90" viewBox="0 0 76 76">
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--bg-elevated)"
                      strokeWidth="6.5"
                    />
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--green-bright)"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="transition-[stroke-dashoffset] duration-300 ease-out"
                    />
                  </svg>
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {dailyPct}%
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                      Today&apos;s focus
                    </h2>
                    <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                      {todaySummary.completedScheduledCount}/{scheduledCount}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {scheduledCount === 0
                      ? goalMetWeeklyHabits.length > 0
                        ? `Weekly ${goalMetWeeklyHabits.length === 1 ? 'goal' : 'goals'} already met — rest day earned.`
                        : 'No rituals scheduled for today — enjoy a rest day or check in anytime.'
                      : pendingTodayCount === 0
                        ? `All ${scheduledCount} scheduled habits complete. Momentum secured.`
                        : `${pendingTodayCount} ${pendingTodayCount === 1 ? 'habit' : 'habits'} left to close out today.`}
                  </p>
                  {goalMetWeeklyHabits.length > 0 && scheduledCount > 0 && (
                    <p className="mt-1 text-[11px] font-medium text-[var(--green-bright)]">
                      {goalMetWeeklyHabits.length} weekly{' '}
                      {goalMetWeeklyHabits.length === 1 ? 'goal' : 'goals'} already met this week
                    </p>
                  )}
                </div>
              </div>

              {/* Things 3-Inspired Interactive Today's Ritual List */}
              {scheduledTodayHabits.length > 0 && (
                <div className="mt-4 divide-y divide-[var(--border-muted)] border-t border-[var(--border-muted)] pt-1.5">
                  {scheduledTodayHabits.map((habit) => {
                    const done = isHabitCompletedOnDate(habit.id, todayKey);
                    return (
                      <div
                        key={habit.id}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => toggleCompletion(habit.id, todayKey)}
                          aria-pressed={done}
                          className="group flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.75px] transition-all"
                            style={
                              done
                                ? {
                                    backgroundColor: 'var(--green-primary)',
                                    borderColor: 'var(--green-primary)',
                                    color: '#FFFFFF',
                                  }
                                : {
                                    borderColor: habit.color,
                                    backgroundColor: `${habit.color}12`,
                                  }
                            }
                          >
                            {done && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span
                            className={`truncate text-[13px] font-medium ${
                              done
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)] group-hover:text-[var(--accent-text)]'
                            }`}
                          >
                            {habit.name}
                          </span>
                        </button>

                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {done ? (
                            <span className="font-medium text-[var(--green-bright)]">Done</span>
                          ) : (
                            describeSchedule(habit)
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right 6 cols: 7-Day Visual Rhythm Card + 3 Airy Metric Tiles */}
            <div className="flex flex-col gap-4 lg:col-span-6">
              {/* 7-Day Rhythm Capsule Chart */}
              <div className="bityn-surface-card flex flex-1 flex-col justify-between rounded-2xl p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
                      7-day rhythm
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {weeklyRate.expected > 0
                        ? `${weeklyRate.completed} of ${weeklyRate.expected} scheduled check-ins`
                        : 'Daily consistency across the last 7 days'}
                    </p>
                  </div>
                  <span className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {weeklyRate.rate}%
                  </span>
                </div>

                {/* 7 Vertical Tactile Pill Bars */}
                <div
                  className="mt-5 grid grid-cols-7 gap-2.5 sm:gap-3"
                  aria-label="Last 7 days completion rhythm"
                >
                  {sevenDayRhythm.map((day) => {
                    const fillPct =
                      day.scheduled > 0
                        ? Math.min(100, day.rate)
                        : day.completed > 0
                          ? 100
                          : 0;
                    return (
                      <div
                        key={day.date}
                        title={`${formatReadableDate(day.date)}: ${day.completed} completed (${day.rate}%)`}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <div
                          className={`relative flex h-16 w-full max-w-[34px] items-end overflow-hidden rounded-full bg-[var(--bg-surface-subtle)] p-[2px] ${
                            day.isToday
                              ? 'ring-1 ring-[var(--accent-border)]'
                              : 'border border-[var(--border-muted)]'
                          }`}
                        >
                          <div
                            className="w-full rounded-full transition-all duration-300"
                            style={{
                              height: `${fillPct > 0 ? Math.max(fillPct, 18) : 0}%`,
                              backgroundColor:
                                fillPct === 100
                                  ? 'var(--green-bright)'
                                  : fillPct > 0
                                    ? 'var(--accent-primary)'
                                    : 'transparent',
                              opacity: fillPct > 0 ? (day.isToday ? 1 : 0.88) : 0,
                            }}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-medium ${
                            day.isToday
                              ? 'font-semibold text-[var(--accent-text)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {day.shortDay}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3 Sculpted Metric Capsules */}
              <div className="grid grid-cols-3 gap-3.5">
                <div className="bityn-surface-card rounded-2xl p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Streak
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--green-soft)] text-[var(--green-bright)]">
                      <Flame className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div
                    className={`mt-2 font-mono text-xl font-bold tabular-nums ${
                      overallStreak.current > 0
                        ? 'text-[var(--green-bright)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {overallStreak.current}d
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                    {overallStreak.activeToday
                      ? 'Active today'
                      : overallStreak.current > 0
                        ? 'Log 1 today'
                        : 'Start today'}
                  </p>
                </div>

                <div className="bityn-surface-card rounded-2xl p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Best run
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                      <Trophy className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {overallStreak.longest}d
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                    All-time record
                  </p>
                </div>

                <div className="bityn-surface-card rounded-2xl p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Total logs
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--sky-soft)] text-[var(--sky-accent)]">
                      <GitCommitHorizontal className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {activeTotalCompletions.toLocaleString()}
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                    {activeHabits.length} active {activeHabits.length === 1 ? 'habit' : 'habits'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Main Stage: Independent Habit Contribution Trackers */}
          <section aria-label="Habit contribution trackers" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
                  Your habits
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Each habit maintains its own independent 365-day contribution history.
                </p>
              </div>

              <div
                className="bityn-segmented flex flex-wrap items-center gap-0.5 rounded-xl p-0.5"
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
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      trackerFilter === tab.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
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
                    ? 'All caught up for today'
                    : 'No check-ins logged today yet'
                }
                description={
                  trackerFilter === 'pending'
                    ? 'Every habit scheduled for today is complete. Switch to All to review your full tracker grid.'
                    : 'Check in any habit from Today’s focus or switch back to All.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => setTrackerFilter('all')}
                    className="bityn-btn-secondary rounded-xl px-3.5 py-1.5 text-xs font-medium"
                  >
                    Show all habits
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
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

          {/* Calm Recent Activity Ribbon */}
          <section className="border-t border-[var(--border-muted)] pt-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                Recent activity
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection('activity')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-text)]"
              >
                Full timeline
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
                <GitCommitHorizontal className="h-4 w-4 shrink-0" />
                <span>No activity logged yet. Check in any habit above to begin.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {recentActivity.map(({ record, habit }) => (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => openHabitDetail(habit.id)}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-transparent px-3 py-2.5 text-left hover:border-[var(--border-muted)] hover:bg-[var(--bg-surface)]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: habit.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {habit.name}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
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
          </section>
        </>
      )}
    </div>
  );
}
