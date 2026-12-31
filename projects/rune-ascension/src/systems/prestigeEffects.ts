import { PERK_BY_ID, PERKS, PRESTIGE_CONFIG, ULTRA_CONFIG, ULTRA_SLOTS, ULTRA_UPGRADE_BY_ID, ULTRA_UPGRADES, type PerkEffect } from '../config/prestige';
import { RESET_LAYER_BONUSES } from '../config/economy';
import { REBIRTH_CONFIG, UPGRADE_NODES, type SlotKind } from '../config/upgrades';
import type { Contribution } from './multipliers';
import type { GameState } from './state';

/**
 * Low-level Prestige, Ultra Prestige and Perk effects read by other systems
 * (multipliers, runes, slots, offline time, rebirth). Depends only on config
 * and state so any system can import it without cycles.
 */

export function getPerkLevel(state: GameState, id: string): number {
  return state.perks[id] ?? 0;
}

function sumPerk<K extends PerkEffect['kind']>(state: GameState, kind: K, read: (effect: Extract<PerkEffect, { kind: K }>) => number): number {
  let total = 0;
  for (const perk of PERKS) {
    const level = getPerkLevel(state, perk.id);
    if (level > 0 && perk.effect.kind === kind) total += read(perk.effect as Extract<PerkEffect, { kind: K }>) * level;
  }
  return total;
}

/** Highest Rebirth count ever reached. Unlocks read this, so a Prestige never re-locks content. */
export function getUnlockRebirths(state: GameState): number {
  return Math.max(state.progression.rebirths, state.progression.bestRebirths);
}

/** Highest Prestige count ever reached (an Ultra Prestige resets the current count, not this). */
export function getUnlockPrestiges(state: GameState): number {
  return Math.max(state.progression.prestiges, state.progression.bestPrestiges);
}

/** Cash multiplier from Rebirths, including the Momentum Perk. */
export function getRebirthCashMultiplier(state: GameState, rebirths: number = state.progression.rebirths): number {
  const power = 1 + sumPerk(state, 'rebirthPower', (e) => e.perLevel);
  return 1 + (Math.pow(1 + Math.max(0, rebirths), RESET_LAYER_BONUSES.rebirth.cashExponent) - 1) * power;
}

/** Rune Bulk multiplier from Rebirths: grows with each power of 10 (Runes give most Rune Bulk). */
export function getRebirthBulkMultiplier(rebirths: number): number {
  return 1 + REBIRTH_CONFIG.bulkPerDecade * Math.log10(1 + Math.max(0, rebirths));
}

/** Prestige multipliers for P Prestige Points earned this Ultra cycle. */
export function getPrestigeMultipliers(earned: number): { cash: number; gems: number; runeXp: number } {
  const base = 1 + Math.max(0, earned);
  return {
    cash: Math.pow(base, PRESTIGE_CONFIG.cashExponent),
    gems: Math.pow(base, PRESTIGE_CONFIG.gemsExponent),
    runeXp: Math.pow(base, PRESTIGE_CONFIG.runeXpExponent),
  };
}

/** Rune Bulk from Prestige counts (this Ultra cycle). */
export function getPrestigeBulkMultiplier(prestiges: number): number {
  return Math.pow(1 + Math.max(0, prestiges), PRESTIGE_CONFIG.bulkExponent);
}

export function prestigeContribution(state: GameState): Contribution {
  return { ...getPrestigeMultipliers(state.progression.prestigeEarned), runeBulk: getPrestigeBulkMultiplier(state.progression.prestiges) };
}

export function ultraContribution(state: GameState): Contribution {
  const n = state.progression.ultraPrestiges;
  return {
    cash: Math.pow(1 + n, ULTRA_CONFIG.cashExponent),
    gems: Math.pow(1 + n, ULTRA_CONFIG.gemsExponent),
    runeLuck: 1 + n * ULTRA_CONFIG.runeLuckPer,
    runeBulk: Math.pow(1 + n, ULTRA_CONFIG.bulkExponent),
    rebirthGain: Math.pow(1 + n, ULTRA_CONFIG.rebirthGainExponent),
  };
}

/** Multiplier of one stat Perk at a level. */
export function perkStatValue(effect: Extract<PerkEffect, { kind: 'stat' }>, level: number): number {
  return effect.mode === 'add' ? 1 + effect.perLevel * level : Math.pow(effect.perLevel, level);
}

export function perkContribution(state: GameState): Contribution {
  const out: Contribution = {};
  for (const perk of PERKS) {
    const level = getPerkLevel(state, perk.id);
    if (level > 0 && perk.effect.kind === 'stat') {
      out[perk.effect.stat] = (out[perk.effect.stat] ?? 1) * perkStatValue(perk.effect, level);
    }
  }
  return out;
}

// ---------- Ultra Upgrades ----------

export function getUltraUpgradeLevel(state: GameState, id: string): number {
  return state.ultraUpgrades[id] ?? 0;
}

/** Multiplier of one stat or Prestige Gain Ultra Upgrade at a level. */
export function ultraUpgradeValue(perLevel: number, level: number): number {
  return Math.pow(perLevel, level);
}

export function ultraUpgradeContribution(state: GameState): Contribution {
  const out: Contribution = {};
  for (const u of ULTRA_UPGRADES) {
    const level = getUltraUpgradeLevel(state, u.id);
    if (level > 0 && u.effect.kind === 'stat') out[u.effect.stat] = (out[u.effect.stat] ?? 1) * ultraUpgradeValue(u.effect.perLevel, level);
  }
  return out;
}

/** Prestige Gain multiplier from Ultra Upgrades. */
export function getPrestigeGainMultiplier(state: GameState): number {
  let mult = 1;
  for (const u of ULTRA_UPGRADES) {
    const level = getUltraUpgradeLevel(state, u.id);
    if (level > 0 && u.effect.kind === 'prestigeGain') mult *= ultraUpgradeValue(u.effect.perLevel, level);
  }
  return mult;
}

export function hasAutoPrestige(state: GameState): boolean {
  return ULTRA_UPGRADES.some((u) => u.effect.kind === 'autoPrestige' && getUltraUpgradeLevel(state, u.id) > 0);
}

/** Validates Ultra Upgrade levels from a save: unknown ids dropped, levels clamped to [0, max]. */
export function sanitizeUltraUpgrades(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const def = ULTRA_UPGRADE_BY_ID[id];
    if (!def || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const level = Math.min(def.maxLevel, Math.max(0, Math.floor(value)));
    if (level > 0) out[id] = level;
  }
  return out;
}

export function hasAutoRebirth(state: GameState): boolean {
  return sumPerk(state, 'autoRebirth', () => 1) > 0;
}

export function getPerkOfflineMs(state: GameState): number {
  return sumPerk(state, 'offlineCap', (e) => e.perLevelMs);
}

export function getStartRebirths(state: GameState): number {
  return Math.floor(sumPerk(state, 'startRebirths', (e) => e.perLevel));
}

/** Extra equipment/troop slots from Ultra Prestige milestones. */
export function getUltraSlots(state: GameState, slot: SlotKind): number {
  return ULTRA_SLOTS.filter((s) => s.slot === slot && state.progression.ultraPrestiges >= s.at).reduce((sum, s) => sum + s.amount, 0);
}

/** Most Ultra slots a slot kind can ever get (for locked-slot previews). */
export function maxUltraSlots(slot: SlotKind): number {
  return ULTRA_SLOTS.filter((s) => s.slot === slot).reduce((sum, s) => sum + s.amount, 0);
}

/** Extra max level for every Rune stat line: Ultra Prestiges plus the Ascendant Carving upgrade. */
export function getRuneLevelBonus(state: GameState): number {
  let bonus = Math.floor(state.progression.ultraPrestiges) * ULTRA_CONFIG.runeLevelsPer;
  for (const node of UPGRADE_NODES) {
    const level = state.upgrades[node.id] ?? 0;
    if (level > 0 && node.effect.kind === 'runeLevels') bonus += node.effect.perLevel * level;
  }
  return bonus;
}

/** Validates Perk levels from a save: unknown ids dropped, levels clamped to [0, max]. */
export function sanitizePerks(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const perk = PERK_BY_ID[id];
    if (!perk || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const level = Math.min(perk.maxLevel, Math.max(0, Math.floor(value)));
    if (level > 0) out[id] = level;
  }
  return out;
}
