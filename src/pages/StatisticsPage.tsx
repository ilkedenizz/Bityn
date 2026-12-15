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
import { BarChart3, CheckCircle2, Flame, Percent, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildDailyTrendSeries,
  buildMonthlyTrendSeries,
  buildWeekdayDistribution,
  buildWeeklyTrendSeries,
  calculateHabitStats,
  calculateWindowCompletionRate,
} from '../utils/analytics';
import { calculateOverallStreak, formatStreakUnit } from '../utils/streaks';
import { describeSchedule } from '../utils/dates';
import { StatCard } from '../components/ui/StatCard';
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
    () => calculateOverallStreak(state.completions, todayKey),
    [state.completions, todayKey],
  );

  const overallRate30 = useMemo(
    () => calculateWindowCompletionRate(state.habits, state.completions, 30, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const dailySeries = useMemo(
    () => buildDailyTrendSeries(state.habits, state.completions, 14, todayKey),
    [state.habits, state.completions, todayKey],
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
    () => buildMonthlyTrendSeries(state.habits, state.completions, 6, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const weekdayDistribution = useMemo(
    () =>
      buildWeekdayDistribution(
        state.completions,
        state.preferences.weekStartsOn,
        todayKey,
      ),
    [state.completions, state.preferences.weekStartsOn, todayKey],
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
  const gridColor = isLight ? '#E2E7ED' : '#212832';
  const axisColor = isLight ? '#4B5563' : '#9DA7B3';
  const tooltipBg = isLight ? '#FFFFFF' : '#1C222B';
  const tooltipBorder = isLight ? '#C2CBD6' : '#363F4C';
  const tooltipText = isLight ? '#14191F' : '#F0F6FC';
  const areaStroke = isLight ? '#1F883D' : '#39D353';
  const barFill = isLight ? '#1F883D' : '#2EA043';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[var(--border-muted)] pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Statistics
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Verified consistency telemetry computed exclusively from your stored habit logs.
        </p>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Current streak"
          value={`${overallStreak.current}d`}
          sublabel={overallStreak.activeToday ? 'Active today' : 'Pending today'}
          icon={<Flame className="h-4 w-4 text-[var(--green-bright)]" />}
          accent={overallStreak.current > 0}
        />
        <StatCard
          label="Longest streak"
          value={`${overallStreak.longest}d`}
          sublabel="Best consecutive run"
          icon={<Trophy className="h-4 w-4" />}
        />
        <StatCard
          label="Total completions"
          value={state.completions.length.toLocaleString()}
          sublabel="Verified habit commits"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="30-day completion rate"
          value={`${overallRate30.rate}%`}
          sublabel={
            overallRate30.expected > 0
              ? `${overallRate30.completed} / ${overallRate30.expected} scheduled`
              : 'No scheduled entries'
          }
          icon={<Percent className="h-4 w-4" />}
        />
      </div>

      {activeHabits.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No analytics data yet"
          description="Create at least one habit and log completions to unlock daily, weekly, and monthly consistency charts."
          action={
            <button
              type="button"
              onClick={openQuickAddModal}
              className="rounded-md bg-[var(--green-primary)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--green-active)]"
            >
              Create your first habit
            </button>
          }
        />
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Completion Rate Trend (2 cols) */}
            <section className="min-w-0 lg:col-span-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Consistency trend
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Completion rate (%) over{' '}
                    {trendTab === 'daily'
                      ? 'the last 14 days'
                      : trendTab === 'weekly'
                        ? 'the last 12 weeks'
                        : 'the last 6 months'}
                  </p>
                </div>

                <div
                  className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-0.5"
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
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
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

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={activeTrendData}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="bitynRateGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={areaStroke} stopOpacity={isLight ? 0.25 : 0.35} />
                        <stop offset="95%" stopColor={areaStroke} stopOpacity={0.02} />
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
                      activeDot={{ r: 4, fill: areaStroke }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Day of Week Distribution (1 col) */}
            <section className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Weekday distribution
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Total completions by day of week
                </p>
              </div>

              <div className="h-64 w-full">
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
                      cursor={{ fill: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)' }}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value) => [value, 'Completions']}
                    />
                    <Bar dataKey="count" fill={barFill} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Individual Habit Breakdown Table */}
          <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="border-b border-[var(--border-muted)] px-4 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Individual habit performance
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Schedule-aware streaks and completion rates per habit
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-muted)] text-[11px] text-[var(--text-secondary)]">
                    <th className="px-4 py-2.5 font-medium">Habit</th>
                    <th className="px-4 py-2.5 font-medium">Schedule</th>
                    <th className="px-4 py-2.5 font-medium text-right">Current</th>
                    <th className="px-4 py-2.5 font-medium text-right">Longest</th>
                    <th className="px-4 py-2.5 font-medium text-right">7d Rate</th>
                    <th className="px-4 py-2.5 font-medium text-right">30d Rate</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total</th>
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
                      className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                          <span className="font-medium text-[var(--text-primary)]">
                            {habit.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                        {describeSchedule(habit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {stats.streak.current} {formatStreakUnit(stats.streak.current, stats.streak.unit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {stats.streak.longest} {formatStreakUnit(stats.streak.longest, stats.streak.unit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {stats.last7DaysRate}%
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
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
        </>
      )}
    </div>
  );
}
