import { useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  CalendarDays,
  Check,
  Filter,
  GitCommitHorizontal,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ContributionGraph } from '../components/graph/ContributionGraph';
import { HabitContributionGraph } from '../components/graph/HabitContributionGraph';
import { EmptyState } from '../components/ui/EmptyState';
import {
  describeSchedule,
  formatReadableDate,
  isFutureDate,
  isHabitScheduledOnDate,
  toLocalDateKey,
} from '../utils/dates';
import type { Habit } from '../domain/types';

export function ActivityPage() {
  const {
    state,
    todayKey,
    isHabitCompletedOnDate,
    toggleCompletion,
    setActiveSection,
    openQuickAddModal,
    openHabitDetail,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [filterHabitId, setFilterHabitId] = useState<string>('');

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const selectedFilterHabit = useMemo(
    () => (filterHabitId ? activeHabits.find((h) => h.id === filterHabitId) ?? null : null),
    [activeHabits, filterHabitId],
  );

  const habitMap = useMemo(
    () => new Map<string, Habit>(state.habits.map((h) => [h.id, h])),
    [state.habits],
  );

  // Group all completions by date descending for chronological commit log
  const groupedTimeline = useMemo(() => {
    const filtered = filterHabitId
      ? state.completions.filter((c) => c.habitId === filterHabitId)
      : state.completions;

    const groups = new Map<string, typeof filtered>();
    for (const c of filtered) {
      const list = groups.get(c.date);
      if (list) list.push(c);
      else groups.set(c.date, [c]);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 30);
  }, [state.completions, filterHabitId]);

  const isSelectedFuture = isFutureDate(selectedDate, todayKey);
  const selectedDayCompletedCount = activeHabits.filter((h) =>
    isHabitCompletedOnDate(h.id, selectedDate),
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Activity
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Inspect your 365-day contribution heatmap, filter by habit, and audit daily logs.
          </p>
        </div>

        {/* Habit filter & Calendar shortcut */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <select
              aria-label="Filter contribution graph by habit"
              value={filterHabitId}
              onChange={(e) => setFilterHabitId(e.target.value)}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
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
            onClick={() => setActiveSection('calendar')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[var(--green-bright)]" />
            Monthly Calendar
          </button>
        </div>
      </div>

      {/* Main Contribution Graph: Combined overview or selected habit's independent color graph */}
      {selectedFilterHabit ? (
        <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: selectedFilterHabit.color }}
              />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {selectedFilterHabit.name}
              </span>
              <span className="font-mono text-xs text-[var(--text-secondary)]">
                · Individual tracker
              </span>
            </div>
            <button
              type="button"
              onClick={() => openHabitDetail(selectedFilterHabit.id)}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              Open full details
            </button>
          </div>
          <HabitContributionGraph
            habit={selectedFilterHabit}
            completions={state.completions}
            theme={state.preferences.theme}
            weekStartsOn={state.preferences.weekStartsOn}
            todayKey={todayKey}
            variant="full"
            onToggleDate={(dateKey) => {
              setSelectedDate(dateKey);
              toggleCompletion(selectedFilterHabit.id, dateKey);
            }}
          />
        </div>
      ) : (
        <ContributionGraph
          habits={state.habits}
          completions={state.completions}
          paletteId={state.preferences.graphPalette}
          theme={state.preferences.theme}
          weekStartsOn={state.preferences.weekStartsOn}
          todayKey={todayKey}
          selectedDate={selectedDate}
          onSelectDay={(day) => setSelectedDate(day.date)}
        />
      )}

      {/* Two-column layout: Selected Day Inspector + Chronological Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Selected Day Inspector (2 cols) */}
        <section className="min-w-0 lg:col-span-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--green-bright)]" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {formatReadableDate(selectedDate)}
                </h2>
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {selectedDate}
                  {selectedDate === todayKey ? ' · Today' : ''} · {selectedDayCompletedCount}{' '}
                  completed
                </p>
              </div>
            </div>
            {selectedDate !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Jump to today
              </button>
            )}
          </div>

          <div className="p-4">
            {isSelectedFuture ? (
              <div className="flex items-start gap-2.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--text-secondary)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                <div>
                  <p className="font-medium text-[var(--text-primary)]">Future date</p>
                  <p className="mt-0.5">
                    Completions cannot be recorded in advance. Select today or any past date.
                  </p>
                </div>
              </div>
            ) : activeHabits.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="No habits to log"
                description="Add a habit to start populating this day's checklist."
                action={
                  <button
                    type="button"
                    onClick={openQuickAddModal}
                    className="rounded-md bg-[var(--green-primary)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--green-active)]"
                  >
                    New habit
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)]">
                {activeHabits.map((habit) => {
                  const completed = isHabitCompletedOnDate(habit.id, selectedDate);
                  const createdDate = toLocalDateKey(habit.createdAt);
                  const beforeCreation = selectedDate < createdDate;
                  const scheduled = isHabitScheduledOnDate(habit, selectedDate);
                  return (
                    <div
                      key={habit.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--bg-hover)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {habit.name}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            {beforeCreation && !completed
                              ? `Created ${createdDate}`
                              : `${describeSchedule(habit)}${!scheduled && !completed ? ' · Off-schedule' : ''}`}
                          </p>
                        </div>
                      </div>

                      {beforeCreation && !completed ? (
                        <span
                          title={`Cannot log before habit creation (${createdDate})`}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[10px] text-[var(--text-muted)]"
                        >
                          <Lock className="h-3 w-3" />
                          Locked
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleCompletion(habit.id, selectedDate)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            completed
                              ? 'border-[var(--green-active)] bg-[var(--green-primary)]/20 text-[var(--green-bright)] hover:bg-[var(--bg-elevated)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--green-active)]'
                          }`}
                        >
                          {completed ? (
                            <>
                              <RotateCcw className="h-3 w-3" />
                              Undo
                            </>
                          ) : (
                            <>
                              <Check className="h-3 w-3" />
                              Log
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Commit-style chronological log (3 cols) */}
        <section className="min-w-0 lg:col-span-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-4 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <GitCommitHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
              Contribution log
            </h2>
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {groupedTimeline.length} recent{' '}
              {groupedTimeline.length === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="p-4">
            {groupedTimeline.length === 0 ? (
              <EmptyState
                icon={<GitCommitHorizontal className="h-5 w-5" />}
                title="No recorded activity yet"
                description="Once you complete habits, your verified daily commit timeline will appear here."
              />
            ) : (
              <div className="relative space-y-5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-[var(--border-default)]">
                {groupedTimeline.map(([dateKey, items]) => (
                  <div key={dateKey} className="relative">
                    <span
                      className="absolute top-1.5 -left-[15px] h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--green-bright)]"
                      aria-hidden="true"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDate(dateKey)}
                        className="text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--green-bright)] hover:underline"
                      >
                        {formatReadableDate(dateKey)}
                      </button>
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                        {items.length} {items.length === 1 ? 'completion' : 'completions'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {items.map((record) => {
                        const habit = habitMap.get(record.habitId);
                        if (!habit) return null;
                        return (
                          <button
                            key={record.id}
                            type="button"
                            onClick={() => openHabitDetail(habit.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            {habit.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
