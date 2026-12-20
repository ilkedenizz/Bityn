import type {
  Channel,
  LocalNotificationSchema,
  PendingLocalNotificationSchema,
  ScheduleResult,
  Weekday,
} from '@capacitor/local-notifications';
import type { BitynState, Habit, WeekdayIndex } from '../domain/types';
import {
  addDays,
  getLocalDateKey,
  getWeekday,
  getWeekStartKey,
  parseDateKey,
} from '../utils/dates';
import { getWeeklyHabitProgressForDate } from '../utils/analytics';
import {
  getLocalTimeHHMM,
  getNotificationPreferences,
  isValidReminderTime,
} from '../utils/reminders';
import type { BrowserNotificationStatus } from '../utils/reminders';

export const BITYN_REMINDER_CHANNEL_ID = 'bityn_habit_reminders';
export const BITYN_NOTIFICATION_ID_MIN = 10_000_000;
export const BITYN_NOTIFICATION_ID_RANGE = 1_900_000_000;
export const BITYN_MANAGED_TAG = 'bityn_reminder';

const ALL_WEEKDAYS: WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];

export interface NativeNotificationsApi {
  checkPermissions(): Promise<{ display: string }>;
  requestPermissions(): Promise<{ display: string }>;
  checkExactNotificationSetting?(): Promise<{ exact_alarm: string }>;
  createChannel?(channel: Channel): Promise<void>;
  getPending(): Promise<{ notifications: PendingLocalNotificationSchema[] }>;
  schedule(options: { notifications: LocalNotificationSchema[] }): Promise<ScheduleResult>;
  cancel(options: { notifications: Array<{ id: number }> }): Promise<void>;
}

export interface NativeReminderSyncResult {
  synced: boolean;
  permission: BrowserNotificationStatus;
  exactAlarmsGranted: boolean;
  scheduledCount: number;
  canceledCount: number;
  warning?: string;
}

/**
 * Maps JS weekday index (0=Sun..6=Sat) to Capacitor LocalNotifications Weekday (1=Sun..7=Sat).
 */
export function toCapacitorWeekday(weekday: WeekdayIndex): Weekday {
  return (weekday + 1) as Weekday;
}

/**
 * Deterministic 32-bit positive integer ID in BITYN's dedicated range.
 * Prevents duplicate alarms and allows reliable identification/cancellation.
 */
export function computeReminderNotificationId(habitId: string, slot: string): number {
  const key = `${habitId}::${slot}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return BITYN_NOTIFICATION_ID_MIN + (unsigned % BITYN_NOTIFICATION_ID_RANGE);
}

export function isBitynManagedNotification(
  n: Pick<PendingLocalNotificationSchema, 'id' | 'extra'>,
): boolean {
  const extra = n.extra as { managedBy?: string } | undefined;
  if (extra?.managedBy === BITYN_MANAGED_TAG) return true;
  return (
    typeof n.id === 'number' &&
    n.id >= BITYN_NOTIFICATION_ID_MIN &&
    n.id < BITYN_NOTIFICATION_ID_MIN + BITYN_NOTIFICATION_ID_RANGE
  );
}

/**
 * Maps Capacitor LocalNotifications PermissionState to BITYN's shared permission status.
 */
export function mapCapacitorPermission(display: string | undefined): BrowserNotificationStatus {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  if (display === 'prompt' || display === 'prompt-with-rationale') return 'default';
  return 'unsupported';
}

function parseHHMM(time: string): { hour: number; minute: number } {
  const [hStr, mStr] = time.split(':');
  return { hour: Number(hStr), minute: Number(mStr) };
}

/**
 * Builds a local wall-clock Date for a given YYYY-MM-DD key and HH:MM time.
 * Uses local constructor fields so DST transitions preserve the user's intended wall-clock time.
 */
function buildLocalWallClockDate(dateKey: string, hour: number, minute: number): Date {
  const base = parseDateKey(dateKey);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour, minute, 0, 0);
}

/**
 * Resolves the weekdays a habit reminder should be active on.
 */
export function getActiveReminderWeekdays(habit: Habit): WeekdayIndex[] {
  const customDays = habit.reminder?.days;
  if (customDays && customDays.length > 0) {
    return Array.from(new Set(customDays)).sort((a, b) => a - b);
  }
  if (habit.schedule.type === 'weekdays') {
    const days = habit.schedule.weekdays ?? [];
    return Array.from(new Set(days)).sort((a, b) => a - b);
  }
  return ALL_WEEKDAYS;
}

/**
 * Builds a pure, deduplicated schedule plan of native Android LocalNotifications
 * from current BITYN state, respecting:
 * - Global master switch & OS notifications toggle
 * - Active (non-archived) habits with enabled, valid reminders
 * - Daily, custom-weekday, and weekly-goal schedules
 * - Skipping today's occurrence when already completed today (or rest of week when weekly target met)
 * - Local wall-clock `ScheduleOn` (DST & timezone safe)
 */
export function buildNativeReminderPlan(
  state: Pick<BitynState, 'habits' | 'completions' | 'preferences'>,
  now: Date = new Date(),
  todayKey: string = getLocalDateKey(now),
  options?: { exactAlarmsGranted?: boolean },
): LocalNotificationSchema[] {
  const notifPrefs = getNotificationPreferences(state.preferences.notifications);
  if (!notifPrefs.enabled || !notifPrefs.browserNotificationsEnabled) {
    return [];
  }

  const exactAlarmsGranted = options?.exactAlarmsGranted ?? false;
  const currentHHMM = getLocalTimeHHMM(now);
  const todayWeekday = getWeekday(todayKey);
  const weekStartsOn = state.preferences.weekStartsOn;

  const completedToday = new Set<string>();
  for (const c of state.completions) {
    if (c.date === todayKey) {
      completedToday.add(c.habitId);
    }
  }

  const planned: LocalNotificationSchema[] = [];
  const usedIds = new Set<number>();

  const pushUnique = (item: LocalNotificationSchema) => {
    if (usedIds.has(item.id)) return;
    usedIds.add(item.id);
    planned.push(item);
  };

  for (const habit of state.habits) {
    if (habit.archived) continue;
    const reminder = habit.reminder;
    if (!reminder || !reminder.enabled) continue;
    if (!isValidReminderTime(reminder.time)) continue;

    const { hour, minute } = parseHHMM(reminder.time);
    const activeWeekdays = getActiveReminderWeekdays(habit);
    if (activeWeekdays.length === 0) continue;

    const isDoneToday = completedToday.has(habit.id);
    const isBeforeReminderToday = currentHHMM < reminder.time;
    const skipToday = isDoneToday && isBeforeReminderToday;

    const hasCustomReminderDays = Boolean(reminder.days && reminder.days.length > 0);
    const weeklyProgress =
      habit.schedule.type === 'weekly' && !hasCustomReminderDays
        ? getWeeklyHabitProgressForDate(
            habit,
            state.completions,
            todayKey,
            weekStartsOn,
            todayKey,
          )
        : null;
    const weeklyGoalAlreadyMet = Boolean(weeklyProgress?.goalMet);

    const buildBase = (slot: string): Omit<LocalNotificationSchema, 'schedule'> => ({
      id: computeReminderNotificationId(habit.id, slot),
      title: `Reminder: ${habit.name}`,
      body: `Scheduled for ${reminder.time}. Log your completion to keep your streak alive.`,
      channelId: BITYN_REMINDER_CHANNEL_ID,
      smallIcon: 'ic_stat_bityn',
      iconColor: '#7B6EF6',
      autoCancel: true,
      isExactNotification: exactAlarmsGranted,
      isExactMandatory: false,
      extra: {
        managedBy: BITYN_MANAGED_TAG,
        habitId: habit.id,
        habitName: habit.name,
        scheduledTime: reminder.time,
        slot,
      },
    });

    // Case 1: Weekly habit whose weekly target is already satisfied for the current week
    // -> skip all remaining days of the current week; schedule next week's days cleanly
    if (weeklyGoalAlreadyMet) {
      const nextWeekStart = addDays(getWeekStartKey(todayKey, weekStartsOn), 7);

      for (let offset = 0; offset < 7; offset += 1) {
        const nextWeekDate = addDays(nextWeekStart, offset);
        const wd = getWeekday(nextWeekDate);
        if (!activeWeekdays.includes(wd)) continue;
        const atDate = buildLocalWallClockDate(nextWeekDate, hour, minute);
        pushUnique({
          ...buildBase(`wk_${wd}`),
          schedule: {
            at: atDate,
            allowWhileIdle: true,
          },
        });
      }
      continue;
    }

    // Case 2: Every-day habit (all 7 days) and today is NOT skipped -> single clean daily alarm
    if (activeWeekdays.length === 7 && !skipToday) {
      pushUnique({
        ...buildBase('daily'),
        schedule: {
          on: { hour, minute },
          allowWhileIdle: true,
        },
      });
      continue;
    }

    // Case 3: Specific weekdays OR daily habit where today's reminder is already satisfied
    for (const wd of activeWeekdays) {
      if (wd === todayWeekday && skipToday) {
        // Schedule one-shot for next week's occurrence of this weekday so today does not fire
        const nextWeekSameDay = addDays(todayKey, 7);
        const atDate = buildLocalWallClockDate(nextWeekSameDay, hour, minute);
        pushUnique({
          ...buildBase(`wd_${wd}`),
          schedule: {
            at: atDate,
            allowWhileIdle: true,
          },
        });
      } else {
        pushUnique({
          ...buildBase(`wd_${wd}`),
          schedule: {
            on: {
              weekday: toCapacitorWeekday(wd),
              hour,
              minute,
            },
            allowWhileIdle: true,
          },
        });
      }
    }
  }

  return planned;
}

/**
 * Synchronizes Android scheduled local notifications with current BITYN state:
 * - Creates the BITYN Android notification channel if supported
 * - Checks permissions without triggering an unsolicited system dialog
 * - Cancels obsolete/edited/deleted/disabled BITYN pending notifications
 * - Schedules deduplicated reminders using exact alarms only if already permitted
 * - Never throws if permissions are revoked or the native plugin is unavailable
 */
export async function reconcileNativeNotifications(
  api: NativeNotificationsApi,
  state: Pick<BitynState, 'habits' | 'completions' | 'preferences'>,
  options?: {
    now?: Date;
    todayKey?: string;
  },
): Promise<NativeReminderSyncResult> {
  const now = options?.now ?? new Date();
  const todayKey = options?.todayKey ?? getLocalDateKey(now);

  try {
    const permRes = await api.checkPermissions();
    const permission = mapCapacitorPermission(permRes?.display);

    const pendingRes = await api.getPending().catch(() => ({ notifications: [] }));
    const managedPending = (pendingRes.notifications ?? []).filter(
      isBitynManagedNotification,
    );

    // If permission is not granted, cancel any stale BITYN alarms cleanly and exit without error
    if (permission !== 'granted') {
      if (managedPending.length > 0) {
        await api
          .cancel({ notifications: managedPending.map((n) => ({ id: n.id })) })
          .catch(() => {});
      }
      return {
        synced: false,
        permission,
        exactAlarmsGranted: false,
        scheduledCount: 0,
        canceledCount: managedPending.length,
      };
    }

    // Ensure high-importance Android notification channel exists
    if (api.createChannel) {
      await api
        .createChannel({
          id: BITYN_REMINDER_CHANNEL_ID,
          name: 'Habit Reminders',
          description: 'Scheduled daily and weekly habit reminder alerts from BITYN.',
          importance: 4,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#7B6EF6',
        })
        .catch(() => {});
    }

    let exactAlarmsGranted = false;
    if (api.checkExactNotificationSetting) {
      const exactRes = await api
        .checkExactNotificationSetting()
        .catch(() => ({ exact_alarm: 'denied' }));
      exactAlarmsGranted = exactRes?.exact_alarm === 'granted';
    }

    const desired = buildNativeReminderPlan(state, now, todayKey, {
      exactAlarmsGranted,
    });

    // Always cancel previously scheduled BITYN notifications before rescheduling so edited times,
    // renamed habits, deleted/archived habits, and DST/timezone shifts never leave stale duplicates
    const canceledCount = managedPending.length;
    if (canceledCount > 0) {
      await api.cancel({
        notifications: managedPending.map((n) => ({ id: n.id })),
      });
    }

    if (desired.length === 0) {
      return {
        synced: true,
        permission,
        exactAlarmsGranted,
        scheduledCount: 0,
        canceledCount,
      };
    }

    const scheduleRes = await api.schedule({ notifications: desired });
    return {
      synced: true,
      permission,
      exactAlarmsGranted,
      scheduledCount: scheduleRes?.notifications?.length ?? desired.length,
      canceledCount,
      ...(scheduleRes?.warning?.message ? { warning: scheduleRes.warning.message } : {}),
    };
  } catch (err) {
    return {
      synced: false,
      permission: 'unsupported',
      exactAlarmsGranted: false,
      scheduledCount: 0,
      canceledCount: 0,
      warning:
        err instanceof Error
          ? err.message
          : 'Native notification scheduling unavailable.',
    };
  }
}
