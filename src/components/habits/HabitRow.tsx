import { Check, Flame, History, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { Habit, HabitStats } from '../../domain/types';
import { describeSchedule } from '../../utils/dates';
import { formatStreakUnit } from '../../utils/streaks';

interface HabitRowProps {
  habit: Habit;
  stats: HabitStats;
  completedToday: boolean;
  onToggleToday: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onViewHistory?: () => void;
  compact?: boolean;
}

export function HabitRow({
  habit,
  stats,
  completedToday,
  onToggleToday,
  onEdit,
  onDelete,
  onViewHistory,
  compact = false,
}: HabitRowProps) {
  return (
    <div
      className={`group flex items-center justify-between gap-3 border-b border-[var(--border-muted)] last:border-b-0 transition-colors hover:bg-[var(--bg-hover)] ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {/* Completion toggle button */}
        <button
          type="button"
          onClick={onToggleToday}
          aria-pressed={completedToday}
          aria-label={
            completedToday
              ? `Undo completion for ${habit.name}`
              : `Mark ${habit.name} as completed`
          }
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border transition-all ${
            completedToday
              ? 'border-transparent text-[#0D1117]'
              : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--green-bright)]'
          }`}
          style={completedToday ? { backgroundColor: habit.color } : undefined}
        >
          {completedToday && <Check className="h-3.5 w-3.5 stroke-[3]" />}
        </button>

        {/* Info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: habit.color }}
              aria-hidden="true"
            />
            <span
              className={`truncate text-sm font-medium transition-colors ${
                completedToday
                  ? 'text-[var(--text-secondary)] line-through decoration-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {habit.name}
            </span>
            <span className="rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
              {describeSchedule(habit)}
            </span>
            {habit.schedule.type === 'weekly' && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {stats.thisWeekCount}/{stats.thisWeekTarget} wk
              </span>
            )}
          </div>
          {!compact && habit.description && (
            <p className="mt-0.5 truncate pl-4 text-xs text-[var(--text-secondary)]">
              {habit.description}
            </p>
          )}
        </div>
      </div>

      {/* Right side: streak + actions */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs tabular-nums"
          title={`Current streak: ${stats.streak.current} ${formatStreakUnit(stats.streak.current, stats.streak.unit)} (Best: ${stats.streak.longest})`}
        >
          <Flame
            className={`h-3.5 w-3.5 ${
              stats.streak.current > 0
                ? 'text-[var(--green-bright)]'
                : 'text-[var(--text-muted)]'
            }`}
          />
          <span
            className={
              stats.streak.current > 0
                ? 'font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }
          >
            {stats.streak.label}
          </span>
        </div>

        {completedToday && (
          <button
            type="button"
            onClick={onToggleToday}
            title="Undo today's completion"
            className="hidden items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:inline-flex"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        )}

        {(onViewHistory || onEdit || onDelete) && (
          <div className="flex items-center gap-0.5">
            {onViewHistory && (
              <button
                type="button"
                onClick={onViewHistory}
                aria-label={`View history for ${habit.name}`}
                title="History & stats"
                className="rounded p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <History className="h-3.5 w-3.5" />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                aria-label={`Edit ${habit.name}`}
                title="Edit habit"
                className="rounded p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                aria-label={`Delete ${habit.name}`}
                title="Delete habit"
                className="rounded p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
