import { runeContribution } from './runeBonuses';
import { upgradeContribution, upgradeExactContribution } from './upgradeEffects';
import { fixed, FIXED_ONE, fixedMul, type Fixed } from '../utils/bigNum';
import { petContribution } from './pets';
import { passiveContribution } from './passives';
import { necklaceContribution, ringContribution } from './artifacts';
import { getRebirthBulkMultiplier, getRebirthCashMultiplier, perkContribution, prestigeContribution, ultraContribution, ultraUpgradeContribution } from './prestigeEffects';
import { achievementContribution } from './achievements';
import { bulkMilestoneContribution } from './bulkMilestones';
import type { GameState } from './state';

/**
 * Centralised multiplier system.
 *
 * Every bonus in the game flows through here: each *source* (Runes, Pets,
 * Rebirths ...) is a provider that reports what it multiplies, and each
 * *stat* is the product of every source. Gameplay code only ever reads the
 * final table, so a new system only has to register a provider.
 */

export const MULTIPLIER_STATS = [
  'cash',
  'gems',
  'gemSpeed',
  'runeLuck',
  'runeSpeed',
  'runeBulk',
  'runeXp',
  'rebirthGain',
  'runeClone',
  'expeditionRewards',
  'expeditionSpeed',
  'passiveLuck',
  'passiveSpeed',
] as const;
export type MultiplierStat = (typeof MULTIPLIER_STATS)[number];

export const MULTIPLIER_SOURCES = [
  'runes',
  'pets',
  'rings',
  'necklaces',
  'passives',
  'upgrades',
  'rebirths',
  'prestiges',
  'ultraPrestiges',
  'perks',
  'ultraUpgrades',
  'achievements',
  'milestones',
] as const;
export type MultiplierSource = (typeof MULTIPLIER_SOURCES)[number];

export const STAT_INFO: Record<MultiplierStat, { label: string; affects: string }> = {
  cash: { label: 'Cash', affects: 'Cash earned per second' },
  gems: { label: 'Gems', affects: 'Gems per payout' },
  gemSpeed: { label: 'Gem Speed', affects: 'How fast the Gem timer fills' },
  runeLuck: { label: 'Rune Luck', affects: 'Chance of rarer Runes' },
  runeSpeed: { label: 'Rune Speed', affects: 'Rune opening speed' },
  runeBulk: { label: 'Rune Bulk', affects: 'Runes opened per click' },
  runeXp: { label: 'Rune XP', affects: 'XP gained by duplicate Runes' },
  rebirthGain: { label: 'Rebirth Gain', affects: 'Rebirths gained when you Rebirth' },
  runeClone: { label: 'Rune Clone', affects: 'Free copies of every Rune you get (+1 = double). +1 from the rarest Rune of each altar' },
  expeditionRewards: { label: 'Expedition Loot', affects: 'Expedition reward amounts' },
  expeditionSpeed: { label: 'Expedition Speed', affects: 'Expedition duration' },
  passiveLuck: { label: 'Passive Luck', affects: 'Chance of rarer Passives at the Passive Altar' },
  passiveSpeed: { label: 'Passive Speed', affects: 'Passive Altar roll speed' },
};

export const SOURCE_INFO: Record<MultiplierSource, { label: string; phase: number }> = {
  runes: { label: 'Runes', phase: 2 },
  pets: { label: 'Pets', phase: 4 },
  rings: { label: 'Rings', phase: 4 },
  necklaces: { label: 'Necklaces', phase: 4 },
  passives: { label: 'Passives', phase: 5 },
  upgrades: { label: 'Upgrade Tree', phase: 3 },
  rebirths: { label: 'Rebirths', phase: 3 },
  prestiges: { label: 'Prestiges', phase: 6 },
  ultraPrestiges: { label: 'Ultra Prestiges', phase: 6 },
  perks: { label: 'Prestige Perks', phase: 6 },
  ultraUpgrades: { label: 'Ultra Upgrades', phase: 6 },
  achievements: { label: 'Achievements', phase: 7 },
  milestones: { label: 'Bulk Milestones', phase: 7 },
};

export type Contribution = Partial<Record<MultiplierStat, number>>;
type Provider = (state: GameState) => Contribution;

/**
 * One provider per source. Sources whose systems are not built yet report
 * nothing (x1); their phase fills them in by reading its own slice of state.
 */
const PROVIDERS: Record<MultiplierSource, Provider> = {
  runes: runeContribution,
  pets: petContribution,
  rings: ringContribution,
  necklaces: necklaceContribution,
  passives: passiveContribution,
  upgrades: upgradeContribution,
  rebirths: (state) => ({ cash: getRebirthCashMultiplier(state), runeBulk: getRebirthBulkMultiplier(state.progression.rebirths) }),
  prestiges: prestigeContribution,
  ultraPrestiges: ultraContribution,
  perks: perkContribution,
  ultraUpgrades: ultraUpgradeContribution,
  achievements: achievementContribution,
  milestones: bulkMilestoneContribution,
};

export interface StatMultiplier {
  total: number;
  bySource: Record<MultiplierSource, number>;
}
export type MultiplierTable = Record<MultiplierStat, StatMultiplier>;

function sanitize(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1;
}

let cacheKey: GameState | null = null;
let cacheValue: MultiplierTable | null = null;

/** Builds the full multiplier table. Cached per state object. */
export function computeMultipliers(state: GameState): MultiplierTable {
  if (cacheKey === state && cacheValue) return cacheValue;

  const contributions = {} as Record<MultiplierSource, Contribution>;
  for (const source of MULTIPLIER_SOURCES) contributions[source] = PROVIDERS[source](state);

  const table = {} as MultiplierTable;
  for (const stat of MULTIPLIER_STATS) {
    const bySource = {} as Record<MultiplierSource, number>;
    let total = 1;
    for (const source of MULTIPLIER_SOURCES) {
      const value = sanitize(contributions[source][stat]);
      bySource[source] = value;
      total *= value;
    }
    table[stat] = { total, bySource };
  }

  cacheKey = state;
  cacheValue = table;
  return table;
}

/** Sources that can report a stat with more precision than a float (fixed-point decimals). */
const EXACT_PROVIDERS: Partial<Record<MultiplierSource, (state: GameState) => Partial<Record<MultiplierStat, Fixed>>>> = {
  upgrades: upgradeExactContribution,
};

/**
 * One stat's total as an exact fixed-point product of every source. Used where the result
 * must stay exact past Number.MAX_SAFE_INTEGER (Rune Bulk). Sources without an exact
 * provider contribute their float value, converted exactly.
 */
export function computeExactStat(state: GameState, stat: MultiplierStat, m: MultiplierTable = computeMultipliers(state)): Fixed {
  let total = FIXED_ONE;
  for (const source of MULTIPLIER_SOURCES) {
    const exact = EXACT_PROVIDERS[source]?.(state)[stat];
    total = fixedMul(total, exact ?? fixed(m[stat].bySource[source]));
  }
  return total;
}
