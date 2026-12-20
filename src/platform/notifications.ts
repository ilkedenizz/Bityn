import { LocalNotifications } from '@capacitor/local-notifications';
import type { AppNotification, BitynState } from '../domain/types';
import {
  dispatchBrowserNotification,
  getBrowserNotificationPermission,
  isWebNotificationSupported,
  requestBrowserNotificationPermission,
  type BrowserNotificationStatus,
} from '../utils/reminders';
import {
  mapCapacitorPermission,
  reconcileNativeNotifications,
  type NativeNotificationsApi,
  type NativeReminderSyncResult,
} from './nativeNotificationScheduler';
import { getRuntimePlatform, isNativePlatform, type RuntimePlatform } from './runtime';

export type NotificationChannel = 'web' | 'android-local';

export interface NotificationCapabilities {
  platform: RuntimePlatform;
  isNative: boolean;
  channel: NotificationChannel;
  /**
   * Whether OS-level notifications are supported on this runtime.
   * On Web: Web Notifications API when available.
   * On Native Android: @capacitor/local-notifications (schedules OS-level background alarms).
   */
  osAlertsSupported: boolean;
  nativeLocalNotificationsBridgeReady: boolean;
  primaryNote: string;
  limitationNote: string;
}

export interface NotificationTransport {
  readonly capabilities: NotificationCapabilities;
  getPermissionStatus(): BrowserNotificationStatus;
  checkPermissionStatus(): Promise<BrowserNotificationStatus>;
  requestPermission(): Promise<BrowserNotificationStatus>;
  dispatch(item: AppNotification, onClick?: (habitId: string) => void): boolean;
  syncScheduledReminders?(
    state: Pick<BitynState, 'habits' | 'completions' | 'preferences'>,
    now?: Date,
    todayKey?: string,
  ): Promise<NativeReminderSyncResult>;
  subscribeNotificationTap?(onOpenHabit: (habitId: string) => void): () => void;
  openExactAlarmSettings?(): Promise<boolean>;
}

/**
 * Web browser notification transport powered by the Web Notifications API.
 * Preserves existing web reminder behavior unchanged.
 */
export function createWebNotificationTransport(): NotificationTransport {
  const osAlertsSupported = isWebNotificationSupported();
  return {
    capabilities: {
      platform: 'web',
      isNative: false,
      channel: 'web',
      osAlertsSupported,
      nativeLocalNotificationsBridgeReady: false,
      primaryNote:
        "Reminders run locally using your device's clock while a BITYN tab is open, and are automatically skipped if you already completed the habit that day.",
      limitationNote:
        'Browsers cannot guarantee scheduled delivery when all tabs are closed without a backend Web Push server and Service Worker.',
    },
    getPermissionStatus: () => getBrowserNotificationPermission(),
    checkPermissionStatus: async () => getBrowserNotificationPermission(),
    requestPermission: () => requestBrowserNotificationPermission(),
    dispatch: (item, onClick) => dispatchBrowserNotification(item, onClick),
  };
}

/**
 * Native Capacitor notification transport powered by @capacitor/local-notifications.
 * Schedules real Android local alarms, syncs edits/deletes/completions, respects
 * Android 13+ POST_NOTIFICATIONS permission, and opens the tapped habit's detail view.
 */
export function createNativeNotificationTransport(
  platform: RuntimePlatform = 'android',
  api: NativeNotificationsApi = LocalNotifications,
): NotificationTransport {
  let cachedPermission: BrowserNotificationStatus = 'default';

  return {
    capabilities: {
      platform,
      isNative: true,
      channel: 'android-local',
      osAlertsSupported: true,
      nativeLocalNotificationsBridgeReady: true,
      primaryNote:
        'Reminders are scheduled locally on your Android device using your local clock and timezone, and automatically update when you complete, edit, or delete a habit.',
      limitationNote:
        'Android battery optimization or exact-alarm restrictions may shift delivery slightly unless exact alarms are allowed in system settings.',
    },
    getPermissionStatus: () => cachedPermission,
    checkPermissionStatus: async () => {
      try {
        const res = await api.checkPermissions();
        cachedPermission = mapCapacitorPermission(res?.display);
        return cachedPermission;
      } catch {
        cachedPermission = 'unsupported';
        return cachedPermission;
      }
    },
    requestPermission: async () => {
      try {
        const res = await api.requestPermissions();
        cachedPermission = mapCapacitorPermission(res?.display);
        return cachedPermission;
      } catch {
        cachedPermission = 'unsupported';
        return cachedPermission;
      }
    },
    // On native Android, scheduled OS alarms handle background & system delivery via syncScheduledReminders
    dispatch: () => false,
    syncScheduledReminders: async (state, now, todayKey) => {
      const result = await reconcileNativeNotifications(api, state, { now, todayKey });
      cachedPermission = result.permission;
      return result;
    },
    subscribeNotificationTap: (onOpenHabit) => {
      let removed = false;
      let removeHandle: (() => Promise<void>) | null = null;

      void LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        const extra = action?.notification?.extra as { habitId?: unknown } | undefined;
        if (typeof extra?.habitId === 'string' && extra.habitId.trim()) {
          onOpenHabit(extra.habitId);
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
          // Safe fallback if native plugin is unavailable
        });

      return () => {
        removed = true;
        if (removeHandle) {
          void removeHandle();
        }
      };
    },
    openExactAlarmSettings: async () => {
      try {
        const res = await LocalNotifications.changeExactNotificationSetting();
        return res?.exact_alarm === 'granted';
      } catch {
        return false;
      }
    },
  };
}

/**
 * Returns the platform-appropriate notification transport for the current runtime.
 */
export function getNotificationTransport(
  overrideNative?: boolean,
): NotificationTransport {
  const native = overrideNative ?? isNativePlatform();
  if (native) {
    return createNativeNotificationTransport(
      overrideNative ? 'android' : getRuntimePlatform(),
    );
  }
  return createWebNotificationTransport();
}
