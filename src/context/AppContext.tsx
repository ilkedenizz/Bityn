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
  BitynState,
  CompletionRecord,
  EvaluatedAchievement,
  Habit,
  NavSection,
  UserPreferences,
  UserProfile,
} from '../domain/types';
import {
  ACHIEVEMENT_DEFINITIONS,
  createDefaultState,
  DEFAULT_HABIT_ICON,
} from '../domain/constants';
import { defaultStorage } from '../storage/indexedDbStorage';
import { getLocalDateKey, isFutureDate, isValidDateKey } from '../utils/dates';
import { evaluateAchievements } from '../utils/achievements';
import { parseAndValidateImport, type HabitFormInput } from '../utils/validation';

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
  updateProfile: (patch: Partial<UserProfile>) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;

  // Backup / restore
  exportDataJson: () => string;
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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<BitynState>(() => createDefaultState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isQuickAddOpen, setQuickAddOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);

  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const skipNextSaveRef = useRef(true);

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

  // Apply theme to documentElement
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.preferences.theme);
  }, [state.preferences.theme]);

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
    (patch: Partial<UserProfile>) => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      pushToast({ title: 'Profile saved', variant: 'success' });
    },
    [pushToast],
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const exportDataJson = useCallback(() => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const importDataJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      const result = parseAndValidateImport(rawJson);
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
    [pushToast],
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

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      isHydrated,
      todayKey,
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
      updatePreferences,
      exportDataJson,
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
      activeSection,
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
      updatePreferences,
      exportDataJson,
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
