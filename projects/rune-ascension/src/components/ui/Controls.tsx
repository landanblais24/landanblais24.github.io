import type { CSSProperties } from 'react';
import { playSfx } from '../../utils/audio';

interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}

export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'toggle--on' : ''}`}
      onClick={() => {
        playSfx('click');
        onChange(!checked);
      }}
    >
      <span className="toggle__knob" />
    </button>
  );
}

interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  label: string;
  disabled?: boolean;
}

/** 0..1 slider displayed as a percentage. */
export function Slider({ value, onChange, label, disabled }: SliderProps) {
  const pct = Math.round(value * 100);
  return (
    <div className="slider">
      <input
        type="range"
        min={0}
        max={100}
        value={pct}
        disabled={disabled}
        aria-label={label}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={() => playSfx('click')}
      />
      <span className="slider__value">{pct}%</span>
    </div>
  );
}

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}

export function Segmented<T extends string>({ value, options, onChange, label }: SegmentedProps<T>) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={`segmented__option ${option.value === value ? 'segmented__option--active' : ''}`}
          onClick={() => {
            playSfx('click');
            onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
