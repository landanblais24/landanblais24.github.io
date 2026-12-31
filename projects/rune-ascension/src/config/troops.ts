import type { Rarity } from '../data/rarities';

/**
 * Troops: bought once with Cash, then trained with more Cash. Power decides
 * which Expedition difficulties a troop may join; bonuses apply to the
 * Expedition the troop is on. Troops are kept through Rebirths.
 */

export interface TroopBonuses {
  /** +x Expedition reward amounts (0.1 = +10%). */
  loot?: number;
  /** +x Expedition speed. */
  speed?: number;
  /** +x weight for rare rewards (Artifacts, exclusives). */
  rare?: number;
}

export interface TroopDef {
  id: string;
  name: string;
  art: string;
  rarity: Rarity;
  /** Cash price to recruit. */
  cost: number;
  /** Power at level 1. */
  power: number;
  bonuses: TroopBonuses;
  description: string;
}

export const TROOP_CONFIG = {
  /** Expeditions that can run at once before Barracks upgrades. */
  baseSlots: 2,
  maxLevel: 10,
  /** Training from level L to L+1 costs recruit cost x growth^L. */
  trainCostGrowth: 4,
  /** +x of base power per level above 1. */
  powerPerLevel: 0.2,
};

export const TROOPS: TroopDef[] = [
  { id: 'militia', name: 'Militia', art: '🧑‍🌾', rarity: 'common', cost: 1e4, power: 10, bonuses: {}, description: 'Eager volunteers with pitchforks.' },
  { id: 'scout', name: 'Scout', art: '🏃', rarity: 'common', cost: 5e5, power: 20, bonuses: { speed: 0.1 }, description: 'Light on their feet, quick to return.' },
  { id: 'shieldbearer', name: 'Shieldbearer', art: '🛡️', rarity: 'uncommon', cost: 2.5e7, power: 40, bonuses: { loot: 0.1 }, description: 'Carries a shield and a very big bag.' },
  { id: 'ranger', name: 'Ranger', art: '🏹', rarity: 'uncommon', cost: 2e9, power: 75, bonuses: { rare: 0.15 }, description: 'Spots treasure from a mile away.' },
  { id: 'knight', name: 'Knight', art: '⚔️', rarity: 'rare', cost: 5e11, power: 140, bonuses: { loot: 0.25 }, description: 'Sworn to bring back every coin.' },
  { id: 'battle_mage', name: 'Battle Mage', art: '🧙', rarity: 'rare', cost: 1e14, power: 260, bonuses: { speed: 0.2, rare: 0.1 }, description: 'Teleports short distances. Mostly.' },
  { id: 'griffin_rider', name: 'Griffin Rider', art: '🦅', rarity: 'epic', cost: 1e18, power: 480, bonuses: { speed: 0.35 }, description: 'Flies over the hard parts.' },
  { id: 'dragon_knight', name: 'Dragon Knight', art: '🐲', rarity: 'legendary', cost: 1e23, power: 900, bonuses: { loot: 0.6, rare: 0.2 }, description: 'Nobody argues about who keeps the loot.' },
  { id: 'void_warden', name: 'Void Warden', art: '🌑', rarity: 'mythic', cost: 1e29, power: 1700, bonuses: { loot: 0.4, rare: 0.5 }, description: 'Walks paths that are not on any map.' },
  {
    id: 'starforged_titan',
    name: 'Starforged Titan',
    art: '🗿',
    rarity: 'secret',
    cost: 1e36,
    power: 3200,
    bonuses: { loot: 0.5, speed: 0.5, rare: 0.5 },
    description: 'Woke up when the Hidden Altar opened.',
  },
];

export const TROOP_BY_ID: Record<string, TroopDef> = Object.fromEntries(TROOPS.map((t) => [t.id, t]));
