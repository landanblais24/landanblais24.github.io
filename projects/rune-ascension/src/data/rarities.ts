/**
 * Shared rarity scale used by Runes, Pets, Artifacts, Passives and Troops.
 * Colours are used for borders, glows and reveal effects across the UI.
 */
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'] as const;
export type Rarity = (typeof RARITIES)[number];

export interface RarityInfo {
  label: string;
  color: string;
  glow: string;
  /** Higher tiers get bigger reveal animations. */
  tier: number;
}

export const RARITY_INFO: Record<Rarity, RarityInfo> = {
  common: { label: 'Common', color: '#cbd5e1', glow: '#94a3b8', tier: 0 },
  uncommon: { label: 'Uncommon', color: '#4ade80', glow: '#22c55e', tier: 1 },
  rare: { label: 'Rare', color: '#38bdf8', glow: '#0ea5e9', tier: 2 },
  epic: { label: 'Epic', color: '#c084fc', glow: '#a855f7', tier: 3 },
  legendary: { label: 'Legendary', color: '#fbbf24', glow: '#f59e0b', tier: 4 },
  mythic: { label: 'Mythic', color: '#fb7185', glow: '#f43f5e', tier: 5 },
  secret: { label: 'Secret', color: '#f0abfc', glow: '#e879f9', tier: 6 },
};
