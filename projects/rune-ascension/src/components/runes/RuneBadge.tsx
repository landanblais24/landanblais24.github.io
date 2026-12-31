import { useId } from 'react';
import type { Rarity } from '../../data/rarities';
import { RARITY_INFO } from '../../data/rarities';

interface RuneBadgeProps {
  glyph: string;
  rarity: Rarity;
  size?: number;
  /** Undiscovered runes are drawn as a dark silhouette with a question mark. */
  hidden?: boolean;
  className?: string;
}

/** Hexagonal rune stone: rarity-coloured facets with the rune's glyph carved in the middle. */
export function RuneBadge({ glyph, rarity, size = 56, hidden, className = '' }: RuneBadgeProps) {
  const id = useId();
  const info = RARITY_INFO[rarity];
  const light = hidden ? '#475569' : info.color;
  const dark = hidden ? '#1e293b' : info.glow;
  return (
    <svg
      className={`rune-badge rune-badge--${rarity} ${hidden ? 'rune-badge--hidden' : ''} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <radialGradient id={`${id}-core`} cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#ffffff" stopOpacity={hidden ? 0.05 : 0.35} />
          <stop offset="1" stopColor="#000000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <path d="M32 2 58 17v30L32 62 6 47V17z" fill={`url(#${id}-face)`} />
      <path d="M32 2 58 17 32 32zM6 47l26-15v30z" fill="#ffffff" opacity="0.14" />
      <path d="M32 10 51 21v22L32 54 13 43V21z" fill="#0b0a18" opacity="0.55" />
      <path d="M32 10 51 21v22L32 54 13 43V21z" fill={`url(#${id}-core)`} stroke={light} strokeOpacity="0.6" strokeWidth="1.2" />
      <text
        x="32"
        y="33"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={hidden ? 22 : 24}
        fontWeight="700"
        fill={hidden ? '#64748b' : '#ffffff'}
        className="rune-badge__glyph"
        style={{ filter: hidden ? undefined : `drop-shadow(0 0 4px ${info.color})` }}
      >
        {hidden ? '?' : glyph}
      </text>
    </svg>
  );
}
