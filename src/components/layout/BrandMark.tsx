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
        rx="6"
        fill="var(--bg-elevated)"
        stroke="var(--border-default)"
        strokeWidth="1.25"
      />
      {/* 3x3 contribution pixel matrix forming an abstract B */}
      <rect x="6" y="6" width="4" height="4" rx="1" fill="#39D353" />
      <rect x="12" y="6" width="4" height="4" rx="1" fill="#26A641" />
      <rect x="18" y="6" width="4" height="4" rx="1" fill="#0E4429" />

      <rect x="6" y="12" width="4" height="4" rx="1" fill="#39D353" />
      <rect x="12" y="12" width="4" height="4" rx="1" fill="#39D353" />
      <rect x="18" y="12" width="4" height="4" rx="1" fill="#26A641" />

      <rect x="6" y="18" width="4" height="4" rx="1" fill="#26A641" />
      <rect x="12" y="18" width="4" height="4" rx="1" fill="#006D32" />
      <rect x="18" y="18" width="4" height="4" rx="1" fill="#39D353" />
    </svg>
  );
}
