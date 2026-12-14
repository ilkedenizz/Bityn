import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: boolean;
  onClick?: () => void;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = false,
  onClick,
}: StatCardProps) {
  const interactive = Boolean(onClick);

  return (
    <div
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`bityn-surface-card min-w-0 rounded-md px-3.5 py-3 transition-colors sm:px-4 sm:py-3.5 ${
        interactive
          ? 'hover:border-[var(--green-bright)]/60'
          : 'hover:border-[var(--text-muted)]/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium leading-snug tracking-wide text-[var(--text-secondary)] sm:text-xs">
          {label}
        </span>
        {icon && (
          <span className="mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-baseline gap-2 sm:mt-2">
        <span
          className={`font-mono text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${
            accent ? 'text-[var(--green-bright)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {value}
        </span>
      </div>
      {sublabel && (
        <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)] sm:text-xs">
          {sublabel}
        </p>
      )}
    </div>
  );
}
