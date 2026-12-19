import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { BitynState } from '../../domain/types';
import type { BackupInspectionSummary } from '../../utils/backup';
import { ImportBackupModal } from '../settings/ImportBackupModal';
import { BrandMark } from '../layout/BrandMark';

/**
 * Non-destructive recovery gate shown when stored IndexedDB/localStorage data
 * fails parsing or schema validation. Automatic persistence stays locked until
 * the user explicitly exports raw data, restores a valid JSON backup, or confirms reset.
 */
export function StorageRecoveryView() {
  const {
    storageRecovery,
    todayKey,
    inspectBackupJson,
    recoverFromBackupState,
    confirmFreshWorkspaceAfterCorruption,
    retryStorageLoad,
    pushToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [resetConfirmed, setResetConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    state: BitynState;
    summary: BackupInspectionSummary;
  } | null>(null);

  if (!storageRecovery) return null;

  const handleDownloadRawData = () => {
    const blob = new Blob([storageRecovery.rawData], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bityn-raw-recovery-${todayKey}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      title: 'Raw data exported',
      description: `Saved bityn-raw-recovery-${todayKey}.json locally.`,
      variant: 'success',
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = inspectBackupJson(content);
      if (!res.ok) {
        setImportError(res.error);
      } else {
        setPendingImport({
          fileName: file.name,
          state: res.state,
          summary: res.summary,
        });
      }
    };
    reader.onerror = () => setImportError('Could not read the selected backup file.');
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      await recoverFromBackupState(pendingImport.state);
      setPendingImport(null);
    } finally {
      setBusy(false);
    }
  };

  const handleStartFresh = async () => {
    if (!resetConfirmed || busy) return;
    setBusy(true);
    try {
      await confirmFreshWorkspaceAfterCorruption();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
      <div className="bityn-modal-panel w-full max-w-xl rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <BrandMark size={30} />
          <div>
            <span className="font-display text-sm font-bold tracking-tight">BITYN</span>
            <p className="font-mono text-[10px] text-[var(--text-muted)]">
              LOCAL DATA PROTECTION MODE
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning)]/10 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" />
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-base font-bold text-[var(--text-primary)]">
              Stored workspace data could not be loaded safely
            </h1>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              BITYN detected unreadable or incompatible data in{' '}
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {storageRecovery.source === 'indexeddb' ? 'IndexedDB' : 'localStorage'}
              </span>
              . Automatic saving is paused so your existing stored data is{' '}
              <strong className="text-[var(--text-primary)]">not overwritten</strong>.
            </p>
            <p className="mt-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--danger)]">
              {storageRecovery.error}
            </p>
          </div>
        </div>

        {/* Recovery Actions */}
        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={handleDownloadRawData}
            className="bityn-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <Download className="h-4 w-4" />
            Download raw stored data (JSON)
          </button>

          {storageRecovery.fallbackState && (
            <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                Older localStorage fallback snapshot available
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Contains{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {storageRecovery.fallbackState.habits.length}
                </strong>{' '}
                habits and{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {storageRecovery.fallbackState.completions.length}
                </strong>{' '}
                completions
                {storageRecovery.fallbackSavedAt
                  ? ` (saved ${new Date(storageRecovery.fallbackSavedAt).toLocaleString('en-US')})`
                  : ''}
                . Download raw IndexedDB data above first if you want to inspect newer entries.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!storageRecovery.fallbackState) return;
                  setBusy(true);
                  try {
                    await recoverFromBackupState(storageRecovery.fallbackState);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="bityn-btn-secondary mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Restore older localStorage snapshot
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="bityn-btn-secondary flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore from JSON backup
            </button>

            <button
              type="button"
              onClick={() => void retryStorageLoad()}
              disabled={busy}
              className="bityn-btn-secondary flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry reading storage
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Select JSON backup to restore"
          />

          {importError && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--danger)]/45 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
            >
              {importError}
            </p>
          )}
        </div>

        {/* Explicit opt-in fresh workspace */}
        <div className="mt-6 border-t border-[var(--border-muted)] pt-5">
          <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
            <p className="leading-relaxed">
              Only start a fresh workspace after exporting your raw stored data above.
            </p>
          </div>

          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={resetConfirmed}
              onChange={(e) => setResetConfirmed(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-[var(--danger)]"
            />
            <span>
              I exported my raw data (or do not need it) and want to clear the corrupted
              storage to start fresh.
            </span>
          </label>

          <button
            type="button"
            disabled={!resetConfirmed || busy}
            onClick={() => void handleStartFresh()}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--danger)]/55 bg-[var(--danger-bg)] px-4 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear unreadable storage &amp; start fresh
          </button>
        </div>
      </div>

      <ImportBackupModal
        open={Boolean(pendingImport)}
        fileName={pendingImport?.fileName ?? ''}
        summary={pendingImport?.summary ?? null}
        currentHabitCount={0}
        currentCompletionCount={0}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setPendingImport(null)}
      />
    </div>
  );
}
