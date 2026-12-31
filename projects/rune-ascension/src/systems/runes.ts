import {
  CATEGORY_BY_ID,
  isRuneCategoryId,
  RUNE_BY_ID,
  RUNE_CONFIG,
  type CategoryRequirement,
  type RuneCategoryDef,
  type RuneCategoryId,
  type RuneDef,
} from '../config/runes';
import { RARITY_INFO } from '../data/rarities';
import { GAME_LOOP } from '../config/economy';
import type { BulkMilestone } from '../config/bulk';
import { approxNumber, bigMin, fixed, FIXED_ONE, fixedFloor, fixedMul, floorBig, mulFloor } from '../utils/bigNum';
import { boostChances } from '../utils/chances';
import { sampleMultinomial } from '../utils/distributions';
import type { Rng } from '../utils/rng';
import { recordBulk } from './bulkMilestones';
import { spend } from './currency';
import { computeExactStat, computeMultipliers, type MultiplierTable } from './multipliers';
import { runeMaxLevel, xpRequired } from './runeBonuses';
import { hasExpansion, hasFeature } from './upgradeEffects';
import { getRuneLevelBonus, getUnlockPrestiges, getUnlockRebirths } from './prestigeEffects';
import type { GameState, OwnedRune } from './state';

export { lineMaxLevel, runeMaxLevel, statValueAt, xpRequired } from './runeBonuses';
export { getRuneLevelBonus } from './prestigeEffects';

// ---------- Category unlocks ----------

export interface CategoryStatus {
  unlocked: boolean;
  /** What is being measured; the interface turns this into text. */
  kind: 'none' | CategoryRequirement['type'];
  /** Description for flag requirements. */
  label: string;
  /** 0..1 progress toward the requirement (1 when unlocked). */
  progress: number;
  current: number;
  target: number;
}

export function getCategoryStatus(state: GameState, category: RuneCategoryDef): CategoryStatus {
  const req = category.requirement;
  if (!req) return { unlocked: true, kind: 'none', label: '', progress: 1, current: 1, target: 1 };
  let current: number;
  let target: number;
  let label = '';
  switch (req.type) {
    case 'lifetimeCash':
      current = state.stats.totalCashEarned;
      target = req.amount;
      break;
    case 'rebirths':
      current = getUnlockRebirths(state);
      target = req.amount;
      break;
    case 'prestiges':
      current = getUnlockPrestiges(state);
      target = req.amount;
      break;
    case 'ultras':
      current = state.progression.ultraPrestiges;
      target = req.amount;
      break;
    case 'flag':
      current = hasFeature(state, req.flag) ? 1 : 0;
      target = 1;
      label = req.label;
      break;
  }
  const unlocked = current >= target;
  return { unlocked, kind: req.type, label, progress: unlocked ? 1 : Math.min(1, current / target), current, target };
}

export function isCategoryUnlocked(state: GameState, id: RuneCategoryId): boolean {
  return getCategoryStatus(state, CATEGORY_BY_ID[id]).unlocked;
}

// ---------- Rates ----------

export function getOpenCooldownMs(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return Math.max(RUNE_CONFIG.minOpenCooldownMs, RUNE_CONFIG.baseOpenCooldownMs / m.runeSpeed.total);
}

/** Tiny tolerance so a float like 2.9999999999 from additive sources still counts as 3. */
const BULK_EPSILON = FIXED_ONE / 1_000_000_000n;

/**
 * Runes opened per click: baseBulk x every Rune Bulk source, multiplied exactly as
 * fixed-point bigints (no cap, no rounding through a float).
 */
export function getBulkAmount(state: GameState, m: MultiplierTable = computeMultipliers(state)): bigint {
  const total = fixedMul(fixed(RUNE_CONFIG.baseBulk), computeExactStat(state, 'runeBulk', m));
  const bulk = fixedFloor(total + BULK_EPSILON);
  return bulk < 1n ? 1n : bulk;
}

/**
 * Rune Clone: every Rune you get comes with this many free copies (+1 = double). Only a fixed "+1" line
 * on the rarest Rune of each altar gives it, so it is always a whole number.
 */
export function getRuneClone(m: MultiplierTable): number {
  return Math.max(0, m.runeClone.total - 1);
}

/** Copies after Rune Clone for `count` Runes of one kind. Exact for any count; the fractional copy is rolled. */
export function applyClone(count: bigint, clone: number, rng: Rng): bigint {
  if (!(clone > 0) || count < 1n) return count;
  const whole = mulFloor(count, 1 + clone);
  // Below 2^53 the leftover fraction is exact enough to roll for one more copy.
  if (count < 9_007_199_254_740_992n) {
    const frac = Number(count) * (1 + clone) - Number(whole);
    if (frac > 0 && rng() < frac) return whole + 1n;
  }
  return whole;
}

export function getXpPerRune(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return m.runeXp.total;
}

export function isAutoOpenUnlocked(state: GameState): boolean {
  return hasFeature(state, 'autoOpen');
}

/** Expansions a Rune still needs before it can drop (empty when it is in the pool). */
export function missingExpansions(state: GameState, rune: RuneDef): string[] {
  return (rune.expansions ?? []).filter((id) => !hasExpansion(state, id));
}

export function isRuneAvailable(state: GameState, rune: RuneDef): boolean {
  return missingExpansions(state, rune).length === 0;
}

export interface RuneChance {
  rune: RuneDef;
  /** 0..1, all chances in a category sum to 1. */
  chance: number;
}

/**
 * Drop chances for a category after Rune Luck. Only Runes in the pool count
 * (Expansion Runes join once their expansions are owned). Every non-base
 * Rune's 1-in-N chance is multiplied by luck (capped), and the base Rune
 * takes the rest, so the chances always form a valid distribution.
 */
export function getRuneChances(state: GameState, categoryId: RuneCategoryId, m: MultiplierTable = computeMultipliers(state)): RuneChance[] {
  const runes = CATEGORY_BY_ID[categoryId].runes.filter((rune) => isRuneAvailable(state, rune));
  const chances = boostChances(
    runes.map((rune, i) => (i === 0 ? 1 : 1 / rune.oneIn)),
    m.runeLuck.total,
    RUNE_CONFIG.maxBoostedChance,
    RUNE_CONFIG.minBaseChance,
  );
  return runes.map((rune, i) => ({ rune, chance: chances[i] }));
}

export interface RuneEntry extends RuneChance {
  /** Expansion ids still needed (locked Runes have chance 0). */
  missing: string[];
}

/** Every Rune of a category for the collection, locked Expansion Runes included. */
export function getCategoryRunes(state: GameState, categoryId: RuneCategoryId, m: MultiplierTable = computeMultipliers(state)): RuneEntry[] {
  const chances = new Map(getRuneChances(state, categoryId, m).map((c) => [c.rune.id, c.chance]));
  return CATEGORY_BY_ID[categoryId].runes.map((rune) => ({ rune, chance: chances.get(rune.id) ?? 0, missing: missingExpansions(state, rune) }));
}

// ---------- Opening ----------

/** Everything one Rune got from an opening (all copies combined). */
export interface RuneDrop {
  runeId: string;
  count: bigint;
  isNew: boolean;
  levelsGained: number;
  /** True when this opening took the Rune to its max level. */
  reachedMax: boolean;
  /** Level after the opening. */
  level: number;
}

/** The combined result of one opening, however large. */
export interface OpenSummary {
  categoryId: RuneCategoryId;
  opened: bigint;
  /** Extra copies from Rune Clone (on top of `opened`). */
  cloned: bigint;
  cost: number;
  /** One entry per Rune that dropped, rarest first. */
  drops: RuneDrop[];
  bestTier: number;
  /** Bulk Milestones first reached with this opening's bulk. */
  milestones: BulkMilestone[];
}

export type OpenFailure = 'locked' | 'cooldown' | 'funds';

export type OpenResult = { ok: true; state: GameState; summary: OpenSummary } | { ok: false; reason: OpenFailure };

/**
 * Adds `count` copies of a Rune at once: the first copy of an undiscovered Rune
 * unlocks it, every other copy is a duplicate worth `xpPer` XP. Levels are
 * applied in one pass (bounded by the max level), never copy by copy.
 */
function addCopies(owned: Record<string, OwnedRune>, def: RuneDef, count: bigint, xpPer: number, bonus: number): RuneDrop {
  const entry = owned[def.id];
  const max = runeMaxLevel(def, bonus);
  let level = entry?.level ?? 1;
  let xp = entry?.xp ?? 0;
  const duplicates = entry ? count : count - 1n;
  let levelsGained = 0;
  if (level < max && duplicates > 0n && xpPer > 0) {
    let toMax = -xp;
    for (let l = level; l < max; l++) toMax += xpRequired(def.id, l);
    if (approxNumber(duplicates) >= Math.ceil(toMax / xpPer)) {
      levelsGained = max - level;
      level = max;
    } else {
      // Fewer copies than needed to max out: a bounded amount, safe as a float XP value.
      xp += approxNumber(duplicates) * xpPer;
      while (level < max && xp >= xpRequired(def.id, level)) {
        xp -= xpRequired(def.id, level);
        level += 1;
        levelsGained += 1;
      }
    }
  }
  if (level >= max) xp = 0;
  owned[def.id] = { level, xp, found: (entry?.found ?? 0n) + count };
  return { runeId: def.id, count, isNew: !entry, levelsGained, reachedMax: level >= max && (levelsGained > 0 || !entry), level };
}

/**
 * Opens as many Runes as Rune Bulk allows (limited by Cash) from a category. `times` > 1 makes
 * several openings at once (fast Rune Speed opens many per game tick): Bulk x times Runes in one draw,
 * and the cooldown advances once per opening used.
 * The copies of each Rune are drawn from the multinomial distribution
 * (utils/distributions.ts), so an opening of 10^19 Runes costs the same as
 * one of 10. All rewards are decided here; the interface only shows them.
 */
export function openRunes(state: GameState, categoryId: RuneCategoryId, now: number, rng: Rng, times = 1): OpenResult {
  const category = CATEGORY_BY_ID[categoryId];
  if (!category || !getCategoryStatus(state, category).unlocked) return { ok: false, reason: 'locked' };
  if (now < state.runes.nextOpenAt) return { ok: false, reason: 'cooldown' };

  const m = computeMultipliers(state);
  const bulk = getBulkAmount(state, m);
  const affordable = floorBig(state.currencies.cash / category.cost);
  const batch = BigInt(Math.max(1, Math.floor(times)));
  const amount = bigMin(bulk * batch, affordable);
  if (amount < 1n) return { ok: false, reason: 'funds' };

  // Cash is a float currency: the price is amount x cost, never more than the Cash held.
  const cost = Math.min(state.currencies.cash, approxNumber(amount) * category.cost);
  const paid = spend(state, 'cash', cost);
  if (!paid) return { ok: false, reason: 'funds' };

  const chances = getRuneChances(state, categoryId, m);
  const counts = sampleMultinomial(
    amount,
    chances.map((c) => c.chance),
    rng,
  );
  const xpPer = getXpPerRune(state, m);
  const bonus = getRuneLevelBonus(state);
  const clone = getRuneClone(m);
  const owned = { ...state.runes.owned };
  const drops: RuneDrop[] = [];
  let cloned = 0n;
  chances.forEach((c, i) => {
    if (counts[i] < 1n) return;
    const copies = applyClone(counts[i], clone, rng);
    cloned += copies - counts[i];
    drops.push(addCopies(owned, c.rune, copies, xpPer, bonus));
  });
  drops.sort((a, b) => rarityTier(b.runeId) - rarityTier(a.runeId) || (a.count < b.count ? -1 : a.count > b.count ? 1 : 0));

  const opened: GameState = {
    ...paid,
    runes: {
      ...paid.runes,
      owned,
      // Openings used: a Cash-limited batch only uses the openings it could pay for.
      nextOpenAt: now + getOpenCooldownMs(state, m) * Number((amount + bulk - 1n) / bulk),
      totalOpened: paid.runes.totalOpened + amount,
    },
  };
  const recorded = recordBulk(opened, bulk);
  const summary: OpenSummary = {
    categoryId,
    opened: amount,
    cloned,
    cost,
    drops,
    bestTier: drops.reduce((best, d) => Math.max(best, rarityTier(d.runeId)), 0),
    milestones: recorded.reached,
  };
  return { ok: true, state: recorded.state, summary };
}

/** Most openings one game tick catches up on (0.001 s Rune Speed with a 100 ms tick needs 100). */
export const MAX_OPENS_PER_TICK = 1_000;

/**
 * Makes every opening of a category that came due in the last `windowMs` (by the cooldown), as one
 * batched opening. The game loop ticks every GAME_LOOP.tickMs, but Rune Speed can bring the cooldown
 * far below that (down to RUNE_CONFIG.minOpenCooldownMs). A stale cooldown (Auto Open just switched
 * on, or Cash ran out) never makes a burst bigger than the window.
 */
export function openDueRunes(state: GameState, categoryId: RuneCategoryId, now: number, rng: Rng, windowMs: number = GAME_LOOP.tickMs): OpenResult {
  const at = Math.max(state.runes.nextOpenAt, now - windowMs);
  if (now < at) return { ok: false, reason: 'cooldown' };
  const due = Math.min(MAX_OPENS_PER_TICK, Math.floor((now - at) / getOpenCooldownMs(state)) + 1);
  return openRunes(state, categoryId, at, rng, due);
}

/** Called by the live game loop: opens the selected category when Auto Open is on and ready. */
export function autoOpenRunes(state: GameState, now: number, rng: Rng, windowMs: number = GAME_LOOP.tickMs): Extract<OpenResult, { ok: true }> | null {
  if (!state.runes.autoOpen || !isAutoOpenUnlocked(state) || now < state.runes.nextOpenAt) return null;
  const id = state.runes.selectedCategory;
  if (!isRuneCategoryId(id)) return null;
  const result = openDueRunes(state, id, now, rng, windowMs);
  return result.ok ? result : null;
}

/** Records the current Rune Bulk (Bulk Milestones) without opening, e.g. after buying a Bulk upgrade. */
export function recordCurrentBulk(state: GameState): { state: GameState; reached: BulkMilestone[] } {
  return recordBulk(state, getBulkAmount(state));
}

export function selectCategory(state: GameState, id: RuneCategoryId): GameState {
  return { ...state, runes: { ...state.runes, selectedCategory: id } };
}

export function setAutoOpen(state: GameState, on: boolean): GameState {
  if (on && !isAutoOpenUnlocked(state)) return state;
  return { ...state, runes: { ...state.runes, autoOpen: on } };
}

// ---------- Helpers for presenting results ----------

export function rarityTier(runeId: string): number {
  return RARITY_INFO[RUNE_BY_ID[runeId].rarity].tier;
}

/** Copies to list one by one in "individual" results mode; bigger openings are always combined. */
export const INDIVIDUAL_RESULTS_LIMIT = 10n;

export interface CollectionProgress {
  discovered: number;
  maxed: number;
  total: number;
}

export function getCollectionProgress(state: GameState, categoryId?: RuneCategoryId): CollectionProgress {
  const runes = categoryId ? CATEGORY_BY_ID[categoryId].runes : Object.values(RUNE_BY_ID);
  const bonus = getRuneLevelBonus(state);
  let discovered = 0;
  let maxed = 0;
  for (const rune of runes) {
    const owned = state.runes.owned[rune.id];
    if (!owned) continue;
    discovered += 1;
    if (owned.level >= runeMaxLevel(rune, bonus)) maxed += 1;
  }
  return { discovered, maxed, total: runes.length };
}
