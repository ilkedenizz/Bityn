import { useEffect } from 'react';
import { Calendar, Check, Lock, RotateCcw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  describeSchedule,
  formatReadableDate,
  isFutureDate,
  isHabitScheduledOnDate,
  toLocalDateKey,
} from '../../utils/dates';

interface DayDetailModalProps {
  dateKey: string | null;
  onClose: () => void;
}

export function DayDetailModal({ dateKey, onClose }: DayDetailModalProps) {
  const { state, todayKey, isHabitCompletedOnDate, toggleCompletion } = useApp();

  useEffect(() => {
    if (!dateKey) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dateKey, onClose]);

  if (!dateKey) return null;

  const future = isFutureDate(dateKey, todayKey);
  const activeHabits = state.habits.filter((h) => !h.archived);
  const completedCount = activeHabits.filter((h) =>
    isHabitCompletedOnDate(h.id, dateKey),
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-detail-title"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide flex max-h-[85vh] w-full max-w-lg flex-col rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 text-[var(--green-bright)]" />
            <div>
              <h2
                id="day-detail-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                {formatReadableDate(dateKey)}
              </h2>
              <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                {dateKey}
                {dateKey === todayKey ? ' · Today' : ''} · {completedCount} completed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day details"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {future ? (
            <div className="flex items-start gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)]/60 p-4 text-xs text-[var(--text-secondary)]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <div>
                <p className="font-medium text-[var(--text-primary)]">Future date locked</p>
                <p className="mt-1">
                  BITYN prevents marking future dates as completed so your contribution graph
                  and streaks remain verifiable.
                </p>
              </div>
            </div>
          ) : activeHabits.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No habits exist yet. Create a habit to start logging daily contributions.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)]">
              {activeHabits.map((habit) => {
                const completed = isHabitCompletedOnDate(habit.id, dateKey);
                const createdDate = toLocalDateKey(habit.createdAt);
                const beforeCreation = dateKey < createdDate;
                const scheduled = isHabitScheduledOnDate(habit, dateKey);

                return (
                  <div
                    key={habit.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: habit.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {habit.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {beforeCreation && !completed
                            ? `Created ${createdDate}`
                            : `${describeSchedule(habit)}${!scheduled && !completed ? ' · Not scheduled' : ''}`}
                        </p>
                      </div>
                    </div>

                    {beforeCreation && !completed ? (
                      <span
                        title={`Cannot log before habit creation (${createdDate})`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] text-[var(--text-muted)]"
                      >
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleCompletion(habit.id, dateKey)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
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
                            Complete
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
      </div>
    </div>
  );
}
