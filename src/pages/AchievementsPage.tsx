import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCheck,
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

  const pct =
    achievements.length > 0
      ? Math.round((unlockedCount / achievements.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Achievements
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Milestones unlocked automatically from verified streaks and habit completions.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2">
          <Trophy className="h-4 w-4 text-[var(--green-bright)]" />
          <div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {unlockedCount} / {achievements.length} unlocked
            </div>
            <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--green-bright)] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
          role="group"
          aria-label="Filter achievements by category"
        >
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                category === tab.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
          role="group"
          aria-label="Filter by unlock status"
        >
          {(['all', 'unlocked', 'locked'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Badge Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] px-6 py-10 text-center text-xs text-[var(--text-secondary)]">
          No achievements match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const Icon = ICON_MAP[item.icon] ?? Award;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-md border p-4 transition-colors ${
                  item.unlocked
                    ? 'border-[var(--green-active)]/70 bg-[var(--bg-surface)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)]/75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                        item.unlocked
                          ? 'border-[var(--green-active)] bg-[var(--green-primary)]/20 text-[var(--green-bright)]'
                          : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    {item.unlocked ? (
                      <span className="rounded-full border border-[var(--green-active)]/50 bg-[var(--green-primary)]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--green-bright)]">
                        Unlocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        <Lock className="h-2.5 w-2.5" />
                        Locked
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-muted)]">
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      {item.current} / {item.target} {item.unit}
                    </span>
                    <span
                      className={
                        item.unlocked
                          ? 'font-semibold text-[var(--green-bright)]'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {item.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.unlocked
                          ? 'bg-[var(--green-bright)]'
                          : 'bg-[var(--text-muted)]'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  {item.unlocked && item.unlockedAt && (
                    <p className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
                      Earned{' '}
                      {new Date(item.unlockedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
