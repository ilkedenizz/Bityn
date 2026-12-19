import type {
  BitynState,
  EvaluatedAchievement,
  GraphPaletteId,
  ProfileCardTheme,
  ProfilePrivacySettings,
  UserProfile,
} from '../domain/types';
import {
  DEFAULT_AVATAR_COLOR,
  DEFAULT_PROFILE_PRIVACY,
  GRAPH_PALETTES,
  PROFILE_CARD_THEMES,
} from '../domain/constants';
import {
  buildContributionGrid,
  countActiveCompletions,
  type ContributionGrid,
} from './analytics';
import { calculateOverallStreak } from './streaks';
import { getLocalDateKey } from './dates';
import { isValidAvatarDataUrl } from './avatar';

export interface ShareableStatItem {
  key: string;
  label: string;
  value: string;
  accent?: boolean;
}

export interface ShareableProfileData {
  username: string;
  displayName: string;
  initials: string;
  avatarColor: string;
  avatarDataUrl: string | null;
  cardTheme: ProfileCardTheme;
  joinedLabel: string;
  bio: string | null;
  stats: ShareableStatItem[];
  totalHabits: number | null;
  totalCompletions: number | null;
  currentStreak: number | null;
  longestStreak: number | null;
  unlockedAchievementsCount: number | null;
  totalAchievementsCount: number;
  achievementTitles: string[];
  habitNames: Array<{ name: string; color: string }>;
  contributionGrid: ContributionGrid | null;
  graphPalette: GraphPaletteId;
}

export function getProfilePrivacy(profile: UserProfile): ProfilePrivacySettings {
  return {
    ...DEFAULT_PROFILE_PRIVACY,
    ...profile.privacy,
  };
}

export function getProfileInitials(displayName: string, username: string): string {
  const source = (displayName || username || 'BI').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Projects raw BITYN state through the user's strict privacy rules.
 * Hidden fields are omitted (null / empty) so they can never leak into SVG, PNG, or text exports.
 */
export function buildShareableProfileData(
  state: BitynState,
  achievements: EvaluatedAchievement[],
  todayKey: string = getLocalDateKey(),
): ShareableProfileData {
  const privacy = getProfilePrivacy(state.profile);
  const activeHabits = state.habits.filter((h) => !h.archived);
  const streak = calculateOverallStreak(state.completions, todayKey, state.habits);
  const activeCompletionsCount = countActiveCompletions(
    state.habits,
    state.completions,
    todayKey,
  );
  const unlocked = achievements.filter((a) => a.unlocked);

  const joinedLabel = new Date(state.profile.joinedAt).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  const totalHabits = privacy.showTotalHabits ? activeHabits.length : null;
  const totalCompletions = privacy.showTotalCompletions ? activeCompletionsCount : null;
  const currentStreak = privacy.showCurrentStreak ? streak.current : null;
  const longestStreak = privacy.showLongestStreak ? streak.longest : null;
  const unlockedAchievementsCount = privacy.showAchievements ? unlocked.length : null;

  const stats: ShareableStatItem[] = [];
  if (currentStreak !== null) {
    stats.push({
      key: 'currentStreak',
      label: 'CURRENT STREAK',
      value: `${currentStreak}d`,
      accent: currentStreak > 0,
    });
  }
  if (longestStreak !== null) {
    stats.push({
      key: 'longestStreak',
      label: 'LONGEST STREAK',
      value: `${longestStreak}d`,
    });
  }
  if (totalCompletions !== null) {
    stats.push({
      key: 'totalCompletions',
      label: 'COMPLETIONS',
      value: totalCompletions.toLocaleString(),
    });
  }
  if (totalHabits !== null) {
    stats.push({
      key: 'totalHabits',
      label: 'ACTIVE HABITS',
      value: String(totalHabits),
    });
  }
  if (unlockedAchievementsCount !== null) {
    stats.push({
      key: 'achievements',
      label: 'ACHIEVEMENTS',
      value: `${unlockedAchievementsCount}/${achievements.length}`,
    });
  }

  const contributionGrid = privacy.showContributionGraph
    ? buildContributionGrid(state.habits, state.completions, {
        period: 'rolling',
        weekStartsOn: state.preferences.weekStartsOn,
        todayKey,
      })
    : null;

  // Individual habit names are ONLY included when user explicitly enables showHabitNames
  const habitNames = privacy.showHabitNames
    ? activeHabits.slice(0, 5).map((h) => ({ name: h.name, color: h.color }))
    : [];

  return {
    username: state.profile.username,
    displayName: state.profile.displayName || state.profile.username,
    initials: getProfileInitials(state.profile.displayName, state.profile.username),
    avatarColor: state.profile.avatarColor ?? DEFAULT_AVATAR_COLOR,
    avatarDataUrl: isValidAvatarDataUrl(state.profile.avatarDataUrl)
      ? state.profile.avatarDataUrl
      : null,
    cardTheme: state.profile.cardTheme ?? 'github-dark',
    joinedLabel,
    bio: privacy.showBio && state.profile.bio.trim() ? state.profile.bio.trim() : null,
    stats,
    totalHabits,
    totalCompletions,
    currentStreak,
    longestStreak,
    unlockedAchievementsCount,
    totalAchievementsCount: achievements.length,
    achievementTitles: privacy.showAchievements
      ? unlocked.slice(0, 4).map((a) => a.title)
      : [],
    habitNames,
    contributionGrid,
    graphPalette: state.preferences.graphPalette,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Generates a crisp 1200x630 SVG social profile card matching BITYN's GitHub-inspired visual identity.
 * Strictly renders ONLY the fields permitted by `ShareableProfileData`.
 */
export function renderProfileCardSvg(data: ShareableProfileData): string {
  const width = 1200;
  const height = 630;
  const theme = PROFILE_CARD_THEMES[data.cardTheme] ?? PROFILE_CARD_THEMES['github-dark'];
  const palette = GRAPH_PALETTES[data.graphPalette] ?? GRAPH_PALETTES.github;
  const levels = theme.isLight ? palette.lightLevels : palette.darkLevels;
  const accentGreen = theme.isLight ? '#1F883D' : '#39D353';
  const fontSans =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Helvetica, Arial, sans-serif";
  const fontMono =
    "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  );

  // Outer canvas & main card surface
  parts.push(`<rect width="${width}" height="${height}" fill="${theme.bg}" />`);
  parts.push(
    `<rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="16" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1.5" />`,
  );
  // Subtle brand accent bar at top of card
  parts.push(
    `<rect x="28" y="28" width="${width - 56}" height="4" rx="2" fill="${data.avatarColor}" />`,
  );

  // Header: Circular Avatar (real photo or monogram fallback) + Name + Username + Joined + BITYN Brand Mark
  const avatarX = 68;
  const avatarY = 68;
  const avatarSize = 76;
  const avatarCx = avatarX + avatarSize / 2;
  const avatarCy = avatarY + avatarSize / 2;
  const avatarR = avatarSize / 2;

  if (data.avatarDataUrl) {
    parts.push(
      `<defs><clipPath id="bityn-card-avatar-clip"><circle cx="${avatarCx}" cy="${avatarCy}" r="${avatarR}" /></clipPath></defs>`,
    );
    parts.push(
      `<circle cx="${avatarCx}" cy="${avatarCy}" r="${avatarR}" fill="${theme.bg}" />`,
    );
    parts.push(
      `<image href="${escapeXml(data.avatarDataUrl)}" x="${avatarX}" y="${avatarY}" width="${avatarSize}" height="${avatarSize}" preserveAspectRatio="xMidYMid slice" clip-path="url(#bityn-card-avatar-clip)" />`,
    );
    parts.push(
      `<circle cx="${avatarCx}" cy="${avatarCy}" r="${avatarR}" fill="none" stroke="${data.avatarColor}99" stroke-width="2" />`,
    );
  } else {
    parts.push(
      `<circle cx="${avatarCx}" cy="${avatarCy}" r="${avatarR}" fill="${data.avatarColor}22" stroke="${data.avatarColor}88" stroke-width="2" />`,
    );
    parts.push(
      `<text x="${avatarCx}" y="${avatarCy + 10}" text-anchor="middle" font-family="${fontMono}" font-size="28" font-weight="700" fill="${data.avatarColor}">${escapeXml(data.initials)}</text>`,
    );
  }

  parts.push(
    `<text x="166" y="100" font-family="${fontSans}" font-size="28" font-weight="700" fill="${theme.textPrimary}">${escapeXml(truncateText(data.displayName, 34))}</text>`,
  );
  parts.push(
    `<text x="166" y="128" font-family="${fontMono}" font-size="15" fill="${theme.textSecondary}">@${escapeXml(data.username)}  ·  Joined ${escapeXml(data.joinedLabel)}</text>`,
  );

  // Top-right BITYN Brand Mark (3x3 pixel grid + wordmark)
  const bx = 970;
  const by = 72;
  parts.push(
    `<rect x="${bx}" y="${by}" width="32" height="32" rx="7" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1.2" />`,
  );
  const logoPixels: Array<[number, number, string]> = [
    [6, 6, '#39D353'],
    [13, 6, '#26A641'],
    [20, 6, '#0E4429'],
    [6, 13, '#39D353'],
    [13, 13, '#39D353'],
    [20, 13, '#26A641'],
    [6, 20, '#26A641'],
    [13, 20, '#006D32'],
    [20, 20, '#39D353'],
  ];
  for (const [px, py, fill] of logoPixels) {
    parts.push(
      `<rect x="${bx + px}" y="${by + py}" width="5" height="5" rx="1" fill="${fill}" />`,
    );
  }
  parts.push(
    `<text x="${bx + 44}" y="${by + 16}" font-family="${fontMono}" font-size="17" font-weight="700" letter-spacing="2" fill="${theme.textPrimary}">BITYN</text>`,
  );
  parts.push(
    `<text x="${bx + 44}" y="${by + 31}" font-family="${fontSans}" font-size="10.5" fill="${theme.textMuted}">Build. Improve. Track.</text>`,
  );

  let cursorY = 172;

  // Optional Bio
  if (data.bio) {
    parts.push(
      `<text x="68" y="${cursorY}" font-family="${fontSans}" font-size="16" fill="${theme.textSecondary}">${escapeXml(truncateText(data.bio, 96))}</text>`,
    );
    cursorY += 32;
  }

  // Optional Stats Row (dynamically sized to ONLY visible stats)
  if (data.stats.length > 0) {
    const gap = 16;
    const totalW = width - 136;
    const boxW = Math.floor((totalW - gap * (data.stats.length - 1)) / data.stats.length);
    const boxH = 82;

    data.stats.forEach((stat, idx) => {
      const sx = 68 + idx * (boxW + gap);
      parts.push(
        `<rect x="${sx}" y="${cursorY}" width="${boxW}" height="${boxH}" rx="10" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />`,
      );
      parts.push(
        `<text x="${sx + 18}" y="${cursorY + 28}" font-family="${fontMono}" font-size="11" font-weight="600" letter-spacing="0.8" fill="${theme.textMuted}">${escapeXml(stat.label)}</text>`,
      );
      parts.push(
        `<text x="${sx + 18}" y="${cursorY + 62}" font-family="${fontMono}" font-size="26" font-weight="700" fill="${stat.accent ? accentGreen : theme.textPrimary}">${escapeXml(stat.value)}</text>`,
      );
    });

    cursorY += boxH + 24;
  }

  // Optional Contribution Graph (last 52-53 weeks)
  if (data.contributionGrid) {
    const grid = data.contributionGrid;
    const boxX = 68;
    const boxW = width - 136;
    const boxH = 190;

    parts.push(
      `<rect x="${boxX}" y="${cursorY}" width="${boxW}" height="${boxH}" rx="10" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />`,
    );

    const graphSubtitle =
      data.totalCompletions !== null
        ? `${grid.totalContributions.toLocaleString()} completions in the last 365 days · ${grid.activeDays} active days`
        : `365-day consistency graph · ${grid.activeDays} active days`;

    parts.push(
      `<text x="${boxX + 20}" y="${cursorY + 28}" font-family="${fontSans}" font-size="13" font-weight="600" fill="${theme.textPrimary}">${escapeXml(graphSubtitle)}</text>`,
    );

    // Legend top-right
    const legendX = boxX + boxW - 154;
    const legendY = cursorY + 17;
    parts.push(
      `<text x="${legendX}" y="${legendY + 10}" font-family="${fontSans}" font-size="11" fill="${theme.textMuted}">Less</text>`,
    );
    levels.forEach((hex, idx) => {
      parts.push(
        `<rect x="${legendX + 32 + idx * 16}" y="${legendY}" width="12" height="12" rx="2" fill="${hex}" stroke="${theme.border}" stroke-width="0.6" />`,
      );
    });
    parts.push(
      `<text x="${legendX + 116}" y="${legendY + 10}" font-family="${fontSans}" font-size="11" fill="${theme.textMuted}">More</text>`,
    );

    // Render week columns fitted cleanly inside boxW - 40
    const weeks = grid.weeks.slice(-53);
    const cellSize = 15;
    const cellGap = 4;
    const pitch = cellSize + cellGap;
    const gridStartX = boxX + 20;
    const gridStartY = cursorY + 46;

    weeks.forEach((week, wIdx) => {
      const cx = gridStartX + wIdx * pitch;
      if (cx + cellSize > boxX + boxW - 16) return;
      week.forEach((day, dIdx) => {
        if (!day.isInRange) return;
        const cy = gridStartY + dIdx * pitch;
        const fill = levels[day.level];
        parts.push(
          `<rect x="${cx}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${fill}" stroke="${theme.border}" stroke-opacity="0.35" stroke-width="0.6" />`,
        );
      });
    });

    cursorY += boxH + 18;
  }

  // Bottom strip: Optional Habits (ONLY if showHabitNames is true) or Optional Achievement Pills
  const footerY = Math.min(cursorY + 8, height - 56);
  let pillX = 68;

  if (data.habitNames.length > 0) {
    parts.push(
      `<text x="${pillX}" y="${footerY + 14}" font-family="${fontMono}" font-size="11" fill="${theme.textMuted}">HABITS:</text>`,
    );
    pillX += 64;
    for (const h of data.habitNames) {
      const label = truncateText(h.name, 26);
      const pillW = Math.max(64, label.length * 7.2 + 28);
      if (pillX + pillW > width - 210) break;
      parts.push(
        `<rect x="${pillX}" y="${footerY - 2}" width="${pillW}" height="24" rx="12" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />`,
      );
      parts.push(
        `<circle cx="${pillX + 12}" cy="${footerY + 10}" r="4" fill="${h.color}" />`,
      );
      parts.push(
        `<text x="${pillX + 22}" y="${footerY + 14}" font-family="${fontSans}" font-size="11.5" fill="${theme.textPrimary}">${escapeXml(label)}</text>`,
      );
      pillX += pillW + 8;
    }
  } else if (data.achievementTitles.length > 0) {
    parts.push(
      `<text x="${pillX}" y="${footerY + 14}" font-family="${fontMono}" font-size="11" fill="${theme.textMuted}">BADGES:</text>`,
    );
    pillX += 64;
    for (const title of data.achievementTitles) {
      const label = truncateText(title, 20);
      const pillW = Math.max(70, label.length * 7.2 + 22);
      if (pillX + pillW > width - 210) break;
      parts.push(
        `<rect x="${pillX}" y="${footerY - 2}" width="${pillW}" height="24" rx="12" fill="${accentGreen}1A" stroke="${accentGreen}55" stroke-width="1" />`,
      );
      parts.push(
        `<text x="${pillX + 11}" y="${footerY + 14}" font-family="${fontSans}" font-size="11.5" font-weight="500" fill="${accentGreen}">${escapeXml(label)}</text>`,
      );
      pillX += pillW + 8;
    }
  }

  parts.push(
    `<text x="${width - 68}" y="${height - 46}" text-anchor="end" font-family="${fontMono}" font-size="11" fill="${theme.textMuted}">Generated locally with BITYN</text>`,
  );

  parts.push('</svg>');
  return parts.join('');
}

function loadImageAsync(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image resource.'));
    image.src = src;
  });
}

/**
 * Renders the profile card SVG to a crisp 2x Retina PNG Blob completely inside the browser.
 * When a local `avatarDataUrl` is present, it is explicitly composited circularly on the
 * 2D canvas so PNG output reliably includes the photo across all browsers.
 */
export function renderProfileCardToPngBlob(
  svgString: string,
  width: number = 1200,
  height: number = 630,
  scale: number = 2,
  options?: {
    avatarDataUrl?: string | null;
    avatarColor?: string;
  },
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Browser canvas environment is required for PNG export.'));
      return;
    }

    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      void (async () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width * scale;
          canvas.height = height * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            reject(new Error('Canvas 2D context is unavailable.'));
            return;
          }
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);

          // Explicitly composite circular photo onto canvas for guaranteed cross-browser fidelity
          if (options?.avatarDataUrl && isValidAvatarDataUrl(options.avatarDataUrl)) {
            try {
              const avatarImg = await loadImageAsync(options.avatarDataUrl);
              const ax = 68;
              const ay = 68;
              const size = 76;
              const cx = ax + size / 2;
              const cy = ay + size / 2;
              const r = size / 2;

              ctx.save();
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.closePath();
              ctx.clip();

              const srcW = avatarImg.naturalWidth || avatarImg.width;
              const srcH = avatarImg.naturalHeight || avatarImg.height;
              const side = Math.min(srcW, srcH);
              const sx = Math.floor((srcW - side) / 2);
              const sy = Math.floor((srcH - side) / 2);
              ctx.drawImage(avatarImg, sx, sy, side, side, ax, ay, size, size);
              ctx.restore();

              ctx.save();
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.strokeStyle = `${options.avatarColor ?? DEFAULT_AVATAR_COLOR}99`;
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.restore();
            } catch {
              // Keep SVG rendering if secondary photo compositing fails
            }
          }

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('Failed to encode PNG image.'));
                return;
              }
              resolve(blob);
            },
            'image/png',
            1,
          );
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err instanceof Error ? err : new Error('PNG rendering failed.'));
        }
      })();
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load profile card SVG for PNG conversion.'));
    };

    img.src = url;
  });
}

/**
 * Generates a privacy-respecting plain-text profile summary for clipboard sharing.
 */
export function buildShareableSummaryText(data: ShareableProfileData): string {
  const lines = [`BITYN Profile — ${data.displayName} (@${data.username})`];
  if (data.bio) lines.push(data.bio);
  for (const stat of data.stats) {
    lines.push(`${stat.label}: ${stat.value}`);
  }
  if (data.habitNames.length > 0) {
    lines.push(`Habits: ${data.habitNames.map((h) => h.name).join(', ')}`);
  }
  return lines.join('\n');
}
