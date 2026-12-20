import { App as CapacitorApp } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import type { NavSection, ThemeMode } from '../domain/types';
import { isNativePlatform } from './runtime';

const THEME_BAR_COLORS: Record<ThemeMode, string> = {
  dark: '#11131C',
  light: '#F6F4EF',
};

/**
 * Synchronizes native Android status bar & navigation bar styles with BITYN's theme.
 * Safe no-op on web browsers and test environments.
 */
export async function syncNativeSystemBars(theme: ThemeMode): Promise<void> {
  if (!isNativePlatform()) return;

  const isLight = theme === 'light';
  const color = THEME_BAR_COLORS[theme];

  try {
    await SystemBars.setStyle({
      style: isLight ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
    });
  } catch {
    // Fallback to StatusBar plugin below
  }

  try {
    await StatusBar.setStyle({
      style: isLight ? StatusBarStyle.Light : StatusBarStyle.Dark,
    });
    await StatusBar.setBackgroundColor({ color });
  } catch {
    // Ignore on platforms/versions where background color is managed edge-to-edge
  }
}

/**
 * Hides the native launch splash screen smoothly once BITYN has hydrated.
 * Safe no-op on web browsers.
 */
export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 200 });
  } catch {
    // Ignore if splash screen was already hidden
  }
}

export type BackOverlayHandler = () => boolean;

/**
 * Lightweight LIFO stack so modals, drawers, and popovers can intercept
 * the Android hardware back button cleanly before falling back to route navigation.
 */
const overlayBackStack: BackOverlayHandler[] = [];

export function registerBackOverlayHandler(handler: BackOverlayHandler): () => void {
  overlayBackStack.push(handler);
  return () => {
    const idx = overlayBackStack.lastIndexOf(handler);
    if (idx !== -1) {
      overlayBackStack.splice(idx, 1);
    }
  };
}

export interface AndroidBackActionInput {
  hasOverlay: boolean;
  closeTopOverlay: () => boolean;
  selectedHabitId: string | null;
  closeHabitDetail: () => void;
  isQuickAddOpen: boolean;
  closeQuickAdd: () => void;
  activeSection: NavSection;
  sectionHistory: NavSection[];
  navigateToSection: (section: NavSection) => void;
  nowMs: number;
  lastRootBackPressMs: number;
  exitWindowMs?: number;
}

export type AndroidBackDecision =
  | { type: 'closed-overlay' }
  | { type: 'closed-habit-detail' }
  | { type: 'closed-quick-add' }
  | { type: 'navigated-section'; section: NavSection }
  | { type: 'prompt-exit'; timestampMs: number }
  | { type: 'exit-app' };

/**
 * Pure, testable decision function for Android hardware back button behavior.
 */
export function resolveAndroidBackAction(
  input: AndroidBackActionInput,
): AndroidBackDecision {
  if (input.hasOverlay && input.closeTopOverlay()) {
    return { type: 'closed-overlay' };
  }

  if (input.selectedHabitId) {
    input.closeHabitDetail();
    return { type: 'closed-habit-detail' };
  }

  if (input.isQuickAddOpen) {
    input.closeQuickAdd();
    return { type: 'closed-quick-add' };
  }

  if (input.sectionHistory.length > 0) {
    const previous = input.sectionHistory[input.sectionHistory.length - 1];
    if (previous !== input.activeSection) {
      input.navigateToSection(previous);
      return { type: 'navigated-section', section: previous };
    }
  }

  if (input.activeSection !== 'dashboard') {
    input.navigateToSection('dashboard');
    return { type: 'navigated-section', section: 'dashboard' };
  }

  const exitWindow = input.exitWindowMs ?? 2000;
  if (input.nowMs - input.lastRootBackPressMs <= exitWindow) {
    return { type: 'exit-app' };
  }

  return { type: 'prompt-exit', timestampMs: input.nowMs };
}

export function invokeTopOverlayBackHandler(): boolean {
  for (let i = overlayBackStack.length - 1; i >= 0; i -= 1) {
    if (overlayBackStack[i]()) return true;
  }
  return false;
}

export function hasActiveOverlayBackHandler(): boolean {
  return overlayBackStack.length > 0;
}

/**
 * Subscribes to the native Android hardware back button via @capacitor/app.
 * Returns a cleanup unsubscribe function. No-op on web.
 */
export function subscribeNativeBackButton(onBack: () => void): () => void {
  if (!isNativePlatform()) return () => {};

  let removed = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void CapacitorApp.addListener('backButton', () => {
    onBack();
  })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeHandle = () => handle.remove();
      }
    })
    .catch(() => {
      // Ignore if plugin unavailable
    });

  return () => {
    removed = true;
    if (removeHandle) {
      void removeHandle();
    }
  };
}

/**
 * Subscribes to app foreground resume events on both native Android (@capacitor/app)
 * and browser visibility changes so date rollovers, storage state, permissions,
 * and scheduled reminders stay synchronized after backgrounding.
 */
export function subscribeAppResume(onResume: () => void): () => void {
  const cleanups: Array<() => void> = [];

  if (isNativePlatform()) {
    let removed = false;
    let removeHandle: (() => Promise<void>) | null = null;

    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        onResume();
      }
    })
      .then((handle) => {
        if (removed) {
          void handle.remove();
        } else {
          removeHandle = () => handle.remove();
        }
      })
      .catch(() => {
        // Ignore if plugin unavailable
      });

    cleanups.push(() => {
      removed = true;
      if (removeHandle) {
        void removeHandle();
      }
    });
  } else if (typeof document !== 'undefined') {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        onResume();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    cleanups.push(() =>
      document.removeEventListener('visibilitychange', handleVisibility),
    );
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/**
 * Keeps focused form inputs visible above the mobile soft keyboard on Android
 * by updating `--keyboard-height` and scrolling the focused field into view.
 * Safe no-op on desktop web browsers.
 */
export function subscribeMobileKeyboardInsets(): () => void {
  if (typeof document === 'undefined' || !isNativePlatform()) return () => {};

  const root = document.documentElement;
  const cleanups: Array<() => void> = [];

  const scrollFocusedIntoView = () => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return;
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      requestAnimationFrame(() => {
        active.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }
  };

  let removed = false;
  const handles: Array<() => Promise<void>> = [];

  const bind = (
    promise: Promise<{ remove: () => Promise<void> }>,
  ) => {
    void promise
      .then((h) => {
        if (removed) {
          void h.remove();
        } else {
          handles.push(() => h.remove());
        }
      })
      .catch(() => {});
  };

  try {
    bind(
      Keyboard.addListener('keyboardWillShow', (info) => {
        root.style.setProperty('--keyboard-height', `${info.keyboardHeight}px`);
        root.setAttribute('data-keyboard-open', 'true');
        scrollFocusedIntoView();
      }),
    );
    bind(
      Keyboard.addListener('keyboardDidShow', (info) => {
        root.style.setProperty('--keyboard-height', `${info.keyboardHeight}px`);
        root.setAttribute('data-keyboard-open', 'true');
        scrollFocusedIntoView();
      }),
    );
    bind(
      Keyboard.addListener('keyboardWillHide', () => {
        root.style.setProperty('--keyboard-height', '0px');
        root.removeAttribute('data-keyboard-open');
      }),
    );
    bind(
      Keyboard.addListener('keyboardDidHide', () => {
        root.style.setProperty('--keyboard-height', '0px');
        root.removeAttribute('data-keyboard-open');
      }),
    );
  } catch {
    // Safe fallback if Keyboard plugin is unavailable
  }

  const onFocusIn = (e: FocusEvent) => {
    if (root.getAttribute('data-keyboard-open') !== 'true') return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      setTimeout(() => {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 120);
    }
  };
  document.addEventListener('focusin', onFocusIn);
  cleanups.push(() => document.removeEventListener('focusin', onFocusIn));

  return () => {
    removed = true;
    root.style.setProperty('--keyboard-height', '0px');
    root.removeAttribute('data-keyboard-open');
    for (const fn of cleanups) fn();
    for (const rm of handles) void rm();
  };
}

export async function exitNativeApp(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await CapacitorApp.exitApp();
  } catch {
    // Ignore on non-Android platforms
  }
}
