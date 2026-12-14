import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import { calculateHabitStreak, calculateOverallStreak } from '../utils/streaks';

function makeCompletion(habitId: string, date: string): CompletionRecord {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    completedAt: `${date}T12:00:00.000Z`,
  };
}

describe('streak calculations', () => {
  it('computes overall current and longest streaks accurately and ignores future dates', () => {
    const completions = [
      makeCompletion('h1', '2026-12-01'),
      makeCompletion('h1', '2026-12-02'),
      makeCompletion('h1', '2026-12-03'),
      makeCompletion('h1', '2026-12-04'),
      makeCompletion('h1', '2026-12-05'),
      // gap on Dec 6..11
      makeCompletion('h1', '2026-12-12'),
      makeCompletion('h2', '2026-12-13'),
      makeCompletion('h1', '2026-12-14'),
      // future date should be ignored
      makeCompletion('h1', '2026-12-15'),
    ];

    const res = calculateOverallStreak(completions, '2026-12-14');
    expect(res.current).toBe(3);
    expect(res.longest).toBe(5);
    expect(res.activeToday).toBe(true);
  });

  it('preserves active streak if today is not yet completed but yesterday was', () => {
    const completions = [
      makeCompletion('h1', '2026-12-12'),
      makeCompletion('h1', '2026-12-13'),
    ];

    const res = calculateOverallStreak(completions, '2026-12-14');
    expect(res.current).toBe(2);
    expect(res.activeToday).toBe(false);
  });

  it('computes weekday-scheduled habit streaks without breaking on unscheduled days', () => {
    const mwfHabit: Habit = {
      id: 'mwf',
      name: 'Strength Training',
      description: '',
      color: '#39D353',
      schedule: { type: 'weekdays', weekdays: [1, 3, 5] }, // Mon, Wed, Fri
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    };

    // Mon Dec 7, Wed Dec 9, Fri Dec 11, Mon Dec 14
    const completions = [
      makeCompletion('mwf', '2026-12-07'),
      makeCompletion('mwf', '2026-12-09'),
      makeCompletion('mwf', '2026-12-11'),
      makeCompletion('mwf', '2026-12-14'),
    ];

    const streak = calculateHabitStreak(mwfHabit, completions, '2026-12-14');
    expect(streak.current).toBe(4);
    expect(streak.longest).toBe(4);
    expect(streak.unit).toBe('sessions');
  });

  it('computes weekly-goal habit streaks in consecutive qualifying weeks', () => {
    const weeklyHabit: Habit = {
      id: 'wk',
      name: 'Write technical notes',
      description: '',
      color: '#58A6FF',
      schedule: { type: 'weekly', weeklyTarget: 2 },
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    };

    // Week of Nov 30 (2 done), Week of Dec 7 (2 done), current week Dec 14 (1 done so far)
    const completions = [
      makeCompletion('wk', '2026-11-30'),
      makeCompletion('wk', '2026-12-02'),
      makeCompletion('wk', '2026-12-08'),
      makeCompletion('wk', '2026-12-10'),
      makeCompletion('wk', '2026-12-14'),
    ];

    const streak = calculateHabitStreak(weeklyHabit, completions, '2026-12-14', 1);
    expect(streak.current).toBe(2);
    expect(streak.longest).toBe(2);
    expect(streak.unit).toBe('weeks');
  });
});
