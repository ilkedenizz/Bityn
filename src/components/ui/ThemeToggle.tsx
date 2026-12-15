import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../../domain/types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Global Dark / Light segmented theme switcher.
 */
export function ThemeToggle({
  theme,
  onChange,
  size = 'sm',
  className = '',
}: ThemeToggleProps) {
  const btnPadding = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs';

  return (
    <div
      role="group"
      aria-label="Global interface theme"
      className={`inline-flex items-center rounded-md border border-[var(--border-card)] bg-[var(--bg-surface)] p-0.5 shadow-xs ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange('dark')}
        aria-pressed={theme === 'dark'}
        className={`inline-flex items-center gap-1.5 rounded font-medium transition-colors ${btnPadding} ${
          theme === 'dark'
            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Moon
          className={`h-3.5 w-3.5 ${
            theme === 'dark' ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
          }`}
        />
        <span>Dark</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('light')}
        aria-pressed={theme === 'light'}
        className={`inline-flex items-center gap-1.5 rounded font-medium transition-colors ${btnPadding} ${
          theme === 'light'
            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Sun
          className={`h-3.5 w-3.5 ${
            theme === 'light' ? 'text-[var(--green-bright)]' : 'text-[var(--text-muted)]'
          }`}
        />
        <span>Light</span>
      </button>
    </div>
  );
}
