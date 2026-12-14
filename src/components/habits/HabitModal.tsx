import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Habit, ScheduleType, WeekdayIndex } from '../../domain/types';
import {
  DEFAULT_HABIT_ICON,
  HABIT_COLORS,
  HABIT_ICONS,
  WEEKDAY_LABELS,
} from '../../domain/constants';
import { validateHabitInput, type HabitFormInput } from '../../utils/validation';
import { HabitIcon } from './HabitIcon';

interface HabitModalProps {
  open: boolean;
  editingHabit?: Habit | null;
  onClose: () => void;
  onSubmit: (input: HabitFormInput) => void;
}

const ALL_WEEKDAYS: WeekdayIndex[] = [1, 2, 3, 4, 5, 6, 0];

export function HabitModal({ open, editingHabit, onClose, onSubmit }: HabitModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(HABIT_COLORS[0].hex);
  const [icon, setIcon] = useState<string>(DEFAULT_HABIT_ICON);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('daily');
  const [weekdays, setWeekdays] = useState<WeekdayIndex[]>([1, 2, 3, 4, 5]);
  const [weeklyTarget, setWeeklyTarget] = useState<number>(4);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (editingHabit) {
      setName(editingHabit.name);
      setDescription(editingHabit.description);
      setColor(editingHabit.color);
      setIcon(editingHabit.icon ?? DEFAULT_HABIT_ICON);
      setScheduleType(editingHabit.schedule.type);
      setWeekdays(editingHabit.schedule.weekdays ?? [1, 2, 3, 4, 5]);
      setWeeklyTarget(editingHabit.schedule.weeklyTarget ?? 4);
    } else {
      setName('');
      setDescription('');
      setColor(HABIT_COLORS[0].hex);
      setIcon(DEFAULT_HABIT_ICON);
      setScheduleType('daily');
      setWeekdays([1, 2, 3, 4, 5]);
      setWeeklyTarget(4);
    }
    setErrors({});
  }, [open, editingHabit]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggleWeekday = (day: WeekdayIndex) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const input: HabitFormInput = {
      name,
      description,
      color,
      icon,
      schedule:
        scheduleType === 'daily'
          ? { type: 'daily' }
          : scheduleType === 'weekdays'
            ? { type: 'weekdays', weekdays }
            : { type: 'weekly', weeklyTarget },
    };

    const result = validateHabitInput(input);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    onSubmit(input);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide w-full max-w-lg rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-5 py-4">
          <h2
            id="habit-modal-title"
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            {editingHabit ? 'Edit habit' : 'Create new habit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-4 px-5 py-4">
            {/* Name */}
            <div>
              <label
                htmlFor="habit-name-input"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Habit name <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="habit-name-input"
                type="text"
                autoFocus
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Ship 1 meaningful PR, Read 20 pages, Run 5km"
                className="mt-1.5 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--green-bright)] focus:outline-none"
              />
              {errors.name && (
                <p className="mt-1 text-[11px] text-[var(--danger)]">{errors.name}</p>
              )}
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="habit-desc-input"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Description <span className="text-[var(--text-muted)]">(optional)</span>
              </label>
              <textarea
                id="habit-desc-input"
                rows={2}
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Define your clear completion criteria..."
                className="mt-1.5 w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--green-bright)] focus:outline-none"
              />
              {errors.description && (
                <p className="mt-1 text-[11px] text-[var(--danger)]">
                  {errors.description}
                </p>
              )}
            </div>

            {/* Color picker */}
            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                Tracker color
              </span>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {HABIT_COLORS.map((swatch) => {
                  const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setColor(swatch.hex)}
                      aria-label={swatch.name}
                      aria-pressed={selected}
                      className={`flex h-7 w-7 items-center justify-center rounded-md border transition-transform ${
                        selected
                          ? 'scale-110 border-[var(--text-primary)]'
                          : 'border-[var(--border-default)] hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected && (
                        <span className="h-2 w-2 rounded-full bg-[#0D1117]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Icon picker */}
            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                Icon
              </span>
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {HABIT_ICONS.map((item) => {
                  const selected = icon === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setIcon(item.id)}
                      aria-label={item.label}
                      aria-pressed={selected}
                      title={item.label}
                      style={
                        selected
                          ? {
                              borderColor: color,
                              backgroundColor: `${color}1F`,
                              color,
                            }
                          : undefined
                      }
                      className={`flex h-9 items-center justify-center rounded-md border transition-colors ${
                        selected
                          ? ''
                          : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <HabitIcon name={item.id} className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Schedule */}
            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                Schedule
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'daily', label: 'Daily', desc: 'Every day' },
                    { id: 'weekdays', label: 'Weekdays', desc: 'Specific days' },
                    { id: 'weekly', label: 'Weekly goal', desc: 'X days / week' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setScheduleType(opt.id);
                      setErrors((prev) => ({ ...prev, schedule: '' }));
                    }}
                    className={`rounded-md border px-3 py-2 text-left transition-colors ${
                      scheduleType === opt.id
                        ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/15'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>

              {scheduleType === 'weekdays' && (
                <div className="mt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_WEEKDAYS.map((day) => {
                      const active = weekdays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleWeekday(day)}
                          aria-pressed={active}
                          className={`rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors ${
                            active
                              ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/25 text-[var(--text-primary)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {WEEKDAY_LABELS[day].short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {scheduleType === 'weekly' && (
                <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Target completions per week
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setWeeklyTarget(n)}
                        className={`h-7 w-7 rounded font-mono text-xs font-medium transition-colors ${
                          weeklyTarget === n
                            ? 'bg-[var(--green-primary)] text-white'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {errors.schedule && (
                <p className="mt-1.5 text-[11px] text-[var(--danger)]">{errors.schedule}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 rounded-b-lg border-t border-[var(--border-muted)] bg-[var(--bg-canvas)]/50 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--green-primary)] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
            >
              {editingHabit ? 'Save changes' : 'Create habit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
