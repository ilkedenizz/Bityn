import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Palette,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { GraphPaletteId, ThemeMode } from '../domain/types';
import { GRAPH_PALETTES } from '../domain/constants';
import { useApp } from '../context/AppContext';
import { auditCompletionIntegrity, validateUsername } from '../utils/validation';
import { formatReadableDate } from '../utils/dates';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const THEMES: Array<{ id: ThemeMode; label: string; description: string; previewBg: string }> = [
  {
    id: 'dark',
    label: 'GitHub Dark',
    description: 'High-contrast #0D1117 default',
    previewBg: '#0D1117',
  },
  {
    id: 'dimmed',
    label: 'Dark Dimmed',
    description: 'Softer #1C2128 slate surfaces',
    previewBg: '#1C2128',
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Clean daytime #F6F8FA workspace',
    previewBg: '#F6F8FA',
  },
];

export function SettingsPage() {
  const {
    state,
    todayKey,
    updateProfile,
    updatePreferences,
    exportDataJson,
    importDataJson,
    removeCompletionById,
    resetAllData,
    pushToast,
  } = useApp();

  const anomalies = useMemo(
    () => auditCompletionIntegrity(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey],
  );

  const [username, setUsername] = useState(state.profile.username);
  const [displayName, setDisplayName] = useState(state.profile.displayName);
  const [bio, setBio] = useState(state.profile.bio);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setUsername(state.profile.username);
    setDisplayName(state.profile.displayName);
    setBio(state.profile.bio);
  }, [state.profile.username, state.profile.displayName, state.profile.bio]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bityn-backup-${todayKey}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      title: 'Backup exported',
      description: `Saved bityn-backup-${todayKey}.json`,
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
      const res = importDataJson(content);
      if (!res.ok) {
        setImportError(res.error ?? 'Failed to import backup.');
      }
    };
    reader.onerror = () => {
      setImportError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="border-b border-[var(--border-muted)] pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Customize your BITYN profile, visual theme, contribution graph palette, and local backups.
        </p>
      </div>

      {/* Profile Settings */}
      <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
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
              className="rounded-md bg-[var(--green-primary)] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--green-active)]"
            >
              Save profile
            </button>
          </div>
        </form>
      </section>

      {/* Theme & Contribution Graph Colors */}
      <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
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
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {THEMES.map((t) => {
                const selected = state.preferences.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updatePreferences({ theme: t.id })}
                    aria-pressed={selected}
                    className={`flex items-start gap-3 rounded-md border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/10'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <span
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border border-[var(--border-default)]"
                      style={{ backgroundColor: t.previewBg }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                        {t.label}
                        {selected && <Check className="h-3.5 w-3.5 text-[var(--green-bright)]" />}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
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
      <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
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

      {/* Data Integrity Inspector (non-destructive audit) */}
      <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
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

      {/* Data Portability & Danger Zone */}
      <section className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-muted)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Data backup &amp; storage
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            All data is stored locally in your browser using IndexedDB. Export JSON backups anytime.
          </p>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON backup
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON backup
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
            <p className="rounded-md border border-[var(--danger)]/50 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {importError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-bg)]/50 px-4 py-3.5">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Reset local workspace
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Permanently erase all habits, completions, and unlocked achievements.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--danger)]/60 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[#DA3633] hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset data
            </button>
          </div>
        </div>
      </section>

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
