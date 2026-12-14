import { describe, expect, it } from 'vitest';
import type { BitynState } from '../domain/types';
import { BACKUP_SCHEMA_VERSION, createDefaultState } from '../domain/constants';
import {
  createBackupEnvelope,
  inspectAndValidateBackup,
  mergeBitynStates,
  serializeBackupJson,
} from '../utils/backup';
import {
  escapeCsvCell,
  exportCompletionsToCsv,
  exportHabitsToCsv,
  exportStatisticsToCsv,
} from '../utils/csvExport';

function buildRichState(): BitynState {
  const base = createDefaultState('2026-12-01T08:00:00.000Z');
  return {
    ...base,
    profile: {
      username: 'ilke_dev',
      displayName: 'Ilke',
      bio: 'Shipping BITYN',
      joinedAt: '2026-12-01T08:00:00.000Z',
    },
    preferences: {
      ...base.preferences,
      notifications: {
        enabled: true,
        browserNotificationsEnabled: false,
        defaultReminderTime: '08:30',
        soundEnabled: true,
      },
    },
    habits: [
      {
        id: 'hab_code',
        name: 'Ship Code, Daily',
        description: 'Write "clean" TypeScript',
        color: '#39D353',
        icon: 'Code2',
        schedule: { type: 'daily' },
        reminder: { enabled: true, time: '09:00', days: [1, 2, 3, 4, 5] },
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-14T08:00:00.000Z',
      },
    ],
    completions: [
      {
        id: 'hab_code_2026-12-13',
        habitId: 'hab_code',
        date: '2026-12-13',
        completedAt: '2026-12-13T18:00:00.000Z',
      },
      {
        id: 'hab_code_2026-12-14',
        habitId: 'hab_code',
        date: '2026-12-14',
        completedAt: '2026-12-14T18:00:00.000Z',
      },
    ],
    unlockedAchievements: {
      'first-commit': { id: 'first-commit', unlockedAt: '2026-12-13T18:00:00.000Z' },
    },
    notifications: [
      {
        id: 'notif_1',
        habitId: 'hab_code',
        habitName: 'Ship Code, Daily',
        habitColor: '#39D353',
        date: '2026-12-14',
        scheduledTime: '09:00',
        title: 'Reminder: Ship Code, Daily',
        message: 'Scheduled for 09:00',
        createdAt: '2026-12-14T09:00:00.000Z',
        read: false,
      },
    ],
    deliveredReminders: {
      'hab_code::2026-12-14::09:00': '2026-12-14T09:00:00.000Z',
    },
  };
}

describe('backup, import validation, merge/replace, and CSV export', () => {
  it('performs full JSON export/import round-trip without mutating source state', () => {
    const source = buildRichState();
    const beforeSnapshot = JSON.stringify(source);

    const json = serializeBackupJson(source, new Date(2026, 11, 14, 19, 0, 0));
    expect(JSON.stringify(source)).toBe(beforeSnapshot);

    const envelope = JSON.parse(json);
    expect(envelope.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(envelope.metadata.app).toBe('BITYN');
    expect(envelope.metadata.exportedDate).toBe('2026-12-14');
    expect(envelope.metadata.habitCount).toBe(1);
    expect(envelope.metadata.completionCount).toBe(2);

    const inspected = inspectAndValidateBackup(json, '2026-12-14');
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;

    expect(inspected.summary.schemaVersion).toBe(1);
    expect(inspected.summary.habitCount).toBe(1);
    expect(inspected.summary.completionCount).toBe(2);
    expect(inspected.summary.achievementCount).toBe(1);
    expect(inspected.summary.activeRemindersCount).toBe(1);
    expect(inspected.summary.invalidCompletions).toHaveLength(0);
    expect(inspected.summary.integrityAnomalies).toHaveLength(0);

    expect(inspected.state.profile.username).toBe('ilke_dev');
    expect(inspected.state.preferences.notifications?.defaultReminderTime).toBe('08:30');
    expect(inspected.state.habits[0].reminder?.time).toBe('09:00');
    expect(inspected.state.notifications).toHaveLength(1);
  });

  it('rejects corrupted JSON and unsupported/incompatible schemas while preserving existing data', () => {
    const existing = buildRichState();
    const existingCopy = JSON.stringify(existing);

    const badJson = inspectAndValidateBackup('{not valid json', '2026-12-14');
    expect(badJson.ok).toBe(false);

    const futureSchema = inspectAndValidateBackup(
      JSON.stringify({ schemaVersion: 99, metadata: { app: 'BITYN' }, data: existing }),
      '2026-12-14',
    );
    expect(futureSchema.ok).toBe(false);
    if (!futureSchema.ok) {
      expect(futureSchema.error).toContain('v99');
    }

    const wrongApp = inspectAndValidateBackup(
      JSON.stringify({ schemaVersion: 1, metadata: { app: 'OTHER_APP' }, data: existing }),
      '2026-12-14',
    );
    expect(wrongApp.ok).toBe(false);

    const missingArrays = inspectAndValidateBackup(
      JSON.stringify({ schemaVersion: 1, data: { profile: {} } }),
      '2026-12-14',
    );
    expect(missingArrays.ok).toBe(false);

    // Existing state remained completely untouched
    expect(JSON.stringify(existing)).toBe(existingCopy);
  });

  it('reports invalid dates, unknown habitIds, duplicates, and Data Integrity anomalies', () => {
    const state = buildRichState();
    const raw = JSON.stringify({
      schemaVersion: 1,
      metadata: { app: 'BITYN', schemaVersion: 1, exportedAt: '2026-12-14T10:00:00Z' },
      data: {
        ...state,
        completions: [
          ...state.completions,
          // duplicate of 2026-12-14
          { id: 'dup', habitId: 'hab_code', date: '2026-12-14', completedAt: '2026-12-14T19:00:00Z' },
          // invalid date
          { id: 'bad_date', habitId: 'hab_code', date: '2026-02-30', completedAt: '2026-12-14T19:00:00Z' },
          // unknown habit
          { id: 'ghost', habitId: 'hab_ghost', date: '2026-12-14', completedAt: '2026-12-14T19:00:00Z' },
          // pre-creation anomaly (habit created 2026-12-01)
          { id: 'early', habitId: 'hab_code', date: '2025-12-20', completedAt: '2026-12-14T19:00:00Z' },
        ],
      },
    });

    const res = inspectAndValidateBackup(raw, '2026-12-14');
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.summary.duplicateCompletionsRemoved).toBe(1);
    expect(res.summary.invalidCompletions).toHaveLength(2);
    expect(res.summary.integrityAnomalies).toHaveLength(1);
    expect(res.summary.integrityAnomalies[0].reason).toBe('before_habit_created');
  });

  it('merges states without duplicate completions while preserving relational integrity', () => {
    const current = buildRichState();
    const incoming = buildRichState();
    incoming.habits.push({
      id: 'hab_read',
      name: 'Read',
      description: '',
      color: '#58A6FF',
      icon: 'BookOpen',
      schedule: { type: 'daily' },
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
    });
    incoming.completions.push(
      // overlaps with current 2026-12-14 -> must NOT duplicate
      { id: 'dup_overlap', habitId: 'hab_code', date: '2026-12-14', completedAt: '2026-12-14T20:00:00Z' },
      // genuinely new completion -> must be added
      { id: 'new_read', habitId: 'hab_read', date: '2026-12-14', completedAt: '2026-12-14T20:00:00Z' },
    );

    const { merged, addedHabits, addedCompletions } = mergeBitynStates(current, incoming);
    expect(addedHabits).toBe(1);
    expect(addedCompletions).toBe(1);
    expect(merged.habits).toHaveLength(2);
    expect(merged.completions).toHaveLength(3);
    expect(
      merged.completions.filter((c) => c.habitId === 'hab_code' && c.date === '2026-12-14'),
    ).toHaveLength(1);
    expect(merged.profile.username).toBe('ilke_dev');
  });

  it('creates an accurate pre-replace safety backup before replacing workspace data', () => {
    const current = buildRichState();
    const preReplace = createBackupEnvelope(current, new Date(2026, 11, 14, 19, 30, 0));

    expect(preReplace.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(preReplace.data.habits).toHaveLength(1);
    expect(preReplace.data.completions).toHaveLength(2);
    expect(preReplace.metadata.exportedDate).toBe('2026-12-14');
  });

  it('exports Excel & Google Sheets compatible CSV files with BOM, escaping, and formula protection', () => {
    const state = buildRichState();
    // Test cell escaping & formula-injection guard
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");

    const habitsCsv = exportHabitsToCsv(state.habits, state.completions, '2026-12-14', 1);
    expect(habitsCsv.startsWith('\uFEFF')).toBe(true);
    expect(habitsCsv).toContain('Habit ID,Name,Description');
    expect(habitsCsv).toContain('"Ship Code, Daily"');
    expect(habitsCsv).toContain('"Write ""clean"" TypeScript"');
    expect(habitsCsv).toContain('\r\n');

    const completionsCsv = exportCompletionsToCsv(state.habits, state.completions);
    expect(completionsCsv.startsWith('\uFEFF')).toBe(true);
    expect(completionsCsv).toContain('Completion ID,Date,Habit ID,Habit Name');
    expect(completionsCsv).toContain('2026-12-14');
    expect(completionsCsv).toContain('2026-12-13');

    const statsCsv = exportStatisticsToCsv(state.habits, state.completions, '2026-12-14', 1);
    expect(statsCsv.startsWith('\uFEFF')).toBe(true);
    expect(statsCsv).toContain('7-Day Rate (%),30-Day Rate (%),Overall Rate (%)');
    expect(statsCsv).toContain('hab_code');
  });
});
