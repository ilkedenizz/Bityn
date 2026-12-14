import type {
  AchievementDefinition,
  BitynState,
  GraphPaletteId,
  NotificationPreferences,
  ProfileCardTheme,
  ProfilePrivacySettings,
  WeekdayIndex,
} from './types';

export const STATE_SCHEMA_VERSION = 1;
export const BACKUP_SCHEMA_VERSION = 1;

export interface GraphPalette {
  id: GraphPaletteId;
  name: string;
  description: string;
  /** Levels 0..4 for dark/dimmed themes */
  darkLevels: [string, string, string, string, string];
  /** Levels 0..4 for light theme */
  lightLevels: [string, string, string, string, string];
  accent: string;
}

export const GRAPH_PALETTES: Record<GraphPaletteId, GraphPalette> = {
  github: {
    id: 'github',
    name: 'GitHub Green',
    description: 'Classic contribution graph progression',
    darkLevels: ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353'],
    lightLevels: ['#EBEDF0', '#9BE9A8', '#40C463', '#30A14E', '#216E39'],
    accent: '#39D353',
  },
  emerald: {
    id: 'emerald',
    name: 'Terminal Mint',
    description: 'Crisp high-contrast emerald matrix',
    darkLevels: ['#161B22', '#064E3B', '#047857', '#10B981', '#34D399'],
    lightLevels: ['#EBEDF0', '#A7F3D0', '#34D399', '#059669', '#065F46'],
    accent: '#34D399',
  },
  ocean: {
    id: 'ocean',
    name: 'Cobalt Pulse',
    description: 'Deep developer blue gradient',
    darkLevels: ['#161B22', '#0A3069', '#0969DA', '#2F81F7', '#58A6FF'],
    lightLevels: ['#EBEDF0', '#B6E3FF', '#54AEFF', '#0969DA', '#0A3069'],
    accent: '#58A6FF',
  },
  violet: {
    id: 'violet',
    name: 'Linear Violet',
    description: 'Subtle purple telemetry progression',
    darkLevels: ['#161B22', '#2E1065', '#5B21B6', '#8B5CF6', '#A78BFA'],
    lightLevels: ['#EBEDF0', '#DDD6FE', '#A78BFA', '#7C3AED', '#4C1D95'],
    accent: '#A78BFA',
  },
  amber: {
    id: 'amber',
    name: 'Solar Amber',
    description: 'Warm incandescent build output',
    darkLevels: ['#161B22', '#451A03', '#92400E', '#D97706', '#FBBF24'],
    lightLevels: ['#EBEDF0', '#FDE68A', '#F59E0B', '#B45309', '#78350F'],
    accent: '#FBBF24',
  },
};

export const HABIT_COLORS = [
  { name: 'GitHub Green', hex: '#39D353' },
  { name: 'Active Green', hex: '#2EA043' },
  { name: 'Sky Blue', hex: '#58A6FF' },
  { name: 'Violet', hex: '#A371F7' },
  { name: 'Amber', hex: '#D29922' },
  { name: 'Coral', hex: '#F78166' },
  { name: 'Teal', hex: '#3FB9B0' },
  { name: 'Rose', hex: '#F778BA' },
] as const;

export const HABIT_ICONS = [
  { id: 'Code2', label: 'Code' },
  { id: 'Terminal', label: 'Terminal' },
  { id: 'BookOpen', label: 'Reading' },
  { id: 'Dumbbell', label: 'Fitness' },
  { id: 'Brain', label: 'Focus' },
  { id: 'PenTool', label: 'Writing' },
  { id: 'Heart', label: 'Health' },
  { id: 'Flame', label: 'Energy' },
  { id: 'Target', label: 'Goal' },
  { id: 'Music', label: 'Music' },
  { id: 'Sun', label: 'Morning' },
  { id: 'Zap', label: 'Sprint' },
] as const;

export const DEFAULT_HABIT_ICON = 'Target';

export const WEEKDAY_LABELS: Record<WeekdayIndex, { short: string; letter: string; full: string }> = {
  0: { short: 'Sun', letter: 'S', full: 'Sunday' },
  1: { short: 'Mon', letter: 'M', full: 'Monday' },
  2: { short: 'Tue', letter: 'T', full: 'Tuesday' },
  3: { short: 'Wed', letter: 'W', full: 'Wednesday' },
  4: { short: 'Thu', letter: 'T', full: 'Thursday' },
  5: { short: 'Fri', letter: 'F', full: 'Friday' },
  6: { short: 'Sat', letter: 'S', full: 'Saturday' },
};

export const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first-commit',
    title: 'First Commit',
    description: 'Complete your first habit and light up the graph.',
    category: 'milestone',
    icon: 'GitCommitHorizontal',
    target: 1,
    unit: 'completion',
  },
  {
    id: 'completions-10',
    title: 'Early Momentum',
    description: 'Log 10 total habit completions across all habits.',
    category: 'volume',
    icon: 'Zap',
    target: 10,
    unit: 'completions',
  },
  {
    id: 'perfect-day',
    title: 'Clean Sweep',
    description: 'Complete 100% of your scheduled habits in a single day (min. 2 habits).',
    category: 'consistency',
    icon: 'CheckCheck',
    target: 1,
    unit: 'perfect day',
  },
  {
    id: 'streak-7',
    title: '7-Day Streak',
    description: 'Maintain an active contribution streak for 7 consecutive days.',
    category: 'streak',
    icon: 'Flame',
    target: 7,
    unit: 'days',
  },
  {
    id: 'perfect-week',
    title: 'Perfect Week',
    description: 'Hit 100% of scheduled habits every day for 7 consecutive days.',
    category: 'consistency',
    icon: 'ShieldCheck',
    target: 7,
    unit: 'perfect days',
  },
  {
    id: 'habit-architect',
    title: 'System Architect',
    description: 'Build a routine with at least 5 active tracked habits.',
    category: 'milestone',
    icon: 'Layers',
    target: 5,
    unit: 'habits',
  },
  {
    id: 'streak-14',
    title: 'Two-Week Sprint',
    description: 'Sustain a continuous 14-day contribution streak.',
    category: 'streak',
    icon: 'Rocket',
    target: 14,
    unit: 'days',
  },
  {
    id: 'habit-milestone-30',
    title: 'Single-Habit Milestone',
    description: 'Reach 30 completions on any single habit.',
    category: 'milestone',
    icon: 'Target',
    target: 30,
    unit: 'completions',
  },
  {
    id: 'completions-50',
    title: 'Half Century',
    description: 'Accumulate 50 total habit completions.',
    category: 'volume',
    icon: 'Award',
    target: 50,
    unit: 'completions',
  },
  {
    id: 'streak-30',
    title: '30-Day Streak',
    description: 'Keep the green line unbroken for 30 consecutive days.',
    category: 'streak',
    icon: 'Crown',
    target: 30,
    unit: 'days',
  },
  {
    id: 'completions-100',
    title: 'Centurion',
    description: 'Reach 100 total verified habit completions.',
    category: 'volume',
    icon: 'Trophy',
    target: 100,
    unit: 'completions',
  },
  {
    id: 'habit-mastery-100',
    title: 'Habit Mastery',
    description: 'Reach 100 completions on a single dedicated habit.',
    category: 'milestone',
    icon: 'Sparkles',
    target: 100,
    unit: 'completions',
  },
];

export const DEFAULT_AVATAR_COLOR = '#39D353';

export const PROFILE_AVATAR_COLORS = [
  { name: 'GitHub Green', hex: '#39D353' },
  { name: 'Emerald', hex: '#2EA043' },
  { name: 'Cobalt Blue', hex: '#58A6FF' },
  { name: 'Linear Violet', hex: '#A371F7' },
  { name: 'Solar Amber', hex: '#D29922' },
  { name: 'Coral', hex: '#F78166' },
  { name: 'Cyan Teal', hex: '#3FB9B0' },
  { name: 'Rose', hex: '#F778BA' },
] as const;

export const PROFILE_CARD_THEMES: Record<
  ProfileCardTheme,
  {
    id: ProfileCardTheme;
    name: string;
    description: string;
    bg: string;
    surface: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    isLight: boolean;
  }
> = {
  'github-dark': {
    id: 'github-dark',
    name: 'GitHub Dark',
    description: 'Signature #0D1117 carbon canvas',
    bg: '#0D1117',
    surface: '#161B22',
    border: '#30363D',
    textPrimary: '#E6EDF3',
    textSecondary: '#8B949E',
    textMuted: '#7D8590',
    isLight: false,
  },
  'midnight-emerald': {
    id: 'midnight-emerald',
    name: 'Midnight Emerald',
    description: 'Deep terminal black with subtle green framing',
    bg: '#090D12',
    surface: '#111920',
    border: '#1F3A2C',
    textPrimary: '#E6EDF3',
    textSecondary: '#8CA39A',
    textMuted: '#6E857B',
    isLight: false,
  },
  'slate-dimmed': {
    id: 'slate-dimmed',
    name: 'Dark Dimmed',
    description: 'Balanced low-glare slate surfaces',
    bg: '#1C2128',
    surface: '#22272E',
    border: '#444C56',
    textPrimary: '#ADBAC7',
    textSecondary: '#768390',
    textMuted: '#636E7B',
    isLight: false,
  },
  'clean-light': {
    id: 'clean-light',
    name: 'Clean Light',
    description: 'Crisp high-contrast light export card',
    bg: '#F6F8FA',
    surface: '#FFFFFF',
    border: '#D0D7DE',
    textPrimary: '#1F2328',
    textSecondary: '#656D76',
    textMuted: '#8C959F',
    isLight: true,
  },
};

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacySettings = {
  sharingEnabled: false,
  showBio: true,
  showTotalHabits: true,
  showTotalCompletions: true,
  showCurrentStreak: true,
  showLongestStreak: true,
  showContributionGraph: true,
  showAchievements: true,
  showHabitNames: false,
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: false,
  browserNotificationsEnabled: false,
  defaultReminderTime: '09:00',
  soundEnabled: false,
};

export function createDefaultState(nowIso: string = new Date().toISOString()): BitynState {
  return {
    version: STATE_SCHEMA_VERSION,
    profile: {
      username: 'builder',
      displayName: 'Builder',
      bio: 'Shipping daily habits and compounding consistency one commit at a time.',
      joinedAt: nowIso,
      avatarColor: DEFAULT_AVATAR_COLOR,
      cardTheme: 'github-dark',
      privacy: { ...DEFAULT_PROFILE_PRIVACY },
    },
    preferences: {
      theme: 'dark',
      graphPalette: 'github',
      weekStartsOn: 1,
      compactMode: false,
      notifications: { ...DEFAULT_NOTIFICATION_PREFERENCES },
    },
    habits: [],
    completions: [],
    unlockedAchievements: {},
    notifications: [],
    deliveredReminders: {},
  };
}
