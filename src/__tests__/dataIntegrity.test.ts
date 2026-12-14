import { describe, expect, it, beforeEach } from 'vitest';
import type { CompletionRecord, Habit } from '../domain/types';
import { createDefaultState } from '../domain/constants';
import { IndexedDbStorageAdapter } from '../storage/indexedDbStorage';
import {
  buildContributionGrid,
  buildHabitContributionGrid,
} from '../utils/analytics';
import {
  addDays,
  getLocalDateKey,
  isHabitScheduledOnDate,
  toLocalDateKey,
} from '../utils/dates';
import {
  auditCompletionIntegrity,
  parseAndValidateImport,
} from '../utils/validation';

const TODAY_2026_12_14 = '2026-12-14';

function makeHabit(id: string, name: string, createdAt = '2026-12-14T10:00:00.000Z'): Habit {
  return {
    id,
    name,
    description: '',
    color: '#39D353',
    icon: 'Code2',
    schedule: { type: 'daily' },
    createdAt,
    updatedAt: createdAt,
  };
}

describe('data integrity & December 2025 accuracy', () => {
  const lsStore = new Map<string, string>();

  beforeEach(() => {
    lsStore.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => lsStore.get(k) ?? null,
        setItem: (k: string, v: string) => {
          lsStore.set(k, v);
        },
        removeItem: (k: string) => {
          lsStore.delete(k);
        },
        clear: () => lsStore.clear(),
      },
      configurable: true,
    });
  });

  it('never creates synthetic or past completions when opening the app on 2026-12-14', () => {
    const initial = createDefaultState('2026-12-14T16:00:00.000Z');
    expect(initial.habits).toHaveLength(0);
    expect(initial.completions).toHaveLength(0);

    const habit = makeHabit('hab_1', 'Daily Study', '2025-01-01T09:00:00.000Z');
    // Even if a habit has been scheduled every day since Jan 2025, 0 completions means 0 lit cells
    expect(isHabitScheduledOnDate(habit, '2025-12-20')).toBe(true);

    const habitGrid = buildHabitContributionGrid(habit, [], {
      period: 'rolling',
      todayKey: TODAY_2026_12_14,
      weekStartsOn: 1,
    });
    expect(habitGrid.totalCompletions).toBe(0);
    expect(habitGrid.weeks.flat().every((d) => !d.completed && d.level === 0)).toBe(true);
  });

  it('renders December 2025 completely empty when there are no real 2025-12 completions', () => {
    const habit = makeHabit('hab_1', 'Read', '2025-01-01T08:00:00.000Z');
    // Only a genuine completion today on 2026-12-14
    const completions: CompletionRecord[] = [
      {
        id: 'hab_1_2026-12-14',
        habitId: 'hab_1',
        date: '2026-12-14',
        completedAt: '2026-12-14T16:10:00.000Z',
      },
    ];

    // Check rolling 365d view (2025-12-15 .. 2026-12-14)
    const rollingHabitGrid = buildHabitContributionGrid(habit, completions, {
      period: 'rolling',
      todayKey: TODAY_2026_12_14,
      weekStartsOn: 1,
    });
    const dec2025RollingCells = rollingHabitGrid.weeks
      .flat()
      .filter((d) => d.isInRange && d.date.startsWith('2025-12-'));
    expect(dec2025RollingCells.length).toBeGreaterThan(0);
    expect(dec2025RollingCells.every((d) => !d.completed && d.level === 0)).toBe(true);

    // Month labels clearly tag the year transition and maintain safe spacing so labels never overlap
    expect(rollingHabitGrid.monthLabels[0].label).toBe("Jan '26");
    for (let i = 1; i < rollingHabitGrid.monthLabels.length; i++) {
      const prev = rollingHabitGrid.monthLabels[i - 1];
      const curr = rollingHabitGrid.monthLabels[i];
      const minGap = prev.label.includes("'") ? 4 : 3;
      expect(curr.weekIndex - prev.weekIndex).toBeGreaterThanOrEqual(minGap);
    }

    // Check full 2025 calendar year view
    const year2025HabitGrid = buildHabitContributionGrid(habit, completions, {
      period: 2025,
      todayKey: TODAY_2026_12_14,
      weekStartsOn: 1,
    });
    const dec2025FullCells = year2025HabitGrid.weeks
      .flat()
      .filter((d) => d.isInRange && d.date.startsWith('2025-12-'));
    expect(dec2025FullCells).toHaveLength(31);
    expect(dec2025FullCells.every((d) => !d.completed && d.level === 0)).toBe(true);
    expect(year2025HabitGrid.totalCompletions).toBe(0);

    // Combined graph for 2025 is also completely empty
    const year2025Combined = buildContributionGrid([habit], completions, {
      period: 2025,
      todayKey: TODAY_2026_12_14,
      weekStartsOn: 1,
    });
    expect(year2025Combined.totalContributions).toBe(0);
    expect(year2025Combined.weeks.flat().every((d) => d.count === 0 && d.level === 0)).toBe(true);
  });

  it('isolates completions strictly by habitId across multiple habits', () => {
    const habitA = makeHabit('hab_a', 'Code');
    const habitB = makeHabit('hab_b', 'Run');
    const completions: CompletionRecord[] = [
      { id: 'c1', habitId: 'hab_a', date: '2026-12-14', completedAt: '2026-12-14T16:00:00Z' },
    ];

    const gridA = buildHabitContributionGrid(habitA, completions, {
      period: 'rolling',
      todayKey: TODAY_2026_12_14,
    });
    const gridB = buildHabitContributionGrid(habitB, completions, {
      period: 'rolling',
      todayKey: TODAY_2026_12_14,
    });

    expect(gridA.totalCompletions).toBe(1);
    expect(gridB.totalCompletions).toBe(0);
    expect(gridB.weeks.flat().every((d) => !d.completed && d.level === 0)).toBe(true);
  });

  it('never generates completions on reload/hydration or year switching', async () => {
    const adapter = new IndexedDbStorageAdapter();
    const state = createDefaultState('2026-12-14T10:00:00.000Z');
    const habit = makeHabit('hab_1', 'Meditate');
    state.habits.push(habit);

    await adapter.save(state);
    const reloaded = await adapter.load();
    expect(reloaded).not.toBeNull();

    const validated = parseAndValidateImport(JSON.stringify(reloaded));
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    expect(validated.state.completions).toHaveLength(0);

    // Switch across rolling, 2026, 2025, 2024 multiple times
    const snapshots = (['rolling', 2026, 2025, 2024, 'rolling'] as const).map((period) =>
      buildHabitContributionGrid(habit, validated.state.completions, {
        period,
        todayKey: TODAY_2026_12_14,
      }),
    );

    expect(validated.state.completions).toHaveLength(0);
    expect(snapshots.every((g) => g.totalCompletions === 0)).toBe(true);
  });

  it('prevents UTC vs local timezone day shifts on date keys and timestamps', () => {
    // Date-only YYYY-MM-DD strings must never shift across midnight in any timezone
    expect(toLocalDateKey('2026-01-01')).toBe('2026-01-01');
    expect(toLocalDateKey('2025-12-31')).toBe('2025-12-31');

    // Local late-night and early-morning Dates must stay on their local calendar day
    const justAfterMidnight = new Date(2026, 11, 14, 0, 1, 0);
    const justBeforeMidnight = new Date(2026, 11, 14, 23, 59, 59);
    expect(getLocalDateKey(justAfterMidnight)).toBe('2026-12-14');
    expect(getLocalDateKey(justBeforeMidnight)).toBe('2026-12-14');

    // Adding/subtracting across DST and year transitions preserves exact calendar dates
    expect(addDays('2026-12-14', -364)).toBe('2025-12-15');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
  });

  it('preserves existing IndexedDB records and audits suspicious pre-creation logs without deleting them', async () => {
    const adapter = new IndexedDbStorageAdapter();
    const legacyState = {
      version: 1,
      profile: {
        username: 'builder',
        displayName: 'Builder',
        bio: '',
        joinedAt: '2026-12-14T10:00:00.000Z',
      },
      preferences: {
        theme: 'dark' as const,
        graphPalette: 'github' as const,
        weekStartsOn: 1 as const,
        compactMode: false,
      },
      habits: [
        {
          id: 'hab_legacy',
          name: 'Legacy Habit',
          description: '',
          color: '#39D353',
          schedule: { type: 'daily' as const },
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      ],
      completions: [
        {
          id: 'hab_legacy_2026-12-14',
          habitId: 'hab_legacy',
          date: '2026-12-14',
          completedAt: '2026-12-14T12:00:00.000Z',
        },
        {
          id: 'hab_legacy_2025-12-20',
          habitId: 'hab_legacy',
          date: '2025-12-20',
          completedAt: '2026-12-14T12:05:00.000Z',
        },
      ],
      unlockedAchievements: {},
    };

    await adapter.save(legacyState);
    const loaded = await adapter.load();
    expect(loaded).not.toBeNull();

    const parsed = parseAndValidateImport(JSON.stringify(loaded));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Both existing records are preserved without silent deletion
    expect(parsed.state.completions).toHaveLength(2);

    // Audit surfaces the 2025-12-20 pre-creation record transparently while leaving real 2026-12-14 clean
    const anomalies = auditCompletionIntegrity(
      parsed.state.habits,
      parsed.state.completions,
      TODAY_2026_12_14,
    );
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0].record.date).toBe('2025-12-20');
    expect(anomalies[0].reason).toBe('before_habit_created');
  });
});
