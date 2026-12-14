import type { Habit, WeekdayIndex } from '../domain/types';

/**
 * Formats a Date object as a local YYYY-MM-DD key without UTC shifting.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date anchored at 12:00:00
 * to avoid DST midnight boundary shifts when doing calendar arithmetic.
 */
export function parseDateKey(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid date key: "${dateKey}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error(`Calendar date does not exist: "${dateKey}".`);
  }
  return date;
}

export function isValidDateKey(dateKey: string): boolean {
  try {
    parseDateKey(dateKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely converts either a YYYY-MM-DD date key or an ISO timestamp string
 * into a local calendar YYYY-MM-DD key without UTC date-only midnight shifts.
 */
export function toLocalDateKey(value: string): string {
  if (isValidDateKey(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return getLocalDateKey();
  }
  return getLocalDateKey(parsed);
}

export function addDays(dateKey: string, delta: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + delta);
  return getLocalDateKey(date);
}

export function diffDays(startKey: string, endKey: string): number {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((utcEnd - utcStart) / 86_400_000);
}

export function getWeekday(dateKey: string): WeekdayIndex {
  return parseDateKey(dateKey).getDay() as WeekdayIndex;
}

/**
 * Returns true if dateKey is strictly after todayKey (local calendar day).
 */
export function isFutureDate(dateKey: string, todayKey: string = getLocalDateKey()): boolean {
  return dateKey > todayKey;
}

/**
 * Returns the YYYY-MM-DD key for the start of the week containing dateKey.
 */
export function getWeekStartKey(dateKey: string, weekStartsOn: 0 | 1 = 1): string {
  const weekday = getWeekday(dateKey);
  const offset = (weekday - weekStartsOn + 7) % 7;
  return addDays(dateKey, -offset);
}

export function getWeekDates(dateKey: string, weekStartsOn: 0 | 1 = 1): string[] {
  const start = getWeekStartKey(dateKey, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthDateKeys(year: number, monthIndex: number): string[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const keys: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    keys.push(
      `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    );
  }
  return keys;
}

export function getDateRangeKeys(startKey: string, endKey: string): string[] {
  if (startKey > endKey) return [];
  const total = diffDays(startKey, endKey) + 1;
  return Array.from({ length: total }, (_, idx) => addDays(startKey, idx));
}

/**
 * Checks whether a habit is explicitly scheduled on a given local date.
 * Note: Weekly-goal habits can be completed on any day of the week, so
 * they appear as actionable every day while their completion target is weekly.
 */
export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (habit.archived) return false;
  const createdKey = toLocalDateKey(habit.createdAt);
  if (dateKey < createdKey) return false;

  if (habit.schedule.type === 'daily') return true;
  if (habit.schedule.type === 'weekly') return true;
  if (habit.schedule.type === 'weekdays') {
    const weekday = getWeekday(dateKey);
    return (habit.schedule.weekdays ?? []).includes(weekday);
  }
  return true;
}

/**
 * Checks whether a habit is scheduled on a specific weekday regardless of createdAt.
 */
export function isHabitScheduledOnWeekday(habit: Habit, weekday: WeekdayIndex): boolean {
  if (habit.schedule.type === 'weekdays') {
    return (habit.schedule.weekdays ?? []).includes(weekday);
  }
  return true;
}

export function formatReadableDate(
  dateKey: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  },
): string {
  return parseDateKey(dateKey).toLocaleDateString('en-US', options);
}

export function formatShortDate(dateKey: string): string {
  return formatReadableDate(dateKey, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeAgo(isoTimestamp: string, now: Date = new Date()): string {
  const then = new Date(isoTimestamp);
  const diffSec = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 5) return 'Late night build';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function describeSchedule(habit: Habit): string {
  if (habit.schedule.type === 'daily') return 'Every day';
  if (habit.schedule.type === 'weekly') {
    const target = habit.schedule.weeklyTarget ?? 3;
    return `${target}× / week`;
  }
  const days = [...(habit.schedule.weekdays ?? [])].sort((a, b) => a - b);
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && days.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (days.length === 2 && days.join(',') === '0,6') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days.map((d) => names[d]).join(', ');
}
