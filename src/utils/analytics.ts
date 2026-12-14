import type {
  CompletionRecord,
  ContributionDay,
  Habit,
  HabitStats,
  WeekdayIndex,
} from '../domain/types';
import { MONTH_SHORT_NAMES, WEEKDAY_LABELS } from '../domain/constants';
import {
  addDays,
  diffDays,
  getDateRangeKeys,
  getLocalDateKey,
  getMonthDateKeys,
  getWeekday,
  getWeekDates,
  getWeekStartKey,
  isFutureDate,
  isHabitScheduledOnDate,
  isValidDateKey,
  parseDateKey,
  toLocalDateKey,
} from './dates';
import { calculateHabitStreak } from './streaks';

export type GraphPeriod = 'rolling' | number; // 'rolling' = last 365 days, number = specific calendar year

export interface ContributionGrid {
  weeks: ContributionDay[][];
  monthLabels: Array<{ weekIndex: number; label: string }>;
  totalContributions: number;
  activeDays: number;
  startDate: string;
  endDate: string;
  maxDailyCount: number;
}

/**
 * Computes intensity level 0..4 from completion count and reference scale.
 */
export function computeIntensityLevel(
  count: number,
  referenceMax: number,
): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  const denom = Math.max(referenceMax, 4);
  const ratio = count / denom;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/**
 * Builds the 7-row GitHub-style contribution graph matrix for either
 * the rolling last 365 days or a specific calendar year.
 */
export function buildContributionGrid(
  habits: Habit[],
  completions: CompletionRecord[],
  options: {
    period: GraphPeriod;
    weekStartsOn?: 0 | 1;
    todayKey?: string;
    filterHabitId?: string | null;
  },
): ContributionGrid {
  const {
    period,
    weekStartsOn = 0,
    todayKey = getLocalDateKey(),
    filterHabitId = null,
  } = options;

  const activeHabits = habits.filter((h) => !h.archived);
  const filteredHabits = filterHabitId
    ? activeHabits.filter((h) => h.id === filterHabitId)
    : activeHabits;
  const validHabitIds = new Set(filteredHabits.map((h) => h.id));

  let rangeStart: string;
  let rangeEnd: string;

  if (period === 'rolling') {
    rangeEnd = todayKey;
    rangeStart = addDays(todayKey, -364);
  } else {
    rangeStart = `${period}-01-01`;
    rangeEnd = `${period}-12-31`;
  }

  // Align grid to complete week columns
  const gridStart = getWeekStartKey(rangeStart, weekStartsOn);
  const endWeekStart = getWeekStartKey(rangeEnd, weekStartsOn);
  const gridEnd = addDays(endWeekStart, 6);

  // Map date -> completed habit IDs (strictly active valid habits and non-future valid dates)
  const byDate = new Map<string, string[]>();
  for (const record of completions) {
    if (!isValidDateKey(record.date)) continue;
    if (isFutureDate(record.date, todayKey)) continue;
    if (!validHabitIds.has(record.habitId)) continue;
    const existing = byDate.get(record.date);
    if (existing) {
      if (!existing.includes(record.habitId)) existing.push(record.habitId);
    } else {
      byDate.set(record.date, [record.habitId]);
    }
  }

  const allDates = getDateRangeKeys(gridStart, gridEnd);

  // Determine dynamic reference scale for intensity
  let maxDailyCount = 0;
  for (const date of allDates) {
    if (date < rangeStart || date > rangeEnd) continue;
    const count = byDate.get(date)?.length ?? 0;
    if (count > maxDailyCount) maxDailyCount = count;
  }

  const referenceMax = filterHabitId
    ? 1
    : Math.max(filteredHabits.length, maxDailyCount, 1);

  const weeks: ContributionDay[][] = [];
  let totalContributions = 0;
  let activeDays = 0;

  for (let i = 0; i < allDates.length; i += 7) {
    const weekSlice = allDates.slice(i, i + 7);
    const column: ContributionDay[] = weekSlice.map((date) => {
      const isInRange = date >= rangeStart && date <= rangeEnd;
      const completedHabitIds = isInRange ? (byDate.get(date) ?? []) : [];
      const count = completedHabitIds.length;
      const scheduledCount = isInRange
        ? filteredHabits.filter((h) => validHabitIds.has(h.id) && isHabitScheduledOnDate(h, date)).length
        : 0;

      if (isInRange && count > 0) {
        totalContributions += count;
        activeDays += 1;
      }

      const level: 0 | 1 | 2 | 3 | 4 = filterHabitId
        ? count > 0
          ? 4
          : 0
        : computeIntensityLevel(count, referenceMax);

      return {
        date,
        count,
        scheduledCount,
        level: isInRange ? level : 0,
        completedHabitIds,
        isFuture: isFutureDate(date, todayKey),
        isToday: date === todayKey,
        isInRange,
      };
    });
    weeks.push(column);
  }

  // Compute month labels aligned to the week column where a new month begins.
  // When a rolling range spans two years, tag year transitions (e.g. "Dec '25", "Jan '26")
  // so identical month names in consecutive years are never confused.
  const spansMultipleYears = rangeStart.slice(0, 4) !== rangeEnd.slice(0, 4);
  const monthLabels: Array<{ weekIndex: number; label: string }> = [];
  let lastMonth = -1;
  let lastYear = -1;
  let lastLabelWeek = -3;

  weeks.forEach((week, weekIndex) => {
    const firstOfMonth = week.find((d) => d.isInRange && d.date.endsWith('-01'));
    const anchor = firstOfMonth ?? (weekIndex === 0 ? week.find((d) => d.isInRange) : undefined);
    if (!anchor) return;
    const parsed = parseDateKey(anchor.date);
    const monthIdx = parsed.getMonth();
    const yr = parsed.getFullYear();
    if ((monthIdx !== lastMonth || yr !== lastYear) && weekIndex - lastLabelWeek >= 2) {
      const showShortYear =
        spansMultipleYears && (monthLabels.length === 0 || (lastYear !== -1 && yr !== lastYear));
      const label = showShortYear
        ? `${MONTH_SHORT_NAMES[monthIdx]} '${String(yr).slice(2)}`
        : MONTH_SHORT_NAMES[monthIdx];
      monthLabels.push({ weekIndex, label });
      lastMonth = monthIdx;
      lastYear = yr;
      lastLabelWeek = weekIndex;
    }
  });

  return {
    weeks,
    monthLabels,
    totalContributions,
    activeDays,
    startDate: rangeStart,
    endDate: rangeEnd,
    maxDailyCount,
  };
}

export interface HabitContributionDay {
  date: string; // YYYY-MM-DD
  completed: boolean;
  scheduled: boolean;
  /** 0 = empty, 1..4 = habit-specific momentum/consistency intensity */
  level: 0 | 1 | 2 | 3 | 4;
  /** Trailing 7-day completion count for this habit on this date */
  rolling7Count: number;
  isFuture: boolean;
  isToday: boolean;
  isInRange: boolean;
}

export interface HabitContributionGrid {
  habitId: string;
  weeks: HabitContributionDay[][];
  monthLabels: Array<{ weekIndex: number; label: string }>;
  totalCompletions: number;
  startDate: string;
  endDate: string;
}

/**
 * Builds an independent contribution graph strictly isolated to a single habit.
 * Completions belonging to other habits are completely ignored.
 * Intensity levels (1..4) reflect this habit's own trailing 7-day consistency
 * on each completed day so color tones deepen with momentum.
 */
export function buildHabitContributionGrid(
  habit: Habit,
  completions: CompletionRecord[],
  options: {
    period: GraphPeriod;
    rollingDays?: number;
    weekStartsOn?: 0 | 1;
    todayKey?: string;
  },
): HabitContributionGrid {
  const {
    period,
    rollingDays = 365,
    weekStartsOn = 1,
    todayKey = getLocalDateKey(),
  } = options;

  let rangeStart: string;
  let rangeEnd: string;

  if (period === 'rolling') {
    rangeEnd = todayKey;
    rangeStart = addDays(todayKey, -(rollingDays - 1));
  } else {
    rangeStart = `${period}-01-01`;
    rangeEnd = `${period}-12-31`;
  }

  const gridStart = getWeekStartKey(rangeStart, weekStartsOn);
  const endWeekStart = getWeekStartKey(rangeEnd, weekStartsOn);
  const gridEnd = addDays(endWeekStart, 6);

  // Strictly isolate completion dates for this habitId only, excluding invalid & future dates
  const completedDates = new Set<string>();
  for (const c of completions) {
    if (c.habitId !== habit.id) continue;
    if (!isValidDateKey(c.date)) continue;
    if (isFutureDate(c.date, todayKey)) continue;
    completedDates.add(c.date);
  }

  const allDates = getDateRangeKeys(gridStart, gridEnd);
  const weeks: HabitContributionDay[][] = [];
  let totalCompletions = 0;

  for (let i = 0; i < allDates.length; i += 7) {
    const weekSlice = allDates.slice(i, i + 7);
    const column: HabitContributionDay[] = weekSlice.map((date) => {
      const isInRange = date >= rangeStart && date <= rangeEnd;
      const isFuture = isFutureDate(date, todayKey);
      const completed = isInRange && !isFuture && completedDates.has(date);
      const scheduled = isInRange && isHabitScheduledOnDate(habit, date);

      let rolling7Count = 0;
      let level: 0 | 1 | 2 | 3 | 4 = 0;

      if (completed) {
        totalCompletions += 1;
        // Count how many times THIS habit was completed in the 7-day window ending on `date`
        for (let offset = 0; offset < 7; offset++) {
          if (completedDates.has(addDays(date, -offset))) {
            rolling7Count += 1;
          }
        }
        // Normalize against habit's weekly target or 7 days
        const denom =
          habit.schedule.type === 'weekly'
            ? Math.max(1, habit.schedule.weeklyTarget ?? 3)
            : habit.schedule.type === 'weekdays'
              ? Math.max(1, habit.schedule.weekdays?.length ?? 5)
              : 7;

        const ratio = rolling7Count / denom;
        if (rolling7Count <= 1 && ratio < 0.35) level = 1;
        else if (ratio < 0.55) level = 2;
        else if (ratio < 0.85) level = 3;
        else level = 4;
      }

      return {
        date,
        completed,
        scheduled,
        level,
        rolling7Count,
        isFuture,
        isToday: date === todayKey,
        isInRange,
      };
    });
    weeks.push(column);
  }

  const spansMultipleYears = rangeStart.slice(0, 4) !== rangeEnd.slice(0, 4);
  const monthLabels: Array<{ weekIndex: number; label: string }> = [];
  let lastMonth = -1;
  let lastYear = -1;
  let lastLabelWeek = -3;

  weeks.forEach((week, weekIndex) => {
    const firstOfMonth = week.find((d) => d.isInRange && d.date.endsWith('-01'));
    const anchor = firstOfMonth ?? (weekIndex === 0 ? week.find((d) => d.isInRange) : undefined);
    if (!anchor) return;
    const parsed = parseDateKey(anchor.date);
    const monthIdx = parsed.getMonth();
    const yr = parsed.getFullYear();
    if ((monthIdx !== lastMonth || yr !== lastYear) && weekIndex - lastLabelWeek >= 2) {
      const showShortYear =
        spansMultipleYears && (monthLabels.length === 0 || (lastYear !== -1 && yr !== lastYear));
      const label = showShortYear
        ? `${MONTH_SHORT_NAMES[monthIdx]} '${String(yr).slice(2)}`
        : MONTH_SHORT_NAMES[monthIdx];
      monthLabels.push({ weekIndex, label });
      lastMonth = monthIdx;
      lastYear = yr;
      lastLabelWeek = weekIndex;
    }
  });

  return {
    habitId: habit.id,
    weeks,
    monthLabels,
    totalCompletions,
    startDate: rangeStart,
    endDate: rangeEnd,
  };
}

/**
 * Computes selectable years specifically for a single habit.
 */
export function getHabitAvailableYears(
  habit: Habit,
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
): number[] {
  const currentYear = Number(todayKey.slice(0, 4));
  const years = new Set<number>([currentYear, currentYear - 1]);
  const createdYear = Number(toLocalDateKey(habit.createdAt).slice(0, 4));
  if (!Number.isNaN(createdYear) && createdYear >= 2000 && createdYear <= currentYear) {
    years.add(createdYear);
  }
  for (const c of completions) {
    if (c.habitId !== habit.id) continue;
    const yr = Number(c.date.slice(0, 4));
    if (!Number.isNaN(yr) && yr >= 2000 && yr <= currentYear) {
      years.add(yr);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Habit-specific daily, weekly, and monthly trend series strictly isolated to one habit.
 */
export function buildHabitDailySeries(
  habit: Habit,
  completions: CompletionRecord[],
  days: number = 14,
  todayKey: string = getLocalDateKey(),
) {
  const habitCompletions = completions.filter((c) => c.habitId === habit.id);
  return buildDailyTrendSeries([habit], habitCompletions, days, todayKey);
}

export function buildHabitWeeklySeries(
  habit: Habit,
  completions: CompletionRecord[],
  weeksCount: number = 12,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
) {
  const habitCompletions = completions.filter((c) => c.habitId === habit.id);
  return buildWeeklyTrendSeries([habit], habitCompletions, weeksCount, todayKey, weekStartsOn);
}

export function buildHabitMonthlySeries(
  habit: Habit,
  completions: CompletionRecord[],
  monthsCount: number = 6,
  todayKey: string = getLocalDateKey(),
) {
  const habitCompletions = completions.filter((c) => c.habitId === habit.id);
  return buildMonthlyTrendSeries([habit], habitCompletions, monthsCount, todayKey);
}

/**
 * Computes available selectable years from completions + current year.
 */
export function getAvailableYears(
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
): number[] {
  const currentYear = Number(todayKey.slice(0, 4));
  const years = new Set<number>([currentYear, currentYear - 1]);
  for (const c of completions) {
    const yr = Number(c.date.slice(0, 4));
    if (!Number.isNaN(yr) && yr >= 2000 && yr <= currentYear) {
      years.add(yr);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Calculates how many scheduled habit slots existed on a date, and how many were completed.
 */
export function getDayCompletionSummary(
  habits: Habit[],
  completions: CompletionRecord[],
  dateKey: string,
): {
  scheduledHabits: Habit[];
  completedHabitIds: Set<string>;
  completedScheduledCount: number;
  totalCompletions: number;
  rate: number;
} {
  const activeHabits = habits.filter((h) => !h.archived);
  const scheduledHabits = activeHabits.filter((h) => isHabitScheduledOnDate(h, dateKey));
  const completedHabitIds = new Set(
    completions.filter((c) => c.date === dateKey).map((c) => c.habitId),
  );
  const completedScheduledCount = scheduledHabits.filter((h) =>
    completedHabitIds.has(h.id),
  ).length;

  const rate =
    scheduledHabits.length > 0
      ? Math.round((completedScheduledCount / scheduledHabits.length) * 100)
      : 0;

  return {
    scheduledHabits,
    completedHabitIds,
    completedScheduledCount,
    totalCompletions: completedHabitIds.size,
    rate,
  };
}

/**
 * Computes completion rate for a rolling window of N days ending on todayKey.
 * Handles daily, weekdays, and weekly-goal habits accurately.
 */
export function calculateWindowCompletionRate(
  habits: Habit[],
  completions: CompletionRecord[],
  days: number,
  todayKey: string = getLocalDateKey(),
): { completed: number; expected: number; rate: number } {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0) {
    return { completed: 0, expected: 0, rate: 0 };
  }

  const startKey = addDays(todayKey, -(days - 1));
  const dateKeys = getDateRangeKeys(startKey, todayKey);
  const completionLookup = new Set(
    completions
      .filter((c) => c.date >= startKey && c.date <= todayKey)
      .map((c) => `${c.habitId}::${c.date}`),
  );

  let expected = 0;
  let completed = 0;

  for (const habit of activeHabits) {
    const createdKey = toLocalDateKey(habit.createdAt);
    const activeDates = dateKeys.filter((d) => d >= createdKey);
    if (activeDates.length === 0) continue;

    if (habit.schedule.type === 'weekly') {
      const targetPerWeek = habit.schedule.weeklyTarget ?? 3;
      const proratedExpected = Math.max(
        1,
        Math.round((activeDates.length / 7) * targetPerWeek),
      );
      const habitCompleted = activeDates.filter((d) =>
        completionLookup.has(`${habit.id}::${d}`),
      ).length;
      expected += proratedExpected;
      completed += Math.min(habitCompleted, proratedExpected);
    } else {
      for (const date of activeDates) {
        if (isHabitScheduledOnDate(habit, date)) {
          expected += 1;
          if (completionLookup.has(`${habit.id}::${date}`)) {
            completed += 1;
          }
        }
      }
    }
  }

  const rate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
  return { completed, expected, rate };
}

/**
 * Computes comprehensive individual statistics for a single habit.
 */
export function calculateHabitStats(
  habit: Habit,
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): HabitStats {
  const habitCompletions = completions.filter(
    (c) => c.habitId === habit.id && !isFutureDate(c.date, todayKey),
  );
  const streak = calculateHabitStreak(habit, completions, todayKey, weekStartsOn);

  const last7 = calculateWindowCompletionRate([habit], completions, 7, todayKey);
  const last30 = calculateWindowCompletionRate([habit], completions, 30, todayKey);

  const createdKey = getLocalDateKey(new Date(habit.createdAt));
  const daysSinceCreated = Math.max(1, diffDays(createdKey, todayKey) + 1);
  const overall = calculateWindowCompletionRate(
    [habit],
    completions,
    Math.min(daysSinceCreated, 365),
    todayKey,
  );

  const weekDates = getWeekDates(todayKey, weekStartsOn);
  const weekSet = new Set(weekDates);
  const thisWeekCount = habitCompletions.filter((c) => weekSet.has(c.date)).length;
  const thisWeekTarget =
    habit.schedule.type === 'weekly'
      ? (habit.schedule.weeklyTarget ?? 3)
      : habit.schedule.type === 'weekdays'
        ? (habit.schedule.weekdays?.length ?? 0)
        : 7;

  return {
    habitId: habit.id,
    totalCompletions: habitCompletions.length,
    streak,
    last7DaysRate: last7.rate,
    last30DaysRate: last30.rate,
    overallRate: overall.rate,
    thisWeekCount,
    thisWeekTarget,
  };
}

/**
 * Daily trend points over the last N days for Recharts visualization.
 */
export function buildDailyTrendSeries(
  habits: Habit[],
  completions: CompletionRecord[],
  days: number = 14,
  todayKey: string = getLocalDateKey(),
): Array<{
  date: string;
  label: string;
  completed: number;
  scheduled: number;
  rate: number;
}> {
  const startKey = addDays(todayKey, -(days - 1));
  const keys = getDateRangeKeys(startKey, todayKey);
  return keys.map((date) => {
    const summary = getDayCompletionSummary(habits, completions, date);
    const parsed = parseDateKey(date);
    return {
      date,
      label: `${MONTH_SHORT_NAMES[parsed.getMonth()]} ${parsed.getDate()}`,
      completed: summary.totalCompletions,
      scheduled: summary.scheduledHabits.length,
      rate: summary.rate,
    };
  });
}

/**
 * Weekly trend points over the last N weeks.
 */
export function buildWeeklyTrendSeries(
  habits: Habit[],
  completions: CompletionRecord[],
  weeksCount: number = 12,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): Array<{
  weekStart: string;
  label: string;
  completed: number;
  rate: number;
}> {
  const currentWeekStart = getWeekStartKey(todayKey, weekStartsOn);
  const series = [];

  for (let i = weeksCount - 1; i >= 0; i--) {
    const start = addDays(currentWeekStart, -i * 7);
    const end = addDays(start, 6);
    const effectiveEnd = end > todayKey ? todayKey : end;
    const weekDays = getDateRangeKeys(start, effectiveEnd);

    const weekCompletions = completions.filter(
      (c) => c.date >= start && c.date <= effectiveEnd,
    );

    const activeHabits = habits.filter((h) => !h.archived);
    let expected = 0;
    for (const habit of activeHabits) {
      const createdKey = toLocalDateKey(habit.createdAt);
      const activeDaysInWeek = weekDays.filter((d) => d >= createdKey);
      if (activeDaysInWeek.length === 0) continue;
      if (habit.schedule.type === 'weekly') {
        expected += Math.min(habit.schedule.weeklyTarget ?? 3, activeDaysInWeek.length);
      } else {
        expected += activeDaysInWeek.filter((d) => isHabitScheduledOnDate(habit, d)).length;
      }
    }

    const completed = weekCompletions.length;
    const rate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
    const parsed = parseDateKey(start);

    series.push({
      weekStart: start,
      label: `${MONTH_SHORT_NAMES[parsed.getMonth()]} ${parsed.getDate()}`,
      completed,
      rate,
    });
  }

  return series;
}

/**
 * Monthly summary for the last N months.
 */
export function buildMonthlyTrendSeries(
  habits: Habit[],
  completions: CompletionRecord[],
  monthsCount: number = 6,
  todayKey: string = getLocalDateKey(),
): Array<{
  monthKey: string;
  label: string;
  completed: number;
  activeDays: number;
  rate: number;
}> {
  const today = parseDateKey(todayKey);
  const series = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1, 12, 0, 0);
    const year = d.getFullYear();
    const month = d.getMonth();
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const allMonthDates = getMonthDateKeys(year, month).filter((k) => k <= todayKey);
    const monthCompletions = completions.filter(
      (c) => c.date.startsWith(monthKey) && !isFutureDate(c.date, todayKey),
    );
    const activeDays = new Set(monthCompletions.map((c) => c.date)).size;

    const activeHabits = habits.filter((h) => !h.archived);
    let expected = 0;
    for (const habit of activeHabits) {
      const createdKey = toLocalDateKey(habit.createdAt);
      const validDates = allMonthDates.filter((k) => k >= createdKey);
      if (validDates.length === 0) continue;
      if (habit.schedule.type === 'weekly') {
        expected += Math.max(
          1,
          Math.round((validDates.length / 7) * (habit.schedule.weeklyTarget ?? 3)),
        );
      } else {
        expected += validDates.filter((k) => isHabitScheduledOnDate(habit, k)).length;
      }
    }

    const rate =
      expected > 0 ? Math.min(100, Math.round((monthCompletions.length / expected) * 100)) : 0;

    series.push({
      monthKey,
      label: `${MONTH_SHORT_NAMES[month]} '${String(year).slice(2)}`,
      completed: monthCompletions.length,
      activeDays,
      rate,
    });
  }

  return series;
}

/**
 * Distribution of completions by day of week (Mon..Sun or Sun..Sat).
 */
export function buildWeekdayDistribution(
  completions: CompletionRecord[],
  weekStartsOn: 0 | 1 = 1,
  todayKey: string = getLocalDateKey(),
): Array<{ weekday: WeekdayIndex; label: string; count: number }> {
  const counts = new Map<WeekdayIndex, number>([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
    [6, 0],
  ]);

  for (const record of completions) {
    if (isFutureDate(record.date, todayKey)) continue;
    const wd = getWeekday(record.date);
    counts.set(wd, (counts.get(wd) ?? 0) + 1);
  }

  const order: WeekdayIndex[] =
    weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];

  return order.map((wd) => ({
    weekday: wd,
    label: WEEKDAY_LABELS[wd].short,
    count: counts.get(wd) ?? 0,
  }));
}

/**
 * Finds the user's most consistent habit based on overall rate & completions.
 */
export function getMostConsistentHabit(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): { habit: Habit; stats: HabitStats } | null {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0) return null;

  const evaluated = activeHabits
    .map((habit) => ({
      habit,
      stats: calculateHabitStats(habit, completions, todayKey, weekStartsOn),
    }))
    .filter((entry) => entry.stats.totalCompletions > 0);

  if (evaluated.length === 0) return null;

  evaluated.sort((a, b) => {
    if (b.stats.overallRate !== a.stats.overallRate) {
      return b.stats.overallRate - a.stats.overallRate;
    }
    return b.stats.totalCompletions - a.stats.totalCompletions;
  });

  return evaluated[0];
}
