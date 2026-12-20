import {
  Bell,
  Check,
  ChevronRight,
  Flame,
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
  const weeklyGoalMet =
    habit.schedule.type === 'weekly' &&
    !completedToday &&
    stats.thisWeekCount >= stats.thisWeekTarget;

  const statusText = completedToday
    ? 'Done today'
    : weeklyGoalMet
      ? 'Goal met'
      : scheduledToday
        ? 'Due today'
        : 'Rest day';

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
      className="bityn-surface-card group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-5 hover:border-[var(--border-card-hover)] hover:shadow-[var(--shadow-card-hover)]"
    >
      {/* Delicate habit color edge whisper at top */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] opacity-75 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: habit.color }}
        aria-hidden="true"
      />

      {/* Header: Habit Identity + Tactile Completion Toggle */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${habit.color}1A`,
              color: habit.color,
            }}
          >
            <HabitIcon name={habit.icon} className="h-4 w-4" />
          </span>

          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              {habit.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>{describeSchedule(habit)}</span>
              {habit.reminder?.enabled && (
                <span
                  className="inline-flex items-center gap-0.5 font-mono text-[10px]"
                  title={`Reminder at ${habit.reminder.time}`}
                >
                  · <Bell className="h-2.5 w-2.5" />
                  {habit.reminder.time}
                </span>
              )}
              {habit.schedule.type === 'weekly' && (
                <span className="font-mono tabular-nums">
                  · {stats.thisWeekCount}/{stats.thisWeekTarget} wk
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span
                className={
                  completedToday || weeklyGoalMet
                    ? 'font-medium text-[var(--green-bright)]'
                    : scheduledToday
                      ? 'text-[var(--text-secondary)]'
                      : 'text-[var(--text-muted)]'
                }
              >
                {statusText}
              </span>
            </div>
          </div>
        </div>

        {/* Tactile Things-3 inspired pill toggle */}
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
                  backgroundColor: 'var(--green-primary)',
                  borderColor: 'var(--green-primary)',
                  color: '#FFFFFF',
                }
              : undefined
          }
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium sm:min-h-0 sm:px-3 ${
            completedToday
              ? 'hover:opacity-90'
              : 'border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-[var(--green-bright)] hover:bg-[var(--green-soft)] hover:text-[var(--green-bright)]'
          }`}
        >
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
              completedToday
                ? 'border-white/40 bg-white/20'
                : 'border-current opacity-65'
            }`}
          >
            {completedToday && <Check className="h-2.5 w-2.5 stroke-[3]" />}
          </span>
          <span>{completedToday ? 'Done' : 'Check in'}</span>
        </button>
      </div>

      {/* Full-Width Contribution Heatmap — Edge to Edge */}
      <div className="mt-5 min-w-0">
        <HabitContributionGraph
          habit={habit}
          completions={completions}
          theme={theme}
          weekStartsOn={weekStartsOn}
          todayKey={todayKey}
          variant="preview"
          previewDays={161}
          onPreviewCellClick={onOpenDetail}
        />
      </div>

      {/* Clean Footer: Streak, Rate, Logs & Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] pt-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
          <span
            className="inline-flex items-center gap-1 font-mono tabular-nums"
            title={`Current streak: ${stats.streak.current} ${formatStreakUnit(stats.streak.current, stats.streak.unit)}`}
          >
            <Flame
              className="h-3.5 w-3.5"
              style={{
                color: stats.streak.current > 0 ? habit.color : 'var(--text-muted)',
              }}
            />
            <span className="font-semibold text-[var(--text-primary)]">
              {stats.streak.current}
            </span>
            <span className="text-[11px]">
              {formatStreakUnit(stats.streak.current, stats.streak.unit)}
            </span>
          </span>

          <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
            {stats.last30DaysRate}% 30d
          </span>

          <span className="font-mono text-[11px] tabular-nums">
            {stats.totalCompletions} {stats.totalCompletions === 1 ? 'log' : 'logs'}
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
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="inline-flex items-center gap-0.5 pl-1.5 text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--accent-text)]">
            Insights
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </article>
  );
}
