import { Award, CheckCircle2, Info, AlertTriangle, X, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-3 bottom-20 left-3 z-[70] flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-full sm:max-w-sm md:bottom-5"
    >
      {toasts.map((toast) => {
        const icon =
          toast.variant === 'achievement' ? (
            <Award className="h-4 w-4 shrink-0 text-[var(--green-bright)]" />
          ) : toast.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--green-bright)]" />
          ) : toast.variant === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
          ) : toast.variant === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
          );

        return (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto flex items-start gap-3 rounded-md border px-3.5 py-3 shadow-lg ${
              toast.variant === 'achievement'
                ? 'border-[var(--green-active)] bg-[var(--bg-surface)]'
                : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
            }`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {toast.description}
                </p>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                  className="mt-1.5 text-xs font-medium text-[var(--green-bright)] hover:underline"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
