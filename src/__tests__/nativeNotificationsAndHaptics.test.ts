import { describe, expect, it, vi } from 'vitest';
import { ImpactStyle, NotificationType } from '@capacitor/haptics';
import type {
  LocalNotificationSchema,
  PendingLocalNotificationSchema,
} from '@capacitor/local-notifications';
import { createDefaultState } from '../domain/constants';
import type { BitynState, CompletionRecord, Habit } from '../domain/types';
import {
  BITYN_REMINDER_CHANNEL_ID,
  buildNativeReminderPlan,
  computeReminderNotificationId,
  reconcileNativeNotifications,
  toCapacitorWeekday,
  type NativeNotificationsApi,
} from '../platform/nativeNotificationScheduler';
import {
  triggerErrorHaptic,
  triggerLightImpactHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
  type HapticsDriver,
} from '../platform/haptics';
import { evaluateDueReminders } from '../utils/reminders';

function makeHabit(
  id: string,
  name: string,
  schedule: Habit['schedule'],
  reminder?: Habit['reminder'],
  archived = false,
): Habit {
  return {
    id,
    name,
    description: '',
    color: '#34D399',
    icon: 'Target',
    schedule,
    ...(reminder ? { reminder } : {}),
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
    archived,
  };
}

function log(habitId: string, date: string): CompletionRecord {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    completedAt: `${date}T08:00:00.000Z`,
  };
}

function createMockNativeNotificationsApi(initial?: {
  permission?: 'granted' | 'denied' | 'prompt';
  exactAlarm?: 'granted' | 'denied';
  pending?: PendingLocalNotificationSchema[];
}) {
  let permission = initial?.permission ?? 'granted';
  let exactAlarm = initial?.exactAlarm ?? 'denied';
  const pendingMap = new Map<number, LocalNotificationSchema | PendingLocalNotificationSchema>();
  for (const p of initial?.pending ?? []) {
    pendingMap.set(p.id, p);
  }

  const channels: string[] = [];
  const canceledIds: number[][] = [];
  const scheduledBatches: LocalNotificationSchema[][] = [];

  const api: NativeNotificationsApi = {
    checkPermissions: vi.fn(async () => ({ display: permission })),
    requestPermissions: vi.fn(async () => ({ display: permission })),
    checkExactNotificationSetting: vi.fn(async () => ({ exact_alarm: exactAlarm })),
    createChannel: vi.fn(async (ch) => {
      if (!channels.includes(ch.id)) channels.push(ch.id);
    }),
    getPending: vi.fn(async () => ({
      notifications: Array.from(pendingMap.values()) as PendingLocalNotificationSchema[],
    })),
    cancel: vi.fn(async ({ notifications }: { notifications: Array<{ id: number }> }) => {
      const ids = notifications.map((n) => n.id);
      canceledIds.push(ids);
      for (const id of ids) pendingMap.delete(id);
    }),
    schedule: vi.fn(async ({ notifications }: { notifications: LocalNotificationSchema[] }) => {
      scheduledBatches.push(notifications);
      for (const n of notifications) pendingMap.set(n.id, n);
      return { notifications: notifications.map((n) => ({ id: n.id })) };
    }),
  };

  return {
    api,
    channels,
    canceledIds,
    scheduledBatches,
    getPendingIds: () => Array.from(pendingMap.keys()).sort((a, b) => a - b),
    getPendingItems: () => Array.from(pendingMap.values()),
    setPermission: (next: 'granted' | 'denied' | 'prompt') => {
      permission = next;
    },
    setExactAlarm: (next: 'granted' | 'denied') => {
      exactAlarm = next;
    },
  };
}

function createEnabledState(habits: Habit[], completions: CompletionRecord[] = []): BitynState {
  const state = createDefaultState('2026-11-01T08:00:00.000Z');
  state.habits = habits;
  state.completions = completions;
  state.preferences.notifications = {
    enabled: true,
    browserNotificationsEnabled: true,
    defaultReminderTime: '09:00',
    soundEnabled: false,
  };
  return state;
}

describe('Native Android LocalNotifications scheduling & reconciliation', () => {
  it('maps JS weekdays (0=Sun..6=Sat) to Capacitor weekdays (1=Sun..7=Sat) accurately', () => {
    expect(toCapacitorWeekday(0)).toBe(1);
    expect(toCapacitorWeekday(1)).toBe(2);
    expect(toCapacitorWeekday(6)).toBe(7);
  });

  it('produces deterministic, duplicate-free IDs for daily and weekday reminders', () => {
    const id1 = computeReminderNotificationId('hab_alpha', 'daily');
    const id2 = computeReminderNotificationId('hab_alpha', 'daily');
    const id3 = computeReminderNotificationId('hab_alpha', 'wd_1');
    const id4 = computeReminderNotificationId('hab_beta', 'daily');

    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(id1).not.toBe(id4);
    expect(id1).toBeGreaterThanOrEqual(10_000_000);
  });

  it('schedules daily & weekday reminders using local wall-clock ScheduleOn and creates Android channel', async () => {
    // 2026-12-21 is Monday; local time 07:30 (before 09:00 reminder)
    const now = new Date(2026, 11, 21, 7, 30, 0);
    const state = createEnabledState([
      makeHabit('h_daily', 'Read 20m', { type: 'daily' }, { enabled: true, time: '09:00' }),
      makeHabit(
        'h_mwf',
        'Run 5K',
        { type: 'weekdays', weekdays: [1, 3, 5] },
        { enabled: true, time: '18:30' },
      ),
      makeHabit('h_off', 'Disabled Reminder', { type: 'daily' }, { enabled: false, time: '08:00' }),
      makeHabit('h_arch', 'Archived Habit', { type: 'daily' }, { enabled: true, time: '10:00' }, true),
    ]);

    const mock = createMockNativeNotificationsApi({ permission: 'granted', exactAlarm: 'denied' });
    const res = await reconcileNativeNotifications(mock.api, state, {
      now,
      todayKey: '2026-12-21',
    });

    expect(res.synced).toBe(true);
    expect(res.permission).toBe('granted');
    expect(res.exactAlarmsGranted).toBe(false);
    // 1 daily + 3 weekdays (Mon/Wed/Fri) = 4 scheduled; disabled & archived excluded
    expect(res.scheduledCount).toBe(4);
    expect(mock.channels).toContain(BITYN_REMINDER_CHANNEL_ID);

    const items = mock.getPendingItems() as LocalNotificationSchema[];
    const dailyItem = items.find((i) => i.extra?.habitId === 'h_daily');
    expect(dailyItem?.schedule?.on).toEqual({ hour: 9, minute: 0 });
    expect(dailyItem?.isExactNotification).toBe(false);
    expect(dailyItem?.channelId).toBe(BITYN_REMINDER_CHANNEL_ID);

    const mwfItems = items.filter((i) => i.extra?.habitId === 'h_mwf');
    expect(mwfItems).toHaveLength(3);
    expect(mwfItems.map((i) => i.schedule?.on?.weekday).sort()).toEqual([2, 4, 6]);
  });

  it('skips today when habit is already completed today before reminder time, and skips rest of week when weekly goal is met', () => {
    // 2026-12-21 is Monday 07:30
    const now = new Date(2026, 11, 21, 7, 30, 0);
    const state = createEnabledState(
      [
        makeHabit('h_daily', 'Meditate', { type: 'daily' }, { enabled: true, time: '09:00' }),
        makeHabit(
          'h_weekly',
          'Gym 2x',
          { type: 'weekly', weeklyTarget: 2 },
          { enabled: true, time: '19:00' },
        ),
      ],
      [
        log('h_daily', '2026-12-21'),
        // Weekly habit already completed 2x this week (Mon + Tue simulated, or Mon + Mon? Use Tue 2026-12-22 as today!)
      ],
    );

    const dailyPlan = buildNativeReminderPlan(state, now, '2026-12-21');
    const dailyForHabit = dailyPlan.filter((n) => n.extra?.habitId === 'h_daily');
    // Today (Monday) must be scheduled via `at` for next Monday (2026-12-28 09:00), NOT firing today!
    const monEntry = dailyForHabit.find((n) => n.extra?.slot === 'wd_1');
    expect(monEntry?.schedule?.at).toBeInstanceOf(Date);
    expect(monEntry?.schedule?.at?.getFullYear()).toBe(2026);
    expect(monEntry?.schedule?.at?.getMonth()).toBe(11);
    expect(monEntry?.schedule?.at?.getDate()).toBe(28);
    expect(monEntry?.schedule?.at?.getHours()).toBe(9);
    // Other 6 days remain repeating wall-clock alarms
    expect(dailyForHabit.filter((n) => n.schedule?.on?.weekday !== undefined)).toHaveLength(6);

    // Weekly habit goal met on Tuesday 2026-12-22 (Mon + Tue = 2/2)
    const tueNow = new Date(2026, 11, 22, 8, 0, 0);
    const weeklyMetState = createEnabledState(
      [
        makeHabit(
          'h_weekly',
          'Gym 2x',
          { type: 'weekly', weeklyTarget: 2 },
          { enabled: true, time: '19:00' },
        ),
      ],
      [log('h_weekly', '2026-12-21'), log('h_weekly', '2026-12-22')],
    );
    const weeklyPlan = buildNativeReminderPlan(weeklyMetState, tueNow, '2026-12-22');
    // Every scheduled notification must be in next week (>= Mon 2026-12-28), none left in current week
    expect(weeklyPlan.length).toBe(7);
    for (const item of weeklyPlan) {
      expect(item.schedule?.at).toBeInstanceOf(Date);
      expect(item.schedule!.at!.getTime()).toBeGreaterThanOrEqual(
        new Date(2026, 11, 28, 0, 0, 0).getTime(),
      );
    }
  });

  it('cancels stale alarms when a reminder is edited, disabled, or habit is deleted — preventing duplicates', async () => {
    const now = new Date(2026, 11, 21, 7, 30, 0);
    const initialHabit = makeHabit(
      'h1',
      'Deep Work',
      { type: 'daily' },
      { enabled: true, time: '09:00' },
    );
    const state = createEnabledState([initialHabit]);
    const mock = createMockNativeNotificationsApi({ permission: 'granted' });

    // 1. Initial schedule
    await reconcileNativeNotifications(mock.api, state, { now, todayKey: '2026-12-21' });
    expect(mock.getPendingIds()).toHaveLength(1);

    // 2. Re-sync with identical state -> cancels & re-schedules without accumulating duplicates
    await reconcileNativeNotifications(mock.api, state, { now, todayKey: '2026-12-21' });
    expect(mock.getPendingIds()).toHaveLength(1);

    // 3. Edit reminder time & days (09:00 daily -> 20:15 Tue/Thu)
    const editedState = createEnabledState([
      makeHabit(
        'h1',
        'Deep Work',
        { type: 'daily' },
        { enabled: true, time: '20:15', days: [2, 4] },
      ),
    ]);
    const editRes = await reconcileNativeNotifications(mock.api, editedState, {
      now,
      todayKey: '2026-12-21',
    });
    expect(editRes.canceledCount).toBe(1);
    expect(editRes.scheduledCount).toBe(2);
    expect(mock.getPendingIds()).toHaveLength(2);
    const editedItems = mock.getPendingItems() as LocalNotificationSchema[];
    expect(editedItems.every((i) => i.schedule?.on?.hour === 20 && i.schedule?.on?.minute === 15)).toBe(
      true,
    );

    // 4. Delete habit -> all pending alarms canceled cleanly
    const deletedState = createEnabledState([]);
    const delRes = await reconcileNativeNotifications(mock.api, deletedState, {
      now,
      todayKey: '2026-12-21',
    });
    expect(delRes.canceledCount).toBe(2);
    expect(delRes.scheduledCount).toBe(0);
    expect(mock.getPendingIds()).toHaveLength(0);
  });

  it('handles permission denial cleanly, cancels stale alarms, and reschedules once re-granted', async () => {
    const now = new Date(2026, 11, 21, 7, 30, 0);
    const state = createEnabledState([
      makeHabit('h1', 'Hydrate', { type: 'daily' }, { enabled: true, time: '10:00' }),
    ]);
    const mock = createMockNativeNotificationsApi({ permission: 'granted' });

    // Granted -> schedules 1 alarm
    const r1 = await reconcileNativeNotifications(mock.api, state, {
      now,
      todayKey: '2026-12-21',
    });
    expect(r1.synced).toBe(true);
    expect(mock.getPendingIds()).toHaveLength(1);

    // User revokes permission in Android Settings -> cancels stale alarm without throwing
    mock.setPermission('denied');
    const r2 = await reconcileNativeNotifications(mock.api, state, {
      now,
      todayKey: '2026-12-21',
    });
    expect(r2.synced).toBe(false);
    expect(r2.permission).toBe('denied');
    expect(r2.canceledCount).toBe(1);
    expect(mock.getPendingIds()).toHaveLength(0);

    // User re-grants permission -> cleanly reschedules on app resume/sync
    mock.setPermission('granted');
    mock.setExactAlarm('granted');
    const r3 = await reconcileNativeNotifications(mock.api, state, {
      now,
      todayKey: '2026-12-21',
    });
    expect(r3.synced).toBe(true);
    expect(r3.exactAlarmsGranted).toBe(true);
    expect(r3.scheduledCount).toBe(1);
    expect((mock.getPendingItems()[0] as LocalNotificationSchema).isExactNotification).toBe(true);
  });

  it('preserves existing web in-app due reminder evaluation unchanged', () => {
    const now = new Date(2026, 11, 21, 9, 5, 0);
    const state = createEnabledState([
      makeHabit('h1', 'Morning Walk', { type: 'daily' }, { enabled: true, time: '09:00' }),
    ]);
    const first = evaluateDueReminders(state, now, '2026-12-21');
    expect(first.dueNotifications).toHaveLength(1);
    // Re-evaluating with deliveredReminders prevents duplicates
    const second = evaluateDueReminders(
      { ...state, deliveredReminders: first.newDeliveredKeys },
      now,
      '2026-12-21',
    );
    expect(second.dueNotifications).toHaveLength(0);
  });
});

describe('Haptics platform separation & safe fallback', () => {
  it('never invokes Haptics on web runtime', async () => {
    const driver: HapticsDriver = {
      notification: vi.fn(async () => {}),
      impact: vi.fn(async () => {}),
    };

    expect(await triggerSuccessHaptic({ isNative: false, driver })).toBe(false);
    expect(await triggerLightImpactHaptic({ isNative: false, driver })).toBe(false);
    expect(await triggerWarningHaptic({ isNative: false, driver })).toBe(false);
    expect(await triggerErrorHaptic({ isNative: false, driver })).toBe(false);
    expect(driver.notification).not.toHaveBeenCalled();
    expect(driver.impact).not.toHaveBeenCalled();
  });

  it('dispatches distinct subtle feedback types on native Android and never throws if plugin fails', async () => {
    const driver: HapticsDriver = {
      notification: vi.fn(async () => {}),
      impact: vi.fn(async () => {}),
    };

    expect(await triggerSuccessHaptic({ isNative: true, driver })).toBe(true);
    expect(await triggerLightImpactHaptic({ isNative: true, driver })).toBe(true);
    expect(await triggerWarningHaptic({ isNative: true, driver })).toBe(true);
    expect(await triggerErrorHaptic({ isNative: true, driver })).toBe(true);

    expect(driver.notification).toHaveBeenNthCalledWith(1, {
      type: NotificationType.Success,
    });
    expect(driver.impact).toHaveBeenCalledWith({ style: ImpactStyle.Light });
    expect(driver.notification).toHaveBeenNthCalledWith(2, {
      type: NotificationType.Warning,
    });
    expect(driver.notification).toHaveBeenNthCalledWith(3, {
      type: NotificationType.Error,
    });

    // Safe fallback when native hardware/plugin throws
    const brokenDriver: HapticsDriver = {
      notification: vi.fn(async () => {
        throw new Error('Haptics unavailable');
      }),
      impact: vi.fn(async () => {
        throw new Error('Haptics unavailable');
      }),
    };
    await expect(
      triggerSuccessHaptic({ isNative: true, driver: brokenDriver }),
    ).resolves.toBe(false);
    await expect(
      triggerLightImpactHaptic({ isNative: true, driver: brokenDriver }),
    ).resolves.toBe(false);
  });
});
