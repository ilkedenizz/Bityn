import { useEffect, useState } from 'react';
import { DEFAULT_AVATAR_COLOR } from '../../domain/constants';
import { isValidAvatarDataUrl } from '../../utils/avatar';
import { getProfileInitials } from '../../utils/profileCard';

interface ProfileAvatarProps {
  displayName: string;
  username: string;
  avatarColor?: string;
  avatarDataUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProfileAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-12 w-12 text-base',
  lg: 'h-20 w-20 text-2xl',
  xl: 'h-24 w-24 text-2xl',
};

/**
 * Circular user avatar with real uploaded photo support and automatic
 * monogram fallback when no photo is set or if an image fails to load.
 */
export function ProfileAvatar({
  displayName,
  username,
  avatarColor = DEFAULT_AVATAR_COLOR,
  avatarDataUrl,
  size = 'lg',
  className = '',
}: ProfileAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarDataUrl]);

  const hasPhoto = Boolean(avatarDataUrl && isValidAvatarDataUrl(avatarDataUrl) && !imgFailed);
  const initials = getProfileInitials(displayName, username);
  const sizeClass = SIZE_CLASSES[size];

  if (hasPhoto && avatarDataUrl) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-full border-2 bg-[var(--bg-elevated)] ${sizeClass} ${className}`}
        style={{ borderColor: `${avatarColor}88` }}
      >
        <img
          src={avatarDataUrl}
          alt={`${displayName || username} profile photo`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={`${displayName || username} avatar`}
      className={`flex shrink-0 items-center justify-center rounded-full border-2 font-mono font-bold uppercase select-none ${sizeClass} ${className}`}
      style={{
        borderColor: `${avatarColor}77`,
        backgroundColor: `${avatarColor}1D`,
        color: avatarColor,
      }}
    >
      {initials}
    </div>
  );
}
