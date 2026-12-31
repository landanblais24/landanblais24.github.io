import type { Rng } from './rng';
import { approxNumber, mulFloor } from './bigNum';

/**
 * Sampling for bulk Rune openings. Opening n Runes one by one would take n
 * random draws, which is impossible for n = 10^19. Instead the number of
 * copies of each Rune is drawn directly from the distribution it follows.
 *
 * Multinomial: the counts of k Runes with chances p1..pk in n openings are
 * drawn as a chain of binomials: count_i ~ Binomial(n_left, p_i / p_left).
 * This is an exact decomposition of the multinomial distribution.
 *
 * Binomial(n, p), with p <= 1/2 (otherwise n - Binomial(n, 1 - p)):
 *  - mean n*p < INVERSION_LIMIT: exact inversion of the cumulative distribution
 *    (BINV). It needs about mean+1 random draws and works for any n, so a
 *    1-in-10^21 Rune opened 10^19 times is still drawn with its true odds.
 *  - otherwise: normal approximation N(np, np(1-p)) rounded to a whole count.
 *    With mean >= 100 and p <= 1/2 the error in any probability is well under 1%
 *    (Berry-Esseen bound), far below anything visible in play. The mean is
 *    computed exactly with bigints; only the random deviation (at most a few
 *    standard deviations) passes through a float.
 */

const INVERSION_LIMIT = 100;

/** Standard normal draw (Box-Muller). */
function normal(rng: Rng): number {
  // Clamp instead of re-drawing, so a degenerate generator (always 0) cannot loop forever.
  const u = Math.max(rng(), Number.EPSILON);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Exact Binomial(n, p) by CDF inversion, for small n*p. n may be any size. */
function binomialInversion(n: number, p: number, rng: Rng): number {
  const q = 1 - p;
  const s = p / q;
  const a = (n + 1) * s;
  let r = Math.exp(n * Math.log1p(-p));
  let u = rng();
  let x = 0;
  // Stop far past the mean: the remaining probability is negligible (and guards float drift).
  const limit = Math.min(n, 20 * (n * p + 10));
  while (u > r && x < limit) {
    u -= r;
    x += 1;
    r *= a / x - s;
  }
  return x;
}

/** Number of successes in n independent trials with chance p each. */
export function sampleBinomial(n: bigint, p: number, rng: Rng): bigint {
  if (n <= 0n || !(p > 0)) return 0n;
  if (p >= 1) return n;
  if (p > 0.5) return n - sampleBinomial(n, 1 - p, rng);
  const nf = approxNumber(n);
  const mean = nf * p;
  if (mean < INVERSION_LIMIT) return BigInt(binomialInversion(nf, p, rng));
  // Exact mean as a whole part plus a fraction; the deviation is a float of a few standard deviations.
  const whole = mulFloor(n, p);
  const SHIFT = 1n << 24n;
  const fraction = Number(mulFloor(n * SHIFT, p) - whole * SHIFT) / Number(SHIFT);
  const sd = Math.sqrt(mean * (1 - p));
  const deviation = BigInt(Math.round(fraction + sd * normal(rng)));
  const x = whole + deviation;
  return x < 0n ? 0n : x > n ? n : x;
}

/**
 * Splits n openings among outcomes with the given chances (summing to 1).
 * Returns one count per chance, adding up to exactly n.
 */
export function sampleMultinomial(n: bigint, chances: number[], rng: Rng): bigint[] {
  const counts = chances.map(() => 0n);
  if (n <= 0n || chances.length === 0) return counts;
  // Rarest first: their conditional chances stay tiny, which keeps the cheap exact path in use.
  const order = chances.map((_, i) => i).sort((a, b) => chances[a] - chances[b]);
  let left = n;
  let mass = chances.reduce((a, b) => a + Math.max(0, b), 0);
  for (let k = 0; k < order.length - 1 && left > 0n; k++) {
    const i = order[k];
    const p = Math.max(0, chances[i]);
    const conditional = mass > 0 ? Math.min(1, p / mass) : 0;
    const x = sampleBinomial(left, conditional, rng);
    counts[i] = x;
    left -= x;
    mass -= p;
  }
  // The most likely outcome takes everything left, so the counts always add up to n.
  counts[order[order.length - 1]] += left;
  return counts;
}
