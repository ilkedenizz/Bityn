import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  Lock,
  Palette,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ProfileCardTheme, ProfilePrivacySettings } from '../../domain/types';
import {
  DEFAULT_AVATAR_COLOR,
  PROFILE_AVATAR_COLORS,
  PROFILE_CARD_THEMES,
} from '../../domain/constants';
import { useApp } from '../../context/AppContext';
import {
  buildShareableProfileData,
  buildShareableSummaryText,
  getProfilePrivacy,
  renderProfileCardSvg,
  renderProfileCardToPngBlob,
} from '../../utils/profileCard';

interface ShareProfileCardModalProps {
  open: boolean;
  onClose: () => void;
}

const PRIVACY_FIELDS: Array<{
  key: Exclude<keyof ProfilePrivacySettings, 'sharingEnabled'>;
  label: string;
  note?: string;
}> = [
  { key: 'showBio', label: 'Bio' },
  { key: 'showCurrentStreak', label: 'Current streak' },
  { key: 'showLongestStreak', label: 'Longest streak' },
  { key: 'showTotalCompletions', label: 'Total completions' },
  { key: 'showTotalHabits', label: 'Total habits' },
  { key: 'showContributionGraph', label: 'Contribution graph' },
  { key: 'showAchievements', label: 'Achievements' },
  { key: 'showHabitNames', label: 'Habit names', note: 'Hidden by default' },
];

export function ShareProfileCardModal({ open, onClose }: ShareProfileCardModalProps) {
  const {
    state,
    todayKey,
    achievements,
    updateProfile,
    updateProfilePrivacy,
    pushToast,
  } = useApp();

  const [exportingPng, setExportingPng] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const privacy = useMemo(() => getProfilePrivacy(state.profile), [state.profile]);
  const avatarColor = state.profile.avatarColor ?? DEFAULT_AVATAR_COLOR;
  const cardTheme: ProfileCardTheme = state.profile.cardTheme ?? 'github-dark';

  const shareableData = useMemo(
    () => buildShareableProfileData(state, achievements, todayKey),
    [state, achievements, todayKey],
  );

  const svgString = useMemo(() => renderProfileCardSvg(shareableData), [shareableData]);

  const svgPreviewSrc = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`,
    [svgString],
  );

  if (!open) return null;

  const handleDownloadPng = async () => {
    if (!privacy.sharingEnabled || exportingPng) return;
    setExportingPng(true);
    try {
      const pngBlob = await renderProfileCardToPngBlob(svgString, 1200, 630, 2);
      const url = URL.createObjectURL(pngBlob);
      const fileName = `bityn-profile-${state.profile.username}-${todayKey}.png`;
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast({
        title: 'Profile card exported',
        description: `Saved ${fileName} (2400×1260 PNG)`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'PNG export failed',
        description: err instanceof Error ? err.message : 'Could not render profile card.',
        variant: 'error',
      });
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopySummary = async () => {
    if (!privacy.sharingEnabled) return;
    try {
      await navigator.clipboard.writeText(buildShareableSummaryText(shareableData));
      setCopied(true);
      pushToast({
        title: 'Privacy-filtered summary copied',
        variant: 'success',
      });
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-muted)] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="h-4 w-4 text-[var(--green-bright)]" />
            <div>
              <h2
                id="share-card-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Shareable Profile Card
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Customize appearance, choose exactly what to reveal, and export a high-res PNG locally.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile card studio"
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* Privacy Master Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  privacy.sharingEnabled
                    ? 'text-[var(--green-bright)]'
                    : 'text-[var(--text-muted)]'
                }`}
              />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Enable profile card sharing
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Disabled by default. Turning this on unlocks local PNG card generation—nothing is ever uploaded to a server.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={privacy.sharingEnabled}
              aria-label="Enable profile card sharing"
              onClick={() =>
                updateProfilePrivacy({ sharingEnabled: !privacy.sharingEnabled })
              }
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                privacy.sharingEnabled
                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  privacy.sharingEnabled ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {!privacy.sharingEnabled ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)]/60 px-6 py-12 text-center">
              <Lock className="h-7 w-7 text-[var(--text-muted)]" />
              <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                Profile sharing is turned off
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                Your habit activity stays completely private. Enable profile card sharing above when you want to preview and download a local PNG card with your chosen visibility rules.
              </p>
              <button
                type="button"
                onClick={() => updateProfilePrivacy({ sharingEnabled: true })}
                className="mt-4 rounded-md bg-[var(--green-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--green-active)]"
              >
                Enable local card sharing
              </button>
            </div>
          ) : (
            <>
              {/* Live 1200x630 Card Preview */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Live preview (1200 × 630 · exported at 2× PNG)
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {privacy.showHabitNames
                      ? 'Habit names visible'
                      : 'Habit names hidden'}
                  </span>
                </div>
                <div className="overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] shadow-lg">
                  <img
                    src={svgPreviewSrc}
                    alt={`BITYN shareable profile card preview for @${state.profile.username}`}
                    className="block h-auto w-full aspect-[1200/630]"
                  />
                </div>
              </div>

              {/* Controls Grid: Privacy + Theme/Avatar */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Granular Privacy Checkboxes */}
                <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
                  <div className="flex items-center gap-2">
                    <Eye className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      Visible on exported card
                    </h3>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Hidden fields are completely excluded from the exported PNG and copied text.
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {PRIVACY_FIELDS.map((field) => {
                      const checked = privacy[field.key];
                      return (
                        <button
                          key={field.key}
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() =>
                            updateProfilePrivacy({ [field.key]: !checked })
                          }
                          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                            checked
                              ? 'border-[var(--green-active)]/60 bg-[var(--green-primary)]/10 text-[var(--text-primary)]'
                              : 'border-[var(--border-muted)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{field.label}</div>
                            {field.note && (
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {field.note}
                              </div>
                            )}
                          </div>
                          {checked ? (
                            <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--green-bright)]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Card Theme & Avatar Color */}
                <div className="space-y-4 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Palette className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                        Card theme
                      </h3>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      {(Object.keys(PROFILE_CARD_THEMES) as ProfileCardTheme[]).map((id) => {
                        const t = PROFILE_CARD_THEMES[id];
                        const selected = cardTheme === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => updateProfile({ cardTheme: id }, { silent: true })}
                            className={`flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors ${
                              selected
                                ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/10'
                                : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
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

                  <div className="border-t border-[var(--border-muted)] pt-3">
                    <span className="block text-xs font-semibold text-[var(--text-primary)]">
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
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] bg-[var(--bg-canvas)]/70 px-4 py-3 sm:px-5">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Info className="h-3.5 w-3.5 shrink-0" />
            Local PNG export only — no hosted public URL is created.
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!privacy.sharingEnabled}
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy text summary
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!privacy.sharingEnabled || exportingPng}
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--green-primary)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--green-active)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingPng ? 'Rendering PNG...' : 'Download PNG'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
