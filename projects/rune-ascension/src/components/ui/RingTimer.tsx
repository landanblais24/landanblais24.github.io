import { useId, type ReactNode } from 'react';

interface RingTimerProps {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  color2?: string;
  children?: ReactNode;
}

/** Circular progress used for countdowns such as the Gem timer. */
export function RingTimer({ value, size = 150, stroke = 12, color = '#38bdf8', color2 = '#c084fc', children }: RingTimerProps) {
  const id = useId();
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={color} />
            <stop offset="1" stopColor={color2} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring__track" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring__value"
        />
      </svg>
      <div className="ring__content">{children}</div>
    </div>
  );
}
