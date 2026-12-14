import type { ThemeMode } from '../domain/types';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) {
    return { r: 57, g: 211, b: 83 };
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(baseHex: string, targetHex: string, ratio: number): string {
  const a = hexToRgb(baseHex);
  const b = hexToRgb(targetHex);
  return rgbToHex(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio,
  );
}

/**
 * Generates a 5-level GitHub-style contribution color scale [0..4]
 * anchored to an individual habit's own hex color and current theme.
 */
export function generateHabitColorScale(
  habitHex: string,
  theme: ThemeMode,
): [string, string, string, string, string] {
  if (theme === 'light') {
    const empty = '#EBEDF0';
    return [
      empty,
      mixHex('#FFFFFF', habitHex, 0.32),
      mixHex('#FFFFFF', habitHex, 0.56),
      mixHex('#FFFFFF', habitHex, 0.8),
      mixHex(habitHex, '#0D1117', 0.12),
    ];
  }

  const canvasBase = theme === 'dimmed' ? '#22272E' : '#161B22';
  return [
    canvasBase,
    mixHex(canvasBase, habitHex, 0.3),
    mixHex(canvasBase, habitHex, 0.55),
    mixHex(canvasBase, habitHex, 0.78),
    habitHex,
  ];
}
