import {
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  MinusCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { CompletionRecord, Habit, HabitStats, ThemeMode } from '../../domain/types';
import { describeSchedule } from '../../utils/dates';
import { formatStreakUnit } from '../../utils/streaks';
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
  scheduledToday: boolean;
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
  scheduledToday,
  onToggleToday,
  onOpenDetail,
  onEdit,
  onDelete,
}: HabitTrackerCardProps) {
  const statusText = completedToday
    ? 'Completed'
    : scheduledToday
      ? 'Due today'
      : 'Off-schedule';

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
      style={
        completedToday
          ? { borderColor: `${habit.color}55` }
          : undefined
      }
      className={`bityn-surface-card group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-lg transition-colors ${
        completedToday
          ? 'hover:border-[var(--text-muted)]'
          : 'hover:border-[var(--text-muted)]/80'
      }`}
    >
      {/* Subtle habit color top accent strip */}
      <div
        className="h-[2.5px] w-full transition-opacity"
        style={{
          backgroundColor: habit.color,
          opacity: completedToday ? 1 : scheduledToday ? 0.85 : 0.4,
        }}
        aria-hidden="true"
      />

      <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
        {/* Card Header: Icon, Name, Status, Complete Action */}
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
              <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {habit.name}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono">{describeSchedule(habit)}</span>
                {habit.reminder?.enabled && (
                  <span
                    className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                    title={`Reminder at ${habit.reminder.time}`}
                  >
                    <Bell className="h-2.5 w-2.5" />
                    {habit.reminder.time}
                  </span>
                )}
                {habit.schedule.type === 'weekly' && (
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    · {stats.thisWeekCount}/{stats.thisWeekTarget} wk
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                    completedToday
                      ? 'bg-[var(--green-primary)]/18 text-[var(--green-bright)]'
                      : scheduledToday
                        ? 'border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  {completedToday ? (
                    <CheckCircle2 className="h-2.5 w-2.5 shrink-0" style={{ color: habit.color }} aria-hidden="true" />
                  ) : scheduledToday ? (
                    <Clock className="h-2.5 w-2.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                  ) : (
                    <MinusCircle className="h-2.5 w-2.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                  {statusText}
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
            title={completedToday ? 'Click to undo today' : 'Mark completed for today'}
            style={
              completedToday
                ? {
                    backgroundColor: habit.color,
                    borderColor: habit.color,
                    color: '#0D1117',
                  }
                : undefined
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-all sm:px-3 ${
              completedToday
                ? 'animate-check-pop hover:opacity-85'
                : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--green-bright)]/70'
            }`}
          >
            <Check className={`h-3.5 w-3.5 ${completedToday ? 'stroke-[2.75]' : ''}`} />
            <span>{completedToday ? 'Done' : 'Complete'}</span>
          </button>
        </div>

        {/* Independent Habit Contribution Graph Preview */}
        <div className="mt-4 min-w-0 rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-2.5">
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
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-primary)]"
              title={`Current streak: ${stats.streak.current} ${formatStreakUnit(stats.streak.current, stats.streak.unit)}`}
            >
              <Flame
                className="h-3.5 w-3.5"
                style={{
                  color: stats.streak.current > 0 ? habit.color : 'var(--text-muted)',
                }}
              />
              <strong className="font-semibold">{stats.streak.current}</strong>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {formatStreakUnit(stats.streak.current, stats.streak.unit)}
              </span>
            </span>

            <span className="text-[var(--border-default)]" aria-hidden="true">·</span>

            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--text-primary)]">
                {stats.totalCompletions}
              </strong>{' '}
              {stats.totalCompletions === 1 ? 'log' : 'logs'}
            </span>

            <span className="text-[var(--border-default)]" aria-hidden="true">·</span>

            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--text-primary)]">
                {stats.last30DaysRate}%
              </strong>{' '}
              30d
            </span>
          </div>

          <div className="flex items-center gap-0.5">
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
            <span className="inline-flex items-center gap-0.5 pl-1.5 text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
              Details
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
