/**
 * Applies a luck multiplier to a set of drop chances while keeping them a
 * valid probability distribution. Used by Rune Luck (Rune altars) and
 * Passive Luck (Passive Altar), which stay separate stats.
 *
 * `base[0]` is the common "base" outcome; every other entry is that
 * outcome's chance before luck. Each one is multiplied by `luck` and capped
 * at `cap`; if they would leave the base outcome less than `minBase`, they
 * are scaled down together. The base outcome takes whatever is left, so the
 * result always sums to 1, nothing exceeds `cap`, and nothing is guaranteed.
 */
export function boostChances(base: number[], luck: number, cap: number, minBase: number): number[] {
  if (base.length === 0) return [];
  const factor = Number.isFinite(luck) && luck > 0 ? luck : 1;
  const others = base.slice(1).map((p) => Math.min(cap, Math.max(0, p) * factor));
  const sum = others.reduce((a, b) => a + b, 0);
  const room = 1 - minBase;
  const scale = sum > room ? room / sum : 1;
  const scaled = others.map((p) => p * scale);
  const rest = 1 - scaled.reduce((a, b) => a + b, 0);
  return [Math.max(0, rest), ...scaled];
}
