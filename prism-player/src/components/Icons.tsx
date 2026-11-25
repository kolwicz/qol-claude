// Solid play/pause glyphs (lucide's are outline-only)
export const PlayIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
  </svg>
);
export const PauseIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="5.5" y="4" width="4.5" height="16" rx="1.4" />
    <rect x="14" y="4" width="4.5" height="16" rx="1.4" />
  </svg>
);
export const Logo = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#7cf7ff" />
        <stop offset="0.5" stopColor="#b46bff" />
        <stop offset="1" stopColor="#ff5fa2" />
      </linearGradient>
    </defs>
    <path d="M32 8 L54 48 H10 Z" fill="none" stroke="url(#lg)" strokeWidth="5" strokeLinejoin="round" />
    <path d="M32 8 V48" stroke="url(#lg)" strokeWidth="2.5" opacity="0.6" />
    <path d="M20 56h4M30 56h4M40 56h4" stroke="url(#lg)" strokeWidth="4" strokeLinecap="round" />
  </svg>
);
