import { describe, expect, it, vi } from 'vitest';
import { parseRoute } from '../utils/routing';
import {
  resolveAndroidBackAction,
  registerBackOverlayHandler,
  hasActiveOverlayBackHandler,
  invokeTopOverlayBackHandler,
} from '../platform/mobileShell';
import {
  createNativeNotificationTransport,
  createWebNotificationTransport,
  getNotificationTransport,
} from '../platform/notifications';
import { getRuntimePlatform, isNativePlatform } from '../platform/runtime';
import { createDefaultState } from '../domain/constants';
import {
  inspectAndValidateBackup,
  serializeBackupJson,
} from '../utils/backup';
import type { NavSection } from '../domain/types';

describe('Capacitor Android platform integration', () => {
  it('defaults root route to landing on web and directly to dashboard on native mobile', () => {
    expect(parseRoute('/', '')).toEqual({ view: 'landing', section: 'dashboard' });
    expect(parseRoute('/', '', { defaultToApp: false })).toEqual({
      view: 'landing',
      section: 'dashboard',
    });
    expect(parseRoute('/', '', { defaultToApp: true })).toEqual({
      view: 'app',
      section: 'dashboard',
    });
    expect(parseRoute('/app/calendar', '', { defaultToApp: true })).toEqual({
      view: 'app',
      section: 'calendar',
    });
  });

  it('reports web runtime safely in browser/Node without crashing', () => {
    expect(isNativePlatform()).toBe(false);
    expect(getRuntimePlatform()).toBe('web');
  });

  it('resolves Android hardware back button priority: overlay -> detail -> quickAdd -> history -> dashboard -> double-back exit', () => {
    const closeOverlay = vi.fn(() => true);
    const closeHabitDetail = vi.fn();
    const closeQuickAdd = vi.fn();
    const navigateToSection = vi.fn();

    // 1. Active modal/drawer overlay wins over everything
    expect(
      resolveAndroidBackAction({
        hasOverlay: true,
        closeTopOverlay: closeOverlay,
        selectedHabitId: 'hab_1',
        closeHabitDetail,
        isQuickAddOpen: true,
        closeQuickAdd,
        activeSection: 'settings',
        sectionHistory: ['dashboard'],
        navigateToSection,
        nowMs: 1000,
        lastRootBackPressMs: 0,
      }),
    ).toEqual({ type: 'closed-overlay' });
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    expect(closeHabitDetail).not.toHaveBeenCalled();

    // 2. Habit Detail closes next
    expect(
      resolveAndroidBackAction({
        hasOverlay: false,
        closeTopOverlay: () => false,
        selectedHabitId: 'hab_1',
        closeHabitDetail,
        isQuickAddOpen: true,
        closeQuickAdd,
        activeSection: 'habits',
        sectionHistory: ['dashboard'],
        navigateToSection,
        nowMs: 1000,
        lastRootBackPressMs: 0,
      }),
    ).toEqual({ type: 'closed-habit-detail' });
    expect(closeHabitDetail).toHaveBeenCalledTimes(1);

    // 3. Quick Add modal closes next
    expect(
      resolveAndroidBackAction({
        hasOverlay: false,
        closeTopOverlay: () => false,
        selectedHabitId: null,
        closeHabitDetail,
        isQuickAddOpen: true,
        closeQuickAdd,
        activeSection: 'habits',
        sectionHistory: ['dashboard'],
        navigateToSection,
        nowMs: 1000,
        lastRootBackPressMs: 0,
      }),
    ).toEqual({ type: 'closed-quick-add' });
    expect(closeQuickAdd).toHaveBeenCalledTimes(1);

    // 4. Navigates back through section history
    const history: NavSection[] = ['dashboard', 'profile'];
    expect(
      resolveAndroidBackAction({
        hasOverlay: false,
        closeTopOverlay: () => false,
        selectedHabitId: null,
        closeHabitDetail,
        isQuickAddOpen: false,
        closeQuickAdd,
        activeSection: 'settings',
        sectionHistory: history,
        navigateToSection,
        nowMs: 1000,
        lastRootBackPressMs: 0,
      }),
    ).toEqual({ type: 'navigated-section', section: 'profile' });
    expect(navigateToSection).toHaveBeenCalledWith('profile');

    // 5. Falls back to dashboard when on sub-section with empty history
    expect(
      resolveAndroidBackAction({
        hasOverlay: false,
        closeTopOverlay: () => false,
        selectedHabitId: null,
        closeHabitDetail,
        isQuickAddOpen: false,
        closeQuickAdd,
        activeSection: 'statistics',
        sectionHistory: [],
        navigateToSection,
        nowMs: 1000,
        lastRootBackPressMs: 0,
      }),
    ).toEqual({ type: 'navigated-section', section: 'dashboard' });

    // 6. On root dashboard: first back prompts, second back within 2s exits
    const firstPress = resolveAndroidBackAction({
      hasOverlay: false,
      closeTopOverlay: () => false,
      selectedHabitId: null,
      closeHabitDetail,
      isQuickAddOpen: false,
      closeQuickAdd,
      activeSection: 'dashboard',
      sectionHistory: [],
      navigateToSection,
      nowMs: 5000,
      lastRootBackPressMs: 0,
    });
    expect(firstPress).toEqual({ type: 'prompt-exit', timestampMs: 5000 });

    const secondPressFast = resolveAndroidBackAction({
      hasOverlay: false,
      closeTopOverlay: () => false,
      selectedHabitId: null,
      closeHabitDetail,
      isQuickAddOpen: false,
      closeQuickAdd,
      activeSection: 'dashboard',
      sectionHistory: [],
      navigateToSection,
      nowMs: 6200,
      lastRootBackPressMs: 5000,
    });
    expect(secondPressFast).toEqual({ type: 'exit-app' });

    // Expired window prompts again instead of exiting unexpectedly
    const secondPressSlow = resolveAndroidBackAction({
      hasOverlay: false,
      closeTopOverlay: () => false,
      selectedHabitId: null,
      closeHabitDetail,
      isQuickAddOpen: false,
      closeQuickAdd,
      activeSection: 'dashboard',
      sectionHistory: [],
      navigateToSection,
      nowMs: 9000,
      lastRootBackPressMs: 5000,
    });
    expect(secondPressSlow).toEqual({ type: 'prompt-exit', timestampMs: 9000 });
  });

  it('manages LIFO overlay back handlers cleanly without leaking listeners', () => {
    const order: string[] = [];
    const unsub1 = registerBackOverlayHandler(() => {
      order.push('first');
      return true;
    });
    const unsub2 = registerBackOverlayHandler(() => {
      order.push('second');
      return true;
    });

    expect(hasActiveOverlayBackHandler()).toBe(true);
    expect(invokeTopOverlayBackHandler()).toBe(true);
    expect(order).toEqual(['second']);

    unsub2();
    expect(invokeTopOverlayBackHandler()).toBe(true);
    expect(order).toEqual(['second', 'first']);

    unsub1();
    expect(hasActiveOverlayBackHandler()).toBe(false);
    expect(invokeTopOverlayBackHandler()).toBe(false);
  });

  it('separates web and native Android notification transports cleanly without breaking web', async () => {
    const webTransport = createWebNotificationTransport();
    expect(webTransport.capabilities.channel).toBe('web');
    expect(webTransport.capabilities.isNative).toBe(false);

    const mockApi = {
      checkPermissions: vi.fn(async () => ({ display: 'prompt' })),
      requestPermissions: vi.fn(async () => ({ display: 'granted' })),
      getPending: vi.fn(async () => ({ notifications: [] })),
      schedule: vi.fn(async () => ({ notifications: [] })),
      cancel: vi.fn(async () => {}),
    };
    const androidTransport = createNativeNotificationTransport('android', mockApi);
    expect(androidTransport.capabilities.channel).toBe('android-local');
    expect(androidTransport.capabilities.isNative).toBe(true);
    expect(androidTransport.capabilities.osAlertsSupported).toBe(true);
    expect(androidTransport.capabilities.nativeLocalNotificationsBridgeReady).toBe(true);
    await expect(androidTransport.checkPermissionStatus()).resolves.toBe('default');
    await expect(androidTransport.requestPermission()).resolves.toBe('granted');
    expect(androidTransport.capabilities.limitationNote).toContain('Android');

    // Factory defaults to web in Node/browser and native when explicitly requested
    expect(getNotificationTransport(false).capabilities.channel).toBe('web');
    expect(getNotificationTransport(true).capabilities.channel).toBe('android-local');
  });

  it('preserves portable JSON backup/restore format for migrating data between web and Android WebView', () => {
    const state = createDefaultState('2026-12-10T08:00:00.000Z');
    state.profile.username = 'mobile_builder';
    const json = serializeBackupJson(state, new Date('2026-12-19T12:00:00.000Z'));
    const inspected = inspectAndValidateBackup(json);
    expect(inspected.ok).toBe(true);
    if (inspected.ok) {
      expect(inspected.state.profile.username).toBe('mobile_builder');
    }
  });
});
