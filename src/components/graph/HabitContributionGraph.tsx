import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CompletionRecord, Habit, ThemeMode } from '../../domain/types';
import { WEEKDAY_LABELS } from '../../domain/constants';
import {
  buildHabitContributionGrid,
  getHabitAvailableYears,
  type GraphPeriod,
  type HabitContributionDay,
} from '../../utils/analytics';
import { generateHabitColorScale } from '../../utils/colors';
import { formatReadableDate } from '../../utils/dates';

interface HabitContributionGraphProps {
  habit: Habit;
  completions: CompletionRecord[];
  theme: ThemeMode;
  weekStartsOn?: 0 | 1;
  todayKey: string;
  variant?: 'preview' | 'full';
  /** Number of rolling days for preview mode (default 140 = 20 weeks) */
  previewDays?: number;
  /** Called when a non-future cell is clicked */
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
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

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

  const activeNumericYear = period === 'rolling' ? currentYear : period;
  const minYear = Math.min(...availableYears, currentYear - 3);
  const canGoPrevYear = activeNumericYear > minYear;
  const canGoNextYear = period !== 'rolling' && activeNumericYear < currentYear;

  const handlePrevYear = () => {
    if (period === 'rolling') {
      setPeriod(currentYear - 1);
    } else if (period > minYear) {
      setPeriod(period - 1);
    }
  };

  const handleNextYear = () => {
    if (typeof period === 'number') {
      if (period >= currentYear) {
        setPeriod('rolling');
      } else {
        setPeriod(period + 1);
      }
    }
  };

  const handleCellClick = (day: HabitContributionDay) => {
    if (day.isFuture || !day.isInRange) return;
    if (variant === 'preview' && onPreviewCellClick) {
      onPreviewCellClick();
      return;
    }
    onToggleDate?.(day.date);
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
          : 'No log';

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
                  className="absolute top-0 text-[10px] leading-none text-[var(--text-muted)] select-none"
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
  const heading =
    period === 'rolling'
      ? `${grid.totalCompletions.toLocaleString()} completions in the last 365 days`
      : `${grid.totalCompletions.toLocaleString()} completions in ${period}`;

  return (
    <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">{heading}</h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Independent tracker for <span className="font-medium text-[var(--text-primary)]">{habit.name}</span>. Click any past or today cell to log or undo.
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
              disabled={!canGoNextYear && period === 'rolling'}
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
              onClick={() => setPeriod('rolling')}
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
                onClick={() => setPeriod(yr)}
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
                    className="absolute top-0 text-[11px] leading-none text-[var(--text-secondary)] select-none"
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
                          style={{
                            width: cellSize,
                            height: cellSize,
                            backgroundColor: bg,
                            boxShadow: day.isToday
                              ? `inset 0 0 0 1.5px var(--text-primary)`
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

        {/* Legend */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>Future dates are locked to preserve verified history.</span>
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
