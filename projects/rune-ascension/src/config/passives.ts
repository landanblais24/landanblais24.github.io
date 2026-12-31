import type { Rarity } from '../data/rarities';
import type { MultiplierStat } from '../systems/multipliers';

/**
 * Passives (reworked in Phase 7): rolled at the Passive Altar with Passive Shards.
 *
 * Every roll picks one Passive from a single pool with the rates below (Passive
 * Luck shifts them toward rarer Passives). The first copy unlocks it at level 1.
 * Levels are bought with Passive Shards (mainly from Expeditions): each level has
 * a Shard cost, and every duplicate fills part of that cost for free. Rarer
 * Passives start stronger, have more stat lines and more levels, and cost more. Equipped Passives (one of
 * each, up to the slot count) add their stats to the multiplier table.
 *
 * Exclusive Passives are not in the pool: they only drop on the Secret Expedition.
 */

export interface PassiveStatLine {
  stat: MultiplierStat;
  /** Multiplier at level 1. */
  min: number;
  /** Multiplier at the rarity's max level (grows geometrically in between). */
  max: number;
}

export interface PassiveDef {
  id: string;
  name: string;
  /** Emoji glyph drawn inside the hexagon frame. */
  art: string;
  rarity: Rarity;
  description: string;
  /** Roll weight in percent (the pool adds up to 100). 0 for exclusives. */
  rate: number;
  stats: PassiveStatLine[];
  exclusive?: boolean;
}

export const PASSIVE_CONFIG = {
  /** Shards per roll. */
  rollCost: 25,
  /** Max level per rarity: rarer Passives have more upgrade potential. */
  maxLevels: { common: 20, uncommon: 25, rare: 30, epic: 40, legendary: 50, mythic: 60, secret: 75 } as Record<Rarity, number>,
  /** Shards for level 1 -> 2; each further level costs upgradeGrowth times more (steep for rare Passives). */
  upgradeCost: { common: 15, uncommon: 20, rare: 30, epic: 40, legendary: 60, mythic: 100, secret: 200 } as Record<Rarity, number>,
  upgradeGrowth: { common: 1.14, uncommon: 1.15, rare: 1.15, epic: 1.16, legendary: 1.17, mythic: 1.18, secret: 1.19 } as Record<Rarity, number>,
  /** A duplicate is worth this many level-1 upgrade costs of Shard progress. */
  duplicateValue: 1,
  /** Passive Speed can never make Auto Roll faster than this. */
  minAutoRollMs: 200,
  /** Roll animation length before Passive Speed (and its floor). */
  rollAnimMs: 650,
  minRollAnimMs: 120,
  baseSlots: 3,
  /** Shards returned for a duplicate of a Passive that is already at max level. */
  maxedRefund: 10,
  /** Time between automatic rolls. */
  autoRollMs: 1_200,
  /** Rebirths (best ever) needed for Auto Roll and for rolling 5 at once. */
  autoRollRebirths: 10,
  bulkRollRebirths: 5_000,
  bulkRollCount: 5,
  /** Shards for a Passive an Expedition finds when its loot bag has no room. */
  salvageShards: { common: 4, uncommon: 8, rare: 16, epic: 40, legendary: 100, mythic: 250, secret: 1000 } as Record<Rarity, number>,
};

const l = (stat: MultiplierStat, min: number, max: number): PassiveStatLine => ({ stat, min, max });

export const PASSIVES: PassiveDef[] = [
  {
    id: 'pocket_change', name: 'Pocket Change', art: '🪙', rarity: 'common', rate: 30,
    description: 'A little extra in every pocket.',
    stats: [l('cash', 1.2, 1.6)],
  },
  {
    id: 'lucky_thread', name: 'Lucky Thread', art: '🧵', rarity: 'common', rate: 20,
    description: 'Tied around the wrist for luck.',
    stats: [l('runeLuck', 1.05, 1.2), l('cash', 1.1, 1.3)],
  },
  {
    id: 'study_habit', name: 'Study Habit', art: '📖', rarity: 'uncommon', rate: 15,
    description: 'Duplicate Runes teach you more.',
    stats: [l('runeXp', 1.15, 1.5), l('gems', 1.05, 1.15)],
  },
  {
    id: 'trailblazer', name: 'Trailblazer', art: '🥾', rarity: 'uncommon', rate: 10,
    description: 'Troops know the shortcuts, and where the coins are buried.',
    stats: [l('expeditionSpeed', 1.05, 1.15), l('expeditionRewards', 1.1, 1.3), l('cash', 1.2, 1.6)],
  },
  {
    id: 'golden_pulse', name: 'Golden Pulse', art: '💛', rarity: 'rare', rate: 8,
    description: 'Cash flows with every heartbeat.',
    stats: [l('cash', 1.8, 3.5), l('gems', 1.05, 1.2), l('gemSpeed', 1.03, 1.1)],
  },
  {
    id: 'four_leaf', name: 'Four-Leaf', art: '🍀', rarity: 'rare', rate: 6,
    description: 'Rare Runes find you more often.',
    stats: [l('runeLuck', 1.15, 1.5), l('runeBulk', 1.05, 1.2), l('cash', 1.5, 2.5)],
  },
  {
    id: 'midas_spark', name: 'Midas Spark', art: '🔥', rarity: 'epic', rate: 4.5,
    description: 'Everything you touch turns to Cash.',
    stats: [l('cash', 2.5, 5), l('gems', 1.1, 1.3), l('runeSpeed', 1.05, 1.15), l('runeXp', 1.2, 1.6)],
  },
  {
    id: 'windstep', name: 'Windstep', art: '🌪️', rarity: 'epic', rate: 3,
    description: 'Hands and feet move like the wind.',
    stats: [l('runeSpeed', 1.1, 1.25), l('expeditionSpeed', 1.1, 1.25), l('gemSpeed', 1.05, 1.15), l('cash', 1.8, 3.5)],
  },
  {
    id: 'dragons_hoard', name: "Dragon's Hoard", art: '🐉', rarity: 'legendary', rate: 1.8,
    description: 'A mountain of gold that keeps growing.',
    stats: [l('cash', 4, 9), l('gems', 1.2, 1.5), l('runeLuck', 1.15, 1.4), l('expeditionRewards', 1.2, 1.6), l('runeBulk', 1.1, 1.3)],
  },
  {
    id: 'fate_weaver', name: 'Fate Weaver', art: '🕸️', rarity: 'legendary', rate: 1.2,
    description: 'Pulls the threads of every roll.',
    stats: [l('runeLuck', 1.3, 1.8), l('runeXp', 1.3, 1.8), l('runeBulk', 1.1, 1.3), l('cash', 3, 7), l('gems', 1.15, 1.4)],
  },
  {
    id: 'sunforge_heart', name: 'Sunforge Heart', art: '☀️', rarity: 'mythic', rate: 0.4,
    description: 'A star beats where your heart was.',
    stats: [l('cash', 6, 15), l('gems', 1.5, 2.2), l('gemSpeed', 1.15, 1.35), l('runeLuck', 1.3, 1.7), l('runeSpeed', 1.1, 1.3), l('expeditionRewards', 1.3, 1.8)],
  },
  {
    id: 'chronoshift', name: 'Chronoshift', art: '⏳', rarity: 'mythic', rate: 0.1,
    description: 'Bend time around the Gem timer, the altar and the road.',
    stats: [l('gemSpeed', 1.2, 1.5), l('runeSpeed', 1.2, 1.5), l('expeditionSpeed', 1.2, 1.5), l('cash', 8, 20), l('gems', 1.6, 2.4), l('runeXp', 1.5, 2.5)],
  },
  {
    id: 'first_echo', name: 'Echo of the First Rune', art: '🌀', rarity: 'secret', rate: 0, exclusive: true,
    description: 'Found only at the end of the Secret Expedition.',
    stats: [
      l('cash', 15, 40), l('gems', 2, 3.5), l('runeLuck', 1.5, 2.5), l('runeXp', 1.6, 2.6),
      l('runeBulk', 1.2, 1.6), l('gemSpeed', 1.2, 1.5), l('expeditionRewards', 1.5, 2.5),
    ],
  },
];

export const PASSIVE_BY_ID: Record<string, PassiveDef> = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

/** Passives from before the Phase 7 rework, mapped to the closest Passive of the same rarity (old saves). */
export const RETIRED_PASSIVES: Record<string, string> = {
  gem_glint: 'lucky_thread',
  quick_hands: 'pocket_change',
  merchants_eye: 'trailblazer',
  glimmer: 'study_habit',
  scavenger: 'four_leaf',
  crystal_pulse: 'golden_pulse',
  arcane_recall: 'midas_spark',
  gem_tide: 'windstep',
  warlords_banner: 'dragons_hoard',
};
