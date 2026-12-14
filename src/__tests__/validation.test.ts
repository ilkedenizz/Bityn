import { describe, expect, it } from 'vitest';
import {
  parseAndValidateImport,
  validateHabitInput,
  validateUsername,
} from '../utils/validation';

describe('validation & import sanitization', () => {
  it('validates habit form inputs', () => {
    const empty = validateHabitInput({
      name: '   ',
      description: '',
      color: '#39D353',
      schedule: { type: 'daily' },
    });
    expect(empty.valid).toBe(false);
    expect(empty.errors.name).toBeTruthy();

    const emptyWeekdays = validateHabitInput({
      name: 'Run',
      description: '',
      color: '#39D353',
      schedule: { type: 'weekdays', weekdays: [] },
    });
    expect(emptyWeekdays.valid).toBe(false);
    expect(emptyWeekdays.errors.schedule).toBeTruthy();

    const valid = validateHabitInput({
      name: 'Ship code',
      description: 'At least one focused session',
      color: '#39D353',
      schedule: { type: 'weekly', weeklyTarget: 5 },
    });
    expect(valid.valid).toBe(true);
  });

  it('validates usernames properly', () => {
    expect(validateUsername('dev_builder-1')).toBeNull();
    expect(validateUsername('a')).not.toBeNull();
    expect(validateUsername('bad name!')).not.toBeNull();
  });

  it('deduplicates completion records and rejects invalid JSON during import', () => {
    const bad = parseAndValidateImport('{not json');
    expect(bad.ok).toBe(false);

    const payload = JSON.stringify({
      version: 1,
      profile: { username: 'octo_dev', displayName: 'Octo', bio: 'Hi' },
      preferences: { theme: 'dark', graphPalette: 'github', weekStartsOn: 1 },
      habits: [
        {
          id: 'h1',
          name: 'Focus',
          description: '',
          color: '#39D353',
          schedule: { type: 'daily' },
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      completions: [
        { id: 'c1', habitId: 'h1', date: '2026-12-14', completedAt: '2026-12-14T10:00:00Z' },
        { id: 'c2', habitId: 'h1', date: '2026-12-14', completedAt: '2026-12-14T12:00:00Z' },
        { id: 'c3', habitId: 'ghost', date: '2026-12-14', completedAt: '2026-12-14T12:00:00Z' },
      ],
    });

    const res = parseAndValidateImport(payload);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.habits).toHaveLength(1);
      expect(res.state.completions).toHaveLength(1); // duplicate + orphan stripped
    }
  });
});
