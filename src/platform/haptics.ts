import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNativePlatform } from './runtime';

export interface HapticsDriver {
  notification(options: { type: NotificationType }): Promise<void>;
  impact(options: { style: ImpactStyle }): Promise<void>;
}

const defaultDriver: HapticsDriver = {
  notification: (options) => Haptics.notification(options),
  impact: (options) => Haptics.impact(options),
};

export interface HapticsOptions {
  isNative?: boolean;
  driver?: HapticsDriver;
}

function shouldRunHaptics(options?: HapticsOptions): boolean {
  return options?.isNative ?? isNativePlatform();
}

/**
 * Subtle success vibration for habit completion, achievement unlocks,
 * habit creation, or successful backup restore. Strictly no-op on web.
 */
export async function triggerSuccessHaptic(options?: HapticsOptions): Promise<boolean> {
  if (!shouldRunHaptics(options)) return false;
  const driver = options?.driver ?? defaultDriver;
  try {
    await driver.notification({ type: NotificationType.Success });
    return true;
  } catch {
    return false;
  }
}

/**
 * Light tactile impact for reversible actions such as undoing a completion
 * or saving profile updates. Never used on ordinary navigation taps.
 */
export async function triggerLightImpactHaptic(
  options?: HapticsOptions,
): Promise<boolean> {
  if (!shouldRunHaptics(options)) return false;
  const driver = options?.driver ?? defaultDriver;
  try {
    await driver.impact({ style: ImpactStyle.Light });
    return true;
  } catch {
    return false;
  }
}

/**
 * Measured warning feedback for blocked actions (future date, pre-creation date,
 * validation error, denied notification permission). Strictly no-op on web.
 */
export async function triggerWarningHaptic(options?: HapticsOptions): Promise<boolean> {
  if (!shouldRunHaptics(options)) return false;
  const driver = options?.driver ?? defaultDriver;
  try {
    await driver.notification({ type: NotificationType.Warning });
    return true;
  } catch {
    return false;
  }
}

/**
 * Measured error feedback for failed persistence or rejected backup imports.
 * Strictly no-op on web.
 */
export async function triggerErrorHaptic(options?: HapticsOptions): Promise<boolean> {
  if (!shouldRunHaptics(options)) return false;
  const driver = options?.driver ?? defaultDriver;
  try {
    await driver.notification({ type: NotificationType.Error });
    return true;
  } catch {
    return false;
  }
}
