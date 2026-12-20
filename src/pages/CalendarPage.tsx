import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Filter,
  Lock,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { GRAPH_PALETTES, WEEKDAY_LABELS } from '../domain/constants';
import { useApp } from '../context/AppContext';
import {
  buildMonthlyCalendar,
  classifyDayHabits,
  getNextMonth,
  getPreviousMonth,
} from '../utils/calendar';
import { generateHabitColorScale } from '../utils/colors';
import {
  describeSchedule,
  formatReadableDate,
  formatShortDate,
  isFutureDate,
  parseDateKey,
} from '../utils/dates';
import { EmptyState } from '../components/ui/EmptyState';
import type { Habit } from '../domain/types';

export function CalendarPage() {
  const {
    state,
    todayKey,
    toggleCompletion,
    setActiveSection,
    openQuickAddModal,
    openHabitDetail,
  } = useApp();

  const initialToday = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState<number>(initialToday.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialToday.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [filterHabitId, setFilterHabitId] = useState<string>('');

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const habitMap = useMemo(
    () => new Map<string, Habit>(state.habits.map((h) => [h.id, h])),
    [state.habits],
  );

  const selectedFilterHabit = useMemo(
    () => (filterHabitId ? activeHabits.find((h) => h.id === filterHabitId) ?? null : null),
    [activeHabits, filterHabitId],
  );

  const calendarData = useMemo(
    () =>
      buildMonthlyCalendar(state.habits, state.completions, {
        year: viewYear,
        monthIndex: viewMonth,
        weekStartsOn: state.preferences.weekStartsOn,
        todayKey,
        filterHabitId: filterHabitId || null,
      }),
    [
      state.habits,
      state.completions,
      viewYear,
      viewMonth,
      state.preferences.weekStartsOn,
      todayKey,
      filterHabitId,
    ],
  );

  const dayClassification = useMemo(
    () =>
      classifyDayHabits(
        state.habits,
        state.completions,
        selectedDate,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [
      state.habits,
      state.completions,
      selectedDate,
      todayKey,
      state.preferences.weekStartsOn,
    ],
  );

  const weekdayHeaders = useMemo(
    () =>
      state.preferences.weekStartsOn === 1
        ? ([1, 2, 3, 4, 5, 6, 0] as const)
        : ([0, 1, 2, 3, 4, 5, 6] as const),
    [state.preferences.weekStartsOn],
  );

  const levels = useMemo(() => {
    if (selectedFilterHabit) {
      return generateHabitColorScale(selectedFilterHabit.color, state.preferences.theme);
    }
    const palette =
      GRAPH_PALETTES[state.preferences.graphPalette] ?? GRAPH_PALETTES.github;
    return state.preferences.theme === 'light'
      ? palette.lightLevels
      : palette.darkLevels;
  }, [selectedFilterHabit, state.preferences.graphPalette, state.preferences.theme]);

  const isSelectedFuture = isFutureDate(selectedDate, todayKey);
  const isCurrentMonthToday =
    viewYear === initialToday.getFullYear() && viewMonth === initialToday.getMonth();

  const handlePrevMonth = () => {
    const prev = getPreviousMonth(viewYear, viewMonth);
    setViewYear(prev.year);
    setViewMonth(prev.monthIndex);
  };

  const handleNextMonth = () => {
    const next = getNextMonth(viewYear, viewMonth);
    setViewYear(next.year);
    setViewMonth(next.monthIndex);
  };

  const handleJumpToday = () => {
    const t = parseDateKey(todayKey);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDate(todayKey);
  };

  const handleSelectDay = (dateKey: string, isCurrentMonth: boolean) => {
    setSelectedDate(dateKey);
    if (!isCurrentMonth) {
      const parsed = parseDateKey(dateKey);
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Calendar &amp; History
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Browse monthly consistency, inspect daily logs, and edit verified past completions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <select
              aria-label="Filter calendar by habit"
              value={filterHabitId}
              onChange={(e) => setFilterHabitId(e.target.value)}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="">All habits ({activeHabits.length})</option>
              {activeHabits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('activity')}
            className="bityn-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium"
          >
            <Activity className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            365d Activity
            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
          </button>
        </div>
      </header>

      {/* Single Hairline-Divided Monthly Telemetry Bar */}
      <section
        aria-label="Monthly calendar summary"
        className="bityn-surface-card grid grid-cols-2 rounded-2xl sm:grid-cols-4"
      >
        <div className="border-r border-b border-[var(--border-muted)] px-4 py-3 sm:border-b-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Monthly completion rate
          </div>
          <div
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              calendarData.monthlyCompletionRate > 0
                ? 'text-[var(--green-bright)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {calendarData.monthlyCompletionRate}%
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {calendarData.expectedScheduledSlots > 0
              ? `${calendarData.completedScheduledSlots} / ${calendarData.expectedScheduledSlots} scheduled`
              : `No scheduled slots`}
          </div>
        </div>

        <div className="border-b border-[var(--border-muted)] px-4 py-3 sm:border-r sm:border-b-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Total completed
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {calendarData.totalCompletions.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {calendarData.activeDaysCount} active{' '}
            {calendarData.activeDaysCount === 1 ? 'day' : 'days'} in{' '}
            {calendarData.monthLabel.split(' ')[0]}
          </div>
        </div>

        <button
          type="button"
          disabled={!calendarData.bestDay}
          onClick={() => calendarData.bestDay && setSelectedDate(calendarData.bestDay.date)}
          className="border-r border-[var(--border-muted)] px-4 py-3 text-left hover:bg-[var(--bg-hover)] disabled:cursor-default disabled:hover:bg-transparent"
        >
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Most successful day
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {calendarData.bestDay ? formatShortDate(calendarData.bestDay.date) : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {calendarData.bestDay
              ? `${calendarData.bestDay.completedCount} completed · ${calendarData.bestDay.completionRate}%`
              : 'No completions this month'}
          </div>
        </button>

        <div className="px-4 py-3">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Daily intensity
          </div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {calendarData.averageDailyActivity}/d
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {calendarData.peakDailyCount > 0
              ? `Peak: ${calendarData.peakDailyCount} in one day`
              : 'Average per day'}
          </div>
        </div>
      </section>

      {/* Unified Split-Pane Calendar Workspace (Calendar 7 cols | Daily Inspector 5 cols) */}
      <div className="bityn-surface-card grid grid-cols-1 divide-y divide-[var(--border-muted)] overflow-hidden rounded-2xl lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Monthly Calendar Matrix */}
        <section className="min-w-0 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[var(--accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {calendarData.monthLabel}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                title="Previous month"
                className="bityn-btn-secondary flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] sm:h-auto sm:w-auto sm:p-1.5"
              >
                <ChevronLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                disabled={isCurrentMonthToday && selectedDate === todayKey}
                className="bityn-btn-secondary min-h-[36px] rounded-xl px-3 py-1 font-mono text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                title="Next month"
                className="bityn-btn-secondary flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] sm:h-auto sm:w-auto sm:p-1.5"
              >
                <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            {/* Weekday Headers */}
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
              {weekdayHeaders.map((wd) => (
                <div
                  key={wd}
                  className="py-1 font-mono text-[10px] font-medium text-[var(--text-muted)]"
                >
                  {WEEKDAY_LABELS[wd].short}
                </div>
              ))}
            </div>

            {/* Day Matrix */}
            <div
              className="grid grid-cols-7 gap-1.5 sm:gap-2"
              role="grid"
              aria-label={`${calendarData.monthLabel} habit calendar`}
            >
              {calendarData.days.map((day) => {
                const isSelected = selectedDate === day.date;
                const hasActivity = day.completedCount > 0 && !day.isFuture;
                const intensityBg = hasActivity ? levels[day.intensityLevel] : undefined;

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => handleSelectDay(day.date, day.isCurrentMonth)}
                    aria-pressed={isSelected}
                    aria-label={`${formatReadableDate(day.date)}: ${
                      day.isFuture ? 'future date' : `${day.completedCount} completed`
                    }`}
                    style={
                      hasActivity
                        ? {
                            backgroundColor: `${intensityBg}24`,
                            borderColor: isSelected
                              ? 'var(--accent-primary)'
                              : day.isToday
                                ? 'var(--green-bright)'
                                : `${intensityBg}66`,
                          }
                        : undefined
                    }
                    className={`group relative flex min-h-[54px] flex-col justify-between rounded-xl border p-1.5 text-left sm:min-h-[68px] sm:p-2 ${
                      !day.isCurrentMonth ? 'opacity-35' : ''
                    } ${
                      isSelected ? 'ring-1 ring-[var(--accent-primary)]' : ''
                    } ${
                      day.isFuture
                        ? 'border-dashed border-[var(--border-muted)] bg-[var(--bg-surface-subtle)]/55 text-[var(--text-muted)]'
                        : hasActivity
                          ? 'hover:brightness-105'
                          : isSelected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : day.isToday
                              ? 'border-[var(--accent-border)] bg-[var(--bg-surface-subtle)]'
                              : 'border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] hover:border-[var(--border-card-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          day.isToday
                            ? 'font-bold text-[var(--accent-text)]'
                            : day.isFuture
                              ? 'text-[var(--text-muted)]'
                              : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {day.dayOfMonth}
                      </span>
                      {day.isToday && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                          title="Today"
                        />
                      )}
                      {day.isFuture && (
                        <Lock
                          className="h-2.5 w-2.5 text-[var(--text-muted)]/60"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {!day.isFuture && (
                      <div className="mt-1 flex items-end justify-between gap-1">
                        {day.completedHabitIds.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-[3px]">
                            {day.completedHabitIds.slice(0, 4).map((hid) => {
                              const h = habitMap.get(hid);
                              return (
                                <span
                                  key={hid}
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{
                                    backgroundColor: h?.color ?? 'var(--green-bright)',
                                  }}
                                />
                              );
                            })}
                            {day.completedHabitIds.length > 4 && (
                              <span className="font-mono text-[9px] leading-none text-[var(--text-secondary)]">
                                +{day.completedHabitIds.length - 4}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span />
                        )}
                        {day.completedCount > 0 && (
                          <span className="hidden font-mono text-[10px] font-medium tabular-nums text-[var(--text-secondary)] sm:inline">
                            {day.completedCount}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer Legend */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] pt-3 text-[11px] text-[var(--text-muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-[var(--green-bright)]" />
                  Today
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-[var(--border-default)] opacity-70" />
                  Future (locked)
                </span>
              </div>
              <div className="flex items-center gap-1">
                <span>Less</span>
                {levels.map((hex, i) => (
                  <span
                    key={i}
                    className="inline-block h-2.5 w-2.5 rounded-[2px]"
                    style={{
                      backgroundColor: hex,
                      boxShadow: 'inset 0 0 0 1px var(--cell-outline)',
                    }}
                    aria-hidden="true"
                  />
                ))}
                <span>More</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Joined Daily History & Edit Inspector */}
        <section className="flex min-w-0 flex-col bg-[var(--bg-surface-subtle)] lg:col-span-5">
          <div className="border-b border-[var(--border-muted)] px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {formatReadableDate(selectedDate)}
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    {selectedDate} ·{' '}
                    {selectedDate === todayKey
                      ? 'Today'
                      : isSelectedFuture
                        ? 'Future'
                        : 'Past day'}
                  </p>
                </div>
              </div>

              {!isSelectedFuture && activeHabits.length > 0 && (
                <div className="shrink-0 text-right">
                  <div className="font-mono text-sm font-semibold tabular-nums text-[var(--green-bright)]">
                    {dayClassification.completionRate}%
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">
                    {dayClassification.totalCompleted} completed
                  </div>
                </div>
              )}
            </div>

            {!isSelectedFuture && activeHabits.length > 0 && (
              <div
                className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                role="progressbar"
                aria-valuenow={dayClassification.completionRate}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Selected day completion rate"
              >
                <div
                  className="h-full rounded-full bg-[var(--green-bright)] transition-all duration-200"
                  style={{ width: `${dayClassification.completionRate}%` }}
                />
              </div>
            )}
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {isSelectedFuture ? (
              <div className="flex items-start gap-2.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 text-xs text-[var(--text-secondary)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                <div>
                  <p className="font-medium text-[var(--text-primary)]">Future date locked</p>
                  <p className="mt-1 leading-relaxed">
                    Completions cannot be added in advance. Select today or any past date.
                  </p>
                </div>
              </div>
            ) : activeHabits.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No habits tracked yet"
                description="Create your first habit to start building verified daily history."
                action={
                  <button
                    type="button"
                    onClick={openQuickAddModal}
                    className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create habit
                  </button>
                }
              />
            ) : (
              <>
                {/* 1. Completed */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--green-bright)]">
                    <span>Completed</span>
                    <span className="font-mono">{dayClassification.completed.length}</span>
                  </div>
                  {dayClassification.completed.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--text-muted)]">
                      No habits completed on this day.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-muted)] border-t border-b border-[var(--border-muted)]">
                      {dayClassification.completed.map(({ habit, scheduled }) => (
                        <div
                          key={habit.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => openHabitDetail(habit.id)}
                            className="flex min-w-0 items-center gap-2 text-left"
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)] hover:underline">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                {describeSchedule(habit)}
                                {!scheduled ? ' · Bonus' : ''}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, selectedDate)}
                            aria-label={`Undo ${habit.name} on ${selectedDate}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Pending Scheduled */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                    <span>Pending (scheduled)</span>
                    <span className="font-mono">{dayClassification.notCompleted.length}</span>
                  </div>
                  {dayClassification.notCompleted.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--text-muted)]">
                      {dayClassification.scheduledCount > 0
                        ? 'All scheduled habits completed.'
                        : 'No scheduled habits pending.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-muted)] border-t border-b border-[var(--border-muted)]">
                      {dayClassification.notCompleted.map(({ habit, weekProgress }) => (
                        <div
                          key={habit.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => openHabitDetail(habit.id)}
                            className="flex min-w-0 items-center gap-2 text-left"
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)] hover:underline">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                {describeSchedule(habit)}
                                {weekProgress
                                  ? ` · ${weekProgress.count}/${weekProgress.target} wk`
                                  : ''}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, selectedDate)}
                            aria-label={`Mark ${habit.name} completed on ${selectedDate}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--green-bright)] hover:text-[var(--green-bright)]"
                          >
                            <Check className="h-3 w-3" />
                            Complete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Not scheduled */}
                {dayClassification.notScheduled.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                      <span>Not scheduled</span>
                      <span className="font-mono">{dayClassification.notScheduled.length}</span>
                    </div>
                    <div className="divide-y divide-[var(--border-muted)] border-t border-b border-[var(--border-muted)]">
                      {dayClassification.notScheduled.map(
                        ({ habit, beforeCreation, createdDate, weeklyGoalMet, weekProgress }) => (
                          <div
                            key={habit.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => openHabitDetail(habit.id)}
                              className="flex min-w-0 items-center gap-2 text-left"
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full opacity-55"
                                style={{ backgroundColor: habit.color }}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[var(--text-secondary)] hover:underline">
                                  {habit.name}
                                </p>
                                <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                  {beforeCreation
                                    ? `Created ${createdDate}`
                                    : weeklyGoalMet && weekProgress
                                      ? `Weekly goal met (${weekProgress.count}/${weekProgress.target} wk)`
                                      : `${describeSchedule(habit)} · Off-schedule`}
                                </p>
                              </div>
                            </button>

                            {beforeCreation ? (
                              <span
                                title={`Cannot log completions before ${createdDate}`}
                                className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]"
                              >
                                <Lock className="h-3 w-3" />
                                Locked
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleCompletion(habit.id, selectedDate)}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                <Check className="h-3 w-3" />
                                Bonus
                              </button>
                            )}
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
