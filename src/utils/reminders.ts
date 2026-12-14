import type {
  AppNotification,
  BitynState,
  Habit,
  NotificationPreferences,
  WeekdayIndex,
} from '../domain/types';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../domain/constants';
import {
  getLocalDateKey,
  getWeekday,
  isHabitScheduledOnWeekday,
} from './dates';

export type BrowserNotificationStatus = NotificationPermission | 'unsupported';

const REMINDER_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidReminderTime(time: string): boolean {
  return REMINDER_TIME_RE.test(time);
}

export function getLocalTimeHHMM(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getReminderDeliveryKey(
  habitId: string,
  dateKey: string,
  time: string,
): string {
  return `${habitId}::${dateKey}::${time}`;
}

export function getNotificationPreferences(
  prefs?: NotificationPreferences,
): NotificationPreferences {
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...prefs,
  };
}

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof Notification !== 'undefined';
}

export function getBrowserNotificationPermission(): BrowserNotificationStatus {
  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

/**
 * Requests browser Notification permission ONLY when explicitly invoked by a user gesture.
 * Never throws when unsupported or denied.
 */
export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationStatus> {
  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getBrowserNotificationPermission();
  }
}

/**
 * Checks whether Web Audio API is available for subtle in-app notification chimes.
 */
export function isNotificationSoundSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return Boolean(w.AudioContext || w.webkitAudioContext);
}

/**
 * Plays a gentle, short notification chime via Web Audio API.
 * Fails silently if autoplay policies block audio or Web Audio is unavailable.
 */
export function playNotificationChime(): boolean {
  if (!isNotificationSoundSupported()) return false;
  try {
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = w.AudioContext ?? w.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.09); // A5
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
    return true;
  } catch {
    return false;
  }
}

/**
 * Dispatches a native browser Notification if supported and permission is granted.
 * Never throws if permission is denied or unsupported.
 */
export function dispatchBrowserNotification(
  item: AppNotification,
  onClick?: (habitId: string) => void,
): boolean {
  if (!isWebNotificationSupported()) return false;
  if (getBrowserNotificationPermission() !== 'granted') return false;

  try {
    const n = new Notification(item.title, {
      body: item.message,
      tag: item.id,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction
      }
      onClick?.(item.habitId);
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether a habit's reminder applies on the given weekday.
 * If custom reminder days are configured, uses those; otherwise follows the habit's schedule.
 */
export function isReminderActiveOnWeekday(
  habit: Habit,
  weekday: WeekdayIndex,
): boolean {
  const customDays = habit.reminder?.days;
  if (customDays && customDays.length > 0) {
    return customDays.includes(weekday);
  }
  return isHabitScheduledOnWeekday(habit, weekday);
}

/**
 * Pure, deterministic evaluator for due habit reminders at a given local time.
 *
 * Guarantees:
 * - Respects global master switch (defaults to off).
 * - Respects per-habit reminder toggle (defaults to off).
 * - Skips any habit already completed for `todayKey`.
 * - Never fires before the reminder's local HH:MM wall-clock time.
 * - Deduplicates via `deliveredReminders` so the same reminder never fires twice.
 * - Never creates or modifies completion records or streaks.
 */
export function evaluateDueReminders(
  state: Pick<BitynState, 'habits' | 'completions' | 'preferences' | 'deliveredReminders'>,
  now: Date = new Date(),
  todayKey: string = getLocalDateKey(now),
): {
  dueNotifications: AppNotification[];
  newDeliveredKeys: Record<string, string>;
} {
  const notifPrefs = getNotificationPreferences(state.preferences.notifications);
  if (!notifPrefs.enabled) {
    return { dueNotifications: [], newDeliveredKeys: {} };
  }

  const currentHHMM = getLocalTimeHHMM(now);
  const weekday = getWeekday(todayKey);
  const delivered = state.deliveredReminders ?? {};

  // Build quick lookup of habits already completed today
  const completedToday = new Set<string>();
  for (const c of state.completions) {
    if (c.date === todayKey) {
      completedToday.add(c.habitId);
    }
  }

  const dueNotifications: AppNotification[] = [];
  const newDeliveredKeys: Record<string, string> = {};
  const nowIso = now.toISOString();

  for (const habit of state.habits) {
    if (habit.archived) continue;
    const reminder = habit.reminder;
    if (!reminder || !reminder.enabled) continue;
    if (!isValidReminderTime(reminder.time)) continue;

    // Respect reminder weekday rules
    if (!isReminderActiveOnWeekday(habit, weekday)) continue;

    // Skip if already completed today
    if (completedToday.has(habit.id)) continue;

    // Only fire once local wall-clock time reaches reminder.time
    if (currentHHMM < reminder.time) continue;

    // Prevent duplicate delivery for the same habit, date, and scheduled time
    const deliveryKey = getReminderDeliveryKey(habit.id, todayKey, reminder.time);
    if (delivered[deliveryKey]) continue;

    newDeliveredKeys[deliveryKey] = nowIso;
    dueNotifications.push({
      id: `notif_${deliveryKey}`,
      habitId: habit.id,
      habitName: habit.name,
      habitColor: habit.color,
      date: todayKey,
      scheduledTime: reminder.time,
      title: `Reminder: ${habit.name}`,
      message: `Scheduled for ${reminder.time}. Log your completion to keep your streak alive.`,
      createdAt: nowIso,
      read: false,
    });
  }

  return { dueNotifications, newDeliveredKeys };
}

export function describeReminderDays(habit: Habit): string {
  const days = habit.reminder?.days;
  if (!days || days.length === 0) return 'Habit schedule';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return sorted.map((d) => names[d]).join(', ');
}
