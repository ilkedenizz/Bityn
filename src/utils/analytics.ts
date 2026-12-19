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

export interface WeeklyHabitProgress {
  count: number;
  target: number;
  goalMet: boolean;
  weekStart: string;
  weekEnd: string;
}

export interface PeriodCompletionMetrics {
  /** Scheduled/goal-capped completions (always 0 <= completed <= expected) */
  completed: number;
  /** Expected scheduled/prorated goal slots across active habits */
  expected: number;
  /** Raw deduplicated completions across active habits in the period (for volume display) */
  rawCompleted: number;
  /** Completion rate percentage strictly bounded in 0..100 */
  rate: number;
}

/**
 * Counts verified, non-future completion records strictly belonging to active (non-archived) habits.
 */
export function countActiveCompletions(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
): number {
  const activeHabitIds = new Set(habits.filter((h) => !h.archived).map((h) => h.id));
  const seen = new Set<string>();
  for (const c of completions) {
    if (!activeHabitIds.has(c.habitId)) continue;
    if (!isValidDateKey(c.date) || isFutureDate(c.date, todayKey)) continue;
    seen.add(`${c.habitId}::${c.date}`);
  }
  return seen.size;
}

/**
 * Computes a weekly-goal habit's completion progress within the calendar week
 * containing `dateKey` (respecting `weekStartsOn` and excluding future/pre-creation dates).
 */
export function getWeeklyHabitProgressForDate(
  habit: Habit,
  completions: CompletionRecord[],
  dateKey: string,
  weekStartsOn: 0 | 1 = 1,
  todayKey: string = getLocalDateKey(),
): WeeklyHabitProgress {
  const target = Math.max(1, Math.min(7, habit.schedule.weeklyTarget ?? 3));
  const weekStart = getWeekStartKey(dateKey, weekStartsOn);
  const weekEnd = addDays(weekStart, 6);
  const effectiveEnd = weekEnd > todayKey ? todayKey : weekEnd;
  const createdKey = toLocalDateKey(habit.createdAt);

  const uniqueDates = new Set<string>();
  for (const c of completions) {
    if (c.habitId !== habit.id) continue;
    if (!isValidDateKey(c.date)) continue;
    if (c.date < weekStart || c.date > effectiveEnd) continue;
    if (c.date < createdKey) continue;
    uniqueDates.add(c.date);
  }

  const count = uniqueDates.size;
  return {
    count,
    target,
    goalMet: count >= target,
    weekStart,
    weekEnd,
  };
}

/**
 * Returns true if `habit` is a weekly-goal habit whose weekly target is already satisfied
 * in the calendar week containing `dateKey`.
 */
export function isWeeklyHabitGoalMetForDate(
  habit: Habit,
  completions: CompletionRecord[],
  dateKey: string,
  weekStartsOn: 0 | 1 = 1,
  todayKey: string = getLocalDateKey(),
): boolean {
  if (habit.schedule.type !== 'weekly') return false;
  return getWeeklyHabitProgressForDate(habit, completions, dateKey, weekStartsOn, todayKey).goalMet;
}

/**
 * Centralized single-source-of-truth period completion calculator.
 *
 * Guarantees:
 * - Strictly excludes archived habits and unknown habitIds from both numerator & denominator.
 * - Excludes future dates (> todayKey) and pre-creation dates (< habit.createdAt).
 * - Deduplicates completions strictly by (habitId, date).
 * - For `daily` & `weekdays`: counts only scheduled-day completions so off-schedule bonus logs
 *   never inflate adherence rates or mask missed scheduled days.
 * - For `weekly`: evaluates per calendar-week slice (respecting `weekStartsOn`), prorating
 *   partial weeks cleanly and capping each week slice at its expected target so overachievement
 *   in one week or habit never masks misses elsewhere.
 * - Rate is strictly bounded in 0..100.
 */
export function calculatePeriodCompletionMetrics(
  habits: Habit[],
  completions: CompletionRecord[],
  dateKeys: string[],
  options: {
    todayKey?: string;
    weekStartsOn?: 0 | 1;
  } = {},
): PeriodCompletionMetrics {
  const { todayKey = getLocalDateKey(), weekStartsOn = 1 } = options;
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0 || dateKeys.length === 0) {
    return { completed: 0, expected: 0, rawCompleted: 0, rate: 0 };
  }

  const elapsedDates = Array.from(
    new Set(dateKeys.filter((d) => isValidDateKey(d) && !isFutureDate(d, todayKey))),
  ).sort();

  if (elapsedDates.length === 0) {
    return { completed: 0, expected: 0, rawCompleted: 0, rate: 0 };
  }

  const minDate = elapsedDates[0];
  const maxDate = elapsedDates[elapsedDates.length - 1];
  const elapsedDateSet = new Set(elapsedDates);
  const activeHabitMap = new Map(activeHabits.map((h) => [h.id, h]));

  // Deduplicate active-habit completions within elapsedDates (non-future & >= createdAt)
  const completionLookup = new Set<string>();
  let rawCompleted = 0;

  for (const c of completions) {
    const habit = activeHabitMap.get(c.habitId);
    if (!habit) continue;
    if (!isValidDateKey(c.date) || c.date < minDate || c.date > maxDate) continue;
    if (!elapsedDateSet.has(c.date)) continue;
    const createdKey = toLocalDateKey(habit.createdAt);
    if (c.date < createdKey) continue;

    const pair = `${c.habitId}::${c.date}`;
    if (completionLookup.has(pair)) continue;
    completionLookup.add(pair);
    rawCompleted += 1;
  }

  let expected = 0;
  let completed = 0;

  for (const habit of activeHabits) {
    const createdKey = toLocalDateKey(habit.createdAt);
    const activeDates = elapsedDates.filter((d) => d >= createdKey);
    if (activeDates.length === 0) continue;

    if (habit.schedule.type === 'weekly') {
      const targetPerWeek = Math.max(1, Math.min(7, habit.schedule.weeklyTarget ?? 3));

      // Group active dates by calendar week (respecting weekStartsOn)
      const weekBuckets = new Map<string, string[]>();
      for (const date of activeDates) {
        const ws = getWeekStartKey(date, weekStartsOn);
        const list = weekBuckets.get(ws);
        if (list) list.push(date);
        else weekBuckets.set(ws, [date]);
      }

      for (const [weekStart, bucketDates] of weekBuckets.entries()) {
        const bucketCompleted = bucketDates.filter((d) =>
          completionLookup.has(`${habit.id}::${d}`),
        ).length;

        let bucketExpected: number;
        let bucketCredited: number;

        if (bucketDates.length >= 7) {
          bucketExpected = targetPerWeek;
          bucketCredited = Math.min(bucketCompleted, bucketExpected);
        } else {
          // Prorate partial week (month/year boundary, in-progress week, or mid-week creation)
          bucketExpected = Math.min(
            bucketDates.length,
            Math.round((bucketDates.length / 7) * targetPerWeek),
          );
          if (bucketExpected === 0 && bucketCompleted > 0) {
            bucketExpected = Math.min(bucketDates.length, bucketCompleted);
          }

          // Check the full calendar week across month/year boundaries so a user who
          // satisfied their weekly goal across Dec 29..Jan 4 is never penalized in Dec or Jan!
          const fullWeekProgress = getWeeklyHabitProgressForDate(
            habit,
            completions,
            weekStart,
            weekStartsOn,
            todayKey,
          );
          const weekEnd = addDays(weekStart, 6);
          const isBoundarySlice = weekEnd <= todayKey && createdKey <= weekStart;

          if (fullWeekProgress.goalMet) {
            bucketCredited = bucketExpected;
          } else if (isBoundarySlice && bucketExpected > 0) {
            bucketCredited = Math.min(
              bucketExpected,
              Math.max(
                bucketCompleted,
                Math.round((fullWeekProgress.count / targetPerWeek) * bucketExpected),
              ),
            );
          } else {
            bucketCredited = Math.min(bucketCompleted, bucketExpected);
          }
        }

        expected += bucketExpected;
        completed += bucketCredited;
      }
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

  const rate =
    expected > 0 ? Math.min(100, Math.max(0, Math.round((completed / expected) * 100))) : 0;

  return { completed, expected, rawCompleted, rate };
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

  const gridStart = getWeekStartKey(rangeStart, weekStartsOn);
  const endWeekStart = getWeekStartKey(rangeEnd, weekStartsOn);
  const gridEnd = addDays(endWeekStart, 6);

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

  const monthLabels = computeMonthLabels(weeks, rangeStart, rangeEnd);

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
  level: 0 | 1 | 2 | 3 | 4;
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

function computeMonthLabels(
  weeks: Array<Array<{ date: string; isInRange: boolean }>>,
  rangeStart: string,
  rangeEnd: string,
): Array<{ weekIndex: number; label: string }> {
  const spansMultipleYears = rangeStart.slice(0, 4) !== rangeEnd.slice(0, 4);
  const monthLabels: Array<{ weekIndex: number; label: string }> = [];

  const week0HasFirst =
    weeks[0]?.some((d) => d.isInRange && d.date.endsWith('-01')) ?? false;
  const firstNextMonthWeek = weeks.findIndex(
    (w, idx) => idx > 0 && w.some((d) => d.isInRange && d.date.endsWith('-01')),
  );
  const skipPartialWeek0 =
    !week0HasFirst && firstNextMonthWeek > 0 && firstNextMonthWeek < 4;

  let lastMonth = -1;
  let lastYear = -1;
  let lastLabelWeek = -5;
  let lastWasShortYear = false;

  weeks.forEach((week, weekIndex) => {
    const firstOfMonth = week.find((d) => d.isInRange && d.date.endsWith('-01'));
    const anchor =
      firstOfMonth ??
      (weekIndex === 0 && !skipPartialWeek0
        ? week.find((d) => d.isInRange)
        : undefined);
    if (!anchor) return;
    const parsed = parseDateKey(anchor.date);
    const monthIdx = parsed.getMonth();
    const yr = parsed.getFullYear();
    const minGap = lastWasShortYear ? 4 : 3;

    if ((monthIdx !== lastMonth || yr !== lastYear) && weekIndex - lastLabelWeek >= minGap) {
      const showShortYear =
        spansMultipleYears && (monthLabels.length === 0 || (lastYear !== -1 && yr !== lastYear));
      const label = showShortYear
        ? `${MONTH_SHORT_NAMES[monthIdx]} '${String(yr).slice(2)}`
        : MONTH_SHORT_NAMES[monthIdx];
      monthLabels.push({ weekIndex, label });
      lastMonth = monthIdx;
      lastYear = yr;
      lastLabelWeek = weekIndex;
      lastWasShortYear = showShortYear;
    }
  });

  return monthLabels;
}

/**
 * Builds an independent contribution graph strictly isolated to a single habit.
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
        for (let offset = 0; offset < 7; offset++) {
          if (completedDates.has(addDays(date, -offset))) {
            rolling7Count += 1;
          }
        }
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

  const monthLabels = computeMonthLabels(weeks, rangeStart, rangeEnd);

  return {
    habitId: habit.id,
    weeks,
    monthLabels,
    totalCompletions,
    startDate: rangeStart,
    endDate: rangeEnd,
  };
}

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

export function buildHabitDailySeries(
  habit: Habit,
  completions: CompletionRecord[],
  days: number = 14,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
) {
  const habitCompletions = completions.filter((c) => c.habitId === habit.id);
  return buildDailyTrendSeries([habit], habitCompletions, days, todayKey, weekStartsOn);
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
  weekStartsOn: 0 | 1 = 1,
) {
  const habitCompletions = completions.filter((c) => c.habitId === habit.id);
  return buildMonthlyTrendSeries([habit], habitCompletions, monthsCount, todayKey, weekStartsOn);
}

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
 * Calculates daily habit completion summary with weekly-goal awareness:
 * - Excludes archived habits from both numerator and denominator.
 * - For a `weekly` habit whose weekly target is ALREADY met in `dateKey`'s calendar week
 *   and that was not logged on `dateKey`, classifies it as a satisfied rest day
 *   (`goalMetWeeklyHabits`) so the user is never penalized on rest days.
 */
export function getDayCompletionSummary(
  habits: Habit[],
  completions: CompletionRecord[],
  dateKey: string,
  options: {
    weekStartsOn?: 0 | 1;
    todayKey?: string;
  } = {},
): {
  scheduledHabits: Habit[];
  goalMetWeeklyHabits: Habit[];
  completedHabitIds: Set<string>;
  completedScheduledCount: number;
  totalCompletions: number;
  rate: number;
} {
  const weekStartsOn = options.weekStartsOn ?? 1;
  const effectiveTodayKey =
    options.todayKey ??
    (() => {
      const localToday = getLocalDateKey();
      return dateKey > localToday ? dateKey : localToday;
    })();

  const activeHabits = habits.filter((h) => !h.archived);
  const activeHabitIds = new Set(activeHabits.map((h) => h.id));

  const completedHabitIds = new Set(
    completions
      .filter(
        (c) =>
          c.date === dateKey &&
          activeHabitIds.has(c.habitId) &&
          !isFutureDate(c.date, effectiveTodayKey),
      )
      .map((c) => c.habitId),
  );

  const scheduledHabits: Habit[] = [];
  const goalMetWeeklyHabits: Habit[] = [];

  for (const habit of activeHabits) {
    if (!isHabitScheduledOnDate(habit, dateKey)) continue;

    if (habit.schedule.type === 'weekly') {
      const doneOnDate = completedHabitIds.has(habit.id);
      if (doneOnDate) {
        scheduledHabits.push(habit);
      } else {
        const progress = getWeeklyHabitProgressForDate(
          habit,
          completions,
          dateKey,
          weekStartsOn,
          effectiveTodayKey,
        );
        if (progress.goalMet) {
          goalMetWeeklyHabits.push(habit);
        } else {
          scheduledHabits.push(habit);
        }
      }
    } else {
      scheduledHabits.push(habit);
    }
  }

  const completedScheduledCount = scheduledHabits.filter((h) =>
    completedHabitIds.has(h.id),
  ).length;

  const rate =
    scheduledHabits.length > 0
      ? Math.min(100, Math.round((completedScheduledCount / scheduledHabits.length) * 100))
      : goalMetWeeklyHabits.length > 0
        ? 100
        : 0;

  return {
    scheduledHabits,
    goalMetWeeklyHabits,
    completedHabitIds,
    completedScheduledCount,
    totalCompletions: completedHabitIds.size,
    rate,
  };
}

/**
 * Computes completion rate for a rolling window of N days ending on todayKey.
 * Delegates to the centralized `calculatePeriodCompletionMetrics`.
 */
export function calculateWindowCompletionRate(
  habits: Habit[],
  completions: CompletionRecord[],
  days: number,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): { completed: number; expected: number; rate: number } {
  const startKey = addDays(todayKey, -(days - 1));
  const dateKeys = getDateRangeKeys(startKey, todayKey);
  const metrics = calculatePeriodCompletionMetrics(habits, completions, dateKeys, {
    todayKey,
    weekStartsOn,
  });
  return {
    completed: metrics.completed,
    expected: metrics.expected,
    rate: metrics.rate,
  };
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

  const last7 = calculateWindowCompletionRate([habit], completions, 7, todayKey, weekStartsOn);
  const last30 = calculateWindowCompletionRate([habit], completions, 30, todayKey, weekStartsOn);

  const createdKey = toLocalDateKey(habit.createdAt);
  const daysSinceCreated = Math.max(1, diffDays(createdKey, todayKey) + 1);
  const overall = calculateWindowCompletionRate(
    [habit],
    completions,
    Math.min(daysSinceCreated, 365),
    todayKey,
    weekStartsOn,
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
 * Respects weekly-goal rest days so goal-met weekly habits don't drag down daily rate.
 */
export function buildDailyTrendSeries(
  habits: Habit[],
  completions: CompletionRecord[],
  days: number = 14,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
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
    const summary = getDayCompletionSummary(habits, completions, date, {
      weekStartsOn,
      todayKey,
    });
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
 * Uses the centralized `calculatePeriodCompletionMetrics` so archived/off-schedule
 * completions cannot inflate rates and rates never exceed 100%.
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

    const metrics = calculatePeriodCompletionMetrics(habits, completions, weekDays, {
      todayKey,
      weekStartsOn,
    });

    const parsed = parseDateKey(start);

    series.push({
      weekStart: start,
      label: `${MONTH_SHORT_NAMES[parsed.getMonth()]} ${parsed.getDate()}`,
      completed: metrics.rawCompleted,
      rate: metrics.rate,
    });
  }

  return series;
}

/**
 * Monthly summary for the last N months.
 * Uses the centralized `calculatePeriodCompletionMetrics` for consistent numerator/denominator
 * across archived, weekly, weekdays, and daily habits.
 */
export function buildMonthlyTrendSeries(
  habits: Habit[],
  completions: CompletionRecord[],
  monthsCount: number = 6,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): Array<{
  monthKey: string;
  label: string;
  completed: number;
  activeDays: number;
  rate: number;
}> {
  const today = parseDateKey(todayKey);
  const activeHabitIds = new Set(habits.filter((h) => !h.archived).map((h) => h.id));
  const series = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1, 12, 0, 0);
    const year = d.getFullYear();
    const month = d.getMonth();
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const allMonthDates = getMonthDateKeys(year, month).filter((k) => k <= todayKey);

    const metrics = calculatePeriodCompletionMetrics(habits, completions, allMonthDates, {
      todayKey,
      weekStartsOn,
    });

    const activeDaySet = new Set<string>();
    for (const c of completions) {
      if (!activeHabitIds.has(c.habitId)) continue;
      if (c.date.startsWith(monthKey) && !isFutureDate(c.date, todayKey)) {
        activeDaySet.add(c.date);
      }
    }

    series.push({
      monthKey,
      label: `${MONTH_SHORT_NAMES[month]} '${String(year).slice(2)}`,
      completed: metrics.rawCompleted,
      activeDays: activeDaySet.size,
      rate: metrics.rate,
    });
  }

  return series;
}

/**
 * Distribution of completions by day of week (Mon..Sun or Sun..Sat).
 * When `habits` is provided, strictly filters out archived/unknown habit completions.
 */
export function buildWeekdayDistribution(
  completions: CompletionRecord[],
  weekStartsOn: 0 | 1 = 1,
  todayKey: string = getLocalDateKey(),
  habits?: Habit[],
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

  const activeHabitIds = habits
    ? new Set(habits.filter((h) => !h.archived).map((h) => h.id))
    : null;

  for (const record of completions) {
    if (!isValidDateKey(record.date)) continue;
    if (isFutureDate(record.date, todayKey)) continue;
    if (activeHabitIds && !activeHabitIds.has(record.habitId)) continue;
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
