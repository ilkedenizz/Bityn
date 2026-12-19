import type {
  BitynState,
  CompletionRecord,
  EvaluatedAchievement,
  Habit,
  UnlockedAchievement,
} from '../domain/types';
import { ACHIEVEMENT_DEFINITIONS } from '../domain/constants';
import {
  addDays,
  getLocalDateKey,
  getWeekStartKey,
  isFutureDate,
  isHabitScheduledOnDate,
  isValidDateKey,
  toLocalDateKey,
} from './dates';
import { calculateOverallStreak } from './streaks';

/**
 * Computes longest run of consecutive "perfect days" and total perfect days (with >=2 habits).
 *
 * Schedule-aware rules:
 * - Only active (non-archived) habits are evaluated.
 * - `daily` and `weekdays` habits scheduled on `cursor` must be completed on `cursor`.
 * - `weekly` habits active on `cursor` (cursor >= createdDate) count as satisfied when
 *   EITHER completed on `cursor` OR their weekly target is achieved in `cursor`'s calendar week
 *   (respecting `weekStartsOn`). That way hitting a 3x/week or 4x/week target allows
 *   unlocking Perfect Week without forcing 7/7 sessions!
 */
function calculatePerfectDayMetrics(
  habits: Habit[],
  completions: CompletionRecord[],
  todayKey: string,
  weekStartsOn: 0 | 1 = 1,
): { bestPerfectRun: number; perfectDaysWithTwoPlus: number } {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0 || completions.length === 0) {
    return { bestPerfectRun: 0, perfectDaysWithTwoPlus: 0 };
  }

  const activeHabitMap = new Map(activeHabits.map((h) => [h.id, h]));
  const byDate = new Map<string, Set<string>>();
  // Pre-index weekly completion counts: habitId -> Map<weekStartKey, Set<date>>
  const weeklyCounts = new Map<string, Map<string, Set<string>>>();
  let earliestDate = todayKey;

  for (const c of completions) {
    const habit = activeHabitMap.get(c.habitId);
    if (!habit) continue;
    if (!isValidDateKey(c.date) || isFutureDate(c.date, todayKey)) continue;
    const createdKey = toLocalDateKey(habit.createdAt);
    if (c.date < createdKey) continue;

    if (c.date < earliestDate) earliestDate = c.date;

    let set = byDate.get(c.date);
    if (!set) {
      set = new Set();
      byDate.set(c.date, set);
    }
    set.add(c.habitId);

    if (habit.schedule.type === 'weekly') {
      const ws = getWeekStartKey(c.date, weekStartsOn);
      let habitWeeks = weeklyCounts.get(c.habitId);
      if (!habitWeeks) {
        habitWeeks = new Map();
        weeklyCounts.set(c.habitId, habitWeeks);
      }
      let weekDates = habitWeeks.get(ws);
      if (!weekDates) {
        weekDates = new Set();
        habitWeeks.set(ws, weekDates);
      }
      weekDates.add(c.date);
    }
  }

  if (byDate.size === 0) {
    return { bestPerfectRun: 0, perfectDaysWithTwoPlus: 0 };
  }

  // Precompute createdDate once per habit
  const createdDateByHabit = new Map<string, string>(
    activeHabits.map((h) => [h.id, toLocalDateKey(h.createdAt)]),
  );

  let bestPerfectRun = 0;
  let currentPerfectRun = 0;
  let perfectDaysWithTwoPlus = 0;

  let cursor = earliestDate;
  while (cursor <= todayKey) {
    const completedSet = byDate.get(cursor);
    const weekStart = getWeekStartKey(cursor, weekStartsOn);

    let fixedDueCount = 0;
    let fixedDoneCount = 0;
    let activeWeeklyCount = 0;
    let satisfiedWeeklyCount = 0;

    for (const habit of activeHabits) {
      const createdDate = createdDateByHabit.get(habit.id)!;
      if (cursor < createdDate) continue;

      if (habit.schedule.type === 'weekly') {
        activeWeeklyCount += 1;
        const target = Math.max(1, Math.min(7, habit.schedule.weeklyTarget ?? 3));
        const weekCount = weeklyCounts.get(habit.id)?.get(weekStart)?.size ?? 0;
        if (completedSet?.has(habit.id) || weekCount >= target) {
          satisfiedWeeklyCount += 1;
        }
      } else if (isHabitScheduledOnDate(habit, cursor)) {
        fixedDueCount += 1;
        if (completedSet?.has(habit.id)) {
          fixedDoneCount += 1;
        }
      }
    }

    const totalApplicable = fixedDueCount + activeWeeklyCount;
    const allFixedDone = fixedDueCount === fixedDoneCount;
    const allWeeklySatisfied = activeWeeklyCount === satisfiedWeeklyCount;
    const hasActivityOrSatisfiedWeek =
      (completedSet !== undefined && completedSet.size > 0) ||
      (fixedDueCount === 0 && activeWeeklyCount > 0 && allWeeklySatisfied);

    if (totalApplicable > 0 && allFixedDone && allWeeklySatisfied && hasActivityOrSatisfiedWeek) {
      currentPerfectRun += 1;
      if (currentPerfectRun > bestPerfectRun) bestPerfectRun = currentPerfectRun;
      if (totalApplicable >= 2 && completedSet && completedSet.size > 0) {
        perfectDaysWithTwoPlus += 1;
      }
    } else if (totalApplicable > 0) {
      currentPerfectRun = 0;
    }

    cursor = addDays(cursor, 1);
  }

  return { bestPerfectRun, perfectDaysWithTwoPlus };
}

/**
 * Evaluates all achievements against real stored active-habit data and returns progress,
 * plus any newly unlocked achievements to persist. Previously unlocked achievements
 * always remain preserved.
 */
export function evaluateAchievements(
  state: Pick<BitynState, 'habits' | 'completions' | 'unlockedAchievements'>,
  todayKey: string = getLocalDateKey(),
  nowIso: string = new Date().toISOString(),
  weekStartsOn: 0 | 1 = 1,
): {
  evaluated: EvaluatedAchievement[];
  newlyUnlocked: UnlockedAchievement[];
  updatedMap: Record<string, UnlockedAchievement>;
} {
  const activeHabits = state.habits.filter((h) => !h.archived);
  const activeHabitIds = new Set(activeHabits.map((h) => h.id));

  // Strictly filter completions to active habits & valid non-future dates
  const validCompletions = state.completions.filter(
    (c) =>
      activeHabitIds.has(c.habitId) &&
      isValidDateKey(c.date) &&
      !isFutureDate(c.date, todayKey),
  );
  const totalCompletions = validCompletions.length;
  const activeHabitsCount = activeHabits.length;
  const overallStreak = calculateOverallStreak(validCompletions, todayKey);
  const maxStreak = Math.max(overallStreak.current, overallStreak.longest);

  const perHabitCounts = new Map<string, number>();
  for (const c of validCompletions) {
    perHabitCounts.set(c.habitId, (perHabitCounts.get(c.habitId) ?? 0) + 1);
  }
  const maxSingleHabitCompletions = Math.max(0, ...Array.from(perHabitCounts.values()));

  const { bestPerfectRun, perfectDaysWithTwoPlus } = calculatePerfectDayMetrics(
    activeHabits,
    validCompletions,
    todayKey,
    weekStartsOn,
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
