import { ECONOMY } from '../config/economy';
import { REBIRTH_CONFIG, REBIRTH_MILESTONES } from '../config/upgrades';
import type { Milestone } from '../config/prestige';
import { grantArtifact } from './artifacts';
import { grant } from './currency';
import { computeMultipliers, type MultiplierTable } from './multipliers';
import { getHeadStartFraction, getRebirthCostFactor } from './upgradeEffects';
import { hasAutoRebirth } from './prestigeEffects';
import type { GameState } from './state';

export { getRebirthCashMultiplier, getRebirthBulkMultiplier } from './prestigeEffects';

/**
 * Rebirth: once Cash reaches the requirement, Rebirth to gain Rebirths. The further Cash goes
 * over the requirement, the more Rebirths one Rebirth gives (see getRebirthGain), and the
 * Rebirth Gain stat (mostly from Runes) multiplies that. Cash then resets; Runes (levels and
 * XP), Gems, upgrades and unlocked altars are all kept.
 */

/**
 * Cost formula shared by all three reset layers, for purchase number n+1:
 *   base * growth^(n^power) * accel^(n(n-1)/2)
 * power < 1 makes the steps shrink slowly (later purchases come faster as multipliers stack,
 * which is what Buy Max is for); accel > 1 makes them steeper instead.
 */
export function layerCost(base: number, growth: number, accel: number, n: number, power = 1): number {
  const k = Math.max(0, Math.floor(n));
  return base * Math.pow(growth, Math.pow(k, power)) * Math.pow(accel, (k * (k - 1)) / 2);
}

/** Cash needed to Rebirth at all. Fixed within a Prestige; each Prestige and Ultra Prestige raises it. */
export function getRebirthRequirement(state: GameState): number {
  const { baseCost, prestigeExponent, ultraExponent } = REBIRTH_CONFIG;
  const { prestiges, ultraPrestiges } = state.progression;
  return baseCost * Math.pow(1 + prestiges, prestigeExponent) * Math.pow(1 + ultraPrestiges, ultraExponent) * getRebirthCostFactor(state);
}

/**
 * Rebirths gained by Rebirthing with `cash` (default: the Cash held now):
 *   floor(Rebirth Gain x (cash / requirement) ^ gainExponent), at least 1 once the requirement is met.
 * 0 below the requirement.
 */
export function getRebirthGain(state: GameState, cash: number = state.currencies.cash, m: MultiplierTable = computeMultipliers(state)): number {
  const requirement = getRebirthRequirement(state);
  if (!(cash >= requirement)) return 0;
  const gain = m.rebirthGain.total * Math.pow(cash / requirement, REBIRTH_CONFIG.gainExponent);
  return Number.isFinite(gain) ? Math.max(1, gain) : Number.MAX_VALUE;
}

/** Cash needed for a Rebirth to give at least `target` Rebirths. */
export function cashForRebirthGain(state: GameState, target: number, m: MultiplierTable = computeMultipliers(state)): number {
  const requirement = getRebirthRequirement(state);
  if (target <= 1) return requirement;
  return requirement * Math.max(1, Math.pow(target / m.rebirthGain.total, 1 / REBIRTH_CONFIG.gainExponent));
}

/** Gems granted by a Rebirth that gains `gain` Rebirths. */
export function getRebirthGemReward(gain: number): number {
  if (!(gain > 0)) return 0;
  return Math.round(REBIRTH_CONFIG.gemsBase * Math.pow(gain, REBIRTH_CONFIG.gemsExponent));
}

/** Several purchases of one reset layer at once. */
export interface BulkPurchase {
  /** How many can be bought (0 = none). */
  count: number;
  /** Exact sum of their costs. */
  totalCost: number;
  /** Cost of the last one bought (or of the next one when count = 0). */
  lastCost: number;
}

/** Safety bound for Buy Max loops; costs grow far too fast to ever reach it in play. */
const MAX_BATCH = 10_000;

/**
 * Buys `cost(0), cost(1), ...` in order while the running total stays within
 * `budget` and `allowed(i)` holds, up to `max` purchases.
 */
export function planPurchase(budget: number, cost: (i: number) => number, max = Infinity, allowed: (i: number) => boolean = () => true): BulkPurchase {
  let count = 0;
  let totalCost = 0;
  let lastCost = cost(0);
  const limit = Math.min(max, MAX_BATCH);
  while (count < limit) {
    const next = cost(count);
    if (!Number.isFinite(next) || next < 0 || totalCost + next > budget || !allowed(count)) break;
    totalCost += next;
    lastCost = next;
    count += 1;
  }
  return { count, totalCost, lastCost };
}

export function canRebirth(state: GameState): boolean {
  return state.currencies.cash >= getRebirthRequirement(state);
}

/** A manual Rebirth is worth it now: it adds at least worthGainRatio x the current Rebirths. */
export function isRebirthWorthIt(state: GameState): boolean {
  const gain = getRebirthGain(state);
  return gain >= 1 && gain >= state.progression.rebirths * REBIRTH_CONFIG.worthGainRatio;
}

/** True while Auto Rebirth is owned and switched on: Rebirths then flow in without resets. */
export function isAutoRebirthing(state: GameState): boolean {
  return state.progression.autoRebirth && hasAutoRebirth(state);
}

/** Rebirths per second Auto Rebirth adds right now (0 when off or below the requirement). */
export function getAutoRebirthRate(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return isAutoRebirthing(state) ? getRebirthGain(state, state.currencies.cash, m) * REBIRTH_CONFIG.autoPerSecond : 0;
}

/**
 * Auto Rebirth for dtMs of game time (online or offline): adds Rebirths and their Gems at
 * getAutoRebirthRate without resetting Cash, and pays any Rebirth milestones crossed.
 */
export function flowAutoRebirths(state: GameState, dtMs: number, m: MultiplierTable = computeMultipliers(state)): GameState {
  const gained = getAutoRebirthRate(state, m) * (dtMs / 1000);
  if (!(gained > 0)) return state;
  const p = state.progression;
  const rebirths = p.rebirths + gained;
  let next: GameState = {
    ...state,
    progression: { ...p, rebirths, bestRebirths: Math.max(p.bestRebirths, rebirths) },
    stats: { ...state.stats, totalRebirths: state.stats.totalRebirths + gained },
  };
  next = grant(next, 'gems', getRebirthGemReward(gained));
  return grantMilestones(next, REBIRTH_MILESTONES, p.bestRebirths, rebirths).state;
}

/**
 * Grants the Artifacts of milestones in (previousBest, reached]. Milestones only pay out
 * the first time a count is reached, so climbing back after a reset gives nothing twice.
 */
export function grantMilestones(state: GameState, milestones: Milestone[], previousBest: number, reached: number): { state: GameState; artifacts: string[] } {
  let next = state;
  const artifacts: string[] = [];
  for (const m of milestones) {
    if (m.artifact && m.at > previousBest && m.at <= reached) {
      next = grantArtifact(next, m.artifact).state;
      artifacts.push(m.artifact);
    }
  }
  return { state: next, artifacts };
}

export interface RebirthResult {
  state: GameState;
  /** Rebirth count after this Rebirth. */
  rebirths: number;
  /** Rebirths gained by this Rebirth. */
  gained: number;
  gems: number;
  /** Cash given up by the reset. */
  cashLost: number;
  startingCash: number;
  /** Artifacts granted by milestones reached with this Rebirth. */
  artifacts: string[];
}

/** Rebirths now if Cash meets the requirement. Returns null otherwise. */
export function rebirth(state: GameState): RebirthResult | null {
  const gained = getRebirthGain(state);
  if (gained < 1) return null;

  const before = state.progression.rebirths;
  const rebirths = before + gained;
  const gems = getRebirthGemReward(gained);
  const startingCash = Math.max(ECONOMY.cash.starting, getRebirthRequirement(state) * getHeadStartFraction(state));
  const cashLost = state.currencies.cash;
  const previousBest = state.progression.bestRebirths;

  let next: GameState = {
    ...state,
    currencies: { ...state.currencies, cash: startingCash },
    progression: { ...state.progression, rebirths, bestRebirths: Math.max(previousBest, rebirths) },
    stats: {
      ...state.stats,
      totalRebirths: state.stats.totalRebirths + gained,
    },
  };
  next = grant(next, 'gems', gems);
  const milestones = grantMilestones(next, REBIRTH_MILESTONES, previousBest, rebirths);
  return { state: milestones.state, rebirths, gained, gems, cashLost, startingCash, artifacts: milestones.artifacts };
}
