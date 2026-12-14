import {
  Check,
  ChevronRight,
  Flame,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { CompletionRecord, Habit, HabitStats, ThemeMode } from '../../domain/types';
import { describeSchedule } from '../../utils/dates';
import { HabitIcon } from './HabitIcon';
import { HabitContributionGraph } from '../graph/HabitContributionGraph';

interface HabitTrackerCardProps {
  habit: Habit;
  stats: HabitStats;
  completions: CompletionRecord[];
  theme: ThemeMode;
  weekStartsOn: 0 | 1;
  todayKey: string;
  completedToday: boolean;
  onToggleToday: () => void;
  onOpenDetail: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function HabitTrackerCard({
  habit,
  stats,
  completions,
  theme,
  weekStartsOn,
  todayKey,
  completedToday,
  onToggleToday,
  onOpenDetail,
  onEdit,
  onDelete,
}: HabitTrackerCardProps) {
  return (
    <article
      onClick={onOpenDetail}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      aria-label={`Open details for ${habit.name}`}
      className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--text-muted)]/80"
    >
      {/* Subtle habit color top accent strip */}
      <div
        className="h-[2.5px] w-full opacity-90"
        style={{ backgroundColor: habit.color }}
        aria-hidden="true"
      />

      <div className="p-4">
        {/* Card Header: Icon, Name, Schedule, Complete Button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: `${habit.color}55`,
                backgroundColor: `${habit.color}1A`,
                color: habit.color,
              }}
            >
              <HabitIcon name={habit.icon} className="h-4 w-4" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--text-primary)]">
                  {habit.name}
                </h3>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: habit.color }}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono">{describeSchedule(habit)}</span>
                {habit.schedule.type === 'weekly' && (
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    · {stats.thisWeekCount}/{stats.thisWeekTarget} this wk
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    completedToday
                      ? 'bg-[var(--green-primary)]/15 text-[var(--green-bright)]'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  {completedToday ? 'Completed today' : 'Pending today'}
                </span>
              </div>
            </div>
          </div>

          {/* Primary Complete / Undo Action */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleToday();
            }}
            aria-pressed={completedToday}
            aria-label={
              completedToday
                ? `Undo today's completion for ${habit.name}`
                : `Complete ${habit.name} for today`
            }
            style={
              completedToday
                ? {
                    backgroundColor: habit.color,
                    borderColor: habit.color,
                    color: '#0D1117',
                  }
                : undefined
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-all ${
              completedToday
                ? 'hover:opacity-90'
                : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--text-muted)]'
            }`}
          >
            {completedToday ? (
              <>
                <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                <span>Done</span>
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Complete</span>
              </>
            )}
          </button>
        </div>

        {/* Independent Habit Contribution Graph Preview */}
        <div className="mt-4 rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-2.5">
          <HabitContributionGraph
            habit={habit}
            completions={completions}
            theme={theme}
            weekStartsOn={weekStartsOn}
            todayKey={todayKey}
            variant="preview"
            previewDays={140}
            onPreviewCellClick={onOpenDetail}
          />
        </div>

        {/* Card Footer: Metrics & Secondary Controls */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-primary)]"
              title={`Current streak: ${stats.streak.current} ${stats.streak.unit}`}
            >
              <Flame
                className="h-3.5 w-3.5"
                style={{
                  color: stats.streak.current > 0 ? habit.color : 'var(--text-muted)',
                }}
              />
              <strong className="font-semibold">{stats.streak.current}</strong>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {stats.streak.unit}
              </span>
            </span>

            <span className="text-[var(--border-default)]">·</span>

            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--text-primary)]">
                {stats.totalCompletions}
              </strong>{' '}
              {stats.totalCompletions === 1 ? 'total' : 'totals'}
            </span>

            <span className="text-[var(--border-default)]">·</span>

            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--text-primary)]">
                {stats.last30DaysRate}%
              </strong>{' '}
              30d
            </span>
          </div>

          <div className="flex items-center gap-1">
            {completedToday && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleToday();
                }}
                title="Undo today's completion"
                aria-label={`Undo completion for ${habit.name}`}
                className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                title="Edit habit"
                aria-label={`Edit ${habit.name}`}
                className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                title="Delete habit"
                aria-label={`Delete ${habit.name}`}
                className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="inline-flex items-center gap-0.5 pl-1 text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
              Details
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
