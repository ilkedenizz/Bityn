import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CalendarDays,
  Check,
  EyeOff,
  Flame,
  Grid3X3,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { NavSection, ThemeMode } from '../../domain/types';
import { generateHabitColorScale } from '../../utils/colors';

interface ProductShowcaseProps {
  theme: ThemeMode;
  onLaunchSection: (section: NavSection) => void;
}

type ShowcaseTabId = 'graphs' | 'calendar' | 'statistics' | 'profile';

const SHOWCASE_TABS: Array<{
  id: ShowcaseTabId;
  label: string;
  title: string;
  description: string;
  bullets: string[];
  targetSection: NavSection;
  ctaLabel: string;
  icon: typeof Grid3X3;
}> = [
  {
    id: 'graphs',
    label: 'Contribution Graphs',
    title: 'Every habit owns its own 365-day contribution graph',
    description:
      'Instead of mixing unrelated routines into a single noisy chart, BITYN isolates each habit with its own color scale, momentum intensity, year switcher, and day inspector.',
    bullets: [
      'Strictly isolated completion history per habitId',
      '5-level intensity scale generated from each habit color',
      'Rolling 365-day view plus full calendar year navigation',
    ],
    targetSection: 'dashboard',
    ctaLabel: 'Open Habit Trackers',
    icon: Grid3X3,
  },
  {
    id: 'calendar',
    label: 'Calendar & History',
    title: 'Inspect any day and edit verified past history safely',
    description:
      'Switch between months, see daily completion intensity at a glance, inspect completed vs. pending habits, and fix missed logs without breaking integrity rules.',
    bullets: [
      'Blocks future dates and logs predating habit creation',
      'Monthly completion rate, active days, and best-day telemetry',
      'Instant Undo with automatic streak and chart recalculation',
    ],
    targetSection: 'calendar',
    ctaLabel: 'Open Calendar',
    icon: CalendarDays,
  },
  {
    id: 'statistics',
    label: 'Stats & Achievements',
    title: 'Schedule-aware analytics computed from real logs only',
    description:
      'Weekly targets and custom weekday routines never unfairly penalize your streak on off-days. Unlock 12 persistent milestone badges strictly from genuine completions.',
    bullets: [
      'Daily (14d), weekly (12w), and monthly (6m) trend charts',
      'Weekday distribution bar chart and per-habit breakdown table',
      '12 automatic milestones including 7d/30d streaks and Perfect Week',
    ],
    targetSection: 'statistics',
    ctaLabel: 'Open Statistics',
    icon: BarChart3,
  },
  {
    id: 'profile',
    label: 'Profile & PNG Card',
    title: 'Developer profile with privacy-controlled PNG card export',
    description:
      'Upload a local circular profile photo (JPG/PNG/WebP), customize your bio and ring color, choose exactly which stats to reveal, and export a crisp 2× Retina PNG locally.',
    bullets: [
      'Profile sharing is OFF by default; habit names are hidden by default',
      'Local browser compression for circular avatars — zero server upload',
      'Instant global Dark & Light theme switching right from Profile',
    ],
    targetSection: 'profile',
    ctaLabel: 'Open Profile',
    icon: User,
  },
];

const SAMPLE_WEEKDAY_BARS = [
  { day: 'Mon', pct: 86 },
  { day: 'Tue', pct: 74 },
  { day: 'Wed', pct: 92 },
  { day: 'Thu', pct: 68 },
  { day: 'Fri', pct: 82 },
  { day: 'Sat', pct: 54 },
  { day: 'Sun', pct: 78 },
];

export function ProductShowcase({ theme, onLaunchSection }: ProductShowcaseProps) {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>('graphs');
  const current = SHOWCASE_TABS.find((t) => t.id === activeTab) ?? SHOWCASE_TABS[0];

  const greenScale = generateHabitColorScale('#39D353', theme);
  const violetScale = generateHabitColorScale('#A371F7', theme);
  const amberScale = generateHabitColorScale('#D29922', theme);

  return (
    <div className="space-y-6">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="BITYN product showcase views"
        className="flex flex-wrap items-center gap-2"
      >
        {SHOWCASE_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-all ${
                selected
                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/12 text-[var(--text-primary)] shadow-xs'
                  : 'border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-card-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  selected ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
                }`}
              />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Showcase Panel */}
      <div className="bityn-profile-card grid grid-cols-1 gap-6 rounded-xl p-5 sm:p-7 lg:grid-cols-12 lg:items-center">
        {/* Left Copy */}
        <div className="space-y-4 lg:col-span-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--green-bright)] uppercase">
            {current.label}
          </div>
          <h3 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {current.title}
          </h3>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {current.description}
          </p>

          <ul className="space-y-2.5 pt-1 text-xs text-[var(--text-primary)]">
            {current.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--green-primary)]/18 text-[var(--green-bright)]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                <span className="leading-relaxed text-[var(--text-secondary)]">{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => onLaunchSection(current.targetSection)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-card)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--green-bright)]/70 hover:text-[var(--green-bright)]"
            >
              {current.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right Interactive Visual Panel */}
        <div className="min-w-0 lg:col-span-7">
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 sm:p-5">
            {activeTab === 'graphs' && (
              <div className="space-y-3">
                {[
                  {
                    name: 'System Design Practice',
                    meta: 'Every day · 21 day streak',
                    color: '#39D353',
                    scale: greenScale,
                    rows: [0, 1, 2, 3, 4, 3, 4, 2, 3, 4, 4, 3, 4, 4, 3, 4, 4, 4],
                  },
                  {
                    name: 'Strength Training',
                    meta: '4x / week · 5 week streak',
                    color: '#A371F7',
                    scale: violetScale,
                    rows: [2, 0, 3, 0, 3, 4, 0, 2, 3, 0, 4, 4, 0, 3, 4, 0, 4, 3],
                  },
                  {
                    name: 'Morning Writing',
                    meta: 'Weekdays · 11 session streak',
                    color: '#D29922',
                    scale: amberScale,
                    rows: [1, 2, 3, 0, 2, 3, 4, 3, 0, 3, 4, 4, 3, 4, 0, 3, 4, 4],
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.meta}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-[4px]">
                      {item.rows.map((lvl, idx) => (
                        <span
                          key={idx}
                          className="h-3.5 w-3.5 rounded-[3px]"
                          style={{
                            backgroundColor: item.scale[lvl],
                            boxShadow: 'inset 0 0 0 1px var(--cell-outline)',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'calendar' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-7 rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                    <span>December 2026</span>
                    <span className="font-mono text-[10px] text-[var(--green-bright)]">
                      84% rate
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center font-mono text-[9px] text-[var(--text-muted)]">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                      <span key={i}>{d}</span>
                    ))}
                    {Array.from({ length: 21 }).map((_, idx) => {
                      const dayNum = idx + 1;
                      const isFuture = dayNum > 16;
                      const isToday = dayNum === 16;
                      const lvl = isFuture ? 0 : [3, 4, 2, 4, 3, 1, 4, 4, 3, 2, 4, 4, 3, 4, 4, 4][idx] ?? 0;
                      return (
                        <span
                          key={dayNum}
                          className={`flex h-7 items-center justify-center rounded text-[10px] font-medium ${
                            isFuture
                              ? 'border border-dashed border-[var(--border-muted)] text-[var(--text-muted)] opacity-55'
                              : isToday
                                ? 'border border-[var(--green-bright)] font-bold text-[var(--text-primary)]'
                                : 'border border-[var(--border-muted)] text-[var(--text-primary)]'
                          }`}
                          style={
                            !isFuture && lvl > 0
                              ? { backgroundColor: `${greenScale[lvl]}30` }
                              : undefined
                          }
                        >
                          {dayNum}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div className="sm:col-span-5 flex flex-col justify-between rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-3.5 text-xs">
                  <div>
                    <p className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
                      Selected day
                    </p>
                    <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                      Wed, Dec 16, 2026
                    </p>
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center justify-between rounded border border-[var(--green-active)]/40 bg-[var(--green-primary)]/10 px-2.5 py-1.5 text-[11px]">
                        <span className="font-medium text-[var(--text-primary)]">Deep Work</span>
                        <span className="font-mono text-[10px] text-[var(--green-bright)]">Done</span>
                      </div>
                      <div className="flex items-center justify-between rounded border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
                        <span className="font-medium text-[var(--text-secondary)]">Reading</span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">Pending</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--border-muted)] pt-2.5 text-[10px] text-[var(--text-muted)]">
                    <Lock className="h-3 w-3 shrink-0" />
                    Future &amp; pre-creation dates locked
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'statistics' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Weekday consistency distribution
                    </span>
                    <span className="font-mono text-[11px] text-[var(--green-bright)]">
                      30d avg: 78%
                    </span>
                  </div>
                  <div className="grid grid-cols-7 items-end gap-2 h-28 pt-2">
                    {SAMPLE_WEEKDAY_BARS.map((bar) => (
                      <div key={bar.day} className="flex h-full flex-col items-center justify-end gap-1.5">
                        <div className="flex w-full flex-1 items-end">
                          <div
                            className="w-full rounded-t bg-[var(--green-active)] transition-all"
                            style={{ height: `${bar.pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {bar.day}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-3.5">
                  <span className="mr-1 font-mono text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                    Milestones:
                  </span>
                  {['First Commit', '7-Day Streak', 'Perfect Week', '100 Completions'].map(
                    (badge) => (
                      <span
                        key={badge}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--green-active)]/50 bg-[var(--green-primary)]/14 px-2.5 py-0.5 text-[11px] font-medium text-[var(--green-bright)]"
                      >
                        <Award className="h-3 w-3" />
                        {badge}
                      </span>
                    ),
                  )}
                </div>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-3.5">
                <div className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full border-2 font-mono text-sm font-bold"
                        style={{
                          borderColor: '#39D35399',
                          backgroundColor: '#39D3531D',
                          color: 'var(--green-bright)',
                        }}
                      >
                        BI
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">Builder</p>
                        <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                          @builder · Joined Dec 2026
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--green-active)]/50 bg-[var(--green-primary)]/12 px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--green-bright)]">
                      <ShieldCheck className="h-3 w-3" />
                      2400×1260 PNG
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 font-mono">
                    <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-2">
                      <span className="block text-[9px] text-[var(--text-muted)]">STREAK</span>
                      <span className="text-sm font-bold text-[var(--green-bright)]">15d</span>
                    </div>
                    <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-2">
                      <span className="block text-[9px] text-[var(--text-muted)]">LOGS</span>
                      <span className="text-sm font-bold text-[var(--text-primary)]">109</span>
                    </div>
                    <div className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-2">
                      <span className="block text-[9px] text-[var(--text-muted)]">BADGES</span>
                      <span className="text-sm font-bold text-[var(--text-primary)]">5/12</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-card)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Habit names hidden by default
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                    <Flame className="h-3 w-3 text-[var(--green-bright)]" />
                    Rendered locally in browser
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
