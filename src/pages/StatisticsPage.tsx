import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildDailyTrendSeries,
  buildMonthlyTrendSeries,
  buildWeekdayDistribution,
  buildWeeklyTrendSeries,
  calculateHabitStats,
  calculateWindowCompletionRate,
  countActiveCompletions,
} from '../utils/analytics';
import { calculateOverallStreak, formatStreakUnit } from '../utils/streaks';
import { describeSchedule } from '../utils/dates';
import { EmptyState } from '../components/ui/EmptyState';

type TrendTab = 'daily' | 'weekly' | 'monthly';

export function StatisticsPage() {
  const { state, todayKey, openQuickAddModal, openHabitDetail } = useApp();
  const [trendTab, setTrendTab] = useState<TrendTab>('daily');

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const overallStreak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey, state.habits),
    [state.completions, todayKey, state.habits],
  );

  const activeTotalCompletions = useMemo(
    () => countActiveCompletions(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const overallRate30 = useMemo(
    () =>
      calculateWindowCompletionRate(
        state.habits,
        state.completions,
        30,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const dailySeries = useMemo(
    () =>
      buildDailyTrendSeries(
        state.habits,
        state.completions,
        14,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const weeklySeries = useMemo(
    () =>
      buildWeeklyTrendSeries(
        state.habits,
        state.completions,
        12,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const monthlySeries = useMemo(
    () =>
      buildMonthlyTrendSeries(
        state.habits,
        state.completions,
        6,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const weekdayDistribution = useMemo(
    () =>
      buildWeekdayDistribution(
        state.completions,
        state.preferences.weekStartsOn,
        todayKey,
        state.habits,
      ),
    [state.completions, state.preferences.weekStartsOn, todayKey, state.habits],
  );

  const habitBreakdown = useMemo(
    () =>
      activeHabits
        .map((habit) => ({
          habit,
          stats: calculateHabitStats(
            habit,
            state.completions,
            todayKey,
            state.preferences.weekStartsOn,
          ),
        }))
        .sort((a, b) => b.stats.overallRate - a.stats.overallRate),
    [activeHabits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const activeTrendData =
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
  const areaStroke = isLight ? '#5B4CE6' : '#7B6EF6';
  const barFill = isLight ? '#17865B' : '#34D399';

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="border-b border-[var(--border-muted)] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Statistics
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Schedule-aware consistency telemetry computed directly from stored habit logs.
        </p>
      </header>

      {/* Single Hairline-Divided Telemetry Bar */}
      <section
        aria-label="Key consistency statistics"
        className="bityn-surface-card grid grid-cols-2 rounded-2xl sm:grid-cols-4"
      >
        <div className="border-r border-b border-[var(--border-muted)] px-4 py-3.5 sm:border-b-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Current streak</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              overallStreak.current > 0
                ? 'text-[var(--green-bright)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {overallStreak.current}d
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {overallStreak.activeToday ? 'Active today' : 'Pending today'}
          </div>
        </div>

        <div className="border-b border-[var(--border-muted)] px-4 py-3.5 sm:border-r sm:border-b-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Longest streak</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {overallStreak.longest}d
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Best consecutive run</div>
        </div>

        <div className="border-r border-[var(--border-muted)] px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Total completions
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {activeTotalCompletions.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Verified logs</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            30-day completion rate
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {overallRate30.rate}%
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {overallRate30.expected > 0
              ? `${overallRate30.completed} / ${overallRate30.expected} scheduled`
              : 'No scheduled entries'}
          </div>
        </div>
      </section>

      {activeHabits.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No analytics data yet"
          description="Create at least one habit and log completions to unlock daily, weekly, and monthly consistency charts."
          action={
            <button
              type="button"
              onClick={openQuickAddModal}
              className="bityn-btn-primary rounded-md px-3.5 py-2 text-xs font-medium"
            >
              Create your first habit
            </button>
          }
        />
      ) : (
        <>
          {/* Hero Full-Width Consistency Trend Chart */}
          <section className="bityn-surface-card rounded-2xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Consistency trend
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Completion rate (%) over{' '}
                  {trendTab === 'daily'
                    ? 'the last 14 days'
                    : trendTab === 'weekly'
                      ? 'the last 12 weeks'
                      : 'the last 6 months'}
                </p>
              </div>

              <div
                className="bityn-segmented flex items-center gap-0.5 rounded-xl p-0.5"
                role="tablist"
                aria-label="Statistics timeframe"
              >
                {(['daily', 'weekly', 'monthly'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={trendTab === tab}
                    onClick={() => setTrendTab(tab)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium capitalize ${
                      trendTab === tab
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeTrendData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="bitynRateGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={areaStroke}
                        stopOpacity={isLight ? 0.18 : 0.22}
                      />
                      <stop offset="95%" stopColor={areaStroke} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    minTickGap={24}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: axisColor, fontSize: 11 }}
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
                    formatter={(value, name) => {
                      if (name === 'rate') return [`${value}%`, 'Completion rate'];
                      return [value, 'Completed'];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    stroke={areaStroke}
                    strokeWidth={2}
                    fill="url(#bitynRateGrad)"
                    activeDot={{ r: 3.5, fill: areaStroke }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Bottom Split: Weekday Distribution (5 cols) | Habit Performance Table (7 cols) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Weekday Distribution */}
            <section className="bityn-surface-card min-w-0 rounded-2xl p-5 lg:col-span-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Weekday distribution
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Total completions by day of week
                </p>
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weekdayDistribution}
                    margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)' }}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value) => [value, 'Completions']}
                    />
                    <Bar dataKey="count" fill={barFill} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Individual Habit Breakdown Table */}
            <section className="bityn-surface-card min-w-0 overflow-hidden rounded-2xl lg:col-span-7">
              <div className="border-b border-[var(--border-muted)] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Individual habit performance
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Select any row to open its full 365-day analytics
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-muted)] bg-[var(--bg-surface-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                      <th className="px-4 py-2.5">Habit</th>
                      <th className="px-3 py-2.5 text-right">Streak</th>
                      <th className="px-3 py-2.5 text-right">Best</th>
                      <th className="px-3 py-2.5 text-right">30d Rate</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-muted)]">
                    {habitBreakdown.map(({ habit, stats }) => (
                      <tr
                        key={habit.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Open detailed tracker for ${habit.name}`}
                        onClick={() => openHabitDetail(habit.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openHabitDetail(habit.id);
                          }
                        }}
                        className="cursor-pointer hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: habit.color }}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[var(--text-primary)]">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                {describeSchedule(habit)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                          {stats.streak.current}{' '}
                          <span className="text-[var(--text-muted)]">
                            {formatStreakUnit(stats.streak.current, stats.streak.unit)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {stats.streak.longest}{' '}
                          <span className="text-[var(--text-muted)]">
                            {formatStreakUnit(stats.streak.longest, stats.streak.unit)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${stats.last30DaysRate}%`,
                                  backgroundColor: habit.color,
                                }}
                              />
                            </div>
                            <span className="w-8 font-mono tabular-nums text-[var(--text-primary)]">
                              {stats.last30DaysRate}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {stats.totalCompletions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
