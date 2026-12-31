import type { Rarity } from '../data/rarities';
import type { MultiplierStat } from '../systems/multipliers';

/**
 * Pet and Capsule balancing.
 *
 * Every Pet multiplies one or more stats while equipped (x value). Capsules
 * are bought with Gems and hatch one Pet from their table, picked by weight.
 * Higher Capsules unlock with Rebirths and hold stronger Pets.
 */

export type StatBonus = Partial<Record<MultiplierStat, number>>;

export interface PetDef {
  id: string;
  name: string;
  /** Emoji used as the Pet's portrait. */
  art: string;
  rarity: Rarity;
  capsule: CapsuleId;
  /** Relative chance inside its Capsule. */
  weight: number;
  stats: StatBonus;
}

export type CapsuleId = 'sprout' | 'tide' | 'astral' | 'void' | 'radiant';

export interface CapsuleDef {
  id: CapsuleId;
  name: string;
  description: string;
  color: string;
  color2: string;
  cost: number;
  /** Rebirths needed to buy it. */
  rebirths: number;
}

export const PET_CONFIG = {
  baseSlots: 2,
  baseStorage: 50,
  /** Capsules that can be hatched at once. */
  bulkOptions: [1, 3, 10] as const,
};

export const CAPSULES: CapsuleDef[] = [
  {
    id: 'sprout',
    name: 'Sprout Capsule',
    description: 'Warm and wobbly. Something small is stirring inside.',
    color: '#4ade80',
    color2: '#a3e635',
    cost: 60,
    rebirths: 0,
  },
  {
    id: 'tide',
    name: 'Tide Capsule',
    description: 'Fished from the deep, still dripping with seawater.',
    color: '#38bdf8',
    color2: '#2dd4bf',
    cost: 500,
    rebirths: 1,
  },
  {
    id: 'astral',
    name: 'Astral Capsule',
    description: 'It hums like a distant star.',
    color: '#a78bfa',
    color2: '#f0abfc',
    cost: 4_000,
    rebirths: 100,
  },
  {
    id: 'void',
    name: 'Void Capsule',
    description: 'Light bends around its shell. Handle with care.',
    color: '#818cf8',
    color2: '#1e1b4b',
    cost: 30_000,
    rebirths: 5_000,
  },
  {
    id: 'radiant',
    name: 'Radiant Capsule',
    description: 'Too bright to look at directly. Legends hatch here.',
    color: '#facc15',
    color2: '#fb7185',
    cost: 250_000,
    rebirths: 10_000,
  },
];

export const PETS: PetDef[] = [
  // Sprout
  { id: 'moss_mouse', name: 'Moss Mouse', art: '🐭', rarity: 'common', capsule: 'sprout', weight: 45, stats: { cash: 1.3 } },
  { id: 'pebble_pup', name: 'Pebble Pup', art: '🐶', rarity: 'common', capsule: 'sprout', weight: 30, stats: { gems: 1.1 } },
  { id: 'dew_frog', name: 'Dewdrop Frog', art: '🐸', rarity: 'uncommon', capsule: 'sprout', weight: 17, stats: { runeLuck: 1.12 } },
  { id: 'ember_kit', name: 'Ember Kit', art: '🦊', rarity: 'rare', capsule: 'sprout', weight: 7, stats: { cash: 1.8, runeSpeed: 1.08 } },
  { id: 'lumen_moth', name: 'Lumen Moth', art: '🦋', rarity: 'epic', capsule: 'sprout', weight: 1, stats: { gems: 1.35, gemSpeed: 1.1 } },

  // Tide
  { id: 'reef_crab', name: 'Reef Crab', art: '🦀', rarity: 'uncommon', capsule: 'tide', weight: 40, stats: { cash: 2 } },
  { id: 'bubble_otter', name: 'Bubble Otter', art: '🦦', rarity: 'uncommon', capsule: 'tide', weight: 30, stats: { gems: 1.25 } },
  { id: 'coral_seahorse', name: 'Coral Seahorse', art: '🐠', rarity: 'rare', capsule: 'tide', weight: 20, stats: { runeLuck: 1.25, runeXp: 1.2 } },
  { id: 'storm_ray', name: 'Storm Ray', art: '🐬', rarity: 'epic', capsule: 'tide', weight: 8.5, stats: { cash: 2.5, gemSpeed: 1.12 } },
  { id: 'abyss_leviathan', name: 'Abyss Leviathan', art: '🐋', rarity: 'legendary', capsule: 'tide', weight: 1.5, stats: { cash: 4, gems: 1.4 } },

  // Astral
  { id: 'comet_fox', name: 'Comet Fox', art: '🦊', rarity: 'rare', capsule: 'astral', weight: 42, stats: { cash: 3 } },
  { id: 'nebula_owl', name: 'Nebula Owl', art: '🦉', rarity: 'rare', capsule: 'astral', weight: 33, stats: { runeXp: 1.5, runeLuck: 1.25 } },
  { id: 'star_stag', name: 'Star Stag', art: '🦌', rarity: 'epic', capsule: 'astral', weight: 19, stats: { gems: 1.6, runeSpeed: 1.15 } },
  { id: 'orbit_wyrm', name: 'Orbit Wyrm', art: '🐉', rarity: 'legendary', capsule: 'astral', weight: 5.5, stats: { cash: 5, expeditionSpeed: 1.15 } },
  { id: 'eclipse_phoenix', name: 'Eclipse Phoenix', art: '🐦‍🔥', rarity: 'mythic', capsule: 'astral', weight: 0.5, stats: { cash: 8, gems: 1.8, runeLuck: 1.4 } },

  // Void
  { id: 'rift_wisp', name: 'Rift Wisp', art: '👻', rarity: 'epic', capsule: 'void', weight: 45, stats: { cash: 4, runeSpeed: 1.15 } },
  { id: 'shade_panther', name: 'Shade Panther', art: '🐈‍⬛', rarity: 'epic', capsule: 'void', weight: 35, stats: { gems: 1.8 } },
  { id: 'null_serpent', name: 'Null Serpent', art: '🐍', rarity: 'legendary', capsule: 'void', weight: 16, stats: { cash: 6, expeditionRewards: 1.3 } },
  { id: 'void_kraken', name: 'Void Kraken', art: '🦑', rarity: 'mythic', capsule: 'void', weight: 3.9, stats: { cash: 10, gems: 2, runeXp: 1.6 } },
  { id: 'paradox_cat', name: 'Paradox Cat', art: '🐱', rarity: 'secret', capsule: 'void', weight: 0.1, stats: { cash: 25, gems: 2.5, runeLuck: 2 } },

  // Radiant
  { id: 'prism_golem', name: 'Prism Golem', art: '🗿', rarity: 'legendary', capsule: 'radiant', weight: 50, stats: { cash: 8, runeXp: 1.5 } },
  { id: 'halo_lion', name: 'Halo Lion', art: '🦁', rarity: 'legendary', capsule: 'radiant', weight: 35, stats: { gems: 2.2, gemSpeed: 1.2 } },
  { id: 'seraph_drake', name: 'Seraph Drake', art: '🐲', rarity: 'mythic', capsule: 'radiant', weight: 12, stats: { cash: 15, runeLuck: 1.6 } },
  { id: 'aurora_titan', name: 'Aurora Titan', art: '🦣', rarity: 'mythic', capsule: 'radiant', weight: 2.95, stats: { gems: 2.5, expeditionRewards: 1.6, expeditionSpeed: 1.25 } },
  { id: 'first_spark', name: 'The First Spark', art: '✨', rarity: 'secret', capsule: 'radiant', weight: 0.05, stats: { cash: 50, gems: 3, runeLuck: 2.5, runeSpeed: 1.5 } },
];

export const CAPSULE_BY_ID = Object.fromEntries(CAPSULES.map((c) => [c.id, c])) as Record<CapsuleId, CapsuleDef>;
export const PET_BY_ID: Record<string, PetDef> = Object.fromEntries(PETS.map((p) => [p.id, p]));

export function petsInCapsule(id: CapsuleId): PetDef[] {
  return PETS.filter((p) => p.capsule === id);
}

export function isCapsuleId(value: string): value is CapsuleId {
  return value in CAPSULE_BY_ID;
}
