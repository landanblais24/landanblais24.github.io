import type { CSSProperties, ReactNode } from 'react';

interface ProgressBarProps {
  /** 0..1 */
  value: number;
  color?: string;
  color2?: string;
  label?: ReactNode;
  height?: number;
  /** Disable the width transition (for bars that wrap around, like timers). */
  instant?: boolean;
}

export function ProgressBar({ value, color = '#38bdf8', color2 = '#a78bfa', label, height = 14, instant }: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, value * 100));
  return (
    <div
      className="progress"
      style={{ '--bar-a': color, '--bar-b': color2, height } as CSSProperties}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className={`progress__fill ${instant ? 'progress__fill--instant' : ''}`} style={{ width: `${pct}%` }} />
      {label && <div className="progress__label">{label}</div>}
    </div>
  );
}
