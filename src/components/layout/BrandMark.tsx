export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="8"
        fill="var(--accent-primary)"
      />
      {/* 3x3 refined studio contribution matrix forming an abstract B */}
      <rect x="6.5" y="6.5" width="3.8" height="3.8" rx="1.2" fill="#FFFFFF" />
      <rect x="12.1" y="6.5" width="3.8" height="3.8" rx="1.2" fill="#D5CEFF" />
      <rect x="17.7" y="6.5" width="3.8" height="3.8" rx="1.2" fill="#9A8EFF" opacity="0.6" />

      <rect x="6.5" y="12.1" width="3.8" height="3.8" rx="1.2" fill="#FFFFFF" />
      <rect x="12.1" y="12.1" width="3.8" height="3.8" rx="1.2" fill="#FFFFFF" />
      <rect x="17.7" y="12.1" width="3.8" height="3.8" rx="1.2" fill="#6EE7B7" />

      <rect x="6.5" y="17.7" width="3.8" height="3.8" rx="1.2" fill="#D5CEFF" />
      <rect x="12.1" y="17.7" width="3.8" height="3.8" rx="1.2" fill="#6EE7B7" opacity="0.75" />
      <rect x="17.7" y="17.7" width="3.8" height="3.8" rx="1.2" fill="#34D399" />
    </svg>
  );
}
