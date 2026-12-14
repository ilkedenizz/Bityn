import { useEffect, useMemo } from 'react';
import { CalendarDays, Flame, RotateCcw, Trophy, X } from 'lucide-react';
import type { Habit } from '../../domain/types';
import { useApp } from '../../context/AppContext';
import { calculateHabitStats } from '../../utils/analytics';
import {
  addDays,
  describeSchedule,
  formatReadableDate,
  getDateRangeKeys,
} from '../../utils/dates';

interface HabitHistoryModalProps {
  habit: Habit | null;
  onClose: () => void;
}

export function HabitHistoryModal({ habit, onClose }: HabitHistoryModalProps) {
  const { state, todayKey, isHabitCompletedOnDate, toggleCompletion } = useApp();

  useEffect(() => {
    if (!habit) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [habit, onClose]);

  const stats = useMemo(() => {
    if (!habit) return null;
    return calculateHabitStats(
      habit,
      state.completions,
      todayKey,
      state.preferences.weekStartsOn,
    );
  }, [habit, state.completions, todayKey, state.preferences.weekStartsOn]);

  const last84Days = useMemo(() => {
    const start = addDays(todayKey, -83);
    return getDateRangeKeys(start, todayKey);
  }, [todayKey]);

  const recentCompletions = useMemo(() => {
    if (!habit) return [];
    return state.completions
      .filter((c) => c.habitId === habit.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12);
  }, [habit, state.completions]);

  if (!habit || !stats) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-history-title"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide flex max-h-[88vh] w-full max-w-xl flex-col rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-muted)] px-5 py-4">
          <div className="flex items-start gap-3">
            <span
              className="mt-1 h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: habit.color }}
            />
            <div>
              <h2
                id="habit-history-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                {habit.name}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {describeSchedule(habit)}
                {habit.description ? ` · ${habit.description}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Metrics row */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                Current
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.streak.current}{' '}
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  {stats.streak.unit}
                </span>
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                Longest
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.streak.longest}{' '}
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  {stats.streak.unit}
                </span>
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Total logs</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.totalCompletions}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">30d rate</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--green-bright)]">
                {stats.last30DaysRate}%
              </div>
            </div>
          </div>

          {/* 12-week interactive heatmap for this habit */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <CalendarDays className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Last 84 days
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Click any square to toggle completion
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
              {last84Days.map((dateKey) => {
                const done = isHabitCompletedOnDate(habit.id, dateKey);
                const isToday = dateKey === todayKey;
                return (
                  <button
                    key={dateKey}
                    type="button"
                    title={`${formatReadableDate(dateKey)}${done ? ' — Completed' : ' — Not completed'}`}
                    onClick={() => toggleCompletion(habit.id, dateKey)}
                    className="aspect-square w-full rounded-[3px] transition-transform hover:scale-110"
                    style={{
                      backgroundColor: done ? habit.color : 'var(--bg-elevated)',
                      boxShadow: isToday
                        ? 'inset 0 0 0 1.5px var(--text-primary)'
                        : 'inset 0 0 0 1px var(--cell-outline)',
                    }}
                    aria-label={`${formatReadableDate(dateKey)}: ${done ? 'completed' : 'not completed'}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Recent log entries */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
              Recent completions
            </h3>
            {recentCompletions.length === 0 ? (
              <p className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-3.5 py-4 text-center text-xs text-[var(--text-secondary)]">
                No completions logged for this habit yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                {recentCompletions.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-[var(--text-primary)]">
                        {formatReadableDate(c.date)}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">
                        {c.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCompletion(habit.id, c.date)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Undo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
