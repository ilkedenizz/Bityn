import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import { addDays } from '../utils/dates';
import { evaluateAchievements } from '../utils/achievements';

describe('achievement evaluation', () => {
  it('unlocks First Commit, 7-Day Streak, and Perfect Week automatically from real logs', () => {
    const habit: Habit = {
      id: 'h1',
      name: 'Daily Focus',
      description: '',
      color: '#39D353',
      schedule: { type: 'daily' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const completions: CompletionRecord[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays('2026-12-08', i);
      completions.push({
        id: `h1_${date}`,
        habitId: 'h1',
        date,
        completedAt: `${date}T10:00:00.000Z`,
      });
    }

    const res = evaluateAchievements(
      { habits: [habit], completions, unlockedAchievements: {} },
      '2026-12-14',
      '2026-12-14T12:00:00.000Z',
    );

    const unlockedIds = new Set(res.newlyUnlocked.map((u) => u.id));
    expect(unlockedIds.has('first-commit')).toBe(true);
    expect(unlockedIds.has('streak-7')).toBe(true);
    expect(unlockedIds.has('perfect-week')).toBe(true);
    expect(unlockedIds.has('streak-30')).toBe(false);
    expect(unlockedIds.has('completions-100')).toBe(false);
  });

  it('keeps previously unlocked achievements persisted', () => {
    const res = evaluateAchievements(
      {
        habits: [],
        completions: [],
        unlockedAchievements: {
          'first-commit': { id: 'first-commit', unlockedAt: '2026-12-01T10:00:00.000Z' },
        },
      },
      '2026-12-14',
    );

    const firstCommit = res.evaluated.find((a) => a.id === 'first-commit');
    expect(firstCommit?.unlocked).toBe(true);
    expect(firstCommit?.unlockedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(res.newlyUnlocked).toHaveLength(0);
  });
});
