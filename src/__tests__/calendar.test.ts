import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import {
  buildMonthlyCalendar,
  classifyDayHabits,
  getNextMonth,
  getPreviousMonth,
} from '../utils/calendar';
import { calculateHabitStreak, calculateOverallStreak } from '../utils/streaks';
import { toLocalDateKey } from '../utils/dates';

const dailyHabit: Habit = {
  id: 'hab_daily',
  name: 'Code',
  description: '',
  color: '#39D353',
  icon: 'Code2',
  schedule: { type: 'daily' },
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
};

const mwfHabit: Habit = {
  id: 'hab_mwf',
  name: 'Gym',
  description: '',
  color: '#58A6FF',
  icon: 'Dumbbell',
  schedule: { type: 'weekdays', weekdays: [1, 3, 5] }, // Mon, Wed, Fri
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
};

describe('calendar & history engine', () => {
  it('handles month transitions across year boundaries and leap years cleanly', () => {
    expect(getPreviousMonth(2026, 0)).toEqual({ year: 2025, monthIndex: 11 });
    expect(getNextMonth(2025, 11)).toEqual({ year: 2026, monthIndex: 0 });
    expect(getNextMonth(2026, 5)).toEqual({ year: 2026, monthIndex: 6 });

    // Leap year Feb 2024 has 29 current-month days; Feb 2025 has 28
    const feb2024 = buildMonthlyCalendar([], [], {
      year: 2024,
      monthIndex: 1,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    expect(feb2024.days.filter((d) => d.isCurrentMonth)).toHaveLength(29);

    const feb2025 = buildMonthlyCalendar([], [], {
      year: 2025,
      monthIndex: 1,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    expect(feb2025.days.filter((d) => d.isCurrentMonth)).toHaveLength(28);
  });

  it('marks today, locks future days, and computes accurate monthly statistics with zero fake data', () => {
    const completions: CompletionRecord[] = [
      { id: '1', habitId: 'hab_daily', date: '2026-12-11', completedAt: '2026-12-11T10:00:00Z' },
      { id: '2', habitId: 'hab_mwf', date: '2026-12-11', completedAt: '2026-12-11T11:00:00Z' },
      { id: '3', habitId: 'hab_daily', date: '2026-12-14', completedAt: '2026-12-14T09:00:00Z' },
      // Future record must be ignored
      { id: 'f', habitId: 'hab_daily', date: '2026-12-20', completedAt: '2026-12-20T09:00:00Z' },
    ];

    const dec = buildMonthlyCalendar([dailyHabit, mwfHabit], completions, {
      year: 2026,
      monthIndex: 11,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });

    expect(dec.totalCompletions).toBe(3);
    expect(dec.activeDaysCount).toBe(2);
    expect(dec.peakDailyCount).toBe(2);
    expect(dec.bestDay?.date).toBe('2026-12-11');
    expect(dec.bestDay?.completedCount).toBe(2);
    expect(dec.days.length % 7).toBe(0);

    const todayCell = dec.days.find((d) => d.date === '2026-12-14');
    expect(todayCell?.isToday).toBe(true);
    expect(todayCell?.isFuture).toBe(false);
    expect(todayCell?.completedCount).toBe(1);

    const futureCell = dec.days.find((d) => d.date === '2026-12-20');
    expect(futureCell?.isFuture).toBe(true);
    expect(futureCell?.completedCount).toBe(0);
    expect(futureCell?.intensityLevel).toBe(0);

    // Empty month (Dec 2025) produces zero completions and null bestDay
    const emptyMonth = buildMonthlyCalendar([dailyHabit, mwfHabit], completions, {
      year: 2025,
      monthIndex: 11,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    expect(emptyMonth.totalCompletions).toBe(0);
    expect(emptyMonth.bestDay).toBeNull();
    expect(emptyMonth.monthlyCompletionRate).toBe(0);
  });

  it('classifies completed, not completed, off-schedule, and pre-creation habits accurately', () => {
    const completions: CompletionRecord[] = [
      { id: '1', habitId: 'hab_mwf', date: '2026-12-09', completedAt: '2026-12-09T12:00:00Z' },
    ];

    // 2026-12-09 is Wednesday:
    // - mwfHabit (created Dec 1, Mon/Wed/Fri) -> completed
    // - dailyHabit (created Dec 10) -> beforeCreation: true in notScheduled!
    const wed = classifyDayHabits([dailyHabit, mwfHabit], completions, '2026-12-09', '2026-12-14');
    expect(wed.completed.map((x) => x.habit.id)).toEqual(['hab_mwf']);
    expect(wed.notCompleted).toHaveLength(0);
    expect(wed.notScheduled).toHaveLength(1);
    expect(wed.notScheduled[0].habit.id).toBe('hab_daily');
    expect(wed.notScheduled[0].beforeCreation).toBe(true);
    expect(wed.notScheduled[0].createdDate).toBe(toLocalDateKey(dailyHabit.createdAt));

    // 2026-12-12 is Saturday:
    // - dailyHabit -> notCompleted (scheduled)
    // - mwfHabit -> notScheduled (beforeCreation: false, simply off-schedule)
    const sat = classifyDayHabits([dailyHabit, mwfHabit], completions, '2026-12-12', '2026-12-14');
    expect(sat.notCompleted.map((x) => x.habit.id)).toEqual(['hab_daily']);
    expect(sat.notScheduled).toHaveLength(1);
    expect(sat.notScheduled[0].habit.id).toBe('hab_mwf');
    expect(sat.notScheduled[0].beforeCreation).toBe(false);
  });

  it('updates streaks and monthly metrics accurately when past completions are added or undone', () => {
    const baseCompletions: CompletionRecord[] = [
      { id: 'c1', habitId: 'hab_daily', date: '2026-12-12', completedAt: '2026-12-12T10:00:00Z' },
      { id: 'c3', habitId: 'hab_daily', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
    ];

    // Before adding Dec 13, streak is 1d
    expect(calculateHabitStreak(dailyHabit, baseCompletions, '2026-12-14').current).toBe(1);
    expect(calculateOverallStreak(baseCompletions, '2026-12-14').current).toBe(1);

    // Manually add past completion for Dec 13 (after createdAt Dec 10)
    const editedCompletions: CompletionRecord[] = [
      ...baseCompletions,
      { id: 'c2', habitId: 'hab_daily', date: '2026-12-13', completedAt: '2026-12-14T15:00:00Z' },
    ];
    expect(calculateHabitStreak(dailyHabit, editedCompletions, '2026-12-14').current).toBe(3);
    expect(calculateOverallStreak(editedCompletions, '2026-12-14').current).toBe(3);

    const cal = buildMonthlyCalendar([dailyHabit], editedCompletions, {
      year: 2026,
      monthIndex: 11,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    expect(cal.totalCompletions).toBe(3);

    // Undo Dec 13 -> returns back to 1d streak
    const afterUndo = editedCompletions.filter((c) => c.date !== '2026-12-13');
    expect(calculateHabitStreak(dailyHabit, afterUndo, '2026-12-14').current).toBe(1);
  });
});
