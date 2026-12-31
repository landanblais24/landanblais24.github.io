import type { IconName } from '../components/ui/Icon';
import type { PageId } from './navigation';
import type { MultiplierStat } from '../systems/multipliers';
import type { RuneCategoryId } from './runes';
import { describeExpansion, RUNE_EXPANSIONS } from './runeExpansions';

/**
 * Upgrade Tree balancing. Every node costs Gems:
 *   cost(level) = baseCost * costGrowth ^ level * (level + 1) ^ costPower   (level = levels already bought)
 *
 * Effects:
 *   stat/add   -> multiplier 1 + perLevel * level
 *   stat/mult  -> multiplier perLevel ^ level
 *   curve      -> long branches (hundreds of levels): additive first, then multiplicative, plus
 *                 milestone jumps (see StatCurve). Values are computed exactly with fixed-point bigints.
 *   expansion  -> adds that Rune Expansion's Runes to their category (config/runeExpansions.ts)
 *   flag       -> unlocks a feature (Auto Open, Secret Runes ...)
 *   offlineCap -> extra offline time per level
 *   rebirthDiscount -> Rebirth cost x (1 - perLevel) ^ level
 *   headStart  -> after a Rebirth, start with perLevel * level of the Rebirth cost
 *   gemsPerRebirth -> Gems x (1 + perLevel * level * log10(1 + rebirths))
 *   slot / systemPower -> read by the Pet, Artifact, Expedition and Passive systems
 *   runeLevels -> every Rune stat line can level perLevel * level further
 */

export type BranchId = 'core' | 'runes' | 'gems' | 'equipment' | 'expeditions' | 'special' | 'expansion';

/**
 * Long upgrade curve. Value at level L:
 *   (1 + addPerLevel * min(L, addLevels)) * multPerLevel ^ max(0, L - addLevels) * milestoneMult ^ floor(L / milestoneEvery)
 * Additive early so the first levels feel like before, multiplicative later so it keeps scaling.
 */
export interface StatCurve {
  addPerLevel: number;
  addLevels: number;
  multPerLevel: number;
  milestoneEvery?: number;
  milestoneMult?: number;
}

export type UpgradeEffect =
  | { kind: 'stat'; stat: MultiplierStat; mode: 'add' | 'mult'; perLevel: number }
  | { kind: 'curve'; stat: MultiplierStat; curve: StatCurve }
  | { kind: 'expansion'; category: RuneCategoryId }
  | { kind: 'flag'; flag: FeatureFlag }
  | { kind: 'offlineCap'; perLevelMs: number }
  | { kind: 'rebirthDiscount'; perLevel: number }
  | { kind: 'headStart'; perLevel: number }
  | { kind: 'gemsPerRebirth'; perLevel: number }
  | { kind: 'slot'; slot: SlotKind; perLevel: number }
  | { kind: 'runeLevels'; perLevel: number }
  | { kind: 'systemPower'; system: 'equipment' | 'troops' | 'passives' | 'expeditionRare'; perLevel: number };

export type SlotKind = 'pet' | 'ring' | 'necklace' | 'troop' | 'passive';

export type FeatureFlag = 'autoOpen' | 'secretRunes';

export interface UpgradeNode {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  branch: BranchId;
  /** Grid position; the core sits at (0, 0). */
  x: number;
  y: number;
  maxLevel: number;
  baseCost: number;
  costGrowth: number;
  /** Polynomial part of the cost (default 0). */
  costPower?: number;
  /** Every listed node needs at least level 1. */
  requires: string[];
  minRebirths?: number;
  /** This Rune category must be unlocked. */
  requiresCategory?: RuneCategoryId;
  /** Highest Rune Bulk ever reached (Bulk Milestones). */
  minBulk?: bigint;
  /** Prestiges needed (best ever reached). */
  minPrestiges?: number;
  /** Sealed until this system exists (its menu is available). */
  requiresSystem?: PageId;
  effect: UpgradeEffect;
}

export const BRANCHES: Record<BranchId, { name: string; color: string; color2: string }> = {
  core: { name: 'Core', color: '#e0e7ff', color2: '#a78bfa' },
  runes: { name: 'Rune Opening', color: '#a78bfa', color2: '#38bdf8' },
  gems: { name: 'Gems', color: '#38bdf8', color2: '#22d3ee' },
  equipment: { name: 'Equipment', color: '#f472b6', color2: '#facc15' },
  expeditions: { name: 'Expeditions', color: '#2dd4bf', color2: '#4ade80' },
  special: { name: 'Special', color: '#fb923c', color2: '#facc15' },
  expansion: { name: 'Rune Expansion', color: '#e879f9', color2: '#a78bfa' },
};

const MIN = 60_000;

export const UPGRADE_NODES: UpgradeNode[] = [
  // ---------- Core ----------
  {
    id: 'core', name: 'Runic Core', description: 'Awaken the tree. Every branch grows from here.', icon: 'sparkle', branch: 'core',
    x: 0, y: 0, maxLevel: 1, baseCost: 5, costGrowth: 1, requires: [],
    effect: { kind: 'stat', stat: 'cash', mode: 'add', perLevel: 0.25 },
  },

  // ---------- Rune Opening (up) ----------
  {
    id: 'rune_luck', name: 'Rune Luck', description: 'Rarer runes show up more often. +5% per level for 20 levels, then x1.002 per level, x1.1 every 50 levels. Most Rune Luck comes from Runes themselves.', icon: 'clover', branch: 'runes',
    x: 0, y: -1, maxLevel: 500, baseCost: 30, costGrowth: 1.1, costPower: 1.5, requires: ['core'],
    effect: { kind: 'curve', stat: 'runeLuck', curve: { addPerLevel: 0.05, addLevels: 20, multPerLevel: 1.002, milestoneEvery: 50, milestoneMult: 1.1 } },
  },
  {
    id: 'auto_open', name: 'Auto Open', description: 'Unlocks Auto Open: the altar keeps opening runes for you.', icon: 'repeat', branch: 'runes',
    x: 1, y: -2, maxLevel: 1, baseCost: 40, costGrowth: 1, requires: ['rune_luck'],
    effect: { kind: 'flag', flag: 'autoOpen' },
  },
  {
    id: 'rune_speed', name: 'Rune Speed', description: 'Shorter wait between openings (manual and auto). +10% per level for 10 levels, then x1.001 per level. Runes give most Rune Speed; openings never get faster than 0.001s.', icon: 'gauge', branch: 'runes',
    x: -1, y: -2, maxLevel: 250, baseCost: 60, costGrowth: 1.07, costPower: 1.5, requires: ['rune_luck'],
    effect: { kind: 'curve', stat: 'runeSpeed', curve: { addPerLevel: 0.1, addLevels: 10, multPerLevel: 1.001 } },
  },
  {
    id: 'rune_xp', name: 'Rune XP', description: 'Duplicate runes give more XP.', icon: 'book', branch: 'runes',
    x: 1, y: -3, maxLevel: 10, baseCost: 80, costGrowth: 1.6, requires: ['auto_open'],
    effect: { kind: 'stat', stat: 'runeXp', mode: 'add', perLevel: 0.25 },
  },
  {
    id: 'rune_bulk', name: 'Rune Bulk', description: 'Open more runes per click. +0.5 per level for 20 levels, then x1.005 per level, x1.5 every 100 levels. Most Rune Bulk comes from Runes themselves.', icon: 'layers', branch: 'runes',
    x: -1, y: -3, maxLevel: 1000, baseCost: 1_500, costGrowth: 1.07, costPower: 2, requires: ['rune_speed'],
    effect: { kind: 'curve', stat: 'runeBulk', curve: { addPerLevel: 0.5, addLevels: 20, multPerLevel: 1.005, milestoneEvery: 100, milestoneMult: 1.5 } },
  },
  {
    id: 'fortune', name: "Fortune's Favor", description: 'A powerful luck multiplier.', icon: 'clover', branch: 'runes',
    x: 0, y: -4, maxLevel: 10, baseCost: 3_000, costGrowth: 2, requires: ['rune_bulk', 'rune_xp'],
    effect: { kind: 'stat', stat: 'runeLuck', mode: 'mult', perLevel: 1.15 },
  },
  {
    id: 'secret_runes', name: 'Hidden Altar', description: 'Reveals the Secret Rune altar.', icon: 'eye', branch: 'runes',
    x: 0, y: -5, maxLevel: 1, baseCost: 250_000, costGrowth: 1, requires: ['fortune'], minPrestiges: 2,
    effect: { kind: 'flag', flag: 'secretRunes' },
  },
  {
    id: 'rune_cap', name: 'Ascendant Carving', description: 'Every Rune can level 5 levels higher.', icon: 'rune', branch: 'runes',
    x: -1, y: -6, maxLevel: 4, baseCost: 400_000, costGrowth: 3, requires: ['secret_runes'], minPrestiges: 3,
    effect: { kind: 'runeLevels', perLevel: 5 },
  },
  {
    id: 'rune_mastery', name: 'Runic Mastery', description: 'Multiplies all Rune XP.', icon: 'book', branch: 'runes',
    x: 1, y: -6, maxLevel: 10, baseCost: 300_000, costGrowth: 2, requires: ['secret_runes'], minPrestiges: 4,
    effect: { kind: 'stat', stat: 'runeXp', mode: 'mult', perLevel: 1.5 },
  },

  // ---------- Gems (right) ----------
  {
    id: 'gem_amount', name: 'Gem Yield', description: 'More Gems from every payout.', icon: 'gem', branch: 'gems',
    x: 1, y: 0, maxLevel: 15, baseCost: 15, costGrowth: 1.5, requires: ['core'],
    effect: { kind: 'stat', stat: 'gems', mode: 'add', perLevel: 0.2 },
  },
  {
    id: 'gem_speed', name: 'Gem Timer', description: 'The Gem timer fills faster.', icon: 'clock', branch: 'gems',
    x: 2, y: -1, maxLevel: 12, baseCost: 50, costGrowth: 1.65, requires: ['gem_amount'],
    effect: { kind: 'stat', stat: 'gemSpeed', mode: 'add', perLevel: 0.1 },
  },
  {
    id: 'gem_mult', name: 'Gem Resonance', description: 'Multiplies all Gems earned.', icon: 'gem', branch: 'gems',
    x: 2, y: 1, maxLevel: 10, baseCost: 600, costGrowth: 2.2, requires: ['gem_amount'],
    effect: { kind: 'stat', stat: 'gems', mode: 'mult', perLevel: 1.2 },
  },
  {
    id: 'gem_echo', name: 'Gem Echo', description: 'Every Rebirth you own boosts Gems.', icon: 'rebirth', branch: 'gems',
    x: 3, y: 0, maxLevel: 5, baseCost: 2_000, costGrowth: 2, requires: ['gem_speed', 'gem_mult'], minRebirths: 1,
    effect: { kind: 'gemsPerRebirth', perLevel: 0.2 },
  },
  {
    id: 'crystal_heart', name: 'Crystal Heart', description: 'Doubles all Gems. Forever.', icon: 'heart', branch: 'gems',
    x: 4, y: 0, maxLevel: 1, baseCost: 40_000, costGrowth: 1, requires: ['gem_echo'],
    effect: { kind: 'stat', stat: 'gems', mode: 'mult', perLevel: 2 },
  },
  // Late-game Gem sinks: they open around 1B Gems and their costs keep climbing for hundreds of
  // levels (1e20+ Gems), so Gems always have something worth buying.
  {
    id: 'gem_overflow', name: 'Gem Overflow', description: 'Gems x1.1 per level. Costs keep growing: a late-game Gem sink.', icon: 'gem', branch: 'gems',
    x: 5, y: 0, maxLevel: 500, baseCost: 1e9, costGrowth: 1.3, requires: ['crystal_heart'],
    effect: { kind: 'stat', stat: 'gems', mode: 'mult', perLevel: 1.1 },
  },
  {
    id: 'golden_vault', name: 'Golden Vault', description: 'Cash x1.25 per level.', icon: 'cash', branch: 'gems',
    x: 5, y: 1, maxLevel: 500, baseCost: 3e9, costGrowth: 1.35, requires: ['gem_overflow'],
    effect: { kind: 'stat', stat: 'cash', mode: 'mult', perLevel: 1.25 },
  },
  {
    id: 'bulk_lattice', name: 'Bulk Lattice', description: 'Rune Bulk x1.03 per level (Runes still give far more).', icon: 'layers', branch: 'gems',
    x: 6, y: 0, maxLevel: 500, baseCost: 1e10, costGrowth: 1.4, requires: ['gem_overflow'],
    effect: { kind: 'stat', stat: 'runeBulk', mode: 'mult', perLevel: 1.03 },
  },
  {
    id: 'luck_nexus', name: 'Luck Nexus', description: 'Rune Luck x1.01 per level.', icon: 'clover', branch: 'gems',
    x: 6, y: 1, maxLevel: 500, baseCost: 3e10, costGrowth: 1.45, requires: ['bulk_lattice', 'golden_vault'],
    effect: { kind: 'stat', stat: 'runeLuck', mode: 'mult', perLevel: 1.01 },
  },
  {
    id: 'rebirth_engine', name: 'Rebirth Engine', description: 'Rebirth Gain x1.05 per level.', icon: 'rebirth', branch: 'gems',
    x: 7, y: 0, maxLevel: 500, baseCost: 1e11, costGrowth: 1.5, requires: ['bulk_lattice'],
    effect: { kind: 'stat', stat: 'rebirthGain', mode: 'mult', perLevel: 1.05 },
  },
  {
    id: 'xp_forge', name: 'XP Forge', description: 'Rune XP x1.05 per level.', icon: 'book', branch: 'gems',
    x: 7, y: 1, maxLevel: 500, baseCost: 3e11, costGrowth: 1.5, requires: ['rebirth_engine', 'luck_nexus'],
    effect: { kind: 'stat', stat: 'runeXp', mode: 'mult', perLevel: 1.05 },
  },

  // ---------- Special (down) ----------
  {
    id: 'cash_boost', name: 'Cash Flow', description: 'More Cash per second.', icon: 'cash', branch: 'special',
    x: 0, y: 1, maxLevel: 25, baseCost: 10, costGrowth: 1.45, requires: ['core'],
    effect: { kind: 'stat', stat: 'cash', mode: 'add', perLevel: 0.5 },
  },
  {
    id: 'offline_cap', name: 'Dreamwalker', description: 'Earn offline for longer (+20 min per level).', icon: 'moon', branch: 'special',
    x: 0, y: 2, maxLevel: 6, baseCost: 150, costGrowth: 2, requires: ['cash_boost'],
    effect: { kind: 'offlineCap', perLevelMs: 20 * MIN },
  },
  {
    id: 'cash_mult', name: 'Golden Touch', description: 'Multiplies all Cash.', icon: 'cash', branch: 'special',
    x: 1, y: 2, maxLevel: 15, baseCost: 400, costGrowth: 2.1, requires: ['cash_boost'],
    effect: { kind: 'stat', stat: 'cash', mode: 'mult', perLevel: 1.5 },
  },
  {
    id: 'rebirth_discount', name: 'Rebirth Bargain', description: 'Rebirths cost less Cash.', icon: 'percent', branch: 'special',
    x: 1, y: 3, maxLevel: 5, baseCost: 1_500, costGrowth: 2.2, requires: ['cash_mult'],
    effect: { kind: 'rebirthDiscount', perLevel: 0.08 },
  },
  {
    id: 'head_start', name: 'Head Start', description: 'Start each Rebirth with part of its cost back.', icon: 'flag', branch: 'special',
    x: 1, y: 4, maxLevel: 5, baseCost: 5_000, costGrowth: 2.5, requires: ['rebirth_discount'], minRebirths: 1,
    effect: { kind: 'headStart', perLevel: 0.02 },
  },
  {
    id: 'passive_power', name: 'Inner Focus', description: 'Equipped Passives are stronger.', icon: 'passive', branch: 'special',
    x: 0, y: 3, maxLevel: 10, baseCost: 2_500, costGrowth: 2, requires: ['offline_cap'], requiresSystem: 'passives',
    effect: { kind: 'systemPower', system: 'passives', perLevel: 0.1 },
  },
  {
    id: 'passive_slot', name: 'Soul Socket', description: 'Equip one more Passive.', icon: 'passive', branch: 'special',
    x: 0, y: 4, maxLevel: 2, baseCost: 6_000, costGrowth: 4, requires: ['passive_power'], requiresSystem: 'passives',
    effect: { kind: 'slot', slot: 'passive', perLevel: 1 },
  },
  {
    id: 'passive_luck', name: 'Passive Luck', description: 'Rarer Passives at the Passive Altar (Runes are not affected). +5% per level for 20 levels, then x1.01 per level, x1.5 every 100 levels.', icon: 'clover', branch: 'special',
    x: 0, y: 5, maxLevel: 400, baseCost: 500, costGrowth: 1.07, costPower: 1.5, requires: ['passive_slot'], requiresSystem: 'passives',
    effect: { kind: 'curve', stat: 'passiveLuck', curve: { addPerLevel: 0.05, addLevels: 20, multPerLevel: 1.01, milestoneEvery: 100, milestoneMult: 1.5 } },
  },
  {
    id: 'passive_speed', name: 'Passive Speed', description: 'Faster Passive Altar rolls: shorter Auto Roll delay and roll animation (Rune opening is not affected). +5% per level for 20 levels, then x1.01 per level.', icon: 'gauge', branch: 'special',
    x: 1, y: 5, maxLevel: 200, baseCost: 400, costGrowth: 1.07, costPower: 1.5, requires: ['passive_luck'], requiresSystem: 'passives',
    effect: { kind: 'curve', stat: 'passiveSpeed', curve: { addPerLevel: 0.05, addLevels: 20, multPerLevel: 1.01 } },
  },

  // ---------- Equipment (left) ----------
  {
    id: 'pet_slot', name: 'Pet Slot', description: 'Equip one more Pet.', icon: 'paw', branch: 'equipment',
    x: -1, y: 0, maxLevel: 3, baseCost: 500, costGrowth: 4, requires: ['core'], requiresSystem: 'pets',
    effect: { kind: 'slot', slot: 'pet', perLevel: 1 },
  },
  {
    id: 'ring_slot', name: 'Ring Slot', description: 'Equip one more Ring.', icon: 'ring', branch: 'equipment',
    x: -2, y: -1, maxLevel: 3, baseCost: 800, costGrowth: 4, requires: ['pet_slot'], requiresSystem: 'artifacts',
    effect: { kind: 'slot', slot: 'ring', perLevel: 1 },
  },
  {
    id: 'necklace_slot', name: 'Necklace Slot', description: 'Equip one more Necklace.', icon: 'ring', branch: 'equipment',
    x: -2, y: 1, maxLevel: 3, baseCost: 800, costGrowth: 4, requires: ['pet_slot'], requiresSystem: 'artifacts',
    effect: { kind: 'slot', slot: 'necklace', perLevel: 1 },
  },
  {
    id: 'equip_power', name: 'Attunement', description: 'Pets and Artifacts give bigger multipliers.', icon: 'sparkle', branch: 'equipment',
    x: -3, y: 0, maxLevel: 10, baseCost: 2_500, costGrowth: 2.2, requires: ['ring_slot', 'necklace_slot'], requiresSystem: 'artifacts',
    effect: { kind: 'systemPower', system: 'equipment', perLevel: 0.05 },
  },

  // ---------- Expeditions (down-left) ----------
  {
    id: 'exp_rewards', name: 'Spoils', description: 'Better Expedition rewards.', icon: 'compass', branch: 'expeditions',
    x: -1, y: 2, maxLevel: 10, baseCost: 300, costGrowth: 1.8, requires: ['core'], requiresSystem: 'expeditions',
    effect: { kind: 'stat', stat: 'expeditionRewards', mode: 'add', perLevel: 0.15 },
  },
  {
    id: 'exp_speed', name: 'Forced March', description: 'Expeditions finish faster.', icon: 'gauge', branch: 'expeditions',
    x: -2, y: 3, maxLevel: 10, baseCost: 500, costGrowth: 1.8, requires: ['exp_rewards'], requiresSystem: 'expeditions',
    effect: { kind: 'stat', stat: 'expeditionSpeed', mode: 'add', perLevel: 0.08 },
  },
  {
    id: 'troop_slots', name: 'Barracks', description: 'Send one more troop at a time.', icon: 'shield', branch: 'expeditions',
    x: -1, y: 4, maxLevel: 3, baseCost: 1_500, costGrowth: 4, requires: ['exp_rewards'], requiresSystem: 'expeditions',
    effect: { kind: 'slot', slot: 'troop', perLevel: 1 },
  },
  {
    id: 'exp_rare', name: 'Treasure Sense', description: 'Higher chance of rare Expedition rewards.', icon: 'eye', branch: 'expeditions',
    x: -3, y: 4, maxLevel: 10, baseCost: 2_000, costGrowth: 2, requires: ['exp_speed'], requiresSystem: 'expeditions',
    effect: { kind: 'systemPower', system: 'expeditionRare', perLevel: 0.1 },
  },
  {
    id: 'troop_power', name: 'Drill Sergeant', description: 'Troop bonuses are stronger.', icon: 'sword', branch: 'expeditions',
    x: -2, y: 5, maxLevel: 10, baseCost: 3_000, costGrowth: 2, requires: ['exp_rare', 'troop_slots'], requiresSystem: 'expeditions',
    effect: { kind: 'systemPower', system: 'troops', perLevel: 0.1 },
  },

  // ---------- Rune Expansion (up-right): see config/runeExpansions.ts ----------
  ...RUNE_EXPANSIONS.map(
    (e): UpgradeNode => ({
      id: e.id,
      name: e.name,
      description: describeExpansion(e.id),
      icon: 'rune',
      branch: 'expansion',
      x: e.x,
      y: e.y,
      maxLevel: 1,
      baseCost: e.cost,
      costGrowth: 1,
      requires: e.requires,
      minRebirths: e.minRebirths,
      minPrestiges: e.minPrestiges,
      minBulk: e.minBulk,
      requiresCategory: e.category,
      effect: { kind: 'expansion', category: e.category },
    }),
  ),
];

export const UPGRADE_BY_ID: Record<string, UpgradeNode> = Object.fromEntries(UPGRADE_NODES.map((n) => [n.id, n]));

// ---------- Rebirths ----------

export const REBIRTH_CONFIG = {
  /**
   * Cash needed to Rebirth. It doesn't rise with Rebirths: going further over it gives more
   * Rebirths instead (gainExponent). Prestiges and Ultra Prestiges raise it:
   * x(1 + Prestiges) ^ prestigeExponent x(1 + Ultras) ^ ultraExponent (Runes are never reset,
   * so a Prestige must not make Rebirths trivial).
   */
  baseCost: 1e6,
  prestigeExponent: 6,
  ultraExponent: 30,
  /** Rebirths gained = Rebirth Gain x (Cash / requirement) ^ gainExponent (at least 1, not rounded: 1, 1.1, 1.2 ...). */
  gainExponent: 0.1,
  /** Rune Bulk from Rebirths: x(1 + bulkPerDecade * log10(1 + rebirths)). Runes give most Rune Bulk. */
  bulkPerDecade: 0.5,
  /** Gems granted on Rebirth: gemsBase * (Rebirths gained) ^ gemsExponent. */
  gemsBase: 150,
  gemsExponent: 0.5,
  /**
   * Auto Rebirth (Prestige Perk) stops resetting: every second it adds this many times what a Rebirth
   * would give right now (and the matching Gems), so Rebirths keep climbing like a currency.
   * 1 = one full Rebirth every second, as if you pressed the button each second (without the reset).
   */
  autoPerSecond: 1,
  /** A manual Rebirth is worth it once it adds at least this fraction of the current Rebirths (the nav badge and the bot use this). */
  worthGainRatio: 0.5,
};

/** What each Rebirth count unlocks. Shown on the Rebirth page; each entry is enforced elsewhere. */
export const REBIRTH_MILESTONES: { at: number; text: string; artifact?: string }[] = [
  { at: 1, text: 'Gem Echo and Head Start upgrades can be bought' },
  { at: 1, text: 'Tide Capsule can be bought' },
  { at: 1, text: 'Hard Expeditions open' },
  { at: 10, text: 'Reward: Phoenix Band (Epic Ring)', artifact: 'phoenix_band' },
  { at: 10, text: 'Auto Roll at the Passive Altar' },
  { at: 100, text: 'Celestial Rune altar opens' },
  { at: 100, text: 'Astral Capsule can be bought' },
  { at: 100, text: 'Very Hard Expeditions open' },
  { at: 1_000, text: 'Reward: Ember Torc (Epic Necklace)', artifact: 'ember_torc' },
  { at: 5_000, text: 'Void Capsule can be bought' },
  { at: 5_000, text: 'Extreme Expeditions open; roll 5 Passives at once' },
  { at: 10_000, text: 'Radiant Capsule can be bought' },
  { at: 10_000, text: 'Secret Expeditions open' },
  { at: 50_000, text: 'Prestige becomes available' },
];
