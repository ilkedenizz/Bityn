import { Capacitor } from '@capacitor/core';

export type RuntimePlatform = 'android' | 'ios' | 'web';

/**
 * Returns true only when BITYN is running inside a native Capacitor container
 * (Android or iOS). Always returns false on web browsers and Node test runners.
 */
export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns the active runtime platform ('android' | 'ios' | 'web').
 */
export function getRuntimePlatform(): RuntimePlatform {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android' || p === 'ios') return p;
    return 'web';
  } catch {
    return 'web';
  }
}

export function isAndroidNative(): boolean {
  return isNativePlatform() && getRuntimePlatform() === 'android';
}
