import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  accent?: boolean;
}

export function StatCard({ label, value, sublabel, icon, accent = false }: StatCardProps) {
  return (
    <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3.5 transition-colors hover:border-[var(--text-muted)]/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-[var(--text-secondary)]">
          {label}
        </span>
        {icon && (
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span
          className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
            accent ? 'text-[var(--green-bright)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {value}
        </span>
      </div>
      {sublabel && (
        <p className="mt-1 text-xs text-[var(--text-secondary)] truncate">{sublabel}</p>
      )}
    </div>
  );
}
