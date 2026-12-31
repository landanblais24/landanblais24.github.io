import { ECONOMY } from '../config/economy';
import { UPGRADE_BY_ID, UPGRADE_NODES, type FeatureFlag, type SlotKind, type StatCurve, type UpgradeEffect } from '../config/upgrades';
import { fixed, FIXED_ONE, fixedMul, fixedPow, type Fixed } from '../utils/bigNum';
import type { Contribution, MultiplierStat } from './multipliers';
import { getPerkOfflineMs, getUltraSlots } from './prestigeEffects';
import type { GameState } from './state';

/**
 * Low-level Upgrade Tree effects read by other systems (multipliers, offline
 * time, rebirth, runes). Depends only on config and state to avoid cycles.
 */

export function getUpgradeLevel(state: GameState, id: string): number {
  return state.upgrades[id] ?? 0;
}

/** Multiplier value of a stat or curve effect at a given level. */
export function statEffectValue(effect: Extract<UpgradeEffect, { kind: 'stat' | 'curve' }>, level: number): number {
  if (effect.kind === 'curve') return curveValue(effect.curve, level);
  return effect.mode === 'add' ? 1 + effect.perLevel * level : Math.pow(effect.perLevel, level);
}

function curveParts(curve: StatCurve, level: number) {
  const L = Math.max(0, Math.floor(level));
  return {
    additive: 1 + curve.addPerLevel * Math.min(L, curve.addLevels),
    multLevels: Math.max(0, L - curve.addLevels),
    milestones: curve.milestoneEvery && curve.milestoneMult ? Math.floor(L / curve.milestoneEvery) : 0,
  };
}

/** Float value of a long curve (multiplier table, display). */
export function curveValue(curve: StatCurve, level: number): number {
  const p = curveParts(curve, level);
  return p.additive * Math.pow(curve.multPerLevel, p.multLevels) * Math.pow(curve.milestoneMult ?? 1, p.milestones);
}

/** Exact fixed-point value of a long curve: no float rounding however many levels are stacked. */
export function curveFixed(curve: StatCurve, level: number): Fixed {
  const p = curveParts(curve, level);
  let value = fixed(p.additive);
  value = fixedMul(value, fixedPow(fixed(curve.multPerLevel), p.multLevels));
  if (p.milestones > 0) value = fixedMul(value, fixedPow(fixed(curve.milestoneMult ?? 1), p.milestones));
  return value;
}

/** Exact (fixed-point) Upgrade Tree multipliers for the stats that need more digits than a float (Rune Bulk). */
export function upgradeExactContribution(state: GameState): Partial<Record<MultiplierStat, Fixed>> {
  const out: Partial<Record<MultiplierStat, Fixed>> = {};
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level <= 0) continue;
    const e = node.effect;
    if (e.kind === 'curve') out[e.stat] = fixedMul(out[e.stat] ?? FIXED_ONE, curveFixed(e.curve, level));
    else if (e.kind === 'stat') out[e.stat] = fixedMul(out[e.stat] ?? FIXED_ONE, fixed(statEffectValue(e, level)));
  }
  return out;
}

/** The Upgrade Tree's contribution to the multiplier table. */
export function upgradeContribution(state: GameState): Contribution {
  const out: Contribution = {};
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level <= 0) continue;
    const effect = node.effect;
    if (effect.kind === 'stat' || effect.kind === 'curve') {
      out[effect.stat] = (out[effect.stat] ?? 1) * statEffectValue(effect, level);
    } else if (effect.kind === 'gemsPerRebirth') {
      out.gems = (out.gems ?? 1) * (1 + effect.perLevel * level * Math.log10(1 + state.progression.rebirths));
    }
  }
  return out;
}

/** Feature flags come from the save's unlock list or from owned flag upgrades. */
export function hasFeature(state: GameState, flag: FeatureFlag): boolean {
  if (state.unlocks.includes(flag)) return true;
  return UPGRADE_NODES.some((n) => n.effect.kind === 'flag' && n.effect.flag === flag && getUpgradeLevel(state, n.id) > 0);
}

function sumEffect(state: GameState, kind: 'offlineCap' | 'headStart'): number {
  let total = 0;
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level <= 0) continue;
    if (kind === 'offlineCap' && node.effect.kind === 'offlineCap') total += node.effect.perLevelMs * level;
    if (kind === 'headStart' && node.effect.kind === 'headStart') total += node.effect.perLevel * level;
  }
  return total;
}

/** Maximum time credited while away: 3h 40m plus Upgrade Tree and Prestige Perk bonuses. */
export function getMaxOfflineMs(state: GameState): number {
  return ECONOMY.offline.maxOfflineMs + sumEffect(state, 'offlineCap') + getPerkOfflineMs(state);
}

/** Fraction of the Rebirth cost kept as starting Cash after rebirthing. */
export function getHeadStartFraction(state: GameState): number {
  return sumEffect(state, 'headStart');
}

/** Multiplier applied to Rebirth costs (1 = no discount). */
export function getRebirthCostFactor(state: GameState): number {
  let factor = 1;
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level > 0 && node.effect.kind === 'rebirthDiscount') factor *= Math.pow(1 - node.effect.perLevel, level);
  }
  return factor;
}

/** Extra equipment/troop slots from the tree and Ultra Prestige milestones (read by Phase 4/5 systems). */
export function getExtraSlots(state: GameState, slot: SlotKind): number {
  let total = getUltraSlots(state, slot);
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level > 0 && node.effect.kind === 'slot' && node.effect.slot === slot) total += node.effect.perLevel * level;
  }
  return total;
}

/** Validates upgrade levels from a save: unknown ids dropped, levels clamped to [0, max]. */
export function sanitizeUpgrades(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const node = UPGRADE_BY_ID[id];
    if (!node || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const level = Math.min(node.maxLevel, Math.max(0, Math.floor(value)));
    if (level > 0) out[id] = level;
  }
  return out;
}

/** Bonus fraction from "systemPower" upgrades, e.g. 0.3 = +30% to that system's bonuses. */
export function getSystemPower(state: GameState, system: 'equipment' | 'troops' | 'passives' | 'expeditionRare'): number {
  let total = 0;
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    if (level > 0 && node.effect.kind === 'systemPower' && node.effect.system === system) total += node.effect.perLevel * level;
  }
  return total;
}

/** A Rune Expansion node is owned (its Runes are in the drop pool). */
export function hasExpansion(state: GameState, id: string): boolean {
  return getUpgradeLevel(state, id) > 0;
}
