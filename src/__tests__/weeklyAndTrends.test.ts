import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import { addDays } from '../utils/dates';
import {
  buildDailyTrendSeries,
  buildMonthlyTrendSeries,
  buildWeekdayDistribution,
  buildWeeklyTrendSeries,
  calculatePeriodCompletionMetrics,
  calculateWindowCompletionRate,
  getDayCompletionSummary,
} from '../utils/analytics';
import { buildMonthlyCalendar, classifyDayHabits } from '../utils/calendar';
import { evaluateAchievements } from '../utils/achievements';
import { calculateOverallStreak } from '../utils/streaks';

function makeHabit(
  id: string,
  schedule: Habit['schedule'],
  createdAt = '2026-11-01T08:00:00.000Z',
  archived = false,
): Habit {
  return {
    id,
    name: `Habit ${id}`,
    description: '',
    color: '#34D399',
    icon: 'Target',
    schedule,
    createdAt,
    updatedAt: createdAt,
    archived,
  };
}

function log(habitId: string, date: string): CompletionRecord {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    completedAt: `${date}T10:00:00.000Z`,
  };
}

describe('C2: weekly-goal habit mathematics across Dashboard, Calendar, Trends & Achievements', () => {
  it('treats remaining days of a satisfied weekly-goal habit as rest days (not due/failed)', () => {
    const daily = makeHabit('daily', { type: 'daily' });
    const gym4x = makeHabit('gym4', { type: 'weekly', weeklyTarget: 4 });

    // Week of Mon 2026-12-14 .. Sun 2026-12-20; today is Fri 2026-12-18.
    // Gym completed Mon, Tue, Wed, Thu (4/4 met!). Daily completed Mon..Fri.
    const completions: CompletionRecord[] = [
      log('daily', '2026-12-14'),
      log('daily', '2026-12-15'),
      log('daily', '2026-12-16'),
      log('daily', '2026-12-17'),
      log('daily', '2026-12-18'),
      log('gym4', '2026-12-14'),
      log('gym4', '2026-12-15'),
      log('gym4', '2026-12-16'),
      log('gym4', '2026-12-17'),
    ];

    // Friday Dec 18: Gym is already 4/4 -> NOT pending/due; Daily is done -> 100% today!
    const fri = getDayCompletionSummary([daily, gym4x], completions, '2026-12-18', {
      weekStartsOn: 1,
      todayKey: '2026-12-18',
    });
    expect(fri.scheduledHabits.map((h) => h.id)).toEqual(['daily']);
    expect(fri.goalMetWeeklyHabits.map((h) => h.id)).toEqual(['gym4']);
    expect(fri.rate).toBe(100);

    // Calendar Daily Inspector classifies gym4 under notScheduled with weeklyGoalMet = true
    const classified = classifyDayHabits(
      [daily, gym4x],
      completions,
      '2026-12-18',
      '2026-12-18',
      1,
    );
    expect(classified.notCompleted).toHaveLength(0);
    expect(classified.notScheduled).toHaveLength(1);
    expect(classified.notScheduled[0].habit.id).toBe('gym4');
    expect(classified.notScheduled[0].weeklyGoalMet).toBe(true);
    expect(classified.notScheduled[0].weekProgress).toEqual({ count: 4, target: 4 });
    expect(classified.completionRate).toBe(100);

    // Daily trend series for Mon..Fri stays 100% on Friday (rest day) too
    const dailyTrend = buildDailyTrendSeries([daily, gym4x], completions, 5, '2026-12-18', 1);
    expect(dailyTrend.every((pt) => pt.rate === 100)).toBe(true);
  });

  it('computes accurate monthly calendar completion rate for weekly targets (1x, 3x, 5x/week) without 7-day penalty', () => {
    // Test across 2 full calendar weeks: Mon 2026-12-07 .. Sun 2026-12-20 (14 days)
    const h1x = makeHabit('w1', { type: 'weekly', weeklyTarget: 1 }, '2026-12-07T00:00:00Z');
    const h3x = makeHabit('w3', { type: 'weekly', weeklyTarget: 3 }, '2026-12-07T00:00:00Z');
    const h5x = makeHabit('w5', { type: 'weekly', weeklyTarget: 5 }, '2026-12-07T00:00:00Z');

    const completions: CompletionRecord[] = [
      // Week 1 (Dec 7-13): exact targets met (1 + 3 + 5 = 9)
      log('w1', '2026-12-08'),
      log('w3', '2026-12-07'),
      log('w3', '2026-12-09'),
      log('w3', '2026-12-11'),
      log('w5', '2026-12-07'),
      log('w5', '2026-12-08'),
      log('w5', '2026-12-09'),
      log('w5', '2026-12-10'),
      log('w5', '2026-12-11'),
      // Week 2 (Dec 14-20): exact targets met (1 + 3 + 5 = 9)
      log('w1', '2026-12-15'),
      log('w3', '2026-12-14'),
      log('w3', '2026-12-16'),
      log('w3', '2026-12-18'),
      log('w5', '2026-12-14'),
      log('w5', '2026-12-15'),
      log('w5', '2026-12-16'),
      log('w5', '2026-12-17'),
      log('w5', '2026-12-18'),
    ];

    const dec = buildMonthlyCalendar([h1x, h3x, h5x], completions, {
      year: 2026,
      monthIndex: 11,
      weekStartsOn: 1,
      todayKey: '2026-12-20',
    });

    expect(dec.expectedScheduledSlots).toBe(18);
    expect(dec.completedScheduledSlots).toBe(18);
    expect(dec.monthlyCompletionRate).toBe(100);
  });

  it('respects weekStartsOn (Sunday vs Monday) and month boundaries (Nov -> Dec -> Jan)', () => {
    // 2026-12-06 is Sunday; 2026-12-07 is Monday.
    // A 1x/week habit completed on Sun Dec 6 satisfies:
    // - Week Nov 30..Dec 6 under Monday start (weekStartsOn = 1) -> Mon Dec 7 is a NEW week (not met!)
    // - Week Dec 6..Dec 12 under Sunday start (weekStartsOn = 0) -> Mon Dec 7 is SAME week (goal met!)
    const weekly1x = makeHabit('w1', { type: 'weekly', weeklyTarget: 1 }, '2026-11-01T00:00:00Z');
    const completions = [log('w1', '2026-12-06')];

    const monUnderMonStart = classifyDayHabits([weekly1x], completions, '2026-12-07', '2026-12-07', 1);
    expect(monUnderMonStart.notCompleted.map((x) => x.habit.id)).toEqual(['w1']);
    expect(monUnderMonStart.notScheduled).toHaveLength(0);

    const monUnderSunStart = classifyDayHabits([weekly1x], completions, '2026-12-07', '2026-12-07', 0);
    expect(monUnderSunStart.notCompleted).toHaveLength(0);
    expect(monUnderSunStart.notScheduled[0].weeklyGoalMet).toBe(true);

    // Month boundary: Dec 2026 -> Jan 2027 (Jan 1 is Friday, partial week of 1 day)
    const janMetrics = calculatePeriodCompletionMetrics(
      [weekly1x],
      [log('w1', '2027-01-01')],
      ['2027-01-01'],
      { todayKey: '2027-01-01', weekStartsOn: 1 },
    );
    expect(janMetrics.rate).toBe(100);
    expect(janMetrics.completed).toBe(1);
    expect(janMetrics.expected).toBe(1);
  });

  it('unlocks Perfect Week when daily habits are 7/7 and weekly habits hit their weekly target (not forced 7/7)', () => {
    const daily = makeHabit('d1', { type: 'daily' }, '2026-12-01T00:00:00Z');
    const gym3x = makeHabit('g3', { type: 'weekly', weeklyTarget: 3 }, '2026-12-01T00:00:00Z');

    // Full week Mon Dec 7 .. Sun Dec 13
    const baseDaily: CompletionRecord[] = Array.from({ length: 7 }, (_, i) =>
      log('d1', addDays('2026-12-07', i)),
    );

    // Case A: Gym done 3/3 (Mon, Wed, Fri) -> Perfect Week UNLOCKED
    const metCompletions = [
      ...baseDaily,
      log('g3', '2026-12-07'),
      log('g3', '2026-12-09'),
      log('g3', '2026-12-11'),
    ];
    const resMet = evaluateAchievements(
      { habits: [daily, gym3x], completions: metCompletions, unlockedAchievements: {} },
      '2026-12-13',
      '2026-12-13T18:00:00Z',
      1,
    );
    expect(resMet.evaluated.find((a) => a.id === 'perfect-week')?.unlocked).toBe(true);

    // Case B: Gym done only 2/3 (Mon, Wed) -> Perfect Week NOT unlocked
    const missedCompletions = [
      ...baseDaily,
      log('g3', '2026-12-07'),
      log('g3', '2026-12-09'),
    ];
    const resMissed = evaluateAchievements(
      { habits: [daily, gym3x], completions: missedCompletions, unlockedAchievements: {} },
      '2026-12-13',
      '2026-12-13T18:00:00Z',
      1,
    );
    expect(resMissed.evaluated.find((a) => a.id === 'perfect-week')?.unlocked).toBe(false);
  });
});

describe('C3: trend consistency, archived habit filtering & <=100% rate capping', () => {
  it('excludes archived habits from weekly/monthly trends, weekday distribution, window rate, and overall streak', () => {
    const activeDaily = makeHabit('active', { type: 'daily' }, '2026-12-07T00:00:00Z', false);
    const archivedDaily = makeHabit('old', { type: 'daily' }, '2026-12-07T00:00:00Z', true);

    // Active habit missed all week; archived habit completed all 7 days
    const completions: CompletionRecord[] = Array.from({ length: 7 }, (_, i) =>
      log('old', addDays('2026-12-07', i)),
    );

    const weekly = buildWeeklyTrendSeries(
      [activeDaily, archivedDaily],
      completions,
      2,
      '2026-12-13',
      1,
    );
    expect(weekly[weekly.length - 1].completed).toBe(0);
    expect(weekly[weekly.length - 1].rate).toBe(0);

    const monthly = buildMonthlyTrendSeries(
      [activeDaily, archivedDaily],
      completions,
      1,
      '2026-12-13',
      1,
    );
    expect(monthly[0].completed).toBe(0);
    expect(monthly[0].activeDays).toBe(0);
    expect(monthly[0].rate).toBe(0);

    const dist = buildWeekdayDistribution(completions, 1, '2026-12-13', [
      activeDaily,
      archivedDaily,
    ]);
    expect(dist.every((d) => d.count === 0)).toBe(true);

    const streak = calculateOverallStreak(completions, '2026-12-13', [
      activeDaily,
      archivedDaily,
    ]);
    expect(streak.current).toBe(0);
    expect(streak.longest).toBe(0);
  });

  it('prevents off-schedule completions and weekly overachievement from inflating rates above 100% or masking misses', () => {
    // Mon/Wed/Fri habit (3 scheduled days in week Dec 7..13) + Daily habit (7 scheduled days)
    const mwf = makeHabit(
      'mwf',
      { type: 'weekdays', weekdays: [1, 3, 5] },
      '2026-12-07T00:00:00Z',
    );
    const daily = makeHabit('daily', { type: 'daily' }, '2026-12-07T00:00:00Z');

    // User misses Mon/Wed/Fri for mwf, logs Tue/Thu/Sat/Sun (4 off-schedule bonus logs),
    // and completes daily only 5/7 days.
    const completions: CompletionRecord[] = [
      log('mwf', '2026-12-08'), // Tue (off-schedule)
      log('mwf', '2026-12-10'), // Thu (off-schedule)
      log('mwf', '2026-12-12'), // Sat (off-schedule)
      log('mwf', '2026-12-13'), // Sun (off-schedule)
      log('daily', '2026-12-07'),
      log('daily', '2026-12-08'),
      log('daily', '2026-12-09'),
      log('daily', '2026-12-10'),
      log('daily', '2026-12-11'),
    ];

    const weekly = buildWeeklyTrendSeries([mwf, daily], completions, 1, '2026-12-13', 1);
    const window7 = calculateWindowCompletionRate([mwf, daily], completions, 7, '2026-12-13', 1);

    // Expected = 3 (mwf) + 7 (daily) = 10; scheduled completed = 0 + 5 = 5 -> 50% (NOT 90%!)
    expect(window7.expected).toBe(10);
    expect(window7.completed).toBe(5);
    expect(window7.rate).toBe(50);
    expect(weekly[0].rate).toBe(50);
    expect(weekly[0].rate).toBeLessThanOrEqual(100);

    // Weekly habit overachievement in Week 1 (7/3) must NOT cover 0/3 in Week 2
    const gym3x = makeHabit('gym3', { type: 'weekly', weeklyTarget: 3 }, '2026-12-07T00:00:00Z');
    const week1All7 = Array.from({ length: 7 }, (_, i) => log('gym3', addDays('2026-12-07', i)));
    const twoWeekWindow = calculateWindowCompletionRate([gym3x], week1All7, 14, '2026-12-20', 1);
    expect(twoWeekWindow.expected).toBe(6);
    expect(twoWeekWindow.completed).toBe(3); // Week 1 capped at 3, Week 2 is 0
    expect(twoWeekWindow.rate).toBe(50);
  });
});
