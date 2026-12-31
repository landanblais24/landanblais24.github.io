import { TROOP_BY_ID, TROOP_CONFIG, type TroopBonuses } from '../config/troops';
import { canAfford, spend } from './currency';
import type { GameState } from './state';
import { getExtraSlots, getSystemPower } from './upgradeEffects';

/** Troops: recruited and trained with Cash, kept through Rebirths. */

export function getTroopLevel(state: GameState, id: string): number {
  return state.expeditions.troops[id] ?? 0;
}

export function ownsTroop(state: GameState, id: string): boolean {
  return getTroopLevel(state, id) > 0;
}

/** Expeditions that can run at the same time. */
export function getTroopSlots(state: GameState): number {
  return TROOP_CONFIG.baseSlots + getExtraSlots(state, 'troop');
}

export function troopPowerAt(id: string, level: number): number {
  const def = TROOP_BY_ID[id];
  if (!def) return 0;
  return def.power * (1 + TROOP_CONFIG.powerPerLevel * (Math.max(1, level) - 1));
}

export function getTroopPower(state: GameState, id: string): number {
  return troopPowerAt(id, getTroopLevel(state, id));
}

/** Troop bonuses with Drill Sergeant (Upgrade Tree) applied. */
export function getTroopBonuses(state: GameState, id: string): Required<TroopBonuses> {
  const b = TROOP_BY_ID[id]?.bonuses ?? {};
  const power = 1 + getSystemPower(state, 'troops');
  return { loot: (b.loot ?? 0) * power, speed: (b.speed ?? 0) * power, rare: (b.rare ?? 0) * power };
}

/** Cash to go from the current level to the next (the recruit price at level 0). */
export function getTroopCost(id: string, level: number): number {
  const def = TROOP_BY_ID[id];
  if (!def) return Infinity;
  return level === 0 ? def.cost : def.cost * Math.pow(TROOP_CONFIG.trainCostGrowth, level);
}

export type TroopFailure = 'unknown' | 'maxed' | 'funds';

/** Recruits a troop, or trains it one level if already owned. */
export function upgradeTroop(state: GameState, id: string): { ok: true; state: GameState; level: number } | { ok: false; reason: TroopFailure } {
  if (!TROOP_BY_ID[id]) return { ok: false, reason: 'unknown' };
  const level = getTroopLevel(state, id);
  if (level >= TROOP_CONFIG.maxLevel) return { ok: false, reason: 'maxed' };
  const cost = getTroopCost(id, level);
  if (!canAfford(state, 'cash', cost)) return { ok: false, reason: 'funds' };
  const paid = spend(state, 'cash', cost)!;
  return {
    ok: true,
    level: level + 1,
    state: { ...paid, expeditions: { ...paid.expeditions, troops: { ...paid.expeditions.troops, [id]: level + 1 } } },
  };
}

/** Troop ids currently out on an Expedition. */
export function troopsInUse(state: GameState): string[] {
  return Object.values(state.expeditions.runs).map((r) => r.troopId);
}
