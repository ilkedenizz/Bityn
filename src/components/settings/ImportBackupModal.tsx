import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileJson,
  GitMerge,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BackupInspectionSummary } from '../../utils/backup';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

interface ImportBackupModalProps {
  open: boolean;
  fileName: string;
  summary: BackupInspectionSummary | null;
  currentHabitCount: number;
  currentCompletionCount: number;
  onConfirm: (mode: 'merge' | 'replace') => void;
  onCancel: () => void;
}

export function ImportBackupModal({
  open,
  fileName,
  summary,
  currentHabitCount,
  currentCompletionCount,
  onConfirm,
  onCancel,
}: ImportBackupModalProps) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [replaceAcknowledged, setReplaceAcknowledged] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('merge');
    setReplaceAcknowledged(false);
  }, [open]);

  const modalRef = useModalAccessibility(open, onCancel);

  if (!open || !summary) return null;

  const hasWarnings =
    summary.invalidCompletions.length > 0 ||
    summary.duplicateCompletionsRemoved > 0 ||
    summary.integrityAnomalies.length > 0;

  const canConfirm = mode === 'merge' || replaceAcknowledged;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-backup-title"
      onClick={onCancel}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bityn-modal-panel animate-fade-slide flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-muted)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileJson className="h-4 w-4 shrink-0 text-[var(--green-bright)]" />
            <div className="min-w-0">
              <h2
                id="import-backup-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Review backup before importing
              </h2>
              <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                {fileName} · Schema v{summary.schemaVersion}
                {summary.exportedAt
                  ? ` · Exported ${new Date(summary.exportedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel import"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-5 py-4">
          {/* Backup Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Habits</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {summary.habitCount}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Completions</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--green-bright)]">
                {summary.completionCount}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Achievements</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {summary.achievementCount}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Reminders</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {summary.activeRemindersCount}
              </div>
            </div>
          </div>

          {/* Validation & Data Integrity Audit Report */}
          <div
            className={`rounded-md border p-3.5 text-xs ${
              hasWarnings
                ? 'border-[var(--warning)]/50 bg-[var(--warning)]/10'
                : 'border-[var(--green-active)]/40 bg-[var(--green-primary)]/10'
            }`}
          >
            <div className="flex items-start gap-2">
              {hasWarnings ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              ) : (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--green-bright)]" />
              )}
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">
                  {hasWarnings
                    ? 'Validation & Data Integrity Audit notices'
                    : 'Backup passed schema and integrity validation'}
                </p>
                {!hasWarnings ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    All dates, habit references, and completion records are clean with zero duplicates.
                    {summary.includesProfilePhoto ? ' Includes your saved profile photo.' : ''}
                  </p>
                ) : (
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-secondary)]">
                    {summary.duplicateCompletionsRemoved > 0 && (
                      <li>
                        <strong className="font-mono text-[var(--text-primary)]">
                          {summary.duplicateCompletionsRemoved}
                        </strong>{' '}
                        duplicate completion{' '}
                        {summary.duplicateCompletionsRemoved === 1 ? 'entry' : 'entries'} detected and deduplicated.
                      </li>
                    )}
                    {summary.invalidCompletions.length > 0 && (
                      <li>
                        <strong className="font-mono text-[var(--text-primary)]">
                          {summary.invalidCompletions.length}
                        </strong>{' '}
                        invalid completion{' '}
                        {summary.invalidCompletions.length === 1 ? 'record' : 'records'} (bad date format or unknown habitId) will be skipped.
                      </li>
                    )}
                    {summary.integrityAnomalies.length > 0 && (
                      <li>
                        Data Integrity Audit flagged{' '}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {summary.integrityAnomalies.length}
                        </strong>{' '}
                        pre-creation or future-dated{' '}
                        {summary.integrityAnomalies.length === 1 ? 'record' : 'records'} (reviewable in Settings after import).
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Import Strategy Selector: Merge vs Replace */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Import mode
            </span>

            <button
              type="button"
              onClick={() => setMode('merge')}
              aria-pressed={mode === 'merge'}
              className={`flex w-full items-start gap-3 rounded-md border p-3.5 text-left transition-colors ${
                mode === 'merge'
                  ? 'border-[var(--green-bright)] bg-[var(--green-primary)]/12'
                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
              }`}
            >
              <GitMerge
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  mode === 'merge' ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Merge with current workspace
                  </span>
                  <span className="rounded bg-[var(--green-primary)]/20 px-1.5 py-0.5 font-mono text-[10px] text-[var(--green-bright)]">
                    Recommended
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Keeps your current {currentHabitCount} habits and {currentCompletionCount} completions, adds missing records from the backup, and prevents duplicate completions.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('replace')}
              aria-pressed={mode === 'replace'}
              className={`flex w-full items-start gap-3 rounded-md border p-3.5 text-left transition-colors ${
                mode === 'replace'
                  ? 'border-[var(--warning)] bg-[var(--warning)]/10'
                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-muted)]'
              }`}
            >
              <RefreshCw
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  mode === 'replace' ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Replace all current data
                </span>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  Replaces your workspace with the backup file. A safety JSON backup of your current data will be automatically downloaded first.
                </p>
              </div>
            </button>
          </div>

          {mode === 'replace' && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[var(--warning)]/40 bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={replaceAcknowledged}
                onChange={(e) => setReplaceAcknowledged(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-[var(--green-primary)]"
              />
              <span>
                I confirm replacing my current{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {currentHabitCount} habits
                </strong>{' '}
                and{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {currentCompletionCount} completions
                </strong>{' '}
                after downloading an automatic safety backup.
              </span>
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] bg-[var(--bg-canvas)]/60 px-5 py-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Database className="h-3.5 w-3.5" />
            Processed 100% locally in your browser
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => onConfirm(mode)}
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                mode === 'replace'
                  ? 'bg-[#B08800] hover:bg-[#D29922]'
                  : 'bg-[var(--green-primary)] hover:bg-[var(--green-active)]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {mode === 'replace' ? 'Backup Current & Replace' : 'Confirm Merge'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
