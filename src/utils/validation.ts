import type {
  BitynState,
  CompletionRecord,
  GraphPaletteId,
  Habit,
  HabitSchedule,
  ThemeMode,
  WeekdayIndex,
} from '../domain/types';
import {
  createDefaultState,
  DEFAULT_HABIT_ICON,
  GRAPH_PALETTES,
  HABIT_COLORS,
  HABIT_ICONS,
  STATE_SCHEMA_VERSION,
} from '../domain/constants';
import { isFutureDate, isValidDateKey, toLocalDateKey } from './dates';

const VALID_HABIT_ICON_IDS = new Set<string>(HABIT_ICONS.map((i) => i.id));

export interface HabitFormInput {
  name: string;
  description: string;
  color: string;
  icon?: string;
  schedule: HabitSchedule;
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

const VALID_THEMES: ThemeMode[] = ['dark', 'dimmed', 'light'];
const VALID_PALETTES = Object.keys(GRAPH_PALETTES) as GraphPaletteId[];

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

    habitIds.add(h.id);
    habits.push({
      id: h.id,
      name: h.name.trim().slice(0, 60),
      description: typeof h.description === 'string' ? h.description.trim().slice(0, 200) : '',
      color,
      icon,
      schedule,
      createdAt:
        typeof h.createdAt === 'string' && !Number.isNaN(Date.parse(h.createdAt))
          ? h.createdAt
          : new Date().toISOString(),
      updatedAt:
        typeof h.updatedAt === 'string' && !Number.isNaN(Date.parse(h.updatedAt))
          ? h.updatedAt
          : new Date().toISOString(),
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

  // Profile
  const rawProfile = (obj.profile ?? {}) as Record<string, unknown>;
  const username =
    typeof rawProfile.username === 'string' && !validateUsername(rawProfile.username)
      ? rawProfile.username.trim()
      : defaults.profile.username;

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
  };

  // Preferences
  const rawPrefs = (obj.preferences ?? {}) as Record<string, unknown>;
  const preferences = {
    theme: VALID_THEMES.includes(rawPrefs.theme as ThemeMode)
      ? (rawPrefs.theme as ThemeMode)
      : defaults.preferences.theme,
    graphPalette: VALID_PALETTES.includes(rawPrefs.graphPalette as GraphPaletteId)
      ? (rawPrefs.graphPalette as GraphPaletteId)
      : defaults.preferences.graphPalette,
    weekStartsOn: (rawPrefs.weekStartsOn === 0 ? 0 : 1) as 0 | 1,
    compactMode: Boolean(rawPrefs.compactMode),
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

  return {
    ok: true,
    state: {
      version: STATE_SCHEMA_VERSION,
      profile,
      preferences,
      habits,
      completions,
      unlockedAchievements,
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
