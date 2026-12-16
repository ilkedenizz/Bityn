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
import {
  getLocalDateKey,
  isFutureDate,
  isValidDateKey,
  toLocalDateKey,
} from '../utils/dates';
import { evaluateAchievements } from '../utils/achievements';
import { parseAndValidateImport, type HabitFormInput } from '../utils/validation';
import {
  inspectAndValidateBackup,
  mergeBitynStates,
  serializeBackupJson,
  type BackupInspectionResult,
} from '../utils/backup';
import {
  dispatchBrowserNotification,
  evaluateDueReminders,
  getBrowserNotificationPermission,
  getNotificationPreferences,
  isNotificationSoundSupported,
  playNotificationChime,
  requestBrowserNotificationPermission,
  type BrowserNotificationStatus,
} from '../utils/reminders';
import {
  buildAppPath,
  getLandingPath,
  parseRoute,
  type AppView,
} from '../utils/routing';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error' | 'achievement';
  actionLabel?: string;
  onAction?: () => void;
}

interface AppContextValue {
  state: BitynState;
  isHydrated: boolean;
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
  requestNotificationPermission: () => Promise<BrowserNotificationStatus>;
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
  if (typeof window === 'undefined') {
    return { view: 'landing' as AppView, section: 'dashboard' as NavSection };
  }
  return parseRoute(window.location.pathname, window.location.hash);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => getInitialRoute(), []);
  const [state, setState] = useState<BitynState>(() => createDefaultState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [activeSection, setActiveSectionState] = useState<NavSection>(initialRoute.section);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isQuickAddOpen, setQuickAddOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [browserNotificationStatus, setBrowserNotificationStatus] =
    useState<BrowserNotificationStatus>(() => getBrowserNotificationPermission());

  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const skipNextSaveRef = useRef(true);
  const stateRef = useRef(state);
  stateRef.current = state;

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

  // Hydrate persisted state from IndexedDB / localStorage on mount
  useEffect(() => {
    let cancelled = false;
    void defaultStorage.load().then((loaded) => {
      if (cancelled) return;
      if (loaded) {
        const res = parseAndValidateImport(JSON.stringify(loaded));
        if (res.ok) {
          setState(res.state);
        }
      }
      setIsHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep todayKey accurate if the user leaves the tab open past midnight
  useEffect(() => {
    const interval = setInterval(() => {
      const latest = getLocalDateKey();
      setTodayKey((prev) => (prev !== latest ? latest : prev));
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  // Apply theme to documentElement & browser theme-color meta
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.preferences.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        state.preferences.theme === 'light' ? '#F2F4F7' : '#090C10',
      );
    }
  }, [state.preferences.theme]);

  // Keep view and activeSection synchronized with browser Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseRoute(window.location.pathname, window.location.hash);
      setActiveView(parsed.view);
      setActiveSectionState(parsed.section);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const setActiveSection = useCallback((section: NavSection) => {
    setActiveSectionState(section);
    setActiveView('app');
    if (typeof window !== 'undefined') {
      const target = buildAppPath(section);
      if (window.location.pathname !== target) {
        window.history.pushState({ view: 'app', section }, '', target);
      }
    }
  }, []);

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

  // Persist state changes only after hydration and only on actual state mutations
  useEffect(() => {
    if (!isHydrated) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    void defaultStorage.save(state);
  }, [state, isHydrated]);

  // Evaluate achievements whenever habits or completions change
  const achievementResult = useMemo(
    () => evaluateAchievements(state, todayKey),
    [state, todayKey],
  );

  // Commit any newly unlocked achievements into persistent state and notify user
  useEffect(() => {
    if (!isHydrated) return;
    if (achievementResult.newlyUnlocked.length === 0) return;

    setState((prev) => ({
      ...prev,
      unlockedAchievements: achievementResult.updatedMap,
    }));

    for (const unlocked of achievementResult.newlyUnlocked) {
      const def = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === unlocked.id);
      if (def) {
        pushToast({
          title: `Achievement unlocked: ${def.title}`,
          description: def.description,
          variant: 'achievement',
        });
      }
    }
  }, [achievementResult.newlyUnlocked, achievementResult.updatedMap, isHydrated, pushToast]);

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
        pushToast({
          title: 'Invalid date',
          description: 'Could not log completion for an invalid calendar date.',
          variant: 'error',
        });
        return { changed: false, completed: false, error: 'Invalid date key' };
      }

      if (isFutureDate(dateKey, todayKey)) {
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
          },
        });
        return { changed: true, completed: false };
      } else {
        const habitCreatedDate = toLocalDateKey(habit.createdAt);
        if (dateKey < habitCreatedDate) {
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
    const status = await requestBrowserNotificationPermission();
    setBrowserNotificationStatus(status);
    if (status === 'granted') {
      updateNotificationPreferences({
        enabled: true,
        browserNotificationsEnabled: true,
      });
      pushToast({
        title: 'Browser notifications enabled',
        description: 'Reminders will notify you while a BITYN tab is open.',
        variant: 'success',
      });
    } else if (status === 'denied') {
      updateNotificationPreferences({ browserNotificationsEnabled: false });
      pushToast({
        title: 'Browser notifications blocked',
        description: 'In-app Notification Center will still show your reminders.',
        variant: 'warning',
      });
    } else if (status === 'unsupported') {
      updateNotificationPreferences({ browserNotificationsEnabled: false });
      pushToast({
        title: 'Browser notifications unavailable',
        description: 'Your browser does not support Web Notifications; using in-app center.',
        variant: 'info',
      });
    }
    return status;
  }, [pushToast, updateNotificationPreferences]);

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
    if (!isHydrated) return;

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
      const permission = getBrowserNotificationPermission();
      setBrowserNotificationStatus(permission);

      if (notifPrefs.soundEnabled && isNotificationSoundSupported()) {
        playNotificationChime();
      }

      for (const item of dueNotifications) {
        if (notifPrefs.browserNotificationsEnabled && permission === 'granted') {
          dispatchBrowserNotification(item, (habitId) => {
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
  }, [isHydrated, markNotificationRead, pushToast]);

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
        pushToast({
          title: 'Import failed',
          description: result.error,
          variant: 'error',
        });
        return { ok: false, error: result.error };
      }
      setState(result.state);
      pushToast({
        title: 'Data imported successfully',
        description: `Loaded ${result.state.habits.length} habits and ${result.state.completions.length} completions.`,
        variant: 'success',
      });
      return { ok: true };
    },
    [pushToast, todayKey],
  );

  const resetAllData = useCallback(async () => {
    const fresh = createDefaultState();
    await defaultStorage.clear();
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
      requestNotificationPermission,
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
      requestNotificationPermission,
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
