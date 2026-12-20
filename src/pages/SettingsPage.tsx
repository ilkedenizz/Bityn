import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Lock,
  Moon,
  Palette,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  Upload,
  User,
  Volume2,
} from 'lucide-react';
import type { BitynState, GraphPaletteId, ThemeMode } from '../domain/types';
import { BACKUP_SCHEMA_VERSION, GRAPH_PALETTES } from '../domain/constants';
import { useApp } from '../context/AppContext';
import { auditCompletionIntegrity, validateUsername } from '../utils/validation';
import { formatReadableDate, formatTimeAgo } from '../utils/dates';
import {
  describeReminderDays,
  getNotificationPreferences,
  isNotificationSoundSupported,
} from '../utils/reminders';
import type { BackupInspectionSummary } from '../utils/backup';
import {
  exportCompletionsToCsv,
  exportHabitsToCsv,
  exportStatisticsToCsv,
} from '../utils/csvExport';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ImportBackupModal } from '../components/settings/ImportBackupModal';
import { getNotificationTransport } from '../platform/notifications';

const THEMES: Array<{
  id: ThemeMode;
  label: string;
  description: string;
  previewBg: string;
  previewCard: string;
  previewBorder: string;
}> = [
  {
    id: 'dark',
    label: 'Dark — Midnight Slate',
    description: 'Soft deep slate-charcoal surfaces with indigo-violet & mint accents',
    previewBg: '#11131C',
    previewCard: '#1A1E2D',
    previewBorder: '#293048',
  },
  {
    id: 'light',
    label: 'Light — Warm Studio',
    description: 'Airy warm alabaster canvas with porcelain cards and soft indigo accents',
    previewBg: '#F6F4EF',
    previewCard: '#FDFCFA',
    previewBorder: '#E3DED4',
  },
];

export function SettingsPage() {
  const {
    state,
    todayKey,
    updateProfile,
    updatePreferences,
    updateNotificationPreferences,
    updateHabitReminder,
    browserNotificationStatus,
    nativeReminderSync,
    requestNotificationPermission,
    openExactAlarmSettings,
    exportDataJson,
    markBackupExported,
    inspectBackupJson,
    applyBackupImport,
    removeCompletionById,
    resetAllData,
    pushToast,
  } = useApp();

  const notifPrefs = useMemo(
    () => getNotificationPreferences(state.preferences.notifications),
    [state.preferences.notifications],
  );
  const notifTransport = useMemo(() => getNotificationTransport(), []);
  const soundSupported = useMemo(() => isNotificationSoundSupported(), []);
  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits],
  );
  const [requestingPerm, setRequestingPerm] = useState(false);

  const anomalies = useMemo(
    () => auditCompletionIntegrity(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const [username, setUsername] = useState(state.profile.username);
  const [displayName, setDisplayName] = useState(state.profile.displayName);
  const [bio, setBio] = useState(state.profile.bio);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    state: BitynState;
    summary: BackupInspectionSummary;
  } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setUsername(state.profile.username);
    setDisplayName(state.profile.displayName);
    setBio(state.profile.bio);
  }, [state.profile.username, state.profile.displayName, state.profile.bio]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const triggerDownload = (content: string, fileName: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateUsername(username);
    if (err) {
      setUsernameError(err);
      return;
    }
    setUsernameError(null);
    updateProfile({
      username: username.trim(),
      displayName: displayName.trim() || username.trim(),
      bio: bio.trim(),
    });
  };

  const handleExport = () => {
    const json = exportDataJson();
    const fileName = `bityn-backup-${todayKey}.json`;
    triggerDownload(json, fileName, 'application/json;charset=utf-8');
    markBackupExported();
    pushToast({
      title: 'Backup exported',
      description: `Saved ${fileName} (Schema v${BACKUP_SCHEMA_VERSION})`,
      variant: 'success',
    });
  };

  const handleExportCsv = (kind: 'habits' | 'completions' | 'statistics') => {
    let csv = '';
    let fileName = '';
    if (kind === 'habits') {
      csv = exportHabitsToCsv(
        state.habits,
        state.completions,
        todayKey,
        state.preferences.weekStartsOn,
      );
      fileName = `bityn-habits-${todayKey}.csv`;
    } else if (kind === 'completions') {
      csv = exportCompletionsToCsv(state.habits, state.completions);
      fileName = `bityn-completions-${todayKey}.csv`;
    } else {
      csv = exportStatisticsToCsv(
        state.habits,
        state.completions,
        todayKey,
        state.preferences.weekStartsOn,
      );
      fileName = `bityn-statistics-${todayKey}.csv`;
    }
    triggerDownload(csv, fileName, 'text/csv;charset=utf-8');
    pushToast({
      title: 'CSV exported',
      description: `Saved ${fileName} (Excel & Google Sheets compatible)`,
      variant: 'success',
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = inspectBackupJson(content);
      if (!res.ok) {
        setImportError(res.error);
        pushToast({
          title: 'Backup file rejected',
          description: res.error,
          variant: 'error',
        });
      } else {
        setPendingImport({
          fileName: file.name,
          state: res.state,
          summary: res.summary,
        });
      }
    };
    reader.onerror = () => {
      setImportError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = (mode: 'merge' | 'replace') => {
    if (!pendingImport) return;
    const { preReplaceBackupJson } = applyBackupImport(pendingImport.state, mode);
    if (mode === 'replace' && preReplaceBackupJson) {
      triggerDownload(
        preReplaceBackupJson,
        `bityn-pre-replace-backup-${todayKey}.json`,
        'application/json;charset=utf-8',
      );
    }
    setPendingImport(null);
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header & Section Jump Links */}
      <div className="border-b border-[var(--border-muted)] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Customize your BITYN profile, visual theme, reminders, and local data backups.
        </p>

        <nav
          aria-label="Settings sections"
          className="mt-4 flex flex-wrap items-center gap-1.5"
        >
          {[
            { href: '#settings-profile', label: 'Profile' },
            { href: '#settings-appearance', label: 'Appearance' },
            { href: '#settings-reminders', label: 'Reminders' },
            { href: '#settings-data', label: 'Data & Backups' },
            { href: '#settings-danger', label: 'Danger Zone' },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      {/* Profile Settings */}
      <section id="settings-profile" className="bityn-surface-card scroll-mt-16 rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <User className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Profile</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 p-5" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-username"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Username
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-[var(--text-muted)]">
                  @
                </span>
                <input
                  id="settings-username"
                  type="text"
                  maxLength={32}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (usernameError) setUsernameError(null);
                  }}
                  className="w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] py-2 pr-3 pl-7 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
                />
              </div>
              {usernameError && (
                <p className="mt-1 text-[11px] text-[var(--danger)]">{usernameError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="settings-displayname"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Display name
              </label>
              <input
                id="settings-displayname"
                type="text"
                maxLength={50}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-bio"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Profile introduction
            </label>
            <textarea
              id="settings-bio"
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1.5 w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="bityn-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Save profile
            </button>
          </div>
        </form>
      </section>

      {/* Theme & Contribution Graph Colors */}
      <section id="settings-appearance" className="bityn-surface-card scroll-mt-16 rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <Palette className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Appearance &amp; Contribution Graph
          </h2>
        </div>

        <div className="space-y-6 p-5">
          {/* Theme */}
          <div>
            <span className="block text-xs font-medium text-[var(--text-primary)]">
              Interface theme
            </span>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Applies immediately across every page, chart, and modal. Saved locally.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {THEMES.map((t) => {
                const selected = state.preferences.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updatePreferences({ theme: t.id })}
                    aria-pressed={selected}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-card)] bg-[var(--bg-surface-subtle)] hover:border-[var(--border-card-hover)]'
                    }`}
                  >
                    <span
                      className="mt-0.5 flex h-9 w-11 shrink-0 flex-col justify-between rounded-lg border p-1.5"
                      style={{
                        backgroundColor: t.previewBg,
                        borderColor: t.previewBorder,
                      }}
                      aria-hidden="true"
                    >
                      <span
                        className="h-2.5 w-full rounded-[2px] border"
                        style={{
                          backgroundColor: t.previewCard,
                          borderColor: t.previewBorder,
                        }}
                      />
                      <span className="flex items-center gap-1">
                        <span className="h-1.5 w-3 rounded-full bg-[#7B6EF6]" />
                        <span className="h-1.5 w-2.5 rounded-full bg-[#34D399]" />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          {t.id === 'dark' ? (
                            <Moon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                          ) : (
                            <Sun className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                          )}
                          {t.label}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                        {t.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Graph Color Palette */}
          <div>
            <span className="block text-xs font-medium text-[var(--text-primary)]">
              Contribution graph palette
            </span>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(Object.keys(GRAPH_PALETTES) as GraphPaletteId[]).map((id) => {
                const palette = GRAPH_PALETTES[id];
                const selected = state.preferences.graphPalette === id;
                const previewLevels =
                  state.preferences.theme === 'light'
                    ? palette.lightLevels
                    : palette.darkLevels;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updatePreferences({ graphPalette: id })}
                    aria-pressed={selected}
                    className={`flex items-center justify-between gap-3 rounded-md border px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/10'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        {palette.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {palette.description}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {previewLevels.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-[2px]"
                          style={{
                            backgroundColor: hex,
                            boxShadow: 'inset 0 0 0 1px var(--cell-outline)',
                          }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="bityn-surface-card rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <Sliders className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Preferences</h2>
        </div>

        <div className="divide-y divide-[var(--border-muted)] px-5">
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                First day of week
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Applies to contribution graph rows, weekly goals, and weekday statistics.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-0.5">
              {(
                [
                  { val: 1, label: 'Monday' },
                  { val: 0, label: 'Sunday' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updatePreferences({ weekStartsOn: opt.val })}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    state.preferences.weekStartsOn === opt.val
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Compact habit rows
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Denser row layout for larger habit lists.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.preferences.compactMode}
              onClick={() =>
                updatePreferences({ compactMode: !state.preferences.compactMode })
              }
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                state.preferences.compactMode
                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  state.preferences.compactMode ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Reminders & Notifications */}
      <section id="settings-reminders" className="bityn-surface-card scroll-mt-16 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Reminders &amp; Notifications
            </h2>
          </div>

          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
              browserNotificationStatus === 'granted'
                ? 'border-[var(--green-active)]/60 bg-[var(--green-primary)]/15 text-[var(--green-bright)]'
                : browserNotificationStatus === 'denied'
                  ? 'border-[var(--danger)]/50 bg-[var(--danger-bg)] text-[var(--danger)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            {`${notifTransport.capabilities.isNative ? 'Android permission' : 'Browser permission'}: ${
              browserNotificationStatus === 'granted'
                ? 'Granted'
                : browserNotificationStatus === 'denied'
                  ? 'Denied'
                  : browserNotificationStatus === 'unsupported'
                    ? 'Unsupported'
                    : 'Not requested'
            }`}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-muted)] px-5">
          {/* Honest platform notification limitation banner */}
          <div className="py-4">
            <div className="flex items-start gap-2.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <div className="space-y-1 leading-relaxed">
                <p>{notifTransport.capabilities.primaryNote}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {notifTransport.capabilities.limitationNote}
                </p>
                {notifTransport.capabilities.isNative &&
                  nativeReminderSync &&
                  browserNotificationStatus === 'granted' && (
                    <p className="pt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                      {nativeReminderSync.scheduledCount > 0
                        ? `Scheduled ${nativeReminderSync.scheduledCount} Android reminder ${
                            nativeReminderSync.scheduledCount === 1 ? 'alarm' : 'alarms'
                          }${nativeReminderSync.exactAlarmsGranted ? ' (exact timing)' : ' (battery-friendly timing)'}.`
                        : 'No active Android reminder alarms scheduled.'}
                    </p>
                  )}
              </div>
            </div>
          </div>

          {/* Global reminders master switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Enable habit reminders
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {notifTransport.capabilities.isNative
                  ? 'Master switch for Android local notifications and in-app Notification Center (off by default).'
                  : 'Master switch for in-app Notification Center and browser reminders (off by default).'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifPrefs.enabled}
              aria-label="Enable habit reminders"
              onClick={() =>
                updateNotificationPreferences({ enabled: !notifPrefs.enabled })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors sm:h-5 sm:w-9 ${
                notifPrefs.enabled
                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform sm:h-3.5 sm:w-3.5 ${
                  notifPrefs.enabled
                    ? 'translate-x-5 sm:translate-x-4'
                    : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* OS / Browser notifications permission + toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {notifTransport.capabilities.isNative
                  ? 'Android device notifications'
                  : 'Browser desktop notifications'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {notifTransport.capabilities.isNative
                  ? browserNotificationStatus === 'denied'
                    ? 'Notifications are denied in Android settings. Re-enable notifications for BITYN in Android System Settings → Apps → BITYN to receive device alerts; in-app Notification Center still works.'
                    : browserNotificationStatus === 'granted'
                      ? 'Schedule local Android alerts for daily and weekly habit reminders, even when BITYN is in the background.'
                      : browserNotificationStatus === 'unsupported'
                        ? 'Local notifications plugin is unavailable on this device. In-app Notification Center remains active.'
                        : 'Android notification permission is only requested when you tap Enable below.'
                  : browserNotificationStatus === 'unsupported'
                    ? 'This browser does not support the Web Notifications API. In-app Notification Center remains active.'
                    : browserNotificationStatus === 'denied'
                      ? 'Notifications are blocked in your browser site settings. Re-enable them in browser settings to receive desktop alerts; in-app notifications still work.'
                      : browserNotificationStatus === 'granted'
                        ? 'Send native OS/browser alerts for due reminders while BITYN is open.'
                        : 'Permission is only requested when you explicitly click Enable below.'}
              </p>
              {notifTransport.capabilities.isNative &&
                browserNotificationStatus === 'granted' &&
                notifPrefs.enabled &&
                notifPrefs.browserNotificationsEnabled &&
                nativeReminderSync &&
                !nativeReminderSync.exactAlarmsGranted && (
                  <button
                    type="button"
                    onClick={() => void openExactAlarmSettings()}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-text)] hover:border-[var(--accent-border)]"
                  >
                    Allow exact alarm timing in Android Settings
                  </button>
                )}
            </div>

            {browserNotificationStatus === 'default' ? (
              <button
                type="button"
                disabled={requestingPerm}
                onClick={async () => {
                  setRequestingPerm(true);
                  try {
                    await requestNotificationPermission();
                  } finally {
                    setRequestingPerm(false);
                  }
                }}
                className="min-h-[38px] shrink-0 rounded-lg bg-[var(--green-primary)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)] disabled:opacity-60 sm:min-h-0 sm:rounded-md sm:px-3"
              >
                {requestingPerm
                  ? 'Requesting...'
                  : notifTransport.capabilities.isNative
                    ? 'Enable Android alerts'
                    : 'Enable browser alerts'}
              </button>
            ) : browserNotificationStatus === 'granted' ? (
              <button
                type="button"
                role="switch"
                aria-checked={notifPrefs.browserNotificationsEnabled}
                aria-label={
                  notifTransport.capabilities.isNative
                    ? 'Toggle Android device notifications'
                    : 'Toggle browser desktop notifications'
                }
                onClick={() =>
                  updateNotificationPreferences({
                    browserNotificationsEnabled: !notifPrefs.browserNotificationsEnabled,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors sm:h-5 sm:w-9 ${
                  notifPrefs.browserNotificationsEnabled
                    ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform sm:h-3.5 sm:w-3.5 ${
                    notifPrefs.browserNotificationsEnabled
                      ? 'translate-x-5 sm:translate-x-4'
                      : 'translate-x-0.5'
                  }`}
                />
              </button>
            ) : (
              <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                {browserNotificationStatus === 'denied' ? 'Permission denied' : 'In-app fallback'}
              </span>
            )}
          </div>

          {/* Default daily reminder time */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <label
                htmlFor="settings-default-reminder-time"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Default daily reminder time
              </label>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Pre-filled local time when enabling a reminder on a habit.
              </p>
            </div>
            <input
              id="settings-default-reminder-time"
              type="time"
              value={notifPrefs.defaultReminderTime}
              onChange={(e) => {
                if (e.target.value) {
                  updateNotificationPreferences({ defaultReminderTime: e.target.value });
                }
              }}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--green-bright)] focus:outline-none"
            />
          </div>

          {/* Notification sound (shown only when Web Audio API is technically supported) */}
          {soundSupported && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex items-start gap-2">
                <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <div>
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Notification chime
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Play a subtle Web Audio tone when a reminder fires in an active tab.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifPrefs.soundEnabled}
                aria-label="Toggle notification chime"
                onClick={() =>
                  updateNotificationPreferences({ soundEnabled: !notifPrefs.soundEnabled })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                  notifPrefs.soundEnabled
                    ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    notifPrefs.soundEnabled ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Per-habit reminder controls */}
          <div className="py-4">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              Per-habit reminders
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Toggle and adjust local reminder times individually per habit.
            </p>

            {activeHabits.length === 0 ? (
              <p className="mt-3 rounded-md border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-4 text-center text-xs text-[var(--text-secondary)]">
                Create a habit first to configure per-habit reminder schedules.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                {activeHabits.map((habit) => {
                  const enabled = Boolean(habit.reminder?.enabled);
                  const time = habit.reminder?.time ?? notifPrefs.defaultReminderTime;
                  return (
                    <div
                      key={habit.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {habit.name}
                          </p>
                          <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {enabled ? `${time} · ${describeReminderDays(habit)}` : 'Reminder off'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <input
                          type="time"
                          aria-label={`Reminder time for ${habit.name}`}
                          value={time}
                          disabled={!enabled}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            updateHabitReminder(habit.id, {
                              ...habit.reminder,
                              enabled,
                              time: e.target.value,
                            });
                          }}
                          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
                        />
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle reminder for ${habit.name}`}
                          onClick={() =>
                            updateHabitReminder(habit.id, {
                              ...habit.reminder,
                              enabled: !enabled,
                              time,
                            })
                          }
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                            enabled
                              ? 'border-[var(--green-bright)] bg-[var(--green-primary)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Data Integrity Inspector (non-destructive audit) */}
      <section className="bityn-surface-card rounded-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {anomalies.length === 0 ? (
              <ShieldCheck className="h-4 w-4 text-[var(--green-bright)]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Data integrity audit
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Inspects stored completions without deleting anything automatically.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {state.completions.length} stored
          </span>
        </div>

        <div className="p-5">
          {anomalies.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              All stored completion records match valid active habits and fall between each habit&apos;s creation date and today (<span className="font-mono">{todayKey}</span>).
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Found <strong className="font-mono text-[var(--warning)]">{anomalies.length}</strong>{' '}
                {anomalies.length === 1 ? 'record' : 'records'} dated before habit creation or in the future. Review and remove any unintended entries manually:
              </p>
              <div className="divide-y divide-[var(--border-muted)] rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)]">
                {anomalies.map((item) => (
                  <div
                    key={item.record.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)]">
                        {item.habitName}{' '}
                        <span className="font-mono text-[11px] text-[var(--warning)]">
                          · {formatReadableDate(item.record.date)} ({item.record.date})
                        </span>
                      </p>
                      <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.reason === 'before_habit_created'
                          ? `Predates habit creation (${item.habitCreatedDate})`
                          : item.reason === 'future_date'
                            ? `Future date (today is ${todayKey})`
                            : 'Orphaned habit ID'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCompletionById(item.record.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Data Management: JSON Backup, Import (Merge/Replace), & CSV Exports */}
      <section id="settings-data" className="bityn-surface-card scroll-mt-16 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Data Management
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Export full JSON backups, merge or restore archives, and export spreadsheets.
              </p>
            </div>
          </div>

          <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
            Backup format v{BACKUP_SCHEMA_VERSION}
          </span>
        </div>

        <div className="space-y-5 p-5">
          {/* Backup status bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-4 py-3 text-xs">
            <div>
              <span className="text-[var(--text-secondary)]">Last JSON backup: </span>
              <span className="font-mono font-medium text-[var(--text-primary)]">
                {state.lastBackupAt
                  ? `${new Date(state.lastBackupAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })} (${formatTimeAgo(state.lastBackupAt)})`
                  : 'No backup exported yet'}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
              <Lock className="h-3 w-3 text-[var(--green-bright)]" />
              100% local · never sent to a server
            </span>
          </div>

          {/* Full JSON Backup & Import */}
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Full JSON backup
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Includes habits, reminders, completions, achievements, profile, notification preferences, and metadata.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="bityn-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Export backup (JSON)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Upload className="h-3.5 w-3.5" />
                Import backup (JSON)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
                aria-label="Import BITYN JSON backup"
              />
            </div>

            {importError && (
              <p
                role="alert"
                className="mt-3 rounded-md border border-[var(--danger)]/50 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
              >
                {importError}
              </p>
            )}
          </div>

          {/* CSV Exports */}
          <div className="border-t border-[var(--border-muted)] pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              CSV exports (Excel &amp; Google Sheets)
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              UTF-8 with BOM and safe cell escaping for clean spreadsheet analysis.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportCsv('habits')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Export habits CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportCsv('completions')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Export completions CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportCsv('statistics')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Export statistics CSV
              </button>
            </div>
          </div>

          {/* End of Data Management card */}
        </div>
      </section>

      {/* Dedicated Danger Zone Card (visually separated from routine data operations) */}
      <section
        id="settings-danger"
        className="scroll-mt-16 rounded-lg border border-[var(--danger)]/45 bg-[var(--bg-surface)]"
      >
        <div className="flex items-center gap-2 border-b border-[var(--danger)]/25 bg-[var(--danger-bg)]/45 px-5 py-3">
          <AlertTriangle className="h-4 w-4 text-[var(--danger)]" />
          <h2 className="text-sm font-semibold text-[var(--danger)]">Danger Zone</h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Reset local workspace
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Permanently erase all habits, completions, reminders, and unlocked achievements on this device. Export a JSON backup first.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--danger)]/60 bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[#DA3633] hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset workspace
          </button>
        </div>
      </section>

      <ImportBackupModal
        open={Boolean(pendingImport)}
        fileName={pendingImport?.fileName ?? ''}
        summary={pendingImport?.summary ?? null}
        currentHabitCount={state.habits.length}
        currentCompletionCount={state.completions.length}
        onConfirm={handleConfirmImport}
        onCancel={() => setPendingImport(null)}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset all BITYN data?"
        description="This clears all habits, completion logs, achievements, and profile changes stored on this device. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Yes, reset everything"
        onConfirm={async () => {
          await resetAllData();
          setResetOpen(false);
        }}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
