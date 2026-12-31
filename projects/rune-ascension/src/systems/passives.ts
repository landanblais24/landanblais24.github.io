import { PASSIVE_BY_ID, PASSIVE_CONFIG, PASSIVES, RETIRED_PASSIVES, type PassiveDef, type PassiveStatLine } from '../config/passives';
import type { StatBonus } from '../config/pets';
import { RARITY_INFO, type Rarity } from '../data/rarities';
import type { Rng } from '../utils/rng';
import { canAfford, grant, spend } from './currency';
import { combineStats, scoreStats } from './equipment';
import { computeMultipliers, type Contribution, type MultiplierTable } from './multipliers';
import { getUnlockRebirths } from './prestigeEffects';
import type { GameState, OwnedPassive, PassiveState } from './state';
import { getExtraSlots, getSystemPower } from './upgradeEffects';

/**
 * Passives: rolled at the Passive Altar with Passive Shards. Levels are bought
 * with Shards; duplicates add free progress toward the next level. Equipped
 * Passives (one of each, up to the slot count) feed the multiplier table,
 * boosted by Inner Focus. Passive Luck and Passive Speed only affect the
 * Passive Altar; Rune Luck and Rune Speed never do.
 */

// ---------- Levels and stats ----------

export function getPassiveMaxLevel(id: string): number {
  const def = PASSIVE_BY_ID[id];
  return def ? PASSIVE_CONFIG.maxLevels[def.rarity] : 1;
}

/** Value of one stat line at a level: grows geometrically from min (level 1) to max (max level). */
export function passiveLineValue(line: PassiveStatLine, level: number, maxLevel: number): number {
  const steps = maxLevel - 1;
  const t = steps > 0 ? (Math.min(Math.max(level, 1), maxLevel) - 1) / steps : 1;
  return line.min * Math.pow(line.max / line.min, t);
}

export function passiveStats(id: string, level: number): StatBonus {
  const def = PASSIVE_BY_ID[id];
  const out: StatBonus = {};
  if (!def) return out;
  const max = getPassiveMaxLevel(id);
  for (const line of def.stats) out[line.stat] = (out[line.stat] ?? 1) * passiveLineValue(line, level, max);
  return out;
}

/** Shards for going from `level` to `level + 1`. */
export function passiveUpgradeCost(rarity: Rarity, level: number): number {
  return Math.ceil(PASSIVE_CONFIG.upgradeCost[rarity] * Math.pow(PASSIVE_CONFIG.upgradeGrowth[rarity], Math.max(0, level - 1)));
}

/** Free progress (in Shards) a duplicate adds toward the next level. */
export function duplicateProgress(rarity: Rarity): number {
  return PASSIVE_CONFIG.upgradeCost[rarity] * PASSIVE_CONFIG.duplicateValue;
}

export interface PassiveUpgradeStatus {
  level: number;
  maxLevel: number;
  maxed: boolean;
  /** Shard progress toward the next level (from duplicates). */
  progress: number;
  /** Full Shard cost of the next level. */
  cost: number;
  /** Shards still to pay for the next level (cost - progress). */
  remaining: number;
  affordable: boolean;
}

export function getPassiveUpgradeStatus(state: GameState, id: string): PassiveUpgradeStatus {
  const def = PASSIVE_BY_ID[id];
  const owned = state.passives.owned[id];
  const maxLevel = getPassiveMaxLevel(id);
  const level = owned?.level ?? 0;
  const maxed = !!owned && level >= maxLevel;
  const cost = def && owned && !maxed ? passiveUpgradeCost(def.rarity, level) : 0;
  const progress = maxed ? 0 : owned?.progress ?? 0;
  const remaining = Math.max(0, Math.ceil(cost - progress));
  return { level, maxLevel, maxed, progress, cost, remaining, affordable: !!owned && !maxed && canAfford(state, 'passiveShards', remaining) };
}

export function getPassiveSlots(state: GameState): number {
  return PASSIVE_CONFIG.baseSlots + getExtraSlots(state, 'passive');
}

/** Inner Focus (Upgrade Tree) raises the bonus part of every Passive stat. */
export function getPassivePower(state: GameState): number {
  return getSystemPower(state, 'passives');
}

export function getPassiveLevel(state: GameState, id: string): number {
  return state.passives.owned[id]?.level ?? 0;
}

export function passiveContribution(state: GameState): Contribution {
  const list = state.passives.equipped.filter((id) => state.passives.owned[id]).map((id) => passiveStats(id, getPassiveLevel(state, id)));
  return combineStats(list, getPassivePower(state));
}

/** How strong a Passive is at its current level (for Equip Best and replacing). */
function passiveScore(state: GameState, id: string): number {
  return scoreStats(passiveStats(id, getPassiveLevel(state, id)));
}

// ---------- Upgrading with Shards ----------

export type UpgradeFailure = 'unknown' | 'maxed' | 'funds';

/** Pays the remaining Shards for the next level of an owned Passive. */
export function upgradePassive(state: GameState, id: string): { ok: true; state: GameState; level: number } | { ok: false; reason: UpgradeFailure } {
  const owned = state.passives.owned[id];
  if (!owned || !PASSIVE_BY_ID[id]) return { ok: false, reason: 'unknown' };
  const status = getPassiveUpgradeStatus(state, id);
  if (status.maxed) return { ok: false, reason: 'maxed' };
  const paid = spend(state, 'passiveShards', status.remaining);
  if (!paid) return { ok: false, reason: 'funds' };
  const level = owned.level + 1;
  return { ok: true, level, state: withPassives(paid, { owned: { ...paid.passives.owned, [id]: { ...owned, level, progress: 0 } } }) };
}

/** Buys as many levels as the Shards allow. Returns the levels bought. */
export function upgradePassiveMax(state: GameState, id: string): { state: GameState; levels: number } {
  let next = state;
  let levels = 0;
  for (;;) {
    const r = upgradePassive(next, id);
    if (!r.ok) break;
    next = r.state;
    levels += 1;
  }
  return { state: next, levels };
}

// ---------- Rolling ----------

/**
 * The roll pool with its chances (0..1) after Passive Luck. Each Passive's
 * weight is multiplied by luck ^ (rarity tier / top tier): Commons stay as
 * they are, the rarest gain the most. The weights are then normalised, so the
 * chances always sum to 1 and no Passive is ever guaranteed.
 */
export function getPassiveRates(luck = 1): { passive: PassiveDef; chance: number }[] {
  const pool = PASSIVES.filter((p) => !p.exclusive && p.rate > 0);
  const factor = Number.isFinite(luck) && luck > 1 ? luck : 1;
  const topTier = RARITY_INFO.secret.tier;
  const weights = pool.map((p) => p.rate * Math.pow(factor, RARITY_INFO[p.rarity].tier / topTier));
  const total = weights.reduce((a, b) => a + b, 0);
  return pool.map((passive, i) => ({ passive, chance: weights[i] / total }));
}

export function getPassiveLuck(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return m.passiveLuck.total;
}

/** Time between Auto Rolls after Passive Speed (never below the configured floor). */
export function getAutoRollMs(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return Math.max(PASSIVE_CONFIG.minAutoRollMs, PASSIVE_CONFIG.autoRollMs / m.passiveSpeed.total);
}

/** Length of the roll animation after Passive Speed. */
export function getRollAnimMs(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return Math.max(PASSIVE_CONFIG.minRollAnimMs, PASSIVE_CONFIG.rollAnimMs / m.passiveSpeed.total);
}

export function canAutoRoll(state: GameState): boolean {
  return getUnlockRebirths(state) >= PASSIVE_CONFIG.autoRollRebirths;
}

export function canBulkRoll(state: GameState): boolean {
  return getUnlockRebirths(state) >= PASSIVE_CONFIG.bulkRollRebirths;
}

function pickPassive(rates: { passive: PassiveDef; chance: number }[], rng: Rng): PassiveDef {
  let r = rng();
  for (const { passive, chance } of rates) {
    if (r < chance) return passive;
    r -= chance;
  }
  return rates[rates.length - 1].passive;
}

export interface PassiveRollResult {
  passiveId: string;
  isNew: boolean;
  /** Level after this copy. */
  level: number;
  leveledUp: boolean;
  /** Shards refunded because the Passive was already at max level. */
  refund: number;
}

/**
 * Adds one copy of a Passive: unlocks it at level 1, or adds duplicate progress
 * (which can level it up), or refunds Shards when it is already maxed.
 */
export function addPassiveCopy(state: GameState, id: string): { state: GameState; result: PassiveRollResult } {
  const def = PASSIVE_BY_ID[id];
  const owned = state.passives.owned[id];
  const max = getPassiveMaxLevel(id);
  const maxed = !!owned && owned.level >= max;
  let entry: OwnedPassive;
  if (!owned) {
    entry = { level: 1, found: 1, progress: 0 };
  } else if (maxed) {
    entry = { ...owned, found: owned.found + 1 };
  } else {
    let level = owned.level;
    let progress = owned.progress + duplicateProgress(def.rarity);
    while (level < max && progress >= passiveUpgradeCost(def.rarity, level)) {
      progress -= passiveUpgradeCost(def.rarity, level);
      level += 1;
    }
    entry = { level, found: owned.found + 1, progress: level >= max ? 0 : progress };
  }
  let next = withPassives(state, { owned: { ...state.passives.owned, [id]: entry } });
  const refund = maxed ? PASSIVE_CONFIG.maxedRefund : 0;
  if (refund) next = grant(next, 'passiveShards', refund);
  return { state: next, result: { passiveId: id, isNew: !owned, level: entry.level, leveledUp: !!owned && entry.level > owned.level, refund } };
}

/** Gives a Passive from an Expedition. Unknown ids are ignored; a new one fills a free slot. */
export function grantPassive(state: GameState, id: string): GameState {
  if (!PASSIVE_BY_ID[id]) return state;
  const added = addPassiveCopy(state, id);
  return added.result.isNew ? fillFreeSlot(added.state, id) : added.state;
}

export type RollFailure = 'funds' | 'locked';

/** Rolls `count` Passives (1, or the bulk count once unlocked) for Shards, with Passive Luck applied. */
export function rollPassives(
  state: GameState,
  count: number,
  rng: Rng,
): { ok: true; state: GameState; results: PassiveRollResult[] } | { ok: false; reason: RollFailure } {
  const amount = Math.max(1, Math.floor(count));
  if (amount > 1 && !canBulkRoll(state)) return { ok: false, reason: 'locked' };
  const cost = PASSIVE_CONFIG.rollCost * amount;
  if (!canAfford(state, 'passiveShards', cost)) return { ok: false, reason: 'funds' };
  const rates = getPassiveRates(getPassiveLuck(state));
  let next = spend(state, 'passiveShards', cost)!;
  const results: PassiveRollResult[] = [];
  for (let i = 0; i < amount; i++) {
    const added = addPassiveCopy(next, pickPassive(rates, rng).id);
    next = added.state;
    results.push(added.result);
  }
  next = withPassives(next, { totalRolls: next.passives.totalRolls + amount });
  // A brand-new Passive goes straight into a free slot.
  for (const r of results) if (r.isNew) next = fillFreeSlot(next, r.passiveId);
  return { ok: true, state: next, results };
}

/** Auto Roll (while the player is here): one roll whenever the timer allows and Shards suffice. */
export function autoRollPassives(state: GameState, now: number, rng: Rng): { state: GameState; results: PassiveRollResult[] } | null {
  const p = state.passives;
  if (!p.autoRoll || !canAutoRoll(state) || now < p.nextRollAt) return null;
  const rolled = rollPassives(state, 1, rng);
  if (!rolled.ok) return null;
  return { state: withPassives(rolled.state, { nextRollAt: now + getAutoRollMs(state) }), results: rolled.results };
}
export function setAutoRoll(state: GameState, on: boolean): GameState {
  return withPassives(state, { autoRoll: on && canAutoRoll(state) });
}

// ---------- Equipping ----------

function withPassives(state: GameState, passives: Partial<PassiveState>): GameState {
  return { ...state, passives: { ...state.passives, ...passives } };
}

function fillFreeSlot(state: GameState, id: string): GameState {
  const { equipped } = state.passives;
  if (equipped.includes(id) || equipped.length >= getPassiveSlots(state)) return state;
  return withPassives(state, { equipped: [...equipped, id] });
}

/** The equipped Passive that equipping `id` would replace (the weakest), or null if a slot is free. */
export function passiveToReplace(state: GameState, id: string): string | null {
  const { equipped } = state.passives;
  if (equipped.includes(id) || equipped.length < getPassiveSlots(state)) return null;
  let worst: string | null = null;
  for (const e of equipped) if (worst === null || passiveScore(state, e) < passiveScore(state, worst)) worst = e;
  return worst;
}

export function equipPassive(state: GameState, id: string): GameState {
  if (!state.passives.owned[id] || state.passives.equipped.includes(id)) return state;
  const replaced = passiveToReplace(state, id);
  if (replaced) return withPassives(state, { equipped: state.passives.equipped.map((e) => (e === replaced ? id : e)) });
  return fillFreeSlot(state, id);
}

export function unequipPassive(state: GameState, id: string): GameState {
  return withPassives(state, { equipped: state.passives.equipped.filter((e) => e !== id) });
}

/** Equips the strongest owned Passives. */
export function equipBestPassives(state: GameState): GameState {
  const best = Object.keys(state.passives.owned)
    .sort((a, b) => passiveScore(state, b) - passiveScore(state, a))
    .slice(0, getPassiveSlots(state));
  return withPassives(state, { equipped: best });
}

export function unequipAllPassives(state: GameState): GameState {
  return withPassives(state, { equipped: [] });
}

export function getPassiveIndexProgress(state: GameState): { discovered: number; total: number } {
  return { discovered: PASSIVES.filter((p) => state.passives.owned[p.id]).length, total: PASSIVES.length };
}

// ---------- Saves ----------

/**
 * Validates the Passive state from a save.
 *  - Saves from before the Phase 7 rework stored every copy as an item: those
 *    become levels (one per copy, up to the old cap of 10).
 *  - Saves from before the rarity-based max levels (legacyMaxLevel, set by the
 *    v1 -> v2 migration) had every Passive capped at 10: their levels are
 *    rescaled so each Passive keeps the same strength (old level 10 = new max).
 *  - Retired Passives turn into their closest replacement.
 */
export function sanitizePassives(raw: unknown, slots: number): PassiveState {
  const out: PassiveState = { owned: {}, equipped: [], autoRoll: false, nextRollAt: 0, totalRolls: 0 };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const resolve = (id: unknown): string | null => {
    if (typeof id !== 'string') return null;
    const mapped = RETIRED_PASSIVES[id] ?? id;
    return mapped in PASSIVE_BY_ID ? mapped : null;
  };
  const LEGACY_CAP = 10;
  const legacy = Array.isArray(r.owned) || num(r.legacyMaxLevel) > 1;
  const legacyCap = Array.isArray(r.owned) ? LEGACY_CAP : Math.floor(num(r.legacyMaxLevel));
  /** Level under the current rules for a saved level. */
  const convert = (id: string, level: number) => {
    const max = getPassiveMaxLevel(id);
    if (!legacy) return Math.min(max, Math.max(1, Math.floor(level)));
    const old = Math.min(legacyCap, Math.max(1, Math.floor(level)));
    return Math.min(max, 1 + Math.round(((old - 1) * (max - 1)) / (legacyCap - 1)));
  };

  if (Array.isArray(r.owned)) {
    // Oldest format: one item per copy, equipped by uid.
    const copies = new Map<string, number>();
    const byUid = new Map<number, string>();
    for (const item of r.owned) {
      if (!item || typeof item !== 'object') continue;
      const id = resolve((item as Record<string, unknown>).id);
      if (!id) continue;
      copies.set(id, (copies.get(id) ?? 0) + 1);
      byUid.set(num((item as Record<string, unknown>).uid), id);
    }
    for (const [id, found] of copies) out.owned[id] = { found, level: convert(id, found), progress: 0 };
    const equipped = Array.isArray(r.equipped) ? r.equipped.map((u) => byUid.get(num(u))).filter((id): id is string => !!id) : [];
    out.equipped = [...new Set(equipped)].slice(0, slots);
    out.totalRolls = Math.floor(num(r.cratesOpened));
    return out;
  }

  if (r.owned && typeof r.owned === 'object') {
    for (const [rawId, value] of Object.entries(r.owned as Record<string, unknown>)) {
      const id = resolve(rawId);
      if (!id || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const found = Math.max(1, Math.floor(num(v.found)));
      const level = convert(id, num(v.level));
      const prev = out.owned[id];
      const max = getPassiveMaxLevel(id);
      // Two saved ids can map to one Passive (retired ones): keep the better level.
      const merged = prev ? Math.max(prev.level, level) : level;
      const progress = merged >= max || legacy ? 0 : Math.min(Math.max(0, num(v.progress)), passiveUpgradeCost(PASSIVE_BY_ID[id].rarity, merged));
      out.owned[id] = { found: (prev?.found ?? 0) + found, level: merged, progress };
    }
  }
  const equipped = Array.isArray(r.equipped) ? r.equipped.map(resolve).filter((id): id is string => !!id && id in out.owned) : [];
  out.equipped = [...new Set(equipped)].slice(0, slots);
  out.autoRoll = r.autoRoll === true;
  out.nextRollAt = Math.max(0, num(r.nextRollAt));
  out.totalRolls = Math.max(0, Math.floor(num(r.totalRolls)));
  return out;
}
