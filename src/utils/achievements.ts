import type {
  BitynState,
  CompletionRecord,
  EvaluatedAchievement,
  Habit,
  UnlockedAchievement,
} from '../domain/types';
import { ACHIEVEMENT_DEFINITIONS } from '../domain/constants';
import { addDays, getLocalDateKey, isFutureDate, isHabitScheduledOnDate } from './dates';
import { calculateOverallStreak } from './streaks';

/**
 * Computes longest run of consecutive "perfect days" (all scheduled habits completed,
 * with at least 1 scheduled habit on each day) and total perfect days (with >=2 habits).
 */
function calculatePerfectDayMetrics(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string,
): { bestPerfectRun: number; perfectDaysWithTwoPlus: number } {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0 || completions.length === 0) {
    return { bestPerfectRun: 0, perfectDaysWithTwoPlus: 0 };
  }

  const byDate = new Map<string, Set<string>>();
  let earliestDate = todayKey;

  for (const c of completions) {
    if (isFutureDate(c.date, todayKey)) continue;
    if (c.date < earliestDate) earliestDate = c.date;
    let set = byDate.get(c.date);
    if (!set) {
      set = new Set();
      byDate.set(c.date, set);
    }
    set.add(c.habitId);
  }

  let bestPerfectRun = 0;
  let currentPerfectRun = 0;
  let perfectDaysWithTwoPlus = 0;

  let cursor = earliestDate;
  while (cursor <= todayKey) {
    const scheduled = activeHabits.filter((h) => isHabitScheduledOnDate(h, cursor));
    const completedSet = byDate.get(cursor);

    if (scheduled.length > 0 && completedSet) {
      const allDone = scheduled.every((h) => completedSet.has(h.id));
      if (allDone) {
        currentPerfectRun += 1;
        if (currentPerfectRun > bestPerfectRun) bestPerfectRun = currentPerfectRun;
        if (scheduled.length >= 2) {
          perfectDaysWithTwoPlus += 1;
        }
      } else {
        currentPerfectRun = 0;
      }
    } else if (scheduled.length > 0) {
      currentPerfectRun = 0;
    }

    cursor = addDays(cursor, 1);
  }

  return { bestPerfectRun, perfectDaysWithTwoPlus };
}

/**
 * Evaluates all achievements against real stored data and returns progress,
 * plus any newly unlocked achievements to persist.
 */
export function evaluateAchievements(
  state: Pick<BitynState, 'habits' | 'completions' | 'unlockedAchievements'>,
  todayKey: string = getLocalDateKey(),
  nowIso: string = new Date().toISOString(),
): {
  evaluated: EvaluatedAchievement[];
  newlyUnlocked: UnlockedAchievement[];
  updatedMap: Record<string, UnlockedAchievement>;
} {
  const validCompletions = state.completions.filter((c) => !isFutureDate(c.date, todayKey));
  const totalCompletions = validCompletions.length;
  const activeHabitsCount = state.habits.filter((h) => !h.archived).length;
  const overallStreak = calculateOverallStreak(validCompletions, todayKey);
  const maxStreak = Math.max(overallStreak.current, overallStreak.longest);

  // Max completions on any single habit
  const perHabitCounts = new Map<string, number>();
  for (const c of validCompletions) {
    perHabitCounts.set(c.habitId, (perHabitCounts.get(c.habitId) ?? 0) + 1);
  }
  const maxSingleHabitCompletions = Math.max(0, ...Array.from(perHabitCounts.values()));

  const { bestPerfectRun, perfectDaysWithTwoPlus } = calculatePerfectDayMetrics(
    state.habits,
    validCompletions,
    todayKey,
  );

  const metricById: Record<string, number> = {
    'first-commit': totalCompletions,
    'completions-10': totalCompletions,
    'completions-50': totalCompletions,
    'completions-100': totalCompletions,
    'streak-7': maxStreak,
    'streak-14': maxStreak,
    'streak-30': maxStreak,
    'perfect-day': perfectDaysWithTwoPlus,
    'perfect-week': bestPerfectRun,
    'habit-architect': activeHabitsCount,
    'habit-milestone-30': maxSingleHabitCompletions,
    'habit-mastery-100': maxSingleHabitCompletions,
  };

  const updatedMap: Record<string, UnlockedAchievement> = {
    ...state.unlockedAchievements,
  };
  const newlyUnlocked: UnlockedAchievement[] = [];

  const evaluated: EvaluatedAchievement[] = ACHIEVEMENT_DEFINITIONS.map((def) => {
    const rawCurrent = metricById[def.id] ?? 0;
    const previouslyUnlocked = updatedMap[def.id];
    const meetsCriteria = rawCurrent >= def.target;

    let unlockedAt = previouslyUnlocked?.unlockedAt;
    if (meetsCriteria && !previouslyUnlocked) {
      const record: UnlockedAchievement = { id: def.id, unlockedAt: nowIso };
      updatedMap[def.id] = record;
      newlyUnlocked.push(record);
      unlockedAt = nowIso;
    }

    const unlocked = Boolean(unlockedAt);
    const current = unlocked ? Math.max(rawCurrent, def.target) : Math.min(rawCurrent, def.target);
    const progress = unlocked
      ? 100
      : Math.min(100, Math.round((current / def.target) * 100));

    return {
      ...def,
      current,
      progress,
      unlocked,
      unlockedAt,
    };
  });

  return { evaluated, newlyUnlocked, updatedMap };
}
