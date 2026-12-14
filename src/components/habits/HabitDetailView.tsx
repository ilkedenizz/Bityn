import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  Check,
  CheckCircle2,
  Flame,
  Pencil,
  Percent,
  RotateCcw,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildHabitDailySeries,
  buildHabitMonthlySeries,
  buildHabitWeeklySeries,
  calculateHabitStats,
} from '../../utils/analytics';
import { formatStreakUnit } from '../../utils/streaks';
import {
  describeSchedule,
  formatReadableDate,
  formatTimeAgo,
  isHabitScheduledOnDate,
  toLocalDateKey,
} from '../../utils/dates';
import { describeReminderDays } from '../../utils/reminders';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import { HabitIcon } from './HabitIcon';
import { HabitContributionGraph } from '../graph/HabitContributionGraph';
import { HabitModal } from './HabitModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

type DetailTrendTab = 'daily' | 'weekly' | 'monthly';

export function HabitDetailView() {
  const {
    state,
    todayKey,
    selectedHabitId,
    closeHabitDetail,
    isHabitCompletedOnDate,
    toggleCompletion,
    updateHabit,
    deleteHabit,
  } = useApp();

  const [trendTab, setTrendTab] = useState<DetailTrendTab>('daily');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const habit = useMemo(
    () => state.habits.find((h) => h.id === selectedHabitId) ?? null,
    [state.habits, selectedHabitId],
  );

  useEffect(() => {
    setShowAllHistory(false);
  }, [selectedHabitId]);

  const modalRef = useModalAccessibility(Boolean(habit), closeHabitDetail, {
    disabled: editOpen || deleteOpen,
  });

  const habitCompletions = useMemo(() => {
    if (!habit) return [];
    return state.completions
      .filter((c) => c.habitId === habit.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [habit, state.completions]);

  const stats = useMemo(() => {
    if (!habit) return null;
    return calculateHabitStats(
      habit,
      state.completions,
      todayKey,
      state.preferences.weekStartsOn,
    );
  }, [habit, state.completions, todayKey, state.preferences.weekStartsOn]);

  const dailySeries = useMemo(
    () => (habit ? buildHabitDailySeries(habit, state.completions, 14, todayKey) : []),
    [habit, state.completions, todayKey],
  );

  const weeklySeries = useMemo(
    () =>
      habit
        ? buildHabitWeeklySeries(
            habit,
            state.completions,
            12,
            todayKey,
            state.preferences.weekStartsOn,
          )
        : [],
    [habit, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const monthlySeries = useMemo(
    () => (habit ? buildHabitMonthlySeries(habit, state.completions, 6, todayKey) : []),
    [habit, state.completions, todayKey],
  );

  if (!habit || !stats) return null;

  const completedToday = isHabitCompletedOnDate(habit.id, todayKey);
  const scheduledToday = isHabitScheduledOnDate(habit, todayKey);
  const createdDateKey = toLocalDateKey(habit.createdAt);
  const visibleHistory = showAllHistory ? habitCompletions : habitCompletions.slice(0, 20);
  const activeSeries =
    trendTab === 'daily'
      ? dailySeries
      : trendTab === 'weekly'
        ? weeklySeries
        : monthlySeries;

  const isLight = state.preferences.theme === 'light';
  const gridColor = isLight ? '#E5E8EC' : '#21262D';
  const axisColor = isLight ? '#656D76' : '#8B949E';
  const tooltipBg = isLight ? '#FFFFFF' : '#21262D';
  const tooltipBorder = isLight ? '#D0D7DE' : '#30363D';
  const tooltipText = isLight ? '#1F2328' : '#E6EDF3';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-detail-title"
      onClick={closeHabitDetail}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bityn-modal-panel animate-fade-slide flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top color strip */}
        <div
          className="h-1 w-full shrink-0"
          style={{ backgroundColor: habit.color }}
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-muted)] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: `${habit.color}55`,
                backgroundColor: `${habit.color}1A`,
                color: habit.color,
              }}
            >
              <HabitIcon name={habit.icon} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="habit-detail-title"
                  className="truncate text-base font-semibold text-[var(--text-primary)]"
                >
                  {habit.name}
                </h2>
                <span className="rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  {describeSchedule(habit)}
                </span>
                {habit.reminder?.enabled && (
                  <span className="inline-flex items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    <Bell className="h-3 w-3" style={{ color: habit.color }} />
                    {habit.reminder.time} · {describeReminderDays(habit)}
                  </span>
                )}
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  Since {createdDateKey}
                </span>
              </div>
              {habit.description && (
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {habit.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleCompletion(habit.id, todayKey)}
              aria-pressed={completedToday}
              style={
                completedToday
                  ? {
                      backgroundColor: habit.color,
                      borderColor: habit.color,
                      color: '#0D1117',
                    }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-all ${
                completedToday
                  ? 'hover:opacity-90'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--text-muted)]'
              }`}
            >
              {completedToday ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Completed (Undo)
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {scheduledToday ? 'Complete today' : 'Log today'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>

            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label={`Delete ${habit.name}`}
              title="Delete habit"
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--danger)]/60 hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={closeHabitDetail}
              aria-label="Close habit details"
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* KPI Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Current streak</span>
                <Flame className="h-3.5 w-3.5 shrink-0" style={{ color: habit.color }} />
              </div>
              <div
                className="mt-1.5 font-mono text-xl font-semibold tabular-nums"
                style={{ color: stats.streak.current > 0 ? habit.color : 'var(--text-primary)' }}
              >
                {stats.streak.current}{' '}
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  {formatStreakUnit(stats.streak.current, stats.streak.unit)}
                </span>
              </div>
              <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                {completedToday
                  ? 'Active today'
                  : stats.streak.current > 0
                    ? 'Log today to extend'
                    : 'No active streak'}
              </p>
            </div>

            <div className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Longest streak</span>
                <Trophy className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.streak.longest}{' '}
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  {formatStreakUnit(stats.streak.longest, stats.streak.unit)}
                </span>
              </div>
              <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                Personal best run
              </p>
            </div>

            <div className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Total completions</span>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.totalCompletions}
              </div>
              <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                This week: {stats.thisWeekCount}/{stats.thisWeekTarget}
              </p>
            </div>

            <div className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Completion rate</span>
                <Percent className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {stats.overallRate}%
              </div>
              <p className="mt-1 truncate font-mono text-[10px] text-[var(--text-muted)]">
                7d: {stats.last7DaysRate}% · 30d: {stats.last30DaysRate}%
              </p>
            </div>
          </div>

          {/* Full Independent Contribution Graph */}
          <div className="min-w-0 max-w-full">
            <HabitContributionGraph
              habit={habit}
              completions={state.completions}
              theme={state.preferences.theme}
              weekStartsOn={state.preferences.weekStartsOn}
              todayKey={todayKey}
              variant="full"
              onToggleDate={(dateKey) => toggleCompletion(habit.id, dateKey)}
            />
          </div>

          {/* Daily / Weekly / Monthly Statistics + History */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            {/* Trend Chart (3 cols) */}
            <section className="min-w-0 lg:col-span-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Habit consistency statistics
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {trendTab === 'daily'
                      ? 'Last 14 days (daily)'
                      : trendTab === 'weekly'
                        ? 'Last 12 weeks (weekly rate)'
                        : 'Last 6 months (monthly rate)'}
                  </p>
                </div>

                <div
                  className="flex items-center gap-0.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
                  role="tablist"
                  aria-label="Habit statistics timeframe"
                >
                  {(['daily', 'weekly', 'monthly'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={trendTab === tab}
                      onClick={() => setTrendTab(tab)}
                      className={`rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                        trendTab === tab
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={activeSeries}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`habitGrad-${habit.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={habit.color} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={habit.color} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 10 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                      minTickGap={24}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: axisColor, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value) => [`${value}%`, 'Completion rate']}
                    />
                    <Area
                      type="monotone"
                      dataKey="rate"
                      stroke={habit.color}
                      strokeWidth={2}
                      fill={`url(#habitGrad-${habit.id})`}
                      activeDot={{ r: 4, fill: habit.color }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Compact summary strip */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] pt-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                <span>7d rate: <strong className="text-[var(--text-primary)]">{stats.last7DaysRate}%</strong></span>
                <span>30d rate: <strong className="text-[var(--text-primary)]">{stats.last30DaysRate}%</strong></span>
                <span>This week: <strong className="text-[var(--text-primary)]">{stats.thisWeekCount}/{stats.thisWeekTarget}</strong></span>
              </div>
            </section>

            {/* Completion History Log (2 cols) */}
            <section className="min-w-0 lg:col-span-2 flex flex-col rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
              <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-3.5 py-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Completion history
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {habitCompletions.length} {habitCompletions.length === 1 ? 'log' : 'logs'}
                </span>
              </div>

              <div className="max-h-64 flex-1 overflow-y-auto">
                {habitCompletions.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                    No completions logged yet for this habit. Select any past or today cell on the graph above or click Complete today.
                  </p>
                ) : (
                  <>
                    <div className="divide-y divide-[var(--border-muted)]">
                      {visibleHistory.map((record) => (
                        <div
                          key={record.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-[var(--bg-hover)]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: habit.color }}
                                aria-hidden="true"
                              />
                              <p className="truncate font-medium text-[var(--text-primary)]">
                                {formatReadableDate(record.date)}
                              </p>
                              {record.date === todayKey && (
                                <span className="rounded bg-[var(--green-primary)]/15 px-1.5 py-0.5 font-mono text-[9px] text-[var(--green-bright)]">
                                  Today
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 pl-3 font-mono text-[10px] text-[var(--text-muted)]">
                              {record.date} · logged {formatTimeAgo(record.completedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, record.date)}
                            aria-label={`Undo completion on ${record.date}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                        </div>
                      ))}
                    </div>
                    {habitCompletions.length > 20 && (
                      <div className="border-t border-[var(--border-muted)] p-2 text-center">
                        <button
                          type="button"
                          onClick={() => setShowAllHistory((v) => !v)}
                          className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {showAllHistory
                            ? 'Show recent 20'
                            : `Show all ${habitCompletions.length} entries`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Inline Edit Modal */}
      <HabitModal
        open={editOpen}
        editingHabit={habit}
        onClose={() => setEditOpen(false)}
        onSubmit={(input) => updateHabit(habit.id, input)}
      />

      {/* Inline Delete Confirmation */}
      <ConfirmDialog
        open={deleteOpen}
        title={`Delete "${habit.name}"?`}
        description="This permanently removes this habit and all of its completion records without affecting any other habits."
        confirmLabel="Delete habit"
        onConfirm={() => {
          deleteHabit(habit.id);
          setDeleteOpen(false);
          closeHabitDetail();
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
