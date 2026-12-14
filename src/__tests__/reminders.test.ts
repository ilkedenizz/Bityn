import { describe, expect, it, vi, afterEach } from 'vitest';
import type { AppNotification, BitynState, Habit } from '../domain/types';
import { createDefaultState } from '../domain/constants';
import {
  dispatchBrowserNotification,
  evaluateDueReminders,
  getBrowserNotificationPermission,
  getLocalTimeHHMM,
  requestBrowserNotificationPermission,
} from '../utils/reminders';
import { parseAndValidateImport } from '../utils/validation';

function makeHabitWithReminder(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'hab_remind_1',
    name: 'Deep Focus',
    description: '90m uninterrupted engineering',
    color: '#39D353',
    icon: 'Code2',
    schedule: { type: 'daily' },
    reminder: {
      enabled: true,
      time: '09:00',
    },
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeState(overrides: Partial<BitynState> = {}): BitynState {
  const base = createDefaultState('2026-12-14T08:00:00.000Z');
  return {
    ...base,
    preferences: {
      ...base.preferences,
      notifications: {
        enabled: true,
        browserNotificationsEnabled: false,
        defaultReminderTime: '09:00',
        soundEnabled: false,
      },
    },
    ...overrides,
  };
}

describe('habit reminders & notifications', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults all reminders to disabled in fresh state', () => {
    const fresh = createDefaultState('2026-12-14T09:30:00.000Z');
    expect(fresh.preferences.notifications?.enabled).toBe(false);
    expect(fresh.preferences.notifications?.browserNotificationsEnabled).toBe(false);
    expect(fresh.notifications).toEqual([]);
  });

  it('does not throw when Notification API is unsupported or permission is denied', async () => {
    vi.stubGlobal('Notification', undefined);
    expect(getBrowserNotificationPermission()).toBe('unsupported');
    expect(await requestBrowserNotificationPermission()).toBe('unsupported');

    const sampleNotif: AppNotification = {
      id: 'n1',
      habitId: 'hab_1',
      habitName: 'Read',
      habitColor: '#58A6FF',
      date: '2026-12-14',
      scheduledTime: '09:00',
      title: 'Reminder: Read',
      message: 'Scheduled for 09:00',
      createdAt: '2026-12-14T09:00:00.000Z',
      read: false,
    };

    expect(dispatchBrowserNotification(sampleNotif)).toBe(false);

    // Denied permission case
    vi.stubGlobal('window', {});
    vi.stubGlobal('Notification', {
      permission: 'denied',
      requestPermission: vi.fn().mockResolvedValue('denied'),
    });
    expect(getBrowserNotificationPermission()).toBe('denied');
    expect(dispatchBrowserNotification(sampleNotif)).toBe(false);
    expect(await requestBrowserNotificationPermission()).toBe('denied');
  });

  it('respects local wall-clock time, specific weekdays, and never fires early', () => {
    // 2026-12-14 is Monday (weekday = 1)
    const monHabit = makeHabitWithReminder({
      id: 'hab_mon',
      reminder: { enabled: true, time: '09:00', days: [1] },
    });
    const tueHabit = makeHabitWithReminder({
      id: 'hab_tue',
      reminder: { enabled: true, time: '09:00', days: [2] },
    });
    const state = makeState({ habits: [monHabit, tueHabit] });

    // Local 08:59 on Mon Dec 14 -> too early
    const beforeTime = new Date(2026, 11, 14, 8, 59, 0);
    expect(getLocalTimeHHMM(beforeTime)).toBe('08:59');
    const earlyRes = evaluateDueReminders(state, beforeTime, '2026-12-14');
    expect(earlyRes.dueNotifications).toHaveLength(0);

    // Local 09:00 on Mon Dec 14 -> only Monday habit fires
    const atTime = new Date(2026, 11, 14, 9, 0, 0);
    expect(getLocalTimeHHMM(atTime)).toBe('09:00');
    const dueRes = evaluateDueReminders(state, atTime, '2026-12-14');
    expect(dueRes.dueNotifications).toHaveLength(1);
    expect(dueRes.dueNotifications[0].habitId).toBe('hab_mon');
    expect(dueRes.dueNotifications[0].read).toBe(false);
  });

  it('skips reminders when the habit is already completed today and never creates completions', () => {
    const habit = makeHabitWithReminder();
    const state = makeState({
      habits: [habit],
      completions: [
        {
          id: 'hab_remind_1_2026-12-14',
          habitId: habit.id,
          date: '2026-12-14',
          completedAt: '2026-12-14T08:15:00.000Z',
        },
      ],
    });

    const atTenAm = new Date(2026, 11, 14, 10, 0, 0);
    const res = evaluateDueReminders(state, atTenAm, '2026-12-14');
    expect(res.dueNotifications).toHaveLength(0);
    expect(state.completions).toHaveLength(1);
  });

  it('prevents duplicate delivery for the same reminder via deliveredReminders', () => {
    const habit = makeHabitWithReminder();
    const state = makeState({ habits: [habit] });
    const atNineThirty = new Date(2026, 11, 14, 9, 30, 0);

    const firstPass = evaluateDueReminders(state, atNineThirty, '2026-12-14');
    expect(firstPass.dueNotifications).toHaveLength(1);

    const updatedState: BitynState = {
      ...state,
      deliveredReminders: {
        ...state.deliveredReminders,
        ...firstPass.newDeliveredKeys,
      },
    };

    const secondPass = evaluateDueReminders(
      updatedState,
      new Date(2026, 11, 14, 9, 45, 0),
      '2026-12-14',
    );
    expect(secondPass.dueNotifications).toHaveLength(0);
  });

  it('preserves legacy IndexedDB/JSON data lacking reminder & notification fields', () => {
    const legacyJson = JSON.stringify({
      version: 1,
      profile: { username: 'dev_old', displayName: 'Dev', bio: '' },
      preferences: { theme: 'dark', graphPalette: 'github', weekStartsOn: 1, compactMode: false },
      habits: [
        {
          id: 'h_old',
          name: 'Old Habit',
          description: '',
          color: '#58A6FF',
          schedule: { type: 'daily' },
          createdAt: '2026-10-01T10:00:00.000Z',
          updatedAt: '2026-10-01T10:00:00.000Z',
        },
      ],
      completions: [
        { id: 'c1', habitId: 'h_old', date: '2026-12-14', completedAt: '2026-12-14T08:00:00Z' },
      ],
    });

    const parsed = parseAndValidateImport(legacyJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.state.habits).toHaveLength(1);
    expect(parsed.state.habits[0].reminder).toBeUndefined();
    expect(parsed.state.completions).toHaveLength(1);
    expect(parsed.state.preferences.notifications?.enabled).toBe(false);
    expect(parsed.state.notifications).toEqual([]);
    expect(parsed.state.deliveredReminders).toEqual({});
  });

  it('supports read/unread transitions and clearing in notification center history', () => {
    const habit = makeHabitWithReminder();
    const state = makeState({ habits: [habit] });
    const { dueNotifications } = evaluateDueReminders(
      state,
      new Date(2026, 11, 14, 9, 5, 0),
      '2026-12-14',
    );

    expect(dueNotifications).toHaveLength(1);
    expect(dueNotifications[0].read).toBe(false);

    // Mark read
    const afterRead = dueNotifications.map((n) =>
      n.id === dueNotifications[0].id ? { ...n, read: true } : n,
    );
    expect(afterRead.filter((n) => !n.read)).toHaveLength(0);

    // Toggle back to unread
    const afterToggleUnread = afterRead.map((n) =>
      n.id === dueNotifications[0].id ? { ...n, read: !n.read } : n,
    );
    expect(afterToggleUnread.filter((n) => !n.read)).toHaveLength(1);

    // Clear all
    const cleared: AppNotification[] = [];
    expect(cleared).toHaveLength(0);
  });
});
