import { BULK_MILESTONES, type BulkMilestone } from '../config/bulk';
import { grant } from './currency';
import type { Contribution } from './multipliers';
import type { GameState } from './state';

/**
 * Rune Bulk Milestones (config/bulk.ts). Reached milestones are derived from
 * state.runes.bestBulk, the highest Rune Bulk ever reached, so they are
 * permanent through every reset and need no separate list in the save.
 */

export function reachedBulkMilestones(state: GameState): BulkMilestone[] {
  return BULK_MILESTONES.filter((m) => state.runes.bestBulk >= m.at);
}

export function nextBulkMilestone(state: GameState): BulkMilestone | null {
  return BULK_MILESTONES.find((m) => state.runes.bestBulk < m.at) ?? null;
}

/** Altar aura tier (visual). */
export function getBulkAura(state: GameState): number {
  return reachedBulkMilestones(state).reduce((tier, m) => Math.max(tier, m.aura), 0);
}

/** Multipliers from every reached milestone (the "Bulk Milestones" source). */
export function bulkMilestoneContribution(state: GameState): Contribution {
  const out: Contribution = {};
  for (const m of reachedBulkMilestones(state)) {
    for (const [stat, value] of Object.entries(m.bonus) as [keyof Contribution, number][]) {
      out[stat] = (out[stat] ?? 1) * value;
    }
  }
  return out;
}

/**
 * Records a Rune Bulk the player has reached. Newly passed milestones pay their
 * Gems once (bestBulk only ever rises, so nothing is paid twice).
 */
export function recordBulk(state: GameState, bulk: bigint): { state: GameState; reached: BulkMilestone[] } {
  const previous = state.runes.bestBulk;
  if (bulk <= previous) return { state, reached: [] };
  const reached = BULK_MILESTONES.filter((m) => m.at > previous && m.at <= bulk);
  let next: GameState = { ...state, runes: { ...state.runes, bestBulk: bulk } };
  for (const m of reached) next = grant(next, 'gems', m.gems);
  return { state: next, reached };
}
