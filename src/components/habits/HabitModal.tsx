import React, { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import type { Habit, ScheduleType, WeekdayIndex } from '../../domain/types';
import {
  DEFAULT_HABIT_ICON,
  DEFAULT_NOTIFICATION_PREFERENCES,
  HABIT_COLORS,
  HABIT_ICONS,
  WEEKDAY_LABELS,
} from '../../domain/constants';
import { validateHabitInput, type HabitFormInput } from '../../utils/validation';
import { useApp } from '../../context/AppContext';
import { getNotificationPreferences } from '../../utils/reminders';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import { triggerWarningHaptic } from '../../platform/haptics';
import { HabitIcon } from './HabitIcon';

interface HabitModalProps {
  open: boolean;
  editingHabit?: Habit | null;
  onClose: () => void;
  onSubmit: (input: HabitFormInput) => void;
}

const ALL_WEEKDAYS: WeekdayIndex[] = [1, 2, 3, 4, 5, 6, 0];

export function HabitModal({ open, editingHabit, onClose, onSubmit }: HabitModalProps) {
  const { state } = useApp();
  const notifPrefs = getNotificationPreferences(state.preferences.notifications);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(HABIT_COLORS[0].hex);
  const [icon, setIcon] = useState<string>(DEFAULT_HABIT_ICON);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('daily');
  const [weekdays, setWeekdays] = useState<WeekdayIndex[]>([1, 2, 3, 4, 5]);
  const [weeklyTarget, setWeeklyTarget] = useState<number>(4);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState(
    DEFAULT_NOTIFICATION_PREFERENCES.defaultReminderTime,
  );
  const [useCustomReminderDays, setUseCustomReminderDays] = useState(false);
  const [reminderDays, setReminderDays] = useState<WeekdayIndex[]>([1, 2, 3, 4, 5]);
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
      setReminderEnabled(Boolean(editingHabit.reminder?.enabled));
      setReminderTime(
        editingHabit.reminder?.time ?? notifPrefs.defaultReminderTime,
      );
      const hasCustomDays = Boolean(
        editingHabit.reminder?.days && editingHabit.reminder.days.length > 0,
      );
      setUseCustomReminderDays(hasCustomDays);
      setReminderDays(editingHabit.reminder?.days ?? [1, 2, 3, 4, 5]);
    } else {
      setName('');
      setDescription('');
      setColor(HABIT_COLORS[0].hex);
      setIcon(DEFAULT_HABIT_ICON);
      setScheduleType('daily');
      setWeekdays([1, 2, 3, 4, 5]);
      setWeeklyTarget(4);
      setReminderEnabled(false);
      setReminderTime(notifPrefs.defaultReminderTime);
      setUseCustomReminderDays(false);
      setReminderDays([1, 2, 3, 4, 5]);
    }
    setErrors({});
  }, [open, editingHabit, notifPrefs.defaultReminderTime]);

  const modalRef = useModalAccessibility(open, onClose);

  if (!open) return null;

  const toggleWeekday = (day: WeekdayIndex) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
    if (errors.schedule) {
      setErrors((prev) => ({ ...prev, schedule: '' }));
    }
  };

  const toggleReminderDay = (day: WeekdayIndex) => {
    setReminderDays((prev) =>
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
      reminder: {
        enabled: reminderEnabled,
        time: reminderTime,
        ...(useCustomReminderDays && reminderDays.length > 0
          ? { days: reminderDays }
          : {}),
      },
    };

    const result = validateHabitInput(input);
    if (!result.valid) {
      setErrors(result.errors);
      void triggerWarningHaptic();
      return;
    }

    onSubmit(input);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bityn-modal-panel bityn-safe-bottom animate-fade-slide flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl sm:max-h-[90vh] sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-muted)] px-5 py-3.5 sm:py-4">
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
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-5 py-4 pb-[calc(1.25rem+var(--keyboard-height,0px))] sm:pb-4">
            {/* Name */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="habit-name-input"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Habit name <span className="text-[var(--danger)]">*</span>
                </label>
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {name.trim().length}/60
                </span>
              </div>
              <input
                id="habit-name-input"
                type="text"
                autoFocus
                maxLength={60}
                value={name}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'habit-name-error' : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Ship 1 meaningful PR, Read 20 pages, Run 5km"
                className={`mt-1.5 w-full rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none ${
                  errors.name
                    ? 'border-[var(--danger)] focus:border-[var(--danger)]'
                    : 'border-[var(--border-default)] focus:border-[var(--green-bright)]'
                }`}
              />
              {errors.name && (
                <p id="habit-name-error" role="alert" className="mt-1 text-[11px] text-[var(--danger)]">
                  {errors.name}
                </p>
              )}
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="habit-desc-input"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Description <span className="text-[var(--text-muted)]">(optional)</span>
                </label>
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {description.trim().length}/200
                </span>
              </div>
              <textarea
                id="habit-desc-input"
                rows={2}
                maxLength={200}
                value={description}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'habit-desc-error' : undefined}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Define your clear completion criteria..."
                className="mt-1.5 w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--green-bright)] focus:outline-none"
              />
              {errors.description && (
                <p id="habit-desc-error" role="alert" className="mt-1 text-[11px] text-[var(--danger)]">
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
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Target completions per week
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={weeklyTarget === n}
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
                <p role="alert" className="mt-1.5 text-[11px] text-[var(--danger)]">{errors.schedule}</p>
              )}
            </div>

            {/* Per-habit Reminder */}
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Bell className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <div>
                    <span className="block text-xs font-medium text-[var(--text-primary)]">
                      Habit reminder
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Optional local nudge if not yet completed that day
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminderEnabled}
                  aria-label="Toggle habit reminder"
                  onClick={() => setReminderEnabled((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                    reminderEnabled
                      ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                      reminderEnabled ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {reminderEnabled && (
                <div className="mt-3 space-y-3 border-t border-[var(--border-muted)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="habit-reminder-time"
                      className="text-xs text-[var(--text-secondary)]"
                    >
                      Reminder time (local)
                    </label>
                    <input
                      id="habit-reminder-time"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => {
                        setReminderTime(e.target.value);
                        if (errors.reminder) setErrors((prev) => ({ ...prev, reminder: '' }));
                      }}
                      className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--text-secondary)]">
                        Reminder days
                      </span>
                      <div className="flex items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setUseCustomReminderDays(false)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            !useCustomReminderDays
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Follow schedule
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseCustomReminderDays(true)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            useCustomReminderDays
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Specific days
                        </button>
                      </div>
                    </div>

                    {useCustomReminderDays && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ALL_WEEKDAYS.map((day) => {
                          const active = reminderDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggleReminderDay(day)}
                              aria-pressed={active}
                              className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors ${
                                active
                                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/25 text-[var(--text-primary)]'
                                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {WEEKDAY_LABELS[day].short}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {!notifPrefs.enabled && (
                    <p className="text-[11px] text-[var(--warning)]">
                      Global reminders are currently off in Settings. Turn them on there when you want reminders to fire.
                    </p>
                  )}

                  {errors.reminder && (
                    <p role="alert" className="text-[11px] text-[var(--danger)]">
                      {errors.reminder}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 rounded-b-lg border-t border-[var(--border-muted)] bg-[var(--bg-canvas)]/50 px-5 py-3">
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
