import { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Copy,
  Flame,
  GitCommitHorizontal,
  Settings,
  Share2,
  Target,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calculateOverallStreak } from '../utils/streaks';
import { getMostConsistentHabit } from '../utils/analytics';
import { ContributionGraph } from '../components/graph/ContributionGraph';
import { HabitContributionGraph } from '../components/graph/HabitContributionGraph';
import { HabitIcon } from '../components/habits/HabitIcon';
import { DayDetailModal } from '../components/graph/DayDetailModal';
import { describeSchedule } from '../utils/dates';

export function ProfilePage() {
  const { state, todayKey, achievements, setActiveSection, pushToast, openHabitDetail } = useApp();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [publicPreview, setPublicPreview] = useState(false);

  const streak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey),
    [state.completions, todayKey],
  );

  const mostConsistent = useMemo(
    () =>
      getMostConsistentHabit(
        state.habits,
        state.completions,
        todayKey,
        state.preferences.weekStartsOn,
      ),
    [state.habits, state.completions, todayKey, state.preferences.weekStartsOn],
  );

  const unlockedAchievements = useMemo(
    () => achievements.filter((a) => a.unlocked),
    [achievements],
  );

  const joinedLabel = useMemo(() => {
    const d = new Date(state.profile.joinedAt);
    return d.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [state.profile.joinedAt]);

  const handleCopySummary = async () => {
    const lines = [
      `BITYN Profile — @${state.profile.username}`,
      `Total contributions: ${state.completions.length}`,
      `Current streak: ${streak.current} days | Longest streak: ${streak.longest} days`,
      mostConsistent
        ? `Most consistent habit: ${mostConsistent.habit.name} (${mostConsistent.stats.overallRate}%)`
        : 'Building daily consistency on BITYN',
      `Achievements unlocked: ${unlockedAchievements.length}/${achievements.length}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      pushToast({ title: 'Profile summary copied to clipboard', variant: 'success' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast({
        title: 'Clipboard unavailable',
        description: 'Copy permission was denied by the browser.',
        variant: 'warning',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-muted)] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Profile
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Your developer-style habit record, structured for future public profile sharing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPublicPreview((v) => !v)}
            aria-pressed={publicPreview}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              publicPreview
                ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/15 text-[var(--green-bright)]'
                : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            {publicPreview ? 'Exit share preview' : 'Share preview'}
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy summary
              </>
            )}
          </button>
          {!publicPreview && (
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)]"
            >
              <Settings className="h-3.5 w-3.5" />
              Edit profile
            </button>
          )}
        </div>
      </div>

      {publicPreview && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--green-active)]/60 bg-[var(--green-primary)]/10 px-4 py-2.5 text-xs">
          <span className="text-[var(--text-primary)]">
            <strong className="font-mono text-[var(--green-bright)]">
              bityn.app/@{state.profile.username}
            </strong>{' '}
            — Previewing clean public-ready layout.
          </span>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            Read-only card
          </span>
        </div>
      )}

      {/* GitHub-style 2-column profile grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Left Identity Column */}
        <aside className="min-w-0 space-y-4 lg:col-span-1">
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono text-2xl font-bold uppercase text-[var(--green-bright)]">
              {state.profile.username.slice(0, 2)}
            </div>

            <div className="mt-4">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                {state.profile.displayName || state.profile.username}
              </h2>
              <p className="font-mono text-xs text-[var(--text-secondary)]">
                @{state.profile.username}
              </p>
            </div>

            {state.profile.bio && (
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {state.profile.bio}
              </p>
            )}

            <div className="mt-4 space-y-2 border-t border-[var(--border-muted)] pt-4 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Joined {joinedLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {state.completions.length.toLocaleString()}
                </span>
                <span>total contributions</span>
              </div>
            </div>
          </div>

          {/* Achievement Showcase (sidebar badges like GitHub) */}
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Achievements
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                {unlockedAchievements.length}/{achievements.length}
              </span>
            </div>

            {unlockedAchievements.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                Complete habits to earn your first profile badges.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {unlockedAchievements.map((badge) => (
                  <span
                    key={badge.id}
                    title={badge.description}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--green-active)]/50 bg-[var(--green-primary)]/15 px-2.5 py-1 text-[11px] font-medium text-[var(--green-bright)]"
                  >
                    <Award className="h-3 w-3" />
                    {badge.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Overview Column */}
        <div className="min-w-0 space-y-5 lg:col-span-3">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Current streak</span>
                <Flame className="h-4 w-4 text-[var(--green-bright)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--green-bright)]">
                {streak.current}d
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Longest streak</span>
                <Trophy className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {streak.longest}d
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Most consistent</span>
                <Target className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              {mostConsistent ? (
                <div className="mt-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: mostConsistent.habit.color }}
                    />
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {mostConsistent.habit.name}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                    {mostConsistent.stats.overallRate}% ·{' '}
                    {describeSchedule(mostConsistent.habit)}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  No completed habits yet
                </p>
              )}
            </div>
          </div>

          {/* Contribution Graph */}
          <ContributionGraph
            habits={state.habits}
            completions={state.completions}
            paletteId={state.preferences.graphPalette}
            theme={state.preferences.theme}
            weekStartsOn={state.preferences.weekStartsOn}
            todayKey={todayKey}
            selectedDate={selectedDay}
            onSelectDay={publicPreview ? undefined : (day) => setSelectedDay(day.date)}
          />

          {/* Pinned Active Habits Overview with Individual Mini Trackers */}
          <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Habit trackers ({state.habits.filter((h) => !h.archived).length})
            </h3>
            {state.habits.filter((h) => !h.archived).length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                No habits tracked yet.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {state.habits
                  .filter((h) => !h.archived)
                  .map((habit) => {
                    const count = state.completions.filter(
                      (c) => c.habitId === habit.id,
                    ).length;
                    return (
                      <div
                        key={habit.id}
                        onClick={publicPreview ? undefined : () => openHabitDetail(habit.id)}
                        role={publicPreview ? undefined : 'button'}
                        tabIndex={publicPreview ? undefined : 0}
                        onKeyDown={
                          publicPreview
                            ? undefined
                            : (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openHabitDetail(habit.id);
                                }
                              }
                        }
                        className={`rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 transition-colors ${
                          publicPreview ? '' : 'hover:border-[var(--text-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded border"
                              style={{
                                borderColor: `${habit.color}55`,
                                backgroundColor: `${habit.color}1A`,
                                color: habit.color,
                              }}
                            >
                              <HabitIcon name={habit.icon} className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                                {habit.name}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                                {describeSchedule(habit)}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                            {count} logs
                          </span>
                        </div>
                        <div className="mt-2.5">
                          <HabitContributionGraph
                            habit={habit}
                            completions={state.completions}
                            theme={state.preferences.theme}
                            weekStartsOn={state.preferences.weekStartsOn}
                            todayKey={todayKey}
                            variant="preview"
                            previewDays={105}
                            onPreviewCellClick={
                              publicPreview ? undefined : () => openHabitDetail(habit.id)
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        </div>
      </div>

      <DayDetailModal dateKey={selectedDay} onClose={() => setSelectedDay(null)} />
    </div>
  );
}
