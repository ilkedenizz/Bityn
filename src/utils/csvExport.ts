import type { CompletionRecord, Habit } from '../domain/types';
import { calculateHabitStats } from './analytics';
import { describeSchedule, getLocalDateKey, toLocalDateKey } from './dates';
import { describeReminderDays } from './reminders';

const UTF8_BOM = '\uFEFF';
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV field for Excel & Google Sheets (RFC 4180)
 * and guards string values against spreadsheet formula injection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Protect string cells that start with spreadsheet formula triggers
  if (typeof value === 'string' && FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvDocument(headers: string[], rows: Array<Array<string | number | boolean>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `${UTF8_BOM}${[headerLine, ...dataLines].join('\r\n')}\r\n`;
}

/**
 * Exports Habits with schedule, reminder settings, and summary stats to CSV.
 */
export function exportHabitsToCsv(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): string {
  const headers = [
    'Habit ID',
    'Name',
    'Description',
    'Color',
    'Icon',
    'Schedule',
    'Reminder Enabled',
    'Reminder Time',
    'Reminder Days',
    'Created Date',
    'Total Completions',
    'Current Streak',
    'Longest Streak',
  ];

  const rows = habits.map((habit) => {
    const stats = calculateHabitStats(habit, completions, todayKey, weekStartsOn);
    return [
      habit.id,
      habit.name,
      habit.description,
      habit.color,
      habit.icon ?? 'Target',
      describeSchedule(habit),
      habit.reminder?.enabled ? 'Yes' : 'No',
      habit.reminder?.enabled ? habit.reminder.time : '',
      habit.reminder?.enabled ? describeReminderDays(habit) : '',
      toLocalDateKey(habit.createdAt),
      stats.totalCompletions,
      stats.streak.current,
      stats.streak.longest,
    ];
  });

  return buildCsvDocument(headers, rows);
}

/**
 * Exports all completion records sorted by date descending to CSV.
 */
export function exportCompletionsToCsv(
  habits: Habit[],
  completions: CompletionRecord[],
): string {
  const habitMap = new Map(habits.map((h) => [h.id, h]));
  const headers = [
    'Completion ID',
    'Date',
    'Habit ID',
    'Habit Name',
    'Schedule',
    'Completed At (ISO)',
  ];

  const sorted = [...completions].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((record) => {
    const habit = habitMap.get(record.habitId);
    return [
      record.id,
      record.date,
      record.habitId,
      habit?.name ?? 'Unknown habit',
      habit ? describeSchedule(habit) : '',
      record.completedAt,
    ];
  });

  return buildCsvDocument(headers, rows);
}

/**
 * Exports per-habit statistics and consistency rates to CSV.
 */
export function exportStatisticsToCsv(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string = getLocalDateKey(),
  weekStartsOn: 0 | 1 = 1,
): string {
  const headers = [
    'Habit ID',
    'Habit Name',
    'Schedule',
    'Current Streak',
    'Streak Unit',
    'Longest Streak',
    'Total Completions',
    '7-Day Rate (%)',
    '30-Day Rate (%)',
    'Overall Rate (%)',
    'This Week Count',
    'This Week Target',
  ];

  const rows = habits
    .filter((h) => !h.archived)
    .map((habit) => {
      const stats = calculateHabitStats(habit, completions, todayKey, weekStartsOn);
      return [
        habit.id,
        habit.name,
        describeSchedule(habit),
        stats.streak.current,
        stats.streak.unit,
        stats.streak.longest,
        stats.totalCompletions,
        stats.last7DaysRate,
        stats.last30DaysRate,
        stats.overallRate,
        stats.thisWeekCount,
        stats.thisWeekTarget,
      ];
    });

  return buildCsvDocument(headers, rows);
}
