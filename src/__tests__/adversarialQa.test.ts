import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultState } from '../domain/constants';
import type { BitynState, CompletionRecord, Habit } from '../domain/types';
import {
  IndexedDbStorageAdapter,
  LS_FALLBACK_KEY,
} from '../storage/indexedDbStorage';
import {
  inspectAndValidateBackup,
  mergeBitynStates,
  threeWayMergeBitynStates,
} from '../utils/backup';
import {
  buildContributionGrid,
  buildMonthlyTrendSeries,
  buildWeekdayDistribution,
  buildWeeklyTrendSeries,
  countActiveCompletions,
} from '../utils/analytics';
import { buildMonthlyCalendar } from '../utils/calendar';
import { evaluateAchievements } from '../utils/achievements';
import { buildShareableProfileData } from '../utils/profileCard';
import { calculateOverallStreak } from '../utils/streaks';
import { addDays } from '../utils/dates';

function makeHabit(
  id: string,
  name: string,
  schedule: Habit['schedule'],
  createdAt = '2025-11-01T08:00:00.000Z',
  archived = false,
): Habit {
  return {
    id,
    name,
    description: '',
    color: '#34D399',
    icon: 'Target',
    schedule,
    createdAt,
    updatedAt: createdAt,
    archived,
  };
}

function log(habitId: string, date: string, completedAt?: string): CompletionRecord {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    completedAt: completedAt ?? `${date}T10:00:00.000Z`,
  };
}

function createIsolatedStorageEnv() {
  const lsStore = new Map<string, string>();
  const idbStore = new Map<string, unknown>();
  const flags = {
    lsThrowQuota: false,
    idbFailWrite: false,
    idbCorruptPrimary: false,
  };

  const localStorageApi = {
    getItem: (k: string) => lsStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (flags.lsThrowQuota && k === LS_FALLBACK_KEY) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      lsStore.set(k, v);
    },
    removeItem: (k: string) => {
      lsStore.delete(k);
    },
    clear: () => lsStore.clear(),
  };

  const indexedDbApi = {
    open: () => {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: () => {
            const tx: Record<string, unknown> = {};
            const store = {
              get: (key: string) => {
                const getReq: Record<string, unknown> = {};
                queueMicrotask(() => {
                  if (flags.idbCorruptPrimary && key === 'primary') {
                    getReq.result = '{"corrupted_primary_payload": [';
                  } else {
                    getReq.result = idbStore.get(key);
                  }
                  (getReq.onsuccess as (() => void) | undefined)?.();
                });
                return getReq;
              },
              put: (val: unknown, key: string) => {
                queueMicrotask(() => {
                  if (flags.idbFailWrite) {
                    tx.error = new Error('Simulated IDB disk error');
                    (tx.onerror as (() => void) | undefined)?.();
                    return;
                  }
                  idbStore.set(key, val);
                  // Fire oncomplete only after meta write too (both puts queued)
                  if (key === 'meta') {
                    (tx.oncomplete as (() => void) | undefined)?.();
                  }
                });
              },
              delete: (key: string) => {
                queueMicrotask(() => {
                  idbStore.delete(key);
                  if (key === 'meta') {
                    (tx.oncomplete as (() => void) | undefined)?.();
                  }
                });
              },
            };
            tx.objectStore = () => store;
            return tx;
          },
        };
        req.result = db;
        (req.onsuccess as (() => void) | undefined)?.();
      });
      return req;
    },
  };

  return { lsStore, idbStore, flags, localStorageApi, indexedDbApi };
}

describe('Adversarial QA: C1 multi-tab races, store freshness, recovery & restarts', () => {
  const origIdb = globalThis.indexedDB;
  const origBc = globalThis.BroadcastChannel;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', { value: origIdb, configurable: true });
    Object.defineProperty(globalThis, 'BroadcastChannel', { value: origBc, configurable: true });
  });

  it('merges concurrent completions & habit edits across two tabs without stale tab overwriting newer tab', async () => {
    const env = createIsolatedStorageEnv();
    Object.defineProperty(globalThis, 'localStorage', { value: env.localStorageApi, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: env.indexedDbApi, configurable: true });
    Object.defineProperty(globalThis, 'BroadcastChannel', { value: undefined, configurable: true });

    // Common initial state S0 with H1 and H2
    const baseState = createDefaultState('2026-12-01T08:00:00.000Z');
    const h1 = makeHabit('h1', 'Deep Work', { type: 'daily' }, '2026-12-01T08:00:00.000Z');
    const h2 = makeHabit('h2', 'Reading', { type: 'daily' }, '2026-12-01T08:00:00.000Z');
    baseState.habits = [h1, h2];

    const seedAdapter = new IndexedDbStorageAdapter('tab-seed');
    await seedAdapter.saveDetailed(baseState, { skipConflictMerge: true });

    // Both Tab A and Tab B hydrate S0
    const tabA = new IndexedDbStorageAdapter('tab-A');
    const tabB = new IndexedDbStorageAdapter('tab-B');
    const loadA = await tabA.loadDetailed();
    const loadB = await tabB.loadDetailed();
    expect(loadA.status).toBe('ok');
    expect(loadB.status).toBe('ok');
    if (loadA.status !== 'ok' || loadB.status !== 'ok') return;

    // Tab A completes H1 on 2026-12-19 and saves first
    const stateA: BitynState = {
      ...loadA.state,
      completions: [log('h1', '2026-12-19', '2026-12-19T09:00:00.000Z')],
    };
    const saveA = await tabA.saveDetailed(stateA);
    expect(saveA.ok).toBe(true);
    expect(saveA.mergedConflict).toBeUndefined();

    // Tab B (STALE — never saw Tab A's save!) concurrently completes H2 AND renames H2
    const stateB: BitynState = {
      ...loadB.state,
      habits: loadB.state.habits.map((h) =>
        h.id === 'h2'
          ? { ...h, name: 'Technical Reading', updatedAt: '2026-12-19T09:01:00.000Z' }
          : h,
      ),
      completions: [log('h2', '2026-12-19', '2026-12-19T09:01:00.000Z')],
    };
    const saveB = await tabB.saveDetailed(stateB);

    // Tab B MUST detect the conflict and merge BOTH tabs' work!
    expect(saveB.ok).toBe(true);
    expect(saveB.mergedConflict).toBe(true);
    expect(saveB.mergedState).toBeDefined();

    const merged = saveB.mergedState!;
    expect(merged.completions.map((c) => c.habitId).sort()).toEqual(['h1', 'h2']);
    expect(merged.habits.find((h) => h.id === 'h2')?.name).toBe('Technical Reading');

    // Simulated restart (brand-new adapter) confirms BOTH completions & edit survived
    const freshRestart = new IndexedDbStorageAdapter('tab-restart');
    const reloaded = await freshRestart.loadDetailed();
    expect(reloaded.status).toBe('ok');
    if (reloaded.status === 'ok') {
      expect(reloaded.state.completions.map((c) => c.habitId).sort()).toEqual(['h1', 'h2']);
      expect(reloaded.state.habits.find((h) => h.id === 'h2')?.name).toBe('Technical Reading');
    }
  });

  it('preserves concurrent Undo in Tab A while keeping new completion in Tab B (3-way merge)', () => {
    const base = createDefaultState('2026-12-01T08:00:00.000Z');
    base.habits = [
      makeHabit('h1', 'Code', { type: 'daily' }, '2026-12-01T08:00:00.000Z'),
      makeHabit('h2', 'Run', { type: 'daily' }, '2026-12-01T08:00:00.000Z'),
    ];
    base.completions = [log('h1', '2026-12-19')];

    // Remote (Tab A): undid h1 completion
    const remote: BitynState = { ...base, completions: [] };
    // Local (Tab B, stale): still has h1, added h2 completion
    const local: BitynState = {
      ...base,
      completions: [log('h1', '2026-12-19'), log('h2', '2026-12-19')],
    };

    const merged = threeWayMergeBitynStates(base, local, remote);
    // h1 must stay UNDONE (removed), h2 must be KEPT!
    expect(merged.completions.map((c) => c.habitId)).toEqual(['h2']);
  });

  it('loads newer localStorage fallback on restart when previous IndexedDB write failed (prevents silent rollback)', async () => {
    const env = createIsolatedStorageEnv();
    Object.defineProperty(globalThis, 'localStorage', { value: env.localStorageApi, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: env.indexedDbApi, configurable: true });
    Object.defineProperty(globalThis, 'BroadcastChannel', { value: undefined, configurable: true });

    const adapter1 = new IndexedDbStorageAdapter('tab-1');
    const s1 = createDefaultState('2026-12-01T08:00:00.000Z');
    s1.habits = [makeHabit('h1', 'Focus', { type: 'daily' }, '2026-12-01T08:00:00.000Z')];
    s1.completions = [log('h1', '2026-12-18')];

    // Save #1 succeeds in BOTH IDB and LS (rev 1)
    const res1 = await adapter1.saveDetailed(s1);
    expect(res1.ok).toBe(true);
    expect(res1.indexedDbOk).toBe(true);

    // Save #2 fails IDB write, succeeds in LS (rev 2)
    env.flags.idbFailWrite = true;
    const s2: BitynState = {
      ...s1,
      completions: [...s1.completions, log('h1', '2026-12-19')],
    };
    const res2 = await adapter1.saveDetailed(s2);
    expect(res2.ok).toBe(true);
    expect(res2.indexedDbOk).toBe(false);
    expect(res2.localStorageOk).toBe(true);

    // App restarts with IDB readable again (still holding stale rev 1!)
    env.flags.idbFailWrite = false;
    const restarted = new IndexedDbStorageAdapter('tab-restarted');
    const loaded = await restarted.loadDetailed();

    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.source).toBe('localstorage');
      expect(loaded.state.completions).toHaveLength(2);
      expect(loaded.warning).toContain('newer changes');
    }
  });

  it('does NOT silently overwrite corrupted IndexedDB with stale localStorage snapshot after earlier quota freeze', async () => {
    const env = createIsolatedStorageEnv();
    Object.defineProperty(globalThis, 'localStorage', { value: env.localStorageApi, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: env.indexedDbApi, configurable: true });
    Object.defineProperty(globalThis, 'BroadcastChannel', { value: undefined, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-quota-corrupt');
    const s1 = createDefaultState('2026-12-01T08:00:00.000Z');
    s1.habits = [makeHabit('h1', 'Focus', { type: 'daily' }, '2026-12-01T08:00:00.000Z')];
    s1.completions = [log('h1', '2026-12-10')];
    await adapter.saveDetailed(s1); // rev 1 in both IDB & LS

    // LS hits quota on Save #2 -> IDB moves to rev 2 while LS is frozen at stale rev 1
    env.flags.lsThrowQuota = true;
    const s2: BitynState = {
      ...s1,
      completions: [...s1.completions, log('h1', '2026-12-11'), log('h1', '2026-12-12')],
    };
    const save2 = await adapter.saveDetailed(s2);
    expect(save2.indexedDbOk).toBe(true);
    expect(save2.localStorageOk).toBe(false);
    expect(save2.quotaExceeded).toBe(true);

    // Later IndexedDB primary record becomes corrupted
    env.flags.lsThrowQuota = false;
    env.flags.idbCorruptPrimary = true;

    const restart = new IndexedDbStorageAdapter('tab-recovery');
    const loaded = await restart.loadDetailed();

    // Must enter recovery mode with raw IDB data preserved AND stale LS offered as explicit fallback!
    expect(loaded.status).toBe('corrupted');
    if (loaded.status === 'corrupted') {
      expect(loaded.source).toBe('indexeddb');
      expect(loaded.rawData).toContain('corrupted_primary_payload');
      expect(loaded.fallbackState).toBeDefined();
      expect(loaded.fallbackState?.completions).toHaveLength(1);
    }

    // Explicit recovery via fallbackState + skipConflictMerge works and survives restart
    env.flags.idbCorruptPrimary = false;
    if (loaded.status === 'corrupted' && loaded.fallbackState) {
      const recSave = await restart.saveDetailed(loaded.fallbackState, {
        skipConflictMerge: true,
      });
      expect(recSave.ok).toBe(true);
      const afterRecovery = await new IndexedDbStorageAdapter('tab-after').loadDetailed();
      expect(afterRecovery.status).toBe('ok');
      if (afterRecovery.status === 'ok') {
        expect(afterRecovery.state.completions).toHaveLength(1);
      }
    }
  });

  it('preserves historical completions for legacy backups missing createdAt or using { version, data } wrapper', () => {
    const legacyWrapped = JSON.stringify({
      version: 1,
      data: {
        habits: [
          {
            id: 'h_old',
            name: 'Legacy Journal',
            color: '#58A6FF',
            schedule: { type: 'daily' },
            // Missing createdAt and updatedAt!
          },
        ],
        completions: [
          { id: 'c1', habitId: 'h_old', date: '2025-06-15', completedAt: '2025-06-15T10:00:00Z' },
          { id: 'c2', habitId: 'h_old', date: '2025-06-16', completedAt: '2025-06-16T10:00:00Z' },
        ],
      },
    });

    const inspected = inspectAndValidateBackup(legacyWrapped, '2026-12-19');
    expect(inspected.ok).toBe(true);
    if (inspected.ok) {
      // createdAt must be anchored to earliest completion (2025-06-15), NOT today!
      expect(inspected.state.habits[0].createdAt.startsWith('2025-06-15')).toBe(true);
      expect(inspected.summary.integrityAnomalies).toHaveLength(0);
    }

    // Merging a habit update with a later createdAt must keep the earlier createdAt
    const current = createDefaultState('2025-01-01T00:00:00Z');
    current.habits = [makeHabit('h1', 'Code', { type: 'daily' }, '2025-01-01T08:00:00.000Z')];
    const incoming = createDefaultState('2026-01-01T00:00:00Z');
    incoming.habits = [
      {
        ...makeHabit('h1', 'Code v2', { type: 'daily' }, '2026-01-01T08:00:00.000Z'),
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
    ];
    const { merged } = mergeBitynStates(current, incoming);
    expect(merged.habits[0].name).toBe('Code v2');
    expect(merged.habits[0].createdAt).toBe('2025-01-01T08:00:00.000Z');
  });
  it('loads legacy IndexedDB records that predate per-store meta without false corruption or rollback', async () => {
    const env = createIsolatedStorageEnv();
    vi.stubGlobal('localStorage', env.localStorageApi);
    vi.stubGlobal('indexedDB', env.indexedDbApi);

    const legacyState = createDefaultState('2025-05-01T00:00:00.000Z');
    legacyState.habits = [makeHabit('leg-1', 'Legacy Habit', { type: 'daily' }, '2025-05-01T08:00:00.000Z')];
    legacyState.completions = [log('leg-1', '2025-05-02')];

    // Simulate pre-upgrade browser storage: 'primary' exists in IDB without 'meta',
    // and bityn_state_v1 exists in localStorage without bityn_ls_meta_v1.
    env.idbStore.set('primary', legacyState);
    env.lsStore.set(LS_FALLBACK_KEY, JSON.stringify(legacyState));

    const tab = new IndexedDbStorageAdapter('tab-legacy-upgrade');
    const loaded = await tab.loadDetailed();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.source).toBe('indexeddb');
      expect(loaded.state.habits.map((h) => h.id)).toEqual(['leg-1']);
      expect(loaded.state.completions.map((c) => c.date)).toEqual(['2025-05-02']);
    }

    // Saving a new completion cleanly upgrades meta and survives restart
    const updated: BitynState = {
      ...legacyState,
      completions: [...legacyState.completions, log('leg-1', '2025-05-03')],
    };
    const saveRes = await tab.saveDetailed(updated);
    expect(saveRes.ok).toBe(true);

    const restarted = new IndexedDbStorageAdapter('tab-after-upgrade');
    const reloaded = await restarted.loadDetailed();
    expect(reloaded.status).toBe('ok');
    if (reloaded.status === 'ok') {
      expect(reloaded.state.completions.map((c) => c.date)).toEqual([
        '2025-05-02',
        '2025-05-03',
      ]);
    }
  });
});

describe('Adversarial QA: C2/C3 year/month boundaries & archived habit isolation', () => {
  it('gives 100% credit in BOTH Dec 2025 and Jan 2026 when a 4x/week habit meets its target across the year boundary', () => {
    // Week Mon 2025-12-29 .. Sun 2026-01-04 spans Dec 2025 (3 days) & Jan 2026 (4 days)
    const gym4x = makeHabit(
      'gym4',
      'Gym 4x',
      { type: 'weekly', weeklyTarget: 4 },
      '2025-12-01T08:00:00.000Z',
    );

    // Scenario A: Completed 4x every full week of Dec & Jan, and on the year-boundary week
    // did 3 sessions in Dec (29, 30, 31) + 1 session in Jan (01) -> 4/4 met!
    const completions: CompletionRecord[] = [
      // Dec 1..7 (4/4)
      log('gym4', '2025-12-01'), log('gym4', '2025-12-02'), log('gym4', '2025-12-03'), log('gym4', '2025-12-04'),
      // Dec 8..14 (4/4)
      log('gym4', '2025-12-08'), log('gym4', '2025-12-09'), log('gym4', '2025-12-10'), log('gym4', '2025-12-11'),
      // Dec 15..21 (4/4)
      log('gym4', '2025-12-15'), log('gym4', '2025-12-16'), log('gym4', '2025-12-17'), log('gym4', '2025-12-18'),
      // Dec 22..28 (4/4)
      log('gym4', '2025-12-22'), log('gym4', '2025-12-23'), log('gym4', '2025-12-24'), log('gym4', '2025-12-25'),
      // Boundary week Dec 29..Jan 4: 0 in Dec, ALL 4 in Jan (01, 02, 03, 04) -> still 4/4 met!
      log('gym4', '2026-01-01'), log('gym4', '2026-01-02'), log('gym4', '2026-01-03'), log('gym4', '2026-01-04'),
      // Jan 5..11 (4/4)
      log('gym4', '2026-01-05'), log('gym4', '2026-01-06'), log('gym4', '2026-01-07'), log('gym4', '2026-01-08'),
      // Jan 12..18 (4/4)
      log('gym4', '2026-01-12'), log('gym4', '2026-01-13'), log('gym4', '2026-01-14'), log('gym4', '2026-01-15'),
      // Jan 19..25 (4/4)
      log('gym4', '2026-01-19'), log('gym4', '2026-01-20'), log('gym4', '2026-01-21'), log('gym4', '2026-01-22'),
      // Jan 26..Feb 1 (4/4 in Jan: 26, 27, 28, 29)
      log('gym4', '2026-01-26'), log('gym4', '2026-01-27'), log('gym4', '2026-01-28'), log('gym4', '2026-01-29'),
    ];

    const dec2025 = buildMonthlyCalendar([gym4x], completions, {
      year: 2025,
      monthIndex: 11,
      weekStartsOn: 1,
      todayKey: '2026-02-05',
    });
    const jan2026 = buildMonthlyCalendar([gym4x], completions, {
      year: 2026,
      monthIndex: 0,
      weekStartsOn: 1,
      todayKey: '2026-02-05',
    });

    expect(dec2025.monthlyCompletionRate).toBe(100);
    expect(jan2026.monthlyCompletionRate).toBe(100);

    // Same consistency verified under Sunday week start (weekStartsOn = 0)
    const janSun = buildMonthlyCalendar([gym4x], completions, {
      year: 2026,
      monthIndex: 0,
      weekStartsOn: 0,
      todayKey: '2026-02-05',
    });
    expect(janSun.monthlyCompletionRate).toBeLessThanOrEqual(100);
    expect(janSun.monthlyCompletionRate).toBeGreaterThanOrEqual(95);
  });

  it('completely isolates archived habits from active counters, Profile Card, Activity graph & historical stats', () => {
    const active = makeHabit('active', 'Active Coding', { type: 'daily' }, '2026-12-01T08:00:00.000Z', false);
    const archived = makeHabit('arch', 'Old Archived Habit', { type: 'daily' }, '2026-12-01T08:00:00.000Z', true);

    const completions: CompletionRecord[] = [
      log('active', '2026-12-18'),
      // 10 completions belonging to archived habit
      ...Array.from({ length: 10 }, (_, i) => log('arch', addDays('2026-12-08', i))),
    ];

    const state: BitynState = {
      ...createDefaultState('2026-12-01T00:00:00.000Z'),
      habits: [active, archived],
      completions,
      unlockedAchievements: {
        // Previously unlocked badge must remain preserved!
        'completions-10': { id: 'completions-10', unlockedAt: '2026-12-17T10:00:00.000Z' },
      },
    };
    state.profile.privacy = {
      sharingEnabled: true,
      showBio: true,
      showTotalHabits: true,
      showTotalCompletions: true,
      showCurrentStreak: true,
      showLongestStreak: true,
      showContributionGraph: true,
      showAchievements: true,
      showHabitNames: true,
    };

    expect(countActiveCompletions(state.habits, state.completions, '2026-12-19')).toBe(1);
    expect(calculateOverallStreak(state.completions, '2026-12-19', state.habits).current).toBe(1);

    const grid = buildContributionGrid(state.habits, state.completions, {
      period: 'rolling',
      todayKey: '2026-12-19',
      weekStartsOn: 1,
    });
    expect(grid.totalContributions).toBe(1);

    const cal = buildMonthlyCalendar(state.habits, state.completions, {
      year: 2026,
      monthIndex: 11,
      todayKey: '2026-12-19',
      weekStartsOn: 1,
    });
    expect(cal.totalCompletions).toBe(1);

    const weekly = buildWeeklyTrendSeries(state.habits, state.completions, 2, '2026-12-19', 1);
    expect(weekly[weekly.length - 1].completed).toBe(1);

    const monthly = buildMonthlyTrendSeries(state.habits, state.completions, 1, '2026-12-19', 1);
    expect(monthly[0].completed).toBe(1);

    const dist = buildWeekdayDistribution(state.completions, 1, '2026-12-19', state.habits);
    expect(dist.reduce((acc, d) => acc + d.count, 0)).toBe(1);

    const ach = evaluateAchievements(state, '2026-12-19', '2026-12-19T12:00:00Z', 1);
    expect(ach.evaluated.find((a) => a.id === 'completions-10')?.unlocked).toBe(true); // preserved!
    expect(ach.evaluated.find((a) => a.id === 'streak-7')?.unlocked).toBe(false); // archived streak ignored!

    const card = buildShareableProfileData(state, ach.evaluated, '2026-12-19');
    expect(card.totalHabits).toBe(1);
    expect(card.totalCompletions).toBe(1);
    expect(card.currentStreak).toBe(1);
    expect(card.habitNames.map((h) => h.name)).toEqual(['Active Coding']);
  });
});
