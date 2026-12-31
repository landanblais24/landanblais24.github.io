import { ARTIFACTS, type ArtifactDef } from '../config/artifacts';
import { SHOP_CONFIG, STORAGE_UPGRADES, type StorageKind } from '../config/shop';
import type { Rng } from '../utils/rng';
import { grantArtifact, hasArtifactSpace } from './artifacts';
import { getArtifactStorage } from './equipment';
import { canAfford, spend } from './currency';
import type { GameState } from './state';

/** Artifacts that can be bought: only shop-sourced ones with a non-zero rarity weight. */
export const SHOP_POOL: ArtifactDef[] = ARTIFACTS.filter((a) => a.source === 'shop' && SHOP_CONFIG.rarityWeights[a.rarity] > 0);

function pickWeighted(pool: ArtifactDef[], rng: Rng): ArtifactDef {
  const total = pool.reduce((a, d) => a + SHOP_CONFIG.rarityWeights[d.rarity], 0);
  let r = rng() * total;
  for (const def of pool) {
    r -= SHOP_CONFIG.rarityWeights[def.rarity];
    if (r < 0) return def;
  }
  return pool[pool.length - 1];
}

export type ShopFailure = 'unknown' | 'funds' | 'storage' | 'max';

/** Gem price of one shop Artifact. */
export function getShopPrice(def: ArtifactDef): number {
  return SHOP_CONFIG.prices[def.rarity];
}

/** Free Artifact storage slots. */
export function getFreeArtifactSpace(state: GameState): number {
  return Math.max(0, getArtifactStorage(state) - state.artifacts.owned.length);
}

/** How many of one shop Artifact can be bought right now: limited only by Gems and free storage. */
export function getMaxBuyable(state: GameState, artifactId: string): number {
  const def = SHOP_POOL.find((a) => a.id === artifactId);
  if (!def) return 0;
  return Math.min(Math.floor(state.currencies.gems / getShopPrice(def)), getFreeArtifactSpace(state));
}

/**
 * Buys `amount` copies of a shop Artifact (Infinity = as many as possible). There is no stock:
 * every shop Artifact can be bought any number of times. All or nothing for a fixed amount.
 */
export function buyArtifact(
  state: GameState,
  artifactId: string,
  amount = 1,
): { ok: true; state: GameState; artifactId: string; bought: number; cost: number } | { ok: false; reason: ShopFailure } {
  const def = SHOP_POOL.find((a) => a.id === artifactId);
  if (!def) return { ok: false, reason: 'unknown' };
  const price = getShopPrice(def);
  const count = amount === Infinity ? getMaxBuyable(state, artifactId) : Math.max(1, Math.floor(amount));
  if (count < 1) return { ok: false, reason: state.currencies.gems < price ? 'funds' : 'storage' };
  if (!hasArtifactSpace(state, count)) return { ok: false, reason: 'storage' };
  const cost = price * count;
  let next = spend(state, 'gems', cost);
  if (!next) return { ok: false, reason: 'funds' };
  for (let i = 0; i < count; i++) next = grantArtifact(next, artifactId).state;
  return { ok: true, state: next, artifactId, bought: count, cost };
}

/** Chance of each shop Artifact from the Artifact Cache (0..1). */
export function getCacheOdds(): { artifact: ArtifactDef; chance: number }[] {
  const total = SHOP_POOL.reduce((a, d) => a + SHOP_CONFIG.rarityWeights[d.rarity], 0);
  return SHOP_POOL.map((artifact) => ({ artifact, chance: SHOP_CONFIG.rarityWeights[artifact.rarity] / total }));
}

/** Opens `count` Artifact Caches at once (no limit besides Gems and storage). */
export function openArtifactCache(
  state: GameState,
  rng: Rng,
  count = 1,
): { ok: true; state: GameState; artifactId: string; artifactIds: string[] } | { ok: false; reason: ShopFailure } {
  const amount = Math.max(1, Math.floor(count));
  if (!hasArtifactSpace(state, amount)) return { ok: false, reason: 'storage' };
  const paid = spend(state, 'gems', SHOP_CONFIG.cachePrice * amount);
  if (!paid) return { ok: false, reason: 'funds' };
  let next = paid;
  const artifactIds: string[] = [];
  for (let i = 0; i < amount; i++) {
    const artifact = pickWeighted(SHOP_POOL, rng);
    next = grantArtifact(next, artifact.id).state;
    artifactIds.push(artifact.id);
  }
  return {
    ok: true,
    artifactId: artifactIds[0],
    artifactIds,
    state: { ...next, shop: { ...next.shop, cachesOpened: next.shop.cachesOpened + amount } },
  };
}

export function getStorageCost(kind: StorageKind, purchased: number): number {
  const cfg = STORAGE_UPGRADES[kind];
  return Math.ceil(cfg.baseCost * Math.pow(cfg.costGrowth, purchased));
}

export function buyStorage(state: GameState, kind: StorageKind): { ok: true; state: GameState } | { ok: false; reason: ShopFailure } {
  const purchased = state.shop.storage[kind];
  if (purchased >= STORAGE_UPGRADES[kind].max) return { ok: false, reason: 'max' };
  const cost = getStorageCost(kind, purchased);
  if (!canAfford(state, 'gems', cost)) return { ok: false, reason: 'funds' };
  const paid = spend(state, 'gems', cost)!;
  return { ok: true, state: { ...paid, shop: { ...paid.shop, storage: { ...paid.shop.storage, [kind]: purchased + 1 } } } };
}
