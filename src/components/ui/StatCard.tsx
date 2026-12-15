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
      className={`bityn-profile-card min-w-0 rounded-lg px-4 py-3.5 sm:px-4.5 sm:py-4 ${
        interactive ? 'hover:border-[var(--green-bright)]/70' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold leading-snug tracking-wide text-[var(--text-secondary)] uppercase sm:text-[11px]">
          {label}
        </span>
        {icon && (
          <span className="mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span
          className={`font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[26px] ${
            accent ? 'text-[var(--green-bright)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {value}
        </span>
      </div>
      {sublabel && (
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--text-secondary)] sm:text-xs">
          {sublabel}
        </p>
      )}
    </div>
  );
}
