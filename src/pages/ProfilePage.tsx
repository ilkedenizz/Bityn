import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  Camera,
  Check,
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
  Trash2,
  Trophy,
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
import { getMostConsistentHabit } from '../utils/analytics';
import { ContributionGraph } from '../components/graph/ContributionGraph';
import { HabitContributionGraph } from '../components/graph/HabitContributionGraph';
import { HabitIcon } from '../components/habits/HabitIcon';
import { DayDetailModal } from '../components/graph/DayDetailModal';
import { ShareProfileCardModal } from '../components/profile/ShareProfileCardModal';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { StatCard } from '../components/ui/StatCard';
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
      {/* Header Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-muted)] pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              Profile
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                privacy.sharingEnabled
                  ? 'border-[var(--green-active)]/60 bg-[var(--green-primary)]/15 text-[var(--green-bright)]'
                  : 'border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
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
            Your local BITYN identity, consistency overview, global theme, and privacy-controlled profile card.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle
            theme={state.preferences.theme}
            onChange={(nextTheme) => updatePreferences({ theme: nextTheme })}
          />

          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-expanded={customizeOpen}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-card)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-xs transition-colors hover:border-[var(--border-card-hover)] hover:bg-[var(--bg-elevated)]"
          >
            <Pencil className="h-3.5 w-3.5" />
            {customizeOpen ? 'Close editor' : 'Customize profile'}
          </button>

          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[var(--green-active)]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Share profile card
          </button>
        </div>
      </div>

      {/* Inline Profile Customization Drawer */}
      {customizeOpen && (
        <section className="bityn-profile-card animate-fade-slide rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[var(--border-muted)] pb-3.5">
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

            <div className="flex justify-end gap-2 border-t border-[var(--border-muted)] pt-3">
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Identity Column */}
        <aside className="min-w-0 space-y-5 lg:col-span-4 xl:col-span-3">
          {/* Identity & Photo Card */}
          <div className="bityn-profile-card overflow-hidden rounded-xl">
            <div
              className="h-1.5 w-full"
              style={{ backgroundColor: avatarColor }}
              aria-hidden="true"
            />
            <div className="p-5">
              {/* Hidden local photo file input */}
              <input
                ref={avatarInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => void handlePhotoFileChange(e)}
                aria-label="Choose profile photo file"
                className="hidden"
              />

              {/* Circular Avatar + Quick Camera Action */}
              <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
                <div className="relative inline-flex">
                  <ProfileAvatar
                    displayName={state.profile.displayName}
                    username={state.profile.username}
                    avatarColor={avatarColor}
                    avatarDataUrl={displayedAvatarUrl}
                    size="xl"
                    className="shadow-md"
                  />
                  <button
                    type="button"
                    onClick={handleTriggerPhotoPicker}
                    disabled={processingPhoto}
                    aria-label={
                      hasSavedPhoto ? 'Change profile photo' : 'Upload profile photo'
                    }
                    title={hasSavedPhoto ? 'Change profile photo' : 'Upload profile photo'}
                    className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-md transition-colors hover:border-[var(--green-bright)] hover:bg-[var(--bg-elevated)] hover:text-[var(--green-bright)] disabled:opacity-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Staged Preview Confirmation Bar (before saving to IndexedDB) */}
                {pendingAvatar ? (
                  <div className="mt-3.5 w-full rounded-lg border border-[var(--green-active)]/60 bg-[var(--green-primary)]/10 p-3 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--green-bright)]">
                        Photo preview ready
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                        {pendingAvatar.width}×{pendingAvatar.height} ·{' '}
                        {formatByteSize(pendingAvatar.byteSize)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Review your circular crop above, then save to store it locally.
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSavePhoto}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[var(--green-primary)] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--green-active)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save photo
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelPhotoPreview}
                        className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3.5 flex w-full flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <button
                      type="button"
                      onClick={handleTriggerPhotoPicker}
                      disabled={processingPhoto}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-card-hover)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                    >
                      <Upload className="h-3 w-3 text-[var(--text-secondary)]" />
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
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger)]/50 hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                )}

                {photoError && (
                  <div
                    role="alert"
                    className="mt-2.5 flex w-full items-start gap-1.5 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-2.5 py-2 text-left text-[11px] text-[var(--danger)]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{photoError}</span>
                  </div>
                )}

                <p className="mt-2 text-[10px] text-[var(--text-muted)]">
                  JPG, PNG, WebP · max 5 MB · stored locally only
                </p>

                {/* Display Name & Username */}
                <div className="mt-4 w-full border-t border-[var(--border-muted)] pt-4">
                  <h2 className="truncate text-lg font-bold tracking-tight text-[var(--text-primary)]">
                    {state.profile.displayName || state.profile.username}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                    @{state.profile.username}
                  </p>
                </div>

                {state.profile.bio ? (
                  <p className="mt-3 w-full text-xs leading-relaxed text-[var(--text-secondary)]">
                    {state.profile.bio}
                  </p>
                ) : (
                  <p className="mt-3 w-full text-xs italic text-[var(--text-muted)]">
                    No bio added yet.
                  </p>
                )}
              </div>

              {/* Structured Profile Metadata Box */}
              <div className="mt-5 space-y-2.5 rounded-lg border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    Joined
                  </span>
                  <span className="font-medium text-[var(--text-primary)]">{joinedLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    Active {activeHabits.length === 1 ? 'habit' : 'habits'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {activeHabits.length}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    Total {state.completions.length === 1 ? 'completion' : 'completions'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {state.completions.length.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Achievements Showcase Card */}
          <div className="bityn-profile-card rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-muted)] pb-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--green-bright)]" />
                <h3 className="text-xs font-semibold tracking-wide text-[var(--text-primary)] uppercase">
                  Achievements
                </h3>
              </div>
              <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                {unlockedAchievements.length}/{achievements.length}
              </span>
            </div>

            {unlockedAchievements.length === 0 ? (
              <p className="mt-3.5 rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-4 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                Complete habits to unlock your first profile badges.
              </p>
            ) : (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {unlockedAchievements.map((badge) => (
                  <span
                    key={badge.id}
                    title={badge.description}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--green-active)]/50 bg-[var(--green-primary)]/15 px-2.5 py-1 text-[11px] font-medium text-[var(--green-bright)]"
                  >
                    <Award className="h-3 w-3 shrink-0" />
                    {badge.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Overview Column */}
        <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          {/* 4-Card Summary Metrics */}
          <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
            <StatCard
              label="Current streak"
              value={`${streak.current}d`}
              sublabel={streak.activeToday ? 'Active today' : 'Pending today'}
              icon={<Flame className="h-4 w-4 text-[var(--green-bright)]" />}
              accent={streak.current > 0}
            />
            <StatCard
              label="Longest streak"
              value={`${streak.longest}d`}
              sublabel="All-time best"
              icon={<Trophy className="h-4 w-4" />}
            />
            <StatCard
              label="Completions"
              value={state.completions.length.toLocaleString()}
              sublabel="Verified total"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <StatCard
              label="Total habits"
              value={activeHabits.length}
              sublabel="Active trackers"
              icon={<Layers className="h-4 w-4" />}
            />
          </div>

          {/* Most Consistent Habit Highlight */}
          {mostConsistent && (
            <div className="bityn-profile-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--green-active)]/40 bg-[var(--green-primary)]/12">
                  <Target className="h-4 w-4 text-[var(--green-bright)]" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
                    Most consistent habit
                  </span>
                  <button
                    type="button"
                    onClick={() => openHabitDetail(mostConsistent.habit.id)}
                    className="mt-0.5 inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--green-bright)]"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: mostConsistent.habit.color }}
                    />
                    <span className="truncate">{mostConsistent.habit.name}</span>
                  </button>
                </div>
              </div>
              <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text-primary)]">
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
          <section className="bityn-profile-card rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] pb-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Habit trackers ({activeHabits.length})
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Independent consistency heatmaps per habit
                </p>
              </div>
              <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                {privacy.showHabitNames
                  ? 'Visible on shared card'
                  : 'Private on shared card'}
              </span>
            </div>

            {activeHabits.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                No habits tracked yet.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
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
                      className="min-w-0 rounded-lg border border-[var(--border-card)] bg-[var(--bg-canvas)] p-4 transition-all hover:border-[var(--border-card-hover)] hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border"
                            style={{
                              borderColor: `${habit.color}55`,
                              backgroundColor: `${habit.color}1A`,
                              color: habit.color,
                            }}
                          >
                            <HabitIcon name={habit.icon} className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {habit.name}
                            </p>
                            <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                              {describeSchedule(habit)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded border border-[var(--border-muted)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
                          {count} {count === 1 ? 'log' : 'logs'}
                        </span>
                      </div>
                      <div className="mt-3">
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
