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
    name: 'Studio Emerald',
    description: 'Fresh mint-emerald consistency progression',
    darkLevels: ['#22273B', '#14443A', '#176E54', '#22A572', '#34D399'],
    lightLevels: ['#ECE8DF', '#B8F0D4', '#5FD3A2', '#23A36F', '#146E4B'],
    accent: '#34D399',
  },
  emerald: {
    id: 'emerald',
    name: 'Deep Forest',
    description: 'Crisp botanical teal-emerald matrix',
    darkLevels: ['#22273B', '#114242', '#126E6A', '#1AA69D', '#2DD4BF'],
    lightLevels: ['#ECE8DF', '#B5EFEA', '#56D4C9', '#179E94', '#106A63'],
    accent: '#2DD4BF',
  },
  ocean: {
    id: 'ocean',
    name: 'Soft Cobalt',
    description: 'Calm sky-to-cobalt momentum tones',
    darkLevels: ['#22273B', '#1B365D', '#25589E', '#4186E6', '#6CB2FF'],
    lightLevels: ['#ECE8DF', '#CBE2FF', '#7FB8FF', '#357EE6', '#1E54A8'],
    accent: '#6CB2FF',
  },
  violet: {
    id: 'violet',
    name: 'BITYN Indigo',
    description: 'Muted lavender-indigo studio palette',
    darkLevels: ['#22273B', '#2E2A5C', '#4B429E', '#7063DE', '#9F93FF'],
    lightLevels: ['#ECE8DF', '#DCD6FE', '#A99DFF', '#6B5CE0', '#4536B0'],
    accent: '#9F93FF',
  },
  amber: {
    id: 'amber',
    name: 'Warm Apricot',
    description: 'Sunlit amber consistency tones',
    darkLevels: ['#22273B', '#4A3218', '#87551B', '#C98223', '#F5B841'],
    lightLevels: ['#ECE8DF', '#FCE4B0', '#F5BD56', '#CC8218', '#8A520B'],
    accent: '#F5B841',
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
