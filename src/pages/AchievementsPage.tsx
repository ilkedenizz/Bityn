import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCheck,
  CheckCircle2,
  Crown,
  Flame,
  GitCommitHorizontal,
  Layers,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { AchievementCategory } from '../domain/types';
import { useApp } from '../context/AppContext';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  GitCommitHorizontal,
  Zap,
  CheckCheck,
  Flame,
  ShieldCheck,
  Layers,
  Rocket,
  Target,
  Award,
  Crown,
  Trophy,
  Sparkles,
};

const CATEGORY_TABS: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'streak', label: 'Streaks' },
  { id: 'volume', label: 'Volume' },
  { id: 'consistency', label: 'Consistency' },
  { id: 'milestone', label: 'Milestones' },
];

export function AchievementsPage() {
  const { achievements } = useApp();
  const [category, setCategory] = useState<'all' | AchievementCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements],
  );

  const filtered = useMemo(
    () =>
      achievements.filter((a) => {
        if (category !== 'all' && a.category !== category) return false;
        if (statusFilter === 'unlocked' && !a.unlocked) return false;
        if (statusFilter === 'locked' && a.unlocked) return false;
        return true;
      }),
    [achievements, category, statusFilter],
  );

  const earnedItems = useMemo(
    () => filtered.filter((a) => a.unlocked),
    [filtered],
  );

  const inProgressItems = useMemo(
    () => filtered.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress),
    [filtered],
  );

  const pct =
    achievements.length > 0
      ? Math.round((unlockedCount / achievements.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header + Inline Collection Progress */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Achievements
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Milestones unlocked automatically from verified streaks and habit completions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Trophy className="h-4 w-4 shrink-0" />
          </span>
          <div>
            <div className="flex items-baseline justify-between gap-3 font-mono text-xs tabular-nums">
              <span className="font-semibold text-[var(--text-primary)]">
                {unlockedCount} / {achievements.length} unlocked
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">{pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="bityn-segmented flex flex-wrap items-center gap-0.5 rounded-xl p-0.5"
          role="group"
          aria-label="Filter achievements by category"
        >
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              aria-pressed={category === tab.id}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                category === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="bityn-segmented flex items-center gap-0.5 rounded-xl p-0.5"
          role="group"
          aria-label="Filter by unlock status"
        >
          {(['all', 'unlocked', 'locked'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              aria-pressed={statusFilter === st}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                statusFilter === st
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Empty Filter State */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-default)] px-6 py-10 text-center text-xs text-[var(--text-secondary)]">
          No achievements match the selected filters.
        </div>
      ) : (
        <div className="space-y-8">
          {/* Earned Collection Shelf */}
          {earnedItems.length > 0 && (
            <section aria-label="Earned achievements">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                  Earned collection
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {earnedItems.length} {earnedItems.length === 1 ? 'badge' : 'badges'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {earnedItems.map((item) => {
                  const Icon = ICON_MAP[item.icon] ?? Award;
                  return (
                    <article
                      key={item.id}
                      className="bityn-surface-card flex flex-col justify-between rounded-2xl p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--green-soft)] text-[var(--green-bright)]">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {item.title}
                            </h3>
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 text-[var(--green-bright)]"
                              aria-label="Unlocked"
                            />
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-muted)] pt-2.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        <span>
                          {item.target} {item.unit}
                        </span>
                        <span>
                          {item.unlockedAt
                            ? `Earned ${new Date(item.unlockedAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}`
                            : 'Unlocked'}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* In-Progress & Locked Milestones (Clean Scannable List) */}
          {inProgressItems.length > 0 && (
            <section aria-label="In progress and locked milestones">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                  In progress &amp; locked
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {inProgressItems.length} remaining
                </span>
              </div>

              <div className="bityn-surface-card divide-y divide-[var(--border-muted)] rounded-2xl">
                {inProgressItems.map((item) => {
                  const Icon = ICON_MAP[item.icon] ?? Award;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 items-start gap-3 sm:items-center">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.title}
                            </h3>
                            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--text-muted)] capitalize">
                              <Lock className="h-2.5 w-2.5" />
                              {item.category}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 pl-12 sm:pl-0">
                        <div className="w-28 sm:w-32">
                          <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                            <span>
                              {item.current} / {item.target} {item.unit}
                            </span>
                            <span className="text-[var(--accent-text)]">
                              {item.progress}%
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                            <div
                              className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-200"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
