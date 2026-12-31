import { ARTIFACT_BY_ID } from '../config/artifacts';
import { getUnlockRebirths } from './prestigeEffects';
import {
  DIFFICULTIES,
  DIFFICULTY_BY_ID,
  EXPEDITION_CONFIG,
  isDifficultyId,
  isRareReward,
  type DifficultyDef,
  type DifficultyId,
  type RewardEntry,
} from '../config/expeditions';
import { PASSIVE_BY_ID, PASSIVE_CONFIG } from '../config/passives';
import { TROOP_BY_ID } from '../config/troops';
import type { Rng } from '../utils/rng';
import { grantArtifact, hasArtifactSpace } from './artifacts';
import { getCashPerSecond, grant } from './currency';
import { computeMultipliers } from './multipliers';
import { grantPassive } from './passives';
import { SHOP_POOL } from './shop';
import type { ExpeditionRun, GameState, LootBag } from './state';
import { getTroopBonuses, getTroopPower, getTroopSlots, ownsTroop, troopsInUse } from './troops';
import { getMaxOfflineMs, getSystemPower } from './upgradeEffects';

/**
 * Expeditions run on timestamps only: every call to advanceExpeditions()
 * rolls the rewards that became due since the last call, whether that was
 * 100 ms ago (game open) or hours ago (game closed). Loot piles up for at
 * most the max offline time after the last claim.
 */

const MAX_BAG_ITEMS = 100;

export function emptyLoot(): LootBag {
  return { cashMinutes: 0, gems: 0, shards: 0, artifacts: [], passives: [] };
}

export function lootIsEmpty(loot: LootBag): boolean {
  return loot.cashMinutes <= 0 && loot.gems <= 0 && loot.shards <= 0 && loot.artifacts.length === 0 && loot.passives.length === 0;
}

export function isDifficultyUnlocked(state: GameState, id: DifficultyId): boolean {
  return getUnlockRebirths(state) >= DIFFICULTY_BY_ID[id].rebirths;
}

/** How long loot can pile up after a claim. */
export function getRunCapMs(state: GameState): number {
  return getMaxOfflineMs(state);
}

export function getRunFullAt(state: GameState, run: ExpeditionRun): number {
  return run.claimedAt + getRunCapMs(state);
}

/** Extra loot for troops stronger than the requirement: +10% per doubling, up to +50%. */
export function getOverpowerBonus(power: number, required: number): number {
  if (!(power > required) || required <= 0) return 0;
  return Math.min(EXPEDITION_CONFIG.overpowerMax, Math.log2(power / required) * EXPEDITION_CONFIG.overpowerPerDoubling);
}

export function getLootMultiplier(state: GameState, d: DifficultyId, troopId: string): number {
  const m = computeMultipliers(state);
  const bonus = getTroopBonuses(state, troopId);
  const over = getOverpowerBonus(getTroopPower(state, troopId), DIFFICULTY_BY_ID[d].power);
  return m.expeditionRewards.total * (1 + bonus.loot) * (1 + over);
}

export function getRewardInterval(state: GameState, d: DifficultyId, troopId: string | null): number {
  const m = computeMultipliers(state);
  const speed = troopId ? getTroopBonuses(state, troopId).speed : 0;
  return Math.max(EXPEDITION_CONFIG.minIntervalMs, DIFFICULTY_BY_ID[d].intervalMs / (m.expeditionSpeed.total * (1 + speed)));
}

/** Weight multiplier for Artifacts, exclusives and Passives. */
export function getRareBoost(state: GameState, troopId: string | null): number {
  return 1 + getSystemPower(state, 'expeditionRare') + (troopId ? getTroopBonuses(state, troopId).rare : 0);
}

export function getRewardOdds(state: GameState, d: DifficultyId, troopId: string | null): { entry: RewardEntry; chance: number }[] {
  const boost = getRareBoost(state, troopId);
  const weights = DIFFICULTY_BY_ID[d].rewards.map((e) => e.weight * (isRareReward(e) ? boost : 1));
  const total = weights.reduce((a, w) => a + w, 0);
  return DIFFICULTY_BY_ID[d].rewards.map((entry, i) => ({ entry, chance: weights[i] / total }));
}

// ---------- Sending ----------

export type SendFailure = 'locked' | 'occupied' | 'troop' | 'inUse' | 'power' | 'slots';

export function canSendTroop(state: GameState, d: DifficultyId, troopId: string): SendFailure | null {
  if (!isDifficultyUnlocked(state, d)) return 'locked';
  if (state.expeditions.runs[d]) return 'occupied';
  if (!TROOP_BY_ID[troopId] || !ownsTroop(state, troopId)) return 'troop';
  if (troopsInUse(state).includes(troopId)) return 'inUse';
  if (getTroopPower(state, troopId) < DIFFICULTY_BY_ID[d].power) return 'power';
  if (Object.keys(state.expeditions.runs).length >= getTroopSlots(state)) return 'slots';
  return null;
}

export function sendTroop(
  state: GameState,
  d: DifficultyId,
  troopId: string,
  now: number,
): { ok: true; state: GameState } | { ok: false; reason: SendFailure } {
  const failure = canSendTroop(state, d, troopId);
  if (failure) return { ok: false, reason: failure };
  const run: ExpeditionRun = {
    troopId,
    startedAt: now,
    claimedAt: now,
    nextRewardAt: now + getRewardInterval(state, d, troopId),
    rolls: 0,
    loot: emptyLoot(),
  };
  return { ok: true, state: { ...state, expeditions: { ...state.expeditions, runs: { ...state.expeditions.runs, [d]: run } } } };
}

// ---------- Rolling rewards ----------

function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickEntry(odds: { entry: RewardEntry; chance: number }[], rng: Rng): RewardEntry {
  let r = rng();
  for (const o of odds) {
    if (r < o.chance) return o.entry;
    r -= o.chance;
  }
  return odds[odds.length - 1].entry;
}

function addEntry(loot: LootBag, entry: RewardEntry, lootMult: number, rng: Rng): void {
  switch (entry.kind) {
    case 'cash':
      loot.cashMinutes += entry.minutes * lootMult;
      return;
    case 'gems':
      loot.gems += Math.round(randInt(rng, entry.min, entry.max) * lootMult);
      return;
    case 'shards':
      loot.shards += Math.round(randInt(rng, entry.min, entry.max) * lootMult);
      return;
    case 'artifact': {
      const pool = SHOP_POOL.filter((a) => a.rarity === entry.rarity);
      const pick = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
      if (pick) pushItem(loot, 'artifacts', pick.id);
      return;
    }
    case 'exclusive':
      pushItem(loot, 'artifacts', entry.artifactId);
      return;
    case 'passive':
      pushItem(loot, 'passives', entry.passiveId);
      return;
  }
}

/** Items beyond the bag limit are salvaged on the spot. */
function pushItem(loot: LootBag, list: 'artifacts' | 'passives', id: string): void {
  if (loot.artifacts.length + loot.passives.length < MAX_BAG_ITEMS) {
    loot[list].push(id);
  } else if (list === 'artifacts') {
    loot.gems += EXPEDITION_CONFIG.salvageGems[ARTIFACT_BY_ID[id]?.rarity ?? 'common'];
  } else {
    loot.shards += PASSIVE_CONFIG.salvageShards[PASSIVE_BY_ID[id]?.rarity ?? 'common'];
  }
}

/** Rolls every reward that became due up to `now`. Returns the same state when nothing happened. */
export function advanceExpeditions(state: GameState, now: number, rng: Rng): { state: GameState; rolls: number } {
  const runs = state.expeditions.runs;
  let changed: Record<string, ExpeditionRun> | null = null;
  let total = 0;
  const cap = getRunCapMs(state);

  for (const [key, run] of Object.entries(runs)) {
    if (!isDifficultyId(key) || !TROOP_BY_ID[run.troopId]) continue;
    const limit = Math.min(now, run.claimedAt + cap);
    if (run.nextRewardAt > limit) continue;

    const interval = getRewardInterval(state, key, run.troopId);
    const odds = getRewardOdds(state, key, run.troopId);
    const lootMult = getLootMultiplier(state, key, run.troopId);
    const loot: LootBag = { ...run.loot, artifacts: [...run.loot.artifacts], passives: [...run.loot.passives] };
    let next = run.nextRewardAt;
    let rolls = 0;
    while (next <= limit && rolls < EXPEDITION_CONFIG.maxRollsPerAdvance) {
      addEntry(loot, pickEntry(odds, rng), lootMult, rng);
      next += interval;
      rolls += 1;
    }
    changed ??= { ...runs };
    changed[key] = { ...run, loot, nextRewardAt: next, rolls: run.rolls + rolls };
    total += rolls;
  }

  if (!changed) return { state, rolls: 0 };
  return {
    rolls: total,
    state: { ...state, expeditions: { ...state.expeditions, runs: changed, totalRolls: state.expeditions.totalRolls + total } },
  };
}

// ---------- Claiming ----------

export interface ClaimSummary {
  cash: number;
  gems: number;
  shards: number;
  /** Items that reached the inventory. */
  artifacts: string[];
  passives: string[];
  /** Gems and Shards given instead of items that did not fit. */
  salvagedGems: number;
  salvagedShards: number;
  rolls: number;
}

export function emptySummary(): ClaimSummary {
  return { cash: 0, gems: 0, shards: 0, artifacts: [], passives: [], salvagedGems: 0, salvagedShards: 0, rolls: 0 };
}

function payOut(state: GameState, loot: LootBag, summary: ClaimSummary): GameState {
  let next = state;
  const cash = loot.cashMinutes * 60 * getCashPerSecond(next);
  next = grant(next, 'cash', cash);
  summary.cash += cash;

  let gems = loot.gems;
  let shards = loot.shards;
  for (const id of loot.artifacts) {
    if (ARTIFACT_BY_ID[id] && hasArtifactSpace(next)) {
      next = grantArtifact(next, id).state;
      summary.artifacts.push(id);
    } else {
      const salvage = EXPEDITION_CONFIG.salvageGems[ARTIFACT_BY_ID[id]?.rarity ?? 'common'];
      gems += salvage;
      summary.salvagedGems += salvage;
    }
  }
  // Passives have no storage limit: each copy unlocks or levels its Passive.
  for (const id of loot.passives) {
    if (!PASSIVE_BY_ID[id]) continue;
    next = grantPassive(next, id);
    summary.passives.push(id);
  }
  next = grant(next, 'gems', gems);
  next = grant(next, 'passiveShards', shards);
  summary.gems += gems;
  summary.shards += shards;
  return next;
}

/**
 * Pays out one Expedition. With `retrieve` the troop comes home; otherwise it
 * keeps going and its loot timer restarts from `now`.
 * Call advanceExpeditions() first so rewards due up to `now` are included.
 */
export function claimExpedition(
  state: GameState,
  d: DifficultyId,
  now: number,
  retrieve: boolean,
  summary: ClaimSummary = emptySummary(),
): { state: GameState; summary: ClaimSummary } | null {
  const run = state.expeditions.runs[d];
  if (!run) return null;
  let next = payOut(state, run.loot, summary);
  summary.rolls += run.rolls;
  const runs = { ...next.expeditions.runs };
  if (retrieve) {
    delete runs[d];
  } else {
    runs[d] = {
      ...run,
      claimedAt: now,
      // A run that was full has been waiting: start the next reward from now.
      nextRewardAt: run.nextRewardAt < now ? now + getRewardInterval(next, d, run.troopId) : run.nextRewardAt,
      rolls: 0,
      loot: emptyLoot(),
    };
  }
  next = { ...next, expeditions: { ...next.expeditions, runs, totalClaims: next.expeditions.totalClaims + 1 } };
  return { state: next, summary };
}

/** Claims every Expedition that has loot and keeps all troops running. */
export function claimAllExpeditions(state: GameState, now: number): { state: GameState; summary: ClaimSummary } {
  const summary = emptySummary();
  let next = state;
  for (const d of DIFFICULTIES) {
    const run = next.expeditions.runs[d.id];
    if (!run || (lootIsEmpty(run.loot) && now < getRunFullAt(next, run))) continue;
    next = claimExpedition(next, d.id, now, false, summary)!.state;
  }
  return { state: next, summary };
}

export function getPendingRolls(state: GameState): number {
  return Object.values(state.expeditions.runs).reduce((a, r) => a + r.rolls, 0);
}

export function difficultyFor(id: string): DifficultyDef | undefined {
  return isDifficultyId(id) ? DIFFICULTY_BY_ID[id] : undefined;
}
