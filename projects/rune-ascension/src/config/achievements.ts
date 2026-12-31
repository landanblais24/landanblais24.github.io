import type { IconName } from '../components/ui/Icon';

/**
 * Achievements (Phase 7).
 *
 * Each achievement watches one metric (see systems/achievements.ts) and
 * completes when it reaches `goal`. Completing one pays its Gems once and adds
 * to the permanent Achievement Cash bonus. All numbers live here.
 */

export const ACHIEVEMENT_CONFIG = {
  /** Permanent Cash bonus per completed achievement (additive: 50 achievements = x2). */
  cashPerAchievement: 0.02,
  /** Gems paid per tier (index = tier - 1). */
  gemsByTier: [20, 150, 1_000, 10_000, 75_000, 500_000, 3_000_000],
  /** How often the store re-checks achievements while playing (ms). */
  checkEveryMs: 500,
};

export type AchievementMetric =
  | 'cashEarned'
  | 'gemsEarned'
  | 'runesOpened'
  | 'bestBulk'
  | 'expansions'
  | 'runesDiscovered'
  | 'secretRunes'
  | 'maxedRunes'
  | 'rebirths'
  | 'prestiges'
  | 'ultras'
  | 'prestigePoints'
  | 'upgradeLevels'
  | 'perkLevels'
  | 'petsHatched'
  | 'petTypes'
  | 'mythicPets'
  | 'artifactTypes'
  | 'passiveTypes'
  | 'passiveRolls'
  | 'expeditionClaims'
  | 'troopLevels'
  | 'playTime';

export type AchievementCategory = 'wealth' | 'runes' | 'ascension' | 'collection' | 'expeditions' | 'dedication';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  metric: AchievementMetric;
  goal: number;
  /** 1..7: decides the Gem reward and the badge colour. */
  tier: number;
  /** Hidden achievements show "???" until completed. */
  hidden?: boolean;
}

export const ACHIEVEMENT_CATEGORIES: { id: AchievementCategory; label: string; icon: IconName; accent: string }[] = [
  { id: 'wealth', label: 'Wealth', icon: 'cash', accent: '#4ade80' },
  { id: 'runes', label: 'Runes', icon: 'rune', accent: '#a78bfa' },
  { id: 'ascension', label: 'Ascension', icon: 'ultra', accent: '#fb923c' },
  { id: 'collection', label: 'Collection', icon: 'paw', accent: '#f472b6' },
  { id: 'expeditions', label: 'Expeditions', icon: 'compass', accent: '#38bdf8' },
  { id: 'dedication', label: 'Dedication', icon: 'clock', accent: '#facc15' },
];

/** Shorthand: one achievement. */
const a = (
  id: string,
  name: string,
  description: string,
  category: AchievementCategory,
  metric: AchievementMetric,
  goal: number,
  tier: number,
  hidden = false,
): AchievementDef => ({ id, name, description, category, metric, goal, tier, hidden });

const HOUR = 3_600_000;

export const ACHIEVEMENTS: AchievementDef[] = [
  // Wealth
  a('cash_1', 'Pocket Change', 'Earn $1K in total.', 'wealth', 'cashEarned', 1e3, 1),
  a('cash_2', 'Millionaire', 'Earn $1M in total.', 'wealth', 'cashEarned', 1e6, 1),
  a('cash_3', 'Billionaire', 'Earn $1B in total.', 'wealth', 'cashEarned', 1e9, 2),
  a('cash_4', 'Trillionaire', 'Earn $1T in total.', 'wealth', 'cashEarned', 1e12, 2),
  a('cash_5', 'Past the Dictionary', 'Earn $1e18 in total.', 'wealth', 'cashEarned', 1e18, 3),
  a('cash_6', 'Planetary Budget', 'Earn $1e30 in total.', 'wealth', 'cashEarned', 1e30, 4),
  a('cash_7', 'Cosmic Treasury', 'Earn $1e50 in total.', 'wealth', 'cashEarned', 1e50, 5),
  a('cash_8', 'Number Overflow', 'Earn $1e100 in total.', 'wealth', 'cashEarned', 1e100, 6),
  a('gems_1', 'Shiny', 'Earn 1,000 Gems in total.', 'wealth', 'gemsEarned', 1e3, 1),
  a('gems_2', 'Gem Hoard', 'Earn 100K Gems in total.', 'wealth', 'gemsEarned', 1e5, 3),
  a('gems_3', 'Crystal Empire', 'Earn 10M Gems in total.', 'wealth', 'gemsEarned', 1e7, 5),

  // Runes
  a('open_1', 'First Carvings', 'Open 10 Runes.', 'runes', 'runesOpened', 10, 1),
  a('open_2', 'Chisel Hands', 'Open 250 Runes.', 'runes', 'runesOpened', 250, 1),
  a('open_3', 'Rune Mill', 'Open 2,500 Runes.', 'runes', 'runesOpened', 2_500, 2),
  a('open_4', 'Endless Altar', 'Open 25,000 Runes.', 'runes', 'runesOpened', 25_000, 4),
  a('open_5', 'The Quarry Is Empty', 'Open 250,000 Runes.', 'runes', 'runesOpened', 250_000, 6),
  a('open_6', 'Rune Factory', 'Open 1B Runes.', 'runes', 'runesOpened', 1e9, 6),
  a('open_7', 'Carving the Cosmos', 'Open 1Qa Runes.', 'runes', 'runesOpened', 1e15, 7),
  a('bulk_1', 'Handfuls', 'Reach a Rune Bulk of 1,000.', 'runes', 'bestBulk', 1e3, 2),
  a('bulk_2', 'Truckloads', 'Reach a Rune Bulk of 1M.', 'runes', 'bestBulk', 1e6, 3),
  a('bulk_3', 'Avalanche', 'Reach a Rune Bulk of 1B.', 'runes', 'bestBulk', 1e9, 4),
  a('bulk_4', 'Landslide', 'Reach a Rune Bulk of 1T.', 'runes', 'bestBulk', 1e12, 5),
  a('bulk_5', 'Continental Drift', 'Reach a Rune Bulk of 1Qa.', 'runes', 'bestBulk', 1e15, 6),
  a('bulk_6', 'Rune Singularity', 'Reach a Rune Bulk of 1Sx.', 'runes', 'bestBulk', 1e21, 7, true),
  a('expand_1', 'Expansionist', 'Buy a Rune Expansion.', 'runes', 'expansions', 1, 2),
  a('expand_2', 'Grand Archive', 'Buy all 17 Rune Expansions.', 'runes', 'expansions', 17, 6),
  a('disc_1', 'Collector', 'Discover 5 different Runes.', 'runes', 'runesDiscovered', 5, 1),
  a('disc_2', 'Archivist', 'Discover 15 different Runes.', 'runes', 'runesDiscovered', 15, 2),
  a('disc_3', 'Runologist', 'Discover 30 different Runes.', 'runes', 'runesDiscovered', 30, 4),
  a('disc_4', 'Codex Keeper', 'Discover 42 different Runes.', 'runes', 'runesDiscovered', 42, 6),
  a('disc_5', 'Complete Codex', 'Discover all 85 Runes, every expansion included.', 'runes', 'runesDiscovered', 85, 7, true),
  a('max_1', 'Fully Carved', 'Level a Rune to its normal max level.', 'runes', 'maxedRunes', 1, 2),
  a('max_2', 'Master Carver', 'Have 10 Runes at their normal max level.', 'runes', 'maxedRunes', 10, 4),
  a('secret_1', 'Whispers', 'Find a Secret Rune.', 'runes', 'secretRunes', 1, 4, true),
  a('secret_2', 'Keeper of Secrets', 'Find 6 Runes of the Secret altar.', 'runes', 'secretRunes', 6, 7, true),
  a('secret_3', 'The Last Secret', 'Find all 11 Runes of the Secret altar.', 'runes', 'secretRunes', 11, 7, true),

  // Ascension
  a('rebirth_1', 'Born Again', 'Rebirth for the first time.', 'ascension', 'rebirths', 1, 1),
  a('rebirth_2', 'Cycle of Ash', 'Gain 100 Rebirths in total.', 'ascension', 'rebirths', 100, 2),
  a('rebirth_3', 'Phoenix', 'Gain 10K Rebirths in total.', 'ascension', 'rebirths', 10_000, 3),
  a('rebirth_4', 'Eternal Return', 'Gain 100K Rebirths in total.', 'ascension', 'rebirths', 100_000, 5),
  a('prestige_1', 'Prestigious', 'Prestige for the first time.', 'ascension', 'prestiges', 1, 3),
  a('prestige_2', 'Golden Path', 'Prestige 10 times in total.', 'ascension', 'prestiges', 10, 4),
  a('prestige_3', 'Hall of Fame', 'Prestige 50 times in total.', 'ascension', 'prestiges', 50, 5),
  a('pp_1', 'Point Collector', 'Earn 100 Prestige Points in total.', 'ascension', 'prestigePoints', 100, 4),
  a('pp_2', 'Point Hoarder', 'Earn 10,000 Prestige Points in total.', 'ascension', 'prestigePoints', 10_000, 5),
  a('ultra_1', 'Ascendant', 'Ultra Prestige for the first time.', 'ascension', 'ultras', 1, 5),
  a('ultra_2', 'Transcendent', 'Reach 3 Ultra Prestiges.', 'ascension', 'ultras', 3, 6),
  a('ultra_3', 'Beyond the Veil', 'Reach 5 Ultra Prestiges.', 'ascension', 'ultras', 5, 7, true),
  a('upg_1', 'Branching Out', 'Buy 10 Upgrade Tree levels.', 'ascension', 'upgradeLevels', 10, 1),
  a('upg_2', 'Deep Roots', 'Buy 75 Upgrade Tree levels.', 'ascension', 'upgradeLevels', 75, 3),
  a('upg_3', 'World Tree', 'Buy 200 Upgrade Tree levels.', 'ascension', 'upgradeLevels', 200, 5),
  a('perk_1', 'Perks of the Job', 'Own 10 Prestige Perk levels.', 'ascension', 'perkLevels', 10, 4),
  a('perk_2', 'Fully Perked', 'Own every Prestige Perk level (66).', 'ascension', 'perkLevels', 66, 6),

  // Collection
  a('hatch_1', 'New Friend', 'Hatch a Pet.', 'collection', 'petsHatched', 1, 1),
  a('hatch_2', 'Pet Shelter', 'Hatch 100 Pets.', 'collection', 'petsHatched', 100, 2),
  a('hatch_3', 'Menagerie', 'Hatch 2,500 Pets.', 'collection', 'petsHatched', 2_500, 4),
  a('pettype_1', 'Zoologist', 'Hatch 10 different Pets.', 'collection', 'petTypes', 10, 2),
  a('pettype_2', 'Every Creature', 'Hatch all 25 Pets.', 'collection', 'petTypes', 25, 5),
  a('mythic_1', 'Myth Made Real', 'Hatch a Mythic or Secret Pet.', 'collection', 'mythicPets', 1, 4),
  a('art_1', 'Jeweller', 'Find 5 different Artifacts.', 'collection', 'artifactTypes', 5, 2),
  a('art_2', 'Treasure Vault', 'Find 15 different Artifacts.', 'collection', 'artifactTypes', 15, 4),
  a('pas_1', 'Inner Power', 'Find 5 different Passives.', 'collection', 'passiveTypes', 5, 2),
  a('pas_2', 'Enlightened', 'Unlock all 12 Passives of the Altar.', 'collection', 'passiveTypes', 12, 5),
  a('roll_1', 'Fate Roller', 'Roll 250 Passives.', 'collection', 'passiveRolls', 250, 3),

  // Expeditions
  a('exp_1', 'First Haul', 'Claim an Expedition.', 'expeditions', 'expeditionClaims', 1, 1),
  a('exp_2', 'Quartermaster', 'Claim Expeditions 25 times.', 'expeditions', 'expeditionClaims', 25, 3),
  a('exp_3', 'Warlord', 'Claim Expeditions 250 times.', 'expeditions', 'expeditionClaims', 250, 5),
  a('troop_1', 'Drill Sergeant', 'Reach 10 troop levels in total.', 'expeditions', 'troopLevels', 10, 2),
  a('troop_2', 'Grand Army', 'Reach 60 troop levels in total.', 'expeditions', 'troopLevels', 60, 4),

  // Dedication
  a('time_1', 'Settling In', 'Play for 1 hour.', 'dedication', 'playTime', HOUR, 1),
  a('time_2', 'Regular', 'Play for 10 hours.', 'dedication', 'playTime', 10 * HOUR, 3),
  a('time_3', 'Rune Devotee', 'Play for 50 hours.', 'dedication', 'playTime', 50 * HOUR, 5),
];

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((x) => [x.id, x]));

export function achievementGems(def: AchievementDef): number {
  return ACHIEVEMENT_CONFIG.gemsByTier[Math.min(def.tier, ACHIEVEMENT_CONFIG.gemsByTier.length) - 1];
}

/** Badge colours and names per tier (index = tier - 1). */
export const TIER_COLORS = ['#cd7f32', '#cbd5e1', '#facc15', '#7dd3fc', '#a78bfa', '#f472b6', '#f43f5e'];
export const TIER_NAMES = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Mythic', 'Secret'];
