import { describe, expect, it, vi, afterEach } from 'vitest';
import { createDefaultState, DEFAULT_AVATAR_COLOR } from '../domain/constants';
import { evaluateAchievements } from '../utils/achievements';
import {
  buildShareableProfileData,
  buildShareableSummaryText,
  getProfileInitials,
  renderProfileCardSvg,
  renderProfileCardToPngBlob,
} from '../utils/profileCard';
import { parseAndValidateImport } from '../utils/validation';

function buildProfileTestState() {
  const state = createDefaultState('2026-12-01T08:00:00.000Z');
  state.profile = {
    username: 'ilke_dev',
    displayName: 'Ilke Demir',
    bio: 'Building BITYN in public.',
    joinedAt: '2026-12-01T08:00:00.000Z',
    avatarColor: '#58A6FF',
    cardTheme: 'midnight-emerald',
    privacy: {
      sharingEnabled: true,
      showBio: true,
      showTotalHabits: true,
      showTotalCompletions: true,
      showCurrentStreak: true,
      showLongestStreak: true,
      showContributionGraph: true,
      showAchievements: true,
      showHabitNames: false,
    },
  };
  state.habits = [
    {
      id: 'hab_secret',
      name: 'Private Therapy Journal',
      description: 'Personal notes',
      color: '#A371F7',
      icon: 'PenTool',
      schedule: { type: 'daily' },
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
  ];
  state.completions = [
    {
      id: 'hab_secret_2026-12-14',
      habitId: 'hab_secret',
      date: '2026-12-14',
      completedAt: '2026-12-14T10:00:00.000Z',
    },
  ];
  return state;
}

describe('social profile, privacy controls, and shareable PNG card', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults sharing to OFF and habit names to HIDDEN in fresh state', () => {
    const fresh = createDefaultState('2026-12-14T10:00:00.000Z');
    expect(fresh.profile.privacy?.sharingEnabled).toBe(false);
    expect(fresh.profile.privacy?.showHabitNames).toBe(false);
  });

  it('never leaks hidden habit names into exported SVG or text summary by default', () => {
    const state = buildProfileTestState();
    const { evaluated } = evaluateAchievements(state, '2026-12-14');

    const data = buildShareableProfileData(state, evaluated, '2026-12-14');
    expect(data.habitNames).toHaveLength(0);

    const svg = renderProfileCardSvg(data);
    const summary = buildShareableSummaryText(data);

    expect(svg).not.toContain('Private Therapy Journal');
    expect(summary).not.toContain('Private Therapy Journal');
    expect(svg).toContain('BITYN');
    expect(svg).toContain('@ilke_dev');
    expect(svg).toContain('ID'); // initials from Ilke Demir

    // When explicitly enabled, habit names appear
    state.profile.privacy!.showHabitNames = true;
    const revealedData = buildShareableProfileData(state, evaluated, '2026-12-14');
    expect(revealedData.habitNames).toHaveLength(1);
    expect(renderProfileCardSvg(revealedData)).toContain('Private Therapy Journal');
  });

  it('strictly enforces every granular privacy toggle on the rendered card', () => {
    const state = buildProfileTestState();
    state.profile.privacy = {
      sharingEnabled: true,
      showBio: false,
      showTotalHabits: false,
      showTotalCompletions: false,
      showCurrentStreak: true,
      showLongestStreak: false,
      showContributionGraph: false,
      showAchievements: false,
      showHabitNames: false,
    };
    const { evaluated } = evaluateAchievements(state, '2026-12-14');

    const data = buildShareableProfileData(state, evaluated, '2026-12-14');
    expect(data.bio).toBeNull();
    expect(data.totalHabits).toBeNull();
    expect(data.totalCompletions).toBeNull();
    expect(data.longestStreak).toBeNull();
    expect(data.unlockedAchievementsCount).toBeNull();
    expect(data.contributionGrid).toBeNull();
    expect(data.currentStreak).toBe(1);
    expect(data.stats).toHaveLength(1);

    const svg = renderProfileCardSvg(data);
    expect(svg).not.toContain('Building BITYN in public.');
    expect(svg).not.toContain('LONGEST STREAK');
    expect(svg).not.toContain('COMPLETIONS');
    expect(svg).not.toContain('365-day');
    expect(svg).toContain('CURRENT STREAK');
  });

  it('applies custom avatar color, card theme, and initials accurately', () => {
    expect(getProfileInitials('Ilke Demir', 'ilke')).toBe('ID');
    expect(getProfileInitials('builder', 'builder')).toBe('BU');

    const state = buildProfileTestState();
    state.profile.avatarColor = '#F778BA';
    state.profile.cardTheme = 'clean-light';
    const { evaluated } = evaluateAchievements(state, '2026-12-14');

    const data = buildShareableProfileData(state, evaluated, '2026-12-14');
    const svg = renderProfileCardSvg(data);

    expect(svg).toContain('#F778BA');
    expect(svg).toContain('#F6F8FA'); // clean-light background
  });

  it('renders a valid PNG Blob inside a browser canvas environment', async () => {
    const state = buildProfileTestState();
    const { evaluated } = evaluateAchievements(state, '2026-12-14');
    const svg = renderProfileCardSvg(
      buildShareableProfileData(state, evaluated, '2026-12-14'),
    );

    const fakePngBlob = new Blob(['png-bytes'], { type: 'image/png' });
    const mockCtx = { scale: vi.fn(), drawImage: vi.fn() };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: (b: Blob | null) => void) => cb(fakePngBlob)),
    };

    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockCanvas),
    });
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-svg'),
      revokeObjectURL: vi.fn(),
    });
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('Image', MockImage);

    const blob = await renderProfileCardToPngBlob(svg, 1200, 630, 2);
    expect(blob.type).toBe('image/png');
    expect(mockCanvas.width).toBe(2400);
    expect(mockCanvas.height).toBe(1260);
    expect(mockCtx.scale).toHaveBeenCalledWith(2, 2);
  });

  it('preserves legacy stored profiles without avatarColor, cardTheme, or privacy fields', () => {
    const legacy = JSON.stringify({
      version: 1,
      profile: {
        username: 'classic_user',
        displayName: 'Classic User',
        bio: 'Original bio',
        joinedAt: '2025-11-01T00:00:00.000Z',
      },
      preferences: { theme: 'dark', graphPalette: 'github', weekStartsOn: 1, compactMode: false },
      habits: [],
      completions: [],
    });

    const parsed = parseAndValidateImport(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.state.profile.username).toBe('classic_user');
    expect(parsed.state.profile.bio).toBe('Original bio');
    expect(parsed.state.profile.avatarColor).toBe(DEFAULT_AVATAR_COLOR);
    expect(parsed.state.profile.cardTheme).toBe('github-dark');
    expect(parsed.state.profile.privacy?.sharingEnabled).toBe(false);
    expect(parsed.state.profile.privacy?.showHabitNames).toBe(false);
  });
});
