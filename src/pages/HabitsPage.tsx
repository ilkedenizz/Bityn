import { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Flame,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Habit, ScheduleType } from '../domain/types';
import { useApp } from '../context/AppContext';
import { calculateHabitStats } from '../utils/analytics';
import { describeSchedule, isHabitScheduledOnDate } from '../utils/dates';
import { formatStreakUnit } from '../utils/streaks';
import { HabitTrackerCard } from '../components/habits/HabitTrackerCard';
import { HabitModal } from '../components/habits/HabitModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';

export function HabitsPage() {
  const {
    state,
    todayKey,
    createHabit,
    updateHabit,
    deleteHabit,
    toggleCompletion,
    isHabitCompletedOnDate,
    openHabitDetail,
  } = useApp();

  const [search, setSearch] = useState('');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | ScheduleType>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const filteredHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeHabits.filter((h) => {
      if (scheduleFilter !== 'all' && h.schedule.type !== scheduleFilter) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) || h.description.toLowerCase().includes(q)
      );
    });
  }, [activeHabits, search, scheduleFilter]);

  const statsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateHabitStats>>();
    for (const h of activeHabits) {
      map.set(
        h.id,
        calculateHabitStats(h, state.completions, todayKey, state.preferences.weekStartsOn),
      );
    }
    return map;
  }, [activeHabits, state.completions, todayKey, state.preferences.weekStartsOn]);

  const handleOpenCreate = () => {
    setEditingHabit(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (habit: Habit) => {
    setEditingHabit(habit);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Habits
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Manage schedules, colors, and independent contribution trackers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Plus className="h-3.5 w-3.5" />
          New habit
        </button>
      </header>

      {/* Filter & View Mode Toolbar */}
      {activeHabits.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="relative w-full min-w-0 sm:min-w-[220px] sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter habits..."
              aria-label="Filter habits"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none sm:min-h-0"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            <div
              className="bityn-segmented flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl p-0.5"
              role="group"
              aria-label="Filter by schedule"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekdays', label: 'Weekdays' },
                  { id: 'weekly', label: 'Weekly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScheduleFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    scheduleFilter === tab.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className="bityn-segmented flex items-center gap-0.5 rounded-xl p-0.5"
              role="group"
              aria-label="Switch habit view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                title="Tracker cards view"
                className={`rounded-lg p-1.5 ${
                  viewMode === 'cards'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="Table view"
                className={`rounded-lg p-1.5 ${
                  viewMode === 'list'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      {activeHabits.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No habits configured yet"
          description="Create habits with custom schedules—daily routines, specific weekdays, or weekly targets—each with its own independent contribution tracker."
          action={
            <button
              type="button"
              onClick={handleOpenCreate}
              className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" />
              Create your first habit
            </button>
          }
        />
      ) : filteredHabits.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching habits"
          description="Try clearing your search query or switching the schedule filter."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setScheduleFilter('all');
              }}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              Clear filters
            </button>
          }
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {filteredHabits.map((habit) => (
            <HabitTrackerCard
              key={habit.id}
              habit={habit}
              stats={statsMap.get(habit.id)!}
              completions={state.completions}
              theme={state.preferences.theme}
              weekStartsOn={state.preferences.weekStartsOn}
              todayKey={todayKey}
              completedToday={isHabitCompletedOnDate(habit.id, todayKey)}
              scheduledToday={isHabitScheduledOnDate(habit, todayKey)}
              onToggleToday={() => toggleCompletion(habit.id, todayKey)}
              onOpenDetail={() => openHabitDetail(habit.id)}
              onEdit={() => handleOpenEdit(habit)}
              onDelete={() => setDeletingHabit(habit)}
            />
          ))}
        </div>
      ) : (
        /* Structured Studio Table View */
        <div className="bityn-surface-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="w-12 px-4 py-3">Today</th>
                  <th className="px-3 py-3">Habit</th>
                  <th className="px-3 py-3">Schedule</th>
                  <th className="px-3 py-3 text-right">Streak</th>
                  <th className="px-3 py-3 text-right">30d</th>
                  <th className="px-3 py-3 text-right">Logs</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-muted)]">
                {filteredHabits.map((habit) => {
                  const stats = statsMap.get(habit.id)!;
                  const completed = isHabitCompletedOnDate(habit.id, todayKey);
                  return (
                    <tr
                      key={habit.id}
                      onClick={() => openHabitDetail(habit.id)}
                      className="cursor-pointer hover:bg-[var(--bg-hover)]"
                    >
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => toggleCompletion(habit.id, todayKey)}
                          aria-pressed={completed}
                          aria-label={
                            completed
                              ? `Undo completion for ${habit.name}`
                              : `Mark ${habit.name} as completed`
                          }
                          style={
                            completed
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
                          className="flex h-5 w-5 items-center justify-center rounded-full border-[1.75px]"
                        >
                          {completed && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                          <div className="min-w-0">
                            <p
                              className={`truncate font-medium ${
                                completed
                                  ? 'text-[var(--text-secondary)] line-through'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {habit.name}
                            </p>
                            {habit.description && (
                              <p className="max-w-xs truncate text-[11px] text-[var(--text-muted)]">
                                {habit.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        {describeSchedule(habit)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1">
                          <Flame
                            className="h-3 w-3"
                            style={{
                              color:
                                stats.streak.current > 0
                                  ? habit.color
                                  : 'var(--text-muted)',
                            }}
                          />
                          {stats.streak.current}{' '}
                          <span className="text-[var(--text-muted)]">
                            {formatStreakUnit(stats.streak.current, stats.streak.unit)}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {stats.last30DaysRate}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[var(--text-primary)]">
                        {stats.totalCompletions}
                      </td>
                      <td
                        className="px-4 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(habit)}
                            aria-label={`Edit ${habit.name}`}
                            title="Edit habit"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingHabit(habit)}
                            aria-label={`Delete ${habit.name}`}
                            title="Delete habit"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <HabitModal
        open={modalOpen}
        editingHabit={editingHabit}
        onClose={() => {
          setModalOpen(false);
          setEditingHabit(null);
        }}
        onSubmit={(input) => {
          if (editingHabit) {
            updateHabit(editingHabit.id, input);
          } else {
            createHabit(input);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingHabit)}
        title={`Delete "${deletingHabit?.name ?? ''}"?`}
        description="This permanently removes the habit and all of its historical completion records without affecting any other habits."
        confirmLabel="Delete habit"
        onConfirm={() => {
          if (deletingHabit) deleteHabit(deletingHabit.id);
          setDeletingHabit(null);
        }}
        onCancel={() => setDeletingHabit(null)}
      />
    </div>
  );
}
