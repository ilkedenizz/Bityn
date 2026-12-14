import { useMemo, useState } from 'react';
import { CheckSquare, LayoutGrid, List, Plus, Search } from 'lucide-react';
import type { Habit, ScheduleType } from '../domain/types';
import { useApp } from '../context/AppContext';
import { calculateHabitStats } from '../utils/analytics';
import { isHabitScheduledOnDate } from '../utils/dates';
import { HabitRow } from '../components/habits/HabitRow';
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Habits
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Manage schedules, colors, and independent contribution trackers for every habit.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
        >
          <Plus className="h-3.5 w-3.5" />
          New habit
        </button>
      </div>

      {/* Filter & View Mode Bar */}
      {activeHabits.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter habits..."
              aria-label="Filter habits"
              className="w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--green-bright)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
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
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    scheduleFilter === tab.id
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className="flex items-center gap-0.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
              role="group"
              aria-label="Switch habit view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                title="Tracker cards view"
                className={`rounded p-1.5 transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="Compact list view"
                className={`rounded p-1.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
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
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--green-active)]"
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
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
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
        <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-4 py-2.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <span>
              Showing{' '}
              <span className="font-mono text-[var(--text-primary)]">
                {filteredHabits.length}
              </span>{' '}
              {filteredHabits.length === 1 ? 'habit' : 'habits'}
            </span>
            <span className="font-mono">Today · {todayKey}</span>
          </div>
          <div>
            {filteredHabits.map((habit) => (
              <HabitRow
                key={habit.id}
                habit={habit}
                stats={statsMap.get(habit.id)!}
                completedToday={isHabitCompletedOnDate(habit.id, todayKey)}
                onToggleToday={() => toggleCompletion(habit.id, todayKey)}
                onEdit={() => handleOpenEdit(habit)}
                onDelete={() => setDeletingHabit(habit)}
                onViewHistory={() => openHabitDetail(habit.id)}
                compact={state.preferences.compactMode}
              />
            ))}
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
