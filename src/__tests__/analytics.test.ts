import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import {
  buildContributionGrid,
  computeIntensityLevel,
  getMostConsistentHabit,
} from '../utils/analytics';

const habits: Habit[] = [
  {
    id: 'h1',
    name: 'Code',
    description: '',
    color: '#39D353',
    schedule: { type: 'daily' },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'h2',
    name: 'Read',
    description: '',
    color: '#58A6FF',
    schedule: { type: 'daily' },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('analytics & contribution graph', () => {
  it('computes five intensity levels cleanly from 0 to 4', () => {
    expect(computeIntensityLevel(0, 4)).toBe(0);
    expect(computeIntensityLevel(1, 4)).toBe(1);
    expect(computeIntensityLevel(2, 4)).toBe(2);
    expect(computeIntensityLevel(3, 4)).toBe(3);
    expect(computeIntensityLevel(4, 4)).toBe(4);
  });

  it('builds a 365-day rolling contribution grid with 7 weekday rows per week column', () => {
    const completions: CompletionRecord[] = [
      { id: 'c1', habitId: 'h1', date: '2026-12-14', completedAt: '2026-12-14T10:00:00.000Z' },
      { id: 'c2', habitId: 'h2', date: '2026-12-14', completedAt: '2026-12-14T11:00:00.000Z' },
      { id: 'c3', habitId: 'h1', date: '2026-12-13', completedAt: '2026-12-13T10:00:00.000Z' },
    ];

    const grid = buildContributionGrid(habits, completions, {
      period: 'rolling',
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });

    expect(grid.weeks.length).toBeGreaterThanOrEqual(52);
    expect(grid.weeks.every((col) => col.length === 7)).toBe(true);
    expect(grid.totalContributions).toBe(3);
    expect(grid.activeDays).toBe(2);
    expect(grid.monthLabels.length).toBeGreaterThanOrEqual(11);

    const flatDays = grid.weeks.flat().filter((d) => d.isInRange);
    expect(flatDays.length).toBe(365);

    const todayCell = flatDays.find((d) => d.date === '2026-12-14');
    expect(todayCell?.count).toBe(2);
    expect(todayCell?.isToday).toBe(true);
  });

  it('identifies the most consistent habit from real completions', () => {
    const completions: CompletionRecord[] = [
      { id: '1', habitId: 'h1', date: '2026-12-12', completedAt: '2026-12-12T10:00:00Z' },
      { id: '2', habitId: 'h1', date: '2026-12-13', completedAt: '2026-12-13T10:00:00Z' },
      { id: '3', habitId: 'h1', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
      { id: '4', habitId: 'h2', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
    ];

    const best = getMostConsistentHabit(habits, completions, '2026-12-14', 1);
    expect(best?.habit.id).toBe('h1');
  });
});
