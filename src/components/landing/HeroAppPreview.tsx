import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  Code2,
  Flame,
  LayoutDashboard,
  Sparkles,
  User,
} from 'lucide-react';
import type { ThemeMode } from '../../domain/types';
import { generateHabitColorScale } from '../../utils/colors';
import { BrandMark } from '../layout/BrandMark';

interface HeroAppPreviewProps {
  theme: ThemeMode;
  onLaunchApp: () => void;
}

interface PreviewHabitConfig {
  id: string;
  name: string;
  schedule: string;
  color: string;
  icon: 'code' | 'book';
  baseStreak: number;
  baseLogs: number;
  /** Deterministic 14x7 matrix of levels (0..4), last cell represents "Today" */
  pattern: number[][];
}

const PREVIEW_HABITS: PreviewHabitConfig[] = [
  {
    id: 'deep-code',
    name: 'Deep Work Coding',
    schedule: 'Every day',
    color: '#39D353',
    icon: 'code',
    baseStreak: 14,
    baseLogs: 68,
    pattern: [
      [1, 2, 0, 2, 3, 3, 2],
      [2, 3, 3, 4, 3, 2, 0],
      [1, 2, 3, 3, 4, 4, 3],
      [3, 0, 2, 3, 3, 4, 4],
      [4, 3, 2, 0, 2, 3, 3],
      [2, 3, 4, 4, 3, 3, 2],
      [3, 4, 4, 3, 0, 2, 3],
      [3, 3, 4, 4, 4, 3, 3],
      [2, 0, 2, 3, 4, 4, 4],
      [4, 4, 3, 3, 2, 0, 2],
      [3, 4, 4, 4, 3, 3, 4],
      [4, 4, 3, 4, 4, 4, 3],
      [3, 4, 4, 4, 4, 4, 4],
      [4, 4, 4, 4, 4, 4, 4],
    ],
  },
  {
    id: 'tech-reading',
    name: 'Technical Reading',
    schedule: 'Mon · Wed · Fri · Sun',
    color: '#58A6FF',
    icon: 'book',
    baseStreak: 6,
    baseLogs: 41,
    pattern: [
      [2, 0, 2, 0, 3, 0, 2],
      [3, 0, 3, 0, 0, 0, 2],
      [2, 0, 3, 0, 4, 0, 3],
      [3, 0, 0, 0, 3, 0, 3],
      [4, 0, 3, 0, 4, 0, 4],
      [3, 0, 4, 0, 3, 0, 0],
      [2, 0, 3, 0, 4, 0, 3],
      [3, 0, 4, 0, 4, 0, 4],
      [4, 0, 3, 0, 0, 0, 2],
      [3, 0, 3, 0, 4, 0, 3],
      [4, 0, 4, 0, 4, 0, 4],
      [3, 0, 4, 0, 3, 0, 4],
      [4, 0, 4, 0, 4, 0, 3],
      [4, 0, 4, 0, 4, 0, 0],
    ],
  },
];

/**
 * Interactive preview of the real BITYN dashboard interface embedded in the landing hero.
 * Uses local component state only — never reads or writes user IndexedDB records.
 */
export function HeroAppPreview({ theme, onLaunchApp }: HeroAppPreviewProps) {
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({
    'deep-code': true,
    'tech-reading': false,
  });

  const scales = useMemo(
    () => ({
      'deep-code': generateHabitColorScale('#39D353', theme),
      'tech-reading': generateHabitColorScale('#58A6FF', theme),
    }),
    [theme],
  );

  const completedTodayCount = Object.values(completedMap).filter(Boolean).length;
  const dailyPct = Math.round((completedTodayCount / PREVIEW_HABITS.length) * 100);
  const totalPreviewLogs =
    PREVIEW_HABITS.reduce((sum, h) => sum + h.baseLogs + (completedMap[h.id] ? 1 : 0), 0);

  const togglePreviewHabit = (id: string) => {
    setCompletedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="bityn-profile-card relative mx-auto w-full max-w-5xl overflow-hidden rounded-xl shadow-2xl">
      {/* Window Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] bg-[var(--bg-canvas)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-card-hover)]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-card-hover)]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-card-hover)]" aria-hidden="true" />
          <span className="ml-2 rounded border border-[var(--border-muted)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
            bityn / app / dashboard
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--green-active)]/40 bg-[var(--green-primary)]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--green-bright)]">
            <Sparkles className="h-2.5 w-2.5" />
            Interactive preview — try clicking Complete
          </span>
        </div>
      </div>

      {/* App Shell Interior Preview */}
      <div className="grid grid-cols-1 bg-[var(--bg-canvas)] lg:grid-cols-12">
        {/* Mini Sidebar (lg+) */}
        <div className="hidden border-r border-[var(--border-muted)] bg-[var(--bg-surface)] p-3.5 lg:col-span-3 lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-muted)]">
              <BrandMark size={24} />
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold tracking-wider text-[var(--text-primary)]">
                  BITYN
                </p>
                <p className="truncate text-[9px] text-[var(--text-muted)]">
                  Local Workspace
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-[11px]">
              {[
                { label: 'Dashboard', icon: LayoutDashboard, active: true },
                { label: 'Habits', icon: CheckSquare, active: false },
                { label: 'Calendar', icon: CalendarDays, active: false },
                { label: 'Activity', icon: Activity, active: false },
                { label: 'Statistics', icon: BarChart3, active: false },
                { label: 'Achievements', icon: Award, active: false },
                { label: 'Profile', icon: User, active: false },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 font-medium ${
                      item.active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        item.active ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onLaunchApp}
            className="mt-4 w-full rounded-md border border-[var(--border-card)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--green-bright)]/60 hover:text-[var(--text-primary)]"
          >
            Open real workspace -&gt;
          </button>
        </div>

        {/* Dashboard Preview Main Area */}
        <div className="min-w-0 space-y-4 p-4 sm:p-5 lg:col-span-9">
          {/* Preview KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] px-3 py-2.5">
              <div className="text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                Today
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-base font-bold tabular-nums text-[var(--green-bright)] sm:text-lg">
                  {dailyPct}%
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {completedTodayCount}/{PREVIEW_HABITS.length}
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] px-3 py-2.5">
              <div className="text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                Streak
              </div>
              <div className="mt-1 flex items-center gap-1 font-mono text-base font-bold tabular-nums text-[var(--text-primary)] sm:text-lg">
                <Flame className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                {completedTodayCount > 0 ? '15d' : '14d'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] px-3 py-2.5">
              <div className="text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                Total Logs
              </div>
              <div className="mt-1 font-mono text-base font-bold tabular-nums text-[var(--text-primary)] sm:text-lg">
                {totalPreviewLogs}
              </div>
            </div>
          </div>

          {/* Interactive Per-Habit Contribution Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PREVIEW_HABITS.map((habit) => {
              const done = Boolean(completedMap[habit.id]);
              const scale = scales[habit.id as keyof typeof scales];
              const streakCount = habit.baseStreak + (done ? 1 : 0);
              const totalCount = habit.baseLogs + (done ? 1 : 0);

              return (
                <div
                  key={habit.id}
                  style={done ? { borderColor: `${habit.color}66` } : undefined}
                  className="overflow-hidden rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] transition-colors"
                >
                  <div
                    className="h-[2.5px] w-full"
                    style={{ backgroundColor: habit.color, opacity: done ? 1 : 0.65 }}
                    aria-hidden="true"
                  />
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
                          style={{
                            borderColor: `${habit.color}55`,
                            backgroundColor: `${habit.color}1A`,
                            color: habit.color,
                          }}
                        >
                          {habit.icon === 'code' ? (
                            <Code2 className="h-4 w-4" />
                          ) : (
                            <BookOpen className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {habit.name}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {habit.schedule}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePreviewHabit(habit.id)}
                        aria-pressed={done}
                        style={
                          done
                            ? {
                                backgroundColor: habit.color,
                                borderColor: habit.color,
                                color: '#090C10',
                              }
                            : undefined
                        }
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-all ${
                          done
                            ? 'animate-check-pop hover:opacity-90'
                            : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--green-bright)]/70'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        {done ? 'Done' : 'Complete'}
                      </button>
                    </div>

                    {/* Habit's Independent Mini Heatmap */}
                    <div className="mt-3 overflow-x-auto rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-2">
                      <div
                        className="flex min-w-max gap-[3px]"
                        aria-label={`${habit.name} sample contribution graph`}
                      >
                        {habit.pattern.map((week, wIdx) => (
                          <div key={wIdx} className="flex flex-col gap-[3px]">
                            {week.map((lvl, dIdx) => {
                              const isTodayCell =
                                wIdx === habit.pattern.length - 1 && dIdx === week.length - 1;
                              const resolvedLevel = isTodayCell ? (done ? 4 : 0) : lvl;
                              return (
                                <span
                                  key={dIdx}
                                  className="h-[10px] w-[10px] rounded-[2px] transition-colors duration-200"
                                  style={{
                                    backgroundColor: scale[resolvedLevel],
                                    boxShadow: isTodayCell
                                      ? `inset 0 0 0 1.25px ${habit.color}`
                                      : 'inset 0 0 0 1px var(--cell-outline)',
                                  }}
                                />
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3 w-3" style={{ color: habit.color }} />
                        <strong className="text-[var(--text-primary)]">{streakCount}</strong> days
                      </span>
                      <span>
                        <strong className="text-[var(--text-primary)]">{totalCount}</strong> logs
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
