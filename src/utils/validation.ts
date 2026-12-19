import type {
  AppNotification,
  BitynState,
  CompletionRecord,
  GraphPaletteId,
  Habit,
  HabitReminder,
  HabitSchedule,
  ProfileCardTheme,
  ThemeMode,
  WeekdayIndex,
} from '../domain/types';
import {
  createDefaultState,
  DEFAULT_AVATAR_COLOR,
  DEFAULT_HABIT_ICON,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PROFILE_PRIVACY,
  GRAPH_PALETTES,
  HABIT_COLORS,
  HABIT_ICONS,
  PROFILE_CARD_THEMES,
  STATE_SCHEMA_VERSION,
} from '../domain/constants';
import { isFutureDate, isValidDateKey, toLocalDateKey } from './dates';
import { isValidReminderTime } from './reminders';
import { isValidAvatarDataUrl } from './avatar';

const VALID_HABIT_ICON_IDS = new Set<string>(HABIT_ICONS.map((i) => i.id));

export interface HabitFormInput {
  name: string;
  description: string;
  color: string;
  icon?: string;
  schedule: HabitSchedule;
  reminder?: HabitReminder;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateHabitInput(input: HabitFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.name.trim();

  if (!trimmedName) {
    errors.name = 'Habit name is required.';
  } else if (trimmedName.length > 60) {
    errors.name = 'Habit name must be 60 characters or fewer.';
  }

  if (input.description.trim().length > 200) {
    errors.description = 'Description must be 200 characters or fewer.';
  }

  if (!/^#[0-9A-Fa-f]{6}$/.test(input.color)) {
    errors.color = 'Please choose a valid hex color.';
  }

  if (input.schedule.type === 'weekdays') {
    const days = input.schedule.weekdays ?? [];
    if (days.length === 0) {
      errors.schedule = 'Select at least one weekday.';
    }
  } else if (input.schedule.type === 'weekly') {
    const target = input.schedule.weeklyTarget ?? 0;
    if (!Number.isInteger(target) || target < 1 || target > 7) {
      errors.schedule = 'Weekly goal must be between 1 and 7 days.';
    }
  }

  if (input.reminder?.enabled) {
    if (!isValidReminderTime(input.reminder.time)) {
      errors.reminder = 'Choose a valid reminder time (HH:MM).';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (!trimmed) return 'Username is required.';
  if (trimmed.length < 2) return 'Username must be at least 2 characters.';
  if (trimmed.length > 32) return 'Username must be 32 characters or fewer.';
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return 'Use only letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

const VALID_THEMES: ThemeMode[] = ['dark', 'light'];
const VALID_PALETTES = Object.keys(GRAPH_PALETTES) as GraphPaletteId[];
const VALID_CARD_THEMES = Object.keys(PROFILE_CARD_THEMES) as ProfileCardTheme[];

/**
 * Normalizes theme preferences, safely mapping legacy 'dimmed' values to 'dark'.
 */
export function normalizeThemeMode(value: unknown, fallback: ThemeMode = 'dark'): ThemeMode {
  if (value === 'light') return 'light';
  if (value === 'dark' || value === 'dimmed') return 'dark';
  return VALID_THEMES.includes(value as ThemeMode) ? (value as ThemeMode) : fallback;
}

/**
 * Validates and sanitizes an imported JSON payload into a safe, deduplicated BitynState.
 */
export function parseAndValidateImport(rawJson: string): {
  ok: true;
  state: BitynState;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Could not parse contents.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const defaults = createDefaultState();

  if (!Array.isArray(obj.habits) || !Array.isArray(obj.completions)) {
    return {
      ok: false,
      error: 'Invalid BITYN backup format: missing "habits" or "completions" arrays.',
    };
  }

  // Pre-scan earliest valid completion date per habitId so legacy habits
  // missing createdAt retain their historical completions cleanly
  const earliestCompletionByHabit = new Map<string, string>();
  for (const item of obj.completions) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.habitId !== 'string' || typeof c.date !== 'string') continue;
    if (!isValidDateKey(c.date)) continue;
    const prev = earliestCompletionByHabit.get(c.habitId);
    if (!prev || c.date < prev) {
      earliestCompletionByHabit.set(c.habitId, c.date);
    }
  }

  // Validate and sanitize habits
  const habitIds = new Set<string>();
  const habits: Habit[] = [];

  for (const item of obj.habits) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    if (typeof h.id !== 'string' || !h.id.trim() || habitIds.has(h.id)) continue;
    if (typeof h.name !== 'string' || !h.name.trim()) continue;

    const rawSchedule = (h.schedule ?? {}) as Record<string, unknown>;
    let schedule: HabitSchedule = { type: 'daily' };
    if (rawSchedule.type === 'weekdays' && Array.isArray(rawSchedule.weekdays)) {
      const days = Array.from(
        new Set(
          rawSchedule.weekdays.filter(
            (d): d is WeekdayIndex => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
          ),
        ),
      );
      schedule = days.length > 0 ? { type: 'weekdays', weekdays: days } : { type: 'daily' };
    } else if (rawSchedule.type === 'weekly') {
      const target =
        typeof rawSchedule.weeklyTarget === 'number' &&
        rawSchedule.weeklyTarget >= 1 &&
        rawSchedule.weeklyTarget <= 7
          ? Math.round(rawSchedule.weeklyTarget)
          : 3;
      schedule = { type: 'weekly', weeklyTarget: target };
    }

    const color =
      typeof h.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(h.color)
        ? h.color
        : HABIT_COLORS[0].hex;

    const icon =
      typeof h.icon === 'string' && VALID_HABIT_ICON_IDS.has(h.icon)
        ? h.icon
        : DEFAULT_HABIT_ICON;

    let reminder: HabitReminder | undefined;
    if (h.reminder && typeof h.reminder === 'object') {
      const r = h.reminder as Record<string, unknown>;
      const time =
        typeof r.time === 'string' && isValidReminderTime(r.time)
          ? r.time
          : DEFAULT_NOTIFICATION_PREFERENCES.defaultReminderTime;
      const days = Array.isArray(r.days)
        ? Array.from(
            new Set(
              r.days.filter(
                (d): d is WeekdayIndex =>
                  typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
              ),
            ),
          )
        : undefined;
      reminder = {
        enabled: Boolean(r.enabled),
        time,
        ...(days && days.length > 0 ? { days } : {}),
      };
    }

    habitIds.add(h.id);
    const earliestCompDate = earliestCompletionByHabit.get(h.id);
    const fallbackCreatedAt = earliestCompDate
      ? `${earliestCompDate}T12:00:00.000Z`
      : new Date().toISOString();
    habits.push({
      id: h.id,
      name: h.name.trim().slice(0, 60),
      description: typeof h.description === 'string' ? h.description.trim().slice(0, 200) : '',
      color,
      icon,
      schedule,
      ...(reminder ? { reminder } : {}),
      createdAt:
        typeof h.createdAt === 'string' && !Number.isNaN(Date.parse(h.createdAt))
          ? h.createdAt
          : fallbackCreatedAt,
      updatedAt:
        typeof h.updatedAt === 'string' && !Number.isNaN(Date.parse(h.updatedAt))
          ? h.updatedAt
          : fallbackCreatedAt,
      archived: Boolean(h.archived),
    });
  }

  // Deduplicate completions by (habitId, date)
  const seenPairs = new Set<string>();
  const completions: CompletionRecord[] = [];
  for (const item of obj.completions) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.habitId !== 'string' || !habitIds.has(c.habitId)) continue;
    if (typeof c.date !== 'string' || !isValidDateKey(c.date)) continue;

    const pairKey = `${c.habitId}::${c.date}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    completions.push({
      id: typeof c.id === 'string' && c.id ? c.id : `${c.habitId}_${c.date}`,
      habitId: c.habitId,
      date: c.date,
      completedAt:
        typeof c.completedAt === 'string' && !Number.isNaN(Date.parse(c.completedAt))
          ? c.completedAt
          : new Date().toISOString(),
    });
  }

  // Profile (backward-compatible with legacy records lacking avatarColor/cardTheme/privacy)
  const rawProfile = (obj.profile ?? {}) as Record<string, unknown>;
  const username =
    typeof rawProfile.username === 'string' && !validateUsername(rawProfile.username)
      ? rawProfile.username.trim()
      : defaults.profile.username;

  const rawPrivacy = (rawProfile.privacy ?? {}) as Record<string, unknown>;
  const privacy = {
    sharingEnabled:
      typeof rawPrivacy.sharingEnabled === 'boolean'
        ? rawPrivacy.sharingEnabled
        : DEFAULT_PROFILE_PRIVACY.sharingEnabled,
    showBio:
      typeof rawPrivacy.showBio === 'boolean'
        ? rawPrivacy.showBio
        : DEFAULT_PROFILE_PRIVACY.showBio,
    showTotalHabits:
      typeof rawPrivacy.showTotalHabits === 'boolean'
        ? rawPrivacy.showTotalHabits
        : DEFAULT_PROFILE_PRIVACY.showTotalHabits,
    showTotalCompletions:
      typeof rawPrivacy.showTotalCompletions === 'boolean'
        ? rawPrivacy.showTotalCompletions
        : DEFAULT_PROFILE_PRIVACY.showTotalCompletions,
    showCurrentStreak:
      typeof rawPrivacy.showCurrentStreak === 'boolean'
        ? rawPrivacy.showCurrentStreak
        : DEFAULT_PROFILE_PRIVACY.showCurrentStreak,
    showLongestStreak:
      typeof rawPrivacy.showLongestStreak === 'boolean'
        ? rawPrivacy.showLongestStreak
        : DEFAULT_PROFILE_PRIVACY.showLongestStreak,
    showContributionGraph:
      typeof rawPrivacy.showContributionGraph === 'boolean'
        ? rawPrivacy.showContributionGraph
        : DEFAULT_PROFILE_PRIVACY.showContributionGraph,
    showAchievements:
      typeof rawPrivacy.showAchievements === 'boolean'
        ? rawPrivacy.showAchievements
        : DEFAULT_PROFILE_PRIVACY.showAchievements,
    showHabitNames:
      typeof rawPrivacy.showHabitNames === 'boolean'
        ? rawPrivacy.showHabitNames
        : DEFAULT_PROFILE_PRIVACY.showHabitNames,
  };

  const avatarColor =
    typeof rawProfile.avatarColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(rawProfile.avatarColor)
      ? rawProfile.avatarColor
      : DEFAULT_AVATAR_COLOR;

  const avatarDataUrl = isValidAvatarDataUrl(rawProfile.avatarDataUrl)
    ? rawProfile.avatarDataUrl
    : undefined;

  const cardTheme = VALID_CARD_THEMES.includes(rawProfile.cardTheme as ProfileCardTheme)
    ? (rawProfile.cardTheme as ProfileCardTheme)
    : 'github-dark';

  const profile = {
    username,
    displayName:
      typeof rawProfile.displayName === 'string' && rawProfile.displayName.trim()
        ? rawProfile.displayName.trim().slice(0, 50)
        : username,
    bio:
      typeof rawProfile.bio === 'string'
        ? rawProfile.bio.trim().slice(0, 240)
        : defaults.profile.bio,
    joinedAt:
      typeof rawProfile.joinedAt === 'string' && !Number.isNaN(Date.parse(rawProfile.joinedAt))
        ? rawProfile.joinedAt
        : defaults.profile.joinedAt,
    avatarColor,
    ...(avatarDataUrl ? { avatarDataUrl } : {}),
    cardTheme,
    privacy,
  };

  // Preferences
  const rawPrefs = (obj.preferences ?? {}) as Record<string, unknown>;
  const rawNotifPrefs = (rawPrefs.notifications ?? {}) as Record<string, unknown>;
  const preferences = {
    theme: normalizeThemeMode(rawPrefs.theme, defaults.preferences.theme),
    graphPalette: VALID_PALETTES.includes(rawPrefs.graphPalette as GraphPaletteId)
      ? (rawPrefs.graphPalette as GraphPaletteId)
      : defaults.preferences.graphPalette,
    weekStartsOn: (rawPrefs.weekStartsOn === 0 ? 0 : 1) as 0 | 1,
    compactMode: Boolean(rawPrefs.compactMode),
    notifications: {
      enabled: Boolean(rawNotifPrefs.enabled),
      browserNotificationsEnabled: Boolean(rawNotifPrefs.browserNotificationsEnabled),
      defaultReminderTime:
        typeof rawNotifPrefs.defaultReminderTime === 'string' &&
        isValidReminderTime(rawNotifPrefs.defaultReminderTime)
          ? rawNotifPrefs.defaultReminderTime
          : DEFAULT_NOTIFICATION_PREFERENCES.defaultReminderTime,
      soundEnabled: Boolean(rawNotifPrefs.soundEnabled),
    },
  };

  // Achievements
  const unlockedAchievements: BitynState['unlockedAchievements'] = {};
  if (obj.unlockedAchievements && typeof obj.unlockedAchievements === 'object') {
    for (const [key, val] of Object.entries(
      obj.unlockedAchievements as Record<string, unknown>,
    )) {
      if (
        val &&
        typeof val === 'object' &&
        typeof (val as Record<string, unknown>).unlockedAt === 'string'
      ) {
        unlockedAchievements[key] = {
          id: key,
          unlockedAt: (val as Record<string, unknown>).unlockedAt as string,
        };
      }
    }
  }

  // Notifications history (optional, backward-compatible)
  const notifications: AppNotification[] = [];
  if (Array.isArray(obj.notifications)) {
    const seenNotifIds = new Set<string>();
    for (const item of obj.notifications) {
      if (!item || typeof item !== 'object') continue;
      const n = item as Record<string, unknown>;
      if (typeof n.id !== 'string' || !n.id || seenNotifIds.has(n.id)) continue;
      if (typeof n.habitId !== 'string' || !habitIds.has(n.habitId)) continue;
      if (typeof n.date !== 'string' || !isValidDateKey(n.date)) continue;
      seenNotifIds.add(n.id);
      notifications.push({
        id: n.id,
        habitId: n.habitId,
        habitName: typeof n.habitName === 'string' ? n.habitName : 'Habit',
        habitColor:
          typeof n.habitColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(n.habitColor)
            ? n.habitColor
            : HABIT_COLORS[0].hex,
        date: n.date,
        scheduledTime:
          typeof n.scheduledTime === 'string' && isValidReminderTime(n.scheduledTime)
            ? n.scheduledTime
            : DEFAULT_NOTIFICATION_PREFERENCES.defaultReminderTime,
        title: typeof n.title === 'string' ? n.title : 'Habit reminder',
        message: typeof n.message === 'string' ? n.message : '',
        createdAt:
          typeof n.createdAt === 'string' && !Number.isNaN(Date.parse(n.createdAt))
            ? n.createdAt
            : new Date().toISOString(),
        read: Boolean(n.read),
      });
    }
  }

  // Delivered reminders deduplication map (optional, backward-compatible)
  const deliveredReminders: Record<string, string> = {};
  if (obj.deliveredReminders && typeof obj.deliveredReminders === 'object') {
    for (const [key, val] of Object.entries(
      obj.deliveredReminders as Record<string, unknown>,
    )) {
      if (typeof val === 'string') {
        deliveredReminders[key] = val;
      }
    }
  }

  const lastBackupAt =
    typeof obj.lastBackupAt === 'string' && !Number.isNaN(Date.parse(obj.lastBackupAt))
      ? obj.lastBackupAt
      : undefined;

  return {
    ok: true,
    state: {
      version: STATE_SCHEMA_VERSION,
      profile,
      preferences,
      habits,
      completions,
      unlockedAchievements,
      notifications,
      deliveredReminders,
      ...(lastBackupAt ? { lastBackupAt } : {}),
    },
  };
}

export type CompletionAnomalyReason = 'before_habit_created' | 'future_date' | 'orphaned_habit';

export interface AuditedCompletionAnomaly {
  record: CompletionRecord;
  habitName: string;
  habitCreatedDate: string | null;
  reason: CompletionAnomalyReason;
}

/**
 * Non-destructive audit of stored completion records.
 * Never deletes or modifies data; reports records whose date predates their habit's
 * creation date, falls in the future, or references a non-existent habit.
 */
export function auditCompletionIntegrity(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string,
): AuditedCompletionAnomaly[] {
  const habitMap = new Map(habits.map((h) => [h.id, h]));
  const anomalies: AuditedCompletionAnomaly[] = [];

  for (const record of completions) {
    const habit = habitMap.get(record.habitId);
    if (!habit) {
      anomalies.push({
        record,
        habitName: 'Unknown habit',
        habitCreatedDate: null,
        reason: 'orphaned_habit',
      });
      continue;
    }

    const createdDate = toLocalDateKey(habit.createdAt);
    if (isFutureDate(record.date, todayKey)) {
      anomalies.push({
        record,
        habitName: habit.name,
        habitCreatedDate: createdDate,
        reason: 'future_date',
      });
    } else if (record.date < createdDate) {
      anomalies.push({
        record,
        habitName: habit.name,
        habitCreatedDate: createdDate,
        reason: 'before_habit_created',
      });
    }
  }

  return anomalies.sort((a, b) => b.record.date.localeCompare(a.record.date));
}
