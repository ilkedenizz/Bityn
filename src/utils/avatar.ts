export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_AVATAR_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

/** Maximum raw uploaded file size before local compression (5 MB). */
export const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Maximum stored/imported data URL string length (~260 KB binary). */
export const MAX_AVATAR_DATA_URL_LENGTH = 350_000;

/** Square pixel dimensions used when resizing profile photos locally. */
export const AVATAR_TARGET_SIZE = 256;

const AVATAR_DATA_URL_PATTERN =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export interface AvatarFileLike {
  name?: string;
  type: string;
  size: number;
}

export type AvatarValidationResult =
  | { valid: true }
  | { valid: false; error: string };

export interface ProcessedAvatarResult {
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
  mimeType: string;
}

/**
 * Validates file type (JPG, JPEG, PNG, WebP) and raw file size before reading.
 */
export function validateAvatarFile(file: AvatarFileLike): AvatarValidationResult {
  const normalizedType = file.type.trim().toLowerCase();
  const normalizedName = (file.name ?? '').trim().toLowerCase();

  const hasValidMime =
    normalizedType === 'image/jpeg' ||
    normalizedType === 'image/jpg' ||
    normalizedType === 'image/png' ||
    normalizedType === 'image/webp';

  const hasValidExt = ALLOWED_AVATAR_EXTENSIONS.some((ext) =>
    normalizedName.endsWith(ext),
  );

  // Reject if MIME is present and unsupported, or if neither MIME nor extension matches
  if (normalizedType && !hasValidMime) {
    return {
      valid: false,
      error: 'Unsupported file format. Please choose a JPG, JPEG, PNG, or WebP image.',
    };
  }
  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported file format. Please choose a JPG, JPEG, PNG, or WebP image.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file is empty.',
    };
  }

  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'Image is too large. Please select a photo under 5 MB.',
    };
  }

  return { valid: true };
}

/**
 * Strictly validates a persisted or imported avatar data URL.
 * Rejects SVG, HTML, external URLs, and oversized payloads.
 */
export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  return AVATAR_DATA_URL_PATTERN.test(value);
}

/**
 * Estimates decoded byte size of a base64 data URL.
 */
export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Validates, center-crops to a square, resizes to max 256x256, and compresses
 * a user-selected profile photo completely locally inside the browser.
 */
export async function processAvatarFile(
  file: File,
  targetSize: number = AVATAR_TARGET_SIZE,
): Promise<ProcessedAvatarResult> {
  const check = validateAvatarFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Browser canvas is required to process profile photos.');
  }

  const sourceDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(sourceDataUrl);

  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Invalid image dimensions.');
  }

  // Center-crop square region so circular avatar framing stays balanced
  const cropSide = Math.min(srcWidth, srcHeight);
  const sx = Math.floor((srcWidth - cropSide) / 2);
  const sy = Math.floor((srcHeight - cropSide) / 2);
  const outSize = Math.min(targetSize, cropSide);

  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, outSize, outSize);

  // Prefer WebP for crisp small payloads, falling back to JPEG if browser cannot encode WebP
  const tryEncode = (mime: 'image/webp' | 'image/jpeg', quality: number): string => {
    const encoded = canvas.toDataURL(mime, quality);
    if (encoded.startsWith(`data:${mime};base64,`)) {
      return encoded;
    }
    return canvas.toDataURL('image/jpeg', quality);
  };

  let dataUrl = tryEncode('image/webp', 0.86);
  if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
    dataUrl = tryEncode('image/webp', 0.72);
  }
  if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
    dataUrl = tryEncode('image/jpeg', 0.68);
  }
  if (!isValidAvatarDataUrl(dataUrl)) {
    throw new Error('Compressed image exceeded safe storage limits. Please try a smaller photo.');
  }

  const mimeMatch = /^data:(image\/[a-z]+);base64,/.exec(dataUrl);
  return {
    dataUrl,
    width: outSize,
    height: outSize,
    byteSize: estimateDataUrlByteSize(dataUrl),
    mimeType: mimeMatch?.[1] ?? 'image/jpeg',
  };
}
