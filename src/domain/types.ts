export type ScheduleType = 'daily' | 'weekdays' | 'weekly';

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface HabitSchedule {
  type: ScheduleType;
  /** Used when type === 'weekdays' */
  weekdays?: WeekdayIndex[];
  /** Used when type === 'weekly' (1..7 completions per week) */
  weeklyTarget?: number;
}

export interface Habit {
  id: string;
  name: string;
  description: string;
  color: string;
  /** Optional Lucide icon key (backward-compatible with existing stored habits) */
  icon?: string;
  schedule: HabitSchedule;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  archived?: boolean;
}

export interface CompletionRecord {
  id: string;
  habitId: string;
  /** Local calendar date in YYYY-MM-DD format */
  date: string;
  completedAt: string; // ISO timestamp
}

export type ThemeMode = 'dark' | 'dimmed' | 'light';

export type GraphPaletteId = 'github' | 'emerald' | 'ocean' | 'violet' | 'amber';

export interface UserProfile {
  username: string;
  displayName: string;
  bio: string;
  joinedAt: string; // ISO timestamp
}

export interface UserPreferences {
  theme: ThemeMode;
  graphPalette: GraphPaletteId;
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday
  compactMode: boolean;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string; // ISO timestamp
}

export interface BitynState {
  version: number;
  profile: UserProfile;
  preferences: UserPreferences;
  habits: Habit[];
  completions: CompletionRecord[];
  unlockedAchievements: Record<string, UnlockedAchievement>;
}

export type AchievementCategory = 'streak' | 'volume' | 'consistency' | 'milestone';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  target: number;
  unit: string;
}

export interface EvaluatedAchievement extends AchievementDefinition {
  current: number;
  progress: number; // 0..100
  unlocked: boolean;
  unlockedAt?: string;
}

export type NavSection =
  | 'dashboard'
  | 'habits'
  | 'activity'
  | 'statistics'
  | 'achievements'
  | 'profile'
  | 'settings';

export interface ContributionDay {
  date: string; // YYYY-MM-DD
  count: number;
  scheduledCount: number;
  level: 0 | 1 | 2 | 3 | 4;
  completedHabitIds: string[];
  isFuture: boolean;
  isToday: boolean;
  isInRange: boolean;
}

export interface HabitStreakResult {
  current: number;
  longest: number;
  unit: 'days' | 'sessions' | 'weeks';
  label: string;
}

export interface HabitStats {
  habitId: string;
  totalCompletions: number;
  streak: HabitStreakResult;
  last7DaysRate: number;
  last30DaysRate: number;
  overallRate: number;
  thisWeekCount: number;
  thisWeekTarget: number;
}
