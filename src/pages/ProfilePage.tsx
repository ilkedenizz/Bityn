import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  GitCommitHorizontal,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Pencil,
  ShieldCheck,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { ProfileCardTheme } from '../domain/types';
import {
  DEFAULT_AVATAR_COLOR,
  PROFILE_AVATAR_COLORS,
  PROFILE_CARD_THEMES,
} from '../domain/constants';
import { useApp } from '../context/AppContext';
import { calculateOverallStreak } from '../utils/streaks';
import { getMostConsistentHabit } from '../utils/analytics';
import { ContributionGraph } from '../components/graph/ContributionGraph';
import { HabitContributionGraph } from '../components/graph/HabitContributionGraph';
import { HabitIcon } from '../components/habits/HabitIcon';
import { DayDetailModal } from '../components/graph/DayDetailModal';
import { ShareProfileCardModal } from '../components/profile/ShareProfileCardModal';
import { describeSchedule } from '../utils/dates';
import { getProfileInitials, getProfilePrivacy } from '../utils/profileCard';

export function ProfilePage() {
  const {
    state,
    todayKey,
    achievements,
    updateProfile,
    openHabitDetail,
  } = useApp();

  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [bioDraft, setBioDraft] = useState(state.profile.bio);
  const [displayNameDraft, setDisplayNameDraft] = useState(state.profile.displayName);

  useEffect(() => {
    setBioDraft(state.profile.bio);
    setDisplayNameDraft(state.profile.displayName);
  }, [state.profile.bio, state.profile.displayName]);

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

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

  const avatarColor = state.profile.avatarColor ?? DEFAULT_AVATAR_COLOR;
  const cardTheme: ProfileCardTheme = state.profile.cardTheme ?? 'github-dark';
  const privacy = useMemo(() => getProfilePrivacy(state.profile), [state.profile]);
  const initials = getProfileInitials(state.profile.displayName, state.profile.username);

  const handleSaveInlineProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: displayNameDraft.trim() || state.profile.username,
      bio: bioDraft.trim().slice(0, 240),
    });
    setCustomizeOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-muted)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Profile
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                privacy.sharingEnabled
                  ? 'border-[var(--green-active)]/60 bg-[var(--green-primary)]/15 text-[var(--green-bright)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {privacy.sharingEnabled ? (
                <>
                  <ShieldCheck className="h-3 w-3" />
                  Card sharing ready
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" />
                  Private (sharing off)
                </>
              )}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Developer-style local habit profile with privacy-controlled PNG card export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-expanded={customizeOpen}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <Pencil className="h-3.5 w-3.5" />
            {customizeOpen ? 'Close editor' : 'Customize profile'}
          </button>

          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Share profile card
          </button>
        </div>
      </div>

      {/* Inline Profile Customization Drawer */}
      {customizeOpen && (
        <section className="animate-fade-slide rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Palette className="h-4 w-4 text-[var(--green-bright)]" />
              Customize profile &amp; card appearance
            </h2>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              aria-label="Close customization panel"
              className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveInlineProfile} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-displayname"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Display name
                </label>
                <input
                  id="profile-displayname"
                  type="text"
                  maxLength={50}
                  value={displayNameDraft}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-primary)]">
                  Avatar accent color
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {PROFILE_AVATAR_COLORS.map((swatch) => {
                    const selected =
                      avatarColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={swatch.name}
                        aria-pressed={selected}
                        onClick={() =>
                          updateProfile({ avatarColor: swatch.hex }, { silent: true })
                        }
                        style={{ backgroundColor: swatch.hex }}
                        className={`flex h-7 w-7 items-center justify-center rounded-md border transition-transform ${
                          selected
                            ? 'scale-110 border-[var(--text-primary)]'
                            : 'border-[var(--border-default)] hover:scale-105'
                        }`}
                      >
                        {selected && (
                          <span className="h-2 w-2 rounded-full bg-[#0D1117]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="profile-bio-inline"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Bio
                </label>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {bioDraft.trim().length}/240
                </span>
              </div>
              <textarea
                id="profile-bio-inline"
                rows={2}
                maxLength={240}
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                placeholder="Write a short developer bio..."
                className="mt-1.5 w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                Profile card theme
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(PROFILE_CARD_THEMES) as ProfileCardTheme[]).map((id) => {
                  const t = PROFILE_CARD_THEMES[id];
                  const selected = cardTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateProfile({ cardTheme: id }, { silent: true })}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/10'
                          : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded border border-[var(--border-default)]"
                        style={{ backgroundColor: t.bg }}
                      />
                      <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {t.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[var(--green-primary)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--green-active)]"
              >
                Save profile
              </button>
            </div>
          </form>
        </section>
      )}

      {/* GitHub-style 2-column Social Profile Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Left Identity Column */}
        <aside className="min-w-0 space-y-4 lg:col-span-1">
          <div className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div
              className="h-1.5 w-full"
              style={{ backgroundColor: avatarColor }}
              aria-hidden="true"
            />
            <div className="p-5">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-xl border font-mono text-2xl font-bold uppercase"
                style={{
                  borderColor: `${avatarColor}66`,
                  backgroundColor: `${avatarColor}1A`,
                  color: avatarColor,
                }}
              >
                {initials}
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
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Joined {joinedLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {activeHabits.length}
                  </span>
                  <span>active {activeHabits.length === 1 ? 'habit' : 'habits'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {state.completions.length.toLocaleString()}
                  </span>
                  <span>total completions</span>
                </div>
              </div>
            </div>
          </div>

          {/* Achievements Showcase */}
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Achievements showcase
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                {unlockedAchievements.length}/{achievements.length}
              </span>
            </div>

            {unlockedAchievements.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                Complete habits to unlock your first profile badges.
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
          {/* 4-Card Summary Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                <span>Completions</span>
                <CheckCircle2 className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {state.completions.length.toLocaleString()}
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Total habits</span>
                <Layers className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {activeHabits.length}
              </div>
            </div>
          </div>

          {/* Most Consistent Habit Highlight */}
          {mostConsistent && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Target className="h-4 w-4 shrink-0 text-[var(--green-bright)]" />
                <span className="text-xs text-[var(--text-secondary)]">
                  Most consistent habit:
                </span>
                <button
                  type="button"
                  onClick={() => openHabitDetail(mostConsistent.habit.id)}
                  className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--green-bright)]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: mostConsistent.habit.color }}
                  />
                  <span className="truncate">{mostConsistent.habit.name}</span>
                </button>
              </div>
              <span className="font-mono text-xs text-[var(--text-secondary)]">
                {mostConsistent.stats.overallRate}% · {describeSchedule(mostConsistent.habit)}
              </span>
            </div>
          )}

          {/* Contribution Graph */}
          <ContributionGraph
            habits={state.habits}
            completions={state.completions}
            paletteId={state.preferences.graphPalette}
            theme={state.preferences.theme}
            weekStartsOn={state.preferences.weekStartsOn}
            todayKey={todayKey}
            selectedDate={selectedDay}
            onSelectDay={(day) => setSelectedDay(day.date)}
          />

          {/* Independent Habit Trackers */}
          <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Habit trackers ({activeHabits.length})
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {privacy.showHabitNames
                  ? 'Visible on shared card'
                  : 'Private on shared card'}
              </span>
            </div>

            {activeHabits.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                No habits tracked yet.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeHabits.map((habit) => {
                  const count = state.completions.filter(
                    (c) => c.habitId === habit.id,
                  ).length;
                  return (
                    <div
                      key={habit.id}
                      onClick={() => openHabitDetail(habit.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openHabitDetail(habit.id);
                        }
                      }}
                      className="min-w-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 transition-colors hover:border-[var(--text-muted)]"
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
                          onPreviewCellClick={() => openHabitDetail(habit.id)}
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
      <ShareProfileCardModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
      />
    </div>
  );
}
