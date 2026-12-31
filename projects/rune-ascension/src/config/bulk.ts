import type { StatBonus } from './pets';

/**
 * Rune Bulk Milestones. Reaching a Rune Bulk (the best ever reached counts,
 * so a reset never takes one away) permanently grants its multipliers through
 * the "Bulk Milestones" source of the multiplier table, pays its Gems once,
 * raises the altar's aura tier, and can open Upgrade Tree nodes (minBulk).
 *
 * Add, remove or retune entries freely: everything reads this list.
 */

export interface BulkMilestone {
  at: bigint;
  /** Permanent multipliers once reached. */
  bonus: StatBonus;
  /** Gems paid once, the first time it is reached. */
  gems: number;
  /** Altar aura tier shown from this milestone on (visual only). */
  aura: number;
  /** Extra unlock text shown in the list (the unlock itself is enforced where it applies). */
  unlocks?: string;
}

export const BULK_MILESTONES: BulkMilestone[] = [
  { at: 10n, bonus: { runeBulk: 1.1 }, gems: 250, aura: 0 },
  { at: 100n, bonus: { runeBulk: 1.15 }, gems: 1_000, aura: 1 },
  { at: 1_000n, bonus: { runeBulk: 1.2, runeLuck: 1.1 }, gems: 5_000, aura: 1 },
  { at: 10n ** 6n, bonus: { runeBulk: 1.3, runeXp: 1.25 }, gems: 50_000, aura: 2 },
  { at: 10n ** 9n, bonus: { runeBulk: 1.4, runeLuck: 1.25 }, gems: 500_000, aura: 3 },
  { at: 10n ** 12n, bonus: { runeBulk: 1.5, cash: 2 }, gems: 5e6, aura: 4 },
  { at: 10n ** 15n, bonus: { runeBulk: 1.75, runeLuck: 1.5 }, gems: 5e7, aura: 5, unlocks: 'Ultimate Expansion I can be bought' },
  { at: 10n ** 18n, bonus: { runeBulk: 2, runeXp: 2 }, gems: 5e8, aura: 6 },
  { at: 10n ** 21n, bonus: { runeBulk: 2.5, cash: 5 }, gems: 5e9, aura: 7, unlocks: 'Ultimate Expansion II can be bought' },
  { at: 10n ** 24n, bonus: { runeBulk: 3, runeLuck: 2, passiveLuck: 2 }, gems: 5e10, aura: 8 },
];
