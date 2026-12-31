import { recordPrestige } from './achievements';
import { ECONOMY } from '../config/economy';
import { PERK_BY_ID, PRESTIGE_CONFIG, PRESTIGE_MILESTONES, ULTRA_CONFIG, ULTRA_MILESTONES, ULTRA_UPGRADE_BY_ID, type PerkDef, type UltraUpgradeDef } from '../config/prestige';
import { grant } from './currency';
import {
  getPerkLevel,
  getPrestigeGainMultiplier,
  getStartRebirths,
  getUltraUpgradeLevel,
  getUnlockPrestiges,
  hasAutoPrestige,
  hasAutoRebirth,
} from './prestigeEffects';
import { grantMilestones } from './rebirth';
import type { GameState } from './state';

export {
  getPerkLevel,
  getPrestigeMultipliers,
  getRuneLevelBonus,
  getStartRebirths,
  getUnlockPrestiges,
  getUnlockRebirths,
  hasAutoPrestige,
  hasAutoRebirth,
  prestigeContribution,
  ultraContribution,
} from './prestigeEffects';

/**
 * Prestige and Ultra Prestige: the two reset layers above Rebirth.
 * See config/prestige.ts for how they differ from Rebirths.
 */

// ---------- Prestige ----------

/** Point multiplier for how long the Prestige has run (game time, offline included). */
export function getPrestigeTimeFactor(timeMs: number): number {
  return Math.sqrt(Math.max(0, timeMs) / 60_000 / PRESTIGE_CONFIG.timeMinutes);
}

/** Points per unit of (Cash / pointsCash) ^ pointsExponent, before rounding. */
function pointScale(state: GameState): number {
  return PRESTIGE_CONFIG.pointsScale * getPrestigeTimeFactor(state.progression.prestigeTimeMs) * (1 + ULTRA_CONFIG.pointsPer * state.progression.ultraPrestiges);
}

/** Prestige Points a Prestige would give after earning `cash` this Prestige, at the state's time and Ultra bonus. */
export function pointsForCash(state: GameState, cash: number): number {
  const { pointsCash, pointsExponent } = PRESTIGE_CONFIG;
  if (!(cash > 0)) return 0;
  return Math.floor(pointScale(state) * Math.pow(cash / pointsCash, pointsExponent));
}

/** Cash this Prestige must earn in total for the next Prestige Point. */
export function cashForNextPoint(state: GameState): number {
  const { pointsCash, pointsExponent } = PRESTIGE_CONFIG;
  const target = getPrestigePointGain(state, true) + 1;
  const scale = pointScale(state);
  // At the very start of a Prestige the time factor is 0: no amount of Cash gives a point yet.
  return scale > 0 ? pointsCash * Math.pow(target / scale, 1 / pointsExponent) : Infinity;
}

/** Prestige Points a Prestige right now would give. With `ignoreRebirths`, as if the Rebirth requirement were met. */
export function getPrestigePointGain(state: GameState, ignoreRebirths = false): number {
  if (!ignoreRebirths && state.progression.rebirths < getPrestigeRequirement(state)) return 0;
  return pointsForCash(state, state.progression.prestigeCash);
}

/** Rebirths needed to Prestige: a set amount that only rises with Ultra Prestiges (not with Prestiges). */
export function getPrestigeRequirement(state: GameState): number {
  return PRESTIGE_CONFIG.minRebirths * Math.pow(PRESTIGE_CONFIG.ultraGrowth, state.progression.ultraPrestiges);
}

/** Prestiges a Prestige would give with `rebirths`: Prestige Gain x (rebirths / requirement) ^ gainExponent, at least 1; 0 below the requirement. */
export function getPrestigeGain(state: GameState, rebirths: number = state.progression.rebirths): number {
  const requirement = getPrestigeRequirement(state);
  if (!(rebirths >= requirement)) return 0;
  return Math.max(1, getPrestigeGainMultiplier(state) * Math.pow(rebirths / requirement, PRESTIGE_CONFIG.gainExponent));
}

/** Rebirths needed for a Prestige to give at least `target` Prestiges. */
export function rebirthsForPrestigeGain(state: GameState, target: number): number {
  const ratio = Math.max(1, target) / getPrestigeGainMultiplier(state);
  return getPrestigeRequirement(state) * Math.max(1, Math.pow(ratio, 1 / PRESTIGE_CONFIG.gainExponent));
}

export function canPrestige(state: GameState): boolean {
  return getPrestigeGain(state) >= 1;
}

export interface PrestigeResult {
  state: GameState;
  /** Prestige count after this Prestige. */
  prestiges: number;
  /** Prestiges gained by this Prestige. */
  gained: number;
  points: number;
  rebirthsSpent: number;
  artifacts: string[];
}

/**
 * Prestiges if the Rebirth requirement is met: gains Prestiges (more the further over it) and this
 * run's Prestige Points, then resets Cash and Rebirths (never Runes).
 */
export function prestige(state: GameState): PrestigeResult | null {
  const gained = getPrestigeGain(state);
  if (gained < 1) return null;
  const points = getPrestigePointGain(state);
  const prestiges = state.progression.prestiges + gained;
  const previousBest = getUnlockPrestiges(state);
  const p = state.progression;

  const next: GameState = {
    ...state,
    currencies: { ...state.currencies, cash: ECONOMY.cash.starting },
    progression: {
      ...p,
      rebirths: getStartRebirths(state),
      bestRebirths: Math.max(p.bestRebirths, p.rebirths),
      prestiges,
      bestPrestiges: Math.max(previousBest, prestiges),
      prestigePoints: p.prestigePoints + points,
      prestigeEarned: p.prestigeEarned + points,
      prestigeCash: 0,
      prestigeTimeMs: 0,
    },
    stats: {
      ...state.stats,
      totalPrestiges: state.stats.totalPrestiges + gained,
      totalPrestigePoints: state.stats.totalPrestigePoints + points,
    },
    records: recordPrestige(state.records, { number: prestiges, ultras: p.ultraPrestiges, points, durationMs: p.prestigeTimeMs, at: state.lastTick }),
  };
  const milestones = grantMilestones(next, PRESTIGE_MILESTONES, previousBest, prestiges);
  return { state: milestones.state, prestiges, gained, points, rebirthsSpent: p.rebirths, artifacts: milestones.artifacts };
}

// ---------- Auto Prestige ----------

/** True while Auto Prestige is owned and switched on: Prestiges then flow in without resets. */
export function isAutoPrestiging(state: GameState): boolean {
  return state.progression.autoPrestige && hasAutoPrestige(state);
}

/** Prestiges per second Auto Prestige adds right now (0 when off or below the Rebirth requirement). */
export function getAutoPrestigeRate(state: GameState): number {
  return isAutoPrestiging(state) ? getPrestigeGain(state) * PRESTIGE_CONFIG.autoPerSecond : 0;
}

/**
 * Auto Prestige for dtMs of game time (online or offline): adds Prestiges at getAutoPrestigeRate without
 * resetting Cash or Rebirths, and pays any Prestige milestones crossed. Prestige Points still come from
 * a manual Prestige only.
 */
export function flowAutoPrestiges(state: GameState, dtMs: number): GameState {
  const gained = getAutoPrestigeRate(state) * (dtMs / 1000);
  if (!(gained > 0)) return state;
  const p = state.progression;
  const previousBest = getUnlockPrestiges(state);
  const prestiges = p.prestiges + gained;
  const next: GameState = {
    ...state,
    progression: { ...p, prestiges, bestPrestiges: Math.max(previousBest, prestiges) },
    stats: { ...state.stats, totalPrestiges: state.stats.totalPrestiges + gained },
  };
  return grantMilestones(next, PRESTIGE_MILESTONES, previousBest, prestiges).state;
}

/** Turns Auto Prestige on or off. Only possible with the Auto Prestige Ultra Upgrade. */
export function setAutoPrestige(state: GameState, on: boolean): GameState {
  if (on && !hasAutoPrestige(state)) return state;
  return { ...state, progression: { ...state.progression, autoPrestige: on } };
}

// ---------- Ultra Prestige ----------

/** Prestiges needed to Ultra Prestige: minPrestiges x (1 + Ultra Prestiges) ^ requirementExponent. */
export function getUltraRequirement(state: GameState): number {
  return ULTRA_CONFIG.minPrestiges * Math.pow(1 + state.progression.ultraPrestiges, ULTRA_CONFIG.requirementExponent);
}

/** Ultra Prestiges an Ultra Prestige would give with `prestiges`: (prestiges / requirement) ^ gainExponent, at least 1; 0 below it. */
export function getUltraGain(state: GameState, prestiges: number = state.progression.prestiges): number {
  const requirement = getUltraRequirement(state);
  if (!(prestiges >= requirement)) return 0;
  return Math.max(1, Math.pow(prestiges / requirement, ULTRA_CONFIG.gainExponent));
}

export function canUltraPrestige(state: GameState): boolean {
  return getUltraGain(state) >= 1;
}

export interface UltraResult {
  state: GameState;
  /** Ultra Prestige count after this one. */
  ultras: number;
  /** Ultra Prestiges gained. */
  gained: number;
  gems: number;
  /** Ultra Points gained. */
  points: number;
  artifacts: string[];
}

/**
 * Ultra Prestiges if the Prestige requirement is met. Resets Cash, Gems, Rebirths, Prestiges and the
 * Prestige multipliers. Keeps the Upgrade Tree, Perks, unspent Prestige Points, equipment, troops and Runes.
 */
export function ultraPrestige(state: GameState): UltraResult | null {
  const gained = getUltraGain(state);
  if (gained < 1) return null;
  const ultras = state.progression.ultraPrestiges + gained;
  const gems = ULTRA_CONFIG.gemsReward * gained;
  const points = ULTRA_CONFIG.pointsReward * gained;
  const p = state.progression;

  let next: GameState = {
    ...state,
    currencies: { ...state.currencies, cash: ECONOMY.cash.starting, gems: 0 },
    progression: {
      ...p,
      rebirths: getStartRebirths(state),
      bestRebirths: Math.max(p.bestRebirths, p.rebirths),
      prestiges: 0,
      bestPrestiges: Math.max(p.bestPrestiges, p.prestiges),
      prestigeEarned: 0,
      prestigeCash: 0,
      prestigeTimeMs: 0,
      ultraPrestiges: ultras,
      ultraPoints: p.ultraPoints + points,
    },
    gemTimer: { progressMs: 0 },
  };
  next = grant(next, 'gems', gems);
  const milestones = grantMilestones(next, ULTRA_MILESTONES, p.ultraPrestiges, ultras);
  return { state: milestones.state, ultras, gained, gems, points, artifacts: milestones.artifacts };
}

// ---------- Prestige Perks ----------

export function getPerkCost(perk: PerkDef, level: number): number {
  return perk.baseCost + perk.costStep * level;
}

export type PerkState = 'maxed' | 'available' | 'locked';

export interface PerkStatus {
  state: PerkState;
  level: number;
  cost: number;
  affordable: boolean;
  prestigesNeeded: number;
}

export function getPerkStatus(state: GameState, perk: PerkDef): PerkStatus {
  const level = getPerkLevel(state, perk.id);
  const prestigesNeeded = Math.max(0, perk.minPrestiges - getUnlockPrestiges(state));
  const cost = level >= perk.maxLevel ? Infinity : getPerkCost(perk, level);
  const perkState: PerkState = level >= perk.maxLevel ? 'maxed' : prestigesNeeded > 0 ? 'locked' : 'available';
  return { state: perkState, level, cost, affordable: perkState === 'available' && state.progression.prestigePoints >= cost, prestigesNeeded };
}

export type PerkFailure = 'unknown' | 'locked' | 'maxed' | 'funds';

export function buyPerk(state: GameState, id: string): { ok: true; state: GameState; level: number } | { ok: false; reason: PerkFailure } {
  const perk = PERK_BY_ID[id];
  if (!perk) return { ok: false, reason: 'unknown' };
  const status = getPerkStatus(state, perk);
  if (status.state !== 'available') return { ok: false, reason: status.state };
  if (state.progression.prestigePoints < status.cost) return { ok: false, reason: 'funds' };
  const level = status.level + 1;
  return {
    ok: true,
    level,
    state: {
      ...state,
      perks: { ...state.perks, [id]: level },
      progression: { ...state.progression, prestigePoints: state.progression.prestigePoints - status.cost },
    },
  };
}

/** Turns Auto Rebirth on or off. Only possible with the Auto Rebirth Perk. */
export function setAutoRebirth(state: GameState, on: boolean): GameState {
  if (on && !hasAutoRebirth(state)) return state;
  return { ...state, progression: { ...state.progression, autoRebirth: on } };
}

// ---------- Ultra Upgrades ----------

export function getUltraUpgradeCost(def: UltraUpgradeDef, level: number): number {
  return def.baseCost + def.costStep * level;
}

export interface UltraUpgradeStatus {
  state: PerkState;
  level: number;
  cost: number;
  affordable: boolean;
  ultrasNeeded: number;
}

export function getUltraUpgradeStatus(state: GameState, def: UltraUpgradeDef): UltraUpgradeStatus {
  const level = getUltraUpgradeLevel(state, def.id);
  const ultrasNeeded = Math.max(0, def.minUltras - state.progression.ultraPrestiges);
  const maxed = level >= def.maxLevel;
  const cost = maxed ? Infinity : getUltraUpgradeCost(def, level);
  const st: PerkState = maxed ? 'maxed' : ultrasNeeded > 0 ? 'locked' : 'available';
  return { state: st, level, cost, affordable: st === 'available' && state.progression.ultraPoints >= cost, ultrasNeeded };
}

/** Buys one level of an Ultra Upgrade with Ultra Points. */
export function buyUltraUpgrade(state: GameState, id: string): { ok: true; state: GameState; level: number } | { ok: false; reason: PerkFailure } {
  const def = ULTRA_UPGRADE_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  const status = getUltraUpgradeStatus(state, def);
  if (status.state !== 'available') return { ok: false, reason: status.state };
  if (state.progression.ultraPoints < status.cost) return { ok: false, reason: 'funds' };
  const level = status.level + 1;
  return {
    ok: true,
    level,
    state: {
      ...state,
      ultraUpgrades: { ...state.ultraUpgrades, [id]: level },
      progression: { ...state.progression, ultraPoints: state.progression.ultraPoints - status.cost },
    },
  };
}
