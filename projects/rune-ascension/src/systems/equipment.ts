import { ARTIFACT_CONFIG, ARTIFACT_BY_ID, type ArtifactKind } from '../config/artifacts';
import { PET_BY_ID, PET_CONFIG, type StatBonus } from '../config/pets';
import { STORAGE_UPGRADES } from '../config/shop';
import type { Contribution, MultiplierStat } from './multipliers';
import type { GameState, ItemInstance } from './state';
import { getExtraSlots, getSystemPower } from './upgradeEffects';

/**
 * Shared rules for equippable items (Pets, Rings, Necklaces): slots, storage,
 * the Attunement power boost, stat scoring for "Equip Best", and turning
 * equipped items into multiplier contributions.
 */

/** How much each stat counts when ranking items for "Equip Best". */
const STAT_WEIGHTS: Record<MultiplierStat, number> = {
  cash: 1,
  gems: 1.4,
  gemSpeed: 1.2,
  runeLuck: 1.1,
  runeSpeed: 0.9,
  runeBulk: 0.9,
  runeXp: 0.7,
  rebirthGain: 0.8,
  runeClone: 1.5,
  expeditionRewards: 0.6,
  expeditionSpeed: 0.5,
  passiveLuck: 0.6,
  passiveSpeed: 0.4,
};

/** Attunement (Upgrade Tree) raises the bonus part of every Pet and Artifact stat. */
export function getEquipmentPower(state: GameState): number {
  return getSystemPower(state, 'equipment');
}

export function boostValue(value: number, power: number): number {
  return 1 + (value - 1) * (1 + power);
}

export function boostStats(stats: StatBonus, power: number): StatBonus {
  const out: StatBonus = {};
  for (const [stat, value] of Object.entries(stats) as [MultiplierStat, number][]) out[stat] = boostValue(value, power);
  return out;
}

/** Single number used to rank items; higher is better. */
export function scoreStats(stats: StatBonus): number {
  let score = 0;
  for (const [stat, value] of Object.entries(stats) as [MultiplierStat, number][]) score += Math.log(value) * STAT_WEIGHTS[stat];
  return score;
}

export function combineStats(list: StatBonus[], power: number): Contribution {
  const out: Contribution = {};
  for (const stats of list) {
    for (const [stat, value] of Object.entries(stats) as [MultiplierStat, number][]) {
      out[stat] = (out[stat] ?? 1) * boostValue(value, power);
    }
  }
  return out;
}

// ---------- Slots and storage ----------

export function getPetSlots(state: GameState): number {
  return PET_CONFIG.baseSlots + getExtraSlots(state, 'pet');
}

export function getArtifactSlots(state: GameState, kind: ArtifactKind): number {
  return ARTIFACT_CONFIG.baseSlots[kind] + getExtraSlots(state, kind);
}

export function getPetStorage(state: GameState): number {
  return PET_CONFIG.baseStorage + state.shop.storage.pets * STORAGE_UPGRADES.pets.perPurchase;
}

export function getArtifactStorage(state: GameState): number {
  return ARTIFACT_CONFIG.baseStorage + state.shop.storage.artifacts * STORAGE_UPGRADES.artifacts.perPurchase;
}

// ---------- Lookups ----------

export function petStats(item: ItemInstance): StatBonus {
  return PET_BY_ID[item.id]?.stats ?? {};
}

export function artifactStats(item: ItemInstance): StatBonus {
  return ARTIFACT_BY_ID[item.id]?.stats ?? {};
}

/** Picks the best `slots` items by score (ties: keep current order). */
export function pickBest(items: ItemInstance[], stats: (item: ItemInstance) => StatBonus, slots: number): number[] {
  return [...items]
    .sort((a, b) => scoreStats(stats(b)) - scoreStats(stats(a)))
    .slice(0, slots)
    .map((i) => i.uid);
}

/** The equipped item that would be swapped out first (lowest score). */
export function weakestEquipped(items: ItemInstance[], equipped: number[], stats: (item: ItemInstance) => StatBonus): ItemInstance | null {
  let worst: ItemInstance | null = null;
  for (const uid of equipped) {
    const item = items.find((i) => i.uid === uid);
    if (item && (!worst || scoreStats(stats(item)) < scoreStats(stats(worst)))) worst = item;
  }
  return worst;
}

/** Validates an instance list from a save: known ids, unique uids. */
export function sanitizeInstances(raw: unknown, isKnown: (id: string) => boolean): ItemInstance[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: ItemInstance[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { uid, id, locked } = entry as Record<string, unknown>;
    if (typeof uid !== 'number' || !Number.isInteger(uid) || uid < 1 || seen.has(uid)) continue;
    if (typeof id !== 'string' || !isKnown(id)) continue;
    seen.add(uid);
    out.push({ uid, id, locked: locked === true });
  }
  return out;
}

/** Keeps equipped uids that exist, without duplicates, up to the slot count. */
export function sanitizeEquipped(raw: unknown, owned: ItemInstance[], slots: number, accept: (item: ItemInstance) => boolean = () => true): number[] {
  if (!Array.isArray(raw)) return [];
  const out: number[] = [];
  for (const uid of raw) {
    const item = owned.find((i) => i.uid === uid);
    if (item && accept(item) && !out.includes(item.uid) && out.length < slots) out.push(item.uid);
  }
  return out;
}

export function sanitizeCounts(raw: unknown, isKnown: (id: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isKnown(id) && typeof value === 'number' && Number.isFinite(value) && value > 0) out[id] = Math.floor(value);
  }
  return out;
}
