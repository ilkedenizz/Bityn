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
  Pencil,
  RotateCcw,
  Trash2,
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
import { HabitIcon } from './HabitIcon';
import { HabitContributionGraph } from '../graph/HabitContributionGraph';
import { HabitModal } from './HabitModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

type TrendTab = 'daily' | 'weekly' | 'monthly';

export function HabitDetailView() {
  const {
    state,
    todayKey,
    selectedHabitId,
    closeHabitDetail,
    toggleCompletion,
    isHabitCompletedOnDate,
    updateHabit,
    deleteHabit,
  } = useApp();

  const [trendTab, setTrendTab] = useState<TrendTab>('daily');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const habit = useMemo(
    () => state.habits.find((h) => h.id === selectedHabitId) ?? null,
    [state.habits, selectedHabitId],
  );

  useEffect(() => {
    setTrendTab('daily');
    setShowAllHistory(false);
    setEditOpen(false);
    setDeleteOpen(false);
  }, [selectedHabitId]);

  const modalRef = useModalAccessibility(
    Boolean(habit),
    closeHabitDetail,
    { disabled: editOpen || deleteOpen },
  );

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
    () =>
      habit
        ? buildHabitDailySeries(
            habit,
            state.completions,
            14,
            todayKey,
            state.preferences.weekStartsOn,
          )
        : [],
    [habit, state.completions, todayKey, state.preferences.weekStartsOn],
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
    () =>
      habit
        ? buildHabitMonthlySeries(
            habit,
            state.completions,
            6,
            todayKey,
            state.preferences.weekStartsOn,
          )
        : [],
    [habit, state.completions, todayKey, state.preferences.weekStartsOn],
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
  const gridColor = isLight ? '#ECE8DF' : '#20263A';
  const axisColor = isLight ? '#595F76' : '#9CA4BF';
  const tooltipBg = isLight ? '#FDFCFA' : '#23283C';
  const tooltipBorder = isLight ? '#E3DED4' : '#353D58';
  const tooltipText = isLight ? '#1A1D2A' : '#F1F3FA';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-detail-title"
      onClick={closeHabitDetail}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bityn-modal-panel bityn-safe-bottom animate-fade-slide flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:max-h-[92vh] sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-muted)] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${habit.color}1C`, color: habit.color }}
            >
              <HabitIcon name={habit.icon} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="habit-detail-title"
                  className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  {habit.name}
                </h2>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  · {describeSchedule(habit)}
                </span>
                {habit.reminder?.enabled && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                    · <Bell className="h-3 w-3" />
                    {habit.reminder.time} ({describeReminderDays(habit)})
                  </span>
                )}
              </div>
              {habit.description ? (
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {habit.description}
                </p>
              ) : (
                <p className="mt-0.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                  Tracking since {createdDateKey}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleCompletion(habit.id, todayKey)}
              aria-pressed={completedToday}
              style={
                completedToday
                  ? {
                      backgroundColor: habit.color,
                      borderColor: habit.color,
                      color: '#0C0D0F',
                    }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                completedToday
                  ? 'hover:opacity-90'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-card-hover)]'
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
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>

            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label={`Delete ${habit.name}`}
              title="Delete habit"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={closeHabitDetail}
              aria-label="Close habit details"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Hairline-Divided 4-Column Metric Bar (zero nested boxes) */}
        <div className="grid shrink-0 grid-cols-2 border-b border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] sm:grid-cols-4">
          <div className="border-r border-b border-[var(--border-muted)] px-5 py-3 sm:border-b-0">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Current streak</div>
            <div
              className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
              style={{ color: stats.streak.current > 0 ? habit.color : 'var(--text-primary)' }}
            >
              {stats.streak.current}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                {formatStreakUnit(stats.streak.current, stats.streak.unit)}
              </span>
            </div>
          </div>

          <div className="border-b border-[var(--border-muted)] px-5 py-3 sm:border-r sm:border-b-0">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Longest streak</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {stats.streak.longest}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                {formatStreakUnit(stats.streak.longest, stats.streak.unit)}
              </span>
            </div>
          </div>

          <div className="border-r border-[var(--border-muted)] px-5 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Total completions
            </div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {stats.totalCompletions}{' '}
              <span className="text-[11px] font-normal text-[var(--text-muted)]">
                ({stats.thisWeekCount}/{stats.thisWeekTarget} wk)
              </span>
            </div>
          </div>

          <div className="px-5 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Completion rate
            </div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {stats.overallRate}%{' '}
              <span className="text-[11px] font-normal text-[var(--text-muted)]">
                · 30d {stats.last30DaysRate}%
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Analytical Body */}
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain">
          {/* Full Independent 365-Day Contribution Graph */}
          <div className="border-b border-[var(--border-muted)] px-5 py-4">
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

          {/* Hairline Split: Trend Chart (3 cols) | Completion Log (2 cols) */}
          <div className="grid grid-cols-1 divide-y divide-[var(--border-muted)] lg:grid-cols-5 lg:divide-x lg:divide-y-0">
            {/* Trend Chart */}
            <section className="min-w-0 p-5 lg:col-span-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Consistency trend
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {trendTab === 'daily'
                      ? 'Last 14 days'
                      : trendTab === 'weekly'
                        ? 'Last 12 weeks'
                        : 'Last 6 months'}
                  </p>
                </div>

                <div
                  className="bityn-segmented flex items-center gap-0.5 rounded-md p-0.5"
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
                      className={`rounded px-2 py-1 text-[11px] font-medium capitalize ${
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
                        <stop offset="5%" stopColor={habit.color} stopOpacity={0.22} />
                        <stop offset="95%" stopColor={habit.color} stopOpacity={0.01} />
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
                      activeDot={{ r: 3.5, fill: habit.color }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Completion History Log */}
            <section className="flex min-w-0 flex-col lg:col-span-2">
              <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-5 py-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Completion history
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {habitCompletions.length} {habitCompletions.length === 1 ? 'log' : 'logs'}
                </span>
              </div>

              <div className="flex-1">
                {habitCompletions.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs leading-relaxed text-[var(--text-muted)]">
                    No completions logged yet. Select any past or today cell above to log.
                  </p>
                ) : (
                  <>
                    <div className="divide-y divide-[var(--border-muted)]">
                      {visibleHistory.map((record) => (
                        <div
                          key={record.id}
                          className="flex items-center justify-between gap-2 px-5 py-2 text-xs hover:bg-[var(--bg-hover)]"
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
                                <span className="font-mono text-[10px] text-[var(--green-bright)]">
                                  Today
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 pl-3 font-mono text-[10px] text-[var(--text-muted)]">
                              {record.date} · {formatTimeAgo(record.completedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompletion(habit.id, record.date)}
                            aria-label={`Undo completion on ${record.date}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]"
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
