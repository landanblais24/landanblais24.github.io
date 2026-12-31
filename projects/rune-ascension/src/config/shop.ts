import type { Rarity } from '../data/rarities';

/**
 * Gem Shop balancing. Every shop Artifact is always for sale, with no stock or
 * rotation: buy as many as Gems and Artifact storage allow.
 */
export const SHOP_CONFIG = {
  /** How likely each rarity is to come out of the Artifact Cache (0 = not in the shop). */
  rarityWeights: { common: 36, uncommon: 30, rare: 20, epic: 10, legendary: 4, mythic: 0, secret: 0 } as Record<Rarity, number>,
  /** Gem price of a shop Artifact by rarity. */
  prices: { common: 80, uncommon: 250, rare: 900, epic: 4_000, legendary: 25_000, mythic: 150_000, secret: 1e6 } as Record<Rarity, number>,
  /** Artifact Cache: a random shop Artifact, rolled with the weights above. */
  cachePrice: 600,
};

/** Repeatable purchases that raise inventory limits. */
export const STORAGE_UPGRADES = {
  pets: { name: 'Pet Storage', description: '+10 Pet storage', perPurchase: 10, baseCost: 150, costGrowth: 1.7, max: 10 },
  artifacts: { name: 'Artifact Storage', description: '+10 Artifact storage', perPurchase: 10, baseCost: 150, costGrowth: 1.7, max: 10 },
} as const;
export type StorageKind = keyof typeof STORAGE_UPGRADES;
