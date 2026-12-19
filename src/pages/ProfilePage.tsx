import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  Camera,
  Check,
  GitCommitHorizontal,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Pencil,
  ShieldCheck,
  Trash2,
  Upload,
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
import { countActiveCompletions, getMostConsistentHabit } from '../utils/analytics';
import { ContributionGraph } from '../components/graph/ContributionGraph';
import { HabitContributionGraph } from '../components/graph/HabitContributionGraph';
import { HabitIcon } from '../components/habits/HabitIcon';
import { DayDetailModal } from '../components/graph/DayDetailModal';
import { ShareProfileCardModal } from '../components/profile/ShareProfileCardModal';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { describeSchedule } from '../utils/dates';
import { getProfilePrivacy } from '../utils/profileCard';
import {
  formatByteSize,
  processAvatarFile,
  type ProcessedAvatarResult,
} from '../utils/avatar';

export function ProfilePage() {
  const {
    state,
    todayKey,
    achievements,
    updateProfile,
    updatePreferences,
    pushToast,
    openHabitDetail,
  } = useApp();

  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [bioDraft, setBioDraft] = useState(state.profile.bio);
  const [displayNameDraft, setDisplayNameDraft] = useState(state.profile.displayName);

  // Staged profile photo preview state (preview before committing to IndexedDB)
  const [pendingAvatar, setPendingAvatar] = useState<ProcessedAvatarResult | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBioDraft(state.profile.bio);
    setDisplayNameDraft(state.profile.displayName);
  }, [state.profile.bio, state.profile.displayName]);

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );

  const streak = useMemo(
    () => calculateOverallStreak(state.completions, todayKey, state.habits),
    [state.completions, todayKey, state.habits],
  );

  const activeTotalCompletions = useMemo(
    () => countActiveCompletions(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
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
  const hasSavedPhoto = Boolean(state.profile.avatarDataUrl);
  const displayedAvatarUrl = pendingAvatar?.dataUrl ?? state.profile.avatarDataUrl;

  const handleSaveInlineProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: displayNameDraft.trim() || state.profile.username,
      bio: bioDraft.trim().slice(0, 240),
    });
    setCustomizeOpen(false);
  };

  const handleTriggerPhotoPicker = () => {
    setPhotoError(null);
    avatarInputRef.current?.click();
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setProcessingPhoto(true);
    try {
      const processed = await processAvatarFile(file);
      setPendingAvatar(processed);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not process the selected photo.';
      setPhotoError(message);
      pushToast({
        title: 'Photo could not be loaded',
        description: message,
        variant: 'error',
      });
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSavePhoto = () => {
    if (!pendingAvatar) return;
    updateProfile({ avatarDataUrl: pendingAvatar.dataUrl }, { silent: true });
    setPendingAvatar(null);
    setPhotoError(null);
    pushToast({
      title: 'Profile photo updated',
      description: 'Saved locally to your workspace.',
      variant: 'success',
    });
  };

  const handleCancelPhotoPreview = () => {
    setPendingAvatar(null);
    setPhotoError(null);
  };

  const handleRemovePhoto = () => {
    updateProfile({ avatarDataUrl: undefined }, { silent: true });
    setPendingAvatar(null);
    setPhotoError(null);
    pushToast({
      title: 'Profile photo removed',
      description: 'Reverted to your circular monogram avatar.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      {/* Hidden local photo file input */}
      <input
        ref={avatarInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={(e) => void handlePhotoFileChange(e)}
        aria-label="Choose profile photo file"
        className="hidden"
      />

      {/* Editorial Horizontal Profile Header */}
      <header className="border-b border-[var(--border-muted)] pb-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          {/* Left: Avatar + Identity */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="relative inline-flex shrink-0 self-start">
              <ProfileAvatar
                displayName={state.profile.displayName}
                username={state.profile.username}
                avatarColor={avatarColor}
                avatarDataUrl={displayedAvatarUrl}
                size="xl"
              />
              <button
                type="button"
                onClick={handleTriggerPhotoPicker}
                disabled={processingPhoto}
                aria-label={hasSavedPhoto ? 'Change profile photo' : 'Upload profile photo'}
                title={hasSavedPhoto ? 'Change profile photo' : 'Upload profile photo'}
                className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--green-bright)] hover:bg-[var(--bg-elevated)] hover:text-[var(--green-bright)] disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                  {state.profile.displayName || state.profile.username}
                </h1>
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  @{state.profile.username}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                    privacy.sharingEnabled
                      ? 'border-[var(--green-active)]/50 bg-[var(--green-primary)]/12 text-[var(--green-bright)]'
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
                      Private
                    </>
                  )}
                </span>
              </div>

              {state.profile.bio ? (
                <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
                  {state.profile.bio}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  No bio added yet.
                </p>
              )}

              {/* Compact Metadata & Photo Actions Row */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Joined {joinedLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Layers className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {activeHabits.length} {activeHabits.length === 1 ? 'habit' : 'habits'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {activeTotalCompletions.toLocaleString()}{' '}
                  {activeTotalCompletions === 1 ? 'completion' : 'completions'}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleTriggerPhotoPicker}
                  disabled={processingPhoto}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  <Upload className="h-3 w-3" />
                  {processingPhoto
                    ? 'Processing...'
                    : hasSavedPhoto
                      ? 'Change photo'
                      : 'Upload photo'}
                </button>
                {hasSavedPhoto && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: Theme + Customize + Share Actions */}
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <ThemeToggle
              theme={state.preferences.theme}
              onChange={(nextTheme) => updatePreferences({ theme: nextTheme })}
            />
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              aria-expanded={customizeOpen}
              className="bityn-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium"
            >
              <Pencil className="h-3.5 w-3.5" />
              {customizeOpen ? 'Close editor' : 'Customize'}
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Share card
            </button>
          </div>
        </div>

        {/* Staged Photo Preview Bar (before committing to IndexedDB) */}
        {pendingAvatar && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--green-active)]/50 bg-[var(--green-primary)]/10 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--green-bright)]">
                  Photo preview ready
                </span>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {pendingAvatar.width}×{pendingAvatar.height} ·{' '}
                  {formatByteSize(pendingAvatar.byteSize)}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Review your circular avatar above, then save to store it locally on this device.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelPhotoPreview}
                className="bityn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePhoto}
                className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium"
              >
                <Check className="h-3.5 w-3.5" />
                Save photo
              </button>
            </div>
          </div>
        )}

        {photoError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{photoError}</span>
          </div>
        )}
      </header>

      {/* Inline Profile Customization Panel */}
      {customizeOpen && (
        <section className="bityn-surface-card animate-fade-slide rounded-lg p-5">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Palette className="h-4 w-4 text-[var(--green-bright)]" />
              Customize profile &amp; card appearance
            </h2>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              aria-label="Close customization panel"
              className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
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
                  Avatar accent &amp; ring color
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
                        className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                          selected
                            ? 'scale-110 border-[var(--text-primary)]'
                            : 'border-[var(--border-default)] hover:scale-105'
                        }`}
                      >
                        {selected && (
                          <span className="h-2 w-2 rounded-full bg-[#090C10]" />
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
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(Object.keys(PROFILE_CARD_THEMES) as ProfileCardTheme[]).map((id) => {
                  const t = PROFILE_CARD_THEMES[id];
                  const selected = cardTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateProfile({ cardTheme: id }, { silent: true })}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/12'
                          : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--border-card-hover)]'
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] pt-3">
              <span className="text-[11px] text-[var(--text-muted)]">
                Profile photos: JPG, PNG, WebP · max 5 MB · stored locally only
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="bityn-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bityn-btn-primary rounded-md px-4 py-1.5 text-xs font-medium"
                >
                  Save profile
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Unified 4-Column Hairline Telemetry Bar */}
      <section
        aria-label="Profile statistics"
        className="bityn-surface-card grid grid-cols-2 rounded-2xl sm:grid-cols-4"
      >
        <div className="border-r border-b border-[var(--border-muted)] px-4 py-3.5 sm:border-b-0 sm:px-5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Current streak
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                streak.current > 0
                  ? 'text-[var(--green-bright)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {streak.current}d
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              {streak.activeToday ? 'Active today' : 'Pending'}
            </span>
          </div>
        </div>

        <div className="border-b border-[var(--border-muted)] px-4 py-3.5 sm:border-r sm:border-b-0 sm:px-5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Longest streak
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {streak.longest}d
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">All-time best</span>
          </div>
        </div>

        <div className="border-r border-[var(--border-muted)] px-4 py-3.5 sm:px-5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Completions
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {activeTotalCompletions.toLocaleString()}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Verified</span>
          </div>
        </div>

        <div className="px-4 py-3.5 sm:px-5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Most consistent
          </span>
          {mostConsistent ? (
            <div className="mt-1.5 min-w-0">
              <button
                type="button"
                onClick={() => openHabitDetail(mostConsistent.habit.id)}
                className="inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:text-[var(--green-bright)]"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: mostConsistent.habit.color }}
                />
                <span className="truncate">{mostConsistent.habit.name}</span>
              </button>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {mostConsistent.stats.overallRate}% · {describeSchedule(mostConsistent.habit)}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 font-mono text-sm text-[var(--text-muted)]">—</p>
          )}
        </div>
      </section>

      {/* Overall 365-Day Contribution Graph */}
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

      {/* Earned Achievements Strip (directly on canvas) */}
      <section className="border-t border-[var(--border-muted)] pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Achievements
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {unlockedAchievements.length} / {achievements.length} unlocked
          </span>
        </div>

        {unlockedAchievements.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            Complete habits to unlock your first profile badges.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {unlockedAchievements.map((badge) => (
              <span
                key={badge.id}
                title={badge.description}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-card)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
              >
                <Award className="h-3.5 w-3.5 shrink-0 text-[var(--green-bright)]" />
                {badge.title}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Independent Habit Trackers (2-col flat grid, directly on canvas) */}
      <section className="border-t border-[var(--border-muted)] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Habit trackers
              <span className="ml-2 font-mono text-xs font-normal text-[var(--text-muted)]">
                ({activeHabits.length})
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Independent consistency heatmaps per habit
            </p>
          </div>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {privacy.showHabitNames
              ? 'Names visible on shared card'
              : 'Names private on shared card'}
          </span>
        </div>

        {activeHabits.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-[var(--border-default)] px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
            No habits tracked yet.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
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
                  className="bityn-surface-card min-w-0 cursor-pointer rounded-2xl p-5 hover:border-[var(--border-card-hover)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                        style={{
                          backgroundColor: `${habit.color}1A`,
                          color: habit.color,
                        }}
                      >
                        <HabitIcon name={habit.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {habit.name}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
                          {describeSchedule(habit)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--bg-surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {count} {count === 1 ? 'log' : 'logs'}
                    </span>
                  </div>
                  <div className="mt-4">
                    <HabitContributionGraph
                      habit={habit}
                      completions={state.completions}
                      theme={state.preferences.theme}
                      weekStartsOn={state.preferences.weekStartsOn}
                      todayKey={todayKey}
                      variant="preview"
                      previewDays={154}
                      onPreviewCellClick={() => openHabitDetail(habit.id)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <DayDetailModal dateKey={selectedDay} onClose={() => setSelectedDay(null)} />
      <ShareProfileCardModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
      />
    </div>
  );
}
