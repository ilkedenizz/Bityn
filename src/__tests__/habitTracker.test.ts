import { describe, expect, it } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import {
  buildHabitContributionGrid,
  buildHabitDailySeries,
  buildHabitMonthlySeries,
  buildHabitWeeklySeries,
  getHabitAvailableYears,
} from '../utils/analytics';
import { generateHabitColorScale } from '../utils/colors';
import { addDays } from '../utils/dates';
import { parseAndValidateImport } from '../utils/validation';

const habitAlpha: Habit = {
  id: 'hab_alpha',
  name: 'Ship Code',
  description: 'Daily engineering work',
  color: '#39D353',
  icon: 'Code2',
  schedule: { type: 'daily' },
  createdAt: '2025-06-01T00:00:00.000Z',
  updatedAt: '2025-06-01T00:00:00.000Z',
};

const habitBeta: Habit = {
  id: 'hab_beta',
  name: 'Run 5K',
  description: 'Cardio endurance',
  color: '#58A6FF',
  icon: 'Dumbbell',
  schedule: { type: 'daily' },
  createdAt: '2025-06-01T00:00:00.000Z',
  updatedAt: '2025-06-01T00:00:00.000Z',
};

describe('habit-specific independent contribution tracker', () => {
  it('strictly isolates completions so completing one habit never affects another habit graph', () => {
    const completions: CompletionRecord[] = [
      { id: '1', habitId: 'hab_alpha', date: '2026-12-12', completedAt: '2026-12-12T10:00:00Z' },
      { id: '2', habitId: 'hab_alpha', date: '2026-12-13', completedAt: '2026-12-13T10:00:00Z' },
      { id: '3', habitId: 'hab_alpha', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
      { id: '4', habitId: 'hab_beta', date: '2026-12-10', completedAt: '2026-12-10T10:00:00Z' },
    ];

    const alphaGrid = buildHabitContributionGrid(habitAlpha, completions, {
      period: 'rolling',
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    const betaGrid = buildHabitContributionGrid(habitBeta, completions, {
      period: 'rolling',
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });

    expect(alphaGrid.totalCompletions).toBe(3);
    expect(betaGrid.totalCompletions).toBe(1);

    const alphaDays = alphaGrid.weeks.flat().filter((d) => d.isInRange);
    const betaDays = betaGrid.weeks.flat().filter((d) => d.isInRange);

    // Alpha has Dec 14 completed, Beta does not
    expect(alphaDays.find((d) => d.date === '2026-12-14')?.completed).toBe(true);
    expect(betaDays.find((d) => d.date === '2026-12-14')?.completed).toBe(false);

    // Beta has Dec 10 completed, Alpha does not
    expect(betaDays.find((d) => d.date === '2026-12-10')?.completed).toBe(true);
    expect(alphaDays.find((d) => d.date === '2026-12-10')?.completed).toBe(false);
  });

  it('locks future dates and never marks them completed even if a future record exists', () => {
    const completions: CompletionRecord[] = [
      { id: 'f1', habitId: 'hab_alpha', date: '2026-12-20', completedAt: '2026-12-20T10:00:00Z' },
      { id: 'ok', habitId: 'hab_alpha', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
    ];

    const grid = buildHabitContributionGrid(habitAlpha, completions, {
      period: 2026,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });

    const days = grid.weeks.flat().filter((d) => d.isInRange);
    const futureCell = days.find((d) => d.date === '2026-12-20');
    expect(futureCell?.isFuture).toBe(true);
    expect(futureCell?.completed).toBe(false);
    expect(futureCell?.level).toBe(0);
    expect(grid.totalCompletions).toBe(1);
  });

  it('deepens habit intensity levels as consecutive momentum builds', () => {
    const completions: CompletionRecord[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays('2026-12-08', i);
      completions.push({
        id: `m_${date}`,
        habitId: 'hab_alpha',
        date,
        completedAt: `${date}T10:00:00Z`,
      });
    }

    const grid = buildHabitContributionGrid(habitAlpha, completions, {
      period: 'rolling',
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    const days = grid.weeks.flat().filter((d) => d.isInRange);

    const day1 = days.find((d) => d.date === '2026-12-08');
    const day7 = days.find((d) => d.date === '2026-12-14');
    expect(day1?.level).toBe(1);
    expect(day7?.level).toBe(4);
    expect(day7?.rolling7Count).toBe(7);
  });

  it('supports year selection and isolated daily/weekly/monthly habit statistics', () => {
    const completions: CompletionRecord[] = [
      { id: 'y1', habitId: 'hab_alpha', date: '2025-07-04', completedAt: '2025-07-04T10:00:00Z' },
      { id: 'y2', habitId: 'hab_alpha', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
      { id: 'y3', habitId: 'hab_beta', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
    ];

    const years = getHabitAvailableYears(habitAlpha, completions, '2026-12-14');
    expect(years).toContain(2026);
    expect(years).toContain(2025);

    const grid2025 = buildHabitContributionGrid(habitAlpha, completions, {
      period: 2025,
      todayKey: '2026-12-14',
      weekStartsOn: 1,
    });
    expect(grid2025.totalCompletions).toBe(1);

    const daily = buildHabitDailySeries(habitAlpha, completions, 7, '2026-12-14');
    const weekly = buildHabitWeeklySeries(habitAlpha, completions, 4, '2026-12-14', 1);
    const monthly = buildHabitMonthlySeries(habitAlpha, completions, 3, '2026-12-14');

    expect(daily).toHaveLength(7);
    expect(daily[daily.length - 1].completed).toBe(1);
    expect(weekly).toHaveLength(4);
    expect(monthly).toHaveLength(3);
  });

  it('generates valid 5-level hex color scales for each habit color and theme', () => {
    const darkScale = generateHabitColorScale('#58A6FF', 'dark');
    const lightScale = generateHabitColorScale('#58A6FF', 'light');

    expect(darkScale).toHaveLength(5);
    expect(lightScale).toHaveLength(5);
    for (const hex of [...darkScale, ...lightScale]) {
      expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
    expect(darkScale[4].toLowerCase()).toBe('#58a6ff');
  });

  it('preserves legacy stored habits that have no icon field (backward compatibility)', () => {
    const legacyBackup = JSON.stringify({
      version: 1,
      profile: { username: 'legacy_dev', displayName: 'Legacy', bio: '' },
      preferences: { theme: 'dark', graphPalette: 'github', weekStartsOn: 1 },
      habits: [
        {
          id: 'old_hab_1',
          name: 'Legacy Habit',
          description: 'Created before icon field existed',
          color: '#A371F7',
          schedule: { type: 'daily' },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      completions: [
        { id: 'c1', habitId: 'old_hab_1', date: '2026-01-02', completedAt: '2026-01-02T10:00:00Z' },
      ],
    });

    const parsed = parseAndValidateImport(legacyBackup);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.habits).toHaveLength(1);
      expect(parsed.state.habits[0].icon).toBe('Target');
      expect(parsed.state.completions).toHaveLength(1);
    }
  });
});
