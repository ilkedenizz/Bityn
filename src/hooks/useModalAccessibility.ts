import { useEffect, useRef } from 'react';
import { registerBackOverlayHandler } from '../platform/mobileShell';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Reference-counted scroll lock so nested modals (e.g. HabitDetailView -> HabitModal
 * or ConfirmDialog) never corrupt or permanently lock document scroll when closing
 * in any order or when `disabled` state changes.
 */
let activeScrollLocks = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';

export function acquireScrollLock(
  doc: Pick<Document, 'documentElement' | 'body'> | undefined = typeof document !==
  'undefined'
    ? document
    : undefined,
): void {
  if (!doc) return;
  if (activeScrollLocks === 0) {
    savedHtmlOverflow = doc.documentElement.style.overflow;
    savedBodyOverflow = doc.body.style.overflow;
    doc.documentElement.style.overflow = 'hidden';
    doc.body.style.overflow = 'hidden';
  }
  activeScrollLocks += 1;
}

export function releaseScrollLock(
  doc: Pick<Document, 'documentElement' | 'body'> | undefined = typeof document !==
  'undefined'
    ? document
    : undefined,
): void {
  if (!doc || activeScrollLocks === 0) return;
  activeScrollLocks -= 1;
  if (activeScrollLocks === 0) {
    doc.documentElement.style.overflow = savedHtmlOverflow;
    doc.body.style.overflow = savedBodyOverflow;
    savedHtmlOverflow = '';
    savedBodyOverflow = '';
  }
}

export function getActiveScrollLockCount(): number {
  return activeScrollLocks;
}

export function resetScrollLocksForTest(): void {
  activeScrollLocks = 0;
  savedHtmlOverflow = '';
  savedBodyOverflow = '';
}

/**
 * Provides full accessible modal behavior:
 * - Reference-counted viewport scroll lock while open (safe for nested modals)
 * - Saves and restores focus to the triggering element on close
 * - Traps Tab / Shift+Tab keyboard navigation inside the dialog
 * - Closes on Escape or Android hardware back (when not disabled)
 */
export function useModalAccessibility(
  open: boolean,
  onClose: () => void,
  options: { disabled?: boolean } = {},
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { disabled = false } = options;

  // Dedicated scroll lock effect decoupled from `onClose` and `disabled`
  useEffect(() => {
    if (!open) return;
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Focus the modal container if no child already received autoFocus
    const rafId = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      if (!container.contains(document.activeElement)) {
        const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        if (firstFocusable) {
          firstFocusable.focus();
        } else {
          container.focus();
        }
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disabled) {
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const unregisterBack = registerBackOverlayHandler(() => {
      if (disabled) return false;
      onClose();
      return true;
    });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      unregisterBack();
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, onClose, disabled]);

  return containerRef;
}
