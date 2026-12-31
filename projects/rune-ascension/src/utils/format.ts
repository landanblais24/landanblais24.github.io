import type { NumberFormat } from '../systems/state';

/**
 * The one number formatter used across the game. Accepts floats (Cash, Gems,
 * multipliers) and bigints (Rune Bulk, Runes opened, copies found).
 * Formats: suffix (1.23Qa), scientific (1.23e15), engineering (1.23e15 in groups
 * of three) and full (every digit: 1,234,000,000,000,000).
 */

const SHORT_SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc', 'Vg', 'UVg', 'DVg', 'TVg', 'QaVg', 'QiVg', 'SxVg', 'SpVg', 'OcVg', 'NoVg', 'Tg'];

/** Suffix for the n-th group of 1000. Past the named list it continues aa, ab, ac ... */
export function suffixFor(group: number): string {
  if (group < SHORT_SUFFIXES.length) return SHORT_SUFFIXES[group];
  const index = group - SHORT_SUFFIXES.length;
  const first = String.fromCharCode(97 + Math.floor(index / 26) % 26);
  const second = String.fromCharCode(97 + (index % 26));
  return first + second;
}

function trimDecimals(value: number, digits: number): string {
  const text = value.toFixed(digits);
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

/** 3 significant figures: 1.23, 12.3, 123. */
function threeSig(value: number): string {
  if (value >= 100) return trimDecimals(value, 0);
  if (value >= 10) return trimDecimals(value, 1);
  return trimDecimals(value, 2);
}

/** 1234567 -> "1,234,567". */
function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Formats a bigint from its decimal digits, so nothing is rounded through a float. */
function formatBig(value: bigint, format: NumberFormat): string {
  const sign = value < 0n ? '-' : '';
  const digits = (value < 0n ? -value : value).toString();
  if (digits.length <= 3) return sign + digits;
  if (format === 'full') return sign + groupDigits(digits);
  const exponent = digits.length - 1;
  // Truncate (not round) to three significant digits: the shown value never exceeds the real one.
  const lead = (whole: number) => {
    const head = digits.slice(0, whole);
    const tail = digits.slice(whole, 3).replace(/0+$/, '');
    return tail ? `${head}.${tail}` : head;
  };
  if (format === 'scientific') return `${sign}${lead(1)}e${exponent}`;
  const group = Math.floor(exponent / 3);
  const whole = exponent - group * 3 + 1;
  if (format === 'engineering') return `${sign}${lead(whole)}e${group * 3}`;
  return `${sign}${lead(whole)}${suffixFor(group)}`;
}

export function formatNumber(value: number | bigint, format: NumberFormat = 'suffix'): string {
  if (typeof value === 'bigint') return formatBig(value, format);
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs < 1000) {
    if (abs === 0) return '0';
    if (abs < 10 && abs % 1 !== 0) return sign + trimDecimals(abs, 2);
    if (abs < 100 && abs % 1 !== 0) return sign + trimDecimals(abs, 1);
    return sign + Math.floor(abs).toString();
  }

  // Every digit of the float's integer part (exact: a float >= 2^53 is a whole number).
  if (format === 'full') return sign + groupDigits(BigInt(Math.floor(abs)).toString());

  const exponent = Math.floor(Math.log10(abs));

  if (format === 'scientific') {
    const mantissa = abs / Math.pow(10, exponent);
    return `${sign}${mantissa.toFixed(2)}e${exponent}`;
  }

  // Suffix and engineering both group by thousands.
  let group = Math.floor(exponent / 3);
  let scaled = abs / Math.pow(1000, group);
  // Rounding can push 999.95 up to "1000"; move to the next group instead.
  if (Number(threeSig(scaled)) >= 1000) {
    group += 1;
    scaled /= 1000;
  }
  if (format === 'engineering') return `${sign}${threeSig(scaled)}e${group * 3}`;
  return `${sign}${threeSig(scaled)}${suffixFor(group)}`;
}

/** Whole-number counts such as Rebirths: exact under a million. */
export function formatCount(value: number | bigint, format: NumberFormat = 'suffix'): string {
  if (typeof value === 'bigint') return value < 1_000_000n && value > -1_000_000n ? groupDigits(value.toString()) : formatNumber(value, format);
  if (Math.abs(value) < 1_000_000) return Math.floor(value).toLocaleString('en-US');
  return formatNumber(value, format);
}

export function formatMultiplier(value: number, format: NumberFormat = 'suffix'): string {
  if (value < 1000) return `x${trimDecimals(value, value < 10 ? 2 : 1)}`;
  return `x${formatNumber(value, format)}`;
}

/** 3h 40m, 5m 03s, 12s. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${hours}h ${pad(minutes)}m`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m`;
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`;
  return `${seconds}s`;
}

/** Countdown style: 00:27 or 1:02:05. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatTimeAgo(ms: number): string {
  if (ms < 5000) return 'just now';
  return `${formatDuration(ms)} ago`;
}
