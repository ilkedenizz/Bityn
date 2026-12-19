import type { CompletionRecord, Habit, HabitStreakResult } from '../domain/types';

/**
 * Formats a streak unit with proper singular/plural grammar (e.g. "1 day" vs "2 days").
 */
export function formatStreakUnit(
  count: number,
  unit: HabitStreakResult['unit'],
): string {
  if (count !== 1) return unit;
  if (unit === 'days') return 'day';
  if (unit === 'sessions') return 'session';
  return 'week';
}
import {
  addDays,
  diffDays,
  getLocalDateKey,
  getWeekday,
  getWeekStartKey,
  isFutureDate,
} from './dates';

/**
 * Calculates the overall user contribution streak:
 * consecutive calendar days with at least 1 valid completion (not in the future).
 * If today has no completions yet, checks from yesterday so an active streak
 * does not drop to 0 mid-day.
 */
export function calculateOverallStreak(
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  habits?: Habit[],
): { current: number; longest: number; activeToday: boolean } {
  const activeHabitIds = habits
    ? new Set(habits.filter((h) => !h.archived).map((h) => h.id))
    : null;

  const uniqueDates = Array.from(
    new Set(
      completions
        .filter((c) => (!activeHabitIds || activeHabitIds.has(c.habitId)) && !isFutureDate(c.date, todayKey))
        .map((c) => c.date),
    ),
  ).sort();

  if (uniqueDates.length === 0) {
    return { current: 0, longest: 0, activeToday: false };
  }

  const dateSet = new Set(uniqueDates);
  const activeToday = dateSet.has(todayKey);

  // Calculate longest streak across all history
  let longest = 1;
  let running = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    if (diffDays(uniqueDates[i - 1], uniqueDates[i]) === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 1;
    }
  }

  // Calculate current streak ending at today or yesterday
  const anchor = activeToday ? todayKey : addDays(todayKey, -1);
  let current = 0;
  if (dateSet.has(anchor)) {
    let cursor = anchor;
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }
  }

  return { current, longest, activeToday };
}

/**
 * Calculates schedule-aware current and longest streaks for an individual habit.
 *
 * - 'daily': consecutive calendar days completed.
 * - 'weekdays': consecutive scheduled weekday occurrences completed (unscheduled days skipped).
 * - 'weekly': consecutive calendar weeks where completions >= weeklyTarget.
 */
export function calculateHabitStreak(
  habit: Habit,
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): HabitStreakResult {
  const validDates = Array.from(
    new Set(
      completions
        .filter((c) => c.habitId === habit.id && !isFutureDate(c.date, todayKey))
        .map((c) => c.date),
    ),
  ).sort();

  if (habit.schedule.type === 'weekly') {
    return calculateWeeklyGoalStreak(habit, validDates, todayKey, weekStartsOn);
  }

  if (habit.schedule.type === 'weekdays') {
    return calculateWeekdaysHabitStreak(habit, validDates, todayKey);
  }

  // Daily schedule
  if (validDates.length === 0) {
    return { current: 0, longest: 0, unit: 'days', label: '0d' };
  }

  const dateSet = new Set(validDates);
  let longest = 1;
  let running = 1;
  for (let i = 1; i < validDates.length; i++) {
    if (diffDays(validDates[i - 1], validDates[i]) === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 1;
    }
  }

  const anchor = dateSet.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let current = 0;
  if (dateSet.has(anchor)) {
    let cursor = anchor;
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }
  }

  return {
    current,
    longest,
    unit: 'days',
    label: `${current}d`,
  };
}

function calculateWeekdaysHabitStreak(
  habit: Habit,
  validDates: string[],
  todayKey: string,
): HabitStreakResult {
  const scheduledWeekdays = new Set(habit.schedule.weekdays ?? []);
  if (scheduledWeekdays.size === 0 || validDates.length === 0) {
    return { current: 0, longest: 0, unit: 'sessions', label: '0' };
  }

  const completedSet = new Set(validDates);
  const firstDate = validDates[0];

  // Walk from firstDate to todayKey checking only scheduled weekdays for longest streak
  let longest = 0;
  let running = 0;
  let cursor = firstDate;
  while (cursor <= todayKey) {
    const weekday = getWeekday(cursor);
    if (scheduledWeekdays.has(weekday)) {
      if (completedSet.has(cursor)) {
        running += 1;
        if (running > longest) longest = running;
      } else if (cursor < todayKey) {
        // Missed a scheduled day before today
        running = 0;
      }
    }
    cursor = addDays(cursor, 1);
  }

  // Walk backwards from todayKey for current streak
  let current = 0;
  let backCursor = todayKey;
  const minCursor = firstDate;
  while (backCursor >= minCursor) {
    const weekday = getWeekday(backCursor);
    if (scheduledWeekdays.has(weekday)) {
      if (completedSet.has(backCursor)) {
        current += 1;
      } else if (backCursor === todayKey) {
        // Today isn't over yet; don't break streak if today is still pending
      } else {
        break;
      }
    }
    backCursor = addDays(backCursor, -1);
  }

  return {
    current,
    longest,
    unit: 'sessions',
    label: `${current}×`,
  };
}

function calculateWeeklyGoalStreak(
  habit: Habit,
  validDates: string[],
  todayKey: string,
  weekStartsOn: 0 | 1,
): HabitStreakResult {
  const target = Math.max(1, Math.min(7, habit.schedule.weeklyTarget ?? 3));
  if (validDates.length === 0) {
    return { current: 0, longest: 0, unit: 'weeks', label: '0w' };
  }

  // Group completion counts by week start date
  const weekCounts = new Map<string, number>();
  for (const date of validDates) {
    const weekStart = getWeekStartKey(date, weekStartsOn);
    weekCounts.set(weekStart, (weekCounts.get(weekStart) ?? 0) + 1);
  }

  const firstWeekStart = getWeekStartKey(validDates[0], weekStartsOn);
  const currentWeekStart = getWeekStartKey(todayKey, weekStartsOn);

  // Longest streak across all weeks
  let longest = 0;
  let running = 0;
  let cursor = firstWeekStart;
  while (cursor <= currentWeekStart) {
    const met = (weekCounts.get(cursor) ?? 0) >= target;
    if (met) {
      running += 1;
      if (running > longest) longest = running;
    } else if (cursor < currentWeekStart) {
      running = 0;
    }
    cursor = addDays(cursor, 7);
  }

  // Current streak walking backwards
  let current = 0;
  const currentWeekMet = (weekCounts.get(currentWeekStart) ?? 0) >= target;
  let backWeek = currentWeekMet ? currentWeekStart : addDays(currentWeekStart, -7);
  while (backWeek >= firstWeekStart) {
    if ((weekCounts.get(backWeek) ?? 0) >= target) {
      current += 1;
      backWeek = addDays(backWeek, -7);
    } else {
      break;
    }
  }

  return {
    current,
    longest,
    unit: 'weeks',
    label: `${current}w`,
  };
}
