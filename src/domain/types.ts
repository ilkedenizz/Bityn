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

export interface HabitReminder {
  enabled: boolean;
  /** Local wall-clock time in 24h HH:MM format (e.g. "09:00") */
  time: string;
  /** Optional specific weekdays (0=Sun..6=Sat). When omitted/empty, follows habit schedule. */
  days?: WeekdayIndex[];
}

export interface Habit {
  id: string;
  name: string;
  description: string;
  color: string;
  /** Optional Lucide icon key (backward-compatible with existing stored habits) */
  icon?: string;
  schedule: HabitSchedule;
  /** Optional per-habit reminder configuration (defaults to disabled) */
  reminder?: HabitReminder;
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

export type ThemeMode = 'dark' | 'light';

export type GraphPaletteId = 'github' | 'emerald' | 'ocean' | 'violet' | 'amber';

export type ProfileCardTheme =
  | 'github-dark'
  | 'midnight-emerald'
  | 'slate-dimmed'
  | 'clean-light';

export interface ProfilePrivacySettings {
  /** Master toggle for profile card sharing (default false) */
  sharingEnabled: boolean;
  showBio: boolean;
  showTotalHabits: boolean;
  showTotalCompletions: boolean;
  showCurrentStreak: boolean;
  showLongestStreak: boolean;
  showContributionGraph: boolean;
  showAchievements: boolean;
  /** Individual habit names are hidden by default */
  showHabitNames: boolean;
}

export interface UserProfile {
  username: string;
  displayName: string;
  bio: string;
  joinedAt: string; // ISO timestamp
  /** Optional custom monogram avatar accent color (backward-compatible) */
  avatarColor?: string;
  /** Optional locally stored circular profile photo as compressed base64 data URL */
  avatarDataUrl?: string;
  /** Optional shareable profile card visual theme (backward-compatible) */
  cardTheme?: ProfileCardTheme;
  /** Optional granular privacy controls for shareable profile card */
  privacy?: ProfilePrivacySettings;
}

export interface NotificationPreferences {
  /** Master switch for habit reminders (default false) */
  enabled: boolean;
  /** Whether to also dispatch native browser notifications when permission is granted */
  browserNotificationsEnabled: boolean;
  /** Default daily reminder time (HH:MM) suggested for new habit reminders */
  defaultReminderTime: string;
  /** Optional Web Audio chime when supported by the browser */
  soundEnabled: boolean;
}

export interface AppNotification {
  id: string;
  habitId: string;
  habitName: string;
  habitColor: string;
  /** Local calendar date YYYY-MM-DD this reminder belongs to */
  date: string;
  /** Scheduled HH:MM reminder time */
  scheduledTime: string;
  title: string;
  message: string;
  createdAt: string; // ISO timestamp
  read: boolean;
}

export interface UserPreferences {
  theme: ThemeMode;
  graphPalette: GraphPaletteId;
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday
  compactMode: boolean;
  notifications?: NotificationPreferences;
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
  /** Optional in-app notification history (backward-compatible) */
  notifications?: AppNotification[];
  /** Tracks delivered reminder keys (`habitId::YYYY-MM-DD::HH:MM`) to prevent duplicates */
  deliveredReminders?: Record<string, string>;
  /** ISO timestamp of the user's most recent JSON backup export */
  lastBackupAt?: string;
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
  | 'calendar'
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
