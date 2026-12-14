import { useMemo, useState } from 'react';
import type { ContributionDay, GraphPaletteId, Habit, ThemeMode } from '../../domain/types';
import { GRAPH_PALETTES, WEEKDAY_LABELS } from '../../domain/constants';
import {
  buildContributionGrid,
  getAvailableYears,
  type GraphPeriod,
} from '../../utils/analytics';
import { formatReadableDate } from '../../utils/dates';
import type { CompletionRecord } from '../../domain/types';

interface ContributionGraphProps {
  habits: Habit[];
  completions: CompletionRecord[];
  paletteId: GraphPaletteId;
  theme: ThemeMode;
  weekStartsOn?: 0 | 1;
  todayKey: string;
  filterHabitId?: string | null;
  selectedDate?: string | null;
  onSelectDay?: (day: ContributionDay) => void;
  showYearSelector?: boolean;
  title?: string;
}

interface TooltipState {
  day: ContributionDay;
  x: number;
  y: number;
}

export function ContributionGraph({
  habits,
  completions,
  paletteId,
  theme,
  weekStartsOn = 0,
  todayKey,
  filterHabitId = null,
  selectedDate = null,
  onSelectDay,
  showYearSelector = true,
  title,
}: ContributionGraphProps) {
  const [period, setPeriod] = useState<GraphPeriod>('rolling');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const availableYears = useMemo(
    () => getAvailableYears(completions, todayKey),
    [completions, todayKey],
  );

  const grid = useMemo(
    () =>
      buildContributionGrid(habits, completions, {
        period,
        weekStartsOn,
        todayKey,
        filterHabitId,
      }),
    [habits, completions, period, weekStartsOn, todayKey, filterHabitId],
  );

  const habitNameMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of habits) map.set(h.id, h);
    return map;
  }, [habits]);

  const palette = GRAPH_PALETTES[paletteId] ?? GRAPH_PALETTES.github;
  const levels = theme === 'light' ? palette.lightLevels : palette.darkLevels;

  const weekdayOrder =
    weekStartsOn === 1
      ? ([1, 2, 3, 4, 5, 6, 0] as const)
      : ([0, 1, 2, 3, 4, 5, 6] as const);

  // Label alternate weekday rows like GitHub (indices 1, 3, 5)
  const labelRowIndices = new Set([1, 3, 5]);

  const completionWord = grid.totalContributions === 1 ? 'completion' : 'completions';
  const periodHeading =
    period === 'rolling'
      ? `${grid.totalContributions.toLocaleString()} ${completionWord} in the last 365 days`
      : `${grid.totalContributions.toLocaleString()} ${completionWord} in ${period}`;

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
    <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {title ?? periodHeading}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {title ? `${periodHeading} · ` : ''}
            <span className="font-mono tabular-nums">{grid.activeDays}</span> active{' '}
            {grid.activeDays === 1 ? 'day' : 'days'} ·{' '}
            <span className="font-mono">{rangeSubtitle}</span>
          </p>
        </div>

        {showYearSelector && (
          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Contribution graph timeframe"
          >
            <button
              type="button"
              onClick={() => setPeriod('rolling')}
              className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                period === 'rolling'
                  ? 'bg-[var(--green-primary)] font-medium text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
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
                    ? 'bg-[var(--green-primary)] font-medium text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable matrix container */}
      <div className="relative px-4 pt-3.5 pb-3">
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-max">
            {/* Month labels row */}
            <div className="mb-1.5 flex items-center pl-[30px]">
              <div
                className="relative h-4"
                style={{ width: `${grid.weeks.length * 14 - 3}px` }}
              >
                {grid.monthLabels.map((m) => (
                  <span
                    key={`${m.weekIndex}-${m.label}`}
                    className="absolute top-0 text-[11px] leading-none text-[var(--text-secondary)] select-none whitespace-nowrap"
                    style={{ left: `${m.weekIndex * 14}px` }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Matrix body: weekday labels + week columns */}
            <div className="flex items-start gap-1.5">
              {/* Weekday column */}
              <div className="flex w-[24px] shrink-0 flex-col gap-[3px]">
                {weekdayOrder.map((wd, rowIdx) => (
                  <div
                    key={wd}
                    className="flex h-[11px] items-center text-[10px] leading-none text-[var(--text-secondary)] select-none"
                  >
                    {labelRowIndices.has(rowIdx) ? WEEKDAY_LABELS[wd].short : ''}
                  </div>
                ))}
              </div>

              {/* 52-54 week columns */}
              <div className="flex gap-[3px]" role="grid" aria-label="Habit contribution graph">
                {grid.weeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-[3px]" role="row">
                    {week.map((day) => {
                      if (!day.isInRange) {
                        return (
                          <div
                            key={day.date}
                            className="h-[11px] w-[11px] rounded-[2px] opacity-0 pointer-events-none"
                            aria-hidden="true"
                          />
                        );
                      }

                      const isSelected = selectedDate === day.date;
                      const bgColor = levels[day.level];

                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => onSelectDay?.(day)}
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
                          aria-label={`${formatReadableDate(day.date)}: ${day.count} ${
                            day.count === 1 ? 'completion' : 'completions'
                          }`}
                          style={{
                            backgroundColor: bgColor,
                            boxShadow: isSelected
                              ? '0 0 0 1.5px var(--text-primary)'
                              : day.isToday
                                ? 'inset 0 0 0 1px var(--green-bright)'
                                : 'inset 0 0 0 1px var(--cell-outline)',
                          }}
                          className={`h-[11px] w-[11px] rounded-[2px] transition-transform duration-100 hover:scale-125 focus-visible:scale-125 ${
                            day.isFuture ? 'opacity-45' : ''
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

        {/* Footer legend */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            Click any day to inspect or update activity.
          </span>
          <div className="flex items-center gap-1.5">
            <span>Less</span>
            {levels.map((hex, i) => (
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

      {/* Floating fixed tooltip so it never clips inside overflow-x-auto */}
      {tooltip && (
        <div
          role="tooltip"
          style={{
            left: `${Math.min(Math.max(tooltip.x, 120), window.innerWidth - 120)}px`,
            top: `${Math.max(tooltip.y - 10, 16)}px`,
          }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs shadow-xl"
        >
          <div className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
            {tooltip.day.isFuture
              ? 'Upcoming date'
              : tooltip.day.count === 0
                ? 'No completions'
                : `${tooltip.day.count} ${
                    tooltip.day.count === 1 ? 'habit completed' : 'habits completed'
                  }`}
          </div>
          <div className="font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
            {formatReadableDate(tooltip.day.date)}
          </div>
          {tooltip.day.completedHabitIds.length > 0 && (
            <div className="mt-1.5 flex flex-col gap-0.5 border-t border-[var(--border-default)] pt-1.5">
              {tooltip.day.completedHabitIds.slice(0, 4).map((id) => {
                const h = habitNameMap.get(id);
                if (!h) return null;
                return (
                  <div key={id} className="flex items-center gap-1.5 text-[11px] text-[var(--text-primary)]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: h.color }}
                    />
                    <span className="max-w-[160px] truncate">{h.name}</span>
                  </div>
                );
              })}
              {tooltip.day.completedHabitIds.length > 4 && (
                <span className="text-[10px] text-[var(--text-secondary)]">
                  +{tooltip.day.completedHabitIds.length - 4} more
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
