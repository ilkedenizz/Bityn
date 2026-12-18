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
    return { r: 52, g: 211, b: 153 };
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
 * Generates a 5-level contribution color scale [0..4]
 * anchored to an individual habit's own hex color and current theme.
 */
export function generateHabitColorScale(
  habitHex: string,
  theme: ThemeMode,
): [string, string, string, string, string] {
  if (theme === 'light') {
    const empty = '#ECE8DF';
    return [
      empty,
      mixHex('#FDFCFA', habitHex, 0.34),
      mixHex('#FDFCFA', habitHex, 0.56),
      mixHex('#FDFCFA', habitHex, 0.78),
      mixHex(habitHex, '#1A1D2A', 0.14),
    ];
  }

  // Soft Midnight Slate empty cell with smooth luminous progression
  const emptyBase = '#22273B';
  return [
    emptyBase,
    mixHex(emptyBase, habitHex, 0.3),
    mixHex(emptyBase, habitHex, 0.54),
    mixHex(emptyBase, habitHex, 0.78),
    habitHex,
  ];
}
