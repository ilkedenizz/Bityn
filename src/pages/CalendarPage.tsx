import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Flame,
  Lock,
  Percent,
  Plus,
  RotateCcw,
  Trophy,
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
import { StatCard } from '../components/ui/StatCard';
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
    () => classifyDayHabits(state.habits, state.completions, selectedDate, todayKey),
    [state.habits, state.completions, selectedDate, todayKey],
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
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
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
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
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <Activity className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            365d Activity
            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
          </button>
        </div>
      </div>

      {/* Monthly Statistics Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Monthly completion rate"
          value={`${calendarData.monthlyCompletionRate}%`}
          sublabel={
            calendarData.expectedScheduledSlots > 0
              ? `${calendarData.completedScheduledSlots} / ${calendarData.expectedScheduledSlots} scheduled`
              : `No scheduled slots in ${calendarData.monthLabel}`
          }
          icon={<Percent className="h-4 w-4 text-[var(--green-bright)]" />}
          accent={calendarData.monthlyCompletionRate > 0}
        />
        <StatCard
          label="Total completed"
          value={calendarData.totalCompletions.toLocaleString()}
          sublabel={`${calendarData.activeDaysCount} active ${
            calendarData.activeDaysCount === 1 ? 'day' : 'days'
          } in ${calendarData.monthLabel.split(' ')[0]}`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <div
          onClick={
            calendarData.bestDay
              ? () => setSelectedDate(calendarData.bestDay!.date)
              : undefined
          }
          role={calendarData.bestDay ? 'button' : undefined}
          tabIndex={calendarData.bestDay ? 0 : undefined}
          onKeyDown={
            calendarData.bestDay
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDate(calendarData.bestDay!.date);
                  }
                }
              : undefined
          }
          className={`rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3.5 transition-colors ${
            calendarData.bestDay ? 'hover:border-[var(--green-bright)]/60' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium tracking-wide text-[var(--text-secondary)]">
              Most successful day
            </span>
            <Trophy className="h-4 w-4 text-[var(--text-muted)]" />
          </div>
          <div className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-2xl">
            {calendarData.bestDay ? formatShortDate(calendarData.bestDay.date) : '—'}
          </div>
          <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
            {calendarData.bestDay
              ? `${calendarData.bestDay.completedCount} completed · ${calendarData.bestDay.completionRate}%`
              : 'No completions this month'}
          </p>
        </div>
        <StatCard
          label="Daily intensity"
          value={`${calendarData.averageDailyActivity}/d`}
          sublabel={
            calendarData.peakDailyCount > 0
              ? `Peak: ${calendarData.peakDailyCount} in one day`
              : 'Average completions per day'
          }
          icon={<Flame className="h-4 w-4" />}
        />
      </div>

      {/* Main Split: Monthly Calendar (7 cols) + Daily History (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <section className="min-w-0 lg:col-span-7 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
          {/* Calendar Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[var(--green-bright)]" />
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
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                disabled={isCurrentMonthToday && selectedDate === todayKey}
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                title="Next month"
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {/* Weekday Headers */}
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
              {weekdayHeaders.map((wd) => (
                <div
                  key={wd}
                  className="py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  {WEEKDAY_LABELS[wd].short}
                </div>
              ))}
            </div>

            {/* Day Matrix */}
            <div
              className="grid grid-cols-7 gap-1.5"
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
                      day.isFuture
                        ? 'future date'
                        : `${day.completedCount} completed`
                    }`}
                    style={
                      hasActivity
                        ? {
                            backgroundColor: `${intensityBg}28`,
                            borderColor: isSelected
                              ? 'var(--text-primary)'
                              : day.isToday
                                ? 'var(--green-bright)'
                                : `${intensityBg}77`,
                          }
                        : undefined
                    }
                    className={`group relative flex min-h-[60px] flex-col justify-between rounded-md border p-1.5 text-left transition-all sm:min-h-[72px] sm:p-2 ${
                      !day.isCurrentMonth ? 'opacity-40' : ''
                    } ${
                      day.isFuture
                        ? 'border-dashed border-[var(--border-muted)] bg-[var(--bg-canvas)]/40 text-[var(--text-muted)] hover:border-[var(--border-default)]'
                        : hasActivity
                          ? 'hover:brightness-110'
                          : isSelected
                            ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
                            : day.isToday
                              ? 'border-[var(--green-bright)] bg-[var(--bg-canvas)]'
                              : 'border-[var(--border-muted)] bg-[var(--bg-canvas)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    {/* Top row: day number + today dot or lock */}
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          day.isToday
                            ? 'font-bold text-[var(--green-bright)]'
                            : day.isFuture
                              ? 'text-[var(--text-muted)]'
                              : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {day.dayOfMonth}
                      </span>
                      {day.isToday && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[var(--green-bright)]"
                          title="Today"
                        />
                      )}
                      {day.isFuture && (
                        <Lock
                          className="h-2.5 w-2.5 text-[var(--text-muted)]/70"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {/* Bottom row: intensity bar / dots + count */}
                    {!day.isFuture && (
                      <div className="mt-1 flex items-end justify-between gap-1">
                        {day.completedCount > 0 ? (
                          <>
                            <div className="flex flex-wrap items-center gap-0.5">
                              {day.completedHabitIds.slice(0, 3).map((id) => {
                                const h = habitMap.get(id);
                                return (
                                  <span
                                    key={id}
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                      backgroundColor: h?.color ?? levels[day.intensityLevel],
                                    }}
                                  />
                                );
                              })}
                              {day.completedHabitIds.length > 3 && (
                                <span className="font-mono text-[9px] text-[var(--text-secondary)]">
                                  +
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--text-primary)]">
                              {day.completedCount}
                            </span>
                          </>
                        ) : day.scheduledCount > 0 ? (
                          <span className="font-mono text-[9px] text-[var(--text-muted)]">
                            0/{day.scheduledCount}
                          </span>
                        ) : (
                          <span className="h-2" />
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Calendar Legend */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-muted)] pt-3 text-[11px] text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-[var(--green-bright)]" />
                  Today
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-dashed border-[var(--border-default)] opacity-60" />
                  Future (locked)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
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

        {/* Daily History & Edit Panel (5 cols) */}
        <section className="min-w-0 lg:col-span-5 flex flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
          {/* Panel Header */}
          <div className="border-b border-[var(--border-muted)] px-4 py-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--green-bright)]" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {formatReadableDate(selectedDate)}
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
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
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-semibold tabular-nums text-[var(--green-bright)]">
                    {dayClassification.completionRate}%
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                    {dayClassification.totalCompleted} completed
                  </div>
                </div>
              )}
            </div>

            {!isSelectedFuture && activeHabits.length > 0 && (
              <div
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                role="progressbar"
                aria-valuenow={dayClassification.completionRate}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Selected day completion rate"
              >
                <div
                  className="h-full rounded-full bg-[var(--green-bright)] transition-all duration-300"
                  style={{ width: `${dayClassification.completionRate}%` }}
                />
              </div>
            )}
          </div>

          {/* Panel Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {isSelectedFuture ? (
              <div className="flex items-start gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-secondary)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    Future date locked
                  </p>
                  <p className="mt-1 leading-relaxed">
                    Completions cannot be added for future dates. Select today or any past date to view or edit history.
                  </p>
                </div>
              </div>
            ) : activeHabits.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No habits tracked yet"
                description="Create your first habit to start building verified daily history on this calendar."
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
            ) : (
              <>
                {/* 1. Completed habits */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--green-bright)]">
                    <span>Completed</span>
                    <span className="font-mono">{dayClassification.completed.length}</span>
                  </div>
                  {dayClassification.completed.length === 0 ? (
                    <p className="rounded-md border border-dashed border-[var(--border-muted)] bg-[var(--bg-canvas)]/50 px-3 py-3 text-center text-xs text-[var(--text-secondary)]">
                      No habits completed on this day.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                      {dayClassification.completed.map(({ habit, scheduled }) => (
                        <div
                          key={habit.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => openHabitDetail(habit.id)}
                            className="flex min-w-0 items-center gap-2.5 text-left"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)] hover:underline">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                                {describeSchedule(habit)}
                                {!scheduled ? ' · Bonus log' : ''}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, selectedDate)}
                            aria-label={`Undo ${habit.name} on ${selectedDate}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger)]/60 hover:text-[var(--danger)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Not completed (Scheduled) */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    <span>Not completed (Scheduled)</span>
                    <span className="font-mono">
                      {dayClassification.notCompleted.length}
                    </span>
                  </div>
                  {dayClassification.notCompleted.length === 0 ? (
                    <p className="rounded-md border border-dashed border-[var(--border-muted)] bg-[var(--bg-canvas)]/50 px-3 py-3 text-center text-xs text-[var(--text-secondary)]">
                      {dayClassification.scheduledCount > 0
                        ? 'All scheduled habits were completed!'
                        : 'No scheduled habits pending for this date.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                      {dayClassification.notCompleted.map(({ habit }) => (
                        <div
                          key={habit.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => openHabitDetail(habit.id)}
                            className="flex min-w-0 items-center gap-2.5 text-left"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)] hover:underline">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                                {describeSchedule(habit)}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, selectedDate)}
                            aria-label={`Mark ${habit.name} completed on ${selectedDate}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--green-bright)] hover:text-[var(--green-bright)]"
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
                    <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      <span>Not scheduled</span>
                      <span className="font-mono">
                        {dayClassification.notScheduled.length}
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)]/60">
                      {dayClassification.notScheduled.map(
                        ({ habit, beforeCreation, createdDate }) => (
                          <div
                            key={habit.id}
                            className="flex items-center justify-between gap-2 px-3 py-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => openHabitDetail(habit.id)}
                              className="flex min-w-0 items-center gap-2.5 text-left"
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full opacity-60"
                                style={{ backgroundColor: habit.color }}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[var(--text-secondary)] hover:underline">
                                  {habit.name}
                                </p>
                                <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                  {beforeCreation
                                    ? `Created ${createdDate}`
                                    : `${describeSchedule(habit)} · Off-schedule`}
                                </p>
                              </div>
                            </button>

                            {beforeCreation ? (
                              <span
                                title={`Cannot log completions before ${createdDate}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-muted)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[10px] text-[var(--text-muted)]"
                              >
                                <Lock className="h-3 w-3" />
                                Locked
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleCompletion(habit.id, selectedDate)}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--green-bright)] hover:text-[var(--text-primary)]"
                              >
                                <Check className="h-3 w-3" />
                                Bonus log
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
