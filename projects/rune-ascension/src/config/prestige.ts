import type { IconName } from '../components/ui/Icon';
import type { MultiplierStat } from '../systems/multipliers';
import type { SlotKind } from './upgrades';

/**
 * Prestige and Ultra Prestige balancing.
 *
 * All three reset layers work the same way: a set requirement on the layer below (it only rises with the
 * layers above, never with its own count), and the further you go over it, the more you gain
 * (gain = multiplier x (value / requirement) ^ gainExponent, at least 1, not rounded).
 * Each has an Auto version that stops resetting you and makes the count flow in every second instead:
 * Auto Rebirth is a Prestige Perk, Auto Prestige is an Ultra Upgrade.
 *   Rebirth        - needs Cash. Resets Cash (Runes are never reset).
 *   Prestige       - needs Rebirths. Resets Cash and Rebirths. Also pays Prestige Points based on the Cash
 *                    earned during the Prestige; points buy permanent Prestige Perks, and every point earned
 *                    this Ultra cycle raises the Prestige multipliers.
 *   Ultra Prestige - needs Prestiges. Resets Prestiges, their multipliers and Gems too. Huge multipliers,
 *                    higher Rune max levels, more Prestige Points and extra equipment slots.
 *
 * Content unlocked by Rebirth or Prestige counts (altars, Capsules, Expeditions, tree nodes) stays
 * unlocked after a reset: unlocks read the best count ever reached.
 */

export const PRESTIGE_CONFIG = {
  /** Rebirths needed to Prestige: minRebirths x ultraGrowth ^ Ultra Prestiges. Does not rise with Prestiges. */
  minRebirths: 50_000,
  ultraGrowth: 100,
  /** Prestiges gained = Prestige Gain x (Rebirths / requirement) ^ gainExponent, at least 1 (x100 over: 2 at x1 gain). */
  gainExponent: 0.15,
  /** Auto Prestige adds this many times the current Prestige gain every second (1 = one full Prestige a second, without the reset). */
  autoPerSecond: 1,
  /** Rune Bulk x(1 + Prestiges) ^ bulkExponent (Prestiges this Ultra cycle). */
  bulkExponent: 1,
  /**
   * Prestige Points for a Prestige: floor(pointsScale * (Cash earned this Prestige / pointsCash) ^ pointsExponent),
   * x the time factor below, x(1 + ULTRA_CONFIG.pointsPer * Ultra Prestiges). A small exponent means each extra point needs far more Cash.
   */
  pointsCash: 1e36,
  pointsExponent: 0.05,
  pointsScale: 2,
  /** Points build up with the time the Prestige has run: x sqrt(minutes / timeMinutes) (x1 at 30 min, x2 at 2 h), so instant re-Prestiges give nothing. */
  timeMinutes: 30,
  /**
   * Multipliers from Prestige Points earned this Ultra cycle (P):
   *   Cash x(1 + P) ^ cashExponent, Gems x(1 + P) ^ gemsExponent, Rune XP x(1 + P) ^ runeXpExponent.
   * cashExponent * pointsExponent < 1: a Prestige never pays back all the Cash it took, so each one
   * goes a bit further than the last without chaining.
   */
  cashExponent: 2.5,
  gemsExponent: 0.5,
  runeXpExponent: 0.5,
};

export const ULTRA_CONFIG = {
  /**
   * Prestiges needed to Ultra Prestige: minPrestiges x (1 + Ultra Prestiges) ^ requirementExponent. It has to rise: Auto
   * Prestige gives a full Prestige every second, so a set amount would be passed in seconds after each Ultra.
   */
  minPrestiges: 200,
  requirementExponent: 7.5,
  /** Ultra Prestiges gained = (Prestiges / requirement) ^ gainExponent, at least 1. */
  gainExponent: 0.25,
  /** Permanent bonuses per Ultra Prestige owned. */
  /**
   * Cash x(1 + U) ^ cashExponent, Gems x(1 + U) ^ gemsExponent, Rune Bulk x(1 + U) ^ bulkExponent,
   * Rebirth Gain x(1 + U) ^ rebirthGainExponent, Rune Luck x(1 + runeLuckPer * U).
   */
  rebirthGainExponent: 1,
  cashExponent: 5,
  gemsExponent: 1.6,
  bulkExponent: 2,
  runeLuckPer: 0.1,
  /** Every Rune stat line can level this much further per Ultra Prestige (rounded down). */
  runeLevelsPer: 10,
  /** Prestige Points earned x(1 + pointsPer * ultras). */
  pointsPer: 0.5,
  /** Gems granted per Ultra Prestige gained, so the Upgrade Tree keeps moving after the Gem reset. */
  gemsReward: 50_000,
  /** Ultra Points (spent on Ultra Upgrades) per Ultra Prestige gained. */
  pointsReward: 1,
};

/** Extra slots from Ultra Prestige counts. */
export const ULTRA_SLOTS: { at: number; slot: SlotKind; amount: number }[] = [
  { at: 1, slot: 'pet', amount: 1 },
  { at: 1, slot: 'troop', amount: 1 },
  { at: 2, slot: 'ring', amount: 1 },
  { at: 2, slot: 'necklace', amount: 1 },
  { at: 3, slot: 'passive', amount: 1 },
];

const SLOT_TEXT: Record<SlotKind, string> = {
  pet: 'Pet slot',
  ring: 'Ring slot',
  necklace: 'Necklace slot',
  troop: 'Expedition slot',
  passive: 'Passive slot',
};

export interface Milestone {
  at: number;
  text: string;
  /** Artifact granted the first time this count is reached. */
  artifact?: string;
}

export const PRESTIGE_MILESTONES: Milestone[] = [
  { at: 1, text: 'Divine Rune altar opens' },
  { at: 1, text: 'Auto Rebirth Perk can be bought' },
  { at: 2, text: 'Hidden Altar upgrade can be bought (Secret Runes)' },
  { at: 3, text: 'Reward: Crown of Renewal (Legendary Necklace)', artifact: 'crown_of_renewal' },
  { at: 3, text: 'Ascendant Carving upgrade can be bought (higher Rune max levels)' },
  { at: 4, text: 'Runic Mastery upgrade can be bought' },
];

export const ULTRA_MILESTONES: Milestone[] = [
  { at: 1, text: 'Reward: Ascendant Halo (Mythic Ring)', artifact: 'ascendant_halo' },
  ...ULTRA_SLOTS.map((s) => ({ at: s.at, text: `+${s.amount} ${SLOT_TEXT[s.slot]}` })),
];

// ---------- Prestige Perks ----------

export type PerkEffect =
  | { kind: 'stat'; stat: MultiplierStat; mode: 'add' | 'mult'; perLevel: number }
  /** Each Rebirth's Cash bonus is worth this much more per Perk level. */
  | { kind: 'rebirthPower'; perLevel: number }
  /** Unlocks the Auto Rebirth toggle. */
  | { kind: 'autoRebirth' }
  /** Extra offline time per Perk level. */
  | { kind: 'offlineCap'; perLevelMs: number }
  /** Start every Prestige with this many Rebirths per Perk level. */
  | { kind: 'startRebirths'; perLevel: number };

export interface PerkDef {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  maxLevel: number;
  /** Prestige Points for the next level: baseCost + costStep * level. */
  baseCost: number;
  costStep: number;
  /** Prestiges needed before it can be bought. */
  minPrestiges: number;
  effect: PerkEffect;
}

const MIN = 60_000;

export const PERKS: PerkDef[] = [
  {
    id: 'momentum', name: 'Momentum', description: 'Rebirths give +50% more Cash bonus.', icon: 'rebirth',
    maxLevel: 6, baseCost: 1, costStep: 1, minPrestiges: 0, effect: { kind: 'rebirthPower', perLevel: 0.5 },
  },
  {
    id: 'rune_memory', name: 'Rune Memory', description: 'Runes learn from every duplicate: Rune XP x1.5.', icon: 'book',
    maxLevel: 5, baseCost: 2, costStep: 1, minPrestiges: 0, effect: { kind: 'stat', stat: 'runeXp', mode: 'mult', perLevel: 1.5 },
  },
  {
    id: 'gem_vault', name: 'Gem Vault', description: 'Gems x1.5.', icon: 'gem',
    maxLevel: 10, baseCost: 1, costStep: 1, minPrestiges: 0, effect: { kind: 'stat', stat: 'gems', mode: 'mult', perLevel: 1.5 },
  },
  {
    id: 'lucky_star', name: 'Lucky Star', description: 'Rune Luck +20%.', icon: 'clover',
    maxLevel: 10, baseCost: 1, costStep: 1, minPrestiges: 0, effect: { kind: 'stat', stat: 'runeLuck', mode: 'add', perLevel: 0.2 },
  },
  {
    id: 'auto_rebirth', name: 'Auto Rebirth', description: 'Unlocks a toggle: Rebirths stop resetting you and you get a full Rebirth every second instead, so they keep climbing like a currency.', icon: 'repeat',
    maxLevel: 1, baseCost: 3, costStep: 0, minPrestiges: 1, effect: { kind: 'autoRebirth' },
  },
  {
    id: 'quick_hands', name: 'Quick Hands', description: 'Open one more Rune per click.', icon: 'layers',
    maxLevel: 5, baseCost: 2, costStep: 2, minPrestiges: 1, effect: { kind: 'stat', stat: 'runeBulk', mode: 'add', perLevel: 1 },
  },
  {
    id: 'veteran', name: 'Veterans', description: 'Expedition loot +25%.', icon: 'compass',
    maxLevel: 10, baseCost: 1, costStep: 1, minPrestiges: 1, effect: { kind: 'stat', stat: 'expeditionRewards', mode: 'add', perLevel: 0.25 },
  },
  {
    id: 'deep_sleep', name: 'Deep Sleep', description: 'Earn offline for 30 minutes longer.', icon: 'moon',
    maxLevel: 4, baseCost: 2, costStep: 2, minPrestiges: 2, effect: { kind: 'offlineCap', perLevelMs: 30 * MIN },
  },
  {
    id: 'echoes', name: 'Echoes of the Past', description: 'Start every Prestige with 10 Rebirths already done (per level).', icon: 'flag',
    maxLevel: 5, baseCost: 3, costStep: 2, minPrestiges: 2, effect: { kind: 'startRebirths', perLevel: 10 },
  },
  {
    id: 'golden_age', name: 'Golden Age', description: 'Cash x3.', icon: 'cash',
    maxLevel: 10, baseCost: 3, costStep: 2, minPrestiges: 3, effect: { kind: 'stat', stat: 'cash', mode: 'mult', perLevel: 3 },
  },
];

export const PERK_BY_ID: Record<string, PerkDef> = Object.fromEntries(PERKS.map((p) => [p.id, p]));

// ---------- Ultra Upgrades ----------

export type UltraUpgradeEffect =
  | { kind: 'stat'; stat: MultiplierStat; perLevel: number }
  /** Prestiges gained x perLevel ^ level. */
  | { kind: 'prestigeGain'; perLevel: number }
  /** Unlocks the Auto Prestige toggle. */
  | { kind: 'autoPrestige' };

export interface UltraUpgradeDef {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  maxLevel: number;
  /** Ultra Points for the next level: baseCost + costStep * level. */
  baseCost: number;
  costStep: number;
  /** Ultra Prestiges needed before it can be bought. */
  minUltras: number;
  effect: UltraUpgradeEffect;
}

/** Bought with Ultra Points (earned by Ultra Prestiges). Permanent: no reset ever takes them away. */
export const ULTRA_UPGRADES: UltraUpgradeDef[] = [
  {
    id: 'auto_prestige', name: 'Auto Prestige', icon: 'repeat',
    description: 'Unlocks a toggle: Prestiges stop resetting you and you get a full Prestige every second instead, so they keep climbing like Rebirths do.',
    maxLevel: 1, baseCost: 1, costStep: 0, minUltras: 1, effect: { kind: 'autoPrestige' },
  },
  {
    id: 'prestige_power', name: 'Prestige Power', description: 'Prestiges gained x1.5.', icon: 'prestige',
    maxLevel: 10, baseCost: 1, costStep: 1, minUltras: 1, effect: { kind: 'prestigeGain', perLevel: 1.5 },
  },
  {
    id: 'ultra_bulk', name: 'Ultra Bulk', description: 'Rune Bulk x2.', icon: 'layers',
    maxLevel: 10, baseCost: 2, costStep: 1, minUltras: 2, effect: { kind: 'stat', stat: 'runeBulk', perLevel: 2 },
  },
  {
    id: 'rebirth_surge', name: 'Rebirth Surge', description: 'Rebirth Gain x2.', icon: 'rebirth',
    maxLevel: 10, baseCost: 2, costStep: 1, minUltras: 2, effect: { kind: 'stat', stat: 'rebirthGain', perLevel: 2 },
  },
  {
    id: 'ultra_fortune', name: 'Ultra Fortune', description: 'Cash x10.', icon: 'cash',
    maxLevel: 10, baseCost: 3, costStep: 2, minUltras: 3, effect: { kind: 'stat', stat: 'cash', perLevel: 10 },
  },
];

export const ULTRA_UPGRADE_BY_ID: Record<string, UltraUpgradeDef> = Object.fromEntries(ULTRA_UPGRADES.map((u) => [u.id, u]));
