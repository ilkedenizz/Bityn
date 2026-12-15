import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultState } from '../domain/constants';
import { IndexedDbStorageAdapter } from '../storage/indexedDbStorage';
import {
  isValidAvatarDataUrl,
  MAX_AVATAR_DATA_URL_LENGTH,
  MAX_AVATAR_UPLOAD_BYTES,
  validateAvatarFile,
} from '../utils/avatar';
import {
  inspectAndValidateBackup,
  mergeBitynStates,
  serializeBackupJson,
} from '../utils/backup';
import { evaluateAchievements } from '../utils/achievements';
import {
  buildShareableProfileData,
  renderProfileCardSvg,
} from '../utils/profileCard';
import { normalizeThemeMode, parseAndValidateImport } from '../utils/validation';

// Valid tiny 1x1 PNG base64 data URL
const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_WEBP_DATA_URL =
  'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

describe('profile photo validation, persistence, backup, and global Dark/Light theme', () => {
  const lsStore = new Map<string, string>();

  beforeEach(() => {
    lsStore.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => lsStore.get(k) ?? null,
        setItem: (k: string, v: string) => {
          lsStore.set(k, v);
        },
        removeItem: (k: string) => {
          lsStore.delete(k);
        },
        clear: () => lsStore.clear(),
      },
      configurable: true,
    });
  });

  it('validates allowed image file types (JPG, JPEG, PNG, WebP) and enforces size limits', () => {
    expect(validateAvatarFile({ name: 'me.jpg', type: 'image/jpeg', size: 120_000 })).toEqual({
      valid: true,
    });
    expect(validateAvatarFile({ name: 'me.jpeg', type: 'image/jpeg', size: 50_000 })).toEqual({
      valid: true,
    });
    expect(validateAvatarFile({ name: 'me.png', type: 'image/png', size: 420_000 })).toEqual({
      valid: true,
    });
    expect(validateAvatarFile({ name: 'me.webp', type: 'image/webp', size: 80_000 })).toEqual({
      valid: true,
    });
    // Extension fallback when OS omits MIME
    expect(validateAvatarFile({ name: 'portrait.WEBP', type: '', size: 10_000 })).toEqual({
      valid: true,
    });

    // Reject unsupported formats
    const gifRes = validateAvatarFile({ name: 'anim.gif', type: 'image/gif', size: 10_000 });
    expect(gifRes.valid).toBe(false);

    const svgRes = validateAvatarFile({ name: 'xss.svg', type: 'image/svg+xml', size: 500 });
    expect(svgRes.valid).toBe(false);

    const pdfRes = validateAvatarFile({ name: 'doc.pdf', type: 'application/pdf', size: 1000 });
    expect(pdfRes.valid).toBe(false);

    // Reject empty and oversized files
    expect(validateAvatarFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid).toBe(
      false,
    );
    expect(
      validateAvatarFile({
        name: 'huge.jpg',
        type: 'image/jpeg',
        size: MAX_AVATAR_UPLOAD_BYTES + 1,
      }).valid,
    ).toBe(false);
  });

  it('strictly validates avatar data URLs and rejects SVG/external/oversized payloads', () => {
    expect(isValidAvatarDataUrl(SAMPLE_PNG_DATA_URL)).toBe(true);
    expect(isValidAvatarDataUrl(SAMPLE_WEBP_DATA_URL)).toBe(true);
    expect(isValidAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(false);
    expect(isValidAvatarDataUrl('https://evil.example/avatar.png')).toBe(false);
    expect(isValidAvatarDataUrl('')).toBe(false);
    expect(isValidAvatarDataUrl(null)).toBe(false);
    expect(
      isValidAvatarDataUrl(`data:image/png;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_LENGTH)}`),
    ).toBe(false);
  });

  it('persists profile photo upload, replacement, and removal across storage reload', async () => {
    const adapter = new IndexedDbStorageAdapter();
    const state = createDefaultState('2026-12-15T10:00:00.000Z');

    // 1. Upload initial photo
    state.profile.avatarDataUrl = SAMPLE_PNG_DATA_URL;
    await adapter.save(state);

    let reloaded = await adapter.load();
    expect(reloaded?.profile.avatarDataUrl).toBe(SAMPLE_PNG_DATA_URL);

    // 2. Replace with new photo
    state.profile.avatarDataUrl = SAMPLE_WEBP_DATA_URL;
    await adapter.save(state);
    reloaded = await adapter.load();
    expect(reloaded?.profile.avatarDataUrl).toBe(SAMPLE_WEBP_DATA_URL);

    // 3. Remove photo -> returns cleanly to undefined (monogram fallback)
    delete state.profile.avatarDataUrl;
    await adapter.save(state);
    reloaded = await adapter.load();
    expect(reloaded?.profile.avatarDataUrl).toBeUndefined();
  });

  it('preserves profile photo across JSON backup export/import and strips unsafe avatar payloads', () => {
    const source = createDefaultState('2026-12-15T10:00:00.000Z');
    source.profile.username = 'photo_builder';
    source.profile.avatarDataUrl = SAMPLE_PNG_DATA_URL;

    const json = serializeBackupJson(source, new Date(2026, 11, 15, 12, 0, 0));
    const envelope = JSON.parse(json);
    expect(envelope.metadata.includesProfilePhoto).toBe(true);

    const inspected = inspectAndValidateBackup(json, '2026-12-15');
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;

    expect(inspected.summary.includesProfilePhoto).toBe(true);
    expect(inspected.state.profile.avatarDataUrl).toBe(SAMPLE_PNG_DATA_URL);

    // Merge behavior: if current user has no photo, merge restores incoming photo
    const emptyCurrent = createDefaultState('2026-12-15T10:00:00.000Z');
    const mergedFromEmpty = mergeBitynStates(emptyCurrent, inspected.state);
    expect(mergedFromEmpty.merged.profile.avatarDataUrl).toBe(SAMPLE_PNG_DATA_URL);

    // If current user already has a photo, merge keeps current user's photo
    const withOwnPhoto = createDefaultState('2026-12-15T10:00:00.000Z');
    withOwnPhoto.profile.avatarDataUrl = SAMPLE_WEBP_DATA_URL;
    const mergedKeepingOwn = mergeBitynStates(withOwnPhoto, inspected.state);
    expect(mergedKeepingOwn.merged.profile.avatarDataUrl).toBe(SAMPLE_WEBP_DATA_URL);

    // Unsafe SVG data URL in a tampered backup is stripped cleanly without crashing import
    const tampered = JSON.parse(json);
    tampered.data.profile.avatarDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
    const sanitized = inspectAndValidateBackup(JSON.stringify(tampered), '2026-12-15');
    expect(sanitized.ok).toBe(true);
    if (!sanitized.ok) return;
    expect(sanitized.summary.includesProfilePhoto).toBe(false);
    expect(sanitized.state.profile.avatarDataUrl).toBeUndefined();
  });

  it('embeds real circular profile photo in shareable profile card SVG and falls back to initials when absent', () => {
    const state = createDefaultState('2026-12-15T10:00:00.000Z');
    state.profile.displayName = 'Ada Lovelace';
    state.profile.username = 'ada';
    state.profile.avatarDataUrl = SAMPLE_PNG_DATA_URL;

    const { evaluated } = evaluateAchievements(state, '2026-12-15');
    const withPhotoData = buildShareableProfileData(state, evaluated, '2026-12-15');
    expect(withPhotoData.avatarDataUrl).toBe(SAMPLE_PNG_DATA_URL);

    const svgWithPhoto = renderProfileCardSvg(withPhotoData);
    expect(svgWithPhoto).toContain('bityn-card-avatar-clip');
    expect(svgWithPhoto).toContain(SAMPLE_PNG_DATA_URL);

    // Remove photo -> circular monogram fallback
    delete state.profile.avatarDataUrl;
    const fallbackData = buildShareableProfileData(state, evaluated, '2026-12-15');
    expect(fallbackData.avatarDataUrl).toBeNull();

    const svgFallback = renderProfileCardSvg(fallbackData);
    expect(svgFallback).not.toContain('bityn-card-avatar-clip');
    expect(svgFallback).toContain('>AL<');
  });

  it('supports Dark/Light global theme persistence and normalizes legacy dimmed theme to dark', async () => {
    expect(normalizeThemeMode('dark')).toBe('dark');
    expect(normalizeThemeMode('light')).toBe('light');
    expect(normalizeThemeMode('dimmed')).toBe('dark');
    expect(normalizeThemeMode('unknown', 'dark')).toBe('dark');

    // Legacy state with theme: 'dimmed' loads cleanly as 'dark'
    const legacyJson = JSON.stringify({
      version: 1,
      profile: {
        username: 'legacy',
        displayName: 'Legacy',
        bio: '',
        joinedAt: '2026-01-01T00:00:00.000Z',
      },
      preferences: {
        theme: 'dimmed',
        graphPalette: 'github',
        weekStartsOn: 1,
        compactMode: false,
      },
      habits: [],
      completions: [],
    });
    const parsedLegacy = parseAndValidateImport(legacyJson);
    expect(parsedLegacy.ok).toBe(true);
    if (!parsedLegacy.ok) return;
    expect(parsedLegacy.state.preferences.theme).toBe('dark');

    // Persisting Light theme survives reload
    const adapter = new IndexedDbStorageAdapter();
    const lightState = createDefaultState('2026-12-15T10:00:00.000Z');
    lightState.preferences.theme = 'light';
    await adapter.save(lightState);

    const reloaded = await adapter.load();
    expect(reloaded?.preferences.theme).toBe('light');
  });
});
