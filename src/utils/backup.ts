import type {
  AppNotification,
  BitynState,
  CompletionRecord,
  Habit,
  UnlockedAchievement,
} from '../domain/types';
import { BACKUP_SCHEMA_VERSION } from '../domain/constants';
import { getLocalDateKey, isValidDateKey } from './dates';
import {
  auditCompletionIntegrity,
  parseAndValidateImport,
  type AuditedCompletionAnomaly,
} from './validation';

export interface BitynBackupMetadata {
  app: 'BITYN';
  schemaVersion: number;
  exportedAt: string;
  exportedDate: string;
  habitCount: number;
  completionCount: number;
  achievementCount: number;
  notificationCount: number;
  includesProfilePhoto: boolean;
}

export interface BitynBackupEnvelope {
  schemaVersion: number;
  metadata: BitynBackupMetadata;
  data: BitynState;
}

export interface InvalidCompletionReport {
  reason: 'invalid_date' | 'unknown_habit' | 'malformed_record';
  rawDate?: string;
  rawHabitId?: string;
}

export interface BackupInspectionSummary {
  schemaVersion: number;
  exportedAt: string | null;
  habitCount: number;
  completionCount: number;
  achievementCount: number;
  notificationCount: number;
  activeRemindersCount: number;
  includesProfilePhoto: boolean;
  duplicateCompletionsRemoved: number;
  invalidCompletions: InvalidCompletionReport[];
  integrityAnomalies: AuditedCompletionAnomaly[];
}

export type BackupInspectionResult =
  | {
      ok: true;
      state: BitynState;
      summary: BackupInspectionSummary;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Builds a complete, immutable JSON backup envelope without mutating source state.
 */
export function createBackupEnvelope(
  state: BitynState,
  now: Date = new Date(),
): BitynBackupEnvelope {
  const exportedAt = now.toISOString();
  const exportedDate = getLocalDateKey(now);
  // Deep-clone state to guarantee export never mutates live application data
  const clonedState: BitynState = JSON.parse(JSON.stringify(state)) as BitynState;

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    metadata: {
      app: 'BITYN',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt,
      exportedDate,
      habitCount: clonedState.habits.length,
      completionCount: clonedState.completions.length,
      achievementCount: Object.keys(clonedState.unlockedAchievements).length,
      notificationCount: (clonedState.notifications ?? []).length,
      includesProfilePhoto: Boolean(clonedState.profile.avatarDataUrl),
    },
    data: clonedState,
  };
}

export function serializeBackupJson(
  state: BitynState,
  now: Date = new Date(),
): string {
  return JSON.stringify(createBackupEnvelope(state, now), null, 2);
}

/**
 * Parses, checks schema compatibility, validates dates/habitId references/duplicates,
 * and runs Data Integrity Audit BEFORE any state is modified.
 * Supports both versioned BitynBackupEnvelope files and legacy raw BitynState backups.
 */
export function inspectAndValidateBackup(
  rawJson: string,
  todayKey: string = getLocalDateKey(),
): BackupInspectionResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Could not parse contents.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file must contain a valid JSON object.' };
  }

  const root = parsed as Record<string, unknown>;

  // Determine whether this is a versioned envelope or a legacy raw state backup
  let schemaVersion = 1;
  let exportedAt: string | null = null;
  let payload: unknown = root;

  if ('data' in root && root.data && typeof root.data === 'object') {
    const rawVersion = root.schemaVersion ?? (root.metadata as Record<string, unknown> | undefined)?.schemaVersion;
    if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 1) {
      return { ok: false, error: 'Invalid backup schema version.' };
    }
    if (rawVersion > BACKUP_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Unsupported backup schema version v${rawVersion}. This version of BITYN supports up to v${BACKUP_SCHEMA_VERSION}.`,
      };
    }
    schemaVersion = rawVersion;
    const meta = root.metadata as Record<string, unknown> | undefined;
    if (meta && typeof meta.app === 'string' && meta.app !== 'BITYN') {
      return {
        ok: false,
        error: `Incompatible backup source "${meta.app}". Expected a BITYN backup file.`,
      };
    }
    if (meta && typeof meta.exportedAt === 'string' && !Number.isNaN(Date.parse(meta.exportedAt))) {
      exportedAt = meta.exportedAt;
    }
    payload = root.data;
  } else {
    if ('version' in root) {
      if (
        typeof root.version !== 'number' ||
        !Number.isInteger(root.version) ||
        root.version < 1
      ) {
        return { ok: false, error: 'Invalid legacy backup version field.' };
      }
      if (root.version > BACKUP_SCHEMA_VERSION) {
        return {
          ok: false,
          error: `Unsupported backup version v${root.version}. This version of BITYN supports up to v${BACKUP_SCHEMA_VERSION}.`,
        };
      }
      schemaVersion = root.version;
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Backup payload is missing or corrupted.' };
  }

  const rawState = payload as Record<string, unknown>;
  if (!Array.isArray(rawState.habits) || !Array.isArray(rawState.completions)) {
    return {
      ok: false,
      error: 'Invalid BITYN backup structure: missing "habits" or "completions" arrays.',
    };
  }

  // Collect detailed completion diagnostics before sanitization
  const validHabitIds = new Set<string>();
  for (const h of rawState.habits) {
    if (h && typeof h === 'object') {
      const rec = h as Record<string, unknown>;
      if (typeof rec.id === 'string' && rec.id.trim() && typeof rec.name === 'string' && rec.name.trim()) {
        validHabitIds.add(rec.id);
      }
    }
  }

  const invalidCompletions: InvalidCompletionReport[] = [];
  const seenPairs = new Set<string>();
  let duplicateCompletionsRemoved = 0;

  for (const item of rawState.completions) {
    if (!item || typeof item !== 'object') {
      invalidCompletions.push({ reason: 'malformed_record' });
      continue;
    }
    const c = item as Record<string, unknown>;
    const rawHabitId = typeof c.habitId === 'string' ? c.habitId : undefined;
    const rawDate = typeof c.date === 'string' ? c.date : undefined;

    if (!rawHabitId || !validHabitIds.has(rawHabitId)) {
      invalidCompletions.push({
        reason: 'unknown_habit',
        rawHabitId,
        rawDate,
      });
      continue;
    }

    if (!rawDate || !isValidDateKey(rawDate)) {
      invalidCompletions.push({
        reason: 'invalid_date',
        rawHabitId,
        rawDate,
      });
      continue;
    }

    const pair = `${rawHabitId}::${rawDate}`;
    if (seenPairs.has(pair)) {
      duplicateCompletionsRemoved += 1;
    } else {
      seenPairs.add(pair);
    }
  }

  // Run canonical sanitization
  const sanitized = parseAndValidateImport(JSON.stringify(payload));
  if (!sanitized.ok) {
    return { ok: false, error: sanitized.error };
  }

  const integrityAnomalies = auditCompletionIntegrity(
    sanitized.state.habits,
    sanitized.state.completions,
    todayKey,
  );

  const activeRemindersCount = sanitized.state.habits.filter(
    (h) => !h.archived && h.reminder?.enabled,
  ).length;

  return {
    ok: true,
    state: sanitized.state,
    summary: {
      schemaVersion,
      exportedAt,
      habitCount: sanitized.state.habits.length,
      completionCount: sanitized.state.completions.length,
      achievementCount: Object.keys(sanitized.state.unlockedAchievements).length,
      notificationCount: (sanitized.state.notifications ?? []).length,
      activeRemindersCount,
      includesProfilePhoto: Boolean(sanitized.state.profile.avatarDataUrl),
      duplicateCompletionsRemoved,
      invalidCompletions,
      integrityAnomalies,
    },
  };
}

/**
 * Merges an incoming validated backup into the current state:
 * - Preserves all existing habits and completions.
 * - Adds missing habits (and updates matching habit IDs only if incoming is strictly newer).
 * - Deduplicates completions strictly by (habitId, date) so no duplicate records are created.
 * - Preserves relational integrity for notifications and deliveredReminders.
 * - Preserves the user's current profile and preferences.
 */
export function mergeBitynStates(
  current: BitynState,
  incoming: BitynState,
): {
  merged: BitynState;
  addedHabits: number;
  addedCompletions: number;
} {
  // Merge habits by stable id
  const habitMap = new Map<string, Habit>();
  for (const h of current.habits) {
    habitMap.set(h.id, h);
  }

  let addedHabits = 0;
  for (const h of incoming.habits) {
    const existing = habitMap.get(h.id);
    if (!existing) {
      habitMap.set(h.id, h);
      addedHabits += 1;
    } else if (h.updatedAt > existing.updatedAt) {
      habitMap.set(h.id, h);
    }
  }
  const mergedHabits = Array.from(habitMap.values());
  const validHabitIds = new Set(mergedHabits.map((h) => h.id));

  // Merge completions with strict (habitId, date) deduplication
  const seenPairs = new Set<string>();
  const mergedCompletions: CompletionRecord[] = [];

  for (const c of current.completions) {
    if (!validHabitIds.has(c.habitId)) continue;
    const pair = `${c.habitId}::${c.date}`;
    if (seenPairs.has(pair)) continue;
    seenPairs.add(pair);
    mergedCompletions.push(c);
  }

  let addedCompletions = 0;
  for (const c of incoming.completions) {
    if (!validHabitIds.has(c.habitId)) continue;
    const pair = `${c.habitId}::${c.date}`;
    if (seenPairs.has(pair)) continue;
    seenPairs.add(pair);
    mergedCompletions.push(c);
    addedCompletions += 1;
  }

  // Merge unlocked achievements (keep earliest unlock timestamp)
  const mergedAchievements: Record<string, UnlockedAchievement> = {
    ...current.unlockedAchievements,
  };
  for (const [id, rec] of Object.entries(incoming.unlockedAchievements)) {
    const existing = mergedAchievements[id];
    if (!existing || rec.unlockedAt < existing.unlockedAt) {
      mergedAchievements[id] = rec;
    }
  }

  // Merge notifications preserving valid habitId references and read states
  const notifMap = new Map<string, AppNotification>();
  for (const n of current.notifications ?? []) {
    if (validHabitIds.has(n.habitId)) notifMap.set(n.id, n);
  }
  for (const n of incoming.notifications ?? []) {
    if (validHabitIds.has(n.habitId) && !notifMap.has(n.id)) {
      notifMap.set(n.id, n);
    }
  }
  const mergedNotifications = Array.from(notifMap.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);

  // Merge delivered reminder keys
  const mergedDelivered: Record<string, string> = {
    ...(incoming.deliveredReminders ?? {}),
    ...(current.deliveredReminders ?? {}),
  };

  // Preserve current user profile, restoring an incoming profile photo only if current has none
  const mergedProfile =
    !current.profile.avatarDataUrl && incoming.profile.avatarDataUrl
      ? { ...current.profile, avatarDataUrl: incoming.profile.avatarDataUrl }
      : current.profile;

  return {
    merged: {
      ...current,
      profile: mergedProfile,
      habits: mergedHabits,
      completions: mergedCompletions,
      unlockedAchievements: mergedAchievements,
      notifications: mergedNotifications,
      deliveredReminders: mergedDelivered,
    },
    addedHabits,
    addedCompletions,
  };
}
