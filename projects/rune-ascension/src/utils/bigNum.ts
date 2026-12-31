/**
 * Exact arithmetic for numbers that outgrow Number.MAX_SAFE_INTEGER.
 *
 * - Countable quantities (Rune Bulk, Runes opened, copies found) are `bigint`.
 * - Fractions such as multipliers and drop chances stay float64 values. A float
 *   is exactly mantissa * 2^exponent, so `mulFloor` multiplies a bigint by a
 *   float without ever rounding the big integer through a Number.
 * - `Fixed` is a decimal fixed-point bigint (value * 10^18) for products of
 *   multipliers that must keep more digits than a float holds (Rune Bulk).
 *
 * Saves store bigints as decimal strings (see `parseBig` and save.ts).
 */

export type Fixed = bigint;
export const FIXED_DIGITS = 18;
export const FIXED_ONE: Fixed = 10n ** BigInt(FIXED_DIGITS);

const view = new DataView(new ArrayBuffer(8));

/** Splits a finite float x >= 0 into [mantissa, exponent] with x = mantissa * 2^exponent exactly. */
export function decompose(x: number): [bigint, number] {
  if (!(x > 0)) return [0n, 0];
  if (!Number.isFinite(x)) throw new RangeError('Cannot decompose an infinite value');
  view.setFloat64(0, x);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const exp = (hi >>> 20) & 0x7ff;
  const fraction = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  // Subnormals have no implicit leading 1.
  if (exp === 0) return [fraction, -1074];
  return [fraction | (1n << 52n), exp - 1075];
}

/** floor(n * x), exact, for n >= 0 and a finite float x >= 0. */
export function mulFloor(n: bigint, x: number): bigint {
  if (n <= 0n || !(x > 0)) return 0n;
  const [m, e] = decompose(x);
  return e >= 0 ? (n * m) << BigInt(e) : (n * m) >> BigInt(-e);
}

/** The exact integer part of a float (0 for negative, NaN or infinite input). */
export function floorBig(x: number): bigint {
  if (!(x > 0) || !Number.isFinite(x)) return 0n;
  return BigInt(Math.floor(x));
}

/** Reads a saved big integer: bigint, decimal string or finite number. Negative or invalid values give `fallback`. */
export function parseBig(raw: unknown, fallback: bigint = 0n): bigint {
  let value: bigint | null = null;
  if (typeof raw === 'bigint') value = raw;
  else if (typeof raw === 'string' && /^\d{1,400}$/.test(raw.trim())) value = BigInt(raw.trim());
  else if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) value = floorBig(raw);
  return value !== null && value >= 0n ? value : fallback;
}

export const bigMin = (a: bigint, b: bigint): bigint => (a < b ? a : b);
export const bigMax = (a: bigint, b: bigint): bigint => (a > b ? a : b);

/**
 * Nearest float to a bigint. Only for display, progress bars and comparing
 * against float thresholds: never feed the result back into exact counts.
 */
export function approxNumber(n: bigint): number {
  return Number(n);
}

// ---------- Fixed-point decimals ----------

/** A float as a fixed-point decimal (exact up to the 18th decimal). */
export function fixed(x: number): Fixed {
  return mulFloor(FIXED_ONE, x);
}

export function fixedInt(n: bigint): Fixed {
  return n * FIXED_ONE;
}

export function fixedMul(a: Fixed, b: Fixed): Fixed {
  return (a * b) / FIXED_ONE;
}

/** a ^ k for a whole k >= 0, by repeated squaring. */
export function fixedPow(a: Fixed, k: number): Fixed {
  let result = FIXED_ONE;
  let base = a;
  let e = Math.max(0, Math.floor(k));
  while (e > 0) {
    if (e & 1) result = fixedMul(result, base);
    e = Math.floor(e / 2);
    if (e > 0) base = fixedMul(base, base);
  }
  return result;
}

/** Whole part of a fixed-point value. */
export function fixedFloor(a: Fixed): bigint {
  return a / FIXED_ONE;
}

/** Nearest float, for display only. */
export function fixedToNumber(a: Fixed): number {
  const whole = a / FIXED_ONE;
  const frac = a % FIXED_ONE;
  return Number(whole) + Number(frac) / Number(FIXED_ONE);
}

/** JSON.stringify replacer that writes bigints as decimal strings. */
export function bigintReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}
