import type { Rarity } from '../data/rarities';
import type { StatBonus } from './pets';

/**
 * Artifact balancing: Rings and Necklaces.
 *
 * Sources:
 *   shop       - always for sale in the Gem Shop, and in the Artifact Cache
 *   milestone  - granted by a Rebirth, Prestige or Ultra Prestige milestone
 *   expedition - exclusive Expedition rewards (Phase 5)
 */

export type ArtifactKind = 'ring' | 'necklace';
export type ArtifactSource = 'shop' | 'milestone' | 'expedition';

export interface ArtifactDef {
  id: string;
  name: string;
  kind: ArtifactKind;
  rarity: Rarity;
  /** Gem colour shown on the artifact icon. */
  gem: string;
  source: ArtifactSource;
  stats: StatBonus;
}

export const ARTIFACT_CONFIG = {
  baseSlots: { ring: 3, necklace: 3 } as Record<ArtifactKind, number>,
  baseStorage: 40,
};

export const ARTIFACTS: ArtifactDef[] = [
  // Rings boost Gems and Rune Speed.
  { id: 'copper_loop', name: 'Copper Loop', kind: 'ring', rarity: 'common', gem: '#f59e0b', source: 'shop', stats: { gems: 1.12, runeSpeed: 1.03 } },
  { id: 'silver_band', name: 'Silver Band', kind: 'ring', rarity: 'uncommon', gem: '#e2e8f0', source: 'shop', stats: { gems: 1.17, runeSpeed: 1.06 } },
  { id: 'jade_ring', name: 'Jade Ring', kind: 'ring', rarity: 'uncommon', gem: '#34d399', source: 'shop', stats: { gems: 1.24, runeSpeed: 1.04 } },
  { id: 'sapphire_signet', name: 'Sapphire Signet', kind: 'ring', rarity: 'rare', gem: '#3b82f6', source: 'shop', stats: { gems: 1.3, runeSpeed: 1.1 } },
  { id: 'ruby_coil', name: 'Ruby Coil', kind: 'ring', rarity: 'rare', gem: '#ef4444', source: 'shop', stats: { gems: 1.42, runeSpeed: 1.07 } },
  { id: 'phoenix_band', name: 'Phoenix Band', kind: 'ring', rarity: 'epic', gem: '#fb923c', source: 'milestone', stats: { gems: 1.64, runeSpeed: 1.18 } },
  { id: 'starforged_ring', name: 'Starforged Ring', kind: 'ring', rarity: 'legendary', gem: '#facc15', source: 'shop', stats: { gems: 2.2, runeSpeed: 1.17 } },
  { id: 'tidecaller_ring', name: 'Tidecaller Ring', kind: 'ring', rarity: 'epic', gem: '#22d3ee', source: 'expedition', stats: { gems: 1.59, runeSpeed: 1.17 } },
  { id: 'ring_of_echoes', name: 'Ring of Echoes', kind: 'ring', rarity: 'legendary', gem: '#a78bfa', source: 'expedition', stats: { gems: 2.38, runeSpeed: 1.2 } },
  { id: 'voidheart_ring', name: 'Voidheart Ring', kind: 'ring', rarity: 'mythic', gem: '#6366f1', source: 'expedition', stats: { gems: 2.96, runeSpeed: 1.48 } },
  { id: 'ascendant_halo', name: 'Ascendant Halo', kind: 'ring', rarity: 'mythic', gem: '#f0abfc', source: 'milestone', stats: { gems: 4, runeSpeed: 1.37 } },

  // Necklaces boost Cash and Rune Bulk.
  { id: 'twine_pendant', name: 'Twine Pendant', kind: 'necklace', rarity: 'common', gem: '#a3a3a3', source: 'shop', stats: { cash: 1.21, runeBulk: 1.12 } },
  { id: 'amber_charm', name: 'Amber Charm', kind: 'necklace', rarity: 'uncommon', gem: '#f59e0b', source: 'shop', stats: { cash: 1.6, runeBulk: 1.17 } },
  { id: 'moonstone_locket', name: 'Moonstone Locket', kind: 'necklace', rarity: 'rare', gem: '#c7d2fe', source: 'shop', stats: { cash: 1.85, runeBulk: 1.42 } },
  { id: 'owl_feather_torc', name: 'Owl Feather Torc', kind: 'necklace', rarity: 'rare', gem: '#d6d3d1', source: 'shop', stats: { cash: 2.2, runeBulk: 1.3 } },
  { id: 'ember_torc', name: 'Ember Torc', kind: 'necklace', rarity: 'epic', gem: '#f97316', source: 'milestone', stats: { cash: 3.13, runeBulk: 1.9 } },
  { id: 'comet_chain', name: 'Comet Chain', kind: 'necklace', rarity: 'epic', gem: '#7dd3fc', source: 'shop', stats: { cash: 3.4, runeBulk: 1.51 } },
  { id: 'celestial_amulet', name: 'Celestial Amulet', kind: 'necklace', rarity: 'legendary', gem: '#fde68a', source: 'shop', stats: { cash: 4.4, runeBulk: 2.2 } },
  { id: 'wayfarer_compass', name: "Wayfarer's Compass", kind: 'necklace', rarity: 'rare', gem: '#2dd4bf', source: 'expedition', stats: { cash: 2.38, runeBulk: 1.34 } },
  { id: 'kraken_tooth', name: 'Kraken Tooth', kind: 'necklace', rarity: 'legendary', gem: '#e0f2fe', source: 'expedition', stats: { cash: 4.91, runeBulk: 2.38 } },
  { id: 'heart_of_abyss', name: 'Heart of the Abyss', kind: 'necklace', rarity: 'mythic', gem: '#be123c', source: 'expedition', stats: { cash: 13.42, runeBulk: 2.96 } },
  { id: 'crown_of_renewal', name: 'Crown of Renewal', kind: 'necklace', rarity: 'legendary', gem: '#fbbf24', source: 'milestone', stats: { cash: 5.25, runeBulk: 2.5 } },
];

export const ARTIFACT_BY_ID: Record<string, ArtifactDef> = Object.fromEntries(ARTIFACTS.map((a) => [a.id, a]));

export const SOURCE_LABEL: Record<ArtifactSource, string> = {
  shop: 'Gem Shop',
  milestone: 'Milestone reward',
  expedition: 'Expedition exclusive',
};
