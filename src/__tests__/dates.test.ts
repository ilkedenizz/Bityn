import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  getLocalDateKey,
  getWeekStartKey,
  isFutureDate,
  isHabitScheduledOnDate,
  isValidDateKey,
} from '../utils/dates';
import type { Habit } from '../domain/types';

describe('date utilities', () => {
  it('formats local date keys without UTC offset shifting', () => {
    const lateNightLocal = new Date(2026, 11, 14, 23, 55, 0);
    expect(getLocalDateKey(lateNightLocal)).toBe('2026-12-14');
  });

  it('validates real calendar dates including leap years', () => {
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2025-02-29')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('invalid')).toBe(false);
  });

  it('adds and diffs days accurately across year and month boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
  });

  it('correctly identifies future dates relative to local today', () => {
    expect(isFutureDate('2026-12-15', '2026-12-14')).toBe(true);
    expect(isFutureDate('2026-12-14', '2026-12-14')).toBe(false);
    expect(isFutureDate('2026-12-13', '2026-12-14')).toBe(false);
  });

  it('computes week start for both Monday and Sunday preferences', () => {
    // 2026-12-14 is a Monday
    expect(getWeekStartKey('2026-12-16', 1)).toBe('2026-12-14');
    expect(getWeekStartKey('2026-12-16', 0)).toBe('2026-12-13');
    // Sunday 2026-12-20 belongs to week starting Mon 2026-12-14 when weekStartsOn = 1
    expect(getWeekStartKey('2026-12-20', 1)).toBe('2026-12-14');
  });

  it('respects habit creation date and weekday schedules', () => {
    const habit: Habit = {
      id: 'h1',
      name: 'Gym',
      description: '',
      color: '#39D353',
      schedule: { type: 'weekdays', weekdays: [1, 3, 5] }, // Mon, Wed, Fri
      createdAt: new Date(2026, 11, 10, 9, 0, 0).toISOString(),
      updatedAt: new Date(2026, 11, 10, 9, 0, 0).toISOString(),
    };

    expect(isHabitScheduledOnDate(habit, '2026-12-09')).toBe(false); // before created
    expect(isHabitScheduledOnDate(habit, '2026-12-14')).toBe(true); // Mon
    expect(isHabitScheduledOnDate(habit, '2026-12-15')).toBe(false); // Tue
    expect(isHabitScheduledOnDate(habit, '2026-12-16')).toBe(true); // Wed
  });
});
