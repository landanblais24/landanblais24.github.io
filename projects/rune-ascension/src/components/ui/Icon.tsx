import type { CSSProperties } from 'react';

interface IconDef {
  d?: string;
  circles?: [number, number, number][];
  /** Softly fill the closed shape with the icon colour. */
  filled?: boolean;
}

const ICONS = {
  home: { d: 'M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  cash: {
    circles: [[12, 12, 9.5]],
    d: 'M15 8.6c-.6-1-1.7-1.6-3-1.6-1.7 0-3 .9-3 2.3 0 3 6 1.6 6 4.6 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.6-3.2-1.6M12 5.2v1.8M12 17v1.8',
    filled: true,
  },
  gem: { d: 'M6.5 3h11l4.5 6-10 12L2 9zM2 9h20M12 21 7.5 9 10 3M12 21l4.5-12L14 3', filled: true },
  shard: { d: 'M12 2l5 6.5L12 22 7 8.5zM7 8.5h10M12 2v20', filled: true },
  rebirth: { d: 'M20 11a8 8 0 0 0-14.6-4.4M4 3.5v4h4M4 13a8 8 0 0 0 14.6 4.4M20 20.5v-4h-4' },
  prestige: { d: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z', filled: true },
  ultra: { d: 'M3.5 19h17M4.5 16 3 7l5 4 4-7 4 7 5-4-1.5 9z', filled: true },
  rune: { d: 'M12 2 21 7v10l-9 5-9-5V7zM12 6.5v11M8.5 9.5 12 12l3.5-2.5M9.5 16.5 12 14.5l2.5 2', filled: true },
  tree: {
    d: 'M12 7v2.5M10.2 13.8 6.8 16.8M13.8 13.8l3.4 3',
    circles: [
      [12, 4.5, 2.5],
      [12, 12, 2.5],
      [5, 19, 2.5],
      [19, 19, 2.5],
    ],
  },
  paw: {
    d: 'M12 12c-3 0-6 3.5-6 6 0 1.7 1.3 2.5 3 2.5 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.7 0 3-.8 3-2.5 0-2.5-3-6-6-6z',
    circles: [
      [5.5, 10, 1.8],
      [9.5, 5.5, 1.8],
      [14.5, 5.5, 1.8],
      [18.5, 10, 1.8],
    ],
    filled: true,
  },
  necklace: { circles: [[12, 17, 3.5]], d: 'M4 3c1 7 4 10 8 10.5S19 10 20 3', filled: true },
  ring: { circles: [[12, 15, 6]], d: 'M9.5 9.3 8 5.8 10 3h4l2 2.8-1.5 3.5', filled: false },
  passive: { d: 'M13 2 4 14h7l-1 8 9-12h-7z', filled: true },
  compass: { circles: [[12, 12, 9.5]], d: 'M15.5 8.5l-2 5-5 2 2-5z', filled: false },
  shop: { d: 'M5 8h14l-1.2 13H6.2zM9 8V6.5a3 3 0 0 1 6 0V8', filled: true },
  stats: { d: 'M5 20v-7M10 20V5M15 20v-9M20 20V8M3 21h18' },
  settings: {
    circles: [
      [12, 12, 3],
      [12, 12, 7],
    ],
    d: 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  },
  lock: { d: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3M12 15v2' },
  save: { d: 'M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7' },
  download: { d: 'M12 3v12M7 10l5 5 5-5M4 21h16' },
  upload: { d: 'M12 15V3M7 8l5-5 5 5M4 21h16' },
  copy: { d: 'M10 8h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM16 8V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4' },
  volume: { d: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12' },
  mute: { d: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6' },
  clock: { circles: [[12, 12, 9.5]], d: 'M12 7v5l3.5 2' },
  sparkle: { d: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z', filled: true },
  trash: { d: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6' },
  close: { d: 'M6 6l12 12M18 6 6 18' },
  moon: { d: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z', filled: true },
  chevron: { d: 'M9 5l7 7-7 7' },
  check: { d: 'M4 12.5 9.5 18 20 6' },
  clover: { d: 'M12 12C9 9 7.5 4 10 3.2S12 5 12 7c0-2 0-4.6 2-3.8S15 9 12 12zM12 12c3-3 8-4.5 8.8-2S19 12 17 12c2 0 4.6 0 3.8 2S15 15 12 12zM12 12c-3 3-8 4.5-8.8 2S5 12 7 12c-2 0-4.6 0-3.8-2S9 9 12 12zM12 12c1 3 1.5 6 4 9', filled: true },
  repeat: { d: 'M17 2.5 20.5 6 17 9.5M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5M7 21.5 3.5 18 7 14.5M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5' },
  gauge: { d: 'M4.2 18A9 9 0 1 1 19.8 18zM12 13l4-5', filled: true },
  book: { d: 'M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20M8 7h8', filled: true },
  layers: { d: 'M12 3 2 8.5l10 5.5 10-5.5zM2 13l10 5.5L22 13M2 17.5 12 23l10-5.5', filled: true },
  eye: { circles: [[12, 12, 3]], d: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', filled: true },
  heart: { d: 'M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 15 12 20.5 12 20.5z', filled: true },
  percent: { circles: [[7, 7, 2.5], [17, 17, 2.5]], d: 'M19 5 5 19' },
  flag: { d: 'M5 21V4M5 4h12l-2.5 4.5L17 13H5', filled: true },
  shield: { d: 'M12 2.5 20 6v6c0 5-3.5 8.5-8 9.5-4.5-1-8-4.5-8-9.5V6z', filled: true },
  sword: { d: 'M14.5 3H21v6.5L10 20.5 3.5 14zM7 17l-3.5 3.5M5.5 12.5l6 6M2.5 21.5l1-1', filled: true },
  trophy: { d: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10M12 14v4M8 21h8M9.5 18h5v3h-5z', filled: true },
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}

export function Icon({ name, size = 22, className, style, strokeWidth = 2 }: IconProps) {
  const def: IconDef = ICONS[name];
  const fill = def.filled ? 'currentColor' : 'none';
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {def.circles?.map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill={fill} fillOpacity={0.18} />
      ))}
      {def.d && <path d={def.d} fill={fill} fillOpacity={0.18} />}
    </svg>
  );
}
