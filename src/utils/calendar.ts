import type { CompletionRecord, Habit } from '../domain/types';
import {
  addDays,
  getDateRangeKeys,
  getLocalDateKey,
  getMonthDateKeys,
  getWeekStartKey,
  isFutureDate,
  isHabitScheduledOnDate,
  isValidDateKey,
  parseDateKey,
  toLocalDateKey,
} from './dates';
import {
  calculatePeriodCompletionMetrics,
  computeIntensityLevel,
  getDayCompletionSummary,
  getWeeklyHabitProgressForDate,
} from './analytics';

export interface CalendarDayCell {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  completedCount: number;
  scheduledCount: number;
  completedScheduledCount: number;
  completionRate: number; // 0..100
  intensityLevel: 0 | 1 | 2 | 3 | 4;
  completedHabitIds: string[];
}

export interface MonthlyCalendarData {
  year: number;
  monthIndex: number; // 0..11
  monthLabel: string;
  days: CalendarDayCell[];
  totalCompletions: number;
  monthlyCompletionRate: number;
  expectedScheduledSlots: number;
  completedScheduledSlots: number;
  activeDaysCount: number;
  elapsedDaysInMonth: number;
  averageDailyActivity: number;
  peakDailyCount: number;
  bestDay: {
    date: string;
    completedCount: number;
    completionRate: number;
  } | null;
}

export interface DayHabitClassification {
  completed: Array<{
    habit: Habit;
    record: CompletionRecord;
    scheduled: boolean;
  }>;
  notCompleted: Array<{
    habit: Habit;
    weekProgress?: { count: number; target: number };
  }>;
  notScheduled: Array<{
    habit: Habit;
    beforeCreation: boolean;
    createdDate: string;
    weeklyGoalMet?: boolean;
    weekProgress?: { count: number; target: number };
  }>;
  totalCompleted: number;
  scheduledCount: number;
  completedScheduledCount: number;
  completionRate: number;
}

export function getPreviousMonth(
  year: number,
  monthIndex: number,
): { year: number; monthIndex: number } {
  if (monthIndex <= 0) {
    return { year: year - 1, monthIndex: 11 };
  }
  return { year, monthIndex: monthIndex - 1 };
}

export function getNextMonth(
  year: number,
  monthIndex: number,
): { year: number; monthIndex: number } {
  if (monthIndex >= 11) {
    return { year: year + 1, monthIndex: 0 };
  }
  return { year, monthIndex: monthIndex + 1 };
}

export function formatMonthYearLabel(year: number, monthIndex: number): string {
  const date = new Date(year, monthIndex, 1, 12, 0, 0);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/**
 * Builds the monthly calendar matrix and verified monthly statistics
 * strictly from stored completion records, using centralized period mathematics
 * so weekly-goal habits are prorated accurately instead of penalized 7 days/week.
 */
export function buildMonthlyCalendar(
  habits: Habit[],
  completions: CompletionRecord[],
  options: {
    year: number;
    monthIndex: number;
    weekStartsOn?: 0 | 1;
    todayKey?: string;
    filterHabitId?: string | null;
  },
): MonthlyCalendarData {
  const {
    year,
    monthIndex,
    weekStartsOn = 1,
    todayKey = getLocalDateKey(),
    filterHabitId = null,
  } = options;

  const activeHabits = habits.filter((h) => !h.archived);
  const targetHabits = filterHabitId
    ? activeHabits.filter((h) => h.id === filterHabitId)
    : activeHabits;
  const targetHabitIds = new Set(targetHabits.map((h) => h.id));

  const monthDates = getMonthDateKeys(year, monthIndex);
  const firstOfMonth = monthDates[0];
  const lastOfMonth = monthDates[monthDates.length - 1];

  const gridStart = getWeekStartKey(firstOfMonth, weekStartsOn);
  const lastWeekStart = getWeekStartKey(lastOfMonth, weekStartsOn);
  const gridEnd = addDays(lastWeekStart, 6);
  const allGridDates = getDateRangeKeys(gridStart, gridEnd);

  // Index completions by date for target active habits only (excluding invalid/future dates)
  const byDate = new Map<string, string[]>();
  for (const record of completions) {
    if (!isValidDateKey(record.date)) continue;
    if (isFutureDate(record.date, todayKey)) continue;
    if (!targetHabitIds.has(record.habitId)) continue;
    const list = byDate.get(record.date);
    if (list) {
      if (!list.includes(record.habitId)) list.push(record.habitId);
    } else {
      byDate.set(record.date, [record.habitId]);
    }
  }

  let peakDailyCount = 0;
  const elapsedMonthDates: string[] = [];
  for (const date of monthDates) {
    if (!isFutureDate(date, todayKey)) {
      elapsedMonthDates.push(date);
    }
    const count = byDate.get(date)?.length ?? 0;
    if (count > peakDailyCount) peakDailyCount = count;
  }

  // Centralized monthly rate & expected/completed slots (handles weekly prorating & capping)
  const monthlyMetrics = calculatePeriodCompletionMetrics(
    targetHabits,
    completions,
    elapsedMonthDates,
    { todayKey, weekStartsOn },
  );

  const referenceMax = filterHabitId
    ? 1
    : Math.max(targetHabits.length, peakDailyCount, 1);

  let totalCompletions = 0;
  let activeDaysCount = 0;
  let elapsedDaysInMonth = 0;
  let bestDay: MonthlyCalendarData['bestDay'] = null;

  const days: CalendarDayCell[] = allGridDates.map((date) => {
    const isCurrentMonth = date >= firstOfMonth && date <= lastOfMonth;
    const isFuture = isFutureDate(date, todayKey);
    const isToday = date === todayKey;

    const completedHabitIds = !isFuture ? (byDate.get(date) ?? []) : [];
    const completedCount = completedHabitIds.length;

    const daySummary = !isFuture
      ? getDayCompletionSummary(targetHabits, completions, date, {
          weekStartsOn,
          todayKey,
        })
      : null;

    const scheduledCount = daySummary
      ? daySummary.scheduledHabits.length
      : targetHabits.filter((h) => isHabitScheduledOnDate(h, date)).length;
    const completedScheduledCount = daySummary ? daySummary.completedScheduledCount : 0;

    const completionRate = isFuture
      ? 0
      : scheduledCount > 0
        ? Math.min(100, Math.round((completedScheduledCount / scheduledCount) * 100))
        : completedCount > 0 || (daySummary && daySummary.goalMetWeeklyHabits.length > 0)
          ? 100
          : 0;

    const intensityLevel: 0 | 1 | 2 | 3 | 4 = isFuture
      ? 0
      : filterHabitId
        ? completedCount > 0
          ? 4
          : 0
        : computeIntensityLevel(completedCount, referenceMax);

    if (isCurrentMonth && !isFuture) {
      elapsedDaysInMonth += 1;
      totalCompletions += completedCount;
      if (completedCount > 0) {
        activeDaysCount += 1;
        if (
          !bestDay ||
          completedCount > bestDay.completedCount ||
          (completedCount === bestDay.completedCount &&
            completionRate > bestDay.completionRate)
        ) {
          bestDay = {
            date,
            completedCount,
            completionRate,
          };
        }
      }
    }

    return {
      date,
      dayOfMonth: parseDateKey(date).getDate(),
      isCurrentMonth,
      isToday,
      isFuture,
      completedCount,
      scheduledCount,
      completedScheduledCount,
      completionRate,
      intensityLevel,
      completedHabitIds,
    };
  });

  const averageDailyActivity =
    elapsedDaysInMonth > 0
      ? Number((totalCompletions / elapsedDaysInMonth).toFixed(1))
      : 0;

  return {
    year,
    monthIndex,
    monthLabel: formatMonthYearLabel(year, monthIndex),
    days,
    totalCompletions,
    monthlyCompletionRate: monthlyMetrics.rate,
    expectedScheduledSlots: monthlyMetrics.expected,
    completedScheduledSlots: monthlyMetrics.completed,
    activeDaysCount,
    elapsedDaysInMonth,
    averageDailyActivity,
    peakDailyCount,
    bestDay,
  };
}

/**
 * Classifies all active habits for a specific calendar day into:
 * 1. Completed
 * 2. Not completed (scheduled for that day, or weekly habit whose weekly target is not yet met)
 * 3. Not scheduled (off-schedule weekday, before creation date, or weekly habit whose
 *    weekly goal is already satisfied for that week)
 */
export function classifyDayHabits(
  habits: Habit[],
  completions: CompletionRecord[],
  dateKey: string,
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): DayHabitClassification {
  const activeHabits = habits.filter((h) => !h.archived);
  const future = isFutureDate(dateKey, todayKey);

  const recordByHabit = new Map<string, CompletionRecord>();
  if (!future) {
    for (const c of completions) {
      if (c.date === dateKey) {
        recordByHabit.set(c.habitId, c);
      }
    }
  }

  const completed: DayHabitClassification['completed'] = [];
  const notCompleted: DayHabitClassification['notCompleted'] = [];
  const notScheduled: DayHabitClassification['notScheduled'] = [];

  let scheduledCount = 0;
  let completedScheduledCount = 0;
  let weeklyGoalMetCount = 0;

  for (const habit of activeHabits) {
    const createdDate = toLocalDateKey(habit.createdAt);
    const beforeCreation = dateKey < createdDate;
    const baseScheduled = !beforeCreation && isHabitScheduledOnDate(habit, dateKey);
    const record = recordByHabit.get(habit.id);

    if (habit.schedule.type === 'weekly' && !beforeCreation) {
      const weekProgress = getWeeklyHabitProgressForDate(
        habit,
        completions,
        dateKey,
        weekStartsOn,
        todayKey,
      );

      if (record) {
        scheduledCount += 1;
        completedScheduledCount += 1;
        completed.push({ habit, record, scheduled: true });
      } else if (weekProgress.goalMet) {
        weeklyGoalMetCount += 1;
        notScheduled.push({
          habit,
          beforeCreation: false,
          createdDate,
          weeklyGoalMet: true,
          weekProgress: { count: weekProgress.count, target: weekProgress.target },
        });
      } else {
        scheduledCount += 1;
        notCompleted.push({
          habit,
          weekProgress: { count: weekProgress.count, target: weekProgress.target },
        });
      }
      continue;
    }

    if (baseScheduled) scheduledCount += 1;

    if (record) {
      completed.push({ habit, record, scheduled: baseScheduled });
      if (baseScheduled) completedScheduledCount += 1;
    } else if (baseScheduled) {
      notCompleted.push({ habit });
    } else {
      notScheduled.push({ habit, beforeCreation, createdDate });
    }
  }

  const completionRate =
    scheduledCount > 0
      ? Math.min(100, Math.round((completedScheduledCount / scheduledCount) * 100))
      : completed.length > 0 || weeklyGoalMetCount > 0
        ? 100
        : 0;

  return {
    completed,
    notCompleted,
    notScheduled,
    totalCompleted: completed.length,
    scheduledCount,
    completedScheduledCount,
    completionRate,
  };
}
