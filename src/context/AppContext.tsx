import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppNotification,
  BitynState,
  CompletionRecord,
  EvaluatedAchievement,
  Habit,
  HabitReminder,
  NavSection,
  NotificationPreferences,
  ProfilePrivacySettings,
  UserPreferences,
  UserProfile,
} from '../domain/types';
import {
  ACHIEVEMENT_DEFINITIONS,
  createDefaultState,
  DEFAULT_HABIT_ICON,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PROFILE_PRIVACY,
} from '../domain/constants';
import { defaultStorage } from '../storage/indexedDbStorage';
import type { StorageLoadResult, StorageSource } from '../storage/storageAdapter';
import {
  getLocalDateKey,
  isFutureDate,
  isValidDateKey,
  toLocalDateKey,
} from '../utils/dates';
import { evaluateAchievements } from '../utils/achievements';
import type { HabitFormInput } from '../utils/validation';
import {
  inspectAndValidateBackup,
  mergeBitynStates,
  serializeBackupJson,
  type BackupInspectionResult,
} from '../utils/backup';
import {
  evaluateDueReminders,
  getNotificationPreferences,
  isNotificationSoundSupported,
  playNotificationChime,
  type BrowserNotificationStatus,
} from '../utils/reminders';
import {
  buildAppPath,
  getLandingPath,
  parseRoute,
  type AppView,
} from '../utils/routing';
import { isNativePlatform } from '../platform/runtime';
import { getNotificationTransport } from '../platform/notifications';
import type { NativeReminderSyncResult } from '../platform/nativeNotificationScheduler';
import {
  triggerErrorHaptic,
  triggerLightImpactHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '../platform/haptics';
import {
  exitNativeApp,
  hasActiveOverlayBackHandler,
  hideNativeSplashScreen,
  invokeTopOverlayBackHandler,
  resolveAndroidBackAction,
  subscribeAppResume,
  subscribeMobileKeyboardInsets,
  subscribeNativeBackButton,
  syncNativeSystemBars,
} from '../platform/mobileShell';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error' | 'achievement';
  actionLabel?: string;
  onAction?: () => void;
}

export interface StorageRecoveryInfo {
  source: StorageSource;
  error: string;
  rawData: string;
  fallbackState?: BitynState;
  fallbackSavedAt?: string | null;
}

export interface StorageNotice {
  severity: 'warning' | 'error';
  message: string;
}

interface AppContextValue {
  state: BitynState;
  isHydrated: boolean;
  storageRecovery: StorageRecoveryInfo | null;
  storageNotice: StorageNotice | null;
  dismissStorageNotice: () => void;
  recoverFromBackupState: (recoveredState: BitynState) => Promise<void>;
  confirmFreshWorkspaceAfterCorruption: () => Promise<void>;
  retryStorageLoad: () => Promise<void>;
  todayKey: string;
  activeView: AppView;
  openApp: (section?: NavSection) => void;
  openLanding: () => void;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  achievements: EvaluatedAchievement[];
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;

  // Habit actions
  createHabit: (input: HabitFormInput) => Habit;
  updateHabit: (habitId: string, input: HabitFormInput) => void;
  deleteHabit: (habitId: string) => void;
  toggleCompletion: (habitId: string, dateKey: string) => {
    changed: boolean;
    completed: boolean;
    error?: string;
  };
  removeCompletionById: (completionId: string) => void;
  isHabitCompletedOnDate: (habitId: string, dateKey: string) => boolean;

  // Profile & preferences
  updateProfile: (patch: Partial<UserProfile>, options?: { silent?: boolean }) => void;
  updateProfilePrivacy: (patch: Partial<ProfilePrivacySettings>) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateNotificationPreferences: (patch: Partial<NotificationPreferences>) => void;
  updateHabitReminder: (habitId: string, reminder: HabitReminder) => void;

  // Notifications & Reminder center
  notifications: AppNotification[];
  unreadNotificationCount: number;
  browserNotificationStatus: BrowserNotificationStatus;
  nativeReminderSync: NativeReminderSyncResult | null;
  requestNotificationPermission: () => Promise<BrowserNotificationStatus>;
  openExactAlarmSettings: () => Promise<boolean>;
  markNotificationRead: (notificationId: string) => void;
  toggleNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  removeNotification: (notificationId: string) => void;
  clearAllNotifications: () => void;

  // Backup / restore
  exportDataJson: () => string;
  markBackupExported: () => void;
  inspectBackupJson: (rawJson: string) => BackupInspectionResult;
  applyBackupImport: (
    incomingState: BitynState,
    mode: 'merge' | 'replace',
  ) => { preReplaceBackupJson?: string };
  importDataJson: (rawJson: string) => { ok: boolean; error?: string };
  resetAllData: () => Promise<void>;

  // Quick modal triggers & habit detail view shared across views
  openQuickAddModal: () => void;
  isQuickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  selectedHabitId: string | null;
  openHabitDetail: (habitId: string) => void;
  closeHabitDetail: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function getInitialRoute() {
  const native = isNativePlatform();
  if (typeof window === 'undefined') {
    return {
      view: (native ? 'app' : 'landing') as AppView,
      section: 'dashboard' as NavSection,
    };
  }
  return parseRoute(window.location.pathname, window.location.hash, {
    defaultToApp: native,
  });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const notificationTransport = useMemo(() => getNotificationTransport(), []);
  const initialRoute = useMemo(() => getInitialRoute(), []);
  const [state, setState] = useState<BitynState>(() => createDefaultState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [storageRecovery, setStorageRecovery] = useState<StorageRecoveryInfo | null>(null);
  const [storageNotice, setStorageNotice] = useState<StorageNotice | null>(null);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [activeSection, setActiveSectionState] = useState<NavSection>(initialRoute.section);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isQuickAddOpen, setQuickAddOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [browserNotificationStatus, setBrowserNotificationStatus] =
    useState<BrowserNotificationStatus>(() =>
      notificationTransport.getPermissionStatus(),
    );
  const [nativeReminderSync, setNativeReminderSync] =
    useState<NativeReminderSyncResult | null>(null);

  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const skipNextSaveRef = useRef(true);
  const persistenceLockedRef = useRef(true);
  const sectionHistoryRef = useRef<NavSection[]>([]);
  const lastRootBackPressRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;
  const selectedHabitIdRef = useRef(selectedHabitId);
  selectedHabitIdRef.current = selectedHabitId;
  const isQuickAddOpenRef = useRef(isQuickAddOpen);
  isQuickAddOpenRef.current = isQuickAddOpen;

  const dismissStorageNotice = useCallback(() => {
    setStorageNotice(null);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const duration = toast.variant === 'achievement' ? 5200 : 3800;
      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      toastTimers.current.set(id, timer);
    },
    [dismissToast],
  );

  const hydrateFromStorage = useCallback(async (isExternalSync = false) => {
    const detailed: StorageLoadResult = defaultStorage.loadDetailed
      ? await defaultStorage.loadDetailed()
      : await defaultStorage.load().then((loaded): StorageLoadResult =>
          loaded
            ? { status: 'ok', state: loaded, source: 'indexeddb' }
            : { status: 'empty' },
        );

    if (detailed.status === 'corrupted') {
      // HARD-LOCK persistence so automatic saves NEVER overwrite corrupted user data
      persistenceLockedRef.current = true;
      setStorageRecovery({
        source: detailed.source,
        error: detailed.error,
        rawData: detailed.rawData,
        ...(detailed.fallbackState ? { fallbackState: detailed.fallbackState } : {}),
        ...(detailed.fallbackSavedAt !== undefined
          ? { fallbackSavedAt: detailed.fallbackSavedAt }
          : {}),
      });
      setIsHydrated(true);
      return;
    }

    if (detailed.status === 'ok') {
      persistenceLockedRef.current = false;
      skipNextSaveRef.current = true;
      setStorageRecovery(null);
      setState(detailed.state);
      if (detailed.warning) {
        setStorageNotice({ severity: 'warning', message: detailed.warning });
      }
      if (isExternalSync) {
        pushToast({
          title: 'Synced from another tab',
          description: 'Loaded the latest changes saved in another BITYN tab.',
          variant: 'info',
        });
      }
      setIsHydrated(true);
      return;
    }

    // Genuine empty storage
    persistenceLockedRef.current = false;
    setStorageRecovery(null);
    if (isExternalSync) {
      skipNextSaveRef.current = true;
      setState(createDefaultState());
    }
    setIsHydrated(true);
  }, [pushToast]);

  // Hydrate persisted state from IndexedDB / localStorage on mount
  useEffect(() => {
    let cancelled = false;
    void hydrateFromStorage(false).then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [hydrateFromStorage]);

  // Listen for cross-tab storage writes so stale tabs never overwrite newer tabs
  useEffect(() => {
    if (!defaultStorage.subscribeExternalChange) return;
    return defaultStorage.subscribeExternalChange(() => {
      if (persistenceLockedRef.current) return;
      void hydrateFromStorage(true);
    });
  }, [hydrateFromStorage]);

  // Keep todayKey accurate if the user leaves the tab open past midnight
  useEffect(() => {
    const interval = setInterval(() => {
      const latest = getLocalDateKey();
      setTodayKey((prev) => (prev !== latest ? latest : prev));
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  // Apply theme to documentElement, browser theme-color meta, and native mobile system bars
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.preferences.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        state.preferences.theme === 'light' ? '#F6F4EF' : '#11131C',
      );
    }
    void syncNativeSystemBars(state.preferences.theme);
  }, [state.preferences.theme]);

  // Dismiss native launch splash screen smoothly once initial state hydration finishes
  useEffect(() => {
    if (!isHydrated) return;
    void hideNativeSplashScreen();
  }, [isHydrated]);

  // Keep focused form fields visible when Android mobile keyboard opens
  useEffect(() => {
    return subscribeMobileKeyboardInsets();
  }, []);

  // Check native notification permission status on mount and subscribe to notification taps
  useEffect(() => {
    let cancelled = false;
    void notificationTransport.checkPermissionStatus().then((status) => {
      if (!cancelled) {
        setBrowserNotificationStatus(status);
      }
    });

    const unsubTap = notificationTransport.subscribeNotificationTap?.((habitId) => {
      setActiveView('app');
      setSelectedHabitId(habitId);
    });

    return () => {
      cancelled = true;
      unsubTap?.();
    };
  }, [notificationTransport]);

  // Re-check date rollover, storage integrity, permissions & native schedules when returning from background
  useEffect(() => {
    return subscribeAppResume(() => {
      const latestToday = getLocalDateKey();
      setTodayKey((prev) => (prev !== latestToday ? latestToday : prev));

      if (!persistenceLockedRef.current && storageRecovery === null) {
        void hydrateFromStorage(false);
      }

      void notificationTransport.checkPermissionStatus().then((status) => {
        setBrowserNotificationStatus(status);
        if (
          notificationTransport.syncScheduledReminders &&
          isHydrated &&
          !persistenceLockedRef.current &&
          storageRecovery === null
        ) {
          void notificationTransport
            .syncScheduledReminders(stateRef.current, new Date(), latestToday)
            .then((res) => {
              setNativeReminderSync(res);
              setBrowserNotificationStatus(res.permission);
            });
        }
      });
    });
  }, [hydrateFromStorage, isHydrated, storageRecovery, notificationTransport]);

  // Synchronize native Android LocalNotifications whenever habits, completions, preferences, or date change
  useEffect(() => {
    if (!isHydrated || persistenceLockedRef.current || storageRecovery !== null) return;
    if (!notificationTransport.syncScheduledReminders) return;

    let cancelled = false;
    void notificationTransport
      .syncScheduledReminders(
        {
          habits: state.habits,
          completions: state.completions,
          preferences: state.preferences,
        },
        new Date(),
        todayKey,
      )
      .then((res) => {
        if (cancelled) return;
        setNativeReminderSync(res);
        setBrowserNotificationStatus(res.permission);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isHydrated,
    storageRecovery,
    notificationTransport,
    state.habits,
    state.completions,
    state.preferences,
    todayKey,
  ]);

  // Keep view and activeSection synchronized with browser Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseRoute(window.location.pathname, window.location.hash, {
        defaultToApp: isNativePlatform(),
      });
      setActiveView(parsed.view);
      setActiveSectionState(parsed.section);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const setActiveSection = useCallback((section: NavSection) => {
    setActiveSectionState((prev) => {
      if (prev !== section) {
        sectionHistoryRef.current = [...sectionHistoryRef.current.slice(-15), prev];
      }
      return section;
    });
    setActiveView('app');
    if (typeof window !== 'undefined') {
      const target = buildAppPath(section);
      if (window.location.pathname !== target) {
        window.history.pushState({ view: 'app', section }, '', target);
      }
    }
  }, []);

  // Handle native Android hardware back button cleanly across modals, detail view & sections
  useEffect(() => {
    if (!isNativePlatform()) return;
    return subscribeNativeBackButton(() => {
      const decision = resolveAndroidBackAction({
        hasOverlay: hasActiveOverlayBackHandler(),
        closeTopOverlay: invokeTopOverlayBackHandler,
        selectedHabitId: selectedHabitIdRef.current,
        closeHabitDetail: () => setSelectedHabitId(null),
        isQuickAddOpen: isQuickAddOpenRef.current,
        closeQuickAdd: () => setQuickAddOpen(false),
        activeSection: activeSectionRef.current,
        sectionHistory: sectionHistoryRef.current,
        navigateToSection: (nextSection) => {
          sectionHistoryRef.current = sectionHistoryRef.current.slice(0, -1);
          setActiveSectionState(nextSection);
          setActiveView('app');
          if (typeof window !== 'undefined') {
            const target = buildAppPath(nextSection);
            if (window.location.pathname !== target) {
              window.history.replaceState({ view: 'app', section: nextSection }, '', target);
            }
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
        },
        nowMs: Date.now(),
        lastRootBackPressMs: lastRootBackPressRef.current,
      });

      if (decision.type === 'prompt-exit') {
        lastRootBackPressRef.current = decision.timestampMs;
        pushToast({
          title: 'Press back again to exit BITYN',
          variant: 'info',
        });
      } else if (decision.type === 'exit-app') {
        void exitNativeApp();
      }
    });
  }, [pushToast]);

  const openApp = useCallback((section: NavSection = 'dashboard') => {
    setActiveSectionState(section);
    setActiveView('app');
    if (typeof window !== 'undefined') {
      const target = buildAppPath(section);
      if (window.location.pathname !== target || window.location.hash) {
        window.history.pushState({ view: 'app', section }, '', target);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const openLanding = useCallback(() => {
    setActiveView('landing');
    if (typeof window !== 'undefined') {
      const target = getLandingPath();
      if (window.location.pathname !== target || window.location.hash) {
        window.history.pushState({ view: 'landing' }, '', target);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Persist state changes only after clean hydration, never while recovery-locked
  useEffect(() => {
    if (!isHydrated || persistenceLockedRef.current || storageRecovery !== null) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    let cancelled = false;
    const persist = async () => {
      if (defaultStorage.saveDetailed) {
        const res = await defaultStorage.saveDetailed(state);
        if (cancelled) return;
        if (res.mergedConflict && res.mergedState) {
          skipNextSaveRef.current = true;
          setState(res.mergedState);
          pushToast({
            title: 'Merged changes from another tab',
            description: 'Combined your update with newer changes saved in another tab.',
            variant: 'info',
          });
        }
        if (!res.ok) {
          const msg = res.error ?? 'Failed to save changes to local browser storage.';
          setStorageNotice({ severity: 'error', message: msg });
          void triggerErrorHaptic();
          pushToast({
            title: 'Storage save failed',
            description: msg,
            variant: 'error',
          });
        } else if (res.warning) {
          setStorageNotice({ severity: 'warning', message: res.warning });
        } else {
          setStorageNotice(null);
        }
      } else {
        await defaultStorage.save(state);
      }
    };
    void persist();
    return () => {
      cancelled = true;
    };
  }, [state, isHydrated, storageRecovery, pushToast]);

  // Evaluate achievements whenever habits, completions, or weekStartsOn change
  const achievementResult = useMemo(
    () =>
      evaluateAchievements(
        {
          habits: state.habits,
          completions: state.completions,
          unlockedAchievements: state.unlockedAchievements,
        },
        todayKey,
        undefined,
        state.preferences.weekStartsOn,
      ),
    [
      state.habits,
      state.completions,
      state.unlockedAchievements,
      state.preferences.weekStartsOn,
      todayKey,
    ],
  );

  // Commit any newly unlocked achievements into persistent state and notify user
  useEffect(() => {
    if (!isHydrated || persistenceLockedRef.current || storageRecovery !== null) return;
    if (achievementResult.newlyUnlocked.length === 0) return;

    setState((prev) => ({
      ...prev,
      unlockedAchievements: achievementResult.updatedMap,
    }));

    for (const unlocked of achievementResult.newlyUnlocked) {
      const def = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === unlocked.id);
      if (def) {
        void triggerSuccessHaptic();
        pushToast({
          title: `Achievement unlocked: ${def.title}`,
          description: def.description,
          variant: 'achievement',
        });
      }
    }
  }, [
    achievementResult.newlyUnlocked,
    achievementResult.updatedMap,
    isHydrated,
    storageRecovery,
    pushToast,
  ]);

  const completionLookup = useMemo(() => {
    const set = new Set<string>();
    for (const c of state.completions) {
      set.add(`${c.habitId}::${c.date}`);
    }
    return set;
  }, [state.completions]);

  const isHabitCompletedOnDate = useCallback(
    (habitId: string, dateKey: string) => completionLookup.has(`${habitId}::${dateKey}`),
    [completionLookup],
  );

  const createHabit = useCallback(
    (input: HabitFormInput): Habit => {
      const nowIso = new Date().toISOString();
      const newHabit: Habit = {
        id: generateId('hab'),
        name: input.name.trim(),
        description: input.description.trim(),
        color: input.color,
        icon: input.icon ?? DEFAULT_HABIT_ICON,
        schedule: input.schedule,
        ...(input.reminder ? { reminder: input.reminder } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
        archived: false,
      };
      setState((prev) => ({
        ...prev,
        habits: [newHabit, ...prev.habits],
      }));
      void triggerSuccessHaptic();
      pushToast({
        title: `Habit created: ${newHabit.name}`,
        variant: 'success',
      });
      return newHabit;
    },
    [pushToast],
  );

  const updateHabit = useCallback(
    (habitId: string, input: HabitFormInput) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                name: input.name.trim(),
                description: input.description.trim(),
                color: input.color,
                icon: input.icon ?? h.icon ?? DEFAULT_HABIT_ICON,
                schedule: input.schedule,
                reminder: input.reminder ?? h.reminder,
                updatedAt: nowIso,
              }
            : h,
        ),
      }));
      pushToast({
        title: `Updated "${input.name.trim()}"`,
        variant: 'info',
      });
    },
    [pushToast],
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      const target = state.habits.find((h) => h.id === habitId);
      setState((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
        completions: prev.completions.filter((c) => c.habitId !== habitId),
        notifications: (prev.notifications ?? []).filter((n) => n.habitId !== habitId),
      }));
      setSelectedHabitId((prev) => (prev === habitId ? null : prev));
      if (target) {
        void triggerLightImpactHaptic();
        pushToast({
          title: `Deleted "${target.name}"`,
          description: 'Habit and its completion history were removed.',
          variant: 'info',
        });
      }
    },
    [state.habits, pushToast],
  );

  const toggleCompletion = useCallback(
    (habitId: string, dateKey: string) => {
      if (!isValidDateKey(dateKey)) {
        void triggerErrorHaptic();
        pushToast({
          title: 'Invalid date',
          description: 'Could not log completion for an invalid calendar date.',
          variant: 'error',
        });
        return { changed: false, completed: false, error: 'Invalid date key' };
      }

      if (isFutureDate(dateKey, todayKey)) {
        void triggerWarningHaptic();
        pushToast({
          title: 'Future dates cannot be logged',
          description: 'You can only record completions for today or earlier dates.',
          variant: 'warning',
        });
        return { changed: false, completed: false, error: 'Future date blocked' };
      }

      const habit = state.habits.find((h) => h.id === habitId);
      if (!habit) {
        return { changed: false, completed: false, error: 'Habit not found' };
      }

      const alreadyCompleted = completionLookup.has(`${habitId}::${dateKey}`);

      if (alreadyCompleted) {
        setState((prev) => ({
          ...prev,
          completions: prev.completions.filter(
            (c) => !(c.habitId === habitId && c.date === dateKey),
          ),
        }));
        void triggerLightImpactHaptic();
        pushToast({
          title: `Completion undone: ${habit.name}`,
          description: dateKey === todayKey ? 'Removed from today.' : `Removed for ${dateKey}.`,
          variant: 'info',
          actionLabel: 'Restore',
          onAction: () => {
            const restored: CompletionRecord = {
              id: `${habitId}_${dateKey}`,
              habitId,
              date: dateKey,
              completedAt: new Date().toISOString(),
            };
            setState((prev) => {
              if (prev.completions.some((c) => c.habitId === habitId && c.date === dateKey)) {
                return prev;
              }
              return { ...prev, completions: [restored, ...prev.completions] };
            });
            void triggerSuccessHaptic();
          },
        });
        return { changed: true, completed: false };
      } else {
        const habitCreatedDate = toLocalDateKey(habit.createdAt);
        if (dateKey < habitCreatedDate) {
          void triggerWarningHaptic();
          pushToast({
            title: 'Cannot log before habit creation',
            description: `"${habit.name}" was created on ${habitCreatedDate}.`,
            variant: 'warning',
          });
          return {
            changed: false,
            completed: false,
            error: 'Date predates habit creation',
          };
        }

        const record: CompletionRecord = {
          id: `${habitId}_${dateKey}`,
          habitId,
          date: dateKey,
          completedAt: new Date().toISOString(),
        };
        setState((prev) => {
          // Hard guard against duplicate (habitId, date) entries
          if (prev.completions.some((c) => c.habitId === habitId && c.date === dateKey)) {
            return prev;
          }
          return {
            ...prev,
            completions: [record, ...prev.completions],
            notifications: (prev.notifications ?? []).map((n) =>
              n.habitId === habitId && n.date === dateKey ? { ...n, read: true } : n,
            ),
          };
        });
        void triggerSuccessHaptic();
        pushToast({
          title: `Completed: ${habit.name}`,
          description: dateKey === todayKey ? 'Logged for today.' : `Logged for ${dateKey}.`,
          variant: 'success',
          actionLabel: 'Undo',
          onAction: () => {
            setState((prev) => ({
              ...prev,
              completions: prev.completions.filter(
                (c) => !(c.habitId === habitId && c.date === dateKey),
              ),
            }));
          },
        });
        return { changed: true, completed: true };
      }
    },
    [completionLookup, pushToast, state.habits, todayKey],
  );

  const removeCompletionById = useCallback(
    (completionId: string) => {
      setState((prev) => ({
        ...prev,
        completions: prev.completions.filter((c) => c.id !== completionId),
      }));
      pushToast({
        title: 'Completion record removed',
        variant: 'info',
      });
    },
    [pushToast],
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>, options?: { silent?: boolean }) => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      if (!options?.silent) {
        pushToast({ title: 'Profile saved', variant: 'success' });
      }
    },
    [pushToast],
  );

  const updateProfilePrivacy = useCallback(
    (patch: Partial<ProfilePrivacySettings>) => {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          privacy: {
            ...DEFAULT_PROFILE_PRIVACY,
            ...prev.profile.privacy,
            ...patch,
          },
        },
      }));
    },
    [],
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const updateNotificationPreferences = useCallback(
    (patch: Partial<NotificationPreferences>) => {
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          notifications: {
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            ...prev.preferences.notifications,
            ...patch,
          },
        },
      }));
    },
    [],
  );

  const updateHabitReminder = useCallback(
    (habitId: string, reminder: HabitReminder) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                reminder,
                updatedAt: nowIso,
              }
            : h,
        ),
      }));
    },
    [],
  );

  const requestNotificationPermission = useCallback(async () => {
    const status = await notificationTransport.requestPermission();
    setBrowserNotificationStatus(status);
    const isNative = notificationTransport.capabilities.isNative;
    if (status === 'granted') {
      updateNotificationPreferences({
        enabled: true,
        browserNotificationsEnabled: true,
      });
      void triggerSuccessHaptic();
      pushToast({
        title: isNative ? 'Android reminders enabled' : 'Browser notifications enabled',
        description: isNative
          ? 'Habit reminders will now be scheduled as local Android notifications.'
          : 'Reminders will notify you while a BITYN tab is open.',
        variant: 'success',
      });
    } else if (status === 'denied') {
      updateNotificationPreferences({ browserNotificationsEnabled: false });
      void triggerWarningHaptic();
      pushToast({
        title: isNative ? 'Android notifications denied' : 'Browser notifications blocked',
        description: isNative
          ? 'Re-enable notifications in Android App Settings; in-app Notification Center still works.'
          : 'In-app Notification Center will still show your reminders.',
        variant: 'warning',
      });
    } else if (status === 'unsupported') {
      updateNotificationPreferences({ browserNotificationsEnabled: false });
      pushToast({
        title: isNative
          ? 'In-app reminders active'
          : 'Browser notifications unavailable',
        description: isNative
          ? 'Local notification plugin unavailable; using the in-app Notification Center.'
          : 'Your browser does not support Web Notifications; using in-app center.',
        variant: 'info',
      });
    }
    return status;
  }, [notificationTransport, pushToast, updateNotificationPreferences]);

  const openExactAlarmSettings = useCallback(async () => {
    if (!notificationTransport.openExactAlarmSettings) return false;
    const granted = await notificationTransport.openExactAlarmSettings();
    if (notificationTransport.syncScheduledReminders) {
      const res = await notificationTransport.syncScheduledReminders(
        stateRef.current,
        new Date(),
        todayKey,
      );
      setNativeReminderSync(res);
      setBrowserNotificationStatus(res.permission);
    }
    return granted;
  }, [notificationTransport, todayKey]);

  const markNotificationRead = useCallback((notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).map((n) =>
        n.id === notificationId ? { ...n, read: true } : n,
      ),
    }));
  }, []);

  const toggleNotificationRead = useCallback((notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).map((n) =>
        n.id === notificationId ? { ...n, read: !n.read } : n,
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const removeNotification = useCallback((notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications ?? []).filter((n) => n.id !== notificationId),
    }));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: [],
    }));
    pushToast({ title: 'Notification history cleared', variant: 'info' });
  }, [pushToast]);

  // Periodically evaluate due habit reminders while tab is open (local wall-clock time)
  useEffect(() => {
    if (!isHydrated || persistenceLockedRef.current || storageRecovery !== null) return;

    const checkDueReminders = () => {
      const current = stateRef.current;
      const now = new Date();
      const localToday = getLocalDateKey(now);
      const { dueNotifications, newDeliveredKeys } = evaluateDueReminders(
        current,
        now,
        localToday,
      );

      if (dueNotifications.length === 0) return;

      setState((prev) => ({
        ...prev,
        notifications: [...dueNotifications, ...(prev.notifications ?? [])].slice(0, 100),
        deliveredReminders: {
          ...(prev.deliveredReminders ?? {}),
          ...newDeliveredKeys,
        },
      }));

      const notifPrefs = getNotificationPreferences(current.preferences.notifications);
      const permission = notificationTransport.getPermissionStatus();
      setBrowserNotificationStatus(permission);

      if (notifPrefs.soundEnabled && isNotificationSoundSupported()) {
        playNotificationChime();
      }

      for (const item of dueNotifications) {
        if (notifPrefs.browserNotificationsEnabled && permission === 'granted') {
          notificationTransport.dispatch(item, (habitId) => {
            setSelectedHabitId(habitId);
            markNotificationRead(item.id);
          });
        }

        pushToast({
          title: item.title,
          description: item.message,
          variant: 'info',
          actionLabel: 'Open habit',
          onAction: () => {
            setSelectedHabitId(item.habitId);
            markNotificationRead(item.id);
          },
        });
      }
    };

    checkDueReminders();
    const timer = setInterval(checkDueReminders, 15_000);
    return () => clearInterval(timer);
  }, [isHydrated, storageRecovery, notificationTransport, markNotificationRead, pushToast]);

  const exportDataJson = useCallback(() => {
    return serializeBackupJson(state);
  }, [state]);

  const markBackupExported = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      lastBackupAt: nowIso,
    }));
  }, []);

  const inspectBackupJson = useCallback(
    (rawJson: string): BackupInspectionResult => {
      return inspectAndValidateBackup(rawJson, todayKey);
    },
    [todayKey],
  );

  const applyBackupImport = useCallback(
    (
      incomingState: BitynState,
      mode: 'merge' | 'replace',
    ): { preReplaceBackupJson?: string } => {
      if (mode === 'merge') {
        const { merged, addedHabits, addedCompletions } = mergeBitynStates(
          state,
          incomingState,
        );
        setState(merged);
        void triggerSuccessHaptic();
        pushToast({
          title: 'Backup merged',
          description: `Added ${addedHabits} new ${addedHabits === 1 ? 'habit' : 'habits'} and ${addedCompletions} new ${addedCompletions === 1 ? 'completion' : 'completions'} without duplicates.`,
          variant: 'success',
        });
        return {};
      }

      // Replace mode: always snapshot current state BEFORE replacing
      const preReplaceBackupJson = serializeBackupJson(state);
      const nowIso = new Date().toISOString();
      setState({
        ...incomingState,
        lastBackupAt: nowIso,
      });
      setSelectedHabitId(null);
      void triggerSuccessHaptic();
      pushToast({
        title: 'Workspace replaced from backup',
        description: `Safety backup saved. Loaded ${incomingState.habits.length} habits and ${incomingState.completions.length} completions.`,
        variant: 'success',
      });
      return { preReplaceBackupJson };
    },
    [state, pushToast],
  );

  const importDataJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      const result = inspectAndValidateBackup(rawJson, todayKey);
      if (!result.ok) {
        void triggerErrorHaptic();
        pushToast({
          title: 'Import failed',
          description: result.error,
          variant: 'error',
        });
        return { ok: false, error: result.error };
      }
      setState(result.state);
      void triggerSuccessHaptic();
      pushToast({
        title: 'Data imported successfully',
        description: `Loaded ${result.state.habits.length} habits and ${result.state.completions.length} completions.`,
        variant: 'success',
      });
      return { ok: true };
    },
    [pushToast, todayKey],
  );

  const recoverFromBackupState = useCallback(
    async (recoveredState: BitynState) => {
      persistenceLockedRef.current = false;
      skipNextSaveRef.current = true;
      setStorageRecovery(null);
      setState(recoveredState);
      if (defaultStorage.saveDetailed) {
        const res = await defaultStorage.saveDetailed(recoveredState, {
          skipConflictMerge: true,
        });
        if (!res.ok) {
          setStorageNotice({
            severity: 'error',
            message: res.error ?? 'Failed to save recovered workspace.',
          });
        } else if (res.warning) {
          setStorageNotice({ severity: 'warning', message: res.warning });
        } else {
          setStorageNotice(null);
        }
      } else {
        await defaultStorage.save(recoveredState);
      }
      pushToast({
        title: 'Workspace restored from backup',
        description: `Loaded ${recoveredState.habits.length} habits and ${recoveredState.completions.length} completions.`,
        variant: 'success',
      });
    },
    [pushToast],
  );

  const confirmFreshWorkspaceAfterCorruption = useCallback(async () => {
    const fresh = createDefaultState();
    await defaultStorage.clear();
    persistenceLockedRef.current = false;
    skipNextSaveRef.current = true;
    setStorageRecovery(null);
    setStorageNotice(null);
    setState(fresh);
    if (defaultStorage.saveDetailed) {
      await defaultStorage.saveDetailed(fresh, { skipConflictMerge: true });
    } else {
      await defaultStorage.save(fresh);
    }
    pushToast({
      title: 'Fresh workspace ready',
      description: 'Corrupted storage was cleared after your confirmation.',
      variant: 'info',
    });
  }, [pushToast]);

  const retryStorageLoad = useCallback(async () => {
    await hydrateFromStorage(false);
  }, [hydrateFromStorage]);

  const resetAllData = useCallback(async () => {
    const fresh = createDefaultState();
    await defaultStorage.clear();
    persistenceLockedRef.current = false;
    skipNextSaveRef.current = true;
    setStorageRecovery(null);
    setStorageNotice(null);
    setState(fresh);
    pushToast({
      title: 'Workspace reset',
      description: 'All local habits, logs, and settings have been cleared.',
      variant: 'info',
    });
  }, [pushToast]);

  const openQuickAddModal = useCallback(() => {
    setQuickAddOpen(true);
  }, []);

  const openHabitDetail = useCallback((habitId: string) => {
    setSelectedHabitId(habitId);
  }, []);

  const closeHabitDetail = useCallback(() => {
    setSelectedHabitId(null);
  }, []);

  const notifications = useMemo(
    () => state.notifications ?? [],
    [state.notifications],
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      isHydrated,
      storageRecovery,
      storageNotice,
      dismissStorageNotice,
      recoverFromBackupState,
      confirmFreshWorkspaceAfterCorruption,
      retryStorageLoad,
      todayKey,
      activeView,
      openApp,
      openLanding,
      activeSection,
      setActiveSection,
      achievements: achievementResult.evaluated,
      toasts,
      dismissToast,
      pushToast,
      createHabit,
      updateHabit,
      deleteHabit,
      toggleCompletion,
      removeCompletionById,
      isHabitCompletedOnDate,
      updateProfile,
      updateProfilePrivacy,
      updatePreferences,
      updateNotificationPreferences,
      updateHabitReminder,
      notifications,
      unreadNotificationCount,
      browserNotificationStatus,
      nativeReminderSync,
      requestNotificationPermission,
      openExactAlarmSettings,
      markNotificationRead,
      toggleNotificationRead,
      markAllNotificationsRead,
      removeNotification,
      clearAllNotifications,
      exportDataJson,
      markBackupExported,
      inspectBackupJson,
      applyBackupImport,
      importDataJson,
      resetAllData,
      openQuickAddModal,
      isQuickAddOpen,
      setQuickAddOpen,
      selectedHabitId,
      openHabitDetail,
      closeHabitDetail,
    }),
    [
      state,
      isHydrated,
      storageRecovery,
      storageNotice,
      dismissStorageNotice,
      recoverFromBackupState,
      confirmFreshWorkspaceAfterCorruption,
      retryStorageLoad,
      todayKey,
      activeView,
      openApp,
      openLanding,
      activeSection,
      setActiveSection,
      achievementResult.evaluated,
      toasts,
      dismissToast,
      pushToast,
      createHabit,
      updateHabit,
      deleteHabit,
      toggleCompletion,
      removeCompletionById,
      isHabitCompletedOnDate,
      updateProfile,
      updateProfilePrivacy,
      updatePreferences,
      updateNotificationPreferences,
      updateHabitReminder,
      notifications,
      unreadNotificationCount,
      browserNotificationStatus,
      nativeReminderSync,
      requestNotificationPermission,
      openExactAlarmSettings,
      markNotificationRead,
      toggleNotificationRead,
      markAllNotificationsRead,
      removeNotification,
      clearAllNotifications,
      exportDataJson,
      markBackupExported,
      inspectBackupJson,
      applyBackupImport,
      importDataJson,
      resetAllData,
      openQuickAddModal,
      isQuickAddOpen,
      selectedHabitId,
      openHabitDetail,
      closeHabitDetail,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
