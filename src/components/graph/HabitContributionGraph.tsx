import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import type { CompletionRecord, Habit, ThemeMode } from '../../domain/types';
import { WEEKDAY_LABELS } from '../../domain/constants';
import {
  buildHabitContributionGrid,
  getHabitAvailableYears,
  type GraphPeriod,
  type HabitContributionDay,
} from '../../utils/analytics';
import { generateHabitColorScale } from '../../utils/colors';
import { formatReadableDate, toLocalDateKey } from '../../utils/dates';

interface HabitContributionGraphProps {
  habit: Habit;
  completions: CompletionRecord[];
  theme: ThemeMode;
  weekStartsOn?: 0 | 1;
  todayKey: string;
  variant?: 'preview' | 'full';
  /** Number of rolling days for preview mode (default 140 = 20 weeks) */
  previewDays?: number;
  /** Called only when the user explicitly confirms completing/undoing a non-future date */
  onToggleDate?: (dateKey: string) => void;
  /** Optional override when clicking a preview cell opens detail instead of toggling */
  onPreviewCellClick?: () => void;
}

interface TooltipState {
  day: HabitContributionDay;
  x: number;
  y: number;
}

export function HabitContributionGraph({
  habit,
  completions,
  theme,
  weekStartsOn = 1,
  todayKey,
  variant = 'full',
  previewDays = 140,
  onToggleDate,
  onPreviewCellClick,
}: HabitContributionGraphProps) {
  const currentYear = Number(todayKey.slice(0, 4));
  const [period, setPeriod] = useState<GraphPeriod>('rolling');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // Reset local graph view state cleanly when switching to another habit
  useEffect(() => {
    setPeriod('rolling');
    setSelectedDateKey(null);
    setTooltip(null);
  }, [habit.id]);

  const availableYears = useMemo(
    () => getHabitAvailableYears(habit, completions, todayKey),
    [habit, completions, todayKey],
  );

  const grid = useMemo(
    () =>
      buildHabitContributionGrid(habit, completions, {
        period: variant === 'preview' ? 'rolling' : period,
        rollingDays: variant === 'preview' ? previewDays : 365,
        weekStartsOn,
        todayKey,
      }),
    [habit, completions, variant, period, previewDays, weekStartsOn, todayKey],
  );

  const selectedDay = useMemo(() => {
    if (!selectedDateKey) return null;
    for (const week of grid.weeks) {
      const found = week.find((d) => d.date === selectedDateKey && d.isInRange);
      if (found) return found;
    }
    return null;
  }, [grid.weeks, selectedDateKey]);

  const habitCreatedDate = useMemo(
    () => toLocalDateKey(habit.createdAt),
    [habit.createdAt],
  );

  const scale = useMemo(
    () => generateHabitColorScale(habit.color, theme),
    [habit.color, theme],
  );

  const weekdayOrder =
    weekStartsOn === 1
      ? ([1, 2, 3, 4, 5, 6, 0] as const)
      : ([0, 1, 2, 3, 4, 5, 6] as const);

  const labelRowIndices = new Set([1, 3, 5]);
  const cellSize = variant === 'preview' ? 10 : 11;
  const cellGap = 3;
  const pitch = cellSize + cellGap;

  const minYear = Math.min(...availableYears, currentYear - 3);
  const canGoPrevYear = period === 'rolling' || period > minYear;
  const canGoNextYear = period !== 'rolling';

  const handlePrevYear = () => {
    if (period === 'rolling') {
      setPeriod(currentYear);
    } else if (period > minYear) {
      setPeriod(period - 1);
    }
    setSelectedDateKey(null);
  };

  const handleNextYear = () => {
    if (typeof period === 'number') {
      if (period >= currentYear) {
        setPeriod('rolling');
      } else {
        setPeriod(period + 1);
      }
    }
    setSelectedDateKey(null);
  };

  const handleCellClick = (day: HabitContributionDay) => {
    if (day.isFuture || !day.isInRange) return;
    if (variant === 'preview') {
      onPreviewCellClick?.();
      return;
    }
    // Select the day for explicit inspection & action instead of mutating silently on click
    setSelectedDateKey((prev) => (prev === day.date ? null : day.date));
  };

  const renderTooltip = () => {
    if (!tooltip) return null;
    const { day } = tooltip;
    const statusLabel = day.isFuture
      ? 'Future date (locked)'
      : day.completed
        ? 'Completed'
        : day.scheduled
          ? 'Not completed'
          : 'No completion';

    return (
      <div
        role="tooltip"
        style={{
          left: `${Math.min(Math.max(tooltip.x, 120), window.innerWidth - 120)}px`,
          top: `${Math.max(tooltip.y - 10, 16)}px`,
        }}
        className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-full rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs shadow-xl"
      >
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: day.completed ? habit.color : 'var(--text-muted)' }}
          />
          <span>{statusLabel}</span>
        </div>
        <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
          {formatReadableDate(day.date)}
        </div>
        {day.completed && (
          <div className="mt-1 font-mono text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
            7d momentum: {day.rolling7Count}/7 · Level {day.level}
          </div>
        )}
      </div>
    );
  };

  if (variant === 'preview') {
    return (
      <div className="relative">
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-max">
            {/* Compact month labels */}
            <div
              className="relative mb-1 h-3.5"
              style={{ width: `${grid.weeks.length * pitch - cellGap}px` }}
            >
              {grid.monthLabels.map((m) => (
                <span
                  key={`${m.weekIndex}-${m.label}`}
                  className="absolute top-0 text-[10px] leading-none text-[var(--text-muted)] select-none whitespace-nowrap"
                  style={{ left: `${m.weekIndex * pitch}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            {/* 7-row compact matrix */}
            <div
              className="flex"
              style={{ gap: `${cellGap}px` }}
              role="grid"
              aria-label={`${habit.name} recent contribution graph`}
            >
              {grid.weeks.map((week, wIdx) => (
                <div
                  key={wIdx}
                  className="flex flex-col"
                  style={{ gap: `${cellGap}px` }}
                  role="row"
                >
                  {week.map((day) => {
                    if (!day.isInRange) {
                      return (
                        <div
                          key={day.date}
                          style={{ width: cellSize, height: cellSize }}
                          className="opacity-0 pointer-events-none"
                          aria-hidden="true"
                        />
                      );
                    }

                    const bg = scale[day.level];
                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={day.isFuture}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCellClick(day);
                        }}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({
                            day,
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                          });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({
                            day,
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                          });
                        }}
                        onBlur={() => setTooltip(null)}
                        aria-label={`${habit.name} on ${formatReadableDate(day.date)}: ${
                          day.isFuture
                            ? 'future date'
                            : day.completed
                              ? 'completed'
                              : 'not completed'
                        }`}
                        style={{
                          width: cellSize,
                          height: cellSize,
                          backgroundColor: bg,
                          boxShadow: day.isToday
                            ? `inset 0 0 0 1px ${habit.color}`
                            : 'inset 0 0 0 1px var(--cell-outline)',
                        }}
                        className={`rounded-[2px] transition-transform duration-100 ${
                          day.isFuture
                            ? 'cursor-not-allowed opacity-35'
                            : 'hover:scale-125 focus-visible:scale-125'
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
        {renderTooltip()}
      </div>
    );
  }

  // Full detailed variant (365d + year selector + prev/next year history navigation)
  const completionWord = grid.totalCompletions === 1 ? 'completion' : 'completions';
  const heading =
    period === 'rolling'
      ? `${grid.totalCompletions.toLocaleString()} ${completionWord} in the last 365 days`
      : `${grid.totalCompletions.toLocaleString()} ${completionWord} in ${period}`;

  const rangeSubtitle = `${formatReadableDate(grid.startDate, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })} – ${formatReadableDate(grid.endDate, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;

  return (
    <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">{heading}</h3>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
            {rangeSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Step backward / forward in years */}
          <div className="flex items-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={handlePrevYear}
              disabled={!canGoPrevYear}
              aria-label="Previous year"
              title="Previous year"
              className="p-1.5 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextYear}
              disabled={!canGoNextYear}
              aria-label="Next year"
              title={period === currentYear ? 'Switch to rolling 365d' : 'Next year'}
              className="border-l border-[var(--border-muted)] p-1.5 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Select habit graph year"
          >
            <button
              type="button"
              onClick={() => {
                setPeriod('rolling');
                setSelectedDateKey(null);
              }}
              className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                period === 'rolling'
                  ? 'font-semibold text-[#0D1117]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
              style={period === 'rolling' ? { backgroundColor: habit.color } : undefined}
            >
              365d
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setPeriod(yr);
                  setSelectedDateKey(null);
                }}
                className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                  period === yr
                    ? 'font-semibold text-[#0D1117]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
                style={period === yr ? { backgroundColor: habit.color } : undefined}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable 52-54 week matrix */}
      <div className="px-4 pt-3.5 pb-3">
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-max">
            <div className="mb-1.5 flex items-center pl-[30px]">
              <div
                className="relative h-4"
                style={{ width: `${grid.weeks.length * pitch - cellGap}px` }}
              >
                {grid.monthLabels.map((m) => (
                  <span
                    key={`${m.weekIndex}-${m.label}`}
                    className="absolute top-0 text-[11px] leading-none text-[var(--text-secondary)] select-none whitespace-nowrap"
                    style={{ left: `${m.weekIndex * pitch}px` }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-start gap-1.5">
              <div
                className="flex w-[24px] shrink-0 flex-col"
                style={{ gap: `${cellGap}px` }}
              >
                {weekdayOrder.map((wd, rowIdx) => (
                  <div
                    key={wd}
                    style={{ height: cellSize }}
                    className="flex items-center text-[10px] leading-none text-[var(--text-secondary)] select-none"
                  >
                    {labelRowIndices.has(rowIdx) ? WEEKDAY_LABELS[wd].short : ''}
                  </div>
                ))}
              </div>

              <div
                className="flex"
                style={{ gap: `${cellGap}px` }}
                role="grid"
                aria-label={`${habit.name} contribution graph`}
              >
                {grid.weeks.map((week, wIdx) => (
                  <div
                    key={wIdx}
                    className="flex flex-col"
                    style={{ gap: `${cellGap}px` }}
                    role="row"
                  >
                    {week.map((day) => {
                      if (!day.isInRange) {
                        return (
                          <div
                            key={day.date}
                            style={{ width: cellSize, height: cellSize }}
                            className="opacity-0 pointer-events-none"
                            aria-hidden="true"
                          />
                        );
                      }

                      const bg = scale[day.level];
                      const isSelected = selectedDateKey === day.date;

                      return (
                        <button
                          key={day.date}
                          type="button"
                          disabled={day.isFuture}
                          onClick={() => handleCellClick(day)}
                          onMouseEnter={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setTooltip({
                              day,
                              x: rect.left + rect.width / 2,
                              y: rect.top,
                            });
                          }}
                          onMouseLeave={() => setTooltip(null)}
                          onFocus={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setTooltip({
                              day,
                              x: rect.left + rect.width / 2,
                              y: rect.top,
                            });
                          }}
                          onBlur={() => setTooltip(null)}
                          aria-label={`${habit.name} on ${formatReadableDate(day.date)}: ${
                            day.isFuture
                              ? 'future date locked'
                              : day.completed
                                ? 'completed'
                                : 'not completed'
                          }`}
                          aria-pressed={isSelected}
                          style={{
                            width: cellSize,
                            height: cellSize,
                            backgroundColor: bg,
                            boxShadow: isSelected
                              ? '0 0 0 1.5px var(--text-primary)'
                              : day.isToday
                                ? 'inset 0 0 0 1.5px var(--text-primary)'
                                : 'inset 0 0 0 1px var(--cell-outline)',
                          }}
                          className={`rounded-[2px] transition-transform duration-100 ${
                            day.isFuture
                              ? 'cursor-not-allowed opacity-35'
                              : 'hover:scale-125 focus-visible:scale-125'
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Selected Day Inspector (prevents accidental 1-click historical edits) */}
        {selectedDay && onToggleDate && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span className="font-semibold text-[var(--text-primary)]">
                {formatReadableDate(selectedDay.date)}
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                ({selectedDay.date})
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                  selectedDay.completed
                    ? 'bg-[var(--green-primary)]/20 text-[var(--green-bright)]'
                    : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                {selectedDay.completed ? 'Completed' : 'Not completed'}
              </span>
              {selectedDay.date < habitCreatedDate && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--warning)]">
                  <AlertCircle className="h-3 w-3" />
                  Before habit created ({habitCreatedDate})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {selectedDay.date < habitCreatedDate && !selectedDay.completed ? (
                <span className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)]">
                  Locked before creation
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleDate(selectedDay.date)}
                  style={
                    !selectedDay.completed
                      ? { backgroundColor: habit.color, color: '#0D1117' }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    selectedDay.completed
                      ? 'border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--danger)]/60 hover:text-[var(--danger)]'
                      : 'hover:opacity-90'
                  }`}
                >
                  {selectedDay.completed ? (
                    <>
                      <RotateCcw className="h-3 w-3" />
                      Undo completion
                    </>
                  ) : (
                    <>
                      <Check className="h-3 w-3" />
                      Log completion
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                aria-label="Close selected day bar"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>Click any past or today cell to inspect and log or undo. Future dates are locked.</span>
          <div className="flex items-center gap-1.5">
            <span>Less</span>
            {scale.map((hex, i) => (
              <span
                key={i}
                className="inline-block h-[11px] w-[11px] rounded-[2px]"
                style={{
                  backgroundColor: hex,
                  boxShadow: 'inset 0 0 0 1px var(--cell-outline)',
                }}
                aria-hidden="true"
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {renderTooltip()}
    </div>
  );
}
